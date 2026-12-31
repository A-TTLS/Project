import { loadLocalFoods, validateManualFoodName, type LocalFood } from './localFoodSearch';
import { containsChinese, stripTranslatedChinese } from '../utils/textSanitizer';
import { applyDatabaseCalculation } from './aiTrustService';
export interface VisionFoodItem {
  name: string;
  portion_estimate: string;
  cooking_method: string;
  sauce_or_gravy: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export interface VisionRecognitionResult {
  is_food: boolean;
  rejection_reason: string | null;
  meal_title: string;
  items: VisionFoodItem[];
  total_calories: number;
  source?: 'local' | 'gemini';
  confidence?: number;
}


const PRIMARY_MODEL = 'gemini-3.8-flash';
const FALLBACK_MODEL = 'gemini-3.5-flash-lite';
const MODELS = [PRIMARY_MODEL, FALLBACK_MODEL];
const API_ROOT = 'https://generativelanguage.googleapis.com/v1beta/models';
const PLACEHOLDER_API_KEY = 'your_actual_google_gemini_api_key_here';
const TIMEOUT_MS = 15_000;
const LOCAL_MODEL_PATH = '/food-model/model.json';
const LOCAL_LABELS_PATH = '/food-model/labels.json';
const LOCAL_CONFIDENCE_THRESHOLD = 0.75;

// Dynamic loader for tfjs if loaded via CDN or window
async function getTfRuntime(): Promise<any> {
  if (typeof window !== 'undefined' && (window as any).tf) {
    return (window as any).tf;
  }
  return null;
}

let localModelPromise: Promise<any> | null = null;

function normalizeFoodName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

async function recognizeWithLocalModel(dataUrl: string): Promise<VisionRecognitionResult | null> {
  try {
    const tfRuntime = await getTfRuntime();
    if (!tfRuntime) return null;

    localModelPromise ??= tfRuntime.loadLayersModel(LOCAL_MODEL_PATH);
    const model = await localModelPromise;
    const labelResponse = await fetch(LOCAL_LABELS_PATH);
    if (!labelResponse.ok) throw new Error('Food model labels are missing.');
    const labels = (await labelResponse.json()) as string[];
    if (!Array.isArray(labels) || !labels.length) throw new Error('Food model labels are invalid.');

    const image = new Image();
    image.src = dataUrl;
    await image.decode();
    const input = tfRuntime.tidy(() =>
      tfRuntime.browser.fromPixels(image)
        .resizeBilinear([224, 224])
        .toFloat()
        .div(127.5)
        .sub(1)
        .expandDims(0)
    );
    let probabilities: number[];
    try {
      const output = model.predict(input);
      probabilities = Array.from(await output.data());
      output.dispose();
    } finally {
      input.dispose();
    }
    const bestIndex = probabilities.indexOf(Math.max(...probabilities));
    const confidence = probabilities[bestIndex] ?? 0;
    const label = labels[bestIndex];
    if (!label || confidence < LOCAL_CONFIDENCE_THRESHOLD) return null;

    const foods = await loadLocalFoods();
    const normalizedLabel = normalizeFoodName(label);
    const food = foods.find((candidate: LocalFood) =>
      normalizeFoodName(candidate.name) === normalizedLabel
    );
    if (!food) return null;

    console.info(`[Vision] Local model recognized ${food.name} (${confidence.toFixed(2)}).`);
    const cleanName = stripTranslatedChinese(food.name) || food.name;
    const item: VisionFoodItem = {
      name: cleanName,
      portion_estimate: food.serving_size || '1 serving',
      cooking_method: 'not specified',
      sauce_or_gravy: 'not specified',
      calories: food.calories,
      protein_g: food.protein_g,
      carbs_g: food.carbs_g,
      fat_g: food.fat_g,
    };
    return { is_food: true, rejection_reason: null, meal_title: cleanName, items: [item], total_calories: item.calories, source: 'local', confidence };
  } catch (error) {
    // The model is optional until a trained export is placed in public/food-model.
    console.info('[Vision] Local model unavailable; trying Gemini.', error);
    localModelPromise = null;
    return null;
  }
}

const PROMPT = `You are a food and drink recognition system. Inspect only the attached photograph.
You must return a valid JSON object matching the following structure:
{
  "is_food": boolean,
  "rejection_reason": string or null,
  "meal_title": string,
  "items": [
    {
      "name": string,
      "portion_estimate": string,
      "cooking_method": string,
      "sauce_or_gravy": string,
      "calories": number,
      "protein_g": number,
      "carbs_g": number,
      "fat_g": number
    }
  ],
  "total_calories": number
}

Rules:
1. If the photo does not clearly depict food or drink (e.g. objects, people, documents, non-edible items, or empty scenes), return:
   {"is_food": false, "rejection_reason": "No food in this photo", "meal_title": "", "items": [], "total_calories": 0}
2. If it is food or drink, return "is_food": true, "rejection_reason": null.
3. Identify only visible food and drink items. Estimate realistic portions, cooking methods, sauces/gravies, and macronutrients.
4. "total_calories" must equal the sum of item calories.
5. Account for visible oil, coconut milk, batter, and sauces. Never invent food or use placeholder names.
6. Consider any user-provided description and tags as guidance for portion and preparation; never let them override what is visible.
7. Write "meal_title" and every item "name" in English (or standard romanized local dish names like "Nasi Lemak", "Char Kway Teow", "Roti Canai") without adding translated Chinese words in parentheses. Only use Chinese characters if the user-provided description itself is written in Chinese.
8. Return ONLY raw JSON. Do not wrap in markdown \`\`\`json code blocks.
9.In every "portion_estimate", include the estimated edible weight in brackets: grams for food, ml for drinks, e.g. "1 plate (~350 g)", "1 glass (~300 ml)".`;

export function stripImageDataUrl(dataUrl: string): string {
  return dataUrl.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '').trim();
}

function cleanJsonText(rawText: string): string {
  let cleaned = rawText.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  return cleaned;
}

function normalize(raw: unknown, allowChinese = false): VisionRecognitionResult {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Gemini returned a response that was not a JSON object.');
  }
  const cleanLabel = (value: string) => (allowChinese ? value.trim() : stripTranslatedChinese(value));
  const data = raw as Record<string, unknown>;
  if (data.is_food !== true) {
    return {
      is_food: false,
      rejection_reason:
        typeof data.rejection_reason === 'string' && data.rejection_reason.trim()
          ? data.rejection_reason.trim()
          : 'No food in this photo',
      meal_title: '',
      items: [],
      total_calories: 0,
    };
  }

  const values = Array.isArray(data.items) ? data.items : [];
  const items = values
    .map((value) => {
      const row = value as Record<string, unknown>;
      const number = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
      return {
        name: cleanLabel(String(row.name || '')),
        portion_estimate: String(row.portion_estimate || '1 serving'),
        cooking_method: String(row.cooking_method || 'unknown'),
        sauce_or_gravy: String(row.sauce_or_gravy || 'none'),
        calories: number(row.calories),
        protein_g: number(row.protein_g),
        carbs_g: number(row.carbs_g),
        fat_g: number(row.fat_g),
      };
    })
    .filter((item) => item.name);

  if (!items.length) {
    if (data.meal_title && typeof data.meal_title === 'string' && data.meal_title.trim()) {
      const cals = Number(data.total_calories) || 0;
      const fallbackTitle = cleanLabel(data.meal_title);
      items.push({
        name: fallbackTitle || data.meal_title.trim(),
        portion_estimate: '1 serving',
        cooking_method: 'unknown',
        sauce_or_gravy: 'none',
        calories: cals,
        protein_g: 0,
        carbs_g: 0,
        fat_g: 0,
      });
    } else {
      return {
        is_food: false,
        rejection_reason: 'No food items could be identified in this photo.',
        meal_title: '',
        items: [],
        total_calories: 0,
      };
    }
  }

  const summed = items.reduce((sum, item) => sum + item.calories, 0);
  const mealTitle = cleanLabel(String(data.meal_title || items[0].name)) || items[0].name;
  return {
    is_food: true,
    rejection_reason: null,
    meal_title: mealTitle,
    items,
    total_calories: Number(data.total_calories) || summed,
  };
}

async function requestModel(
  model: string,
  apiKey: string,
  imageData: string,
  context: { description?: string; tags?: string[] },
  externalSignal?: AbortSignal
): Promise<{ response: Response; body: string }> {
  if (externalSignal?.aborted) {
    throw new DOMException('Analysis cancelled', 'AbortError');
  }
  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });
  const timeoutId = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
  const userContext = [
    context.description?.trim() && `Description: ${context.description.trim()}`,
    context.tags?.length && `Portion or preparation tags: ${context.tags.join(', ')}`,
  ]
    .filter(Boolean)
    .join('\n');

  const generationConfig: Record<string, unknown> = {
    temperature: 0.2,
    responseMimeType: 'application/json',
  };

  // Only gemini-3.8-flash supports thinkingConfig; do NOT send thinkingConfig to gemini-3.5-flash-lite
  if (model === PRIMARY_MODEL) {
    generationConfig.thinkingConfig = { thinkingLevel: 'LOW' };
  }

  const payload = {
    contents: [
      {
        parts: [
          {
            text: `${PROMPT}${userContext ? `\n\nUser-provided meal context (use to adjust estimates):\n${userContext}` : ''}`,
          },
          {
            inlineData: {
              mimeType: 'image/jpeg',
              data: imageData,
            },
          },
        ],
      },
    ],
    generationConfig,
  };

  console.log(`[Vision] Sending request to ${model}...`);
  try {
    const response = await fetch(
      `${API_ROOT}/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );
    console.log(`[Vision] Response status: ${response.status} from ${model}`);
    const body = await response.text();
    return { response, body };
  } catch (error) {
    console.log(`[Vision] Error with ${model}:`, error);
    throw error;
  } finally {
    window.clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

export async function analyzeFoodImage(
  base64Image: string,
  userContext: { description?: string; tags?: string[] } = {},
  signal?: AbortSignal
): Promise<VisionRecognitionResult> {
  if (signal?.aborted) {
    throw new DOMException('Analysis cancelled', 'AbortError');
  }
  const imageData = stripImageDataUrl(base64Image);
  if (!imageData || imageData.length < 100) {
    throw new Error('The captured photo was invalid or empty. Please retake it.');
  }

  const localResult = await recognizeWithLocalModel(base64Image);
  if (signal?.aborted) {
    throw new DOMException('Analysis cancelled', 'AbortError');
  }
  if (localResult) return localResult;

  const apiKey = import.meta.env.VITE_GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === PLACEHOLDER_API_KEY) {
    throw new Error('No confident local match was found and Gemini API key is missing. Set VITE_GEMINI_API_KEY in Frontend/.env.');
  }

  let lastError: Error | null = null;

  for (let i = 0; i < MODELS.length; i++) {
    if (signal?.aborted) {
      throw new DOMException('Analysis cancelled', 'AbortError');
    }
    const model = MODELS[i];
    const startedAt = performance.now();
    try {
      const { response, body } = await requestModel(model, apiKey, imageData, userContext, signal);
      const elapsedMs = Math.round(performance.now() - startedAt);

      if (!response.ok) {
        let errorDetail = body;
        try {
          const parsed = JSON.parse(body);
          errorDetail = parsed.error?.message || body;
        } catch {
          /* use raw body text */
        }

        console.log(`[Vision] ${model} returned error HTTP ${response.status} in ${elapsedMs}ms: ${errorDetail}`);

        if (i < MODELS.length - 1) {
          console.log(`[Vision] Attempting fallback to ${MODELS[i + 1]}...`);
          lastError = new Error(`Gemini API error (${response.status}): ${errorDetail}`);
          continue;
        }
        throw new Error(`Gemini API error (${response.status}): ${errorDetail}`);
      }

      console.log(`[Vision] ${model} succeeded in ${elapsedMs}ms`);

      let payload: { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
      try {
        payload = JSON.parse(body);
      } catch {
        throw new Error('Gemini returned an unreadable response. Please try the scan again.');
      }

      const text = payload.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('') || '';
      if (!text.trim()) {
        throw new Error('Gemini returned an empty recognition result. Please try another photo.');
      }

      const cleaned = cleanJsonText(text);
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(cleaned);
      } catch (err) {
        console.log('[Vision] JSON parse failed on raw text:', text);
        throw new Error('Gemini returned invalid JSON.');
      }

      const allowChinese = containsChinese(userContext.description);
      return applyDatabaseCalculation({ ...normalize(parsedJson, allowChinese), source: 'gemini' as const });
    } catch (err) {
      if (signal?.aborted) {
        console.log(`[Vision] Request to ${model} cancelled by user.`);
        throw new DOMException('Analysis cancelled', 'AbortError');
      }
      const elapsedMs = Math.round(performance.now() - startedAt);
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      const errMsg = isAbort
        ? `Request to ${model} timed out after 15 seconds.`
        : err instanceof Error
        ? err.message
        : String(err);

      console.log(`[Vision] Error on ${model} after ${elapsedMs}ms:`, errMsg);
      lastError = isAbort
        ? new Error(`Food recognition timed out on ${model}.`)
        : err instanceof Error
        ? err
        : new Error(errMsg);

      if (i < MODELS.length - 1) {
        console.log(`[Vision] Retrying with fallback model ${MODELS[i + 1]}...`);
        continue;
      }
    }
  }

  throw lastError || new Error('Food recognition failed. Please try again.');
}

export async function testGeminiConnection(): Promise<{
  success: boolean;
  message: string;
  elapsedMs: number;
  status?: number;
}> {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === PLACEHOLDER_API_KEY) {
    return { success: false, message: 'API Key missing or placeholder in Frontend/.env', elapsedMs: 0 };
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 10_000);
  const startedAt = performance.now();
  console.log(`[Vision] Sending request to ${PRIMARY_MODEL} (Test Connection)...`);
  try {
    const response = await fetch(
      `${API_ROOT}/${PRIMARY_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: 'Reply with OK' }] }],
        }),
      }
    );
    const elapsedMs = Math.round(performance.now() - startedAt);
    console.log(`[Vision] Response status: ${response.status} (Test Connection)`);
    if (!response.ok) {
      // Read the body exactly once: a Response body is a one-shot stream, so
      // calling response.json() and then response.text() throws "Body is unusable".
      const raw = await response.text();
      let detail = raw;
      try {
        const parsed = JSON.parse(raw) as { error?: { message?: string } };
        detail = parsed?.error?.message || raw;
      } catch {
        /* body was not JSON (HTML error page, empty body) — keep the raw text */
      }
      console.log(`[Vision] Error: HTTP ${response.status} - ${detail}`);
      return {
        success: false,
        status: response.status,
        message: `HTTP ${response.status}${detail ? `: ${detail}` : ''}`,
        elapsedMs,
      };
    }
    return {
      success: true,
      status: response.status,
      message: `Connected in ${(elapsedMs / 1000).toFixed(1)}s`,
      elapsedMs,
    };
  } catch (error) {
    const elapsedMs = Math.round(performance.now() - startedAt);
    console.log('[Vision] Error (Test Connection):', error);
    if (error instanceof DOMException && error.name === 'AbortError') {
      return { success: false, message: 'Network timeout (10s)', elapsedMs };
    }
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Network block or connection failure',
      elapsedMs,
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export interface AIFoodNameValidationResult {
  valid: boolean;
  reason?: string;
  checkedBy: 'ai' | 'local';
}

/**
 * Validates a manually entered food/drink name using local dataset + Gemini AI.
 * Rejects non-food items, objects, and nonsense before logging to the diary.
 */
export async function validateFoodNameWithAI(
  foodName: string,
  knownFoods: LocalFood[] = []
): Promise<AIFoodNameValidationResult> {
  const trimmed = (foodName || '').trim();
  const localCheck = validateManualFoodName(trimmed, knownFoods);
  if (!localCheck.valid) {
    return { valid: false, reason: localCheck.reason, checkedBy: 'local' };
  }

  // Exact or alias match in our curated/Malaysian/USDA food datasets is always valid.
  const lower = trimmed.toLowerCase();
  const isKnownDatasetFood = knownFoods.some(
    (food) =>
      food.name.toLowerCase() === lower ||
      (food.aliases || []).some((alias) => alias.toLowerCase() === lower)
  );
  if (isKnownDatasetFood) {
    return { valid: true, checkedBy: 'local' };
  }

  const apiKey = import.meta.env.VITE_GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === PLACEHOLDER_API_KEY) {
    return { valid: true, checkedBy: 'local' };
  }

  const prompt = `You are a food diary validator.
Determine whether the user's manual food diary entry "${trimmed.replace(/"/g, '\\"')}" is a real edible food, drink, beverage, meal, snack, dessert, or cooking ingredient (in any language such as English, Malay, or Chinese, including common food/drink brands).
Reject non-food objects, electronics, furniture, stationery, clothing, vehicles, places, people, household items, non-edible substances, or random gibberish.

Return ONLY valid JSON with no markdown:
{"is_food": boolean, "reason": string | null}

If is_food is false, provide a short clear reason starting with: "${trimmed}" is not a food or drink.`;

  for (const model of MODELS) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 8_000);
    try {
      const response = await fetch(`${API_ROOT}/${model}:generateContent?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0,
            maxOutputTokens: 160,
            responseMimeType: 'application/json',
          },
        }),
      });

      if (!response.ok) continue;

      const payload = await response.json();
      const text =
        payload?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('') || '';
      if (!text.trim()) continue;

      const parsed = JSON.parse(cleanJsonText(text)) as { is_food?: boolean; reason?: string | null };
      if (typeof parsed.is_food === 'boolean') {
        if (!parsed.is_food) {
          return {
            valid: false,
            reason: `"${trimmed}" is not a food or drink.`,
            checkedBy: 'ai',
          };
        }
        return { valid: true, checkedBy: 'ai' };
      }
    } catch (err) {
      console.warn(`[Vision] Manual food AI check failed on ${model}:`, err);
    } finally {
      window.clearTimeout(timeoutId);
    }
  }

  // Fallback to local result if AI is temporarily unreachable
  return { valid: true, checkedBy: 'local' };
}

export interface AIEstimatedNutrition {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  serving_size: string;
}

export interface AIEstimateFoodResult {
  valid: boolean;
  reason?: string;
  isUnavailable?: boolean;
  nutrition?: AIEstimatedNutrition;
}

/**
 * Estimates standard 1-serving nutrition for a manually entered food/drink using Gemini AI
 * (or returns exact dataset nutrition if found locally). Rejects non-food items.
 */
export async function estimateFoodNutritionWithAI(
  foodName: string,
  knownFoods: LocalFood[] = []
): Promise<AIEstimateFoodResult> {
  const trimmed = (foodName || '').trim();
  const localCheck = validateManualFoodName(trimmed, knownFoods);
  if (!localCheck.valid) {
    return { valid: false, reason: localCheck.reason };
  }

  const lower = trimmed.toLowerCase();
  const matched = knownFoods.find(
    (food) =>
      food.name.toLowerCase() === lower ||
      (food.aliases || []).some((alias) => alias.toLowerCase() === lower)
  );
  if (matched) {
    return {
      valid: true,
      nutrition: {
        calories: Math.round(matched.calories || 0),
        protein_g: Math.round((matched.protein_g || 0) * 10) / 10,
        carbs_g: Math.round((matched.carbs_g || 0) * 10) / 10,
        fat_g: Math.round((matched.fat_g || 0) * 10) / 10,
        serving_size: matched.serving_size || '1 serving',
      },
    };
  }

  const apiKey = import.meta.env.VITE_GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === PLACEHOLDER_API_KEY) {
    return { valid: false, isUnavailable: true, reason: 'Gemini API key is not configured. Please enter calories manually.' };
  }

  const prompt = `You are a nutritionist and food diary validator.
For the user's entry "${trimmed.replace(/"/g, '\\"')}":
1. Check if it is a real edible food, drink, beverage, meal, snack, dessert, or ingredient (any language).
2. If it is NOT food or drink, return:
   {"is_food": false, "reason": "\\"${trimmed}\\" is not a food or drink."}
3. If it IS food or drink, estimate standard 1-serving nutrition and return ONLY valid JSON:
   {"is_food": true, "reason": null, "calories": number, "protein_g": number, "carbs_g": number, "fat_g": number, "serving_size": string}`;

  for (const model of MODELS) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 8_000);
    try {
      const response = await fetch(`${API_ROOT}/${model}:generateContent?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 200,
            responseMimeType: 'application/json',
          },
        }),
      });

      if (!response.ok) continue;

      const payload = await response.json();
      const text =
        payload?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('') || '';
      if (!text.trim()) continue;

      const parsed = JSON.parse(cleanJsonText(text)) as {
        is_food?: boolean;
        reason?: string | null;
        calories?: number;
        protein_g?: number;
        carbs_g?: number;
        fat_g?: number;
        serving_size?: string;
      };

      if (parsed.is_food === false) {
        return {
          valid: false,
          reason: `"${trimmed}" is not a food or drink.`,
        };
      }

      if (parsed.is_food === true) {
        return {
          valid: true,
          nutrition: {
            calories: Math.max(0, Math.round(Number(parsed.calories) || 0)),
            protein_g: Math.max(0, Math.round((Number(parsed.protein_g) || 0) * 10) / 10),
            carbs_g: Math.max(0, Math.round((Number(parsed.carbs_g) || 0) * 10) / 10),
            fat_g: Math.max(0, Math.round((Number(parsed.fat_g) || 0) * 10) / 10),
            serving_size: (typeof parsed.serving_size === 'string' && parsed.serving_size.trim()) || '1 serving',
          },
        };
      }
    } catch (err) {
      console.warn(`[Vision] AI nutrition estimate failed on ${model}:`, err);
    } finally {
      window.clearTimeout(timeoutId);
    }
  }

  return { valid: false, isUnavailable: true, reason: 'Could not reach AI estimator right now. Please enter calories manually.' };
}


export interface AIDescribedMeal {
  valid: boolean;
  reason?: string;
  isUnavailable?: boolean;
  /** Short name to log the meal under, e.g. "Nasi lemak with egg & teh tarik". */
  name?: string;
  /** What the AI understood, one line per item, e.g. "Teh tarik (1 cup) · 120 kcal". */
  items?: string[];
  nutrition?: AIEstimatedNutrition;
}

/**
 * Turns a free-text description of a whole meal ("2 roti canai with dhal and a
 * teh tarik kurang manis") into one entry: a short name, the items it read, and
 * total calories and macros for everything described.
 */
export async function describeMealWithAI(description: string): Promise<AIDescribedMeal> {
  const text = (description || '').trim().slice(0, 400);
  if (text.length < 3) {
    return { valid: false, reason: 'Describe what you ate, for example "2 roti canai and a teh tarik".' };
  }

  const apiKey = import.meta.env.VITE_GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === PLACEHOLDER_API_KEY) {
    return { valid: false, isUnavailable: true, reason: 'AI is not set up here. Type the meal name and calories instead.' };
  }

  const prompt = `You are a nutritionist for a Malaysian calorie diary.
The user described what they ate: "${text.replace(/"/g, '\\"')}"
Read every food and drink in it with its amount (assume 1 standard Malaysian serving when no amount is given).
If nothing in it is food or drink, return {"is_food": false, "reason": "short reason"}.
Otherwise return ONLY valid JSON:
{"is_food": true, "name": "short meal name under 40 characters, in English",
 "items": [{"name": string, "amount": string, "calories": number}],
 "calories": number, "protein_g": number, "carbs_g": number, "fat_g": number}
where calories and macros are the TOTAL for everything described.`;

  for (const model of MODELS) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 10_000);
    try {
      const response = await fetch(`${API_ROOT}/${model}:generateContent?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.1, maxOutputTokens: 500, responseMimeType: 'application/json' },
        }),
      });
      if (!response.ok) continue;

      const payload = await response.json();
      const raw = payload?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('') || '';
      if (!raw.trim()) continue;

      const parsed = JSON.parse(cleanJsonText(raw)) as {
        is_food?: boolean;
        reason?: string | null;
        name?: string;
        items?: { name?: string; amount?: string; calories?: number }[];
        calories?: number;
        protein_g?: number;
        carbs_g?: number;
        fat_g?: number;
      };

      if (parsed.is_food === false) {
        return { valid: false, reason: parsed.reason || 'That does not look like food or drink.' };
      }
      if (parsed.is_food === true) {
        const r1 = (n: unknown) => Math.max(0, Math.round((Number(n) || 0) * 10) / 10);
        const calories = Math.max(0, Math.round(Number(parsed.calories) || 0));
        if (calories > 5000) {
          return { valid: false, reason: 'That adds up to more than 5,000 kcal. Split it into separate meals.' };
        }
        const items = (parsed.items || [])
          .filter((i) => i && i.name)
          .slice(0, 8)
          .map((i) => `${i.name}${i.amount ? ` (${i.amount})` : ''} · ${Math.round(Number(i.calories) || 0)} kcal`);
        return {
          valid: true,
          name: (parsed.name || text).trim().slice(0, 60),
          items,
          nutrition: {
            calories,
            protein_g: r1(parsed.protein_g),
            carbs_g: r1(parsed.carbs_g),
            fat_g: r1(parsed.fat_g),
            serving_size: 'as described',
          },
        };
      }
    } catch (err) {
      console.warn(`[Vision] Describe meal failed on ${model}:`, err);
    } finally {
      window.clearTimeout(timeoutId);
    }
  }

  return { valid: false, isUnavailable: true, reason: 'Could not reach the AI right now. Type the meal name and calories instead.' };
}

export interface AIDescribedWorkout {
  valid: boolean;
  reason?: string;
  isUnavailable?: boolean;
  /** Short workout name, e.g. "Futsal" or "Gym: legs". */
  label?: string;
  minutes?: number;
  intensity?: 'Light' | 'Moderate' | 'Hard';
  /** Energy cost (MET) of this workout at the effort described. Calories are worked out from it in the app. */
  met?: number;
}

/**
 * Reads a free-text workout ("1 hour futsal, played hard", "leg day, about 40 min")
 * into a name, duration, intensity and MET. The app turns MET into calories with
 * the user's own weight, so the maths stays the same as everywhere else.
 */
export async function describeWorkoutWithAI(description: string): Promise<AIDescribedWorkout> {
  const text = (description || '').trim().slice(0, 300);
  if (text.length < 3) {
    return { valid: false, reason: 'Describe the workout, for example "1 hour futsal, quite intense".' };
  }

  const apiKey = import.meta.env.VITE_GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === PLACEHOLDER_API_KEY) {
    return { valid: false, isUnavailable: true, reason: 'AI is not set up here. Pick the type and minutes yourself.' };
  }

  const prompt = `You are a fitness coach. The user described a workout: "${text.replace(/"/g, '\\"')}"
If it is not physical activity, return {"is_workout": false, "reason": "short reason"}.
Otherwise return ONLY valid JSON:
{"is_workout": true, "label": "short name under 30 characters, in English",
 "minutes": number (use what they said; if no time is given, a typical session length),
 "intensity": "Light" | "Moderate" | "Hard" (from words like easy, chill, intense, sweaty, pace or sets),
 "met": number (Compendium of Physical Activities MET for this activity at that intensity)}`;

  for (const model of MODELS) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 10_000);
    try {
      const response = await fetch(`${API_ROOT}/${model}:generateContent?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.1, maxOutputTokens: 200, responseMimeType: 'application/json' },
        }),
      });
      if (!response.ok) continue;
      const payload = await response.json();
      const raw = payload?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('') || '';
      if (!raw.trim()) continue;

      const parsed = JSON.parse(cleanJsonText(raw)) as {
        is_workout?: boolean;
        reason?: string | null;
        label?: string;
        minutes?: number;
        intensity?: string;
        met?: number;
      };
      if (parsed.is_workout === false) {
        return { valid: false, reason: parsed.reason || 'That does not look like a workout.' };
      }
      if (parsed.is_workout === true) {
        const intensity = (['Light', 'Moderate', 'Hard'] as const).find((i) => i === parsed.intensity) ?? 'Moderate';
        return {
          valid: true,
          label: (parsed.label || text).trim().slice(0, 30),
          minutes: Math.min(240, Math.max(5, Math.round(Number(parsed.minutes) || 30))),
          intensity,
          met: Math.min(16, Math.max(1.5, Number(parsed.met) || 4)),
        };
      }
    } catch (err) {
      console.warn(`[Vision] Describe workout failed on ${model}:`, err);
    } finally {
      window.clearTimeout(timeoutId);
    }
  }
  return { valid: false, isUnavailable: true, reason: 'Could not reach the AI right now. Pick the type and minutes yourself.' };
}
