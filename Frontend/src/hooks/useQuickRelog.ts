import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../services/supabaseClient';
import {
  addFavourite,
  foodKey,
  getFavourites,
  getRecentFoods,
  removeFavourite,
  RECENT_LIMIT,
  type MealCategory,
  type QuickFood,
} from '../services/favouritesService';

// Recent foods + favourites for one-tap re-logging (SCRUM-16).
// Signed out: recent comes from today's local meals and favourites stay in memory.

interface LocalMeal {
  name: string;
  category: MealCategory;
  kcal: number;
  protein?: number;
  carbs?: number;
  fat?: number;
}

export interface QuickRelogState {
  isLive: boolean;
  loading: boolean;
  error: string | null;
  recent: QuickFood[];
  favourites: QuickFood[];
  isFavourite: (name: string) => boolean;
  toggleFavourite: (food: QuickFood) => Promise<{ success: boolean; message: string }>;
  reload: () => Promise<void>;
}

/** `todayMeals` doubles as the refresh trigger after a new meal is logged. */
export function useQuickRelog(todayMeals: LocalMeal[]): QuickRelogState {
  const [isLive, setIsLive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [recent, setRecent] = useState<QuickFood[]>([]);
  const [favourites, setFavourites] = useState<QuickFood[]>([]);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [r, f] = await Promise.all([getRecentFoods(), getFavourites()]);
      if (r === null || f === null) {
        setIsLive(false);
        return;
      }
      setIsLive(true);
      setRecent(r);
      setFavourites(f);
    } catch (err) {
      setError(err instanceof Error ? err.message : String((err as { message?: string })?.message ?? err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload, todayMeals.length]);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') setFavourites([]);
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') void reload();
    });
    return () => data.subscription.unsubscribe();
  }, [reload]);

  // Signed out: build "recent" from today's meals on this device.
  const localRecent = useMemo(() => {
    const seen = new Set<string>();
    const out: QuickFood[] = [];
    for (const m of todayMeals) {
      const key = foodKey(m.name || '');
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push({
        name: m.name,
        category: m.category,
        kcal: Number(m.kcal) || 0,
        protein: Number(m.protein) || 0,
        carbs: Number(m.carbs) || 0,
        fat: Number(m.fat) || 0,
      });
      if (out.length >= RECENT_LIMIT) break;
    }
    return out;
  }, [todayMeals]);

  const favKeys = useMemo(() => new Set(favourites.map((f) => foodKey(f.name))), [favourites]);
  const isFavourite = useCallback((name: string) => favKeys.has(foodKey(name)), [favKeys]);

  const toggleFavourite = useCallback(
    async (food: QuickFood) => {
      const existing = favourites.find((f) => foodKey(f.name) === foodKey(food.name));

      if (!isLive) {
        // Demo mode: keep favourites in memory only.
        setFavourites((prev) =>
          existing ? prev.filter((f) => f !== existing) : [{ ...food, favouriteId: undefined }, ...prev],
        );
        return { success: true, message: existing ? `Removed ${food.name}` : `Added ${food.name} (demo)` };
      }

      const res = existing?.favouriteId
        ? await removeFavourite(existing.favouriteId, food.name)
        : await addFavourite(food);
      if (res.success) await reload();
      return res;
    },
    [favourites, isLive, reload],
  );

  return {
    isLive,
    loading,
    error,
    recent: isLive ? recent : localRecent,
    favourites,
    isFavourite,
    toggleFavourite,
    reload,
  };
}
