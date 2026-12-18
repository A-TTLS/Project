import { supabase } from './supabaseClient';

// Member 5 · iPhone step sync (database/member5_step_sync.sql).
// The user copies a private sync code into the "CalorieSnap Steps" Apple Shortcut,
// which reads today's steps from Apple Health and calls the sync_steps RPC.

/** iCloud link of the shared Apple Shortcut. Fill in once the shortcut is published. */
export const IOS_SHORTCUT_URL = '';

export interface StepSyncInfo {
  code: string;
  lastSyncedAt: Date | null;
  lastSteps: number | null;
}

/** The signed-in user's sync code (created on first use). Null when signed out. */
export async function getStepSyncInfo(): Promise<StepSyncInfo | null> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;

  const { data, error } = await supabase.rpc('get_step_sync_code');
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return null;

  return {
    code: row.code,
    lastSyncedAt: row.last_synced_at ? new Date(row.last_synced_at) : null,
    lastSteps: row.last_steps ?? null,
  };
}

/** Makes a new code; the old one stops working straight away. */
export async function resetStepSyncCode(): Promise<string> {
  const { data, error } = await supabase.rpc('reset_step_sync_code');
  if (error) throw error;
  return data as string;
}
