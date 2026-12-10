import { supabase } from './supabaseClient';

// Member 5 · SCRUM-16 Re-log from recent foods and favourites.
// Recent foods come from the user's own `meals`; favourites live in `favourite_foods`
// (database/member5_favourites.sql). RLS limits both to the signed-in user.

export type MealCategory = 'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks';

export interface QuickFood {
  /** Favourite row id; undefined for recent foods that are not favourites. */
  favouriteId?: string;
  name: string;
  category: MealCategory;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export const RECENT_LIMIT = 10;

export const foodKey = (name: string) => name.trim().toLowerCase();

/** Latest distinct foods the user logged (newest first). Null when signed out. */
export async function getRecentFoods(): Promise<QuickFood[] | null> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;

  const { data, error } = await supabase
    .from('meals')
    .select('name, category, calories, protein_g, carbs_g, fat_g, logged_at')
    .eq('user_id', auth.user.id)
    .order('logged_at', { ascending: false })
    .limit(60);
  if (error) throw error;

  const seen = new Set<string>();
  const recent: QuickFood[] = [];
  for (const m of data ?? []) {
    const key = foodKey(m.name ?? '');
    if (!key || seen.has(key)) continue;
    seen.add(key);
    recent.push({
      name: m.name,
      category: m.category as MealCategory,
      kcal: Number(m.calories) || 0,
      protein: Number(m.protein_g) || 0,
      carbs: Number(m.carbs_g) || 0,
      fat: Number(m.fat_g) || 0,
    });
    if (recent.length >= RECENT_LIMIT) break;
  }
  return recent;
}

/** The user's favourites (newest first). Null when signed out. */
export async function getFavourites(): Promise<QuickFood[] | null> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;

  const { data, error } = await supabase
    .from('favourite_foods')
    .select('id, name, category, calories, protein_g, carbs_g, fat_g')
    .order('created_at', { ascending: false });
  if (error) throw error;

  return (data ?? []).map((f) => ({
    favouriteId: f.id,
    name: f.name,
    category: f.category as MealCategory,
    kcal: Number(f.calories) || 0,
    protein: Number(f.protein_g) || 0,
    carbs: Number(f.carbs_g) || 0,
    fat: Number(f.fat_g) || 0,
  }));
}

export async function addFavourite(food: QuickFood): Promise<{ success: boolean; message: string }> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { success: false, message: 'Sign in to save favourites' };

  const { error } = await supabase.from('favourite_foods').insert({
    user_id: auth.user.id,
    name: food.name.trim(),
    category: food.category,
    calories: Math.round(food.kcal),
    protein_g: food.protein,
    carbs_g: food.carbs,
    fat_g: food.fat,
  });
  if (error) {
    if (error.code === '23505') return { success: true, message: `${food.name} is already a favourite` };
    return { success: false, message: error.message };
  }
  return { success: true, message: `Added ${food.name} to favourites` };
}

export async function removeFavourite(favouriteId: string, name: string): Promise<{ success: boolean; message: string }> {
  const { error } = await supabase.from('favourite_foods').delete().eq('id', favouriteId);
  if (error) return { success: false, message: error.message };
  return { success: true, message: `Removed ${name} from favourites` };
}

/** Category for a re-log, based on the current local time. */
export function categoryForNow(d: Date = new Date()): MealCategory {
  const h = d.getHours();
  if (h >= 5 && h < 11) return 'Breakfast';
  if (h >= 11 && h < 15) return 'Lunch';
  if (h >= 17 && h < 22) return 'Dinner';
  return 'Snacks';
}
