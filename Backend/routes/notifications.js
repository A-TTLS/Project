const express = require('express');
const { resolveUserId } = require('../lib/supabase');
const {
  getVapidPublicKey,
  saveSubscription,
  removeSubscription,
  runScheduledPushSweep,
  sendTestPush,
} = require('../services/pushScheduler');

const router = express.Router();

// GET /api/notifications/vapid-public-key
router.get('/vapid-public-key', (_req, res) => {
  try {
    res.json({ publicKey: getVapidPublicKey() });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Could not load VAPID public key' });
  }
});

// POST /api/notifications/subscribe
router.post('/subscribe', async (req, res) => {
  try {
    const { userId: bodyUserId, subscription, timezone, timezoneOffsetMin, enabled } = req.body || {};
    const { userId } = await resolveUserId(req, bodyUserId || 'guest');
    const result = await saveSubscription({
      userId: userId || bodyUserId || 'guest',
      subscription,
      timezone,
      timezoneOffsetMin,
      enabled: enabled !== false,
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to save push subscription' });
  }
});

// POST /api/notifications/unsubscribe
router.post('/unsubscribe', async (req, res) => {
  try {
    const { userId: bodyUserId, endpoint } = req.body || {};
    const { userId } = await resolveUserId(req, bodyUserId);
    const result = await removeSubscription({ userId, endpoint });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to remove push subscription' });
  }
});

// POST /api/notifications/test (supports delaySeconds so user can close/lock app and verify background push)
router.post('/test', async (req, res) => {
  try {
    const { userId: bodyUserId, endpoint, slotId, delaySeconds } = req.body || {};
    const { userId } = await resolveUserId(req, bodyUserId);
    const result = await sendTestPush({
      userId,
      endpoint,
      slotId: slotId || 'breakfast',
      delaySeconds: Number(delaySeconds) || 0,
    });
    if (!result.ok) {
      return res.status(400).json(result);
    }
    return res.json(result);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to send test push notification' });
  }
});

// POST /api/notifications/cron/run (trigger scheduled 9 AM / 1 PM / 7 PM sweep on demand or from external cron)
router.post('/cron/run', async (_req, res) => {
  try {
    const summary = await runScheduledPushSweep();
    res.json({ ok: true, ...summary });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Cron push sweep failed' });
  }
});

module.exports = router;
