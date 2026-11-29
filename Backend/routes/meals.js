const express = require('express');
const { supabase, isSupabaseConfigured, resolveUserId } = require('../lib/supabase');

const router = express.Router();
const VALID_CATEGORIES = new Set(['Breakfast', 'Lunch', 'Dinner', 'Snacks']);

/**
 * GET /api/meals
 * Query params: userId (optional if Bearer token sent), date (YYYY-MM-DD, optional)
 */
router.get('/', async (req, res) => {
  if (!isSupabaseConfigured || !supabase) {
    return res.status(503).json({ error: 'Supabase is not configured on the server' });
  }

  const { userId, error: authError } = await resolveUserId(req, req.query.userId);
  if (!userId) {
    return res.status(401).json({ error: authError });
  }

  try {
    let query = supabase
      .from('meals')
      .select('*')
      .eq('user_id', userId)
      .order('logged_at', { ascending: false });

    if (req.query.date) {
      const dateStr = String(req.query.date);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        return res.status(400).json({ error: 'date must be in YYYY-MM-DD format' });
      }
      query = query
        .gte('logged_at', `${dateStr}T00:00:00.000Z`)
        .lte('logged_at', `${dateStr}T23:59:59.999Z`);
    }

    const { data, error } = await query;
    if (error) throw error;

    return res.json({ meals: data || [], count: (data || []).length });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to fetch meals' });
  }
});

/**
 * POST /api/meals
 * Body: { userId?, name, category, calories, protein_g?, carbs_g?, fat_g?, portion_multiplier?, image_url?, is_public?, logged_at? }
 */
router.post('/', async (req, res) => {
  if (!isSupabaseConfigured || !supabase) {
    return res.status(503).json({ error: 'Supabase is not configured on the server' });
  }

  const body = req.body || {};
  const { userId, error: authError } = await resolveUserId(req, body.userId || body.user_id);
  if (!userId) {
    return res.status(401).json({ error: authError });
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const category = body.category;
  const calories = Number(body.calories);

  if (!name) {
    return res.status(400).json({ error: 'Meal name is required' });
  }
  if (!VALID_CATEGORIES.has(category)) {
    return res.status(400).json({
      error: 'category must be one of: Breakfast, Lunch, Dinner, Snacks',
    });
  }
  if (!Number.isFinite(calories) || calories < 0) {
    return res.status(400).json({ error: 'calories must be a non-negative number' });
  }

  const payload = {
    user_id: userId,
    name,
    category,
    calories: Math.round(calories),
    protein_g: Math.max(0, Number(body.protein_g ?? body.protein ?? 0) || 0),
    carbs_g: Math.max(0, Number(body.carbs_g ?? body.carbs ?? 0) || 0),
    fat_g: Math.max(0, Number(body.fat_g ?? body.fat ?? 0) || 0),
    portion_multiplier: Math.max(0.01, Number(body.portion_multiplier ?? body.portionMultiplier ?? 1) || 1),
    image_url: body.image_url || body.imageUrl || null,
    is_public: Boolean(body.is_public),
    logged_at: body.logged_at || new Date().toISOString(),
  };

  try {
    const { data, error } = await supabase
      .from('meals')
      .insert(payload)
      .select()
      .single();

    if (error) throw error;
    return res.status(201).json({ meal: data });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to log meal' });
  }
});

/**
 * PUT /api/meals/:id  (and PATCH /api/meals/:id)
 */
async function handleUpdateMeal(req, res) {
  if (!isSupabaseConfigured || !supabase) {
    return res.status(503).json({ error: 'Supabase is not configured on the server' });
  }

  const body = req.body || {};
  const { userId, error: authError } = await resolveUserId(req, body.userId || body.user_id || req.query.userId);
  if (!userId) {
    return res.status(401).json({ error: authError });
  }

  const updates = {};
  if (body.name !== undefined) {
    const trimmed = String(body.name).trim();
    if (!trimmed) return res.status(400).json({ error: 'name cannot be empty' });
    updates.name = trimmed;
  }
  if (body.category !== undefined) {
    if (!VALID_CATEGORIES.has(body.category)) {
      return res.status(400).json({ error: 'Invalid meal category' });
    }
    updates.category = body.category;
  }
  if (body.calories !== undefined) {
    const kcal = Number(body.calories);
    if (!Number.isFinite(kcal) || kcal < 0) {
      return res.status(400).json({ error: 'calories must be a non-negative number' });
    }
    updates.calories = Math.round(kcal);
  }
  if (body.protein_g !== undefined || body.protein !== undefined) {
    updates.protein_g = Math.max(0, Number(body.protein_g ?? body.protein) || 0);
  }
  if (body.carbs_g !== undefined || body.carbs !== undefined) {
    updates.carbs_g = Math.max(0, Number(body.carbs_g ?? body.carbs) || 0);
  }
  if (body.fat_g !== undefined || body.fat !== undefined) {
    updates.fat_g = Math.max(0, Number(body.fat_g ?? body.fat) || 0);
  }
  if (body.portion_multiplier !== undefined || body.portionMultiplier !== undefined) {
    updates.portion_multiplier = Math.max(
      0.01,
      Number(body.portion_multiplier ?? body.portionMultiplier) || 1
    );
  }
  if (body.logged_at !== undefined) {
    updates.logged_at = body.logged_at;
  }

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ error: 'No valid fields provided to update' });
  }

  try {
    const { data, error } = await supabase
      .from('meals')
      .update(updates)
      .eq('id', req.params.id)
      .eq('user_id', userId)
      .select()
      .single();

    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Meal not found' });

    return res.json({ meal: data });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update meal' });
  }
}

router.put('/:id', handleUpdateMeal);
router.patch('/:id', handleUpdateMeal);

/**
 * DELETE /api/meals/:id
 */
router.delete('/:id', async (req, res) => {
  if (!isSupabaseConfigured || !supabase) {
    return res.status(503).json({ error: 'Supabase is not configured on the server' });
  }

  const { userId, error: authError } = await resolveUserId(
    req,
    req.query.userId || (req.body && (req.body.userId || req.body.user_id))
  );
  if (!userId) {
    return res.status(401).json({ error: authError });
  }

  try {
    const { data, error } = await supabase
      .from('meals')
      .delete()
      .eq('id', req.params.id)
      .eq('user_id', userId)
      .select('id')
      .single();

    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Meal not found' });

    return res.json({ deleted: true, id: data.id });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to delete meal' });
  }
});

module.exports = router;
