import { Capacitor } from '@capacitor/core';
import { HealthFitness } from '@capacitor/health-fitness';

// Member 5 · Automatic steps from the phone.
// Android app (Capacitor) → reads today's steps from Health Connect.
// Browser / iPhone home-screen app → not available; the Steps card stays manual.

/** True only inside the Android app build. */
export function canAutoTrackSteps(): boolean {
  return Capacitor.getPlatform() === 'android';
}

let permissionAsked = false;

/** Asks Health Connect for read access to steps (once per app session). */
export async function requestStepsPermission(): Promise<void> {
  if (permissionAsked) return;
  const off = JSON.stringify({ IsActive: false, AccessType: 'READ' });
  await HealthFitness.requestHealthPermissions({
    customPermissions: JSON.stringify([{ Variable: 'STEPS', AccessType: 'READ' }]),
    allVariables: off,
    fitnessVariables: off,
    healthVariables: off,
    profileVariables: off,
    workoutVariables: off,
  });
  permissionAsked = true;
}

/** Native date parser only accepts "yyyy-MM-dd'T'HH:mm:ssZ" (no milliseconds). */
const isoDate = (d: Date) => d.toISOString().split('.')[0] + 'Z';

/** Total steps since local midnight, as recorded by Health Connect. */
export async function readTodaySteps(): Promise<number> {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date();

  const { results } = await HealthFitness.getData({
    parameters: JSON.stringify({
      Variable: 'STEPS',
      StartDate: isoDate(start),
      EndDate: isoDate(end),
      TimeUnit: 'DAY',
      OperationType: 'SUM',
      TimeUnitLength: 1,
      AdvancedQueryReturnType: 'ALL_DATA',
      AdvancedQueryResultType: 'RAW_DATA',
    }),
  });

  console.info('[steps] Health Connect result:', results);
  return Math.round(sumValues(JSON.parse(results ?? '[]')));
}

/**
 * The plugin returns "result blocks" as JSON. Walk the structure and add up
 * every numeric entry inside a `values` / `Values` array, so we don't depend
 * on the exact casing of the native library's field names.
 */
function sumValues(node: unknown): number {
  if (Array.isArray(node)) return node.reduce((s: number, n) => s + sumValues(n), 0);
  if (!node || typeof node !== 'object') return 0;

  let total = 0;
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    if (/^values$/i.test(key) && Array.isArray(value)) {
      total += value.reduce((s: number, v) => s + (typeof v === 'number' ? v : Number(v) || 0), 0);
    } else if (value && typeof value === 'object') {
      total += sumValues(value);
    }
  }
  return total;
}
