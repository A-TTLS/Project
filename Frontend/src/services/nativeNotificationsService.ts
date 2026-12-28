import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { MealItem } from '../context/AppContext';
import { hasLoggedMealCategory, REMINDER_SLOTS, type ReminderSlotConfig, type ReminderSlotId } from './reminderService';

const CHANNEL_ID = 'caloriesnap-reminders';

const SLOT_NOTIFICATION_IDS: Record<ReminderSlotId, number> = {
  breakfast: 901,
  lunch: 1301,
  dinner: 1901,
};

const TEST_NOTIFICATION_ID = 9901;

export function isNativeNotificationPlatform(): boolean {
  return Capacitor.isNativePlatform();
}

export async function getNativeNotificationPermission(): Promise<'granted' | 'denied' | 'prompt' | 'unsupported'> {
  if (!isNativeNotificationPlatform()) return 'unsupported';
  try {
    const res = await LocalNotifications.checkPermissions();
    if (res.display === 'granted') return 'granted';
    if (res.display === 'denied') return 'denied';
    return 'prompt';
  } catch {
    return 'unsupported';
  }
}

export async function requestNativeNotificationPermission(): Promise<'granted' | 'denied' | 'prompt' | 'unsupported'> {
  if (!isNativeNotificationPlatform()) return 'unsupported';
  try {
    const res = await LocalNotifications.requestPermissions();
    if (res.display === 'granted') {
      await ensureAndroidChannel();
      return 'granted';
    }
    return res.display === 'denied' ? 'denied' : 'prompt';
  } catch {
    return 'denied';
  }
}

async function ensureAndroidChannel(): Promise<void> {
  if (Capacitor.getPlatform() !== 'android') return;
  try {
    await LocalNotifications.createChannel({
      id: CHANNEL_ID,
      name: 'Meal & Water Reminders',
      description: 'Gentle reminders at 9:00 AM, 1:00 PM, and 7:00 PM to log meals and water intake.',
      importance: 4, // HIGH — pops up on lock screen & heads-up banner
      visibility: 1, // PUBLIC
      vibration: true,
    });
  } catch {
    /* ignore if already exists */
  }
}

function nextOccurrenceDate(hour: number, skipToday: boolean): Date {
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, 0, 0, 0);
  if (skipToday || target.getTime() <= now.getTime() + 15_000) {
    target.setDate(target.getDate() + 1);
  }
  return target;
}

/**
 * Schedules OS-level local alarms on Android/iOS Capacitor builds that fire
 * even when the app is completely closed/swiped away.
 * - Automatically skips today's alarm if that meal is already logged (rescheduling for tomorrow).
 * - Cancels all alarms cleanly when the user disables reminders.
 */
export async function syncNativeMealReminders(params: {
  enabled: boolean;
  todayMeals: MealItem[];
  waterMl: number;
  waterGoalMl: number;
}): Promise<boolean> {
  if (!isNativeNotificationPlatform()) return false;

  const { enabled, todayMeals, waterMl, waterGoalMl } = params;
  const idsToCancel = Object.values(SLOT_NOTIFICATION_IDS).map((id) => ({ id }));

  try {
    await LocalNotifications.cancel({ notifications: idsToCancel });
  } catch {
    /* ignore cancel errors if none pending */
  }

  if (!enabled) return true;

  const perm = await getNativeNotificationPermission();
  if (perm !== 'granted') return false;

  await ensureAndroidChannel();

  const safeGoal = Math.max(500, Number(waterGoalMl) || 2000);
  const safeWater = Math.max(0, Math.round(Number(waterMl) || 0));

  const notifications = REMINDER_SLOTS.map((slot) => {
    const mealLoggedToday = hasLoggedMealCategory(todayMeals, slot.category);
    const fireAt = nextOccurrenceDate(slot.hour, mealLoggedToday);
    const waterNote =
      safeWater < safeGoal
        ? ` Don't forget to log your water intake too (${safeWater}/${safeGoal} ml 💧).`
        : ' Remember to keep logging your water intake too 💧';

    return {
      id: SLOT_NOTIFICATION_IDS[slot.id],
      title: `CalorieSnap · ${slot.category} Reminder (${slot.timeLabel})`,
      body: `Gentle reminder to log your ${slot.category.toLowerCase()} to keep your streak going.${waterNote}`,
      channelId: CHANNEL_ID,
      schedule: {
        at: fireAt,
        allowWhileIdle: true,
      },
      extra: { slotId: slot.id },
    };
  });

  try {
    await LocalNotifications.schedule({ notifications });
    return true;
  } catch (err) {
    console.warn('[NativeNotifications] Failed to schedule reminders:', err);
    return false;
  }
}

/**
 * Schedules a real OS notification a few seconds from now so the user can close/lock
 * the phone and verify background delivery on Android/iOS Capacitor builds.
 */
export async function scheduleNativeTestReminder(
  slot: ReminderSlotConfig,
  delaySeconds = 5
): Promise<{ ok: boolean; error?: string }> {
  if (!isNativeNotificationPlatform()) {
    return { ok: false, error: 'Native local notifications require the installed Capacitor app.' };
  }

  let perm = await getNativeNotificationPermission();
  if (perm !== 'granted') {
    perm = await requestNativeNotificationPermission();
  }
  if (perm !== 'granted') {
    return { ok: false, error: 'Notification permission was denied on this device.' };
  }

  await ensureAndroidChannel();
  const fireAt = new Date(Date.now() + Math.max(2, delaySeconds) * 1000);

  try {
    await LocalNotifications.cancel({ notifications: [{ id: TEST_NOTIFICATION_ID }] });
    await LocalNotifications.schedule({
      notifications: [
        {
          id: TEST_NOTIFICATION_ID,
          title: `CalorieSnap · ${slot.category} Reminder (${slot.timeLabel})`,
          body: `Gentle reminder to log your ${slot.category.toLowerCase()} and remember to log your water intake too 💧`,
          channelId: CHANNEL_ID,
          schedule: {
            at: fireAt,
            allowWhileIdle: true,
          },
        },
      ],
    });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not schedule native test notification.',
    };
  }
}
