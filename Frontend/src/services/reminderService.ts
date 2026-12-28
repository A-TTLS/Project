import type { MealItem } from '../context/AppContext';

export type ReminderSlotId = 'breakfast' | 'lunch' | 'dinner';

export interface ReminderSlotConfig {
  id: ReminderSlotId;
  category: 'Breakfast' | 'Lunch' | 'Dinner';
  hour: number; // 24-hour local time
  endHour: number; // exclusive window end
  timeLabel: string;
  emoji: string;
  waterPaceRatio: number; // expected fraction of daily water goal by this hour
}

export const REMINDER_SLOTS: ReminderSlotConfig[] = [
  {
    id: 'breakfast',
    category: 'Breakfast',
    hour: 9,
    endHour: 13,
    timeLabel: '9:00 AM',
    emoji: '🍳',
    waterPaceRatio: 0.25,
  },
  {
    id: 'lunch',
    category: 'Lunch',
    hour: 13,
    endHour: 19,
    timeLabel: '1:00 PM',
    emoji: '🥗',
    waterPaceRatio: 0.5,
  },
  {
    id: 'dinner',
    category: 'Dinner',
    hour: 19,
    endHour: 24,
    timeLabel: '7:00 PM',
    emoji: '🍽️',
    waterPaceRatio: 0.75,
  },
];

export interface ActiveReminderNotification {
  id: string;
  slotId: ReminderSlotId;
  title: string;
  body: string;
  emoji: string;
  timeLabel: string;
  needsMeal: boolean;
  needsWater: boolean;
}

export interface SlotScheduleStatus {
  slot: ReminderSlotConfig;
  mealLogged: boolean;
  waterOnTrack: boolean;
  isDueNow: boolean;
  alreadyNotified: boolean;
  statusLabel: string;
  message: string;
}

const SENT_STORAGE_PREFIX = 'caloriesnap_reminders_sent_';

function getTodayDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getSentReminderIds(now = new Date()): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`${SENT_STORAGE_PREFIX}${getTodayDateKey(now)}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function markReminderSent(slotId: ReminderSlotId, now = new Date()): void {
  if (typeof window === 'undefined') return;
  try {
    const key = `${SENT_STORAGE_PREFIX}${getTodayDateKey(now)}`;
    const existing = getSentReminderIds(now);
    if (!existing.includes(slotId)) {
      localStorage.setItem(key, JSON.stringify([...existing, slotId]));
    }
  } catch {
    /* ignore storage limits */
  }
}

export function hasLoggedMealCategory(todayMeals: MealItem[], category: 'Breakfast' | 'Lunch' | 'Dinner'): boolean {
  return (todayMeals || []).some(
    (m) => (m.category || '').toLowerCase() === category.toLowerCase()
  );
}

const SHORT_SLOT_BODY: Record<ReminderSlotId, string> = {
  breakfast: 'Start strong! 🍳 Log breakfast & water to keep your streak 🔥',
  lunch: 'Midday check-in 🥗 Log lunch & water to stay on track 🔥',
  dinner: 'Finish the day right 🍽️ Log dinner & water for your streak 🔥',
};

export function getShortReminderCopy(slotId: ReminderSlotId): { title: string; body: string } {
  const titleMap: Record<ReminderSlotId, string> = {
    breakfast: 'Breakfast Reminder',
    lunch: 'Lunch Reminder',
    dinner: 'Dinner Reminder',
  };
  return { title: titleMap[slotId], body: SHORT_SLOT_BODY[slotId] };
}

export function buildReminderForSlot(
  slot: ReminderSlotConfig,
  todayMeals: MealItem[],
  waterMl: number,
  waterGoalMl: number
): ActiveReminderNotification | null {
  const safeGoal = Math.max(500, Number(waterGoalMl) || 2000);
  const safeWater = Math.max(0, Math.round(Number(waterMl) || 0));
  const mealLogged = hasLoggedMealCategory(todayMeals, slot.category);
  const expectedWater = Math.round(safeGoal * slot.waterPaceRatio);
  const needsWater = safeWater < safeGoal && safeWater < expectedWater;

  if (!mealLogged) {
    const copy = getShortReminderCopy(slot.id);
    return {
      id: `${slot.id}-${Date.now()}`,
      slotId: slot.id,
      emoji: slot.emoji,
      timeLabel: slot.timeLabel,
      needsMeal: true,
      needsWater: safeWater < safeGoal,
      title: copy.title,
      body: copy.body,
    };
  }

  // Meal already logged, but user is behind on daily hydration pace
  if (needsWater) {
    return {
      id: `${slot.id}-water-${Date.now()}`,
      slotId: slot.id,
      emoji: '💧',
      timeLabel: slot.timeLabel,
      needsMeal: false,
      needsWater: true,
      title: 'Hydration Check',
      body: 'Stay hydrated! 💧 Log a quick glass of water.',
    };
  }

  return null;
}

/**
 * Checks whether any scheduled reminder (9 AM Breakfast, 1 PM Lunch, 7 PM Dinner + Water)
 * is currently due and has not yet been sent today.
 */
export function getNextDueReminder(params: {
  todayMeals: MealItem[];
  waterMl: number;
  waterGoalMl: number;
  now?: Date;
}): ActiveReminderNotification | null {
  const { todayMeals, waterMl, waterGoalMl, now = new Date() } = params;
  const currentHour = now.getHours();
  const sentIds = new Set(getSentReminderIds(now));

  for (const slot of REMINDER_SLOTS) {
    if (currentHour >= slot.hour && currentHour < slot.endHour) {
      if (sentIds.has(slot.id)) return null;
      return buildReminderForSlot(slot, todayMeals, waterMl, waterGoalMl);
    }
  }

  return null;
}

/**
 * Computes a live status list for all 3 daily slots (9 AM, 1 PM, 7 PM)
 * to display inside the Notification Centre sheet.
 */
export function getDailyReminderStatuses(params: {
  todayMeals: MealItem[];
  waterMl: number;
  waterGoalMl: number;
  now?: Date;
}): SlotScheduleStatus[] {
  const { todayMeals, waterMl, waterGoalMl, now = new Date() } = params;
  const currentHour = now.getHours();
  const safeGoal = Math.max(500, Number(waterGoalMl) || 2000);
  const safeWater = Math.max(0, Math.round(Number(waterMl) || 0));
  const sentIds = new Set(getSentReminderIds(now));

  return REMINDER_SLOTS.map((slot) => {
    const mealLogged = hasLoggedMealCategory(todayMeals, slot.category);
    const expectedWater = Math.round(safeGoal * slot.waterPaceRatio);
    const waterOnTrack = safeWater >= expectedWater || safeWater >= safeGoal;
    const isDueNow = currentHour >= slot.hour && currentHour < slot.endHour && (!mealLogged || !waterOnTrack);
    const alreadyNotified = sentIds.has(slot.id);

    let statusLabel = `Scheduled · ${slot.timeLabel}`;
    let message = `Reminds you to log ${slot.category.toLowerCase()} & water if not logged by ${slot.timeLabel}.`;

    if (mealLogged && waterOnTrack) {
      statusLabel = 'Done ✓';
      message = `${slot.category} logged and water intake is on track (${safeWater}/${safeGoal} ml).`;
    } else if (mealLogged && !waterOnTrack) {
      statusLabel = currentHour >= slot.hour ? 'Water reminder' : 'Meal logged ✓';
      message = `${slot.category} logged — remember to drink & log water (${safeWater}/${safeGoal} ml).`;
    } else if (currentHour >= slot.hour) {
      statusLabel = isDueNow ? 'Pending now' : 'Missed window';
      message = `${slot.category} not logged yet — snap your meal and log water intake too.`;
    }

    return {
      slot,
      mealLogged,
      waterOnTrack,
      isDueNow,
      alreadyNotified,
      statusLabel,
      message,
    };
  });
}

export type BrowserNotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

export function getBrowserNotificationPermission(): BrowserNotificationPermissionState {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationPermissionState> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission || 'denied';
  }
}

/**
 * Fires a native browser/OS notification if permission is granted.
 */
export function sendBrowserNotification(reminder: ActiveReminderNotification): boolean {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return false;
  if (Notification.permission !== 'granted') return false;
  try {
    new Notification(reminder.title, {
      body: reminder.body,
      icon: '/favicon.svg',
      tag: `caloriesnap-${reminder.slotId}`,
    });
    return true;
  } catch {
    return false;
  }
}
