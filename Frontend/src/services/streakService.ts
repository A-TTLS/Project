import { supabase } from './supabaseClient';

// Member 5 · SCRUM-40: my logging streak (database/member5_streak.sql).

export interface StreakSummary {
  current_streak: number;
  longest_streak: number;
  total_days: number;
  logged_today: boolean;
  /** Logged days in the last 35 days, as 'YYYY-MM-DD' (Malaysian dates). */
  recent_days: string[];
}

/** Returns null when nobody is signed in. */
export async function getStreakSummary(): Promise<StreakSummary | null> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;

  const { data, error } = await supabase.rpc('my_streak_summary');
  if (error) throw error;
  const row = (data ?? [])[0];
  return row
    ? { ...row, recent_days: row.recent_days ?? [] }
    : { current_streak: 0, longest_streak: 0, total_days: 0, logged_today: false, recent_days: [] };
}
