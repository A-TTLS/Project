import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { uploadMealImage } from '../services/mealImageUpload';
import type { Visibility } from '../services/socialService';
import { VISIBILITY_HINT, VISIBILITY_LABEL, VISIBILITY_OPTIONS } from '../components/FeedPostCard';
import type { VisionFoodItem } from '../services/visionService';
import { ResultPhotoHeader } from '../components/scanner/ResultPhotoHeader';
import { LocationPicker, saveRecentLocation } from '../components/scanner/LocationPicker';
import { NoFoodView } from '../components/scanner/NoFoodView';
import {
  fetchRecentMealsForAdvice,
  generateAiHealthSuggestion,
  type MealNutritionInput,
} from '../services/healthAdviceService';
import { HealthinessScale } from '../components/HealthinessScale';
import { AiTrustPanel } from '../components/scanner/AiTrustPanel';
import { getMealCalc, type NutritionValues, type TrustItem } from '../services/aiTrustService';

interface ScanResultScreenProps {
  onNavigate: (screen: string) => void;
}

interface NutritionChoice extends VisionFoodItem {
  key: string;
}

const MEAL_CATEGORIES = [
  { id: 'Breakfast', label: 'Breakfast', emoji: '🍳' },
  { id: 'Lunch', label: 'Lunch', emoji: '🥗' },
  { id: 'Dinner', label: 'Dinner', emoji: '🍽️' },
  { id: 'Snacks', label: 'Snacks', emoji: '🍓' },
] as const;

const PORTIONS = [
  { label: '1/4', mult: 0.25 },
  { label: '1/3', mult: 1 / 3 },
  { label: '1/2', mult: 0.5 },
  { label: '1x', mult: 1.0 },
  { label: '1.5x', mult: 1.5 },
  { label: '2x', mult: 2.0 },
] as const;

const PASTEL_LABEL_THEMES = [
  {
    bg: 'linear-gradient(135deg, var(--scan-protein-start), var(--scan-protein-end))',
    border: 'rgba(21, 128, 61, 0.22)',
    ink: 'var(--scan-protein-ink)',
  },
  {
    bg: 'linear-gradient(135deg, var(--scan-info-start), var(--scan-info-end))',
    border: 'rgba(14, 107, 154, 0.22)',
    ink: 'var(--scan-info-ink)',
  },
  {
    bg: 'linear-gradient(135deg, var(--scan-magic-start), var(--scan-magic-end))',
    border: 'rgba(107, 33, 168, 0.2)',
    ink: 'var(--scan-magic-ink)',
  },
  {
    bg: 'linear-gradient(135deg, var(--scan-fats-start), var(--scan-fats-end))',
    border: 'rgba(180, 35, 24, 0.22)',
    ink: 'var(--scan-fats-ink)',
  },
] as const;

const FALLBACK_FOOD_EMOJIS = ['🥗', '🍗', '🍚', '🥘', '🍜', '🥑'] as const;

function getFoodItemEmoji(name: string, idx: number): string {
  const n = name.toLowerCase();
  if (/coffee|latte|espresso|tea|boba|drink|juice|milk|smoothie|oat/.test(n)) return '☕';
  if (/chicken|turkey|duck|wings|nugget/.test(n)) return '🍗';
  if (/fish|salmon|tuna|shrimp|prawn|seafood|sushi/.test(n)) return '🐟';
  if (/beef|steak|pork|lamb|meat|burger|satay/.test(n)) return '🥩';
  if (/egg|omelette/.test(n)) return '🍳';
  if (/rice|nasi|risotto|porridge|congee/.test(n)) return '🍚';
  if (/noodle|mee|pasta|ramen|spaghetti|pho|laksa|kway/.test(n)) return '🍜';
  if (/bread|toast|sandwich|bun|wrap|roti|croissant|pastry/.test(n)) return '🥪';
  if (/salad|veg|broccoli|spinach|greens|kale/.test(n)) return '🥗';
  if (/fruit|apple|banana|berry|mango|orange|melon/.test(n)) return '🍎';
  if (/soup|stew|curry|gravy/.test(n)) return '🍲';
  if (/cake|cookie|dessert|ice cream|chocolate|donut/.test(n)) return '🍰';
  return FALLBACK_FOOD_EMOJIS[idx % FALLBACK_FOOD_EMOJIS.length];
}

function getInitialPortionIndex(savedMultiplier?: number): number {
  if (savedMultiplier === undefined || savedMultiplier === null) return 3; // 1x default
  let bestIdx = 3;
  let minDiff = Infinity;
  PORTIONS.forEach((p, idx) => {
    const diff = Math.abs(p.mult - savedMultiplier);
    if (diff < minDiff) {
      minDiff = diff;
      bestIdx = idx;
    }
  });
  return bestIdx;
}

/**
 * Smoothly animates a numeric readout using requestAnimationFrame.
 * Respects prefers-reduced-motion.
 */
function useAnimatedNumber(target: number, durationMs = 360, startFromZero = false): number {
  const [display, setDisplay] = useState<number>(startFromZero ? 0 : target);
  const currentRef = useRef<number>(startFromZero ? 0 : target);

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      currentRef.current = target;
      setDisplay(target);
      return;
    }

    const from = currentRef.current;
    const to = target;
    if (from === to) return;

    let rafId = 0;
    const start = performance.now();

    const step = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(from + (to - from) * eased);
      currentRef.current = next;
      setDisplay(next);
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        currentRef.current = to;
        setDisplay(to);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [target, durationMs]);

  return display;
}

/* ─── Inline Theme Icons (Zero external asset deps) ─── */

function SparkleIcon({ size = 14, color = 'currentColor' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path
        d="M12 2.5L14.4 9.6L21.5 12L14.4 14.4L12 21.5L9.6 14.4L2.5 12L9.6 9.6L12 2.5Z"
        fill={color}
      />
    </svg>
  );
}

function CheckIcon({ size = 13, color = 'currentColor' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path
        d="M5 12.5L9.5 17L19 7.5"
        stroke={color}
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PencilIcon({ size = 18, color = 'currentColor' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path
        d="M16.862 4.487l2.651 2.651-10.607 10.607-3.535.884.884-3.535L16.862 4.487z"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function GradientFlameIcon({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
      <defs>
        <linearGradient id="resultFlameGrad" x1="12" y1="2" x2="12" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFD84D" />
          <stop offset="55%" stopColor="#F97316" />
          <stop offset="100%" stopColor="#E11D48" />
        </linearGradient>
      </defs>
      <path
        d="M12.7 2.4c.3 2.5-1.1 4.4-2.4 5.9-1.5 1.7-3.3 3.7-3.3 6.7a5 5 0 0 0 10 0c0-2.7-1.4-5.1-3.1-7-.4 1.2-1.2 2-2.2 2.4.7-2.4 1.6-5.2 1-8z"
        fill="url(#resultFlameGrad)"
      />
      <path
        d="M12 19.2a2.6 2.6 0 0 1-2.6-2.6c0-1.4 1-2.5 2-3.4.3 1 .9 1.6 1.6 1.9.9.4 1.6 1.2 1.6 2.1A2.6 2.6 0 0 1 12 19.2z"
        fill="#FFF3C4"
        fillOpacity="0.85"
      />
    </svg>
  );
}

function GroupCircleIcon({ size = 18, color = 'currentColor' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
      <circle cx="9" cy="8.5" r="3" stroke={color} strokeWidth="2" />
      <path d="M3.5 19c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5" stroke={color} strokeWidth="2" strokeLinecap="round" />
      <circle cx="16.5" cy="9.5" r="2.3" stroke={color} strokeWidth="1.8" />
      <path d="M16 14.8c2 .2 3.7 1.3 4.3 3.7" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function AlertTriangleIcon({ size = 16, color = 'currentColor' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path
        d="M12 3.5L21 19.5H3L12 3.5Z"
        stroke={color}
        strokeWidth="2"
        strokeLinejoin="round"
        fill="rgba(255, 180, 162, 0.35)"
      />
      <path d="M12 9.5V13.8" stroke={color} strokeWidth="2" strokeLinecap="round" />
      <circle cx="12" cy="16.7" r="1" fill={color} />
    </svg>
  );
}

export default function ScanResultScreen({ onNavigate }: ScanResultScreenProps) {
  const {
    logMeal,
    updateMeal,
    showToast,
    userId,
    capturedMeal,
    editingMeal,
    setEditingMeal,
    setCapturedMeal,
    todayMeals,
    weightHistory,
    currentWeight,
    targetWeight,
    bmi,
    proteinGoal,
    carbsGoal,
    fatGoal,
    preferences,
  } = useApp();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPointsBurst, setShowPointsBurst] = useState(false);
  const [category, setCategory] = useState<'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks'>('Lunch');
  const [portionIndex, setPortionIndex] = useState(3); // 1x default
  const [baseKcal, setBaseKcal] = useState<number>(0);
  const [baseProtein, setBaseProtein] = useState<number>(0);
  const [baseCarbs, setBaseCarbs] = useState<number>(0);
  const [baseFat, setBaseFat] = useState<number>(0);
  const [calorieInput, setCalorieInput] = useState<string>('0');
  const [isCalorieFocused, setIsCalorieFocused] = useState<boolean>(false);
  // SCRUM-82: the same Everyone / Followers / Only me choice as the feed.
  const [shareSocial, setShareSocial] = useState(preferences.autoShareMeals);
  const [shareVisibility, setShareVisibility] = useState<Visibility>(preferences.privateProfile ? 'circle' : 'public');
  const [location, setLocation] = useState('');
  const [mealName, setMealName] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [isTitleExpanded, setIsTitleExpanded] = useState(false);
  const [selectedItemIndex, setSelectedItemIndex] = useState(0);
  const [macroBarsReady, setMacroBarsReady] = useState(false);
  const [tooltipItem, setTooltipItem] = useState<{ title: string; subtitle: string } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const labelTitleRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const labelSubRefs = useRef<Array<HTMLSpanElement | null>>([]);

  const [recentMeals, setRecentMeals] = useState<MealNutritionInput[]>(() =>
    (todayMeals || []).map((m) => ({
      name: m.name,
      kcal: Number(m.kcal) || 0,
      protein: Number(m.protein) || 0,
      carbs: Number(m.carbs) || 0,
      fat: Number(m.fat) || 0,
    }))
  );

  useEffect(() => {
    const id = requestAnimationFrame(() => setMacroBarsReady(true));
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    let active = true;
    void fetchRecentMealsForAdvice(userId, todayMeals).then((meals) => {
      if (active) setRecentMeals(meals);
    });
    return () => {
      active = false;
    };
  }, [userId, todayMeals]);

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
      }
    };
  }, []);

  const visionResult = capturedMeal?.visionResult;
  const choices: NutritionChoice[] = useMemo(() => {
    const items = visionResult?.is_food ? visionResult.items : [];
    if (editingMeal && !items.length) {
      const rawSavedMult = Number(editingMeal.portionMultiplier) || 1;
      const matchedIdx = getInitialPortionIndex(rawSavedMult);
      const savedMultiplier =
        Math.abs(PORTIONS[matchedIdx].mult - rawSavedMult) < 0.02
          ? PORTIONS[matchedIdx].mult
          : rawSavedMult;
      return [
        {
          key: 'plate',
          name: editingMeal.name,
          portion_estimate: 'Saved portion',
          cooking_method: 'Previously logged',
          sauce_or_gravy: 'Not specified',
          calories: editingMeal.kcal / savedMultiplier,
          protein_g: editingMeal.protein / savedMultiplier,
          carbs_g: editingMeal.carbs / savedMultiplier,
          fat_g: editingMeal.fat / savedMultiplier,
        },
      ];
    }
    const plate: NutritionChoice = {
      key: 'plate',
      name: visionResult?.meal_title || capturedMeal?.name || 'Detected meal',
      portion_estimate:
        items.length > 1 ? `${items.length} items on the plate` : items[0]?.portion_estimate || '1 serving',
      cooking_method: items.length > 1 ? 'mixed plate' : items[0]?.cooking_method || 'unknown',
      sauce_or_gravy: items.length > 1 ? 'see each item' : items[0]?.sauce_or_gravy || 'none',
      calories: visionResult?.total_calories || items.reduce((sum, item) => sum + Number(item.calories || 0), 0),
      protein_g: items.reduce((sum, item) => sum + Number(item.protein_g || 0), 0),
      carbs_g: items.reduce((sum, item) => sum + Number(item.carbs_g || 0), 0),
      fat_g: items.reduce((sum, item) => sum + Number(item.fat_g || 0), 0),
    };
    return [plate, ...items.map((item, index) => ({ ...item, key: `${item.name}-${index}` }))];
  }, [visionResult, capturedMeal?.name, editingMeal]);

  const activeItem = choices[selectedItemIndex] ?? choices[0];

  useEffect(() => {
    setSelectedItemIndex(0);
    setIsTitleExpanded(false);
    setTooltipItem(null);
    const savedMultiplier = editingMeal?.portionMultiplier;
    const initialIdx = getInitialPortionIndex(savedMultiplier);
    setPortionIndex(initialIdx);
    setMealName(editingMeal?.name || visionResult?.meal_title || capturedMeal?.name || '');
    setLocation(editingMeal?.location || capturedMeal?.location || '');
    if (editingMeal) setCategory(editingMeal.category);

    const firstChoice = choices[0];
    if (firstChoice) {
      const itemKcal = Number(firstChoice.calories) || 0;
      const itemProtein = Number(firstChoice.protein_g) || 0;
      const itemCarbs = Number(firstChoice.carbs_g) || 0;
      const itemFat = Number(firstChoice.fat_g) || 0;
      setBaseKcal(itemKcal);
      setBaseProtein(itemProtein);
      setBaseCarbs(itemCarbs);
      setBaseFat(itemFat);
      const mult = PORTIONS[initialIdx]?.mult ?? 1;
      setCalorieInput(String(Math.round(itemKcal * mult)));
    }
  }, [capturedMeal, visionResult?.meal_title, editingMeal, choices]);

  useEffect(() => {
    if (!activeItem) return;
    const itemKcal = Number(activeItem.calories) || 0;
    const itemProtein = Number(activeItem.protein_g) || 0;
    const itemCarbs = Number(activeItem.carbs_g) || 0;
    const itemFat = Number(activeItem.fat_g) || 0;

    setBaseKcal(itemKcal);
    setBaseProtein(itemProtein);
    setBaseCarbs(itemCarbs);
    setBaseFat(itemFat);

    const effectiveIdx =
      selectedItemIndex === 0 ? getInitialPortionIndex(editingMeal?.portionMultiplier) : portionIndex;
    const mult = PORTIONS[effectiveIdx]?.mult ?? 1;
    setCalorieInput(String(Math.round(itemKcal * mult)));
  }, [selectedItemIndex, activeItem?.key, editingMeal?.id, capturedMeal]);

  const handleSelectPortion = (index: number) => {
    setPortionIndex(index);
    const mult = PORTIONS[index]?.mult ?? 1;
    const newKcal = Math.round(baseKcal * mult);
    setCalorieInput(String(newKcal));
  };

  const handleCalorieChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setCalorieInput(raw);

    const val = parseFloat(raw);
    if (!isNaN(val) && val >= 0) {
      const currentMult = PORTIONS[portionIndex]?.mult ?? 1;
      const prevTotal = baseKcal * currentMult;

      const newBaseKcal = currentMult > 0 ? val / currentMult : val;
      setBaseKcal(newBaseKcal);

      if (prevTotal > 0 && val > 0) {
        const ratio = val / prevTotal;
        setBaseProtein((prev) => prev * ratio);
        setBaseCarbs((prev) => prev * ratio);
        setBaseFat((prev) => prev * ratio);
      }
    }
  };

  const handleCalorieBlur = () => {
    setIsCalorieFocused(false);
    const val = parseFloat(calorieInput);
    const currentMult = PORTIONS[portionIndex]?.mult ?? 1;
    if (isNaN(val) || val < 0) {
      setCalorieInput(String(Math.round(baseKcal * currentMult)));
    } else {
      setCalorieInput(String(Math.round(val)));
    }
  };

  // SCRUM-91: replace the 1x values (database value or macro-consistent kcal).
  const handleApplyNutrition = (values: NutritionValues) => {
    const mult = PORTIONS[portionIndex]?.mult ?? 1;
    setBaseKcal(values.calories);
    setBaseProtein(values.protein_g);
    setBaseCarbs(values.carbs_g);
    setBaseFat(values.fat_g);
    setCalorieInput(String(Math.round(values.calories * mult)));
    showToast('Updated. You can still edit the number.');
  };

  const trustItems: TrustItem[] = useMemo(() => {
    const items = visionResult?.is_food ? visionResult.items : [];
    if (selectedItemIndex === 0) return items;
    return activeItem ? [activeItem] : [];
  }, [visionResult, selectedItemIndex, activeItem]);

  // Hybrid calculation details (which items came from the database) for the current choice.
  const trustCalc = useMemo(() => {
    const calc = getMealCalc(visionResult);
    const items = visionResult?.is_food ? visionResult.items : [];
    if (!calc || calc.items.length !== items.length) return null;
    const indexes = selectedItemIndex === 0 ? items.map((_, i) => i) : [selectedItemIndex - 1];
    const picked = indexes.map((i) => calc.items[i]).filter(Boolean);
    if (!picked.length) return null;
    const total = indexes.reduce((sum, i) => sum + (items[i]?.calories || 0), 0);
    const fromDb = indexes.reduce((sum, i) => sum + (calc.items[i]?.method === 'database' ? items[i]?.calories || 0 : 0), 0);
    return {
      items: picked,
      dbShare: total > 0 ? fromDb / total : 0,
      aiTotal: picked.reduce((sum, item) => sum + item.ai.calories, 0),
    };
  }, [visionResult, selectedItemIndex]);

  const trustValues: NutritionValues = useMemo(
    () => ({ calories: baseKcal, protein_g: baseProtein, carbs_g: baseCarbs, fat_g: baseFat }),
    [baseKcal, baseProtein, baseCarbs, baseFat],
  );

  const currentMult = PORTIONS[portionIndex]?.mult ?? 1;
  const currentKcal = Math.max(0, parseInt(calorieInput, 10) || Math.round(baseKcal * currentMult));
  const currentProtein = Math.round(baseProtein * currentMult);
  const currentCarbs = Math.round(baseCarbs * currentMult);
  const currentFat = Math.round(baseFat * currentMult);

  const animatedKcal = useAnimatedNumber(currentKcal, 320, false);
  const animatedProtein = useAnimatedNumber(currentProtein, 480, true);
  const animatedCarbs = useAnimatedNumber(currentCarbs, 520, true);
  const animatedFat = useAnimatedNumber(currentFat, 560, true);

  const aiSuggestion = useMemo(
    () =>
      generateAiHealthSuggestion({
        currentMeal: {
          name: mealName || activeItem?.name || 'Meal',
          kcal: currentKcal,
          protein: currentProtein,
          carbs: currentCarbs,
          fat: currentFat,
          cookingMethod: activeItem?.cooking_method,
          sauceOrGravy: activeItem?.sauce_or_gravy,
        },
        recentMeals,
        weightHistory,
        currentWeight,
        targetWeight,
        bmi,
      }),
    [
      mealName,
      activeItem?.name,
      activeItem?.cooking_method,
      activeItem?.sauce_or_gravy,
      currentKcal,
      currentProtein,
      currentCarbs,
      currentFat,
      recentMeals,
      weightHistory,
      currentWeight,
      targetWeight,
      bmi,
    ]
  );

  const handleLog = async () => {
    if ((!capturedMeal && !editingMeal) || visionResult?.is_food === false || !activeItem) {
      showToast('No food in this photo. Please retake the image first.');
      return;
    }

    setIsSubmitting(true);
    let finalImageUrl = capturedMeal?.image || editingMeal?.imageUrl || editingMeal?.image;

    try {
      let photo: Blob | File | undefined = capturedMeal?.imageFile;
      if (!photo && capturedMeal?.image?.startsWith('data:')) {
        const response = await fetch(capturedMeal.image);
        photo = await response.blob();
      }
      if (photo && (!finalImageUrl || finalImageUrl.startsWith('data:') || finalImageUrl.startsWith('blob:'))) {
        const fileToUpload =
          photo instanceof File ? photo : new File([photo], 'meal.jpg', { type: photo.type || 'image/jpeg' });
        const uploaded = await uploadMealImage(fileToUpload, userId || undefined);
        finalImageUrl = uploaded.publicUrl;
      }
    } catch (error) {
      console.error('Meal photo upload failed:', error);
      showToast(error instanceof Error ? error.message : 'Photo upload failed. The meal will still be logged.');
    }

    const portionLabel = PORTIONS[portionIndex]?.label ?? '1x';
    const savedPortionMultiplier = Math.round(currentMult * 100) / 100;
    const trimmedLocation = location.trim();
    if (trimmedLocation) {
      saveRecentLocation(trimmedLocation);
    }
    const mealFields = {
      name: mealName || activeItem.name,
      category,
      meta: portionLabel !== '1x' ? `${category} · ${portionLabel} · Logged` : `${category} · Logged`,
      kcal: currentKcal,
      protein: currentProtein,
      carbs: currentCarbs,
      fat: currentFat,
      image: finalImageUrl,
      imageUrl: finalImageUrl,
      portionMultiplier: savedPortionMultiplier,
      location: trimmedLocation || undefined,
    };

    if (editingMeal) {
      await updateMeal(editingMeal.id, mealFields);
    } else {
      await logMeal(mealFields, shareSocial ? shareVisibility : null);
    }

    if (shareSocial && !editingMeal) {
      showToast(
        shareVisibility === 'public'
          ? 'Logged and shared with everyone!'
          : shareVisibility === 'circle'
            ? 'Logged and shared with your followers!'
            : 'Logged and posted to your profile (only you)',
      );
    }

    if (!editingMeal) {
      setShowPointsBurst(true);
      await new Promise((resolve) => window.setTimeout(resolve, 680));
      setShowPointsBurst(false);
    }

    setIsSubmitting(false);
    setEditingMeal(null);
    setCapturedMeal(null);
    onNavigate('Home');
  };

  if (!editingMeal && !capturedMeal?.visionResult) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          width: '100%',
          overflowX: 'hidden',
          background: 'linear-gradient(180deg, var(--scan-bg-top) 0%, var(--scan-bg-bottom) 100%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 20,
          boxSizing: 'border-box',
        }}
      >
        <div
          className="scan-glass scan-enter"
          style={{
            width: '100%',
            maxWidth: 390,
            padding: 24,
            borderRadius: 28,
            border: '1px solid var(--scan-glass-border)',
            boxShadow: '0 14px 36px rgba(27, 35, 64, 0.08)',
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--scan-navy)' }}>No scan yet</div>
          <p style={{ marginTop: 8, fontSize: 13, lineHeight: 1.5, color: 'var(--scan-muted)' }}>
            Capture or upload a photo on the scanner. This screen shows your photo and the AI nutrition breakdown.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('Scan')}
            style={{
              marginTop: 18,
              width: '100%',
              height: 50,
              borderRadius: 20,
              border: 'none',
              background: 'linear-gradient(135deg, var(--scan-yellow-start), var(--scan-yellow-end))',
              boxShadow: 'var(--scan-yellow-shadow)',
              color: 'var(--scan-navy)',
              fontSize: 15,
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Open camera
          </button>
        </div>
      </div>
    );
  }

  if (!editingMeal && visionResult?.is_food === false) {
    return (
      <NoFoodView
        imageUrl={capturedMeal?.image}
        onRetake={() => onNavigate('Scan')}
        onChooseGallery={() => {
          try {
            sessionStorage.setItem('caloriesnap_open_gallery', '1');
          } catch {
            /* ignore sessionStorage restrictions */
          }
          onNavigate('Scan');
        }}
      />
    );
  }

  const photoUri = capturedMeal?.image || editingMeal?.imageUrl || editingMeal?.image;
  const activeCategoryIdx = Math.max(
    0,
    MEAL_CATEGORIES.findIndex((item) => item.id === category)
  );
  const displayTitle = mealName || activeItem?.name || 'Detected meal';
  const safeProteinGoal = Math.max(1, proteinGoal || 120);
  const safeCarbsGoal = Math.max(1, carbsGoal || 220);
  const safeFatGoal = Math.max(1, fatGoal || 65);

  const macroCards = [
    {
      label: 'Protein',
      value: animatedProtein,
      rawValue: currentProtein,
      goal: safeProteinGoal,
      bg: 'linear-gradient(155deg, var(--scan-protein-start), var(--scan-protein-end))',
      ink: 'var(--scan-protein-ink)',
      barColor: '#15803D',
      icon: '🥩',
    },
    {
      label: 'Carbs',
      value: animatedCarbs,
      rawValue: currentCarbs,
      goal: safeCarbsGoal,
      bg: 'linear-gradient(155deg, var(--scan-carbs-start), var(--scan-carbs-end))',
      ink: 'var(--scan-carbs-ink)',
      barColor: '#CA8A04',
      icon: '🌾',
    },
    {
      label: 'Fat',
      value: animatedFat,
      rawValue: currentFat,
      goal: safeFatGoal,
      bg: 'linear-gradient(155deg, var(--scan-fats-start), var(--scan-fats-end))',
      ink: 'var(--scan-fats-ink)',
      barColor: '#DC2626',
      icon: '🥑',
    },
  ] as const;

  const isTruncatedIndex = (idx: number) => {
    const titleEl = labelTitleRefs.current[idx];
    const subEl = labelSubRefs.current[idx];
    const titleClipped = Boolean(titleEl && titleEl.scrollWidth > titleEl.clientWidth + 1);
    const subClipped = Boolean(subEl && subEl.scrollWidth > subEl.clientWidth + 1);
    return titleClipped || subClipped;
  };

  const openLabelTooltip = (item: NutritionChoice, idx: number) => {
    const labelTitle = idx === 0 ? `Whole plate · ${item.name}` : item.name;
    const labelSub = `${item.cooking_method || 'prepared'} · ${item.sauce_or_gravy || 'none'}`;
    setTooltipItem({ title: labelTitle, subtitle: labelSub });
  };

  const handleLabelPointerDown = (item: NutritionChoice, idx: number) => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
    }
    longPressTimerRef.current = window.setTimeout(() => {
      openLabelTooltip(item, idx);
    }, 380);
  };

  const clearLabelLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  return (
    <div
      ref={scrollContainerRef}
      style={{
        height: '100dvh',
        width: '100%',
        overflowY: 'auto',
        overflowX: 'hidden',
        overscrollBehaviorY: 'none',
        WebkitOverflowScrolling: 'touch',
        background: 'linear-gradient(180deg, var(--scan-bg-top) 0%, var(--scan-bg-bottom) 100%)',
        position: 'relative',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 480,
          margin: '0 auto',
          paddingBottom: 'calc(210px + env(safe-area-inset-bottom, 0px))',
          boxSizing: 'border-box',
          minWidth: 0,
        }}
      >
        {/* ─── Interactive Swipeable Photo Header (fit 38vh <-> full 68vh) ─── */}
        <ResultPhotoHeader
          photoUri={photoUri}
          altText={displayTitle}
          badgeLabel={editingMeal ? 'Edit meal' : 'Photo captured'}
          backAriaLabel={editingMeal ? 'Back to home' : 'Back to scanner'}
          onBack={() => {
            if (editingMeal) {
              setEditingMeal(null);
              onNavigate('Home');
            } else {
              onNavigate('Scan');
            }
          }}
          onRetake={() => {
            if (editingMeal) setCapturedMeal(null);
            onNavigate('Scan');
          }}
          scrollContainerRef={scrollContainerRef}
          resetKey={editingMeal?.id ?? capturedMeal?.image ?? null}
        />

        {/* ─── Main Scrollable Content ─── */}
        <div
          style={{
            padding: '14px 16px 0',
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            minWidth: 0,
            boxSizing: 'border-box',
          }}
        >
          {/* ─── Meal Type Segmented Tabs (non-wrapping, snap scroll, sliding yellow highlight) ─── */}
          <div className="result-hscroll scan-enter" style={{ width: '100%', paddingBottom: 2 }}>
            <div
              role="tablist"
              aria-label="Meal type"
              className="scan-glass"
              style={{
                position: 'relative',
                display: 'grid',
                gridTemplateColumns: 'repeat(4, minmax(80px, 1fr))',
                padding: 4,
                borderRadius: 20,
                border: '1px solid var(--scan-glass-border)',
                boxShadow: '0 6px 20px rgba(27, 35, 64, 0.06)',
                minWidth: '100%',
                boxSizing: 'border-box',
              }}
            >
              {/* GPU-only sliding highlight */}
              <div
                aria-hidden="true"
                className="result-slide-pill"
                style={{
                  position: 'absolute',
                  top: 4,
                  bottom: 4,
                  left: 4,
                  width: 'calc((100% - 8px) / 4)',
                  borderRadius: 16,
                  background: 'linear-gradient(135deg, var(--scan-yellow-start), var(--scan-yellow-end))',
                  boxShadow: '0 4px 14px rgba(255, 216, 77, 0.45)',
                  transform: `translate3d(${activeCategoryIdx * 100}%, 0, 0)`,
                  pointerEvents: 'none',
                }}
              />
              {MEAL_CATEGORIES.map((tab) => {
                const isActive = category === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setCategory(tab.id)}
                    style={{
                      position: 'relative',
                      zIndex: 1,
                      scrollSnapAlign: 'center',
                      border: 'none',
                      background: 'transparent',
                      padding: '9px 4px',
                      borderRadius: 16,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 4,
                      whiteSpace: 'nowrap',
                      cursor: 'pointer',
                      fontSize: 12,
                      fontWeight: isActive ? 800 : 600,
                      color: isActive ? 'var(--scan-navy)' : 'var(--scan-muted)',
                    }}
                  >
                    <span aria-hidden="true" style={{ fontSize: 13, lineHeight: 1 }}>
                      {tab.emoji}
                    </span>
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ─── Title Area (Mint AI chip + 2-line expandable title + fixed 44px edit button) ─── */}
          <div className="scan-enter" style={{ animationDelay: '50ms', minWidth: 0 }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '5px 11px',
                borderRadius: 999,
                background: 'linear-gradient(135deg, var(--scan-protein-start), var(--scan-protein-end))',
                border: '1px solid rgba(21, 128, 61, 0.18)',
                color: 'var(--scan-protein-ink)',
                fontSize: 11,
                fontWeight: 800,
                marginBottom: 8,
              }}
            >
              <SparkleIcon size={12} color="#15803D" />
              <span>AI detected · Review &amp; edit</span>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 10,
                minWidth: 0,
                width: '100%',
              }}
            >
              {editingName ? (
                <input
                  autoFocus
                  type="text"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      if (nameDraft.trim()) setMealName(nameDraft.trim());
                      setEditingName(false);
                    }
                  }}
                  onBlur={() => {
                    if (nameDraft.trim()) setMealName(nameDraft.trim());
                    setEditingName(false);
                  }}
                  aria-label="Food name"
                  className="scan-detail-input"
                  style={{
                    flex: 1,
                    minWidth: 0,
                    fontWeight: 700,
                    backgroundColor: '#FFFFFF',
                  }}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setIsTitleExpanded((prev) => !prev)}
                  title={isTitleExpanded ? 'Tap to collapse name' : 'Tap to show full name'}
                  aria-expanded={isTitleExpanded}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    border: 'none',
                    background: 'transparent',
                    padding: 0,
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <span
                    style={{
                      display: '-webkit-box',
                      WebkitBoxOrient: 'vertical',
                      WebkitLineClamp: isTitleExpanded ? 'unset' : 2,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      overflowWrap: 'anywhere',
                      wordBreak: 'break-word',
                      fontSize: 23,
                      fontWeight: 800,
                      lineHeight: 1.24,
                      color: 'var(--scan-navy)',
                    }}
                  >
                    {displayTitle}
                  </span>
                </button>
              )}

              <button
                type="button"
                aria-label={editingName ? 'Save meal name' : 'Edit meal name'}
                onClick={() => {
                  if (editingName) {
                    if (nameDraft.trim()) setMealName(nameDraft.trim());
                    setEditingName(false);
                  } else {
                    setNameDraft(mealName || activeItem?.name || '');
                    setEditingName(true);
                  }
                }}
                className="scan-glass"
                style={{
                  width: 44,
                  height: 44,
                  flexShrink: 0,
                  borderRadius: 16,
                  border: '1px solid var(--scan-glass-border)',
                  boxShadow: '0 6px 16px rgba(27, 35, 64, 0.08)',
                  background: editingName
                    ? 'linear-gradient(135deg, var(--scan-yellow-start), var(--scan-yellow-end))'
                    : 'rgba(255, 255, 255, 0.85)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                {editingName ? <CheckIcon size={18} color="#1B2340" /> : <PencilIcon size={17} color="#1B2340" />}
              </button>
            </div>
          </div>

          {/* ─── Detected Food Labels (flex-wrap, max-width 100%, 1-line ellipsis, glass tooltip) ─── */}
          <div className="scan-enter" style={{ animationDelay: '100ms', minWidth: 0 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                marginBottom: 8,
              }}
            >
              <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--scan-navy)' }}>
                Detected food labels
              </span>
              <span style={{ fontSize: 11, color: 'var(--scan-muted)' }}>Tap to inspect</span>
            </div>

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 8,
                width: '100%',
                minWidth: 0,
              }}
            >
              {choices.map((item, index) => {
                const isSelected = selectedItemIndex === index;
                const isWholePlate = index === 0;
                const pastel = PASTEL_LABEL_THEMES[(index - 1 + PASTEL_LABEL_THEMES.length) % PASTEL_LABEL_THEMES.length];
                const bg = isWholePlate
                  ? 'linear-gradient(135deg, var(--scan-yellow-start), var(--scan-yellow-end))'
                  : pastel.bg;
                const borderColor = isSelected
                  ? 'var(--scan-navy)'
                  : isWholePlate
                    ? 'rgba(217, 119, 6, 0.25)'
                    : pastel.border;
                const labelTitle = isWholePlate ? 'Whole plate' : item.name;
                const labelSub = `${item.cooking_method || 'prepared'} · ${item.sauce_or_gravy || 'none'}`;
                const emoji = isWholePlate ? '🍽️' : getFoodItemEmoji(item.name, index);

                return (
                  <button
                    key={item.key}
                    type="button"
                    className={isSelected ? 'scan-tag-pop' : undefined}
                    onPointerDown={() => handleLabelPointerDown(item, index)}
                    onPointerUp={clearLabelLongPress}
                    onPointerLeave={clearLabelLongPress}
                    onPointerCancel={clearLabelLongPress}
                    onClick={() => {
                      const alreadySelected = selectedItemIndex === index;
                      setSelectedItemIndex(index);
                      if (isTruncatedIndex(index)) {
                        openLabelTooltip(item, index);
                      } else if (alreadySelected) {
                        setTooltipItem(null);
                      } else {
                        setTooltipItem(null);
                      }
                    }}
                    style={{
                      maxWidth: '100%',
                      minWidth: 0,
                      overflow: 'hidden',
                      boxSizing: 'border-box',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '9px 12px',
                      borderRadius: 18,
                      background: bg,
                      border: `1.5px solid ${borderColor}`,
                      boxShadow: isSelected
                        ? '0 6px 18px rgba(27, 35, 64, 0.12)'
                        : '0 2px 8px rgba(27, 35, 64, 0.04)',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <span aria-hidden="true" style={{ fontSize: 16, lineHeight: 1, flexShrink: 0 }}>
                      {emoji}
                    </span>
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        minWidth: 0,
                        flex: '1 1 auto',
                        overflow: 'hidden',
                      }}
                    >
                      <span
                        ref={(el) => {
                          labelTitleRefs.current[index] = el;
                        }}
                        style={{
                          display: 'block',
                          fontSize: 13,
                          fontWeight: 800,
                          color: isWholePlate ? 'var(--scan-navy)' : pastel.ink,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {labelTitle}
                      </span>
                      <span
                        ref={(el) => {
                          labelSubRefs.current[index] = el;
                        }}
                        style={{
                          display: 'block',
                          fontSize: 11,
                          fontWeight: 500,
                          color: 'var(--scan-muted)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          marginTop: 1,
                        }}
                      >
                        {labelSub}
                      </span>
                    </div>
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: '50%',
                          backgroundColor: 'var(--scan-navy)',
                          color: '#FFFFFF',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <CheckIcon size={11} color="#FFE98A" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {tooltipItem && (
              <div
                role="status"
                onClick={() => setTooltipItem(null)}
                className="scan-glass result-tooltip-pop"
                style={{
                  marginTop: 8,
                  padding: '10px 14px',
                  borderRadius: 18,
                  border: '1px solid var(--scan-glass-border)',
                  boxShadow: '0 10px 26px rgba(27, 35, 64, 0.12)',
                  cursor: 'pointer',
                  maxWidth: '100%',
                  boxSizing: 'border-box',
                }}
              >
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 800,
                    color: 'var(--scan-navy)',
                    overflowWrap: 'anywhere',
                    wordBreak: 'break-word',
                  }}
                >
                  {tooltipItem.title}
                </div>
                <div
                  style={{
                    fontSize: 11,
                    color: 'var(--scan-muted)',
                    marginTop: 2,
                    overflowWrap: 'anywhere',
                    wordBreak: 'break-word',
                  }}
                >
                  {tooltipItem.subtitle} · Tap to dismiss
                </div>
              </div>
            )}
          </div>

          {/* ─── Big Rounded Calories Card (Gradient flame + editable kcal + smooth count) ─── */}
          <div
            className="scan-glass scan-enter"
            style={{
              animationDelay: '150ms',
              borderRadius: 26,
              padding: '16px 18px',
              background: 'rgba(255, 255, 255, 0.85)',
              border: isCalorieFocused
                ? '1.5px solid var(--scan-yellow-end)'
                : '1px solid var(--scan-glass-border)',
              boxShadow: isCalorieFocused
                ? '0 0 0 4px rgba(255, 216, 77, 0.32), 0 10px 26px rgba(27, 35, 64, 0.08)'
                : '0 10px 26px rgba(27, 35, 64, 0.07)',
              minWidth: 0,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
              <div
                style={{
                  width: 50,
                  height: 50,
                  borderRadius: 18,
                  background: 'linear-gradient(145deg, var(--scan-carbs-start), var(--scan-fats-start))',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  boxShadow: '0 6px 16px rgba(255, 180, 162, 0.35)',
                }}
              >
                <GradientFlameIcon size={28} />
              </div>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    value={isCalorieFocused ? calorieInput : String(animatedKcal)}
                    onChange={handleCalorieChange}
                    onFocus={() => setIsCalorieFocused(true)}
                    onBlur={handleCalorieBlur}
                    aria-label="Calories (kcal)"
                    className="result-kcal-input"
                    style={{
                      fontWeight: 800,
                      color: 'var(--scan-navy)',
                      backgroundColor: 'transparent',
                      border: 'none',
                      outline: 'none',
                      width: Math.max(76, (String(isCalorieFocused ? calorieInput : animatedKcal).length + 1) * 23),
                      maxWidth: 'calc(100% - 46px)',
                      padding: 0,
                      margin: 0,
                      fontFamily: 'inherit',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  />
                  <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--scan-muted)' }}>kcal</span>
                </div>
                <div
                  style={{
                    marginTop: 3,
                    fontSize: 12,
                    color: 'var(--scan-muted)',
                    lineHeight: 1.35,
                    overflowWrap: 'anywhere',
                  }}
                >
                  Tap to edit · Scales with portion below
                </div>
              </div>
            </div>

            {activeItem && (
              <div
                style={{
                  marginTop: 10,
                  paddingTop: 10,
                  borderTop: '1px solid rgba(27, 35, 64, 0.07)',
                  fontSize: 12,
                  color: 'var(--scan-muted)',
                  overflowWrap: 'anywhere',
                }}
              >
                {activeItem.portion_estimate} · {activeItem.cooking_method} · {activeItem.sauce_or_gravy}
              </div>
            )}
          </div>

          {/* ─── SCRUM-91: Why you can trust this estimate ─── */}
          {!editingMeal && visionResult?.is_food && activeItem && trustItems.length > 0 && (
            <AiTrustPanel
              source={visionResult.source ?? 'unknown'}
              confidence={visionResult.confidence ?? null}
              items={trustItems}
              values={trustValues}
              multiplier={currentMult}
              portionLabel={PORTIONS[portionIndex]?.label ?? '1x'}
              portionEstimate={activeItem.portion_estimate}
              cookingMethod={activeItem.cooking_method}
              sauce={activeItem.sauce_or_gravy}
              onApply={handleApplyNutrition}
              calc={trustCalc}
            />
          )}

          {/* ─── Macro Breakdown (3 Pastel Cards with Animated Goal Progress Bars) ─── */}
          <div className="scan-enter" style={{ animationDelay: '200ms', minWidth: 0 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 10,
                gap: 8,
              }}
            >
              <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--scan-navy)' }}>Macro breakdown</span>
              <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--scan-muted)' }}>Share of daily goal</span>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                gap: 10,
                width: '100%',
              }}
            >
              {macroCards.map((macro) => {
                const goalPct = Math.min(100, Math.round((macro.rawValue / macro.goal) * 100));
                const fillRatio = macroBarsReady ? Math.max(0.06, Math.min(1, macro.rawValue / macro.goal)) : 0;

                return (
                  <div
                    key={macro.label}
                    style={{
                      background: macro.bg,
                      borderRadius: 22,
                      padding: '13px 12px',
                      border: '1px solid rgba(255, 255, 255, 0.72)',
                      boxShadow: '0 6px 18px rgba(27, 35, 64, 0.05)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                      minWidth: 0,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                      <span aria-hidden="true" style={{ fontSize: 14, lineHeight: 1, flexShrink: 0 }}>
                        {macro.icon}
                      </span>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          color: macro.ink,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {macro.label}
                      </span>
                    </div>

                    <div
                      style={{
                        fontSize: 20,
                        fontWeight: 800,
                        color: 'var(--scan-navy)',
                        fontVariantNumeric: 'tabular-nums',
                        lineHeight: 1.1,
                      }}
                    >
                      {macro.value}g
                    </div>

                    <div
                      aria-label={`${macro.label} ${goalPct}% of daily goal`}
                      style={{
                        width: '100%',
                        height: 5,
                        borderRadius: 999,
                        backgroundColor: 'rgba(255, 255, 255, 0.65)',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        className="result-macro-bar-fill"
                        style={{
                          width: '100%',
                          height: '100%',
                          borderRadius: 999,
                          backgroundColor: macro.barColor,
                          transform: `scaleX(${fillRatio})`,
                        }}
                      />
                    </div>

                    <span style={{ fontSize: 10, fontWeight: 700, color: macro.ink, opacity: 0.85 }}>
                      {goalPct}% goal
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ─── Portion Selector (Single-row pill track with sliding yellow highlight) ─── */}
          <div className="scan-enter" style={{ animationDelay: '250ms', minWidth: 0 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 10,
                gap: 8,
              }}
            >
              <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--scan-navy)' }}>Your portion</span>
              <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--scan-muted)' }}>Select actual intake</span>
            </div>

            <div
              role="radiogroup"
              aria-label="Portion multiplier"
              className="scan-glass"
              style={{
                position: 'relative',
                display: 'grid',
                gridTemplateColumns: 'repeat(6, minmax(0, 1fr))',
                padding: 4,
                borderRadius: 18,
                border: '1px solid var(--scan-glass-border)',
                boxShadow: '0 6px 18px rgba(27, 35, 64, 0.06)',
                width: '100%',
                boxSizing: 'border-box',
              }}
            >
              <div
                aria-hidden="true"
                className="result-slide-pill"
                style={{
                  position: 'absolute',
                  top: 4,
                  bottom: 4,
                  left: 4,
                  width: 'calc((100% - 8px) / 6)',
                  borderRadius: 14,
                  background: 'linear-gradient(135deg, var(--scan-yellow-start), var(--scan-yellow-end))',
                  boxShadow: '0 4px 12px rgba(255, 216, 77, 0.45)',
                  transform: `translate3d(${portionIndex * 100}%, 0, 0)`,
                  pointerEvents: 'none',
                }}
              />
              {PORTIONS.map((p, idx) => {
                const isActive = portionIndex === idx;
                return (
                  <button
                    key={p.label}
                    type="button"
                    role="radio"
                    aria-checked={isActive}
                    onClick={() => handleSelectPortion(idx)}
                    style={{
                      position: 'relative',
                      zIndex: 1,
                      border: 'none',
                      background: 'transparent',
                      padding: '10px 2px',
                      borderRadius: 14,
                      cursor: 'pointer',
                      fontSize: 12,
                      fontWeight: isActive ? 800 : 600,
                      color: isActive ? 'var(--scan-navy)' : 'var(--scan-muted)',
                      whiteSpace: 'nowrap',
                      textAlign: 'center',
                    }}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* ─── Share Toggle Card (20px radius, white glass, group icon, smooth mint toggle) ─── */}
          <div
            className="scan-glass scan-enter"
            style={{
              animationDelay: '300ms',
              borderRadius: 20,
              padding: '14px 16px',
              background: 'rgba(255, 255, 255, 0.82)',
              border: '1px solid var(--scan-glass-border)',
              boxShadow: '0 6px 18px rgba(27, 35, 64, 0.05)',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              minWidth: 0,
            }}
          >
           <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 14,
                background: 'linear-gradient(135deg, var(--scan-protein-start), var(--scan-protein-end))',
                color: 'var(--scan-protein-ink)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <GroupCircleIcon size={20} color="#15803D" />
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontSize: 14,
                  fontWeight: 700,
                  color: 'var(--scan-navy)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                Share to feed
              </div>
              <div
                style={{
                  fontSize: 12,
                  color: 'var(--scan-muted)',
                  marginTop: 2,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {shareSocial ? VISIBILITY_HINT[shareVisibility] : 'Only logged in your diary'}
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={shareSocial}
              aria-label="Share to feed"
              onClick={() => setShareSocial((prev) => !prev)}
              style={{
                width: 50,
                height: 28,
                borderRadius: 999,
                border: shareSocial ? '1px solid rgba(21, 128, 61, 0.35)' : '1px solid rgba(27, 35, 64, 0.14)',
                background: shareSocial
                  ? 'linear-gradient(135deg, #4ADE80, #16A34A)'
                  : 'rgba(27, 35, 64, 0.14)',
                padding: 3,
                display: 'flex',
                alignItems: 'center',
                cursor: 'pointer',
                flexShrink: 0,
                boxSizing: 'border-box',
              }}
            >
              <span
                className="result-toggle-knob"
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: '50%',
                  backgroundColor: '#FFFFFF',
                  boxShadow: '0 2px 6px rgba(27, 35, 64, 0.22)',
                  transform: `translate3d(${shareSocial ? 22 : 0}px, 0, 0)`,
                }}
              />
            </button>
           </div>

            {shareSocial ? (
              <div role="radiogroup" aria-label="Who can see it?" style={{ display: 'flex', gap: 8 }}>
                {VISIBILITY_OPTIONS.map((v) => {
                  const active = shareVisibility === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setShareVisibility(v)}
                      style={{
                        flex: 1,
                        height: 36,
                        borderRadius: 999,
                        border: active ? '1px solid rgba(21, 128, 61, 0.45)' : '1px solid rgba(27, 35, 64, 0.14)',
                        background: active ? 'rgba(74, 222, 128, 0.18)' : '#FFFFFF',
                        color: active ? '#15803D' : 'var(--scan-navy)',
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {VISIBILITY_LABEL[v]}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>

          {/* ─── AI Health Suggestion Card (colour aligned with health verdict) ─── */}
          {(() => {
            const cardTheme =
              aiSuggestion.tone === 'healthy'
                ? {
                    bg: 'linear-gradient(155deg, var(--scan-protein-start) 0%, #F4FBF6 48%, var(--scan-bg-top) 100%)',
                    border: 'var(--scan-protein-end)',
                    shadow: '0 10px 26px rgba(201, 242, 217, 0.36)',
                    ink: 'var(--scan-protein-ink)',
                    icon: <SparkleIcon size={16} color="#15803D" />,
                  }
                : aiSuggestion.tone === 'moderate'
                  ? {
                      bg: 'linear-gradient(155deg, var(--scan-carbs-start) 0%, #FFFBF0 48%, var(--scan-bg-top) 100%)',
                      border: 'var(--scan-carbs-end)',
                      shadow: '0 10px 26px rgba(255, 216, 77, 0.24)',
                      ink: 'var(--scan-carbs-ink)',
                      icon: <SparkleIcon size={16} color="#A16207" />,
                    }
                  : {
                      bg: 'linear-gradient(155deg, var(--scan-fats-start) 0%, #FFF7F4 46%, var(--scan-bg-top) 100%)',
                      border: 'var(--scan-fats-end)',
                      shadow: '0 10px 26px rgba(255, 180, 162, 0.24)',
                      ink: 'var(--scan-fats-ink)',
                      icon: <AlertTriangleIcon size={16} color="#B42318" />,
                    };

            return (
              <div
                className="scan-enter"
                style={{
                  animationDelay: '350ms',
                  borderRadius: 28,
                  padding: 18,
                  background: cardTheme.bg,
                  border: `1.5px solid ${cardTheme.border}`,
                  boxShadow: cardTheme.shadow,
                  minWidth: 0,
                }}
              >
                {/* Header + wrapping badge */}
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    marginBottom: 10,
                  }}
                >
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                    {cardTheme.icon}
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 800,
                        letterSpacing: 0.6,
                        color: 'var(--scan-navy)',
                      }}
                    >
                      AI HEALTH SUGGESTION
                    </span>
                  </div>

                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      padding: '4px 10px',
                      borderRadius: 999,
                      backgroundColor: 'rgba(255, 255, 255, 0.85)',
                      border: `1px solid ${cardTheme.border}`,
                      color: cardTheme.ink,
                      fontSize: 11,
                      fontWeight: 800,
                      maxWidth: '100%',
                    }}
                  >
                    {aiSuggestion.badge}
                  </span>
                </div>

            {/* Title (wraps naturally, max 3 lines) */}
            <div
              style={{
                display: '-webkit-box',
                WebkitBoxOrient: 'vertical',
                WebkitLineClamp: 3,
                overflow: 'hidden',
                overflowWrap: 'anywhere',
                wordBreak: 'break-word',
                fontSize: 16,
                fontWeight: 800,
                lineHeight: 1.35,
                color: 'var(--scan-navy)',
                marginBottom: 10,
              }}
            >
              {aiSuggestion.title}
            </div>

            {/* Bullet points with coloured dots */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
              {aiSuggestion.points.map((point, idx) => {
                const dotColors = ['#B42318', '#D97706', '#15803D', '#6B21A8'];
                const dotColor = dotColors[idx % dotColors.length];
                return (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 9,
                      minWidth: 0,
                    }}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: '50%',
                        backgroundColor: dotColor,
                        marginTop: 6,
                        flexShrink: 0,
                      }}
                    />
                    <span
                      style={{
                        flex: 1,
                        minWidth: 0,
                        fontSize: 13,
                        lineHeight: 1.5,
                        color: '#2D3748',
                        overflowWrap: 'anywhere',
                        wordBreak: 'break-word',
                      }}
                    >
                      {point}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Animated 10-segment healthiness scale */}
            <HealthinessScale healthiness={aiSuggestion.healthiness} />

                <div
                  style={{
                    marginTop: 10,
                    fontSize: 11,
                    color: 'var(--scan-muted)',
                    overflowWrap: 'anywhere',
                  }}
                >
                  {aiSuggestion.statsSummary}
                </div>
              </div>
            );
          })()}

          {/* ─── Editable Restaurant / Kopitiam Location Bar (below AI Suggestion) ─── */}
          <LocationPicker variant="card" value={location} onChange={setLocation} animationDelay="400ms" />
        </div>
      </div>

      {/* ─── Sticky Bottom Log Meal CTA with White-to-Transparent Fade & "+50" Fly-up ─── */}
      <div
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: 40,
          pointerEvents: 'none',
          background:
            'linear-gradient(180deg, rgba(255,248,225,0) 0%, rgba(255,248,225,0.92) 34%, rgba(255,248,225,0.99) 100%)',
          paddingTop: 22,
          paddingLeft: 16,
          paddingRight: 16,
          paddingBottom: 'calc(24px + env(safe-area-inset-bottom, 0px))',
        }}
      >
        <div style={{ maxWidth: 448, margin: '0 auto', position: 'relative', pointerEvents: 'auto' }}>
          {showPointsBurst && (
            <div
              aria-live="polite"
              className="result-points-fly"
              style={{
                position: 'absolute',
                left: '50%',
                bottom: '100%',
                marginBottom: 6,
                padding: '7px 14px',
                borderRadius: 999,
                background: 'linear-gradient(135deg, var(--scan-yellow-start), var(--scan-yellow-end))',
                border: '1.5px solid #FFFFFF',
                boxShadow: '0 8px 22px rgba(255, 216, 77, 0.55)',
                color: 'var(--scan-navy)',
                fontSize: 15,
                fontWeight: 800,
                whiteSpace: 'nowrap',
                pointerEvents: 'none',
              }}
            >
              +50 SnapPoints ✨
            </div>
          )}

          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => void handleLog()}
            style={{
              position: 'relative',
              overflow: 'hidden',
              width: '100%',
              minHeight: 56,
              borderRadius: 22,
              border: '1px solid rgba(255, 255, 255, 0.72)',
              background: 'linear-gradient(135deg, var(--scan-yellow-start), var(--scan-yellow-end))',
              boxShadow: 'var(--scan-yellow-shadow)',
              color: 'var(--scan-navy)',
              fontSize: 16,
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              cursor: isSubmitting ? 'default' : 'pointer',
              opacity: isSubmitting ? 0.82 : 1,
            }}
          >
            {/* 3-second soft shimmer overlay */}
            {!isSubmitting && (
              <span
                aria-hidden="true"
                className="scan-btn-shimmer"
                style={{
                  position: 'absolute',
                  top: 0,
                  bottom: 0,
                  left: 0,
                  width: '38%',
                  background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.65), transparent)',
                  pointerEvents: 'none',
                }}
              />
            )}
            <SparkleIcon size={16} color="#1B2340" />
            <span>
              {isSubmitting
                ? editingMeal
                  ? 'Saving Changes…'
                  : 'Uploading & Logging…'
                : editingMeal
                  ? 'Save Changes'
                  : 'Log Meal (+50 SnapPoints)'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
