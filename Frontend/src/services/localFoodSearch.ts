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
): string {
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
    n.includes('豆腐') ||
    n.includes('宫保')
  ) {
    return '/images/foods/rice.jpg';
  }
  if (n.includes('steak') || n.includes('bak kut teh') || n.includes('肉骨茶') || n.includes('satay') || n.includes('沙爹')) {
    return '/images/foods/steak.jpg';
  }

  // Crisp inline SVG food illustration for drinks, fruits, dim sum, snacks, etc.
  let emoji = '🍽️';
  let bg1 = '#FEF3C7';
  let bg2 = '#FDE68A';

  if (n.includes('coca-cola') || n.includes('coke') || n.includes('可乐') || n.includes('100plus') || n.includes('100-plus') || n.includes('fanta') || n.includes('sprite') || n.includes('pepsi') || n.includes('芬达') || n.includes('雪碧') || n.includes('百事')) {
    emoji = '🥤'; bg1 = '#FEE2E2'; bg2 = '#FECACA';
  } else if (n.includes('boba') || n.includes('bubble') || n.includes('珍珠奶茶') || n.includes('teh tarik') || n.includes('拉茶')) {
    emoji = '🧋'; bg1 = '#FFEDD5'; bg2 = '#FED7AA';
  } else if (n.includes('coffee') || n.includes('kopi') || n.includes('americano') || n.includes('nescafe') || n.includes('咖啡') || n.includes('美式')) {
    emoji = '☕'; bg1 = '#EFEBE9'; bg2 = '#D7CCC8';
  } else if (n.includes('milo') || n.includes('美禄') || n.includes('matcha') || n.includes('抹茶') || n.includes('soy') || n.includes('豆浆') || n.includes('green tea') || n.includes('绿茶') || n.includes('chrysanthemum') || n.includes('菊花茶')) {
    emoji = '🍵'; bg1 = '#DCFCE7'; bg2 = '#BBF7D0';
  } else if (n.includes('roti') || n.includes('煎饼') || n.includes('bao') || n.includes('包') || n.includes('bread') || n.includes('gardenia') || n.includes('toast') || n.includes('面包') || n.includes('apam balik')) {
    emoji = '🫓'; bg1 = '#FEF3C7'; bg2 = '#FDE68A';
  } else if (n.includes('tam-tam') || n.includes('tamtam') || n.includes('oat') || n.includes('krunch') || n.includes('crunch') || n.includes('lexus') || n.includes('oreo') || n.includes('super ring') || n.includes('twisties') || n.includes('饼干') || n.includes('脆')) {
    emoji = '🍪'; bg1 = '#FEF3C7'; bg2 = '#FDE68A';
  } else if (n.includes('kitkat') || n.includes('kit kat') || n.includes('chocolate') || n.includes('巧克力')) {
    emoji = '🍫'; bg1 = '#EFEBE9'; bg2 = '#D7CCC8';
  } else if (n.includes('siew mai') || n.includes('har gow') || n.includes('dumpling') || n.includes('烧卖') || n.includes('虾饺') || n.includes('水饺')) {
    emoji = '🥟'; bg1 = '#FEF9C3'; bg2 = '#FEF08A';
  } else if (n.includes('egg tart') || n.includes('蛋挞')) {
    emoji = '🥧'; bg1 = '#FEF3C7'; bg2 = '#FCD34D';
  } else if (n.includes('yong tau foo') || n.includes('酿豆腐')) {
    emoji = '🍲'; bg1 = '#E0F2FE'; bg2 = '#BAE6FD';
  } else if (n.includes('apple') || n.includes('苹果')) {
    emoji = '🍎'; bg1 = '#FEE2E2'; bg2 = '#FECACA';
  } else if (n.includes('banana') || n.includes('香蕉')) {
    emoji = '🍌'; bg1 = '#FEF9C3'; bg2 = '#FEF08A';
  } else if (n.includes('watermelon') || n.includes('西瓜')) {
    emoji = '🍉'; bg1 = '#DCFCE7'; bg2 = '#FECDD3';
  } else if (n.includes('grape') || n.includes('葡萄') || n.includes('提子')) {
    emoji = '🍇'; bg1 = '#F3E8FF'; bg2 = '#E9D5FF';
  } else if (n.includes('orange') || n.includes('橙')) {
    emoji = '🍊'; bg1 = '#FFEDD5'; bg2 = '#FED7AA';
  } else if (n.includes('mango') || n.includes('芒果')) {
    emoji = '🥭'; bg1 = '#FEF3C7'; bg2 = '#FDE68A';
  } else if (n.includes('pineapple') || n.includes('黄梨') || n.includes('凤梨')) {
    emoji = '🍍'; bg1 = '#FEF9C3'; bg2 = '#FDE047';
  } else if (n.includes('strawberry') || n.includes('草莓')) {
    emoji = '🍓'; bg1 = '#FFE4E6'; bg2 = '#FECDD3';
  } else if (n.includes('blueberry') || n.includes('蓝莓')) {
    emoji = '🫐'; bg1 = '#DBEAFE'; bg2 = '#BFDBFE';
  } else if (n.includes('kiwi') || n.includes('奇异果') || n.includes('猕猴桃')) {
    emoji = '🥝'; bg1 = '#ECFCCB'; bg2 = '#D9F99D';
  } else if (n.includes('pear') || n.includes('梨')) {
    emoji = '🍐'; bg1 = '#ECFCCB'; bg2 = '#BEF264';
  } else if (n.includes('avocado') || n.includes('牛油果')) {
    emoji = '🥑'; bg1 = '#DCFCE7'; bg2 = '#BBF7D0';
  } else if (n.includes('melon') || n.includes('蜜瓜') || n.includes('papaya') || n.includes('木瓜') || n.includes('dragon') || n.includes('火龙果') || n.includes('guava') || n.includes('durian') || n.includes('榴莲') || n.includes('rambutan') || n.includes('mangosteen') || n.includes('lychee') || n.includes('荔枝')) {
    emoji = '🍈'; bg1 = '#DCFCE7'; bg2 = '#FEF3C7';
  } else if (n.includes('salad') || n.includes('沙拉')) {
    emoji = '🥗'; bg1 = '#DCFCE7'; bg2 = '#BBF7D0';
  } else if (n.includes('oat') || n.includes('燕麦') || n.includes('yogurt') || n.includes('酸奶')) {
    emoji = '🥣'; bg1 = '#E0F2FE'; bg2 = '#BAE6FD';
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${bg1}"/><stop offset="100%" stop-color="${bg2}"/></linearGradient></defs><rect width="120" height="120" rx="20" fill="url(#g)"/><text x="60" y="74" font-size="56" text-anchor="middle">${emoji}</text></svg>`;
  if (typeof window !== 'undefined' && typeof window.btoa === 'function') {
    const b64 = window.btoa(unescape(encodeURIComponent(svg)));
    return `data:image/svg+xml;base64,${b64}`;
  }
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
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
