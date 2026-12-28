const fs = require('fs');
const path = require('path');
const webpush = require('web-push');
const { supabase, isSupabaseConfigured } = require('../lib/supabase');

const VAPID_FILE = path.resolve(__dirname, '../.vapid-keys.json');
const LOCAL_SUBS_FILE = path.resolve(__dirname, '../.push-subscriptions.json');

const SLOTS = [
  { id: 'breakfast', category: 'Breakfast', startHour: 9, endHour: 13, label: '9:00 AM', waterRatio: 0.25, col: 'last_breakfast_sent_date' },
  { id: 'lunch', category: 'Lunch', startHour: 13, endHour: 19, label: '1:00 PM', waterRatio: 0.5, col: 'last_lunch_sent_date' },
  { id: 'dinner', category: 'Dinner', startHour: 19, endHour: 24, label: '7:00 PM', waterRatio: 0.75, col: 'last_dinner_sent_date' },
];

let cachedVapid = null;

function ensureVapidKeys() {
  if (cachedVapid) return cachedVapid;

  const envPublic = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPrivate = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = (process.env.VAPID_SUBJECT || 'mailto:caloriesnap@attls.app').trim();

  if (envPublic && envPrivate) {
    cachedVapid = { publicKey: envPublic, privateKey: envPrivate, subject };
  } else if (fs.existsSync(VAPID_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(VAPID_FILE, 'utf8'));
      if (parsed.publicKey && parsed.privateKey) {
        cachedVapid = { publicKey: parsed.publicKey, privateKey: parsed.privateKey, subject: parsed.subject || subject };
      }
    } catch {
      /* regenerate below */
    }
  }

  if (!cachedVapid) {
    const generated = webpush.generateVAPIDKeys();
    cachedVapid = { publicKey: generated.publicKey, privateKey: generated.privateKey, subject };
    try {
      fs.writeFileSync(VAPID_FILE, JSON.stringify(cachedVapid, null, 2), 'utf8');
      console.log('[Push] Generated new local VAPID keys at Backend/.vapid-keys.json');
    } catch (err) {
      console.warn('[Push] Could not persist VAPID keys file:', err.message);
    }
  }

  webpush.setVapidDetails(cachedVapid.subject, cachedVapid.publicKey, cachedVapid.privateKey);
  return cachedVapid;
}

function getVapidPublicKey() {
  return ensureVapidKeys().publicKey;
}

function readLocalSubscriptions() {
  try {
    if (!fs.existsSync(LOCAL_SUBS_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(LOCAL_SUBS_FILE, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalSubscriptions(subs) {
  try {
    fs.writeFileSync(LOCAL_SUBS_FILE, JSON.stringify(subs, null, 2), 'utf8');
  } catch (err) {
    console.warn('[Push] Failed to save local subscriptions:', err.message);
  }
}

async function saveSubscription({ userId, subscription, timezone, timezoneOffsetMin, enabled = true }) {
  ensureVapidKeys();
  const endpoint = subscription?.endpoint;
  const p256dh = subscription?.keys?.p256dh;
  const auth = subscription?.keys?.auth;
  if (!endpoint || !p256dh || !auth) {
    throw new Error('Invalid Web Push subscription payload (missing endpoint or keys).');
  }

  const record = {
    user_id: userId,
    endpoint,
    p256dh,
    auth,
    timezone: timezone || 'Asia/Kuala_Lumpur',
    timezone_offset_min: Number.isFinite(Number(timezoneOffsetMin)) ? Number(timezoneOffsetMin) : 480,
    enabled: Boolean(enabled),
    updated_at: new Date().toISOString(),
  };

  // Persist to local fallback store so dev/testing works immediately even without SQL migration
  const local = readLocalSubscriptions();
  const idx = local.findIndex((s) => s.endpoint === endpoint);
  if (idx >= 0) {
    local[idx] = { ...local[idx], ...record };
  } else {
    local.push({ ...record, created_at: new Date().toISOString() });
  }
  writeLocalSubscriptions(local);

  // Also persist to Supabase push_subscriptions when table is available
  let savedToSupabase = false;
  if (isSupabaseConfigured && supabase && userId) {
    try {
      const { error } = await supabase
        .from('push_subscriptions')
        .upsert(record, { onConflict: 'endpoint' });
      if (!error) {
        savedToSupabase = true;
      } else {
        console.warn('[Push] Supabase push_subscriptions upsert notice:', error.message);
      }
    } catch (err) {
      console.warn('[Push] Supabase upsert exception:', err.message);
    }
  }

  return { ok: true, savedToSupabase };
}

async function removeSubscription({ userId, endpoint }) {
  const local = readLocalSubscriptions().filter((s) =>
    endpoint ? s.endpoint !== endpoint : s.user_id !== userId
  );
  writeLocalSubscriptions(local);

  if (isSupabaseConfigured && supabase) {
    try {
      let query = supabase.from('push_subscriptions').delete();
      if (endpoint) query = query.eq('endpoint', endpoint);
      else if (userId) query = query.eq('user_id', userId);
      await query;
    } catch (err) {
      console.warn('[Push] Supabase unsubscribe notice:', err.message);
    }
  }

  return { ok: true };
}

async function loadAllActiveSubscriptions() {
  const byEndpoint = new Map();

  for (const s of readLocalSubscriptions()) {
    if (s.enabled !== false && s.endpoint) {
      byEndpoint.set(s.endpoint, s);
    }
  }

  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase
        .from('push_subscriptions')
        .select('*')
        .eq('enabled', true);
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          if (row.endpoint) byEndpoint.set(row.endpoint, row);
        }
      }
    } catch {
      /* fall back to local subscriptions */
    }
  }

  return Array.from(byEndpoint.values());
}

async function markSlotSent(sub, slotCol, localDateStr) {
  const local = readLocalSubscriptions().map((s) =>
    s.endpoint === sub.endpoint ? { ...s, [slotCol]: localDateStr } : s
  );
  writeLocalSubscriptions(local);

  if (isSupabaseConfigured && supabase && sub.endpoint) {
    try {
      await supabase
        .from('push_subscriptions')
        .update({ [slotCol]: localDateStr, updated_at: new Date().toISOString() })
        .eq('endpoint', sub.endpoint);
    } catch {
      /* non-fatal */
    }
  }
}

function getLocalClock(offsetMin) {
  // offsetMin is positive east of UTC (e.g., +480 for UTC+8 Malaysia)
  const safeOffset = Number.isFinite(Number(offsetMin)) ? Number(offsetMin) : 480;
  const shifted = new Date(Date.now() + safeOffset * 60_000);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  return {
    dateStr: `${year}-${month}-${day}`,
    hour: shifted.getUTCHours(),
    dayStartUtcIso: new Date(Date.UTC(year, shifted.getUTCMonth(), shifted.getUTCDate()) - safeOffset * 60_000).toISOString(),
  };
}

async function getUserTodayProgress(userId, localDateStr, dayStartUtcIso) {
  const fallback = { mealCategories: new Set(), waterMl: 0, waterGoalMl: 2000, mealReminders: true };
  if (!isSupabaseConfigured || !supabase || !userId) return fallback;

  try {
    const [mealsRes, metricsRes, profileRes] = await Promise.all([
      supabase
        .from('meals')
        .select('category')
        .eq('user_id', userId)
        .gte('logged_at', dayStartUtcIso),
      supabase
        .from('daily_metrics')
        .select('water_ml')
        .eq('user_id', userId)
        .eq('metric_date', localDateStr)
        .maybeSingle(),
      supabase
        .from('profiles')
        .select('app_preferences')
        .eq('id', userId)
        .maybeSingle(),
    ]);

    const mealCategories = new Set(
      (mealsRes.data || []).map((m) => String(m.category || '').toLowerCase())
    );
    const waterMl = Number(metricsRes.data?.water_ml) || 0;
    const prefs = profileRes.data?.app_preferences || {};
    const waterGoalMl = Math.max(500, Number(prefs.waterGoalMl) || 2000);
    const mealReminders = prefs.mealReminders !== false;

    return { mealCategories, waterMl, waterGoalMl, mealReminders };
  } catch (err) {
    console.warn('[Push] Failed checking user progress:', err.message);
    return fallback;
  }
}

async function sendPushPayload(sub, payload) {
  ensureVapidKeys();
  const pushSub = {
    endpoint: sub.endpoint,
    keys: { p256dh: sub.p256dh, auth: sub.auth },
  };
  try {
    await webpush.sendNotification(pushSub, JSON.stringify(payload));
    return { sent: true };
  } catch (err) {
    const status = err?.statusCode;
    if (status === 404 || status === 410) {
      await removeSubscription({ userId: sub.user_id, endpoint: sub.endpoint });
    }
    console.warn(`[Push] Delivery failed (${status || 'err'}):`, err.message);
    return { sent: false, error: err.message, statusCode: status };
  }
}

async function runScheduledPushSweep() {
  ensureVapidKeys();
  const subs = await loadAllActiveSubscriptions();
  let sentCount = 0;

  for (const sub of subs) {
    const { dateStr, hour, dayStartUtcIso } = getLocalClock(sub.timezone_offset_min);
    const activeSlot = SLOTS.find((s) => hour >= s.startHour && hour < s.endHour);
    if (!activeSlot) continue;
    if (sub[activeSlot.col] === dateStr) continue;

    const progress = await getUserTodayProgress(sub.user_id, dateStr, dayStartUtcIso);
    if (!progress.mealReminders) continue;

    const mealLogged = progress.mealCategories.has(activeSlot.category.toLowerCase());
    const expectedWater = Math.round(progress.waterGoalMl * activeSlot.waterRatio);
    const needsWater = progress.waterMl < progress.waterGoalMl && progress.waterMl < expectedWater;

    let payload = null;
    if (!mealLogged) {
      const remainingWater = Math.max(0, progress.waterGoalMl - progress.waterMl);
      payload = {
        title: `CalorieSnap · ${activeSlot.category} Reminder (${activeSlot.label})`,
        body:
          progress.waterMl < progress.waterGoalMl
            ? `Gentle reminder to log your ${activeSlot.category.toLowerCase()} and water intake (${progress.waterMl}/${progress.waterGoalMl} ml, ${remainingWater} ml left 💧).`
            : `Gentle reminder to log your ${activeSlot.category.toLowerCase()} to keep your streak going!`,
        slotId: activeSlot.id,
        tag: `caloriesnap-${activeSlot.id}-${dateStr}`,
        url: '/',
      };
    } else if (needsWater) {
      payload = {
        title: `CalorieSnap · Water Intake Check-In (${activeSlot.label})`,
        body: `Nice job logging ${activeSlot.category.toLowerCase()}! Remember to drink & log your water (${progress.waterMl}/${progress.waterGoalMl} ml so far 💧).`,
        slotId: activeSlot.id,
        tag: `caloriesnap-${activeSlot.id}-${dateStr}`,
        url: '/',
      };
    }

    if (payload) {
      const res = await sendPushPayload(sub, payload);
      if (res.sent) {
        sentCount += 1;
        await markSlotSent(sub, activeSlot.col, dateStr);
      }
    }
  }

  return { checked: subs.length, sent: sentCount };
}

async function sendTestPush({ userId, endpoint, slotId = 'breakfast', delaySeconds = 0 }) {
  ensureVapidKeys();
  const subs = await loadAllActiveSubscriptions();
  const targets = subs.filter((s) =>
    endpoint ? s.endpoint === endpoint : userId ? s.user_id === userId : true
  );

  if (targets.length === 0) {
    return {
      ok: false,
      error: 'No active push subscription found for this device. Tap "Enable Background Push" first.',
    };
  }

  const slot = SLOTS.find((s) => s.id === slotId) || SLOTS[0];
  const payload = {
    title: `CalorieSnap · ${slot.category} Reminder (${slot.label})`,
    body: `Gentle reminder to log your ${slot.category.toLowerCase()} and remember to log your water intake too 💧`,
    slotId: slot.id,
    tag: `caloriesnap-test-${slot.id}-${Date.now()}`,
    url: '/',
  };

  const safeDelay = Math.max(0, Math.min(30, Number(delaySeconds) || 0));

  if (safeDelay > 0) {
    setTimeout(() => {
      targets.forEach((sub) => {
        void sendPushPayload(sub, payload);
      });
    }, safeDelay * 1000);
    return { ok: true, scheduledInSeconds: safeDelay, targetCount: targets.length };
  }

  const results = await Promise.all(targets.map((sub) => sendPushPayload(sub, payload)));
  const delivered = results.filter((r) => r.sent).length;
  return {
    ok: delivered > 0,
    delivered,
    targetCount: targets.length,
    error: delivered === 0 ? results[0]?.error || 'Push delivery failed' : undefined,
  };
}

let schedulerInterval = null;

function startPushScheduler() {
  ensureVapidKeys();
  if (schedulerInterval) return;
  schedulerInterval = setInterval(() => {
    void runScheduledPushSweep().catch((err) => {
      console.warn('[Push] Scheduled sweep error:', err.message);
    });
  }, 60_000);
  console.log('[Push] Meal & Water Web Push scheduler started (checks every 60s for 9 AM / 1 PM / 7 PM)');
}

module.exports = {
  getVapidPublicKey,
  saveSubscription,
  removeSubscription,
  runScheduledPushSweep,
  sendTestPush,
  startPushScheduler,
};
