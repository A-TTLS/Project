/**
 * aiTrustService.ts (SCRUM-91)
 * ----------------------------
 * Checks an AI calorie estimate so the user can see where it came from and
 * whether it is plausible. Everything runs in the app: no extra AI calls.
 *
 * 1. Source + confidence  (on-device model vs Gemini)
 * 2. Database cross-check (Malaysian/common dishes per serving, USDA per 100 g)
 * 3. Macro check          (Atwater: protein x4 + carbs x4 + fat x9)
 * 4. Likely range         (wider when we are less sure)
 */
import { loadLocalFoods, type LocalFood } from './localFoodSearch';

export type EstimateSource = 'local' | 'gemini' | 'unknown';
export type ConfidenceLevel = 'high' | 'medium' | 'low';

export interface NutritionValues {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export interface TrustItem extends NutritionValues {
  name: string;
  portion_estimate?: string;
}

export interface DatabaseMatch extends NutritionValues {
  /** Name of the dish in the database (or "N dishes" for a mixed plate). */
  name: string;
  /** e.g. "1 plate (350g)" or "350 g (USDA per 100 g, scaled)" */
  basis: string;
  sourceLabel: string;
  /**
   * True when the entry carries a category-average profile shared by many dishes
   * (common in the scraped Malaysian recipe dataset), so it is only a rough guide.
   */
  estimated?: boolean;
  /** Match score (0-1+); higher is more certain. */
  score?: number;
  /** True when the values were scaled by the AI's gram estimate (needed to calculate from the database). */
  scaledByGrams?: boolean;
}

export interface MacroCheck {
  macroKcal: number;
  /** Signed difference of the AI kcal vs the macro kcal, in percent. */
  gapPct: number;
  consistent: boolean;
}

export interface TrustReport {
  source: EstimateSource;
  sourceLabel: string;
  confidence: number | null;
  level: ConfidenceLevel;
  macro: MacroCheck | null;
  db: DatabaseMatch | null;
  /** Signed difference of the AI kcal vs the database kcal, in percent. */
  dbDiffPct: number | null;
  range: { low: number; high: number; spreadPct: number };
  /** Hybrid mode: share of calories calculated from the database (0-1), else 0. */
  dbShare: number;
  /** Hybrid mode: the AI's own guess vs the logged value, in percent. */
  aiDiffPct: number | null;
}

/** Database and AI within this many percent count as "close". */
export const DB_CLOSE_PCT = 25;
/** Calories and macros within this many percent count as consistent. */
export const MACRO_TOLERANCE_PCT = 15;

const STOP_WORDS = new Set([
  'with', 'and', 'the', 'a', 'an', 'of', 'in', 'on', 'side', 'set', 'plate', 'bowl', 'serving', 'piece', 'pieces',
  'dengan', 'dan', 'sedap', 'resepi', 'mudah', 'ala', 'style', 'homemade', 'simple', 'special', 'biasa',
]);

/** Phrases rewritten before splitting, so different wordings of one food meet. */
const PHRASES: Array<[RegExp, string]> = [
  [/sunny[\s-]*side[\s-]*up/g, 'fried egg'],
  [/telur mata( kerbau)?/g, 'fried egg'],
  [/(half|soft|hard)[\s-]*boiled/g, 'boiled'],
  [/stir[\s-]*fried/g, 'fried'],
  [/ikan bilis/g, 'anchovy'],
  [/\b(mee|mi) hoon\b/g, 'beehoon'],
  // Dish names where "fried" is the dish itself, not a side detail.
  [/\b(nasi goreng|fried rice)\b/g, 'friedrice'],
  [/\b(mee goreng|mi goreng|fried noodles?)\b/g, 'friednoodle'],
  [/\b(bihun goreng|beehoon goreng|fried beehoon|fried bee hoon|fried vermicelli)\b/g, 'friedbeehoon'],
];

/** Malay and spelling variants mapped to one English word. */
const SYNONYMS: Record<string, string> = {
  nasi: 'rice', ayam: 'chicken', goreng: 'fried', mee: 'noodle', mi: 'noodle', telur: 'egg', ikan: 'fish',
  daging: 'beef', kambing: 'mutton', itik: 'duck', sotong: 'squid', udang: 'prawn', shrimp: 'prawn',
  kerang: 'cockle', bilis: 'anchovy', sayur: 'vegetable', veggie: 'vegetable', kari: 'curry', campur: 'mixed',
  ais: 'iced', ice: 'iced', teh: 'tea', kopi: 'coffee', bakar: 'grilled', panggang: 'roasted', roast: 'roasted',
  rebus: 'boiled', limau: 'lemon', timun: 'cucumber', pisang: 'banana', sup: 'soup', kuah: 'gravy',
  capati: 'chapati', chapatti: 'chapati', wonton: 'wantan', kuey: 'kway', koay: 'kway', teow: 'teow',
  char: 'char', siu: 'siew', kachang: 'kacang', biryani: 'briyani', beryani: 'briyani', chendol: 'cendol',
  bihun: 'beehoon', meehoon: 'beehoon', mihun: 'beehoon', vermicelli: 'beehoon', dal: 'dhal', dahl: 'dhal',
  thosai: 'tosai', dosa: 'tosai', dosai: 'tosai', prata: 'prata',
};

/** Cooking methods: a fried egg is not a boiled egg. */
const METHODS = new Set(['fried', 'boiled', 'steamed', 'grilled', 'roasted', 'baked', 'scrambled', 'poached', 'raw']);
/** Main proteins: sambal is not sambal with cockles. */
const PROTEINS = new Set([
  'chicken', 'beef', 'fish', 'prawn', 'squid', 'mutton', 'lamb', 'duck', 'pork', 'egg', 'tofu', 'cockle', 'crab', 'anchovy',
]);

function singular(word: string): string {
  return word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word;
}

export function tokens(value: string): string[] {
  let text = value.toLowerCase();
  for (const [pattern, replacement] of PHRASES) text = text.replace(pattern, replacement);
  return text
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .map((word) => SYNONYMS[word] ?? SYNONYMS[singular(word)] ?? singular(word))
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word) && !/^\d+$/.test(word));
}

function round(value: number): number {
  return Math.round(Number.isFinite(value) ? value : 0);
}

/** Atwater factors: protein 4, carbs 4, fat 9 kcal per gram. */
export function macroCalories(values: Pick<NutritionValues, 'protein_g' | 'carbs_g' | 'fat_g'>): number {
  return values.protein_g * 4 + values.carbs_g * 4 + values.fat_g * 9;
}

export function checkMacros(values: NutritionValues): MacroCheck | null {
  const macroKcal = macroCalories(values);
  if (macroKcal <= 0 || values.calories <= 0) return null;
  const gapPct = ((values.calories - macroKcal) / macroKcal) * 100;
  return { macroKcal: round(macroKcal), gapPct: round(gapPct), consistent: Math.abs(gapPct) <= MACRO_TOLERANCE_PCT };
}

/** Grams or millilitres written in a portion, e.g. "1 plate (~350g)" -> 350. */
export function gramsFromPortion(portion?: string): number | null {
  const match = (portion || '').match(/(\d+(?:\.\d+)?)\s*(g|gram|grams|ml)\b/i);
  const grams = match ? Number(match[1]) : NaN;
  return Number.isFinite(grams) && grams > 0 ? grams : null;
}

interface CatalogIndex {
  idf: Map<string, number>;
  maxIdf: number;
  entries: Array<{ food: LocalFood; labels: string[][] }>;
  /** Foods whose nutrition profile is a shared placeholder rather than dish-specific data. */
  templated: Set<LocalFood>;
}

/** A profile shared by this many dishes is treated as a category average, not real data. */
const TEMPLATE_MIN_SHARE = 5;

const indexCache = new WeakMap<LocalFood[], CatalogIndex>();

/** Tokenises the catalog once and weights rare words (e.g. "penyet") above common ones (e.g. "rice"). */
function indexCatalog(foods: LocalFood[]): CatalogIndex {
  const cached = indexCache.get(foods);
  if (cached) return cached;
  const df = new Map<string, number>();
  const entries = foods.map((food) => {
    const labels = [food.name, ...(food.aliases ?? [])].map(tokens).filter((label) => label.length);
    for (const word of new Set(labels.flat())) df.set(word, (df.get(word) ?? 0) + 1);
    return { food, labels };
  });
  const n = foods.length || 1;
  const idf = new Map<string, number>();
  for (const [word, count] of df) idf.set(word, Math.log(1 + n / count));
  const profileCount = new Map<string, LocalFood[]>();
  for (const food of foods) {
    if (food.source === 'usda' || (food as LocalFood & { ref?: string }).ref) continue;
    const key = `${food.calories}|${food.protein_g}|${food.carbs_g}|${food.fat_g}|${food.serving_size}`;
    profileCount.set(key, [...(profileCount.get(key) ?? []), food]);
  }
  const templated = new Set<LocalFood>();
  for (const group of profileCount.values()) {
    if (group.length >= TEMPLATE_MIN_SHARE) group.forEach((food) => templated.add(food));
  }
  const index = { idf, maxIdf: Math.log(1 + n), entries, templated };
  indexCache.set(foods, index);
  return index;
}

function guardPenalty(query: string[], cand: string[]): number {
  let factor = 1;
  const queryMethods = query.filter((word) => METHODS.has(word));
  const candMethods = cand.filter((word) => METHODS.has(word));
  if (queryMethods.length && candMethods.length && !queryMethods.some((word) => candMethods.includes(word))) {
    factor *= 0.5;
  }
  const queryProteins = query.filter((word) => PROTEINS.has(word));
  const extraProteins = cand.filter((word) => PROTEINS.has(word) && !query.includes(word));
  if (extraProteins.length) factor *= queryProteins.length ? 0.5 : 0.75;
  // "Steamed chicken rice" is not plain steamed rice.
  if (queryProteins.length && !cand.some((word) => PROTEINS.has(word))) factor *= 0.8;
  return factor;
}

function matchScore(query: string[], labels: string[][], index: CatalogIndex): { score: number; covered: boolean } {
  // Cooking words are modifiers, so they count half: "steamed chicken rice" is about chicken rice.
  const weight = (word: string) => (index.idf.get(word) ?? index.maxIdf) * (METHODS.has(word) ? 0.5 : 1);
  const queryWeight = query.reduce((sum, word) => sum + weight(word), 0);
  if (!queryWeight) return { score: 0, covered: false };
  let best = 0;
  let covered = false;
  for (const cand of labels) {
    const shared = query.filter((word) => cand.includes(word));
    if (!shared.length) continue;
    const sharedWeight = shared.reduce((sum, word) => sum + weight(word), 0);
    const candWeight = new Set(cand).size ? [...new Set(cand)].reduce((sum, word) => sum + weight(word), 0) : 1;
    // Word order matters for dish names: "nasi goreng ayam" is fried rice, not "nasi lemak ayam goreng".
    const bigrams = (words: string[]) => words.slice(1).map((word, i) => `${words[i]} ${word}`);
    const queryPairs = bigrams(query);
    const candPairs = new Set(bigrams(cand));
    const pairBonus = queryPairs.length ? 1 + 0.2 * (queryPairs.filter((pair) => candPairs.has(pair)).length / queryPairs.length) : 1;
    // Cover the (weighted) query; gently penalise extra words in the candidate.
    const score =
      (sharedWeight / queryWeight) * Math.pow(Math.min(1, sharedWeight / candWeight), EXTRA_WORD_EXPONENT) * pairBonus * guardPenalty(query, cand);
    if (score > best) {
      best = score;
      covered = shared.length === query.length;
    }
  }
  return { score: best, covered };
}

const MIN_SCORE = 0.55;
const EXTRA_WORD_EXPONENT = 0.5;

/** Ranks database entries for a detected item name (best first). Exported for testing. */
export function rankDatabaseMatches(
  name: string,
  foods: LocalFood[],
  grams: number | null,
  limit = 5,
): Array<{ food: LocalFood; score: number; covered: boolean }> {
  const query = [...new Set(tokens(name))];
  if (!query.length) return [];
  const index = indexCatalog(foods);
  const ranked: Array<{ food: LocalFood; score: number; covered: boolean }> = [];
  for (const { food, labels } of index.entries) {
    const isUsda = food.source === 'usda';
    // USDA values are per 100 g, so they are only comparable when we know the grams.
    if (isUsda && !grams) continue;
    const result = matchScore(query, labels, index);
    const score = isUsda ? result.score * 0.9 : result.score; // prefer local dishes on a tie
    if (score > 0) ranked.push({ food, score, covered: result.covered });
  }
  // Stable sort keeps catalog order (sourced extras first) on ties.
  return ranked.sort((a, b) => b.score - a.score).slice(0, limit);
}

/** Finds the closest database entry for one detected item, at the AI's portion. */
export function findDatabaseMatch(item: TrustItem, foods: LocalFood[]): DatabaseMatch | null {
  const grams = gramsFromPortion(item.portion_estimate);
  const [top] = rankDatabaseMatches(item.name, foods, grams, 1);
  if (!top || top.score < MIN_SCORE) return null;
  return buildMatch(item, top.food, top.score, foods);
}

/** Turns a catalog entry into nutrition for the AI's portion (scaled by grams or count when possible). */
function buildMatch(item: TrustItem, food: LocalFood, score: number, foods: LocalFood[]): DatabaseMatch {
  const grams = gramsFromPortion(item.portion_estimate);
  const best = { score };
  if (food.source === 'usda' && grams) {
    const factor = grams / 100;
    return {
      name: food.name,
      calories: food.calories * factor,
      protein_g: food.protein_g * factor,
      carbs_g: food.carbs_g * factor,
      fat_g: food.fat_g * factor,
      basis: `${round(grams)} g (scaled from per 100 g)`,
      sourceLabel: 'USDA FoodData Central',
      score: best.score,
      scaledByGrams: true,
    };
  }
  // Bring the database serving to the AI's portion when both sizes are known.
  const serving = food.serving_size || '1 serving';
  const factor = servingFactor(item.portion_estimate, serving);
  const dbGrams = gramsFromPortion(serving);
  return {
    name: food.name,
    calories: food.calories * factor,
    protein_g: food.protein_g * factor,
    carbs_g: food.carbs_g * factor,
    fat_g: food.fat_g * factor,
    basis: factor === 1 ? serving : `${serving}, scaled ×${Math.round(factor * 100) / 100} to your portion`,
    sourceLabel: localSourceLabel(food),
    estimated: indexCatalog(foods).templated.has(food),
    score: best.score,
    // Gram-scaled only when both weights are known and the ratio was used (servingFactor ignores implausible ratios).
    scaledByGrams: Boolean(grams && dbGrams && (factor !== 1 || dbGrams === grams)),
  };
}

function localSourceLabel(food: LocalFood): string {
  const ref = (food as LocalFood & { ref?: string }).ref ?? '';
  if (ref.includes('HealthXchange')) return 'SingHealth hawker food data';
  if (ref.includes('Health Promotion Board')) return 'HPB Singapore data';
  if (ref.startsWith('USDA')) return 'USDA FoodData Central';
  return 'Malaysian food database';
}

function countAndUnit(portion?: string): { count: number; unit: string } | null {
  const match = (portion || '').trim().toLowerCase().match(/^(\d+(?:\.\d+)?)\s+([a-z]+)/);
  if (!match) return null;
  return { count: Number(match[1]), unit: match[2].replace(/s$/, '').replace(/e$/, '') };
}

/** Ratio of the AI portion to the database serving: by grams, else by count ("2 pieces" vs "1 piece"). */
export function servingFactor(aiPortion: string | undefined, dbServing: string): number {
  const aiGrams = gramsFromPortion(aiPortion);
  const dbGrams = gramsFromPortion(dbServing);
  let factor = 1;
  if (aiGrams && dbGrams) {
    factor = aiGrams / dbGrams;
  } else {
    const ai = countAndUnit(aiPortion);
    const db = countAndUnit(dbServing);
    if (ai && db && ai.unit === db.unit && db.count > 0) factor = ai.count / db.count;
  }
  // Ignore implausible ratios rather than compare against a nonsense serving.
  return factor >= 0.25 && factor <= 4 ? factor : 1;
}

/** A mixed plate is only cross-checked when every item has a database match. */
export function findPlateMatch(items: TrustItem[], foods: LocalFood[]): DatabaseMatch | null {
  if (items.length === 1) return findDatabaseMatch(items[0], foods);
  const matches = items.map((item) => findDatabaseMatch(item, foods));
  if (!matches.length || matches.some((match) => !match)) return null;
  const all = matches as DatabaseMatch[];
  const sources = Array.from(new Set(all.map((match) => match.sourceLabel)));
  return {
    name: `${all.length} dishes`,
    calories: all.reduce((sum, match) => sum + match.calories, 0),
    protein_g: all.reduce((sum, match) => sum + match.protein_g, 0),
    carbs_g: all.reduce((sum, match) => sum + match.carbs_g, 0),
    fat_g: all.reduce((sum, match) => sum + match.fat_g, 0),
    basis: all.map((match) => match.name).join(' + '),
    sourceLabel: sources.join(' + '),
    estimated: all.some((match) => match.estimated),
  };
}

export interface BuildTrustInput {
  source: EstimateSource;
  confidence?: number | null;
  /** Nutrition for ONE portion (1x), as the AI estimated it or the user edited it. */
  values: NutritionValues;
  db: DatabaseMatch | null;
  /** Portion multiplier chosen by the user (1x = 1). */
  multiplier: number;
  /** Hybrid calculation summary for the current choice, when the database did the maths. */
  calc?: { dbShare: number; aiTotal: number } | null;
}

export function buildTrustReport({ source, confidence = null, values, db, multiplier, calc = null }: BuildTrustInput): TrustReport {
  const macro = checkMacros(values);
  const dbShare = calc && calc.dbShare > 0 ? calc.dbShare : 0;
  const aiDiffPct =
    dbShare > 0 && values.calories > 0 ? round(((calc!.aiTotal - values.calories) / values.calories) * 100) : null;
  const dbDiffPct = db && db.calories > 0 ? round(((values.calories - db.calories) / db.calories) * 100) : null;
  // A category-average entry can neither confirm nor contradict the AI.
  const dbUsable = Boolean(db && !db.estimated);
  const dbClose = dbUsable && dbDiffPct !== null && Math.abs(dbDiffPct) <= DB_CLOSE_PCT;

  let level: ConfidenceLevel;
  if (dbShare > 0) {
    // Database did the maths: confidence rests on how much of the meal it covered and whether the AI agrees.
    const agrees = aiDiffPct !== null && Math.abs(aiDiffPct) <= DB_CLOSE_PCT;
    if (dbShare >= 0.8 && agrees) level = 'high';
    else if (dbShare >= 0.8 || (dbShare >= 0.5 && agrees)) level = 'medium';
    else level = 'low';
  } else if (source === 'local' && (confidence ?? 0) >= 0.9) level = 'high';
  else if (dbClose && macro?.consistent !== false) level = 'high';
  else if (dbUsable && dbDiffPct !== null && !dbClose) level = 'low';
  else if (macro && !macro.consistent) level = 'low';
  else level = 'medium';

  const spreadPct = level === 'high' ? 10 : level === 'medium' ? 20 : 30;
  const kcal = values.calories * multiplier;
  const range = {
    low: round((kcal * (100 - spreadPct)) / 100 / 10) * 10,
    high: round((kcal * (100 + spreadPct)) / 100 / 10) * 10,
    spreadPct,
  };

  const sourceLabel =
    dbShare >= 0.995
      ? 'Calculated from food database'
      : dbShare > 0
        ? `${round(dbShare * 100)}% calculated from food database`
        : source === 'local'
      ? `Recognised on-device${confidence ? ` · ${round(confidence * 100)}% match` : ''}`
      : source === 'gemini'
        ? 'Estimated by Gemini AI from your photo'
        : 'AI estimate';

  return { source, sourceLabel, confidence, level, macro, db, dbDiffPct, range, dbShare, aiDiffPct };
}

const EXTRA_FOODS_PATH = '/datasets/ai_trust_extra_foods.json';
let catalogPromise: Promise<LocalFood[]> | null = null;

/** App catalog plus the SCRUM-91 extra dishes and side dishes (each with its source in `ref`). */
function loadTrustCatalog(): Promise<LocalFood[]> {
  catalogPromise ??= (async () => {
    const [foods, extras] = await Promise.all([
      loadLocalFoods(),
      fetch(EXTRA_FOODS_PATH)
        .then((res) => (res.ok ? (res.json() as Promise<LocalFood[]>) : []))
        .catch(() => [] as LocalFood[]),
    ]);
    const extraFoods = (Array.isArray(extras) ? extras : []).map((food) => ({ ...food, source: 'malaysian' }));
    return [...extraFoods, ...foods];
  })();
  catalogPromise.catch(() => {
    catalogPromise = null;
  });
  return catalogPromise;
}

/** Loads the food catalog once and finds the match; never throws. */
export async function lookupDatabaseMatch(items: TrustItem[]): Promise<DatabaseMatch | null> {
  try {
    const foods = await loadTrustCatalog();
    return findPlateMatch(items, foods);
  } catch (error) {
    console.info('[aiTrust] Food database unavailable for cross-check.', error);
    return null;
  }
}

/* ------------------------------------------------------------------------------------------------
 * Hybrid calculation (SCRUM-91): the AI names each item and estimates its grams; calories and
 * macros come from the food database when a confident, dish-specific match exists.
 * ---------------------------------------------------------------------------------------------- */

/** How one detected item got its numbers. */
export interface ItemCalc {
  method: 'database' | 'ai';
  /** The AI's own estimate for this item, kept so the user can compare or switch back. */
  ai: NutritionValues;
  grams: number | null;
  dbName?: string;
  dbSource?: string;
  /** Database calories per 100 g, for the "how we calculated" breakdown. */
  kcalPer100g?: number;
  /** Why the AI value was kept, when it was. */
  reason?: string;
}

export interface MealCalc {
  items: ItemCalc[];
  /** Share of the meal's calories that came from the database (0-1). */
  dbShare: number;
  /** The AI's own total, before any database calculation. */
  aiTotal: number;
}

interface CalcItem extends NutritionValues {
  name: string;
  portion_estimate?: string;
}

interface CalcResult<T extends CalcItem> {
  is_food: boolean;
  items: T[];
  total_calories: number;
}

/** A database match must cover every word of the item and score at least this to replace the AI's numbers. */
export const CALC_MIN_SCORE = 0.5;
/** Ignore a match whose calories are this many times off the AI's: probably the wrong dish. */
const CALC_MAX_RATIO = 3;

function decideItem(item: CalcItem, foods: LocalFood[]): { values: NutritionValues; calc: ItemCalc } {
  const ai: NutritionValues = {
    calories: item.calories,
    protein_g: item.protein_g,
    carbs_g: item.carbs_g,
    fat_g: item.fat_g,
  };
  const grams = gramsFromPortion(item.portion_estimate);
  const keep = (reason: string) => ({ values: ai, calc: { method: 'ai' as const, ai, grams, reason } });

  if (!grams || grams < 5 || grams > 2500) return keep('No weight estimate for this item');
  // Take the best candidate that names every word of the item, has dish-specific data and a weight to scale.
  const candidates = rankDatabaseMatches(item.name, foods, grams, 8).filter(
    (candidate) => candidate.covered && candidate.score >= CALC_MIN_SCORE,
  );
  if (!candidates.length) return keep('No database dish matches every word of this item');
  const usable = candidates
    .map((candidate) => buildMatch(item, candidate.food, candidate.score, foods))
    .filter((candidate) => !candidate.estimated && candidate.scaledByGrams);
  const match = usable[0];
  if (!match) {
    return keep(
      candidates.every((candidate) => indexCatalog(foods).templated.has(candidate.food))
        ? 'Database only has a category average for this dish'
        : 'No dish-specific database entry with a weight to scale',
    );
  }
  if (ai.calories > 0) {
    const ratio = match.calories / ai.calories;
    if (ratio > CALC_MAX_RATIO || ratio < 1 / CALC_MAX_RATIO) return keep('Database value was far from the photo estimate');
  }
  const values: NutritionValues = {
    calories: Math.round(match.calories),
    protein_g: Math.round(match.protein_g * 10) / 10,
    carbs_g: Math.round(match.carbs_g * 10) / 10,
    fat_g: Math.round(match.fat_g * 10) / 10,
  };
  return {
    values,
    calc: {
      method: 'database',
      ai,
      grams,
      dbName: match.name,
      dbSource: match.sourceLabel,
      kcalPer100g: Math.round((match.calories / grams) * 100),
    },
  };
}

/** Pure version for tests: recalculates items from the given catalog. */
export function calculateWithDatabase<T extends CalcItem, R extends CalcResult<T>>(
  result: R,
  foods: LocalFood[],
): R & { calc?: MealCalc } {
  if (!result.is_food || !result.items.length) return result;
  const aiTotal = result.items.reduce((sum, item) => sum + (item.calories || 0), 0);
  const decided = result.items.map((item) => decideItem(item, foods));
  const items = result.items.map((item, i) => ({ ...item, ...decided[i].values }));
  const total = items.reduce((sum, item) => sum + item.calories, 0);
  const dbCalories = items.reduce((sum, item, i) => sum + (decided[i].calc.method === 'database' ? item.calories : 0), 0);
  return {
    ...result,
    items,
    total_calories: Math.round(total),
    calc: { items: decided.map((d) => d.calc), dbShare: total > 0 ? dbCalories / total : 0, aiTotal: Math.round(aiTotal) },
  };
}

/** Called after Gemini answers. Never throws: on any problem the AI result is returned unchanged. */
export async function applyDatabaseCalculation<T extends CalcItem, R extends CalcResult<T>>(
  result: R,
): Promise<R & { calc?: MealCalc }> {
  try {
    const foods = await loadTrustCatalog();
    return calculateWithDatabase(result, foods);
  } catch (error) {
    console.info('[aiTrust] Database calculation skipped.', error);
    return result;
  }
}

/** Reads the calculation details that applyDatabaseCalculation attached to a vision result. */
export function getMealCalc(result: unknown): MealCalc | null {
  const calc = (result as { calc?: MealCalc } | null)?.calc;
  return calc && Array.isArray(calc.items) ? calc : null;
}
