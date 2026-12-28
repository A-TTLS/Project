import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../context/AppContext';
import { Icon } from '../ui';
import {
  buildReminderForSlot,
  getDailyReminderStatuses,
  sendBrowserNotification,
  type ActiveReminderNotification,
  type ReminderSlotConfig,
} from '../services/reminderService';
import {
  getNativeNotificationPermission,
  isNativeNotificationPlatform,
  requestNativeNotificationPermission,
  scheduleNativeTestReminder,
  syncNativeMealReminders,
} from '../services/nativeNotificationsService';
import {
  disableWebPushNotifications,
  enableWebPushNotifications,
  getWebPushState,
  triggerServerTestPush,
  type WebPushState,
} from '../services/webPushClientService';

interface ReminderSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onSnapMeal: () => void;
}

/**
 * In-app Notification & Meal/Water Reminder Centre bottom sheet.
 * Supports:
 * 1. Android/iOS Capacitor native OS alarms (@capacitor/local-notifications) — fires when app is closed
 * 2. PWA Web Push (Service Worker + PushManager + Backend VAPID scheduler) — fires when browser/PWA is closed
 * 3. In-app gentle banner fallback while app is open
 */
export function ReminderSheet({ isOpen, onClose, onSnapMeal }: ReminderSheetProps) {
  const { userId, todayMeals, waterMl, addWater, preferences, updatePreferences, showToast } = useApp();
  const isNative = isNativeNotificationPlatform();

  const [nativePerm, setNativePerm] = useState<'granted' | 'denied' | 'prompt' | 'unsupported'>('unsupported');
  const [webPush, setWebPush] = useState<WebPushState>({
    supported: false,
    isIosNeedsInstall: false,
    permission: 'default',
    subscribed: false,
    endpoint: null,
  });
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const refreshPushState = useCallback(async () => {
    if (isNative) {
      setNativePerm(await getNativeNotificationPermission());
    } else {
      setWebPush(await getWebPushState());
    }
  }, [isNative]);

  useEffect(() => {
    if (!isOpen) return;
    setStatusNote(null);
    void refreshPushState();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, refreshPushState]);

  const statuses = useMemo(
    () =>
      getDailyReminderStatuses({
        todayMeals,
        waterMl,
        waterGoalMl: preferences.waterGoalMl,
      }),
    [todayMeals, waterMl, preferences.waterGoalMl]
  );

  if (!isOpen) return null;

  const remindersEnabled = preferences.mealReminders !== false;
  const waterGoal = Math.max(500, preferences.waterGoalMl || 2000);
  const waterPct = Math.min(100, Math.round((waterMl / waterGoal) * 100));
  const backgroundActive = isNative ? nativePerm === 'granted' : webPush.subscribed && webPush.permission === 'granted';

  const handleToggleReminders = async () => {
    const next = !remindersEnabled;
    await updatePreferences({ mealReminders: next });
    if (isNative) {
      await syncNativeMealReminders({ enabled: next, todayMeals, waterMl, waterGoalMl: waterGoal });
    } else if (!next && webPush.subscribed) {
      await disableWebPushNotifications(userId);
      await refreshPushState();
    }
  };

  const handleEnableBackgroundAlerts = async () => {
    setBusyAction('enable');
    setStatusNote(null);
    try {
      if (isNative) {
        const perm = await requestNativeNotificationPermission();
        setNativePerm(perm);
        if (perm === 'granted') {
          await syncNativeMealReminders({ enabled: true, todayMeals, waterMl, waterGoalMl: waterGoal });
          showToast('Android background alarms scheduled (9 AM, 1 PM & 7 PM)!');
        } else {
          setStatusNote('Please allow Notifications for CalorieSnap in Android app settings.');
        }
      } else {
        const res = await enableWebPushNotifications(userId);
        await refreshPushState();
        if (res.ok) {
          showToast('Background Web Push enabled! Alerts will fire even when app is closed.');
          setStatusNote('Connected! Tap "Test 5s" below, then lock or close the app to see a real phone alert.');
        } else {
          setStatusNote(res.error || 'Could not enable background push.');
        }
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleTestBackgroundSlot = async (slot: ReminderSlotConfig) => {
    setBusyAction(slot.id);
    setStatusNote(null);
    try {
      if (isNative) {
        const res = await scheduleNativeTestReminder(slot, 5);
        if (res.ok) {
          showToast(`Scheduled! Close or lock the app — ${slot.category} alert arrives in 5s.`);
          setStatusNote(`Test alarm set for 5 seconds from now — close the app now to see it fire!`);
          return;
        }
        setStatusNote(res.error || 'Native test alert failed.');
        return;
      }

      if (webPush.subscribed && webPush.permission === 'granted') {
        const res = await triggerServerTestPush({ userId, slotId: slot.id, delaySeconds: 5 });
        if (res.ok) {
          showToast(`Push sent in 5s! Minimize or lock your phone now to see it arrive.`);
          setStatusNote(`Background push queued (5s delay) — minimize or lock your phone now!`);
          return;
        }
        setStatusNote(res.error || 'Could not trigger server push.');
      }

      // Fallback when background push is not enabled yet: show in-app banner preview
      const built: ActiveReminderNotification =
        buildReminderForSlot(slot, todayMeals, waterMl, waterGoal) ?? {
          id: `preview-${slot.id}-${Date.now()}`,
          slotId: slot.id,
          emoji: slot.emoji,
          timeLabel: slot.timeLabel,
          needsMeal: true,
          needsWater: true,
          title: `Gentle ${slot.category} Reminder (${slot.timeLabel})`,
          body: `Don't forget to log your ${slot.category.toLowerCase()} and drink some water today (${waterMl}/${waterGoal} ml 💧).`,
        };
      sendBrowserNotification(built);
      window.dispatchEvent(new CustomEvent('caloriesnap:preview-reminder', { detail: built }));
      onClose();
    } finally {
      setBusyAction(null);
    }
  };

  const sheet = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reminder-sheet-title"
      className="meal-sheet-backdrop"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9998,
        backgroundColor: 'rgba(27, 35, 64, 0.48)',
        backdropFilter: 'blur(4px)',
        WebkitBackdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
      }}
    >
      <div
        className="meal-sheet-panel"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 460,
          maxHeight: '88dvh',
          overflowY: 'auto',
          WebkitOverflowScrolling: 'touch',
          backgroundColor: 'rgba(255, 255, 255, 0.98)',
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
          borderTop: '1px solid var(--scan-glass-border)',
          paddingTop: 12,
          paddingLeft: 18,
          paddingRight: 18,
          paddingBottom: 'calc(24px + env(safe-area-inset-bottom, 0px))',
          boxShadow: '0 -14px 40px rgba(27, 35, 64, 0.18)',
          boxSizing: 'border-box',
        }}
      >
        {/* Drag handle */}
        <div
          aria-hidden="true"
          style={{
            width: 40,
            height: 4,
            borderRadius: 999,
            backgroundColor: 'rgba(27, 35, 64, 0.16)',
            margin: '0 auto 14px',
          }}
        />

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 14,
                background: 'linear-gradient(135deg, var(--scan-yellow-start), var(--scan-yellow-end))',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Icon name="bell" size={19} color="#1B2340" />
            </div>
            <div style={{ minWidth: 0 }}>
              <div id="reminder-sheet-title" style={{ fontSize: 17, fontWeight: 800, color: 'var(--scan-navy)' }}>
                Meal &amp; Water Reminders
              </div>
              <div style={{ fontSize: 11, color: 'var(--scan-muted)', marginTop: 1 }}>
                Lock-screen alerts at 9:00 AM · 1:00 PM · 7:00 PM
              </div>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={remindersEnabled}
            aria-label="Enable meal and water reminders"
            onClick={() => void handleToggleReminders()}
            style={{
              width: 48,
              height: 28,
              borderRadius: 999,
              border: remindersEnabled ? '1px solid rgba(21, 128, 61, 0.35)' : '1px solid rgba(27, 35, 64, 0.14)',
              background: remindersEnabled
                ? 'linear-gradient(135deg, #4ADE80, #16A34A)'
                : 'rgba(27, 35, 64, 0.14)',
              padding: 3,
              display: 'flex',
              alignItems: 'center',
              cursor: 'pointer',
              flexShrink: 0,
              boxSizing: 'border-box',
            }}
          >
            <span
              className="result-toggle-knob"
              style={{
                width: 20,
                height: 20,
                borderRadius: '50%',
                backgroundColor: '#FFFFFF',
                boxShadow: '0 2px 6px rgba(27, 35, 64, 0.22)',
                transform: `translate3d(${remindersEnabled ? 20 : 0}px, 0, 0)`,
              }}
            />
          </button>
        </div>

        {/* Closed-App Background Notification Card (Native Android Alarms OR PWA Web Push) */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            padding: '12px 14px',
            borderRadius: 18,
            background: backgroundActive
              ? 'linear-gradient(135deg, var(--scan-protein-start), #F4FBF6)'
              : 'linear-gradient(135deg, var(--scan-info-start), #F5FBFF)',
            border: backgroundActive
              ? '1px solid var(--scan-protein-end)'
              : '1px solid var(--scan-info-end)',
            marginBottom: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--scan-navy)' }}>
                {backgroundActive
                  ? isNative
                    ? 'Android Background Alarms ON ✓'
                    : 'Background Push Notifications ON ✓'
                  : webPush.isIosNeedsInstall
                    ? 'iPhone Lock-Screen Setup Required'
                    : isNative
                      ? 'Enable Android Closed-App Alarms'
                      : 'Enable Closed-App Push Alerts'}
              </div>
              <div style={{ fontSize: 11, color: 'var(--scan-muted)', marginTop: 2, lineHeight: 1.4 }}>
                {backgroundActive
                  ? 'Alerts will fire on your phone even when CalorieSnap is closed.'
                  : webPush.isIosNeedsInstall
                    ? 'In Safari, tap Share (□↑) → "Add to Home Screen", open CalorieSnap from your Home Screen, then tap Enable.'
                    : isNative
                      ? 'Schedules offline phone alarms at 9 AM, 1 PM & 7 PM that auto-cancel when logged.'
                      : 'Subscribe this device so 9 AM, 1 PM & 7 PM reminders fire even when the browser is closed.'}
              </div>
            </div>

            {!backgroundActive && !webPush.isIosNeedsInstall && (
              <button
                type="button"
                disabled={busyAction === 'enable'}
                onClick={() => void handleEnableBackgroundAlerts()}
                style={{
                  padding: '8px 13px',
                  borderRadius: 999,
                  border: 'none',
                  background: 'linear-gradient(135deg, var(--scan-yellow-start), var(--scan-yellow-end))',
                  boxShadow: '0 4px 12px rgba(255, 216, 77, 0.35)',
                  color: 'var(--scan-navy)',
                  fontSize: 11,
                  fontWeight: 800,
                  cursor: busyAction === 'enable' ? 'default' : 'pointer',
                  flexShrink: 0,
                  whiteSpace: 'nowrap',
                  opacity: busyAction === 'enable' ? 0.7 : 1,
                }}
              >
                {busyAction === 'enable' ? 'Enabling…' : 'Enable Push'}
              </button>
            )}
          </div>

          {statusNote && (
            <div
              style={{
                padding: '7px 10px',
                borderRadius: 12,
                backgroundColor: 'rgba(255, 255, 255, 0.8)',
                fontSize: 11,
                fontWeight: 600,
                color: 'var(--scan-navy)',
                lineHeight: 1.4,
              }}
            >
              {statusNote}
            </div>
          )}
        </div>

        {/* Today's Hydration Progress Pill */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            padding: '10px 13px',
            borderRadius: 16,
            backgroundColor: 'var(--scan-bg-top)',
            marginBottom: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <span style={{ fontSize: 18 }} aria-hidden="true">💧</span>
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--scan-navy)' }}>
                Water intake today: {waterMl} / {waterGoal} ml ({waterPct}%)
              </div>
              <div style={{ fontSize: 11, color: 'var(--scan-muted)' }}>
                Included in every 9 AM, 1 PM &amp; 7 PM reminder
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => addWater(250)}
            style={{
              padding: '6px 11px',
              borderRadius: 999,
              border: '1px solid var(--scan-info-end)',
              backgroundColor: 'var(--scan-info-start)',
              color: 'var(--scan-info-ink)',
              fontSize: 11,
              fontWeight: 800,
              cursor: 'pointer',
              flexShrink: 0,
              whiteSpace: 'nowrap',
            }}
          >
            +250 ml
          </button>
        </div>

        {/* 3 Daily Meal + Water Reminder Cards (9 AM, 1 PM, 7 PM) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          {statuses.map(({ slot, mealLogged, waterOnTrack, isDueNow, statusLabel, message }) => {
            const done = mealLogged && waterOnTrack;
            const badgeBg = done
              ? 'var(--scan-protein-start)'
              : isDueNow
                ? 'var(--scan-fats-start)'
                : 'var(--scan-carbs-start)';
            const badgeInk = done
              ? 'var(--scan-protein-ink)'
              : isDueNow
                ? 'var(--scan-fats-ink)'
                : 'var(--scan-carbs-ink)';

            return (
              <div
                key={slot.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 11,
                  padding: '12px 13px',
                  borderRadius: 18,
                  backgroundColor: '#FFFFFF',
                  border: isDueNow ? '1.5px solid var(--scan-fats-end)' : '1px solid rgba(27, 35, 64, 0.08)',
                  boxShadow: '0 4px 12px rgba(27, 35, 64, 0.04)',
                  opacity: remindersEnabled ? 1 : 0.6,
                }}
              >
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 13,
                    backgroundColor: badgeBg,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 19,
                    flexShrink: 0,
                  }}
                >
                  {slot.emoji}
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--scan-navy)' }}>
                      {slot.timeLabel} · {slot.category}
                    </span>
                    <span
                      style={{
                        padding: '2px 7px',
                        borderRadius: 999,
                        backgroundColor: badgeBg,
                        color: badgeInk,
                        fontSize: 10,
                        fontWeight: 800,
                      }}
                    >
                      {statusLabel}
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--scan-muted)', marginTop: 3, lineHeight: 1.4 }}>
                    {message}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busyAction === slot.id}
                  onClick={() => void handleTestBackgroundSlot(slot)}
                  style={{
                    padding: '6px 10px',
                    borderRadius: 10,
                    border: '1px solid rgba(27, 35, 64, 0.1)',
                    backgroundColor: backgroundActive ? 'var(--scan-carbs-start)' : 'var(--scan-bg-top)',
                    color: 'var(--scan-navy)',
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: busyAction === slot.id ? 'default' : 'pointer',
                    flexShrink: 0,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {busyAction === slot.id ? 'Sending…' : backgroundActive ? 'Test 5s' : 'Preview'}
                </button>
              </div>
            );
          })}
        </div>

        {/* Bottom Quick Actions */}
        <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              flex: 1,
              height: 46,
              borderRadius: 16,
              border: '1px solid rgba(27, 35, 64, 0.12)',
              backgroundColor: 'var(--scan-bg-top)',
              color: 'var(--scan-navy)',
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onSnapMeal();
            }}
            style={{
              flex: 1.4,
              height: 46,
              borderRadius: 16,
              border: 'none',
              background: 'linear-gradient(135deg, var(--scan-yellow-start), var(--scan-yellow-end))',
              boxShadow: 'var(--scan-yellow-shadow)',
              color: 'var(--scan-navy)',
              fontSize: 13,
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Snap a Meal Now
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(sheet, document.body) : sheet;
}
