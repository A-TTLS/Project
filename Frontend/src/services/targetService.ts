/**
 * CalorieSnap - Daily Target Rules (SCRUM-73)
 *
 * SCRUM-28: custom targets must stay within safe bounds.
 * SCRUM-30: the calculated (Mifflin-St Jeor) target a user can reset to.
 */
import {
  calculateNutritionTargets,
  getCalorieFloor,
  type ActivityLevel,
} from './nutritionService';

export interface DailyTargets {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface TargetProfile {
  gender?: string | null;
  age?: number | null;
  heightCm?: number | null;
  weightKg?: number | null;
  targetWeightKg?: number | null;
  activityLevel?: ActivityLevel | string | null;
}

export type TargetField = keyof DailyTargets;

/** Upper calorie limit for a user-set target. Lower limit depends on sex (see getCalorieFloor). */
export const MAX_DAILY_KCAL = 4500;

/** Gram limits for user-set macro targets. */
export const MACRO_BOUNDS: Record<Exclude<TargetField, 'kcal'>, { min: number; max: number }> = {
  protein: { min: 30, max: 300 },
  carbs: { min: 50, max: 600 },
  fat: { min: 20, max: 200 },
};

/** Macro calories may differ from the calorie target by at most this share. */
export const MACRO_KCAL_TOLERANCE = 0.15;

const ACTIVITY_LEVELS: ActivityLevel[] = ['seated', 'light', 'moderate', 'very'];

export function getCalorieBounds(gender?: string | null): { min: number; max: number } {
  return { min: getCalorieFloor(gender || 'Other'), max: MAX_DAILY_KCAL };
}

export function macroKcal(t: Pick<DailyTargets, 'protein' | 'carbs' | 'fat'>): number {
  return Math.round(t.protein * 4 + t.carbs * 4 + t.fat * 9);
}

/**
 * Checks a custom target against the safe bounds.
 * Returns one message per invalid field; an empty object means the target is safe.
 */
export function validateTargets(
  t: DailyTargets,
  gender?: string | null
): Partial<Record<TargetField | 'macros', string>> {
  const errors: Partial<Record<TargetField | 'macros', string>> = {};
  const kcalBounds = getCalorieBounds(gender);

  if (!Number.isFinite(t.kcal) || t.kcal < kcalBounds.min || t.kcal > kcalBounds.max) {
    errors.kcal = `Calories must be between ${kcalBounds.min} and ${kcalBounds.max} kcal.`;
  }

  (Object.keys(MACRO_BOUNDS) as Array<keyof typeof MACRO_BOUNDS>).forEach((key) => {
    const { min, max } = MACRO_BOUNDS[key];
    const v = t[key];
    if (!Number.isFinite(v) || v < min || v > max) {
      const label = key.charAt(0).toUpperCase() + key.slice(1);
      errors[key] = `${label} must be between ${min} and ${max} g.`;
    }
  });

  if (!errors.kcal && !errors.protein && !errors.carbs && !errors.fat) {
    const fromMacros = macroKcal(t);
    const diff = Math.abs(fromMacros - t.kcal) / t.kcal;
    if (diff > MACRO_KCAL_TOLERANCE) {
      errors.macros = `Your macros add up to ${fromMacros} kcal, which is too far from ${t.kcal} kcal. Keep them within ${Math.round(
        MACRO_KCAL_TOLERANCE * 100
      )}%.`;
    }
  }

  return errors;
}

/** The target CalorieSnap recommends from the user's profile (same formula as onboarding). */
export function calculateTargetsFromProfile(p: TargetProfile): DailyTargets {
  const activity = ACTIVITY_LEVELS.includes(p.activityLevel as ActivityLevel)
    ? (p.activityLevel as ActivityLevel)
    : 'light';
  const weightKg = Number(p.weightKg) > 0 ? Number(p.weightKg) : 60;
  const res = calculateNutritionTargets({
    gender: p.gender || 'Other',
    age: Number(p.age) > 0 ? Number(p.age) : 21,
    weightKg,
    heightCm: Number(p.heightCm) > 0 ? Number(p.heightCm) : 165,
    activityLevel: activity,
    targetWeightKg: Number(p.targetWeightKg) > 0 ? Number(p.targetWeightKg) : weightKg,
  });
  return {
    kcal: res.dailyCalories,
    protein: res.proteinGrams,
    carbs: res.carbsGrams,
    fat: res.fatGrams,
  };
}

/** Calories per gram of each macro. */
export const KCAL_PER_GRAM = { protein: 4, carbs: 4, fat: 9 } as const;

export type MacroKey = keyof typeof KCAL_PER_GRAM;
export type MacroShares = Record<MacroKey, number>;

/** Share of calories that each macro provides (adds up to 1). Falls back to 20/50/30. */
export function macroShares(t: Pick<DailyTargets, MacroKey>): MacroShares {
  const total = macroKcal(t);
  if (!(total > 0)) return { protein: 0.2, carbs: 0.5, fat: 0.3 };
  return {
    protein: (t.protein * KCAL_PER_GRAM.protein) / total,
    carbs: (t.carbs * KCAL_PER_GRAM.carbs) / total,
    fat: (t.fat * KCAL_PER_GRAM.fat) / total,
  };
}

/** Grams of each macro for a calorie target, keeping the given split and the safe gram limits. */
export function macrosForKcal(kcal: number, shares: MacroShares): Pick<DailyTargets, MacroKey> {
  const grams = (key: MacroKey) => {
    const g = Math.round((kcal * shares[key]) / KCAL_PER_GRAM[key]);
    const { min, max } = MACRO_BOUNDS[key];
    return Math.min(max, Math.max(min, g));
  };
  return { protein: grams('protein'), carbs: grams('carbs'), fat: grams('fat') };
}
