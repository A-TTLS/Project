import { supabase, isSupabaseConfigured } from './supabaseClient';
import type { MealItem, WeightLogItem } from '../context/AppContext';

export interface PilotEvaluationMetrics {
  exportedAt: string;
  environment: 'supabase-live' | 'local-demo';
  participant: {
    userId: string | null;
    name: string;
    handle: string;
    streakDays: number;
    snapPoints: number;
    currentWeightKg: number;
    targetWeightKg: number;
    bmi: number;
  };
  dailyTargets: {
    calorieGoalKcal: number;
    proteinGoalG: number;
    carbsGoalG: number;
    fatGoalG: number;
  };
  todaySummary: {
    consumedKcal: number;
    burnedKcal: number;
    netKcal: number;
    calorieAdherencePct: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    waterMl: number;
    stepsCount: number;
    workoutMins: number;
    mealsLoggedToday: number;
  };
  historicalEngagement: {
    totalMealsLogged: number;
    totalDaysTracked: number;
    totalWeightEntries: number;
    totalSocialPosts: number;
    totalSocialLikes: number;
    totalSocialComments: number;
  };
  todayMeals: Array<{
    name: string;
    category: string;
    kcal: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    portionMultiplier: number;
    time: string;
  }>;
  weightHistory: Array<{
    recordedAt: string;
    weightKg: number;
    note: string;
  }>;
}

export async function collectPilotEvaluationMetrics(ctx: {
  userId: string | null;
  userName: string;
  userHandle: string;
  streakDays: number;
  snapPoints: number;
  currentWeight: number;
  targetWeight: number;
  bmi: number;
  calorieGoal: number;
  proteinGoal: number;
  carbsGoal: number;
  fatGoal: number;
  consumedKcal: number;
  burnedKcal: number;
  proteinGrams: number;
  carbsGrams: number;
  fatsGrams: number;
  waterMl: number;
  stepsCount: number;
  workoutMins: number;
  todayMeals: MealItem[];
  weightHistory: WeightLogItem[];
}): Promise<PilotEvaluationMetrics> {
  let totalMealsLogged = ctx.todayMeals.length;
  let totalDaysTracked = ctx.todayMeals.length > 0 || ctx.waterMl > 0 || ctx.stepsCount > 0 ? 1 : 0;
  let totalWeightEntries = ctx.weightHistory.length;
  let totalSocialPosts = 0;
  let totalSocialLikes = 0;
  let totalSocialComments = 0;

  if (isSupabaseConfigured && ctx.userId) {
    try {
      const [mealsRes, metricsRes, weightRes, postsRes, likesRes, commentsRes] = await Promise.all([
        supabase.from('meals').select('id', { count: 'exact', head: true }).eq('user_id', ctx.userId),
        supabase.from('daily_metrics').select('id', { count: 'exact', head: true }).eq('user_id', ctx.userId),
        supabase.from('weight_logs').select('id', { count: 'exact', head: true }).eq('user_id', ctx.userId),
        supabase.from('social_posts').select('id', { count: 'exact', head: true }).eq('user_id', ctx.userId),
        supabase.from('post_likes').select('id', { count: 'exact', head: true }).eq('user_id', ctx.userId),
        supabase.from('post_comments').select('id', { count: 'exact', head: true }).eq('user_id', ctx.userId),
      ]);

      if (typeof mealsRes.count === 'number') totalMealsLogged = mealsRes.count;
      if (typeof metricsRes.count === 'number') totalDaysTracked = metricsRes.count;
      if (typeof weightRes.count === 'number') totalWeightEntries = weightRes.count;
      if (typeof postsRes.count === 'number') totalSocialPosts = postsRes.count;
      if (typeof likesRes.count === 'number') totalSocialLikes = likesRes.count;
      if (typeof commentsRes.count === 'number') totalSocialComments = commentsRes.count;
    } catch {
      // Keep local fallback counts if any query fails
    }
  }

  const safeGoal = Math.max(1, ctx.calorieGoal || 1850);
  const netKcal = Math.max(0, ctx.consumedKcal - ctx.burnedKcal);

  return {
    exportedAt: new Date().toISOString(),
    environment: isSupabaseConfigured && ctx.userId ? 'supabase-live' : 'local-demo',
    participant: {
      userId: ctx.userId,
      name: ctx.userName,
      handle: ctx.userHandle,
      streakDays: ctx.streakDays,
      snapPoints: ctx.snapPoints,
      currentWeightKg: ctx.currentWeight,
      targetWeightKg: ctx.targetWeight,
      bmi: ctx.bmi,
    },
    dailyTargets: {
      calorieGoalKcal: ctx.calorieGoal,
      proteinGoalG: ctx.proteinGoal,
      carbsGoalG: ctx.carbsGoal,
      fatGoalG: ctx.fatGoal,
    },
    todaySummary: {
      consumedKcal: ctx.consumedKcal,
      burnedKcal: ctx.burnedKcal,
      netKcal,
      calorieAdherencePct: Math.round((ctx.consumedKcal / safeGoal) * 100),
      proteinG: ctx.proteinGrams,
      carbsG: ctx.carbsGrams,
      fatG: ctx.fatsGrams,
      waterMl: ctx.waterMl,
      stepsCount: ctx.stepsCount,
      workoutMins: ctx.workoutMins,
      mealsLoggedToday: ctx.todayMeals.length,
    },
    historicalEngagement: {
      totalMealsLogged,
      totalDaysTracked,
      totalWeightEntries,
      totalSocialPosts,
      totalSocialLikes,
      totalSocialComments,
    },
    todayMeals: ctx.todayMeals.map((m) => ({
      name: m.name,
      category: m.category,
      kcal: m.kcal,
      proteinG: m.protein,
      carbsG: m.carbs,
      fatG: m.fat,
      portionMultiplier: m.portionMultiplier ?? 1,
      time: m.time || '',
    })),
    weightHistory: ctx.weightHistory.map((w) => ({
      recordedAt: w.recordedAt,
      weightKg: w.weightKg,
      note: w.note || '',
    })),
  };
}

function escapeCsvCell(value: unknown): string {
  const s = String(value ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function formatPilotMetricsCsv(metrics: PilotEvaluationMetrics): string {
  const rows: string[][] = [
    ['Section', 'Metric', 'Value'],
    ['Metadata', 'Exported At', metrics.exportedAt],
    ['Metadata', 'Environment', metrics.environment],
    ['Participant', 'Name', metrics.participant.name],
    ['Participant', 'Handle', metrics.participant.handle],
    ['Participant', 'Streak Days', String(metrics.participant.streakDays)],
    ['Participant', 'SnapPoints', String(metrics.participant.snapPoints)],
    ['Participant', 'Current Weight (kg)', String(metrics.participant.currentWeightKg)],
    ['Participant', 'Target Weight (kg)', String(metrics.participant.targetWeightKg)],
    ['Participant', 'BMI', String(metrics.participant.bmi)],
    ['Targets', 'Calorie Goal (kcal)', String(metrics.dailyTargets.calorieGoalKcal)],
    ['Targets', 'Protein Goal (g)', String(metrics.dailyTargets.proteinGoalG)],
    ['Targets', 'Carbs Goal (g)', String(metrics.dailyTargets.carbsGoalG)],
    ['Targets', 'Fat Goal (g)', String(metrics.dailyTargets.fatGoalG)],
    ['Today', 'Consumed (kcal)', String(metrics.todaySummary.consumedKcal)],
    ['Today', 'Burned (kcal)', String(metrics.todaySummary.burnedKcal)],
    ['Today', 'Net (kcal)', String(metrics.todaySummary.netKcal)],
    ['Today', 'Calorie Adherence (%)', String(metrics.todaySummary.calorieAdherencePct)],
    ['Today', 'Protein (g)', String(metrics.todaySummary.proteinG)],
    ['Today', 'Carbs (g)', String(metrics.todaySummary.carbsG)],
    ['Today', 'Fat (g)', String(metrics.todaySummary.fatG)],
    ['Today', 'Water (ml)', String(metrics.todaySummary.waterMl)],
    ['Today', 'Steps', String(metrics.todaySummary.stepsCount)],
    ['Today', 'Workout (mins)', String(metrics.todaySummary.workoutMins)],
    ['Today', 'Meals Logged Today', String(metrics.todaySummary.mealsLoggedToday)],
    ['Engagement', 'Total Meals Logged', String(metrics.historicalEngagement.totalMealsLogged)],
    ['Engagement', 'Total Days Tracked', String(metrics.historicalEngagement.totalDaysTracked)],
    ['Engagement', 'Total Weight Entries', String(metrics.historicalEngagement.totalWeightEntries)],
    ['Engagement', 'Total Social Posts', String(metrics.historicalEngagement.totalSocialPosts)],
    ['Engagement', 'Total Social Likes', String(metrics.historicalEngagement.totalSocialLikes)],
    ['Engagement', 'Total Social Comments', String(metrics.historicalEngagement.totalSocialComments)],
  ];

  if (metrics.todayMeals.length > 0) {
    rows.push([]);
    rows.push(['Today Meals', 'Name', 'Category', 'Calories (kcal)', 'Protein (g)', 'Carbs (g)', 'Fat (g)', 'Portion Multiplier', 'Time']);
    for (const m of metrics.todayMeals) {
      rows.push([
        'Meal',
        m.name,
        m.category,
        String(m.kcal),
        String(m.proteinG),
        String(m.carbsG),
        String(m.fatG),
        String(m.portionMultiplier),
        m.time,
      ]);
    }
  }

  return rows.map((r) => r.map(escapeCsvCell).join(',')).join('\n');
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
