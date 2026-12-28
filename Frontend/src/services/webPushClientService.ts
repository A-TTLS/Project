import { supabase, isSupabaseConfigured } from './supabaseClient';
import type { ReminderSlotId } from './reminderService';

export interface WebPushState {
  supported: boolean;
  isIosNeedsInstall: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribed: boolean;
  endpoint: string | null;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as { standalone?: boolean }).standalone === true
  );
}

/**
 * Apple iOS 16.4+ supports real background Web Push ONLY when the site
 * is opened from the Home Screen (Share -> Add to Home Screen).
 */
export function isIosSafariNeedsHomeScreen(): boolean {
  return isIosDevice() && !isStandalonePwa();
}

export function isWebPushSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window &&
    window.isSecureContext
  );
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (isSupabaseConfigured) {
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (token) headers.Authorization = `Bearer ${token}`;
    } catch {
      /* proceed without token */
    }
  }
  return headers;
}

export async function registerPushServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    return await navigator.serviceWorker.ready.then(() => reg);
  } catch (err) {
    console.warn('[WebPush] Service worker registration failed:', err);
    return null;
  }
}

export async function getWebPushState(): Promise<WebPushState> {
  const isIosNeedsInstall = isIosSafariNeedsHomeScreen();
  const supported = isWebPushSupported();
  const permission: NotificationPermission | 'unsupported' =
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';

  if (!supported) {
    return { supported: false, isIosNeedsInstall, permission, subscribed: false, endpoint: null };
  }

  try {
    const reg = await navigator.serviceWorker.getRegistration('/');
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    return {
      supported: true,
      isIosNeedsInstall,
      permission,
      subscribed: Boolean(sub),
      endpoint: sub?.endpoint ?? null,
    };
  } catch {
    return { supported: true, isIosNeedsInstall, permission, subscribed: false, endpoint: null };
  }
}

/**
 * Registers the Service Worker, requests notification permission, subscribes to Web Push
 * using the Backend's VAPID public key, and saves the subscription on the server.
 */
export async function enableWebPushNotifications(userId: string | null): Promise<{
  ok: boolean;
  endpoint?: string;
  error?: string;
}> {
  if (isIosSafariNeedsHomeScreen()) {
    return {
      ok: false,
      error: 'On iPhone, tap Share → "Add to Home Screen", open CalorieSnap from your Home Screen, then tap Enable.',
    };
  }

  if (!isWebPushSupported()) {
    return {
      ok: false,
      error: 'Background Web Push requires HTTPS and a Push-capable browser (Chrome, Edge, or iOS Home Screen PWA).',
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      ok: false,
      error: 'Notification permission was not granted. Please allow notifications in browser settings.',
    };
  }

  const reg = await registerPushServiceWorker();
  if (!reg) {
    return { ok: false, error: 'Could not register background Service Worker.' };
  }

  // Fetch VAPID public key from Backend API (/api proxied by Vite)
  let publicKey = '';
  try {
    const keyRes = await fetch('/api/notifications/vapid-public-key');
    if (!keyRes.ok) throw new Error(`HTTP ${keyRes.status}`);
    const keyJson = (await keyRes.json()) as { publicKey?: string };
    publicKey = keyJson.publicKey || '';
  } catch {
    return {
      ok: false,
      error: 'Push server is not running. Start the Backend API (`npm run api`) so background push can connect.',
    };
  }

  if (!publicKey) {
    return { ok: false, error: 'Push server returned an empty VAPID public key.' };
  }

  try {
    let subscription = await reg.pushManager.getSubscription();
    if (!subscription) {
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey) as unknown as BufferSource,
      });
    }

    const headers = await getAuthHeaders();
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kuala_Lumpur';
    // JS getTimezoneOffset() is minutes WEST of UTC (Malaysia UTC+8 returns -480), so invert sign
    const timezoneOffsetMin = -new Date().getTimezoneOffset();

    const saveRes = await fetch('/api/notifications/subscribe', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        userId: userId || 'guest',
        subscription: subscription.toJSON(),
        timezone,
        timezoneOffsetMin,
        enabled: true,
      }),
    });

    if (!saveRes.ok) {
      const errData = (await saveRes.json().catch(() => ({}))) as { error?: string };
      return { ok: false, error: errData.error || 'Could not save push subscription on server.' };
    }

    return { ok: true, endpoint: subscription.endpoint };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to subscribe to background push notifications.',
    };
  }
}

export async function disableWebPushNotifications(userId: string | null): Promise<void> {
  if (!isWebPushSupported()) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration('/');
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    const endpoint = sub?.endpoint;
    if (sub) await sub.unsubscribe();
    if (endpoint) {
      const headers = await getAuthHeaders();
      await fetch('/api/notifications/unsubscribe', {
        method: 'POST',
        headers,
        body: JSON.stringify({ userId, endpoint }),
      }).catch(() => undefined);
    }
  } catch {
    /* ignore */
  }
}

/**
 * Asks the Backend Push Server to send a real OS Web Push notification after `delaySeconds`
 * so the user can close/lock their phone and verify closed-app delivery.
 */
export async function triggerServerTestPush(params: {
  userId: string | null;
  slotId: ReminderSlotId;
  delaySeconds?: number;
}): Promise<{ ok: boolean; scheduledInSeconds?: number; error?: string }> {
  try {
    const state = await getWebPushState();
    if (!state.subscribed || !state.endpoint) {
      return {
        ok: false,
        error: 'Enable Background Push first so this device is subscribed.',
      };
    }

    const headers = await getAuthHeaders();
    const res = await fetch('/api/notifications/test', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        userId: params.userId || 'guest',
        endpoint: state.endpoint,
        slotId: params.slotId,
        delaySeconds: params.delaySeconds ?? 5,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      scheduledInSeconds?: number;
      error?: string;
    };

    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || `Push server error (${res.status})` };
    }

    return { ok: true, scheduledInSeconds: data.scheduledInSeconds ?? params.delaySeconds ?? 0 };
  } catch {
    return {
      ok: false,
      error: 'Could not reach Push API. Make sure the Backend server (`npm run api`) is running.',
    };
  }
}
