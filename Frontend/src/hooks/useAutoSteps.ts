import { useCallback, useEffect, useRef, useState } from 'react';
import { canAutoTrackSteps, readTodaySteps, requestStepsPermission } from '../services/stepsSyncService';

// Keeps today's steps in sync with Health Connect while the Android app is open.
// Syncs shortly after Home opens, whenever the app comes back to the foreground,
// and every 5 minutes. Does nothing in the browser or on iPhone.

export type AutoStepsStatus = 'off' | 'syncing' | 'synced' | 'error';

const FIRST_SYNC_DELAY_MS = 3000; // let today's metrics load from Supabase first
const SYNC_EVERY_MS = 5 * 60 * 1000;

export function useAutoSteps(currentSteps: number, addSteps: (amount: number) => Promise<void>) {
  const enabled = canAutoTrackSteps();
  const [status, setStatus] = useState<AutoStepsStatus>(enabled ? 'syncing' : 'off');
  const [lastSynced, setLastSynced] = useState<Date | null>(null);

  // Refs so the timers always see the latest values without re-subscribing.
  const currentRef = useRef(currentSteps);
  const addRef = useRef(addSteps);
  currentRef.current = currentSteps;
  addRef.current = addSteps;
  const running = useRef(false);

  const sync = useCallback(async () => {
    if (!enabled || running.current) return;
    running.current = true;
    setStatus('syncing');
    try {
      await requestStepsPermission();
      const phoneSteps = await readTodaySteps();
      // Health Connect is the source of truth: only top up, never go backwards.
      const missing = phoneSteps - currentRef.current;
      if (missing > 0) await addRef.current(missing);
      setLastSynced(new Date());
      setStatus('synced');
    } catch (err) {
      console.warn('[steps] Health Connect sync failed:', err);
      setStatus('error');
    } finally {
      running.current = false;
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    const first = window.setTimeout(() => void sync(), FIRST_SYNC_DELAY_MS);
    const every = window.setInterval(() => void sync(), SYNC_EVERY_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void sync();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(every);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled, sync]);

  return { enabled, status, lastSynced, sync };
}
