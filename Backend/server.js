const express = require('express');
const cors = require('cors');
const { isSupabaseConfigured } = require('./lib/supabase');
const mealsRouter = require('./routes/meals');
const foodsRouter = require('./routes/foods');
const notificationsRouter = require('./routes/notifications');
const { startPushScheduler } = require('./services/pushScheduler');

const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(cors());
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'CalorieSnap REST API',
    supabaseConfigured: isSupabaseConfigured,
    endpoints: [
      'GET /api/health',
      'GET /api/meals',
      'POST /api/meals',
      'PUT /api/meals/:id',
      'PATCH /api/meals/:id',
      'DELETE /api/meals/:id',
      'GET /api/foods/search',
      'GET /api/foods/:id',
      'GET /api/notifications/vapid-public-key',
      'POST /api/notifications/subscribe',
      'POST /api/notifications/unsubscribe',
      'POST /api/notifications/test',
      'POST /api/notifications/cron/run',
    ],
  });
});

app.use('/api/meals', mealsRouter);
app.use('/api/foods', foodsRouter);
app.use('/api/notifications', notificationsRouter);

app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
});

if (require.main === module) {
  app.listen(PORT, '127.0.0.1', () => {
    console.log(`CalorieSnap REST API running at http://127.0.0.1:${PORT}`);
    startPushScheduler();
  });
}

module.exports = app;
