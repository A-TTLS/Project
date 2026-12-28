import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../services/supabaseClient';
import {
  dateKey,
  emptyDay,
  getCalendarMonth,
  type CalendarDay,
  type CalendarMeal,
} from '../services/calendarService';

// Loads one month of the Meal Calendar.
// isLive is false when nobody is signed in; the calendar then shows demo days.

export interface MealCalendarState {
  isLive: boolean;
  loading: boolean;
  error: string | null;
  days: Record<string, CalendarDay>;
  target: number;
  reload: () => Promise<void>;
}

/** `refreshKey` lets the screen reload the month when today's meals change. */
export function useMealCalendar(year: number, month: number, refreshKey = 0): MealCalendarState {
  const [isLive, setIsLive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [days, setDays] = useState<Record<string, CalendarDay>>({});
  const [target, setTarget] = useState(1850);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getCalendarMonth(year, month);
      if (!result) {
        setIsLive(false);
        setTarget(1850);
        setDays(demoMonth(year, month));
        return;
      }
      setIsLive(true);
      setTarget(result.target);
      setDays(result.days);
    } catch (err) {
      setError(err instanceof Error ? err.message : String((err as { message?: string })?.message ?? err));
    } finally {
      setLoading(false);
    }
  }, [year, month]);

  useEffect(() => {
    void reload();
  }, [reload, refreshKey]);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') void reload();
    });
    return () => data.subscription.unsubscribe();
  }, [reload]);

  return { isLive, loading, error, days, target, reload };
}

export function toCalendarDateKey(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateKey(new Date());
  return dateKey(new Date(y, m - 1, d));
}

// ---------------------------------------------------------------------------
// Demo data (signed out): a believable month, fixed per date so it never jumps.

const DEMO_MEALS: Omit<CalendarMeal, 'id'>[] = [
  { name: 'Avocado & egg toast', category: 'Breakfast', kcal: 380, protein: 16, carbs: 32, fat: 20, time: '8:15 AM' },
  { name: 'Nasi lemak ayam', category: 'Breakfast', kcal: 520, protein: 22, carbs: 58, fat: 22, time: '8:40 AM' },
  { name: 'Hainanese chicken rice', category: 'Lunch', kcal: 580, protein: 32, carbs: 70, fat: 18, time: '12:45 PM' },
  { name: 'Mee goreng mamak', category: 'Lunch', kcal: 660, protein: 20, carbs: 84, fat: 26, time: '1:10 PM' },
  { name: 'Salmon nourish bowl', category: 'Dinner', kcal: 720, protein: 40, carbs: 62, fat: 30, time: '7:10 PM' },
  { name: 'Chicken soup & rice', category: 'Dinner', kcal: 540, protein: 34, carbs: 60, fat: 14, time: '7:30 PM' },
  { name: 'Berry yogurt & granola', category: 'Snacks', kcal: 240, protein: 10, carbs: 34, fat: 6, time: '4:00 PM' },
  { name: 'Kaya toast & teh tarik', category: 'Snacks', kcal: 330, protein: 7, carbs: 48, fat: 12, time: '4:30 PM' },
];

function demoMonth(year: number, month: number): Record<string, CalendarDay> {
  const today = new Date();
  const days: Record<string, CalendarDay> = {};
  const last = new Date(year, month + 1, 0).getDate();

  for (let d = 1; d <= last; d++) {
    const date = new Date(year, month, d);
    if (date > today) break;
    const seed = (year * 372 + month * 31 + d) % 7;
    if (seed === 3) continue;

    const key = dateKey(date);
    const day = emptyDay(key);
    const pick = (cat: number) => DEMO_MEALS[cat * 2 + ((seed + cat) % 2)];
    const picks = [pick(0), pick(1)];
    if (seed !== 2) picks.push(pick(2));
    if (seed === 0 || seed === 1 || seed === 5) picks.push(pick(3));

    picks.forEach((m, i) => {
      day.meals.push({ ...m, id: `${key}-${i}` });
      day.kcal += m.kcal;
      day.protein += m.protein;
      day.carbs += m.carbs;
      day.fat += m.fat;
    });
    day.waterMl = 1250 + seed * 150;
    day.steps = 4200 + seed * 900;
    day.burned = seed % 3 === 0 ? 0 : 120 + seed * 30;
    days[key] = day;
  }
  return days;
}