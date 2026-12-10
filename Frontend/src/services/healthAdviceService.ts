import { supabase, isSupabaseConfigured } from './supabaseClient';
import type { MealItem, WeightLogItem } from '../context/AppContext';

export interface MealNutritionInput {
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  cookingMethod?: string;
  sauceOrGravy?: string;
}

export type HealthinessLevel = 'healthy' | 'moderate' | 'unhealthy';

export interface MealHealthiness {
  score: number; // 1..10
  level: HealthinessLevel;
  label: string;
  isOily: boolean;
  isCheatMeal: boolean;
  color: string;
  bg: string;
  barColor: string;
  borderColor: string;
}

export type AdviceTone = 'healthy' | 'moderate' | 'warning' | 'cheat';

export interface AiHealthSuggestion {
  tone: AdviceTone;
  badge: string;
  title: string;
  message: string;
  healthiness: MealHealthiness;
  statsSummary: string;
}

const OILY_KEYWORDS = [
  'deep-fried',
  'deep fried',
  'fried',
  'goreng',
  'crispy',
  'tempura',
  'battered',
  'santan',
  'coconut milk',
  'curry',
  'kari',
  'rendang',
  'lemak',
  'creamy',
  'butter',
  'mayo',
  'mayonnaise',
  'cheese',
  'pizza',
  'burger',
  'fries',
  'french fries',
  'char kway teow',
  'roti canai',
  'roti telur',
  'murtabak',
  'karipap',
  'curry puff',
  'oily',
  'greasy',
  'lard',
  'oil',
  'sausage',
  'bacon',
  'fast food',
  'nugget',
  'wings',
  'satay',
];

const SUGARY_KEYWORDS = [
  'bubble tea',
  'bubble milk tea',
  'boba',
  'milk tea',
  'teh tarik',
  'soda',
  'cola',
  'coke',
  'donut',
  'doughnut',
  'cake',
  'ice cream',
  'pastry',
  'brownie',
  'cookie',
  'syrup',
  'condensed milk',
  'dessert',
  'egg tart',
  'waffle',
];

const HEALTHY_KEYWORDS = [
  'steamed',
  'boiled',
  'grilled',
  'poached',
  'baked',
  'soup',
  'salad',
  'veggie',
  'vegetable',
  'sayur',
  'broccoli',
  'spinach',
  'fruit',
  'apple',
  'banana',
  'berry',
  'blueberry',
  'strawberry',
  'watermelon',
  'papaya',
  'guava',
  'orange',
  'kiwi',
  'pear',
  'oat',
  'overnight oats',
  'yogurt',
  'greek yogurt',
  'chicken breast',
  'salmon',
  'tuna',
  'fish',
  'tofu',
  'boiled egg',
  'wholemeal',
  'whole grain',
  'brown rice',
  'quinoa',
  'chia',
  'avocado',
  'yong tau foo',
  'unsweetened',
  'kosong',
  'americano',
];

const HEALTHY_FAT_KEYWORDS = [
  'avocado',
  'salmon',
  'sardine',
  'mackerel',
  'tuna',
  'almond',
  'walnut',
  'nuts',
  'chia',
  'flax',
  'olive',
  'boiled egg',
];

/**
 * Evaluates a meal's healthiness on a 1–10 scale based on calories, macros,
 * cooking method, sauces/gravy, and food keywords.
 */
export function evaluateMealHealthiness(meal: MealNutritionInput): MealHealthiness {
  const text = `${meal.name || ''} ${meal.cookingMethod || ''} ${meal.sauceOrGravy || ''}`.toLowerCase();
  const kcal = Math.max(0, Number(meal.kcal) || 0);
  const protein = Math.max(0, Number(meal.protein) || 0);
  const fat = Math.max(0, Number(meal.fat) || 0);

  const hasOilyKeyword = OILY_KEYWORDS.some((kw) => text.includes(kw));
  const hasSugaryKeyword = SUGARY_KEYWORDS.some((kw) => text.includes(kw));
  const hasHealthyKeyword = HEALTHY_KEYWORDS.some((kw) => text.includes(kw));
  const hasHealthyFatKeyword = HEALTHY_FAT_KEYWORDS.some((kw) => text.includes(kw));

  const fatCalRatio = kcal > 0 ? (fat * 9) / kcal : 0;
  const proteinCalRatio = kcal > 0 ? (protein * 4) / kcal : 0;

  const highFatLoad = !hasHealthyFatKeyword && (fat >= 22 || (kcal >= 250 && fatCalRatio >= 0.4));
  const veryHighFatLoad = !hasHealthyFatKeyword && (fat >= 32 || (kcal >= 300 && fatCalRatio >= 0.48));
  const isOily = hasOilyKeyword || highFatLoad;

  let score = 6.5;

  // Deductions for oiliness, frying, heavy fat, sugar, and excessive calories
  if (hasOilyKeyword) score -= 2.2;
  if (veryHighFatLoad) {
    score -= 2.0;
  } else if (highFatLoad) {
    score -= 1.1;
  } else if (!hasHealthyFatKeyword && fat >= 15 && fatCalRatio >= 0.34) {
    score -= 0.5;
  }

  if (hasSugaryKeyword) score -= 2.0;

  if (kcal >= 900) score -= 1.8;
  else if (kcal >= 720) score -= 1.0;
  else if (kcal > 0 && kcal <= 520 && !hasSugaryKeyword && !hasOilyKeyword) score += 0.6;

  // Bonuses for healthy preparation, whole foods, and solid protein ratio
  if (hasHealthyKeyword) score += 1.6;
  if (protein >= 25 || (kcal >= 150 && proteinCalRatio >= 0.25)) {
    score += 1.0;
  } else if (protein >= 15 || (kcal >= 150 && proteinCalRatio >= 0.18)) {
    score += 0.5;
  }

  // Clamp cleanly into 1..10
  const finalScore = Math.max(1, Math.min(10, Math.round(score)));

  if (finalScore >= 8) {
    return {
      score: finalScore,
      level: 'healthy',
      label: 'Healthy',
      isOily: false,
      isCheatMeal: false,
      color: '#15803D',
      bg: '#DCFCE7',
      barColor: '#22C55E',
      borderColor: '#86EFAC',
    };
  }

  if (finalScore >= 5) {
    return {
      score: finalScore,
      level: 'moderate',
      label: isOily ? 'Moderate · Slightly Oily' : 'Moderate',
      isOily,
      isCheatMeal: false,
      color: '#B45309',
      bg: '#FEF3C7',
      barColor: '#F59E0B',
      borderColor: '#FCD34D',
    };
  }

  return {
    score: finalScore,
    level: 'unhealthy',
    label: isOily ? 'Oily / Indulgent' : 'Not That Healthy',
    isOily,
    isCheatMeal: true,
    color: '#B91C1C',
    bg: '#FEE2E2',
    barColor: '#EF4444',
    borderColor: '#FCA5A5',
  };
}

/**
 * Fetches the user's recent logged meals (up to last 14 days) from Supabase
 * and merges with today's local meals so habit analysis has real context.
 */
export async function fetchRecentMealsForAdvice(
  userId: string | null,
  todayMeals: MealItem[]
): Promise<MealNutritionInput[]> {
  const localRecent: MealNutritionInput[] = (todayMeals || []).map((m) => ({
    name: m.name,
    kcal: Number(m.kcal) || 0,
    protein: Number(m.protein) || 0,
    carbs: Number(m.carbs) || 0,
    fat: Number(m.fat) || 0,
  }));

  if (!isSupabaseConfigured || !userId) {
    return localRecent;
  }

  try {
    const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await supabase
      .from('meals')
      .select('id, name, calories, protein_g, carbs_g, fat_g, logged_at')
      .eq('user_id', userId)
      .gte('logged_at', since)
      .order('logged_at', { ascending: false })
      .limit(30);

    if (error || !data) {
      return localRecent;
    }

    const dbIds = new Set(data.map((row: any) => row.id));
    const dbMeals: MealNutritionInput[] = data.map((row: any) => ({
      name: row.name || 'Meal',
      kcal: Number(row.calories) || 0,
      protein: Number(row.protein_g) || 0,
      carbs: Number(row.carbs_g) || 0,
      fat: Number(row.fat_g) || 0,
    }));

    // Include any unsynced local todayMeals not already in dbMeals
    const extraLocal: MealNutritionInput[] = (todayMeals || [])
      .filter((m) => !dbIds.has(m.id))
      .map((m) => ({
        name: m.name,
        kcal: Number(m.kcal) || 0,
        protein: Number(m.protein) || 0,
        carbs: Number(m.carbs) || 0,
        fat: Number(m.fat) || 0,
      }));

    return [...extraLocal, ...dbMeals];
  } catch {
    return localRecent;
  }
}

/**
 * Generates personalized AI health advice based on:
 * 1. Weight trend (rising weight + lower target weight)
 * 2. New/infrequent logger (< 3 recent meals)
 * 3. Recent oily/unhealthy eating streak
 * 4. Consistent healthy eating streak + occasional cheat meal
 * 5. Consistent healthy eating streak + healthy meal
 */
export function generateAiHealthSuggestion(params: {
  currentMeal: MealNutritionInput;
  recentMeals: MealNutritionInput[];
  weightHistory: WeightLogItem[];
  currentWeight: number;
  targetWeight: number;
  bmi: number;
}): AiHealthSuggestion {
  const { currentMeal, recentMeals, weightHistory, currentWeight, targetWeight, bmi } = params;
  const healthiness = evaluateMealHealthiness(currentMeal);

  const bmiNote = bmi > 0 ? ` (BMI ${bmi.toFixed(1)})` : '';

  // Check weight trend from chronological weight history
  const sortedWeights = [...(weightHistory || [])]
    .filter((w) => Number.isFinite(Number(w.weightKg)) && Number(w.weightKg) > 0)
    .sort((a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime());

  let isWeightRising = false;
  let weightStart = 0;
  let weightLatest = currentWeight;

  if (sortedWeights.length >= 2) {
    const recentWindow = sortedWeights.slice(-5);
    weightStart = Number(recentWindow[0].weightKg);
    weightLatest = Number(recentWindow[recentWindow.length - 1].weightKg);
    const prevWeight = Number(recentWindow[recentWindow.length - 2].weightKg);
    if (weightLatest - weightStart >= 0.2 || weightLatest - prevWeight >= 0.2) {
      isWeightRising = true;
    }
  }

  const effectiveCurrentWeight = weightLatest > 0 ? weightLatest : currentWeight;
  const wantsLowerWeight =
    targetWeight > 0 && effectiveCurrentWeight > 0 && targetWeight < effectiveCurrentWeight - 0.1;

  // Analyze recent meal history
  const recentEvaluations = (recentMeals || []).map((m) => evaluateMealHealthiness(m));
  const totalRecent = recentEvaluations.length;
  const oilyRecentCount = recentEvaluations.filter((e) => e.isOily || e.level === 'unhealthy').length;
  const healthyRecentCount = recentEvaluations.filter((e) => e.score >= 7).length;

  const frequentlyOily = totalRecent >= 3 && oilyRecentCount >= 2 && oilyRecentCount / totalRecent >= 0.4;
  const consistentlyHealthy =
    totalRecent >= 3 &&
    ((healthyRecentCount >= 3 && healthyRecentCount / totalRecent >= 0.6) ||
      (healthyRecentCount >= 2 && oilyRecentCount === 0));

  // 1. Priority: Weight is rising AND target weight is lower
  if (isWeightRising && wantsLowerWeight) {
    const oilyExtra = frequentlyOily
      ? ` You have also logged oily/high-fat foods in ${oilyRecentCount} of your last ${totalRecent} meals.`
      : '';
    if (healthiness.isOily || healthiness.level === 'unhealthy') {
      return {
        tone: 'warning',
        badge: 'Weight & Health Alert',
        title: 'Must eat less oily food for your health condition',
        message: `Your logged weight has risen (${weightStart.toFixed(1)} kg → ${weightLatest.toFixed(1)} kg${bmiNote}) while your target weight is lower (${targetWeight.toFixed(1)} kg).${oilyExtra} Eating oily or high-fat meals right now will further raise your BMI and affect your health condition — consider a smaller portion (1/2) or switching to a steamed, grilled, or soup-based meal.`,
        healthiness,
        statsSummary: `Weight rising (${weightStart.toFixed(1)} → ${weightLatest.toFixed(1)} kg) · Target ${targetWeight.toFixed(1)} kg`,
      };
    }
    return {
      tone: 'moderate',
      badge: 'Weight Trend Watch',
      title: 'Weight is rising — keep avoiding oily food',
      message: `Your weight has been trending upward (${weightStart.toFixed(1)} kg → ${weightLatest.toFixed(1)} kg${bmiNote}) while your target is ${targetWeight.toFixed(1)} kg.${oilyExtra} Choosing a lighter meal like this (${healthiness.score}/10) is a smart move — continue cutting down on oily and fried foods to protect your BMI and health condition.`,
      healthiness,
      statsSummary: `Weight rising (${weightStart.toFixed(1)} → ${weightLatest.toFixed(1)} kg) · Target ${targetWeight.toFixed(1)} kg`,
    };
  }

  // 2. New user or seldom logs food (not enough history for habit interpretation)
  if (totalRecent < 3) {
    if (healthiness.level === 'healthy') {
      return {
        tone: 'healthy',
        badge: 'AI Food Check',
        title: 'This food is healthy',
        message: `This meal scores ${healthiness.score}/10 — a healthy, balanced choice (${currentMeal.kcal} kcal, ${currentMeal.protein}g protein, ${currentMeal.fat}g fat). Log more meals over the next few days so I can give you deeper personalized trend advice.`,
        healthiness,
        statsSummary: 'New / light log history · Based on this meal',
      };
    }
    if (healthiness.level === 'moderate') {
      return {
        tone: 'moderate',
        badge: 'AI Food Check',
        title: 'Moderately healthy choice',
        message: `This meal scores ${healthiness.score}/10 (${currentMeal.kcal} kcal, ${currentMeal.fat}g fat) — fairly balanced${healthiness.isOily ? ', though a bit oily' : ''}. Pairing it with extra vegetables or watching heavy gravy helps. Log more meals to unlock personalized pattern advice.`,
        healthiness,
        statsSummary: 'New / light log history · Based on this meal',
      };
    }
    return {
      tone: 'warning',
      badge: 'AI Food Check',
      title: 'This food is not that healthy',
      message: `This meal scores ${healthiness.score}/10 — it is relatively ${healthiness.isOily ? 'oily/high-fat' : 'calorie-dense'} (${currentMeal.kcal} kcal, ${currentMeal.fat}g fat) and not that healthy for everyday eating. Consider trimming the portion or balancing your next meal with lean protein and veggies.`,
      healthiness,
      statsSummary: 'New / light log history · Based on this meal',
    };
  }

  // 3. Recently always eats oily / high-fat food
  if (frequentlyOily) {
    if (healthiness.isOily || healthiness.level === 'unhealthy') {
      return {
        tone: 'warning',
        badge: 'Oily Intake Warning',
        title: 'Frequent oily food can affect your BMI & health',
        message: `${oilyRecentCount} of your last ${totalRecent} logged meals were oily or high-fat${bmiNote}. Regularly eating oily food can increase your BMI, strain heart health, and affect your overall health condition. Try choosing steamed, grilled, or clear-soup dishes for your next few meals — or select a smaller portion below.`,
        healthiness,
        statsSummary: `${oilyRecentCount}/${totalRecent} recent meals oily or indulgent`,
      };
    }
    return {
      tone: 'healthy',
      badge: 'Good Balance Reset',
      title: 'Nice lighter swap after recent oily meals',
      message: `You had ${oilyRecentCount} oily or high-fat meals out of your last ${totalRecent} logs${bmiNote}. Picking a cleaner option like this (${healthiness.score}/10) helps offset that pattern and protects your BMI and health condition — keep it up!`,
      healthiness,
      statsSummary: `${oilyRecentCount}/${totalRecent} recent meals oily · Lighter choice`,
    };
  }

  // 4. Usually eats healthy, and now having a cheat meal once in a while
  if (consistentlyHealthy && (healthiness.isCheatMeal || healthiness.isOily)) {
    return {
      tone: 'cheat',
      badge: 'Cheat Meal Approved',
      title: 'It’s good to have a cheat meal once in a while!',
      message: `You've been eating very consistently (${healthyRecentCount} of your last ${totalRecent} meals were healthy${bmiNote}). Enjoying a treat or cheat meal once in a while is completely healthy and helps keep your diet sustainable long-term — savour it guilt-free and get back to balanced meals next!`,
      healthiness,
      statsSummary: `${healthyRecentCount}/${totalRecent} recent meals healthy · Occasional treat`,
    };
  }

  // 5. Consistently eats healthy and this meal is healthy/moderate too
  if (consistentlyHealthy) {
    return {
      tone: 'healthy',
      badge: 'Healthy Streak',
      title: 'Great consistency — your healthy habit is paying off',
      message: `${healthyRecentCount} of your last ${totalRecent} meals were healthy, and this meal (${healthiness.score}/10) keeps your momentum going${bmiNote}. Staying consistent like this supports a healthy BMI and steady energy levels.`,
      healthiness,
      statsSummary: `${healthyRecentCount}/${totalRecent} recent meals healthy`,
    };
  }

  // 6. Balanced / mixed recent history
  if (healthiness.level === 'healthy') {
    return {
      tone: 'healthy',
      badge: 'AI Nutrition Tip',
      title: 'Healthy meal choice',
      message: `This meal scores ${healthiness.score}/10 (${currentMeal.kcal} kcal, ${currentMeal.protein}g protein) — a solid, nutritious pick that supports your daily target${bmiNote}.`,
      healthiness,
      statsSummary: `Last ${totalRecent} meals: ${healthyRecentCount} healthy · ${oilyRecentCount} oily`,
    };
  }
  if (healthiness.level === 'moderate') {
    return {
      tone: 'moderate',
      badge: 'AI Nutrition Tip',
      title: 'Balanced enough — watch oil & portion size',
      message: `This meal scores ${healthiness.score}/10 (${currentMeal.kcal} kcal, ${currentMeal.fat}g fat). It fits fine into a balanced day${bmiNote} — just keep an eye on sauces or fried sides if you want to stay lighter.`,
      healthiness,
      statsSummary: `Last ${totalRecent} meals: ${healthyRecentCount} healthy · ${oilyRecentCount} oily`,
    };
  }
  return {
    tone: 'warning',
    badge: 'AI Nutrition Tip',
    title: 'Higher in oil / calories — enjoy mindfully',
    message: `This meal scores ${healthiness.score}/10 (${currentMeal.kcal} kcal, ${currentMeal.fat}g fat) and is not that healthy for frequent eating${bmiNote}. Try balancing the rest of today with a lighter, vegetable-rich meal or adjusting the portion above.`,
    healthiness,
    statsSummary: `Last ${totalRecent} meals: ${healthyRecentCount} healthy · ${oilyRecentCount} oily`,
  };
}
