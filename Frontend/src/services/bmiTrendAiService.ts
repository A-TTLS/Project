import type { WeightLogItem } from '../context/AppContext';

export type BmiCategory = 'Underweight' | 'Normal' | 'Overweight' | 'Obese' | 'Unknown';
export type TrendDirection = 'up' | 'down' | 'steady' | 'insufficient_data';

export interface BmiTrendAiInsight {
  bmiValue: number | null;
  category: BmiCategory;
  direction: TrendDirection;
  headline: string;
  suggestion: string;
  aiDisclaimer: string;
}

export const AI_MISTAKE_DISCLAIMER =
  'AI note: AI trend insights can make mistakes or misread short-term weight shifts—use as a rough guide only, not medical advice.';

export function getBmiCategory(bmi: number): BmiCategory {
  if (!Number.isFinite(bmi) || bmi <= 5 || bmi >= 80) return 'Unknown';
  if (bmi < 18.5) return 'Underweight';
  if (bmi < 25) return 'Normal';
  if (bmi < 30) return 'Overweight';
  return 'Obese';
}

export function buildBmiTrendAiInsight(params: {
  bmi?: number | null;
  currentWeight?: number | null;
  targetWeight?: number | null;
  weightHistory?: WeightLogItem[];
}): BmiTrendAiInsight {
  const { bmi, currentWeight, targetWeight, weightHistory = [] } = params;

  const validBmi =
    typeof bmi === 'number' && Number.isFinite(bmi) && bmi > 8 && bmi < 70 ? bmi : null;
  const category = validBmi ? getBmiCategory(validBmi) : 'Unknown';

  const sortedLogs = [...weightHistory]
    .filter((w) => typeof w.weightKg === 'number' && w.weightKg > 20 && w.weightKg < 350)
    .sort((a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime());

  if (!validBmi && (!currentWeight || currentWeight <= 0)) {
    return {
      bmiValue: null,
      category: 'Unknown',
      direction: 'insufficient_data',
      headline: 'Not enough profile data for a BMI trend yet',
      suggestion:
        'Set your height and weight in your profile or log a weigh-in so BMI trend insights can generate.',
      aiDisclaimer: AI_MISTAKE_DISCLAIMER,
    };
  }

  if (sortedLogs.length < 2) {
    return {
      bmiValue: validBmi,
      category,
      direction: 'insufficient_data',
      headline: validBmi
        ? `BMI ${validBmi.toFixed(1)} (${category}) · Need more check-ins`
        : 'Need at least 2 weight logs to spot a trend',
      suggestion:
        'Log one or two more weigh-ins across different days—a single entry cannot reliably show whether your BMI trend is rising, falling, or steady.',
      aiDisclaimer: AI_MISTAKE_DISCLAIMER,
    };
  }

  const firstWeight = sortedLogs[0].weightKg;
  const latestWeight = sortedLogs[sortedLogs.length - 1].weightKg;
  const deltaKg = Math.round((latestWeight - firstWeight) * 10) / 10;

  let direction: TrendDirection = 'steady';
  if (Math.abs(deltaKg) >= 0.3) {
    direction = deltaKg > 0 ? 'up' : 'down';
  }

  const bmiLabel = validBmi ? `BMI ${validBmi.toFixed(1)} (${category})` : 'Weight trend';
  const sign = deltaKg > 0 ? '+' : '';
  const headline = `${bmiLabel} · ${
    direction === 'up'
      ? `Trending up (${sign}${deltaKg} kg)`
      : direction === 'down'
      ? `Trending down (${deltaKg} kg)`
      : `Relatively steady (${sign}${deltaKg} kg)`
  }`;

  let suggestion =
    'Your logged weight is staying fairly steady. Keep your daily calories, hydration, and movement consistent.';

  if (direction === 'steady') {
    if (category === 'Underweight') {
      suggestion =
        'Your weight is holding steady in the underweight BMI range. Consider checking your daily meal portions and nutrient density, and check in with a healthcare professional if you want guidance.';
    } else if (category === 'Overweight' || category === 'Obese') {
      suggestion =
        'Your weight is holding steady rather than climbing further in a higher BMI range. Small, gradual adjustments to portions, hydration, and daily movement can help if you are aiming lower.';
    } else {
      suggestion =
        'Your logged weight is staying fairly steady in a normal BMI range. Keep your daily calories, hydration, and movement consistent.';
    }
  } else if (direction === 'up') {
    if (category === 'Overweight' || category === 'Obese') {
      suggestion =
        'Your recent logs show a slight upward shift while your BMI is in a higher range. Try double-checking portion sizes and keeping steady daily walks or workouts—and remember, water retention can temporarily bump the scale.';
    } else if (category === 'Underweight') {
      suggestion =
        'Your recent logs are trending slightly upward from an underweight range. Pairing regular, nutrient-dense meals with steady habits can support a gradual, healthy pace.';
    } else if (targetWeight && currentWeight && targetWeight < currentWeight) {
      suggestion =
        'Your recent logs moved slightly upward toward a higher number than your goal. Review recent snacks/meals and keep your routine steady.';
    } else {
      suggestion =
        'Your recent logs are trending slightly upward. If gradual gain or maintenance fits your goal, keep pairing balanced meals with regular activity.';
    }
  } else if (direction === 'down') {
    if (category === 'Underweight') {
      suggestion =
        'Your recent logs are trending downward while your BMI is below 18.5. Consider nutrient-dense meals and check in with a healthcare professional if weight loss was unintended.';
    } else if (targetWeight && currentWeight && currentWeight > targetWeight) {
      suggestion =
        'Your recent logs are trending downward toward your target weight. Aim for gradual, sustainable habits rather than skipping meals.';
    } else {
      suggestion =
        'Your recent logs show a downward shift. Keep an eye on energy levels and hydration so changes stay balanced.';
    }
  }

  return {
    bmiValue: validBmi,
    category,
    direction,
    headline,
    suggestion,
    aiDisclaimer: AI_MISTAKE_DISCLAIMER,
  };
}