import { supabase } from './supabaseClient';

// Member 5 · Trend → Meal Calendar (SCRUM-63).
// Reads the signed-in user's own rows from `meals` and `daily_metrics`
// (existing RLS already limits both tables to the owner), then groups them per day.

export type MealCategory = 'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks';
export const MEAL_CATEGORIES: MealCategory[] = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];

export interface CalendarMeal {
  id: string;
  name: string;
  category: MealCategory;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  time: string;
}

export interface CalendarDay {
  /** Local date, YYYY-MM-DD */
  date: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  waterMl: number;
  steps: number;
  burned: number;
  meals: CalendarMeal[];
}

export interface CalendarMonth {
  days: Record<string, CalendarDay>;
  target: number;
}

/** Daily status used for the coloured dot under each date. */
export type DayStatus = 'none' | 'under' | 'on' | 'over';

/** "On target" means within ±10% of the daily calorie target. */
export function dayStatus(kcal: number, target: number): DayStatus {
  if (kcal <= 0) return 'none';
  if (kcal < target * 0.9) return 'under';
  if (kcal > target * 1.1) return 'over';
  return 'on';
}

/** Local calendar date as YYYY-MM-DD (not UTC, so late-night meals stay on the right day). */
export function dateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function emptyDay(date: string): CalendarDay {
  return { date, kcal: 0, protein: 0, carbs: 0, fat: 0, waterMl: 0, steps: 0, burned: 0, meals: [] };
}

/** Returns null when nobody is signed in, so the calendar can show demo data. */
export async function getCalendarMonth(year: number, month: number): Promise<CalendarMonth | null> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return null;

  const start = new Date(year, month, 1);
  const end = new Date(year, month + 1, 1);

  const [meals, metrics, profile] = await Promise.all([
    supabase
      .from('meals')
      .select('id, name, category, calories, protein_g, carbs_g, fat_g, logged_at')
      .eq('user_id', user.id)
      .gte('logged_at', start.toISOString())
      .lt('logged_at', end.toISOString())
      .order('logged_at', { ascending: true }),
    supabase
      .from('daily_metrics')
      .select('metric_date, water_ml, steps_count, workout_calories_burned')
      .eq('user_id', user.id)
      .gte('metric_date', dateKey(start))
      .lt('metric_date', dateKey(end)),
    supabase.from('profiles').select('daily_calorie_target').eq('id', user.id).single(),
  ]);
  if (meals.error) throw meals.error;
  if (metrics.error) throw metrics.error;

  const days: Record<string, CalendarDay> = {};
  const dayFor = (key: string) => (days[key] ??= emptyDay(key));

  for (const m of meals.data ?? []) {
    const when = new Date(m.logged_at);
    const day = dayFor(dateKey(when));
    const meal: CalendarMeal = {
      id: m.id,
      name: m.name,
      category: m.category as MealCategory,
      kcal: Number(m.calories) || 0,
      protein: Number(m.protein_g) || 0,
      carbs: Number(m.carbs_g) || 0,
      fat: Number(m.fat_g) || 0,
      time: when.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
    };
    day.meals.push(meal);
    day.kcal += meal.kcal;
    day.protein += meal.protein;
    day.carbs += meal.carbs;
    day.fat += meal.fat;
  }

  for (const r of metrics.data ?? []) {
    const day = dayFor(r.metric_date);
    day.waterMl = r.water_ml ?? 0;
    day.steps = r.steps_count ?? 0;
    day.burned = r.workout_calories_burned ?? 0;
  }

  return { days, target: profile.data?.daily_calorie_target || 1850 };
}
