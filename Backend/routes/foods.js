const express = require('express');
const fs = require('fs');
const path = require('path');
const { supabase, isSupabaseConfigured } = require('../lib/supabase');

const router = express.Router();

let cachedFoods = null;

function loadDatasetFoods() {
  if (cachedFoods) return cachedFoods;

  const datasetsDir = path.resolve(__dirname, '../../Frontend/public/datasets');
  const results = [];

  const malaysianPath = path.join(datasetsDir, 'malaysian_foods.json');
  if (fs.existsSync(malaysianPath)) {
    try {
      const items = JSON.parse(fs.readFileSync(malaysianPath, 'utf8'));
      if (Array.isArray(items)) {
        for (const item of items) {
          results.push({ ...item, source: item.source || 'malaysian' });
        }
      }
    } catch (err) {
      console.warn('Could not parse malaysian_foods.json:', err.message);
    }
  }

  const optimizedPath = path.join(datasetsDir, 'optimized_foods.json');
  if (fs.existsSync(optimizedPath)) {
    try {
      const items = JSON.parse(fs.readFileSync(optimizedPath, 'utf8'));
      if (Array.isArray(items)) {
        for (const item of items) {
          results.push({ ...item, source: item.source || 'usda' });
        }
      }
    } catch (err) {
      console.warn('Could not parse optimized_foods.json:', err.message);
    }
  }

  cachedFoods = results;
  return cachedFoods;
}

/**
 * GET /api/foods/search?q=nasi&limit=20&category=...
 * Searches local standard-portion datasets and Supabase food_items table.
 */
router.get('/search', async (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const category = String(req.query.category || '').trim().toLowerCase();
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));

  const allLocal = loadDatasetFoods();
  let matched = allLocal;

  if (q) {
    matched = matched.filter((f) => {
      const name = String(f.name || '').toLowerCase();
      const cat = String(f.category || '').toLowerCase();
      return name.includes(q) || cat.includes(q);
    });
  }

  if (category) {
    matched = matched.filter(
      (f) => String(f.category || '').toLowerCase() === category
    );
  }

  // Prioritize exact/startsWith matches and Malaysian dishes
  if (q) {
    matched.sort((a, b) => {
      const aName = String(a.name || '').toLowerCase();
      const bName = String(b.name || '').toLowerCase();
      const aStarts = aName.startsWith(q) ? 0 : 1;
      const bStarts = bName.startsWith(q) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;
      const aMy = a.source === 'malaysian' ? 0 : 1;
      const bMy = b.source === 'malaysian' ? 0 : 1;
      return aMy - bMy;
    });
  }

  const localSlice = matched.slice(0, limit);

  // Optionally enrich from Supabase food_items if local results are fewer than limit
  if (q && localSlice.length < limit && isSupabaseConfigured && supabase) {
    try {
      const remaining = limit - localSlice.length;
      const { data, error } = await supabase
        .from('food_items')
        .select('id, name, category, calories_per_100g, protein_per_100g, carbs_per_100g, fat_per_100g, standard_serving_name, standard_serving_grams, source')
        .ilike('name_normalized', `%${q}%`)
        .limit(remaining);

      if (!error && Array.isArray(data)) {
        const seen = new Set(localSlice.map((item) => String(item.name || '').toLowerCase()));
        for (const row of data) {
          if (!seen.has(String(row.name || '').toLowerCase())) {
            localSlice.push({
              id: row.id,
              name: row.name,
              category: row.category || 'General',
              calories: Number(row.calories_per_100g) || 0,
              protein_g: Number(row.protein_per_100g) || 0,
              carbs_g: Number(row.carbs_per_100g) || 0,
              fat_g: Number(row.fat_per_100g) || 0,
              serving_size: row.standard_serving_name
                ? `${row.standard_serving_name}${row.standard_serving_grams ? ` (${row.standard_serving_grams}g)` : ''}`
                : '100g',
              source: row.source || 'supabase',
            });
          }
        }
      }
    } catch {
      // Ignore Supabase enrichment error if table is empty or unavailable
    }
  }

  return res.json({
    query: q,
    count: localSlice.length,
    foods: localSlice,
  });
});

/**
 * GET /api/foods/:id
 */
router.get('/:id', async (req, res) => {
  const id = req.params.id;
  const local = loadDatasetFoods().find((f) => String(f.id) === String(id));
  if (local) {
    return res.json({ food: local });
  }

  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase
        .from('food_items')
        .select('*')
        .eq('id', id)
        .single();
      if (!error && data) {
        return res.json({ food: data });
      }
    } catch {}
  }

  return res.status(404).json({ error: 'Food item not found' });
});

module.exports = router;
