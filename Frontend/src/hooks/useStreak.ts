import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../services/supabaseClient';
import { getStreakSummary, type StreakSummary } from '../services/streakService';

// Loads the streak summary each time the screen opens, and again on sign-in/out.
// summary is null while loading, when signed out, or if loading failed.

export function useStreak(): { summary: StreakSummary | null; loading: boolean; reload: () => Promise<void> } {
  const [summary, setSummary] = useState<StreakSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setSummary(await getStreakSummary());
    } catch {
      setSummary(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') void reload();
    });
    return () => data.subscription.unsubscribe();
  }, [reload]);

  return { summary, loading, reload };
}
