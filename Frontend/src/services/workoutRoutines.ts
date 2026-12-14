import { supabase, isSupabaseConfigured } from './supabaseClient';

// CalorieSnap · Workouts (SCRUM-76)
// Quick-start routines with simple how-to steps, the calorie estimate the Home
// tile and the Workouts page share, and a read of recent workout days.
// Workouts are stored per day in daily_metrics (workout_minutes,
// workout_calories_burned, workout_label), so nothing new is needed in the database.

export type RoutineLevel = 'Easy' | 'Moderate' | 'Hard';

export interface RoutineStep {
  title: string;
  detail: string;
  /** Rough minutes for this step, used to highlight the current step while the timer runs. */
  mins: number;
}

export interface Routine {
  id: string;
  name: string;
  /** What gets saved as the day's workout label, and drives the calorie estimate. */
  label: string;
  minutes: number;
  level: RoutineLevel;
  icon: 'walk' | 'jump' | 'barbell' | 'run' | 'badminton' | 'stretch';
  /** Tile colour, from the app palette (same tints as the Home tiles). */
  tint: string;
  blurb: string;
  steps: RoutineStep[];
}

export const ROUTINES: Routine[] = [
  {
    id: 'campus-walk',
    name: 'Campus walk',
    label: 'Campus walk',
    minutes: 30,
    level: 'Easy',
    icon: 'walk',
    tint: '#F0FDF4',
    blurb: 'A brisk loop between classes. No kit needed.',
    steps: [
      { title: 'Warm up', detail: 'Walk at an easy pace and roll your shoulders.', mins: 3 },
      { title: 'Brisk loop', detail: 'Walk fast enough that talking takes a little effort. Take the stairs, not the lift.', mins: 24 },
      { title: 'Cool down', detail: 'Slow right down, then stretch your calves for 30 seconds each side.', mins: 3 },
    ],
  },
  {
    id: 'home-hiit',
    name: 'Hostel room HIIT',
    label: 'Home HIIT',
    minutes: 15,
    level: 'Hard',
    icon: 'jump',
    tint: '#FCE1D9',
    blurb: 'Short and sweaty. Fits beside your bed.',
    steps: [
      { title: 'Warm up', detail: 'Jumping jacks or marching on the spot.', mins: 2 },
      { title: 'Squats', detail: '40 seconds on, 20 seconds rest. Twice.', mins: 2 },
      { title: 'Push-ups', detail: '40 on, 20 off, twice. Knees down is fine.', mins: 2 },
      { title: 'Mountain climbers', detail: '40 on, 20 off, twice. Keep your hips low.', mins: 2 },
      { title: 'Lunges', detail: '40 on, 20 off, twice. Swap legs each rep.', mins: 2 },
      { title: 'Plank', detail: 'Hold 30 seconds, rest 30. Three times.', mins: 3 },
      { title: 'Stretch', detail: 'Hamstrings, quads and chest, 20 seconds each.', mins: 2 },
    ],
  },
  {
    id: 'gym-full-body',
    name: 'Gym full body',
    label: 'Gym strength',
    minutes: 45,
    level: 'Moderate',
    icon: 'barbell',
    tint: '#FCE1D9',
    blurb: 'One session that works everything. Good for beginners.',
    steps: [
      { title: 'Warm up', detail: '5 minutes on the bike or treadmill.', mins: 5 },
      { title: 'Squats', detail: '3 sets of 10. Pick a weight you could lift 12 times.', mins: 8 },
      { title: 'Chest press or push-ups', detail: '3 sets of 10.', mins: 8 },
      { title: 'Rows', detail: '3 sets of 10 on the cable or with dumbbells.', mins: 8 },
      { title: 'Shoulder press', detail: '3 sets of 10 with light dumbbells.', mins: 7 },
      { title: 'Plank and stretch', detail: '3 planks of 30 seconds, then stretch.', mins: 9 },
    ],
  },
  {
    id: 'easy-run',
    name: 'Easy run',
    label: 'Running',
    minutes: 25,
    level: 'Moderate',
    icon: 'run',
    tint: '#F0FDF4',
    blurb: 'Run, walk when you need to. Distance does not matter.',
    steps: [
      { title: 'Walk', detail: 'Brisk walk to warm up.', mins: 5 },
      { title: 'Run and walk', detail: 'Run 3 minutes, walk 1. Repeat. Slow down if you cannot talk.', mins: 16 },
      { title: 'Cool down', detail: 'Walk, then stretch calves and thighs.', mins: 4 },
    ],
  },
  {
    id: 'badminton',
    name: 'Badminton',
    label: 'Badminton',
    minutes: 60,
    level: 'Moderate',
    icon: 'badminton',
    tint: '#FFEFA0',
    blurb: 'A game with friends at the sports hall.',
    steps: [
      { title: 'Warm up', detail: 'Side shuffles, arm circles and a few easy rallies.', mins: 8 },
      { title: 'Rally and play', detail: 'Singles or doubles. Drink water between games.', mins: 45 },
      { title: 'Cool down', detail: 'Stretch shoulders, wrists and calves.', mins: 7 },
    ],
  },
  {
    id: 'stretch',
    name: 'Desk-break stretch',
    label: 'Stretching',
    minutes: 10,
    level: 'Easy',
    icon: 'stretch',
    tint: '#D8EDF8',
    blurb: 'Undo a long study session.',
    steps: [
      { title: 'Neck and shoulders', detail: 'Slow neck tilts and shoulder rolls.', mins: 2 },
      { title: 'Chest opener', detail: 'Clasp hands behind your back and lift gently.', mins: 2 },
      { title: 'Hip flexors', detail: 'Lunge stretch, 30 seconds each side.', mins: 2 },
      { title: 'Hamstrings', detail: 'Reach for your toes, knees soft.', mins: 2 },
      { title: 'Breathe', detail: 'Sit tall and take ten slow breaths.', mins: 2 },
    ],
  },
];

/** A short, general list for people who have not logged much yet. Anything else goes in "Other". */
export const COMMON_WORKOUT_TYPES = ['Walking', 'Running', 'Strength', 'Cycling', 'Swimming', 'Yoga'];

const TYPES_KEY = 'caloriesnap_workout_types';
const HIDDEN_KEY = 'caloriesnap_workout_types_hidden';
const MAX_SAVED = 12;
const MAX_FROM_HISTORY = 6;
// Old placeholder names that should never show up as "your" workouts
const IGNORED_TYPES = new Set(['workout', 'afternoon strength']);

// "My workouts" lives on this device (localStorage), so it needs no database change.
function readList(key: string): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
function writeList(key: string, list: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch { }
}
// Tidy spacing and start with a capital, so "muay thai" shows as "Muay thai"
const norm = (t: string) => {
  const clean = (t || '').trim().replace(/\s+/g, ' ');
  return clean.charAt(0).toUpperCase() + clean.slice(1);
};
const same = (a: string, b: string) => norm(a).toLowerCase() === norm(b).toLowerCase();

/** Add a workout name to the front of My workouts (also used after every log). */
export function addWorkoutType(label: string) {
  const clean = norm(label).slice(0, 30);
  if (!clean || IGNORED_TYPES.has(clean.toLowerCase())) return;
  writeList(TYPES_KEY, [clean, ...readList(TYPES_KEY).filter((t) => !same(t, clean))].slice(0, MAX_SAVED));
  writeList(HIDDEN_KEY, readList(HIDDEN_KEY).filter((t) => !same(t, clean)));
}

/** Logged workouts are remembered the same way as ones added by hand. */
export const rememberWorkoutType = addWorkoutType;

/** Take a name out of My workouts. It also stops coming back from history. */
export function removeWorkoutType(label: string) {
  writeList(TYPES_KEY, readList(TYPES_KEY).filter((t) => !same(t, label)));
  writeList(HIDDEN_KEY, [norm(label), ...readList(HIDDEN_KEY).filter((t) => !same(t, label))].slice(0, 50));
}

/** Rename a workout in place. Past days keep the name they were logged with. */
export function renameWorkoutType(from: string, to: string) {
  const clean = norm(to).slice(0, 30);
  if (!clean || same(from, clean)) return;
  const saved = readList(TYPES_KEY);
  const at = saved.findIndex((t) => same(t, from));
  const without = saved.filter((t) => !same(t, from) && !same(t, clean));
  if (at >= 0) without.splice(Math.min(at, without.length), 0, clean);
  else without.unshift(clean);
  writeList(TYPES_KEY, without.slice(0, MAX_SAVED));
  writeList(HIDDEN_KEY, [norm(from), ...readList(HIDDEN_KEY).filter((t) => !same(t, from) && !same(t, clean))].slice(0, 50));
}

/**
 * The Type chips for one person: My workouts (added by hand or logged on this
 * device, then names from their history that they have not removed), then
 * common ones they have not used yet.
 */
export function workoutTypesFor(historyLabels: string[]): { mine: string[]; common: string[] } {
  const hidden = readList(HIDDEN_KEY).map((t) => t.toLowerCase());
  const seen = new Set<string>();
  const mine: string[] = [];
  const take = (t: string) => {
    const clean = norm(t);
    const key = clean.toLowerCase();
    if (!clean || IGNORED_TYPES.has(key) || hidden.includes(key) || seen.has(key)) return false;
    seen.add(key);
    mine.push(clean);
    return true;
  };
  readList(TYPES_KEY).forEach(take);
  let fromHistory = 0;
  for (const t of historyLabels) {
    if (fromHistory >= MAX_FROM_HISTORY) break;
    if (take(t)) fromHistory++;
  }
  const common = COMMON_WORKOUT_TYPES.filter((t) => !seen.has(t.toLowerCase()));
  return { mine, common };
}

export type Intensity = 'Light' | 'Moderate' | 'Hard';
/** How much harder or easier than a normal session of the same type. */
export const INTENSITY_FACTOR: Record<Intensity, number> = { Light: 0.75, Moderate: 1, Hard: 1.3 };

/** MET (energy cost) for a workout type at normal effort. */
export function metFor(workoutType: string): number {
  const label = (workoutType || '').toLowerCase();
  if (label.includes('push') || label.includes('strength') || label.includes('gym') || label.includes('weight')) return 4.5;
  if (label.includes('cycl') || label.includes('bike') || label.includes('spin')) return 6.8;
  if (label.includes('pilates') || label.includes('yoga') || label.includes('stretch')) return 3.2;
  if (label.includes('run') || label.includes('jog') || label.includes('hiit') || label.includes('cardio')) return 8.0;
  if (label.includes('walk') || label.includes('stroll') || label.includes('hik')) return 3.5;
  if (label.includes('badminton') || label.includes('futsal') || label.includes('sport') || label.includes('swim')) return 7.0;
  return 4.0;
}

/** kcal = MET × weight (kg) × hours */
export function kcalFromMet(minutes: number, met: number, weightKg = 55): number {
  const mins = Math.max(0, Number(minutes) || 0);
  if (mins <= 0) return 0;
  const w = Number(weightKg) > 0 ? Number(weightKg) : 55;
  return Math.max(1, Math.round(met * w * (mins / 60)));
}

/**
 * Estimates kcal burned from minutes + workout type + current weight (kg).
 * Formula: kcal = MET * weightKg * (minutes / 60)
 */
export function estimateWorkoutCalories(minutes: number, workoutType: string, weightKg = 55): number {
  return kcalFromMet(minutes, metFor(workoutType), weightKg);
}

export interface WorkoutDay {
  /** Local date, YYYY-MM-DD */
  date: string;
  minutes: number;
  kcal: number;
  label: string;
}

/** Workout days from `since` (YYYY-MM-DD) to today, newest first. Null when signed out. */
export async function getWorkoutDays(since: string): Promise<WorkoutDay[] | null> {
  if (!isSupabaseConfigured) return null;
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data, error } = await supabase
    .from('daily_metrics')
    .select('metric_date, workout_minutes, workout_calories_burned, workout_label')
    .eq('user_id', auth.user.id)
    .gte('metric_date', since)
    .order('metric_date', { ascending: false });
  if (error) throw error;
  return (data ?? [])
    .map((r) => ({
      date: r.metric_date as string,
      minutes: Number(r.workout_minutes) || 0,
      kcal: Number(r.workout_calories_burned) || 0,
      label: (r.workout_label as string) || 'Workout',
    }))
    .filter((d) => d.minutes > 0 || d.kcal > 0);
}

export interface WorkoutSession {
  id: string;
  /** Local date, YYYY-MM-DD */
  date: string;
  loggedAt: string;
  label: string;
  minutes: number;
  kcal: number;
  intensity: string | null;
}

/**
 * Every logged session from `since` (YYYY-MM-DD), newest first.
 * Null when signed out or when the workout_sessions table does not exist yet.
 */
export async function getWorkoutSessions(since: string): Promise<WorkoutSession[] | null> {
  if (!isSupabaseConfigured) return null;
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data, error } = await supabase
    .from('workout_sessions')
    .select('id, session_date, logged_at, label, minutes, kcal, intensity')
    .eq('user_id', auth.user.id)
    .gte('session_date', since)
    .order('logged_at', { ascending: false });
  if (error) return null; // table not created yet: fall back to daily totals
  return (data ?? []).map((r) => ({
    id: r.id as string,
    date: r.session_date as string,
    loggedAt: r.logged_at as string,
    label: (r.label as string) || 'Workout',
    minutes: Number(r.minutes) || 0,
    kcal: Number(r.kcal) || 0,
    intensity: (r.intensity as string) ?? null,
  }));
}

