/**
 * localFoodSearch.ts
 * ------------------
 * Manages loading, caching, and querying of:
 * 1. Malaysian campus foods (/datasets/malaysian_foods.json) with food images (/images/foods/)
 * 2. USDA FoodData Central (/datasets/optimized_foods.json or fallback .csv)
 *
 * Provides a unified, blazing-fast search engine prioritizing Malaysian dishes.
 */

export interface LocalFood {
  id: string;
  name: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  serving_size: string;
  image_url?: string | null;
  category?: string;
  ingredients?: string[];
  aliases?: string[];
  source?: 'malaysian' | 'usda' | string;
}

let _commonCache: LocalFood[] | null = null;
let _malaysianCache: LocalFood[] | null = null;
let _usdaCache: LocalFood[] | null = null;
let _unifiedCache: LocalFood[] | null = null;

let _loadPromise: Promise<LocalFood[]> | null = null;

/**
 * Resolves a food photo URL for any food item:
 * 1. Returns existingUrl if provided
 * 2. Matches common foods to real local photos in /images/foods/*.jpg
 * 3. Falls back to a crisp inline SVG food illustration data URI
 */
export function resolveFoodImageUrl(
  name: string,
  category?: string,
  existingUrl?: string | null
): string | null {
  if (existingUrl && existingUrl.trim()) return existingUrl.trim();

  const n = `${name || ''} ${category || ''}`.toLowerCase();

  // Real local .jpg photos in Frontend/public/images/foods/
  if (n.includes('pizza') || n.includes('披萨')) return '/images/foods/pizza.jpg';
  if (n.includes('burger') || n.includes('汉堡')) return '/images/foods/burger.jpg';
  if (n.includes('fries') || n.includes('薯条')) return '/images/foods/fries.jpg';
  if (n.includes('ayam goreng') || n.includes('fried chicken') || n.includes('炸鸡')) {
    return '/images/foods/ayam-goreng.jpg';
  }
  if (n.includes('boiled egg') || n.includes('水煮蛋') || n.includes('telur rebus')) {
    return '/images/foods/boiled-eggs.jpg';
  }
  if (n.includes('karipap') || n.includes('curry puff') || n.includes('咖喱角')) {
    return '/images/foods/curry-puff.jpg';
  }
  if (
    n.includes('laksa') ||
    n.includes('叻沙') ||
    n.includes('beef noodle') ||
    n.includes('牛肉面') ||
    n.includes('pan mee') ||
    n.includes('板面') ||
    n.includes('wonton') ||
    n.includes('云吞')
  ) {
    return '/images/foods/laksa.jpg';
  }
  if (
    n.includes('maggi goreng') ||
    n.includes('mee goreng') ||
    n.includes('char kway teow') ||
    n.includes('炒粿条') ||
    n.includes('炒面') ||
    n.includes('炒快熟面')
  ) {
    return '/images/foods/mee-goreng.jpg';
  }
  if (
    n.includes('nasi goreng') ||
    n.includes('fried rice') ||
    n.includes('炒饭') ||
    n.includes('nasi lemak') ||
    n.includes('椰浆饭')
  ) {
    return '/images/foods/nasi-goreng.jpg';
  }
  if (
    n.includes('chicken rice') ||
    n.includes('鸡饭') ||
    n.includes('white rice') ||
    n.includes('白饭') ||
    n.includes('白米饭') ||
    n.includes('杂饭') ||
    n.includes('economy rice') ||
    n.includes('tofu') ||
    n.includes('豆腐') ||
    n.includes('kung pao') ||
    n.includes('宫保')
  ) {
    return '/images/foods/rice.jpg';
  }
  if (n.includes('steak') || n.includes('bak kut teh') || n.includes('肉骨茶') || n.includes('satay') || n.includes('沙爹')) {
    return '/images/foods/steak.jpg';
  }

  // Return null when no real photo exists so UI falls back to the emoji icon.
  return null;
}

/** Helper to parse CSV formatted text in browser without external dependencies */
function parseSimpleCSV(text: string): LocalFood[] {
  const lines = text.split(/\r?\n/);
  if (lines.length <= 1) return [];

  const results: LocalFood[] = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    const fields: string[] = [];
    let cur = '';
    let inQuote = false;

    for (let j = 0; j < line.length; j++) {
      const ch = line[j];
      if (ch === '"') {
        if (inQuote && line[j + 1] === '"') {
          cur += '"';
          j++;
        } else {
          inQuote = !inQuote;
        }
      } else if (ch === ',' && !inQuote) {
        fields.push(cur);
        cur = '';
      } else {
        cur += ch;
      }
    }
    fields.push(cur);

    if (fields.length >= 6) {
      results.push({
        id: fields[0],
        name: fields[1],
        calories: parseInt(fields[2], 10) || 0,
        protein_g: parseFloat(fields[3]) || 0,
        carbs_g: parseFloat(fields[4]) || 0,
        fat_g: parseFloat(fields[5]) || 0,
        serving_size: fields[6] || '100g',
        source: 'usda',
      });
    }
  }
  return results;
}

/** Fetch and cache curated common campus, fast-food, fruit & Chinese-named foods */
export async function loadCommonFoods(): Promise<LocalFood[]> {
  if (_commonCache) return _commonCache;

  try {
    const res = await fetch('/datasets/common_campus_foods.json');
    if (!res.ok) throw new Error(`Status ${res.status}`);
    const data: any[] = await res.json();
    _commonCache = data.map((d, idx) => ({
      id: d.id || `common_${idx}`,
      name: d.name,
      calories: Math.round(d.calories || 0),
      protein_g: Math.round((d.protein_g || 0) * 10) / 10,
      carbs_g: Math.round((d.carbs_g || 0) * 10) / 10,
      fat_g: Math.round((d.fat_g || 0) * 10) / 10,
      serving_size: d.serving_size || '1 serving',
      image_url: resolveFoodImageUrl(d.name, d.category, d.image_url),
      category: d.category || 'Common Dish',
      ingredients: d.ingredients || [],
      aliases: Array.isArray(d.aliases) ? d.aliases : [],
      source: 'malaysian',
    }));
    return _commonCache;
  } catch (err: any) {
    console.warn('[localFoodSearch] Failed to load common_campus_foods.json:', err.message);
    return [];
  }
}

/** Fetch and cache the Malaysian food catalog */
export async function loadMalaysianFoods(): Promise<LocalFood[]> {
  if (_malaysianCache) return _malaysianCache;

  console.log('[localFoodSearch] Attempting to fetch Malaysian foods dataset from /datasets/malaysian_foods.json ...');
  try {
    const res = await fetch('/datasets/malaysian_foods.json');
    if (!res.ok) throw new Error(`Status ${res.status}`);
    const data: any[] = await res.json();
    _malaysianCache = data.map((d, idx) => ({
      id: d.id || `malay_${idx}`,
      name: d.name,
      calories: Math.round(d.calories || 0),
      protein_g: Math.round((d.protein_g || 0) * 10) / 10,
      carbs_g: Math.round((d.carbs_g || 0) * 10) / 10,
      fat_g: Math.round((d.fat_g || 0) * 10) / 10,
      serving_size: d.serving_size || '1 serving',
      image_url: resolveFoodImageUrl(d.name, d.category, d.image_url),
      category: d.category || 'Malaysian Dish',
      ingredients: d.ingredients || [],
      source: 'malaysian',
    }));
    console.log(`[localFoodSearch] ✅ Loaded ${_malaysianCache.length} Malaysian foods into memory.`);
    return _malaysianCache;
  } catch (err: any) {
    console.warn('[localFoodSearch] Failed to load malaysian_foods.json:', err.message);
    return [];
  }
}

/** Fetch and cache the USDA dataset (JSON with CSV fallback) */
export async function loadUSDAFoods(): Promise<LocalFood[]> {
  if (_usdaCache) return _usdaCache;

  console.log('[localFoodSearch] Attempting to fetch USDA dataset from /datasets/optimized_foods.json (or .csv) ...');
  // Try JSON first
  try {
    const res = await fetch('/datasets/optimized_foods.json');
    if (res.ok) {
      const data: any[] = await res.json();
      _usdaCache = data.map((d) => ({
        ...d,
        image_url: resolveFoodImageUrl(d.name, d.category, d.image_url),
        source: 'usda',
      }));
      console.log(`[localFoodSearch] ✅ Loaded ${_usdaCache.length} USDA foods from JSON.`);
      return _usdaCache;
    }
  } catch (err: any) {
    console.warn('[localFoodSearch] USDA JSON fetch failed, trying CSV fallback...', err.message);
  }

  // Fallback to CSV
  try {
    const res = await fetch('/datasets/optimized_foods.csv');
    if (!res.ok) throw new Error(`CSV fetch returned status ${res.status}`);
    const text = await res.text();
    _usdaCache = parseSimpleCSV(text);
    console.log(`[localFoodSearch] ✅ Loaded ${_usdaCache.length} USDA foods from CSV.`);
    return _usdaCache;
  } catch (csvErr: any) {
    console.error('[localFoodSearch] ❌ Failed to load USDA dataset:', csvErr.message);
    return [];
  }
}

/**
 * Unified loader: loads both Malaysian and USDA foods and returns the combined catalog.
 */
export async function loadLocalFoods(): Promise<LocalFood[]> {
  if (_unifiedCache && _unifiedCache.length > 0) return _unifiedCache;
  if (_loadPromise) return _loadPromise;

  _loadPromise = (async () => {
    console.log('[localFoodSearch] Initiating load of all local food datasets (Common + Malaysian + USDA)...');
    const [common, malaysian, usda] = await Promise.all([
      loadCommonFoods(),
      loadMalaysianFoods(),
      loadUSDAFoods(),
    ]);

    if (common.length === 0 && malaysian.length === 0 && usda.length === 0) {
      throw new Error('Could not load datasets: neither malaysian_foods.json nor optimized_foods found.');
    }

    // Place curated common/Chinese/Malaysian foods at the front
    _unifiedCache = [...common, ...malaysian, ...usda];
    console.log(`[localFoodSearch] 🎉 Unified catalog ready with ${_unifiedCache.length} total foods (${common.length} Common, ${malaysian.length} Malaysian, ${usda.length} USDA)`);
    return _unifiedCache;
  })();

  return _loadPromise;
}

/**
 * Filter the in-memory food catalog by query string and optional nutrition filters.
 * Returns Malaysian foods first, followed by USDA foods.
 */
export function searchLocalFoods(
  foods: LocalFood[],
  q: string,
  limit = 20,
  filters?: { maxCalories?: number; highProtein?: boolean }
): LocalFood[] {
  const searchTerm = (q || '').trim();
  if (!searchTerm) {
    console.log('[localFoodSearch] searchLocalFoods query is empty. Returning 0 results.');
    return [];
  }

  const lower = searchTerm.toLowerCase();
  const malaysianMatches: LocalFood[] = [];
  const usdaMatches: LocalFood[] = [];

  for (const food of foods) {
    const nameMatch = food.name && food.name.toLowerCase().includes(lower);
    const catMatch = food.category && food.category.toLowerCase().includes(lower);
    const aliasMatch =
      Array.isArray(food.aliases) &&
      food.aliases.some((alias) => alias.toLowerCase().includes(lower));

    if (nameMatch || catMatch || aliasMatch) {
      // Apply filters if specified
      if (filters?.maxCalories && food.calories > filters.maxCalories) continue;
      if (filters?.highProtein && food.protein_g < 20) continue;

      if (food.source === 'malaysian') {
        malaysianMatches.push(food);
      } else {
        usdaMatches.push(food);
      }
    }
  }

  // Combine results with Malaysian foods prioritized
  const combined = [...malaysianMatches, ...usdaMatches].slice(0, limit);

  console.log(
    `[localFoodSearch] Query (q): "${searchTerm}" | Matched: ${combined.length} (${malaysianMatches.length} Malaysian, ${usdaMatches.length} USDA)`,
    combined
  );

  return combined;
}

/** Reset in-memory cache */
export function clearLocalFoodCache(): void {
  _commonCache = null;
  _malaysianCache = null;
  _usdaCache = null;
  _unifiedCache = null;
  _loadPromise = null;
}

const NON_FOOD_LATIN_WORDS = [
  // Electronics & gadgets
  'phone', 'iphone', 'smartphone', 'laptop', 'computer', 'pc', 'keyboard', 'monitor',
  'screen', 'ipad', 'charger', 'cable', 'headphone', 'headphones', 'earphone', 'earphones',
  'airpods', 'camera', 'television', 'tv', 'printer', 'router', 'battery', 'remote',
  // Furniture & household objects
  'chair', 'desk', 'sofa', 'couch', 'bed', 'pillow', 'blanket', 'lamp', 'door', 'window',
  'wall', 'floor', 'curtain', 'mirror', 'clock', 'broom', 'mop', 'bucket', 'trash',
  'garbage', 'rubbish', 'tissue', 'toilet', 'soap', 'shampoo', 'detergent', 'toothpaste',
  'toothbrush', 'towel', 'spoon', 'fork', 'chopstick', 'chopsticks', 'scissors',
  // Stationery & personal items
  'pen', 'pencil', 'eraser', 'ruler', 'notebook', 'book', 'paper', 'document', 'folder',
  'stapler', 'glue', 'backpack', 'wallet', 'purse', 'money', 'cash', 'coin', 'coins',
  'passport', 'key', 'keys', 'lock',
  // Clothing & accessories
  'shirt', 'tshirt', 't-shirt', 'pants', 'jeans', 'shorts', 'skirt', 'dress', 'jacket',
  'coat', 'hoodie', 'sweater', 'sock', 'socks', 'shoe', 'shoes', 'sneaker', 'sneakers',
  'slipper', 'slippers', 'hat', 'cap', 'glasses', 'sunglasses', 'belt', 'necklace', 'bracelet',
  // Vehicles, materials, tools, people, pests & non-edibles
  'car', 'bike', 'bicycle', 'motorcycle', 'bus', 'train', 'airplane', 'truck', 'tire',
  'wheel', 'petrol', 'gasoline', 'diesel', 'stone', 'rock', 'sand', 'dirt', 'mud', 'soil',
  'brick', 'wood', 'plastic', 'metal', 'iron', 'steel', 'cement', 'concrete', 'hammer',
  'screwdriver', 'wrench', 'person', 'human', 'dog', 'cat', 'pet', 'cockroach', 'ant',
  'mosquito', 'rat', 'medicine', 'pill', 'pills', 'cigarette', 'cigarettes', 'vape',
  'tobacco', 'bleach', 'poison', 'acid', 'kerusi', 'meja', 'pensel', 'buku', 'kasut',
  'baju', 'seluar', 'kereta', 'telefon', 'komputer', 'kunci', 'sampah', 'sabun',
];

const NON_FOOD_LATIN_REGEX = new RegExp(`\\b(${NON_FOOD_LATIN_WORDS.join('|')})\\b`, 'i');

const NON_FOOD_SUBSTRINGS = [
  '手机', '电脑', '笔记本', '键盘', '鼠标', '耳机', '充电器', '相机', '电视',
  '椅子', '桌子', '沙发', '枕头', '台灯', '窗户', '垃圾', '纸巾', '肥皂',
  '洗发水', '牙膏', '牙刷', '毛巾', '勺子', '筷子', '剪刀', '铅笔', '橡皮',
  '文件', '书包', '钱包', '钥匙', '身份证', '衣服', '裤子', '鞋子', '袜子',
  '帽子', '眼镜', '项链', '汽车', '摩托车', '自行车', '石头', '泥土', '木头',
  '塑料', '锤子', '蟑螂', '蚊子', '香烟', '手机壳', '塑料袋', 'plastic bag',
  'toilet paper', 'id card', 'credit card', 'wooden table', 'empty plate',
];

const GIBBERISH_REGEX = /^(asdf+|qwer+|zxcv+|test+|testing|none|nothing|nil|null|n\/a|na|idk|xxx+|aaa+|bbb+|ccc+)$/i;

export interface ManualFoodValidationResult {
  valid: boolean;
  reason?: string;
}

/**
 * Rejects obvious non-food items, household objects, stationery, electronics,
 * and gibberish during manual meal entry while allowing all real foods/drinks.
 */
export function validateManualFoodName(
  name: string,
  knownFoods: LocalFood[] = []
): ManualFoodValidationResult {
  const trimmed = (name || '').trim();
  if (trimmed.length < 2) {
    return { valid: false, reason: 'Please enter a valid food or drink name (at least 2 characters).' };
  }

  // Must contain at least one letter or CJK character
  if (!/[\p{L}\u4e00-\u9fff]/u.test(trimmed)) {
    return { valid: false, reason: 'Meal name must contain letters — numbers or symbols alone are not allowed.' };
  }

  const lower = trimmed.toLowerCase();

  if (GIBBERISH_REGEX.test(lower)) {
    return { valid: false, reason: `"${trimmed}" is not a food or drink.` };
  }

  // Allow any exact or alias match from the loaded food datasets (e.g. "Super Ring")
  const matchesKnownFood = knownFoods.some(
    (food) =>
      food.name.toLowerCase() === lower ||
      (food.aliases || []).some((alias) => alias.toLowerCase() === lower)
  );
  if (matchesKnownFood) {
    return { valid: true };
  }

  const latinMatch = lower.match(NON_FOOD_LATIN_REGEX);
  if (latinMatch) {
    return {
      valid: false,
      reason: `"${trimmed}" is not a food or drink.`,
    };
  }

  const subMatch = NON_FOOD_SUBSTRINGS.find((term) => lower.includes(term));
  if (subMatch) {
    return {
      valid: false,
      reason: `"${trimmed}" is not a food or drink.`,
    };
  }

  return { valid: true };
}
