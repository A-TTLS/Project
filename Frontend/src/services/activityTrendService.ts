import { supabase } from './supabaseClient';
import type { TrendRange } from './trendsService';

// Trend → Water intake and Daily steps charts.
// Reads the per-day rows in daily_metrics and groups them the same way as the
// Calorie intake chart: Week = each day this week, Month = last 5 weeks,
// 6 Months = last 6 calendar months. Averages only count days with something logged.

export type ActivityMetric = 'water' | 'steps';

export interface ActivityBar {
  key: string;
  label: string;
  /** Week: that day's value. Month / 6 Months: average per logged day. */
  value: number;
  daysLogged: number;
  /** Days in this bar that reached the goal. */
  daysOnGoal: number;
  isCurrent: boolean;
}

const COLUMN: Record<ActivityMetric, 'water_ml' | 'steps_count'> = {
  water: 'water_ml',
  steps: 'steps_count',
};

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function dayKey(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function startOfWeek(d: Date): Date {
  const s = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  s.setDate(s.getDate() - ((s.getDay() + 6) % 7)); // Monday
  return s;
}

interface Bucket {
  key: string;
  label: string;
  start: Date;
  end: Date; // exclusive
  isCurrent: boolean;
}

/** The bars for a range, oldest first, ending with the one that contains today. */
export function bucketsFor(range: TrendRange, today = new Date()): Bucket[] {
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (range === 'week') {
    const mon = startOfWeek(t);
    return WEEKDAYS.map((label, i) => {
      const start = new Date(mon);
      start.setDate(mon.getDate() + i);
      const end = new Date(start);
      end.setDate(start.getDate() + 1);
      return { key: dayKey(start), label, start, end, isCurrent: dayKey(start) === dayKey(t) };
    });
  }
  if (range === 'month') {
    const thisMon = startOfWeek(t);
    return [4, 3, 2, 1, 0].map((back) => {
      const start = new Date(thisMon);
      start.setDate(thisMon.getDate() - back * 7);
      const end = new Date(start);
      end.setDate(start.getDate() + 7);
      return { key: dayKey(start), label: back === 0 ? 'Now' : `${start.getDate()} ${MONTHS[start.getMonth()]}`, start, end, isCurrent: back === 0 };
    });
  }
  return [5, 4, 3, 2, 1, 0].map((back) => {
    const start = new Date(t.getFullYear(), t.getMonth() - back, 1);
    const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
    return { key: dayKey(start), label: MONTHS[start.getMonth()], start, end, isCurrent: back === 0 };
  });
}

/** Turns per-day values into bars. Exported so demo data uses the same maths. */
export function toBars(range: TrendRange, perDay: Record<string, number>, goal: number, today = new Date()): ActivityBar[] {
  return bucketsFor(range, today).map((b) => {
    let sum = 0;
    let daysLogged = 0;
    let daysOnGoal = 0;
    for (const d = new Date(b.start); d < b.end; d.setDate(d.getDate() + 1)) {
      const v = perDay[dayKey(d)] ?? 0;
      if (v > 0) {
        sum += v;
        daysLogged += 1;
        if (goal > 0 && v >= goal) daysOnGoal += 1;
      }
    }
    const value = range === 'week' ? sum : daysLogged ? Math.round(sum / daysLogged) : 0;
    return { key: b.key, label: b.label, value, daysLogged, daysOnGoal, isCurrent: b.isCurrent };
  });
}

/** Returns null when nobody is signed in, so the card can show demo bars. */
export async function getActivityHistory(
  metric: ActivityMetric,
  range: TrendRange,
  goal: number,
): Promise<ActivityBar[] | null> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;

  const buckets = bucketsFor(range);
  const from = dayKey(buckets[0].start);
  const to = dayKey(buckets[buckets.length - 1].end);
  const column = COLUMN[metric];

  const { data, error } = await supabase
    .from('daily_metrics')
    .select(`metric_date, ${column}`)
    .eq('user_id', auth.user.id)
    .gte('metric_date', from)
    .lt('metric_date', to);
  if (error) throw error;

  const perDay: Record<string, number> = {};
  for (const row of (data ?? []) as Record<string, unknown>[]) {
    perDay[String(row.metric_date)] = Number(row[column]) || 0;
  }
  return toBars(range, perDay, goal);
}
