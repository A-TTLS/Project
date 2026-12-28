import { supabase, isSupabaseConfigured } from './supabaseClient';
import type { MealItem, WeightLogItem } from '../context/AppContext';

export interface MealNutritionInput {
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  cookingMethod?: string;
  sauceOrGravy?: string;
}

export type HealthinessLevel = 'healthy' | 'moderate' | 'unhealthy';

export interface MealHealthiness {
  score: number; // 1..10
  level: HealthinessLevel;
  label: string;
  isOily: boolean;
  isCheatMeal: boolean;
  color: string;
  bg: string;
  barColor: string;
  borderColor: string;
}

export type AdviceTone = 'healthy' | 'moderate' | 'warning' | 'cheat';

export interface AiHealthSuggestion {
  tone: AdviceTone;
  badge: string;
  title: string;
  points: string[];
  /** Kept for backwards compatibility / summary text */
  message: string;
  healthiness: MealHealthiness;
  statsSummary: string;
}

const OILY_KEYWORDS = [
  'deep-fried',
  'deep fried',
  'fried',
  'goreng',
  'crispy',
  'tempura',
  'battered',
  'santan',
  'coconut milk',
  'curry',
  'kari',
  'rendang',
  'lemak',
  'creamy',
  'butter',
  'mayo',
  'mayonnaise',
  'cheese',
  'pizza',
  'burger',
  'fries',
  'french fries',
  'char kway teow',
  'roti canai',
  'roti telur',
  'murtabak',
  'karipap',
  'curry puff',
  'oily',
  'greasy',
  'lard',
  'oil',
  'sausage',
  'bacon',
  'fast food',
  'nugget',
  'wings',
  'satay',
];

const ALCOHOL_KEYWORDS = [
  'alcohol',
  'alcoholic',
  'cocktail',
  'beer',
  'wine',
  'soju',
  'whisky',
  'whiskey',
  'vodka',
  'rum',
  'gin',
  'tequila',
  'liquor',
  'liqueur',
  'cider',
  'mojito',
  'margarita',
  'highball',
  'champagne',
  'prosecco',
  'sake',
  'brandy',
  'stout',
  'lager',
  'ale',
  'martini',
  'sangria',
  'baileys',
  'carlsberg',
  'heineken',
  'tiger beer',
  'guinness',
  'somersby',
  'asahi',
  'kronenbourg',
  'makgeolli',
  'chuhai',
  'hard seltzer',
  'spritz',
  'negroni',
  'aperol',
  'bourbon',
  'scotch',
  'mezcal',
  'spirits',
  'booze',
];

const SUGARY_KEYWORDS = [
  'bubble tea',
  'bubble milk tea',
  'boba',
  'milk tea',
  'teh tarik',
  'soda',
  'cola',
  'coke',
  'sprite',
  '7up',
  '7-up',
  'fanta',
  'pepsi',
  'mountain dew',
  'soft drink',
  'carbonated',
  'ginger ale',
  'tonic',
  'lemonade',
  'energy drink',
  'red bull',
  'monster',
  '100plus',
  'frappuccino',
  'milkshake',
  'milo dinosaur',
  'sweetened',
  'donut',
  'doughnut',
  'cake',
  'ice cream',
  'pastry',
  'brownie',
  'cookie',
  'syrup',
  'condensed milk',
  'dessert',
  'egg tart',
  'waffle',
];

const HEALTHY_KEYWORDS = [
  'steamed',
  'boiled',
  'grilled',
  'poached',
  'baked',
  'soup',
  'salad',
  'veggie',
  'vegetable',
  'sayur',
  'broccoli',
  'spinach',
  'fruit',
  'apple',
  'banana',
  'berry',
  'blueberry',
  'strawberry',
  'watermelon',
  'papaya',
  'guava',
  'orange',
  'kiwi',
  'pear',
  'oat',
  'overnight oats',
  'yogurt',
  'greek yogurt',
  'chicken breast',
  'salmon',
  'tuna',
  'fish',
  'tofu',
  'boiled egg',
  'wholemeal',
  'whole grain',
  'brown rice',
  'quinoa',
  'chia',
  'avocado',
  'yong tau foo',
  'unsweetened',
  'kosong',
  'americano',
];

const HEALTHY_FAT_KEYWORDS = [
  'avocado',
  'salmon',
  'sardine',
  'mackerel',
  'tuna',
  'almond',
  'walnut',
  'nuts',
  'chia',
  'flax',
  'olive',
  'boiled egg',
];

interface FoodBenefitRule {
  keywords: string[];
  kind: 'benefit' | 'caution';
  text: string;
}

const FOOD_INSIGHT_RULES: FoodBenefitRule[] = [
  {
    keywords: ['tuna'],
    kind: 'benefit',
    text: 'Tuna is rich in lean protein and heart-healthy omega-3 fats, great for muscle recovery and brain health.',
  },
  {
    keywords: ['salmon', 'mackerel', 'sardine'],
    kind: 'benefit',
    text: 'Oily fish provides high-quality protein and omega-3 healthy fats that support heart and brain health.',
  },
  {
    keywords: ['fish', 'ikan'],
    kind: 'benefit',
    text: 'Fish offers easily digestible lean protein with beneficial fatty acids.',
  },
  {
    keywords: ['wholemeal', 'whole grain', 'whole wheat', 'multigrain'],
    kind: 'benefit',
    text: 'Whole-grain bread adds dietary fiber for steady energy and longer fullness.',
  },
  {
    keywords: ['bread', 'toast', 'sandwich', 'wrap', 'bun'],
    kind: 'benefit',
    text: 'Bread provides quick, steady carbohydrates for energy (pairing with protein keeps you fuller longer).',
  },
  {
    keywords: ['chicken breast', 'grilled chicken', 'poached chicken', 'steamed chicken'],
    kind: 'benefit',
    text: 'Lean chicken delivers high protein with low saturated fat to support muscle maintenance.',
  },
  {
    keywords: ['egg', 'telur', 'omelet'],
    kind: 'benefit',
    text: 'Eggs provide complete protein plus essential nutrients like vitamin B12 and choline.',
  },
  {
    keywords: ['oat', 'chia', 'quinoa', 'brown rice'],
    kind: 'benefit',
    text: 'Whole grains and seeds are high in soluble fiber, helping stabilize blood sugar and digestion.',
  },
  {
    keywords: ['yogurt'],
    kind: 'benefit',
    text: 'Yogurt supplies gut-friendly probiotics, calcium, and satisfying protein.',
  },
  {
    keywords: ['avocado', 'almond', 'walnut', 'nuts'],
    kind: 'benefit',
    text: 'Contains healthy unsaturated fats and fiber that support heart health and satiety.',
  },
  {
    keywords: ['salad', 'broccoli', 'spinach', 'veggie', 'vegetable', 'sayur', 'yong tau foo'],
    kind: 'benefit',
    text: 'Vegetables add essential vitamins, minerals, and fiber with very few calories.',
  },
  {
    keywords: ['tofu', 'tempeh', 'soy', 'edamame'],
    kind: 'benefit',
    text: 'Plant-based soy protein is cholesterol-free and gentle on heart health.',
  },
  {
    keywords: ['banana', 'apple', 'berry', 'blueberry', 'strawberry', 'papaya', 'guava', 'watermelon', 'orange', 'kiwi', 'pear', 'mango', 'fruit'],
    kind: 'benefit',
    text: 'Fresh fruit provides natural vitamins, antioxidants, and hydration.',
  },
  {
    keywords: ['steamed', 'boiled', 'poached', 'clear soup', 'soup'],
    kind: 'benefit',
    text: 'Light cooking method keeps added oil and excess calories low.',
  },
  {
    keywords: ['deep-fried', 'deep fried', 'ayam goreng', 'fried chicken', 'fries', 'nugget', 'wings', 'tempura', 'battered'],
    kind: 'caution',
    text: 'Deep-frying absorbs extra cooking oil, raising calories and unhealthy fats.',
  },
  {
    keywords: ['nasi lemak', 'santan', 'coconut milk', 'curry', 'kari', 'rendang', 'laksa'],
    kind: 'caution',
    text: 'Coconut milk and rich gravy add saturated fat and extra calories.',
  },
  {
    keywords: ['char kway teow', 'mee goreng', 'maggi goreng', 'nasi goreng', 'fried rice', 'goreng'],
    kind: 'caution',
    text: 'Stir-frying with oil and sauces increases fat and sodium content.',
  },
  {
    keywords: ['roti canai', 'roti telur', 'murtabak', 'karipap', 'curry puff', 'pastry'],
    kind: 'caution',
    text: 'Refined flour cooked with oil/ghee is calorie-dense and lower in protein.',
  },
  {
    keywords: ['pizza', 'burger', 'cheese', 'sausage', 'bacon', 'fast food'],
    kind: 'caution',
    text: 'Processed meats, cheese, and refined carbs are high in saturated fat and sodium.',
  },
  {
    keywords: ALCOHOL_KEYWORDS,
    kind: 'caution',
    text: 'Alcohol adds empty calories with no essential nutrients, slows fat metabolism, and can strain your liver if consumed often.',
  },
  {
    keywords: ['bubble tea', 'boba', 'milk tea', 'teh tarik', 'soda', 'cola', 'coke', 'sprite', '7up', '7-up', 'fanta', 'pepsi', 'soft drink', 'ginger ale', 'tonic', 'energy drink', 'cake', 'donut', 'ice cream', 'dessert', 'syrup'],
    kind: 'caution',
    text: 'High in added sugar, which spikes blood sugar without keeping you full for long.',
  },
  {
    keywords: ['mayo', 'mayonnaise', 'creamy', 'butter'],
    kind: 'caution',
    text: 'Creamy dressings or butter add extra fat — lighter spreads keep calories lower.',
  },
];

/**
 * Extracts up to 2 concrete food-specific benefit / caution bullet points
 * for the given meal, falling back to macro-specific insights when needed.
 */
function getFoodSpecificPoints(meal: MealNutritionInput, healthiness: MealHealthiness): string[] {
  const text = `${meal.name || ''} ${meal.cookingMethod || ''} ${meal.sauceOrGravy || ''}`.toLowerCase();
  const benefits: string[] = [];
  const cautions: string[] = [];

  for (const rule of FOOD_INSIGHT_RULES) {
    if (rule.keywords.some((kw) => text.includes(kw))) {
      if (rule.kind === 'benefit') {
        if (!benefits.includes(rule.text)) benefits.push(rule.text);
      } else {
        if (!cautions.includes(rule.text)) cautions.push(rule.text);
      }
    }
  }

  const picked: string[] = [];
  if (healthiness.level === 'healthy') {
    picked.push(...benefits.slice(0, 2));
    if (picked.length < 2 && cautions.length > 0) picked.push(cautions[0]);
  } else if (healthiness.level === 'unhealthy') {
    picked.push(...cautions.slice(0, 2));
    if (picked.length < 2 && benefits.length > 0) picked.push(benefits[0]);
  } else {
    if (benefits.length > 0) picked.push(benefits[0]);
    if (cautions.length > 0) picked.push(cautions[0]);
    if (picked.length < 2 && benefits.length > 1) picked.push(benefits[1]);
  }

  // Add a macro-specific point if fewer than 2 food rules matched
  const kcal = Math.round(Number(meal.kcal) || 0);
  const protein = Math.round(Number(meal.protein) || 0);
  const fat = Math.round(Number(meal.fat) || 0);
  const carbs = Math.round(Number(meal.carbs) || 0);

  if (picked.length < 2) {
    if (protein >= 20) {
      picked.push(`High protein (${protein}g) helps keep you full and supports muscle health.`);
    } else if (fat >= 22) {
      picked.push(`High fat content (${fat}g in ${kcal} kcal) makes this meal heavier on oil and calories.`);
    } else if (healthiness.level !== 'unhealthy' && kcal > 0 && kcal <= 450 && fat <= 12 && protein >= 5) {
      picked.push(`Light calorie load (${kcal} kcal) with low fat (${fat}g) and balanced macros (${protein}g P · ${carbs}g C).`);
    } else if (kcal >= 700) {
      picked.push(`Large calorie load (${kcal} kcal) — consider scaling the portion if you want a lighter meal.`);
    } else if (healthiness.level === 'unhealthy' && protein <= 2 && carbs >= 20) {
      picked.push(`Mostly empty calories (${kcal} kcal, ${carbs}g carbs, ${protein}g protein) with very little nutritional value.`);
    } else {
      picked.push(`Provides ${kcal} kcal (${protein}g protein · ${carbs}g carbs · ${fat}g fat).`);
    }
  }

  return picked.slice(0, 2);
}

/**
 * Evaluates a meal's healthiness on a 1–10 scale based on calories, macros,
 * cooking method, sauces/gravy, and food keywords.
 */
export function evaluateMealHealthiness(meal: MealNutritionInput): MealHealthiness {
  const text = `${meal.name || ''} ${meal.cookingMethod || ''} ${meal.sauceOrGravy || ''}`.toLowerCase();
  const kcal = Math.max(0, Number(meal.kcal) || 0);
  const protein = Math.max(0, Number(meal.protein) || 0);
  const fat = Math.max(0, Number(meal.fat) || 0);

  const hasAlcoholKeyword = ALCOHOL_KEYWORDS.some((kw) => text.includes(kw));
  const hasOilyKeyword = OILY_KEYWORDS.some((kw) => text.includes(kw));
  const hasSugaryKeyword = SUGARY_KEYWORDS.some((kw) => text.includes(kw));
  const hasHealthyKeyword = HEALTHY_KEYWORDS.some((kw) => text.includes(kw));
  const hasHealthyFatKeyword = HEALTHY_FAT_KEYWORDS.some((kw) => text.includes(kw));

  const carbs = Math.max(0, Number(meal.carbs) || 0);
  const fatCalRatio = kcal > 0 ? (fat * 9) / kcal : 0;
  const proteinCalRatio = kcal > 0 ? (protein * 4) / kcal : 0;
  const emptySugarLoad = !hasHealthyKeyword && kcal >= 120 && protein <= 2 && fat <= 2 && carbs >= 25;

  const highFatLoad = !hasHealthyFatKeyword && (fat >= 22 || (kcal >= 250 && fatCalRatio >= 0.4));
  const veryHighFatLoad = !hasHealthyFatKeyword && (fat >= 32 || (kcal >= 300 && fatCalRatio >= 0.48));
  const isOily = hasOilyKeyword || highFatLoad;

  let score = 6.5;

  if (hasAlcoholKeyword) score -= 3.5;
  if (hasOilyKeyword) score -= 2.2;
  if (veryHighFatLoad) {
    score -= 2.0;
  } else if (highFatLoad) {
    score -= 1.1;
  } else if (!hasHealthyFatKeyword && fat >= 15 && fatCalRatio >= 0.34) {
    score -= 0.5;
  }

  if (hasSugaryKeyword) score -= 2.2;
  else if (emptySugarLoad) score -= 1.6;

  if (kcal >= 900) score -= 1.8;
  else if (kcal >= 720) score -= 1.0;
  else if (kcal > 0 && kcal <= 520 && !hasAlcoholKeyword && !hasSugaryKeyword && !hasOilyKeyword && !emptySugarLoad) {
    score += 0.6;
  }

  if (hasHealthyKeyword && !hasAlcoholKeyword) score += 1.6;
  if (protein >= 25 || (kcal >= 150 && proteinCalRatio >= 0.25)) {
    score += 1.0;
  } else if (protein >= 15 || (kcal >= 150 && proteinCalRatio >= 0.18)) {
    score += 0.5;
  }

  // Alcoholic drinks should never score higher than 3/10 (unhealthy / treat)
  const cappedScore = hasAlcoholKeyword ? Math.min(3, score) : score;
  const finalScore = Math.max(1, Math.min(10, Math.round(cappedScore)));

  if (finalScore >= 8) {
    return {
      score: finalScore,
      level: 'healthy',
      label: 'Healthy',
      isOily: false,
      isCheatMeal: false,
      color: '#15803D',
      bg: '#DCFCE7',
      barColor: '#22C55E',
      borderColor: '#86EFAC',
    };
  }

  if (finalScore >= 5) {
    return {
      score: finalScore,
      level: 'moderate',
      label: isOily ? 'Moderate · Slightly Oily' : 'Moderate',
      isOily,
      isCheatMeal: false,
      color: '#B45309',
      bg: '#FEF3C7',
      barColor: '#F59E0B',
      borderColor: '#FCD34D',
    };
  }

  return {
    score: finalScore,
    level: 'unhealthy',
    label: hasAlcoholKeyword ? 'Alcohol · Not Healthy' : isOily ? 'Oily / Indulgent' : 'Not Healthy',
    isOily,
    isCheatMeal: true,
    color: '#B91C1C',
    bg: '#FEE2E2',
    barColor: '#EF4444',
    borderColor: '#FCA5A5',
  };
}

/**
 * Fetches the user's recent logged meals (up to last 14 days) from Supabase
 * and merges with today's local meals so habit analysis has real context.
 */
export async function fetchRecentMealsForAdvice(
  userId: string | null,
  todayMeals: MealItem[]
): Promise<MealNutritionInput[]> {
  const localRecent: MealNutritionInput[] = (todayMeals || []).map((m) => ({
    name: m.name,
    kcal: Number(m.kcal) || 0,
    protein: Number(m.protein) || 0,
    carbs: Number(m.carbs) || 0,
    fat: Number(m.fat) || 0,
  }));

  if (!isSupabaseConfigured || !userId) {
    return localRecent;
  }

  try {
    const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await supabase
      .from('meals')
      .select('id, name, calories, protein_g, carbs_g, fat_g, logged_at')
      .eq('user_id', userId)
      .gte('logged_at', since)
      .order('logged_at', { ascending: false })
      .limit(30);

    if (error || !data) {
      return localRecent;
    }

    const dbIds = new Set(data.map((row: any) => row.id));
    const dbMeals: MealNutritionInput[] = data.map((row: any) => ({
      name: row.name || 'Meal',
      kcal: Number(row.calories) || 0,
      protein: Number(row.protein_g) || 0,
      carbs: Number(row.carbs_g) || 0,
      fat: Number(row.fat_g) || 0,
    }));

    const extraLocal: MealNutritionInput[] = (todayMeals || [])
      .filter((m) => !dbIds.has(m.id))
      .map((m) => ({
        name: m.name,
        kcal: Number(m.kcal) || 0,
        protein: Number(m.protein) || 0,
        carbs: Number(m.carbs) || 0,
        fat: Number(m.fat) || 0,
      }));

    return [...extraLocal, ...dbMeals];
  } catch {
    return localRecent;
  }
}

/**
 * Generates specific, point-form AI health suggestions combining:
 * - Concrete food benefits/cautions for the exact meal (e.g., Tuna Bread -> omega-3 & lean protein)
 * - Weight trend (rising weight + lower target weight)
 * - New/infrequent logger (< 3 recent meals)
 * - Recent oily eating pattern vs consistent healthy streak + cheat meal approval
 */
export function generateAiHealthSuggestion(params: {
  currentMeal: MealNutritionInput;
  recentMeals: MealNutritionInput[];
  weightHistory: WeightLogItem[];
  currentWeight: number;
  targetWeight: number;
  bmi: number;
}): AiHealthSuggestion {
  const { currentMeal, recentMeals, weightHistory, currentWeight, targetWeight, bmi } = params;
  const healthiness = evaluateMealHealthiness(currentMeal);
  const foodName = (currentMeal.name || 'This meal').trim();
  const foodPoints = getFoodSpecificPoints(currentMeal, healthiness);
  const bmiNote = bmi > 0 ? ` (BMI ${bmi.toFixed(1)})` : '';

  // Check weight trend from chronological weight history
  const sortedWeights = [...(weightHistory || [])]
    .filter((w) => Number.isFinite(Number(w.weightKg)) && Number(w.weightKg) > 0)
    .sort((a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime());

  let isWeightRising = false;
  let weightStart = 0;
  let weightLatest = currentWeight;

  if (sortedWeights.length >= 2) {
    const recentWindow = sortedWeights.slice(-5);
    weightStart = Number(recentWindow[0].weightKg);
    weightLatest = Number(recentWindow[recentWindow.length - 1].weightKg);
    const prevWeight = Number(recentWindow[recentWindow.length - 2].weightKg);
    if (weightLatest - weightStart >= 0.2 || weightLatest - prevWeight >= 0.2) {
      isWeightRising = true;
    }
  }

  const effectiveCurrentWeight = weightLatest > 0 ? weightLatest : currentWeight;
  const wantsLowerWeight =
    targetWeight > 0 && effectiveCurrentWeight > 0 && targetWeight < effectiveCurrentWeight - 0.1;

  // Analyze recent meal history
  const recentEvaluations = (recentMeals || []).map((m) => evaluateMealHealthiness(m));
  const totalRecent = recentEvaluations.length;
  const oilyRecentCount = recentEvaluations.filter((e) => e.isOily || e.level === 'unhealthy').length;
  const healthyRecentCount = recentEvaluations.filter((e) => e.score >= 7).length;

  const frequentlyOily = totalRecent >= 3 && oilyRecentCount >= 2 && oilyRecentCount / totalRecent >= 0.4;
  const consistentlyHealthy =
    totalRecent >= 3 &&
    ((healthyRecentCount >= 3 && healthyRecentCount / totalRecent >= 0.6) ||
      (healthyRecentCount >= 2 && oilyRecentCount === 0));

  const build = (
    tone: AdviceTone,
    badge: string,
    title: string,
    points: string[],
    statsSummary: string
  ): AiHealthSuggestion => ({
    tone,
    badge,
    title,
    points,
    message: points.join(' '),
    healthiness,
    statsSummary,
  });

  // 1. Priority: Weight is rising AND target weight is lower
  if (isWeightRising && wantsLowerWeight) {
    const weightPoint = `Your weight is rising (${weightStart.toFixed(1)} → ${weightLatest.toFixed(1)} kg${bmiNote}) while your target is ${targetWeight.toFixed(1)} kg.`;
    if (healthiness.isOily || healthiness.level === 'unhealthy') {
      const points = [
        weightPoint,
        ...foodPoints,
        'Must eat less oily and high-fat food right now to protect your BMI and health condition.',
        'Tip: Try a 1/2 portion above or switch to steamed, grilled, or clear-soup dishes.',
      ];
      return build(
        'warning',
        'Weight & Health Alert',
        `Cut back on oily food — ${foodName} is heavy (${healthiness.score}/10)`,
        points,
        `Weight rising (${weightStart.toFixed(1)} → ${weightLatest.toFixed(1)} kg) · Target ${targetWeight.toFixed(1)} kg`
      );
    }
    const points = [
      `${foodName} is a good lighter choice (${healthiness.score}/10).`,
      ...foodPoints,
      `${weightPoint} Keep avoiding oily and deep-fried foods to stay on track.`,
    ];
    return build(
      'moderate',
      'Weight Trend Watch',
      `${foodName} fits your goal — keep avoiding oily food`,
      points,
      `Weight rising (${weightStart.toFixed(1)} → ${weightLatest.toFixed(1)} kg) · Target ${targetWeight.toFixed(1)} kg`
    );
  }

  // 2. New user or seldom logs food (< 3 recent meals)
  if (totalRecent < 3) {
    if (healthiness.level === 'healthy') {
      return build(
        'healthy',
        'AI Food Check',
        `${foodName} is healthy (${healthiness.score}/10)`,
        [
          ...foodPoints,
          'Log a few more meals so I can personalize trend and BMI advice for you.',
        ],
        'New / light log history · Based on this meal'
      );
    }
    if (healthiness.level === 'moderate') {
      return build(
        'moderate',
        'AI Food Check',
        `${foodName} is moderately healthy (${healthiness.score}/10)`,
        [
          ...foodPoints,
          'Pair with extra vegetables or lighter sauces to make it even more balanced.',
          'Log a few more meals to unlock personalized habit insights.',
        ],
        'New / light log history · Based on this meal'
      );
    }
    return build(
      'warning',
      'AI Food Check',
      `${foodName} is not that healthy (${healthiness.score}/10)`,
      [
        ...foodPoints,
        'Best kept as an occasional choice or enjoyed in a smaller portion.',
        'Log more meals over time to unlock personalized pattern advice.',
      ],
      'New / light log history · Based on this meal'
    );
  }

  // 3. Recently always eats oily / high-fat food
  if (frequentlyOily) {
    if (healthiness.isOily || healthiness.level === 'unhealthy') {
      return build(
        'warning',
        'Oily Intake Warning',
        `Too many oily meals recently — watch your BMI`,
        [
          ...foodPoints,
          `${oilyRecentCount} of your last ${totalRecent} meals were oily or high-fat${bmiNote}.`,
          'Frequent oily food can raise your BMI, cholesterol, and affect your health condition.',
          'Tip: Choose steamed, grilled, or vegetable-rich meals next (or scale portion to 1/2).',
        ],
        `${oilyRecentCount}/${totalRecent} recent meals oily or indulgent`
      );
    }
    return build(
      'healthy',
      'Smart Lighter Swap',
      `${foodName} is a healthy reset (${healthiness.score}/10)`,
      [
        ...foodPoints,
        `Great balance after ${oilyRecentCount} oily meals in your last ${totalRecent} logs${bmiNote}.`,
        'More clean choices like this help protect your BMI and overall health condition.',
      ],
      `${oilyRecentCount}/${totalRecent} recent meals oily · Lighter choice`
    );
  }

  // 4. Usually eats healthy, and now having an unhealthy / cheat meal once in a while
  if (consistentlyHealthy && (healthiness.isCheatMeal || healthiness.isOily || healthiness.level === 'unhealthy')) {
    const isAlcohol = ALCOHOL_KEYWORDS.some((kw) =>
      `${currentMeal.name || ''} ${currentMeal.cookingMethod || ''} ${currentMeal.sauceOrGravy || ''}`
        .toLowerCase()
        .includes(kw)
    );
    return build(
      'cheat',
      'Not Healthy · Occasional Treat',
      `${foodName} is not healthy (${healthiness.score}/10)`,
      [
        ...foodPoints,
        `Since ${healthyRecentCount} of your last ${totalRecent} meals were healthy${bmiNote}, this can count as a cheat meal — no need to worry while having fun once in a while!`,
        isAlcohol
          ? 'Tip: Have a glass of water alongside it and return to balanced meals tomorrow.'
          : 'Tip: Enjoy it guilt-free and get right back to your normal healthy meals next.',
      ],
      `${healthyRecentCount}/${totalRecent} recent meals healthy · Occasional cheat treat`
    );
  }

  // 5. Consistently eats healthy and this meal is healthy/moderate too
  if (consistentlyHealthy) {
    if (healthiness.level === 'moderate') {
      return build(
        'moderate',
        'Healthy Streak',
        `${foodName} is moderately healthy (${healthiness.score}/10)`,
        [
          ...foodPoints,
          `${healthyRecentCount} of your last ${totalRecent} meals were healthy${bmiNote} — you're still on a solid streak.`,
        ],
        `${healthyRecentCount}/${totalRecent} recent meals healthy`
      );
    }
    return build(
      'healthy',
      'Healthy Streak',
      `${foodName} is healthy (${healthiness.score}/10) — great streak!`,
      [
        ...foodPoints,
        `${healthyRecentCount} of your last ${totalRecent} meals were healthy${bmiNote} — great for your BMI and steady energy.`,
      ],
      `${healthyRecentCount}/${totalRecent} recent meals healthy`
    );
  }

  // 6. Balanced / mixed recent history
  if (healthiness.level === 'healthy') {
    return build(
      'healthy',
      'AI Nutrition Tip',
      `${foodName} is a healthy choice (${healthiness.score}/10)`,
      [
        ...foodPoints,
        `Supports your daily target nicely${bmiNote}.`,
      ],
      `Last ${totalRecent} meals: ${healthyRecentCount} healthy · ${oilyRecentCount} oily`
    );
  }
  if (healthiness.level === 'moderate') {
    return build(
      'moderate',
      'AI Nutrition Tip',
      `${foodName} is moderately balanced (${healthiness.score}/10)`,
      [
        ...foodPoints,
        `Fits fine into your day${bmiNote} — keep sauces and fried sides light.`,
      ],
      `Last ${totalRecent} meals: ${healthyRecentCount} healthy · ${oilyRecentCount} oily`
    );
  }
  return build(
    'warning',
    'AI Nutrition Tip',
    `${foodName} is not that healthy (${healthiness.score}/10)`,
    [
      ...foodPoints,
      `Try balancing your next meal with lean protein and veggies, or use a smaller portion${bmiNote}.`,
    ],
    `Last ${totalRecent} meals: ${healthyRecentCount} healthy · ${oilyRecentCount} oily`
  );
}
