import React, { useState, useEffect, useRef } from 'react';
import { View, Pressable, TextInput, ScrollView, Image, useWindowDimensions } from 'react-native-web';
import { useApp, type MealItem, type WeightLogItem } from '../context/AppContext';
import WeekStrip from '../components/WeekStrip';
import { loadLocalFoods, searchLocalFoods, resolveFoodImageUrl, validateManualFoodName, LocalFood } from '../services/localFoodSearch';
import { describeMealWithAI, estimateFoodNutritionWithAI, validateFoodNameWithAI } from '../services/visionService';
import { WaterIntakeCard } from '../components/WaterIntakeCard';
import { StepCounterCard } from '../components/StepCounterCard';
import { PortionWheelPicker } from '../components/PortionWheelPicker';
import { DeleteConfirmModal } from '../components/DeleteConfirmModal';
import { EditMealModal } from '../components/EditMealModal';
import { HealthinessScale } from '../components/HealthinessScale';
import {
  Screen,
  Row,
  Txt,
  Card,
  Pill,
  Avatar,
  IconBox,
  Btn,
  TwoToneCalorieRing,
  Icon,
  c,
  ModalOverlay,
} from '../ui';
import { useAutoSteps } from '../hooks/useAutoSteps';
import QuickRelog from '../components/QuickRelog';
import { TargetsModal } from '../components/TargetsModal';
import { useQuickRelog } from '../hooks/useQuickRelog';
import { AnimatedScaleIcon } from '../components/AnimatedIcons';

interface HomeScreenProps {
  onNavigate: (screen: string) => void;
}

const QUICK_WORKOUT_TYPES = [
  'Afternoon strength',
  'Push up',
  'Cycling',
  'Pilates',
  'Campus walk',
  'Running',
];

/**
 * Estimates kcal burned from minutes + workout type + current weight (kg).
 * Formula: kcal = MET * weightKg * (minutes / 60)
 */
function estimateWorkoutCalories(minutes: number, workoutType: string, weightKg = 55): number {
  const mins = Math.max(0, Number(minutes) || 0);
  if (mins <= 0) return 0;

  const label = (workoutType || '').toLowerCase();
  const safeWeight = Number(weightKg) > 0 ? Number(weightKg) : 55;

  let met = 4.0;
  if (label.includes('push') || label.includes('strength') || label.includes('gym') || label.includes('weight')) {
    met = 4.5;
  } else if (label.includes('cycl') || label.includes('bike') || label.includes('spin')) {
    met = 6.8;
  } else if (label.includes('pilates') || label.includes('yoga') || label.includes('stretch')) {
    met = 3.2;
  } else if (label.includes('run') || label.includes('jog') || label.includes('hiit') || label.includes('cardio')) {
    met = 8.0;
  } else if (label.includes('walk') || label.includes('stroll')) {
    met = 3.5;
  } else if (label.includes('badminton') || label.includes('futsal') || label.includes('sport') || label.includes('swim')) {
    met = 7.0;
  }

  return Math.max(1, Math.round(met * safeWeight * (mins / 60)));
}

function sanitizeDecimalInput(val: string): string {
  const cleaned = val.replace(/[^0-9.]/g, '');
  const dotIdx = cleaned.indexOf('.');
  if (dotIdx === -1) return cleaned;
  return `${cleaned.slice(0, dotIdx + 1)}${cleaned.slice(dotIdx + 1).replace(/\./g, '')}`;
}

function getDefaultMealCategory(): 'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks' {
  const hour = new Date().getHours();
  if (hour < 11) return 'Breakfast';
  if (hour < 15) return 'Lunch';
  if (hour < 18) return 'Snacks';
  return 'Dinner';
}

function getMealEmoji(name: string, category?: string): string {
  const n = (name || '').toLowerCase();

  if (n.includes('watermelon') || n.includes('西瓜')) return '🍉';
  if (n.includes('banana') || n.includes('pisang') || n.includes('香蕉')) return '🍌';
  if (n.includes('grape') || n.includes('葡萄') || n.includes('提子')) return '🍇';
  if (n.includes('orange') || n.includes('tangerine') || n.includes('mandarin') || n.includes('橙')) return '🍊';
  if (n.includes('mango') || n.includes('芒果')) return '🥭';
  if (n.includes('pineapple') || n.includes('黄梨') || n.includes('凤梨') || n.includes('菠萝')) return '🍍';
  if (n.includes('strawberry') || n.includes('草莓')) return '🍓';
  if (n.includes('blueberry') || n.includes('蓝莓')) return '🫐';
  if (n.includes('kiwi') || n.includes('奇异果') || n.includes('猕猴桃')) return '🥝';
  if (n.includes('pear') || n.includes('梨')) return '🍐';
  if (n.includes('avocado') || n.includes('牛油果')) return '🥑';
  if (
    n.includes('melon') ||
    n.includes('honeydew') ||
    n.includes('蜜瓜') ||
    n.includes('papaya') ||
    n.includes('木瓜') ||
    n.includes('dragon fruit') ||
    n.includes('火龙果') ||
    n.includes('guava') ||
    n.includes('番石榴') ||
    n.includes('durian') ||
    n.includes('榴莲') ||
    n.includes('rambutan') ||
    n.includes('红毛丹') ||
    n.includes('mangosteen') ||
    n.includes('山竹') ||
    n.includes('lychee') ||
    n.includes('荔枝')
  ) {
    return '🍈';
  }
  if (n.includes('apple') || n.includes('苹果') || n.includes('fruit') || n.includes('berry')) return '🍎';

  if (
    n.includes('boba') ||
    n.includes('bubble') ||
    n.includes('珍珠奶茶') ||
    n.includes('milk tea') ||
    n.includes('teh tarik') ||
    n.includes('拉茶')
  ) {
    return '🧋';
  }
  if (
    n.includes('coffee') ||
    n.includes('kopi') ||
    n.includes('latte') ||
    n.includes('espresso') ||
    n.includes('cappuccino') ||
    n.includes('americano') ||
    n.includes('nescafe') ||
    n.includes('咖啡') ||
    n.includes('美式')
  ) {
    return '☕';
  }
  if (
    n.includes('milo') ||
    n.includes('美禄') ||
    n.includes('matcha') ||
    n.includes('抹茶') ||
    n.includes('green tea') ||
    n.includes('chrysanthemum') ||
    n.includes('pokka') ||
    n.includes('soy') ||
    n.includes('豆浆') ||
    n.includes('teh') ||
    n.includes('tea') ||
    n.includes('茶')
  ) {
    return '🍵';
  }
  if (
    n.includes('coca-cola') ||
    n.includes('coca cola') ||
    n.includes('coke') ||
    n.includes('可乐') ||
    n.includes('fanta') ||
    n.includes('sprite') ||
    n.includes('pepsi') ||
    n.includes('100plus') ||
    n.includes('100-plus') ||
    n.includes('100号') ||
    n.includes('soda') ||
    n.includes('juice') ||
    n.includes('smoothie') ||
    n.includes('water') ||
    n.includes('drink')
  ) {
    return '🥤';
  }

  if (
    n.includes('siew mai') ||
    n.includes('har gow') ||
    n.includes('dumpling') ||
    n.includes('gyoza') ||
    n.includes('wantan') ||
    n.includes('wonton') ||
    n.includes('烧卖') ||
    n.includes('虾饺') ||
    n.includes('水饺') ||
    n.includes('karipap') ||
    n.includes('curry puff') ||
    n.includes('咖喱角')
  ) {
    return '🥟';
  }
  if (n.includes('char siu bao') || n.includes('bao') || n.includes('pau') || n.includes('叉烧包') || n.includes('包')) {
    return '🥯';
  }
  if (n.includes('egg tart') || n.includes('蛋挞') || n.includes('pie')) return '🥧';
  if (
    n.includes('roti') ||
    n.includes('canai') ||
    n.includes('prata') ||
    n.includes('tosai') ||
    n.includes('thosai') ||
    n.includes('naan') ||
    n.includes('chapati') ||
    n.includes('煎饼') ||
    n.includes('apam balik')
  ) {
    return '🥞';
  }
  if (n.includes('croissant')) return '🥐';
  if (n.includes('sandwich') || n.includes('subway') || n.includes('wrap') || n.includes('toast')) return '🥪';
  if (n.includes('bread') || n.includes('gardenia') || n.includes('bun')) return '🍞';

  if (
    n.includes('oat crunch') ||
    n.includes('lexus') ||
    n.includes('oreo') ||
    n.includes('tam-tam') ||
    n.includes('tamtam') ||
    n.includes('cookie') ||
    n.includes('biscuit') ||
    n.includes('cracker')
  ) {
    return '🍪';
  }
  if (n.includes('kitkat') || n.includes('chocolate') || n.includes('wafer')) return '🍫';
  if (n.includes('super ring') || n.includes('twisties') || n.includes('pretzel')) return '🥨';
  if (n.includes('fries') || n.includes('薯条')) return '🍟';
  if (n.includes('donut') || n.includes('pisang goreng')) return '🍩';
  if (n.includes('cake') || n.includes('dessert') || n.includes('pastry')) return '🍰';
  if (n.includes('snack') || n.includes('chips') || n.includes('popcorn')) return '🍿';

  if (n.includes('pizza') || n.includes('披萨')) return '🍕';
  if (n.includes('burger') || n.includes('汉堡')) return '🍔';
  if (n.includes('sushi')) return '🍣';
  if (n.includes('taco') || n.includes('burrito')) return '🌮';
  if (n.includes('nasi') || n.includes('rice') || n.includes('biryani') || n.includes('饭')) return '🍛';
  if (n.includes('chicken') || n.includes('ayam') || n.includes('poultry') || n.includes('鸡')) return '🍗';
  if (n.includes('satay') || n.includes('沙爹')) return '🍢';
  if (n.includes('meat') || n.includes('beef') || n.includes('steak') || n.includes('rendang') || n.includes('肉骨茶')) return '🥩';
  if (n.includes('fish') || n.includes('salmon') || n.includes('tuna') || n.includes('ikan') || n.includes('seafood') || n.includes('鱼')) return '🐟';
  if (n.includes('noodle') || n.includes('ramen') || n.includes('mee') || n.includes('pasta') || n.includes('spaghetti') || n.includes('面') || n.includes('粿条')) return '🍜';
  if (n.includes('soup') || n.includes('oden') || n.includes('stew') || n.includes('broth') || n.includes('yong tau foo') || n.includes('酿豆腐') || n.includes('汤')) return '🍲';
  if (n.includes('salad') || n.includes('veggie') || n.includes('sayur') || n.includes('bowl') || n.includes('沙拉')) return '🥗';
  if (n.includes('egg') || n.includes('telur') || n.includes('omelet') || n.includes('蛋')) return '🍳';
  if (n.includes('oat') || n.includes('cereal') || n.includes('porridge') || n.includes('bubur') || n.includes('yogurt') || n.includes('酸奶') || n.includes('燕麦')) return '🥣';

  const cat = (category || '').toLowerCase();
  if (cat.includes('beverage') || cat.includes('drink')) return '🥤';
  if (cat.includes('fruit')) return '🍎';
  if (cat.includes('noodle')) return '🍜';
  if (cat.includes('rice')) return '🍛';
  if (cat.includes('dim sum')) return '🥟';
  if (cat.includes('snack') || cat.includes('bakery') || cat.includes('dairy')) return '🍪';

  switch (category) {
    case 'Breakfast': return '🍳';
    case 'Lunch': return '🍱';
    case 'Dinner': return '🍽️';
    case 'Snacks': return '🍎';
    default: return '🍽️';
  }
}

function buildRealWeightSparkline(logs: WeightLogItem[], width = 120, height = 40): string {
  const values = logs
    .map((entry) => Number(entry.weightKg))
    .filter((v) => Number.isFinite(v) && v > 0);

  if (values.length < 2) {
    const midY = height / 2;
    return `M 4 ${midY} L ${width - 4} ${midY}`;
  }

  const min = Math.min(...values);
  const max = Math.max(...values);
  const padX = 4;
  const padY = 6;
  const usableW = width - padX * 2;
  const usableH = height - padY * 2;

  const pts = values.map((val, idx) => {
    const x = padX + (idx / (values.length - 1)) * usableW;
    const norm = max === min ? 0.5 : (max - val) / (max - min);
    const y = padY + norm * usableH;
    return { x, y };
  });

  return pts.reduce((acc, pt, i, arr) => {
    if (i === 0) return `M ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
    const prev = arr[i - 1];
    const cx = ((prev.x + pt.x) / 2).toFixed(1);
    return `${acc} C ${cx} ${prev.y.toFixed(1)}, ${cx} ${pt.y.toFixed(1)}, ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
  }, '');
}

/**
 * Animated Athlete Lifting Dumbbells SVG for Workout Card
 */
function AnimatedWorkoutIcon({ active }: { active: boolean }) {
  const dur = active ? '0.85s' : '1.45s';
  return (
    <View
      style={{
        width: 34,
        height: 34,
        borderRadius: 12,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#FECDD3',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <svg
        width="26"
        height="26"
        viewBox="0 0 28 28"
        fill="none"
        style={{ overflow: 'visible' }}
      >
        <g className="cs-workout-spark" style={{ animationDuration: dur }}>
          <line x1="14" y1="1.8" x2="14" y2="4" stroke="#E11D48" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="10.2" y1="3.2" x2="11.5" y2="4.9" stroke="#FB7185" strokeWidth="1.4" strokeLinecap="round" />
          <line x1="17.8" y1="3.2" x2="16.5" y2="4.9" stroke="#FB7185" strokeWidth="1.4" strokeLinecap="round" />
        </g>

        <g className="cs-workout-torso" style={{ animationDuration: dur }}>
          <circle cx="14" cy="14" r="2.3" fill="#7F1D1D" />
          <path d="M10.2 18.2 C10.2 16.5, 17.8 16.5, 17.8 18.2 L17.1 24.5 L10.9 24.5 Z" fill="#9F1239" />
          <path d="M10.4 18 L6.2 15.5" stroke="#9F1239" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M17.6 18 L21.8 15.5" stroke="#9F1239" strokeWidth="2.1" strokeLinecap="round" />
        </g>

        <g className="cs-workout-arm" style={{ transformOrigin: '6.2px 15.5px', animationDuration: dur }}>
          <line x1="6.2" y1="15.5" x2="6.2" y2="9.5" stroke="#7F1D1D" strokeWidth="2.1" strokeLinecap="round" />
        </g>
        <g className="cs-workout-arm" style={{ transformOrigin: '21.8px 15.5px', animationDuration: dur }}>
          <line x1="21.8" y1="15.5" x2="21.8" y2="9.5" stroke="#7F1D1D" strokeWidth="2.1" strokeLinecap="round" />
        </g>

        <g className="cs-workout-lift" style={{ animationDuration: dur }}>
          <line x1="2.9" y1="9.5" x2="9.5" y2="9.5" stroke="#5C362C" strokeWidth="1.8" strokeLinecap="round" />
          <rect x="2.1" y="7.1" width="1.9" height="4.8" rx="0.8" fill="#E11D48" />
          <rect x="8.4" y="7.1" width="1.9" height="4.8" rx="0.8" fill="#E11D48" />
          <line x1="18.5" y1="9.5" x2="25.1" y2="9.5" stroke="#5C362C" strokeWidth="1.8" strokeLinecap="round" />
          <rect x="17.7" y="7.1" width="1.9" height="4.8" rx="0.8" fill="#E11D48" />
          <rect x="24" y="7.1" width="1.9" height="4.8" rx="0.8" fill="#E11D48" />
        </g>
      </svg>
    </View>
  );
}

export default function HomeScreen({ onNavigate }: HomeScreenProps) {
  const { width } = useWindowDimensions();
  const isCompactPhone = width < 380;

  const {
    userName,
    streakDays,
    snapPoints,
    consumedKcal,
    burnedKcal,
    calorieGoal,
    proteinGoal,
    carbsGoal,
    fatGoal,
    proteinGrams,
    carbsGrams,
    fatsGrams,
    currentWeight,
    targetWeight,
    weightHistory = [],
    waterMl,
    stepsCount,
    workoutMins,
    workoutLabel: contextWorkoutLabel,
    todayMeals,
    addWater,
    addSteps,
    logWeight,
    logWorkout,
    logMeal,
    updateMeal,
    deleteMeal,
    showToast,
    avatarUrl,
    preferences,
  } = useApp();

  // Member 5 · Android app: keep today's steps in sync with Health Connect (no-op in browser/iPhone)
  useAutoSteps(stepsCount, addSteps);
  // SCRUM-73: open the targets editor straight from the calorie card
  const [showTargetsModal, setShowTargetsModal] = useState(false);

  // Scrum-78: open EditMealModal directly on tap-Edit instead of rerouting to Scan
  const [modalMeal, setModalMeal] = useState<MealItem | null>(null);

  // Member 5 · SCRUM-16: shared by the "Log again" row and the ☆ on each logged meal
  const quick = useQuickRelog(todayMeals as any);

  const [workoutLabel, setWorkoutLabel] = useState<string>(contextWorkoutLabel || 'Afternoon strength');

  useEffect(() => {
    if (contextWorkoutLabel) {
      setWorkoutLabel(contextWorkoutLabel);
    }
  }, [contextWorkoutLabel]);

  // Weight Modal State
  const [showWeightModal, setShowWeightModal] = useState(false);
  const [weightInputKg, setWeightInputKg] = useState('');
  const [weightInputNote, setWeightInputNote] = useState('');

  // Steps Modal State
  const [showStepsModal, setShowStepsModal] = useState(false);
  const [stepsInput, setStepsInput] = useState('1500');

  // Workout Modal State
  const [showWorkoutModal, setShowWorkoutModal] = useState(false);
  const [workoutInputMins, setWorkoutInputMins] = useState('30');
  const [workoutInputKcal, setWorkoutInputKcal] = useState(() =>
    String(estimateWorkoutCalories(30, 'Afternoon strength', currentWeight))
  );
  const [workoutInputLabel, setWorkoutInputLabel] = useState('Afternoon strength');
  const [kcalManuallyEdited, setKcalManuallyEdited] = useState(false);

  const handleOpenWeightModal = () => {
    setWeightInputKg(currentWeight ? Number(currentWeight).toFixed(1) : '');
    setWeightInputNote('');
    setShowWeightModal(true);
  };

  const handleSaveWeight = async () => {
    const parsed = parseFloat(weightInputKg);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      showToast('Please enter a valid weight in kg');
      return;
    }
    await logWeight(parsed, weightInputNote);
    setShowWeightModal(false);
  };

  const handleSaveSteps = async () => {
    const added = Math.max(0, parseInt(stepsInput, 10) || 0);
    if (added <= 0) {
      showToast('Please enter steps greater than 0');
      return;
    }
    await addSteps(added);
    setShowStepsModal(false);
  };

  const handleOpenWorkoutModal = () => {
    const defaultMins = 30;
    const defaultLabel = 'Afternoon strength';
    setKcalManuallyEdited(false);
    setWorkoutInputLabel(defaultLabel);
    setWorkoutInputMins(String(defaultMins));
    setWorkoutInputKcal(String(estimateWorkoutCalories(defaultMins, defaultLabel, currentWeight)));
    setShowWorkoutModal(true);
  };

  const handleWorkoutMinutesChange = (val: string) => {
    setWorkoutInputMins(val);
    if (!kcalManuallyEdited) {
      const mins = Math.max(0, parseInt(val, 10) || 0);
      setWorkoutInputKcal(String(estimateWorkoutCalories(mins, workoutInputLabel, currentWeight)));
    }
  };

  const handleWorkoutLabelChange = (val: string) => {
    setWorkoutInputLabel(val);
    if (!kcalManuallyEdited) {
      const mins = Math.max(0, parseInt(workoutInputMins, 10) || 0);
      setWorkoutInputKcal(String(estimateWorkoutCalories(mins, val, currentWeight)));
    }
  };

  const handleSaveWorkout = async () => {
    const mins = Math.max(0, parseInt(workoutInputMins, 10) || 0);
    const label = workoutInputLabel.trim() || 'Campus workout';
    const kcal = kcalManuallyEdited
      ? Math.max(0, parseInt(workoutInputKcal, 10) || 0)
      : estimateWorkoutCalories(mins, label, currentWeight);

    if (mins <= 0 && kcal <= 0) {
      showToast('Enter workout minutes or calories burned');
      return;
    }

    setWorkoutLabel(label);
    await logWorkout(mins, kcal, label);
    setKcalManuallyEdited(false);
    setShowWorkoutModal(false);
  };

  // Quick Add Meal Modal State
  const [showAddMealModal, setShowAddMealModal] = useState(false);
  const [mealName, setMealName] = useState('');
  const [mealCategory, setMealCategory] = useState<'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks'>(getDefaultMealCategory);
  const [mealKcal, setMealKcal] = useState('');
  const [mealProtein, setMealProtein] = useState('');
  const [mealCarbs, setMealCarbs] = useState('');
  const [mealFat, setMealFat] = useState('');
  const [mealImageUrl, setMealImageUrl] = useState<string | undefined>(undefined);
  const [manualFoodError, setManualFoodError] = useState<string | null>(null);
  const [nonFoodPopupMessage, setNonFoodPopupMessage] = useState<{ title: string; message: string } | null>(null);
  const [isValidatingFoodAI, setIsValidatingFoodAI] = useState(false);
  const [isEstimatingNutritionAI, setIsEstimatingNutritionAI] = useState(false);
  // "Describe it in words": one sentence about the whole meal, filled in by AI
  const [describeOpen, setDescribeOpen] = useState(false);
  const [describeText, setDescribeText] = useState('');
  const [isDescribing, setIsDescribing] = useState(false);
  const [describedItems, setDescribedItems] = useState<string[]>([]);

  // Base Nutritional Values for Live Recalculation (null until a meal is selected)
  const [baseNutrients, setBaseNutrients] = useState<{
    kcal: number;
    protein: number;
    carbs: number;
    fat: number;
    servingSize: string;
  } | null>(null);
  const [portionMode, setPortionMode] = useState<'fractions' | 'grams'>('fractions');
  const [portionMultiplier, setPortionMultiplier] = useState<number>(1.0);
  const [selectedFraction, setSelectedFraction] = useState<string>('1');
  const [selectedGrams, setSelectedGrams] = useState<number | null>(null);

  // Delete Meal Confirmation State
  const [mealToDelete, setMealToDelete] = useState<MealItem | null>(null);

  // Food Search Dataset & Autocomplete State
  const [localFoods, setLocalFoods] = useState<LocalFood[]>([]);
  const [foodSuggestions, setFoodSuggestions] = useState<LocalFood[]>([]);
  const [isLoadingFoods, setIsLoadingFoods] = useState(false);
  const [foodDatasetError, setFoodDatasetError] = useState<string | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const preventSuggestionsBlurRef = useRef(false);
  const [recentMeals, setRecentMeals] = useState<Array<{
    name: string;
    category: 'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks';
    kcal: number;
    protein: number;
    carbs: number;
    fat: number;
    image?: string;
  }>>(() => {
    try {
      const saved = localStorage.getItem('caloriesnap_recent_meals');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    setIsLoadingFoods(true);
    setFoodDatasetError(null);

    loadLocalFoods()
      .then((foods) => {
        setLocalFoods(foods);
        setIsLoadingFoods(false);
      })
      .catch((err) => {
        setFoodDatasetError(err.message || 'Dataset file not found or failed to parse');
        setIsLoadingFoods(false);
      });
  }, []);

  const recalculateFromBase = (mult: number) => {
    const safeMult = Math.max(0.01, mult);
    setPortionMultiplier(safeMult);
    if (!baseNutrients) return;

    const newKcal = Math.round(baseNutrients.kcal * safeMult);
    const newProtein = Math.round(baseNutrients.protein * safeMult * 10) / 10;
    const newCarbs = Math.round(baseNutrients.carbs * safeMult * 10) / 10;
    const newFat = Math.round(baseNutrients.fat * safeMult * 10) / 10;

    setMealKcal(newKcal.toString());
    setMealProtein(newProtein.toString());
    setMealCarbs(newCarbs.toString());
    setMealFat(newFat.toString());
  };

  const handleSelectFraction = (fractionLabel: string, mult: number) => {
    setSelectedFraction(fractionLabel);
    setSelectedGrams(null);
    recalculateFromBase(mult);
  };

  const handleSelectGrams = (grams: number) => {
    setSelectedGrams(grams);
    setSelectedFraction('');
    const mult = grams / 100;
    recalculateFromBase(mult);
  };

  const portionDisplayLabel =
    portionMode === 'fractions'
      ? `${selectedFraction || '1'} serving (${Math.round(portionMultiplier * 100) / 100}x)`
      : `${selectedGrams || 100}g (${Math.round(portionMultiplier * 100) / 100}x)`;

  const handleMealNameChange = (text: string) => {
    setMealName(text);
    if (baseNutrients || !text.trim()) {
      setMealKcal('');
      setMealProtein('');
      setMealCarbs('');
      setMealFat('');
      setPortionMultiplier(1.0);
      setSelectedFraction('1');
      setSelectedGrams(null);
    }
    setMealImageUrl(undefined);
    setBaseNutrients(null);
    if (!text.trim()) {
      setFoodSuggestions([]);
      setShowSuggestions(false);
      setManualFoodError(null);
      return;
    }
    const validation = validateManualFoodName(text, localFoods);
    setManualFoodError(validation.valid ? null : validation.reason || null);
    const filtered = searchLocalFoods(localFoods, text);
    setFoodSuggestions(filtered);
    setShowSuggestions(true);
  };

  const handleSelectFood = (food: LocalFood) => {
    preventSuggestionsBlurRef.current = false;
    setMealName(food.name);
    setManualFoodError(null);
    setMealImageUrl(food.image_url || resolveFoodImageUrl(food.name, food.category) || undefined);
    const base = {
      kcal: food.calories || 0,
      protein: food.protein_g || 0,
      carbs: food.carbs_g || 0,
      fat: food.fat_g || 0,
      servingSize: food.serving_size || '1 serving',
    };
    setBaseNutrients(base);

    const mult = portionMultiplier || 1.0;
    setMealKcal(Math.round(base.kcal * mult).toString());
    setMealProtein((Math.round(base.protein * mult * 10) / 10).toString());
    setMealCarbs((Math.round(base.carbs * mult * 10) / 10).toString());
    setMealFat((Math.round(base.fat * mult * 10) / 10).toString());
    setShowSuggestions(false);
  };

  const displayWorkoutMins = Math.max(0, Number(workoutMins) || 0);
  const displayBurnedKcal = Math.max(0, Number(burnedKcal) || 0);

  const safeGoal = Math.max(1, Number(calorieGoal) || 2000);
  const safeConsumed = Math.max(0, Number(consumedKcal) || 0);
  const safeBurned = Math.max(0, displayBurnedKcal);
  // Calories burned add to today's budget, so %, ring and "left" all use the same number
  const dailyBudget = safeGoal + safeBurned;
  const remainingKcal = Math.max(0, Math.round(dailyBudget - safeConsumed));
  const overKcal = Math.max(0, Math.round(safeConsumed - dailyBudget));
  const progressPct = Math.round((safeConsumed / dailyBudget) * 100);

  const safeCurrentWeight = Number(currentWeight) || 0;
  const safeTargetWeight = Number(targetWeight) || 0;
  const realWeightSeries: WeightLogItem[] =
    Array.isArray(weightHistory) && weightHistory.length > 0
      ? weightHistory
      : safeCurrentWeight > 0
        ? [{ id: 'current-only', weightKg: safeCurrentWeight, recordedAt: new Date().toISOString() }]
        : [];
  const hasMultipleWeightPoints = realWeightSeries.length >= 2;
  const weightSparkPath = buildRealWeightSparkline(realWeightSeries);

  const todayFormatted = new Date().toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const handleEstimateNutritionAI = async () => {
    if (isEstimatingNutritionAI) return;
    if (!mealName.trim()) {
      const msg = 'Meal Name (*) must not be empty before estimating nutrition.';
      setNonFoodPopupMessage({ title: 'Required Field Empty', message: msg });
      showToast(`${msg}`);
      return;
    }

    setIsEstimatingNutritionAI(true);
    try {
      const res = await estimateFoodNutritionWithAI(mealName, localFoods);
      if (!res.valid) {
        const msg = res.reason || `"${mealName.trim()}" is not a food or drink.`;
        if (res.isUnavailable) {
          setNonFoodPopupMessage({ title: 'AI Estimator Unavailable', message: msg });
          showToast(`${msg}`);
        } else {
          setManualFoodError(msg);
          setNonFoodPopupMessage({ title: 'There is no such food', message: msg });
          showToast(`${msg}`);
        }
        return;
      }
      if (res.nutrition) {
        const base = {
          kcal: res.nutrition.calories,
          protein: res.nutrition.protein_g,
          carbs: res.nutrition.carbs_g,
          fat: res.nutrition.fat_g,
          servingSize: res.nutrition.serving_size,
        };
        setBaseNutrients(base);
        const mult = portionMultiplier || 1.0;
        setMealKcal(Math.round(base.kcal * mult).toString());
        setMealProtein((Math.round(base.protein * mult * 10) / 10).toString());
        setMealCarbs((Math.round(base.carbs * mult * 10) / 10).toString());
        setMealFat((Math.round(base.fat * mult * 10) / 10).toString());
        setManualFoodError(null);
        setShowSuggestions(false);
        showToast(`AI estimated nutrition for "${mealName.trim()}"`);
      }
    } finally {
      setIsEstimatingNutritionAI(false);
    }
  };

  const handleDescribeMeal = async () => {
    if (isDescribing) return;
    setIsDescribing(true);
    try {
      const res = await describeMealWithAI(describeText);
      if (!res.valid || !res.nutrition) {
        const msg = res.reason || 'Could not read that description.';
        setNonFoodPopupMessage({ title: res.isUnavailable ? 'AI unavailable' : 'Could not read that', message: msg });
        return;
      }
      const n = res.nutrition;
      setMealName(res.name || describeText.trim());
      setBaseNutrients({ kcal: n.calories, protein: n.protein_g, carbs: n.carbs_g, fat: n.fat_g, servingSize: 'as described' });
      setPortionMultiplier(1.0);
      setSelectedFraction('1');
      setSelectedGrams(null);
      setMealKcal(String(n.calories));
      setMealProtein(String(n.protein_g));
      setMealCarbs(String(n.carbs_g));
      setMealFat(String(n.fat_g));
      setDescribedItems(res.items || []);
      setManualFoodError(null);
      setShowSuggestions(false);
      showToast(`Filled in ${n.calories} kcal from your description`);
    } finally {
      setIsDescribing(false);
    }
  };

  const handleQuickAddMeal = async () => {
    if (isValidatingFoodAI || isEstimatingNutritionAI) return;

    if (!mealName.trim()) {
      const msg = 'Meal Name (*) must not be empty. Please enter a food or drink name.';
      setNonFoodPopupMessage({ title: 'Required Field Empty', message: msg });
      showToast(`${msg}`);
      return;
    }

    const hasManualKcal = mealKcal.trim() !== '';
    let finalKcal = hasManualKcal ? Number(mealKcal) : 0;
    let finalProtein = parseFloat(mealProtein) || 0;
    let finalCarbs = parseFloat(mealCarbs) || 0;
    let finalFat = parseFloat(mealFat) || 0;

    const macroValues = [mealProtein, mealCarbs, mealFat].map((v) => (v.trim() === '' ? 0 : Number(v)));
    if (macroValues.some((v) => !Number.isFinite(v) || v < 0 || v > 500)) {
      const msg = 'Protein, carbs and fat must each be between 0 and 500 g.';
      setNonFoodPopupMessage({ title: 'Invalid Macro Value', message: msg });
      showToast(`${msg}`);
      return;
    }

    if (hasManualKcal) {
      if (!Number.isFinite(finalKcal) || finalKcal < 0) {
        const msg = 'Calories must be 0 or more kcal.';
        setNonFoodPopupMessage({ title: 'Invalid Calories', message: msg });
        showToast(`${msg}`);
        return;
      }
      if (finalKcal > 5000) {
        const msg = 'A single meal cannot exceed 5,000 kcal. Please double-check your calorie entry.';
        setNonFoodPopupMessage({ title: 'Calorie Value Too High', message: msg });
        showToast(`${msg}`);
        return;
      }
    }

    setIsValidatingFoodAI(true);
    try {
      if (!hasManualKcal) {
        const est = await estimateFoodNutritionWithAI(mealName, localFoods);
        if (!est.valid) {
          const macroKcal = Math.round(finalProtein * 4 + finalCarbs * 4 + finalFat * 9);
          if (est.isUnavailable && (finalProtein > 0 || finalCarbs > 0 || finalFat > 0)) {
            finalKcal = macroKcal;
            showToast(`Calculated ${finalKcal} kcal from macros`);
          } else {
            const msg = est.reason || `"${mealName.trim()}" is not a food or drink.`;
            if (est.isUnavailable) {
              setNonFoodPopupMessage({ title: 'AI Estimator Unavailable', message: msg });
              showToast(`${msg}`);
            } else {
              setManualFoodError(msg);
              setNonFoodPopupMessage({ title: 'There is no such food', message: msg });
              showToast(`${msg}`);
            }
            return;
          }
        } else if (est.nutrition) {
          const mult = portionMultiplier || 1.0;
          finalKcal = Math.round(est.nutrition.calories * mult);
          if (!mealProtein.trim()) finalProtein = Math.round(est.nutrition.protein_g * mult * 10) / 10;
          if (!mealCarbs.trim()) finalCarbs = Math.round(est.nutrition.carbs_g * mult * 10) / 10;
          if (!mealFat.trim()) finalFat = Math.round(est.nutrition.fat_g * mult * 10) / 10;
        }
      } else {
        const foodValidation = await validateFoodNameWithAI(mealName, localFoods);
        if (!foodValidation.valid) {
          const msg = foodValidation.reason || `"${mealName.trim()}" is not a food or drink.`;
          setManualFoodError(msg);
          setNonFoodPopupMessage({ title: 'There is no such food', message: msg });
          showToast(`${msg}`);
          return;
        }
      }
    } finally {
      setIsValidatingFoodAI(false);
    }

    const resolvedImg = mealImageUrl || resolveFoodImageUrl(mealName.trim(), mealCategory) || undefined;

    await logMeal({
      name: mealName.trim(),
      category: mealCategory,
      meta: `${mealCategory} · ${portionDisplayLabel} · Logged`,
      kcal: Math.round(finalKcal),
      protein: finalProtein,
      carbs: finalCarbs,
      fat: finalFat,
      image: resolvedImg,
      imageUrl: resolvedImg,
      photo_url: null,
      photoUrl: null,
      portionMultiplier: Math.round((portionMultiplier || 1) * 100) / 100,
    });

    setRecentMeals((prev) => {
      const entry = {
        name: mealName.trim(),
        category: mealCategory,
        kcal: Math.round(finalKcal),
        protein: finalProtein,
        carbs: finalCarbs,
        fat: finalFat,
        image: resolvedImg,
      };
      const updated = [entry, ...prev.filter((r) => r.name.toLowerCase() !== entry.name.toLowerCase())].slice(0, 5);
      try {
        localStorage.setItem('caloriesnap_recent_meals', JSON.stringify(updated));
      } catch { }
      return updated;
    });

    setShowAddMealModal(false);
    resetManualEntryForm();
  };

  function resetManualEntryForm() {
    setMealName('');
    setMealKcal('');
    setMealProtein('');
    setMealCarbs('');
    setMealFat('');
    setMealImageUrl(undefined);
    setBaseNutrients(null);
    setPortionMultiplier(1.0);
    setSelectedFraction('1');
    setSelectedGrams(null);
    setManualFoodError(null);
    setFoodSuggestions([]);
    setShowSuggestions(false);
    setDescribeText('');
    setDescribedItems([]);
    setDescribeOpen(false);
  }

  return (
    <Screen
      tab="Home"
      onSelectTab={onNavigate}
      hideTabBar={showAddMealModal || showWorkoutModal || showWeightModal || showStepsModal || showTargetsModal || !!mealToDelete || !!modalMeal}
    >
      {/* Top Header */}
      <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <Row style={{ alignItems: 'center', flex: 1, minWidth: 0, marginRight: 8 }}>
          <Pressable onPress={() => onNavigate('Profile')} accessibilityLabel="Open profile">
            <Avatar size={46} label={userName.charAt(0)} uri={avatarUrl} />
          </Pressable>
          <View style={{ marginLeft: 12, flex: 1, minWidth: 0 }}>
            <Txt s={12} color={c.mute}>{todayFormatted}</Txt>
            <Txt s={20} w="800" numberOfLines={1}>Hello, {userName.split(' ')[0]}!</Txt>
          </View>
        </Row>
        <Row style={{ gap: 8, flexShrink: 0 }}>
          <IconBox
            label="cal"
            onPress={() => onNavigate('Trend · Calendar')}
          />
          <IconBox
            label="bell"
            onPress={() => showToast('Daily reminder: Snap your dinner by 8 PM to keep your streak!')}
          />
        </Row>
      </Row>

      {/* Streak & SnapPoints Pill Row */}
      <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Row style={{ gap: 8, flexShrink: 0 }}>
          <Pill active bg={c.yellow} icon="flame" onPress={() => onNavigate('Rewards')}>
            {streakDays}-day streak
          </Pill>
          <Pill bg={c.blue} icon="gift" onPress={() => onNavigate('Rewards')}>
            {snapPoints.toLocaleString()} SnapPoints
          </Pill>
        </Row>
      </Row>

      {/* This week at a glance: tap an earlier day to see what was eaten */}
      <WeekStrip todayKcal={safeConsumed} calorieGoal={safeGoal} refreshKey={todayMeals.length} />

      {/* Main Calorie Budget Ring Card */}
      <Card bg={c.blue} style={{ alignItems: 'center', paddingVertical: 20, marginBottom: 16 }}>
        <Row style={{ alignSelf: 'stretch', justifyContent: 'space-between', alignItems: 'center' }}>
          <View>
            <Txt s={12} color="#40718A" w="700">Daily calorie budget</Txt>
            <Txt s={18} w="800">{progressPct}% of budget</Txt>
            <Pressable onPress={() => setShowTargetsModal(true)} accessibilityRole="button" accessibilityLabel="Edit daily target" style={{ minHeight: 36, justifyContent: 'center', alignSelf: 'flex-start' }}>
              <Txt s={13} w="700" color="#0369A1">Edit target ›</Txt>
            </Pressable>
          </View>
          <Pressable
            onPress={() => onNavigate('Scan')}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              backgroundColor: '#fff',
              minHeight: 38,
              paddingHorizontal: 14,
              borderRadius: 999,
              boxShadow: '0 2px 6px rgba(0,0,0,0.06)',
            }}
          >
            <Icon name="camera" size={16} color={c.ink} />
            <Txt s={12} w="700">Snap Meal</Txt>
          </Pressable>
        </Row>

        <View style={{ marginVertical: 20, alignItems: 'center', justifyContent: 'center' }}>
          <TwoToneCalorieRing
            size={190}
            strokeWidth={14}
            consumed={safeConsumed}
            goal={dailyBudget}
            trackColor="#E0F2FE"
            progressColor="#0284C7"
          >
            <View style={{ alignItems: 'center' }}>
              <Txt s={38} w="800">{safeConsumed.toLocaleString()}</Txt>
              <Txt s={12} color={c.mute}>/ {dailyBudget.toLocaleString()} kcal</Txt>
              {safeBurned > 0 && (
                <Txt s={10} color={c.mute}>{safeGoal.toLocaleString()} target + {safeBurned} burned</Txt>
              )}
              <View style={{ marginTop: 6, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 8, backgroundColor: overKcal > 0 ? '#FEE2E2' : '#E0F2FE' }}>
                <Txt s={10} w="700" color={overKcal > 0 ? '#B91C1C' : '#0369A1'}>
                  {overKcal > 0
                    ? `${overKcal.toLocaleString()} kcal over`
                    : remainingKcal > 0
                      ? `${remainingKcal.toLocaleString()} kcal left`
                      : 'Right on target'}
                </Txt>
              </View>
            </View>
          </TwoToneCalorieRing>
        </View>

        <Row style={{ alignSelf: 'stretch', justifyContent: 'space-around', paddingTop: 14, borderTopWidth: 1, borderColor: '#C4E4F3' }}>
          <View style={{ alignItems: 'center' }}>
            <Txt s={11} color="#527D93">Consumed</Txt>
            <Txt s={15} w="800">{safeConsumed.toLocaleString()} kcal</Txt>
          </View>
          <View style={{ height: 28, width: 1, backgroundColor: '#C4E4F3' }} />
          <View style={{ alignItems: 'center' }}>
            <Txt s={11} color="#527D93">Burned</Txt>
            <Txt s={15} w="800">{safeBurned.toLocaleString()} kcal</Txt>
          </View>
          <View style={{ height: 28, width: 1, backgroundColor: '#C4E4F3' }} />
          <View style={{ alignItems: 'center' }}>
            <Txt s={11} color="#527D93">{overKcal > 0 ? 'Over' : 'Remaining'}</Txt>
            <Txt s={15} w="800" color={overKcal > 0 ? '#B91C1C' : c.ink}>{(overKcal > 0 ? overKcal : remainingKcal).toLocaleString()} kcal</Txt>
          </View>
        </Row>
      </Card>

      {/* Macronutrient Breakdown */}
      <Card style={{ marginBottom: 16 }}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <Txt s={16} w="800">Macronutrients today</Txt>
          <Txt s={11} color={c.mute}>Target Balance</Txt>
        </Row>

        <View style={{ gap: 12 }}>
          <View>
            <Row style={{ justifyContent: 'space-between', marginBottom: 4 }}>
              <Row style={{ gap: 6 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#3E6B52' }} />
                <Txt s={12} w="700">Protein</Txt>
              </Row>
              <Txt s={12} w="700">{proteinGrams}g <Txt s={11} color={c.mute}>/ {proteinGoal}g</Txt></Txt>
            </Row>
            <View style={{ width: '100%', height: 8, borderRadius: 4, backgroundColor: '#f1f5f9', overflow: 'hidden' }}>
              <View style={{ width: `${Math.min(100, (proteinGrams / Math.max(1, proteinGoal)) * 100)}%`, height: '100%', backgroundColor: '#3E6B52', borderRadius: 4 }} />
            </View>
          </View>

          <View>
            <Row style={{ justifyContent: 'space-between', marginBottom: 4 }}>
              <Row style={{ gap: 6 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#EAB308' }} />
                <Txt s={12} w="700">Carbohydrates</Txt>
              </Row>
              <Txt s={12} w="700">{carbsGrams}g <Txt s={11} color={c.mute}>/ {carbsGoal}g</Txt></Txt>
            </Row>
            <View style={{ width: '100%', height: 8, borderRadius: 4, backgroundColor: '#f1f5f9', overflow: 'hidden' }}>
              <View style={{ width: `${Math.min(100, (carbsGrams / Math.max(1, carbsGoal)) * 100)}%`, height: '100%', backgroundColor: '#EAB308', borderRadius: 4 }} />
            </View>
          </View>

          <View>
            <Row style={{ justifyContent: 'space-between', marginBottom: 4 }}>
              <Row style={{ gap: 6 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#EF4444' }} />
                <Txt s={12} w="700">Healthy Fats</Txt>
              </Row>
              <Txt s={12} w="700">{fatsGrams}g <Txt s={11} color={c.mute}>/ {fatGoal}g</Txt></Txt>
            </Row>
            <View style={{ width: '100%', height: 8, borderRadius: 4, backgroundColor: '#f1f5f9', overflow: 'hidden' }}>
              <View style={{ width: `${Math.min(100, (fatsGrams / Math.max(1, fatGoal)) * 100)}%`, height: '100%', backgroundColor: '#EF4444', borderRadius: 4 }} />
            </View>
          </View>
        </View>
      </Card>

      {/* A Little Everyday Balance (2x2 Grid: Weight, Water, Steps, Workout) */}
      <View style={{ marginBottom: 16 }}>
        <Txt s={18} w="800" color="#1E293B" style={{ marginTop: 8, marginBottom: 12 }}>
          A little everyday balance
        </Txt>

        {/* Row 1: Weight + Water */}
        <Row style={{ gap: 12, marginBottom: 12, alignItems: 'stretch' }}>
          {/* 1. Weight Card */}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Card
              style={{
                flex: 1,
                minWidth: 0,
                padding: isCompactPhone ? 12 : 14,
                justifyContent: 'space-between',
                backgroundColor: '#FAF5FF',
                borderWidth: 1,
                borderColor: '#E9D5FF',
              }}
            >
              <View>
                {/* Header */}
                <Row style={{ alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <AnimatedScaleIcon active={safeCurrentWeight > 0} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt s={14} w="800" color="#581C87">Weight</Txt>
                    <Txt s={11} w="600" color="#7E22CE" numberOfLines={1}>
                      {safeTargetWeight > 0 ? `Target ${safeTargetWeight.toFixed(1)} kg` : 'Set a target'}
                    </Txt>
                  </View>
                </Row>

                {/* Main Stat and Sparkline Ring */}
                <Row style={{ alignItems: 'center', justifyContent: 'space-between', marginTop: 10, gap: 6 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt s={isCompactPhone ? 19 : 22} w="800" color="#3B0764">
                      {safeCurrentWeight > 0 ? safeCurrentWeight.toFixed(1) : '--'}{' '}
                      <Txt s={11} color="#7E22CE">kg</Txt>
                    </Txt>
                    <Txt s={11} color="#7E22CE" w="600" style={{ marginTop: 2, lineHeight: 15 }}>
                      {hasMultipleWeightPoints ? `${realWeightSeries.length} weigh-ins` : 'Log 2+ for curve'}
                    </Txt>
                  </View>

                  <View
                    style={{
                      width: 46,
                      height: 46,
                      borderRadius: 23,
                      backgroundColor: 'rgba(255, 255, 255, 0.75)',
                      borderWidth: 1,
                      borderColor: '#E9D5FF',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <svg
                      viewBox="0 0 120 40"
                      style={{ width: 28, height: 16, overflow: 'visible' }}
                      aria-label="Real weight history sparkline"
                    >
                      <path
                        d={weightSparkPath}
                        className="cs-draw-line"
                        pathLength={1}
                        fill="none"
                        stroke="#9333EA"
                        strokeWidth="4.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      {!hasMultipleWeightPoints && (
                        <circle cx="60" cy="20" r="6" fill="#9333EA" />
                      )}
                    </svg>
                  </View>
                </Row>

                {/* Progress Bar */}
                <View
                  style={{
                    width: '100%',
                    height: 6,
                    backgroundColor: '#E9D5FF',
                    borderRadius: 3,
                    overflow: 'hidden',
                    marginTop: 8,
                    marginBottom: 10,
                  }}
                >
                  <div
                    className="cs-bar-grow"
                    style={{ width: '100%', height: '100%', backgroundColor: '#9333EA', borderRadius: 3 }}
                  />
                </View>
              </View>

              {/* Action Buttons — matched to StepCounterCard */}
              <View style={{ gap: 6 }}>
                <Row style={{ gap: 6 }}>
                  <Pressable
                    onPress={async () => {
                      const base = safeCurrentWeight > 0 ? safeCurrentWeight : 55;
                      const next = Math.max(20, Math.round((base - 0.1) * 10) / 10);
                      await logWeight(next, 'Quick -0.1 kg adjust');
                    }}
                    style={{
                      flex: 1,
                      minHeight: 38,
                      paddingVertical: 7,
                      paddingHorizontal: 4,
                      borderRadius: 10,
                      backgroundColor: '#FFFFFF',
                      borderWidth: 1,
                      borderColor: '#E9D5FF',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer' as any,
                    }}
                  >
                    <Txt s={11} w="700" color="#6B21A8">-0.1 kg</Txt>
                  </Pressable>
                  <Pressable
                    onPress={async () => {
                      const base = safeCurrentWeight > 0 ? safeCurrentWeight : 55;
                      const next = Math.round((base + 0.1) * 10) / 10;
                      await logWeight(next, 'Quick +0.1 kg adjust');
                    }}
                    style={{
                      flex: 1,
                      minHeight: 38,
                      paddingVertical: 7,
                      paddingHorizontal: 4,
                      borderRadius: 10,
                      backgroundColor: '#FFFFFF',
                      borderWidth: 1,
                      borderColor: '#E9D5FF',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer' as any,
                    }}
                  >
                    <Txt s={11} w="700" color="#581C87">+0.1 kg</Txt>
                  </Pressable>
                </Row>

                <Pressable
                  onPress={handleOpenWeightModal}
                  style={{
                    width: '100%',
                    minHeight: 38,
                    paddingVertical: 7,
                    borderRadius: 10,
                    backgroundColor: '#FFFFFF',
                    borderWidth: 1,
                    borderColor: '#E9D5FF',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer' as any,
                  }}
                >
                  <Txt s={11} w="700" color="#581C87">Log Weight ›</Txt>
                </Pressable>
              </View>
            </Card>
          </View>

          {/* 2. Water Card */}
          <View style={{ flex: 1, minWidth: 0 }}>
            <WaterIntakeCard
              waterMl={waterMl}
              targetMl={preferences.waterGoalMl}
              onAddWater={addWater}
            />
          </View>
        </Row>

        {/* Row 2: Steps + Workout */}
        <Row style={{ gap: 12, alignItems: 'stretch' }}>
          {/* 3. Steps Card */}
          <View style={{ flex: 1, minWidth: 0 }}>
            <StepCounterCard
              stepsCount={stepsCount}
              goalSteps={preferences.stepGoal}
              workoutMins={workoutMins}
              burnedKcal={burnedKcal}
              onUpdateSteps={async (newSteps: number) => {
                const current = Number(stepsCount) || 0;
                const diff = newSteps - current;
                if (diff > 0) {
                  await addSteps(diff);
                } else if (newSteps < current) {
                  showToast('ℹ️ Enter a higher step total to add more steps');
                }
              }}
            />
          </View>

          {/* 4. Workout Card */}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Card
              style={{
                flex: 1,
                minWidth: 0,
                padding: isCompactPhone ? 12 : 14,
                justifyContent: 'space-between',
                backgroundColor: '#FCE1D9',
                borderWidth: 1,
                borderColor: '#F6C8BC',
              }}
            >
              <View>
                {/* Header */}
                <Row style={{ alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <AnimatedWorkoutIcon active={displayWorkoutMins > 0 || safeBurned > 0} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt s={14} w="800" color="#5C362C">Workout</Txt>
                    <Txt s={11} w="600" color="#7C4A3D" numberOfLines={1}>Goal 30 mins</Txt>
                  </View>
                </Row>

                {/* Main Stat and Burn Badge */}
                <Row style={{ alignItems: 'center', justifyContent: 'space-between', marginTop: 10, gap: 6 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt s={isCompactPhone ? 19 : 22} w="800" color="#4A251B">
                      {displayWorkoutMins}{' '}
                      <Txt s={11} color="#7C4A3D">mins</Txt>
                    </Txt>
                    <Txt s={11} color="#7C4A3D" w="600" style={{ marginTop: 2, lineHeight: 15 }} numberOfLines={2}>
                      {workoutLabel || 'Afternoon strength'}
                    </Txt>
                  </View>

                  <View
                    style={{
                      width: 46,
                      height: 46,
                      borderRadius: 23,
                      backgroundColor: 'rgba(255,255,255,0.72)',
                      borderWidth: 1,
                      borderColor: '#F3B7A7',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                    accessibilityLabel={`${safeBurned} kcal burned`}
                  >
                    <Txt s={12} w="800" color="#5C362C" style={{ lineHeight: 13 }}>
                      {safeBurned.toLocaleString()}
                    </Txt>
                    <Txt s={11} w="600" color="#7C4A3D" style={{ lineHeight: 12 }}>
                      kcal
                    </Txt>
                  </View>
                </Row>

                {/* Progress Bar */}
                <View
                  style={{
                    width: '100%',
                    height: 6,
                    backgroundColor: '#F5C4B6',
                    borderRadius: 3,
                    overflow: 'hidden',
                    marginTop: 8,
                    marginBottom: 10,
                  }}
                >
                  <View
                    style={{
                      width: `${Math.min(100, Math.max(displayWorkoutMins > 0 ? 15 : 0, (displayWorkoutMins / 45) * 100))}%`,
                      height: '100%',
                      backgroundColor: '#C2593F',
                      borderRadius: 3,
                      transition: 'width 0.55s cubic-bezier(0.22, 1, 0.36, 1)' as any,
                    }}
                  />
                </View>
              </View>

              {/* Action Buttons — matched to StepCounterCard */}
              <View style={{ gap: 6 }}>
                <Row style={{ gap: 6 }}>
                  <Pressable
                    onPress={async () => {
                      const mins = 15;
                      const label = workoutLabel || 'Afternoon strength';
                      const kcal = estimateWorkoutCalories(mins, label, currentWeight);
                      await logWorkout(mins, kcal, label);
                    }}
                    style={{
                      flex: 1,
                      minHeight: 38,
                      paddingVertical: 7,
                      paddingHorizontal: 4,
                      borderRadius: 10,
                      backgroundColor: '#FFFFFF',
                      borderWidth: 1,
                      borderColor: '#F3B7A7',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer' as any,
                    }}
                  >
                    <Txt s={11} w="700" color="#5C362C">+15m</Txt>
                  </Pressable>
                  <Pressable
                    onPress={async () => {
                      const mins = 30;
                      const label = workoutLabel || 'Afternoon strength';
                      const kcal = estimateWorkoutCalories(mins, label, currentWeight);
                      await logWorkout(mins, kcal, label);
                    }}
                    style={{
                      flex: 1,
                      minHeight: 38,
                      paddingVertical: 7,
                      paddingHorizontal: 4,
                      borderRadius: 10,
                      backgroundColor: '#FFFFFF',
                      borderWidth: 1,
                      borderColor: '#F3B7A7',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer' as any,
                    }}
                  >
                    <Txt s={11} w="700" color="#4A251B">+30m</Txt>
                  </Pressable>
                </Row>

                <Pressable
                  onPress={handleOpenWorkoutModal}
                  style={{
                    width: '100%',
                    minHeight: 38,
                    paddingVertical: 7,
                    borderRadius: 10,
                    backgroundColor: '#FFFFFF',
                    borderWidth: 1,
                    borderColor: '#F3B7A7',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer' as any,
                  }}
                >
                  <Txt s={11} w="700" color="#4A251B">Log Session ›</Txt>
                </Pressable>
              </View>
            </Card>
          </View>
        </Row>
      </View>

      {/* Today's Meals Section */}
      <View style={{ marginBottom: 16 }}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginTop: 8, marginBottom: 12 }}>
          <Txt s={18} w="800">Today's Meals</Txt>
          <Txt s={12} color={c.mute}>{todayMeals.length} logged</Txt>
        </Row>

        <Row style={{ gap: 8, marginBottom: 12 }}>
          <Btn
            bg={c.yellow}
            onPress={() => onNavigate('Scan')}
            style={{ flex: 1, height: 42, borderRadius: 12 }}
          >
            <Row style={{ gap: 6, justifyContent: 'center' }}>
              <Icon name="camera" size={16} color={c.ink} />
              <Txt s={13} w="700">AI Camera Snap</Txt>
            </Row>
          </Btn>
          <Btn
            bg={c.card}
            onPress={() => {
              setMealCategory(getDefaultMealCategory());
              setShowAddMealModal(true);
            }}
            style={{ flex: 1, height: 42, borderRadius: 12, borderWidth: 1, borderColor: c.line }}
          >
            <Row style={{ gap: 6, justifyContent: 'center' }}>
              <Icon name="plus" size={14} color={c.ink} />
              <Txt s={13} w="700">Manual Entry</Txt>
            </Row>
          </Btn>
        </Row>

        {/* Member 5 · SCRUM-16 one-tap re-log from recent foods & favourites */}
        <QuickRelog quick={quick} />

        {todayMeals && todayMeals.length > 0 && (
          <Txt s={13} w="800" style={{ marginBottom: 8 }}>Logged today</Txt>
        )}

        {todayMeals && todayMeals.length > 0 ? (
          <View style={{ gap: 10 }}>
            {todayMeals.map((meal: any, idx: number) => (
              <Card key={meal.id || idx} style={{ padding: 14 }}>
                <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <Row style={{ alignItems: 'center', gap: 12, flex: 1 }}>
                    <View
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 14,
                        backgroundColor:
                          meal.category === 'Breakfast'
                            ? '#FFEFA0'
                            : meal.category === 'Lunch'
                              ? '#DDF0D3'
                              : meal.category === 'Dinner'
                                ? '#D8EDF8'
                                : '#FBDAD6',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {(() => {
                        const rawUri = meal.photo_url || meal.photoUrl || meal.imageUrl || meal.image;
                        const hasPhoto = Boolean(rawUri) && !String(rawUri).startsWith('data:image/svg+xml');
                        return hasPhoto ? (
                          <Image
                            source={{ uri: rawUri }}
                            style={{ width: 44, height: 44, borderRadius: 14, objectFit: 'cover' as const }}
                          />
                        ) : (
                          <Txt s={22} style={{ textAlign: 'center', lineHeight: 26 }}>
                            {getMealEmoji(meal.name, meal.category)}
                          </Txt>
                        );
                      })()}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Txt w="700">{meal.name}</Txt>
                      <Txt s={11} color={c.mute}>
                        {meal.meta || meal.category} · P: {meal.protein ?? 0}g · C: {meal.carbs ?? 0}g · F: {meal.fat ?? 0}g
                      </Txt>
                      <HealthinessScale
                        compact
                        meal={{
                          name: meal.name,
                          kcal: Number(meal.kcal) || 0,
                          protein: Number(meal.protein) || 0,
                          carbs: Number(meal.carbs) || 0,
                          fat: Number(meal.fat) || 0,
                        }}
                      />
                    </View>
                  </Row>

                  <Row style={{ alignItems: 'center', gap: 6 }}>
                    <Txt s={15} w="800">{meal.kcal} <Txt s={11} color={c.mute}>kcal</Txt></Txt>
                    <Pressable
                      accessibilityLabel={quick.isFavourite(meal.name) ? `Remove ${meal.name} from favourites` : `Add ${meal.name} to favourites`}
                      onPress={async () => {
                        const res = await quick.toggleFavourite({
                          name: meal.name,
                          category: meal.category,
                          kcal: Number(meal.kcal) || 0,
                          protein: Number(meal.protein) || 0,
                          carbs: Number(meal.carbs) || 0,
                          fat: Number(meal.fat) || 0,
                        });
                        showToast(res.message);
                      }}
                      style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: '#FFF7D6', cursor: 'pointer' }}
                    >
                      <Icon name={quick.isFavourite(meal.name) ? 'starFill' : 'star'} size={16} color={quick.isFavourite(meal.name) ? '#E0A100' : c.mute} />
                    </Pressable>
                    {typeof updateMeal === 'function' && (
                      <Pressable
                        accessibilityLabel={`Edit ${meal.name}`}
                        onPress={() => {
                          setModalMeal(meal);
                        }}
                        style={{
                          width: 36,
                          height: 36,
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderRadius: 10,
                          backgroundColor: '#F3F4F6',
                          cursor: 'pointer',
                        }}
                      >
                        <Icon name="edit" size={15} color={c.ink} />
                      </Pressable>
                    )}
                    {typeof deleteMeal === 'function' && meal.id && (
                      <Pressable
                        accessibilityLabel={`Delete ${meal.name}`}
                        onPress={() => setMealToDelete(meal)}
                        style={{
                          width: 36,
                          height: 36,
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderRadius: 10,
                          backgroundColor: '#FEE2E2',
                          cursor: 'pointer',
                        }}
                      >
                        <Icon name="trash" size={15} color="#DC2626" />
                      </Pressable>
                    )}
                  </Row>
                </Row>
              </Card>
            ))}
          </View>
        ) : (
          <Card style={{ alignItems: 'center', paddingVertical: 32 }}>
            <Icon name="camera" size={32} color={c.mute} />
            <Txt s={15} w="700" style={{ marginTop: 8 }}>No meals logged yet today</Txt>
            <Txt s={12} color={c.mute} style={{ marginTop: 4 }}>Snap your plate or log a meal to start your streak!</Txt>
          </Card>
        )}
      </View>

      {/* Edit Meal Modal (Scrum-78 Past Food Log Photo Saver) */}
      {modalMeal && (
        <EditMealModal
          meal={modalMeal}
          isOpen={Boolean(modalMeal)}
          onClose={() => setModalMeal(null)}
          onSave={async (updatedFields) => {
            const nextPhoto =
              updatedFields.photo_url ??
              updatedFields.photoUrl ??
              updatedFields.imageUrl ??
              updatedFields.image;
            await updateMeal(modalMeal.id, {
              ...updatedFields,
              ...(nextPhoto !== undefined
                ? {
                    photo_url: nextPhoto,
                    photoUrl: nextPhoto,
                    imageUrl: nextPhoto || undefined,
                    image: nextPhoto || undefined,
                  }
                : {}),
            });
            setModalMeal(null);
          }}
        />
      )}

      {/* Delete Meal Confirmation Modal */}
      <DeleteConfirmModal
        meal={mealToDelete}
        isOpen={Boolean(mealToDelete)}
        onClose={() => setMealToDelete(null)}
        onConfirm={async (id) => {
          await deleteMeal(id);
        }}
      />

      {showTargetsModal && <TargetsModal onClose={() => setShowTargetsModal(false)} />}

      {/* Quick Log Weight Modal */}
      {showWeightModal && (
        <ModalOverlay visible>
          <View style={{ width: '100%', maxWidth: 380, backgroundColor: c.card, borderRadius: 24, padding: 22, gap: 14 }}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <Txt s={18} w="800">Log Weight</Txt>
              <Pressable onPress={() => setShowWeightModal(false)} accessibilityLabel="Close" style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', marginRight: -8 }}>
                <Icon name="close" size={20} color={c.mute} />
              </Pressable>
            </Row>

            <View style={{ gap: 6 }}>
              <Txt s={12} color={c.mute}>Current Weight (kg)</Txt>
              <TextInput
                value={weightInputKg}
                onChangeText={setWeightInputKg}
                inputMode="decimal"
                placeholder="e.g. 54.5"
                placeholderTextColor="#94A3B8"
                style={{
                  borderWidth: 1,
                  borderColor: c.line,
                  borderRadius: 12,
                  padding: 10,
                  fontSize: 14,
                  color: '#1E293B',
                }}
              />
            </View>

            <View style={{ gap: 6 }}>
              <Txt s={12} color={c.mute}>Note (optional)</Txt>
              <TextInput
                value={weightInputNote}
                onChangeText={setWeightInputNote}
                placeholder="e.g. Morning weigh-in"
                placeholderTextColor="#94A3B8"
                style={{
                  borderWidth: 1,
                  borderColor: c.line,
                  borderRadius: 12,
                  padding: 10,
                  fontSize: 14,
                  color: '#1E293B',
                }}
              />
            </View>

            <Btn bg={c.yellow} onPress={handleSaveWeight} style={{ marginTop: 4 }}>
              Save Weight Entry
            </Btn>
          </View>
        </ModalOverlay>
      )}

      {/* Quick Log Steps Modal */}
      {showStepsModal && (
        <ModalOverlay visible>
          <View style={{ width: '100%', maxWidth: 380, backgroundColor: c.card, borderRadius: 24, padding: 22, gap: 14 }}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <Txt s={18} w="800">Add Campus Steps</Txt>
              <Pressable onPress={() => setShowStepsModal(false)} accessibilityLabel="Close" style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', marginRight: -8 }}>
                <Icon name="close" size={20} color={c.mute} />
              </Pressable>
            </Row>

            <View style={{ gap: 6 }}>
              <Txt s={12} color={c.mute}>Steps to Add</Txt>
              <TextInput
                value={stepsInput}
                onChangeText={setStepsInput}
                inputMode="numeric"
                placeholder="e.g. 1,500"
                placeholderTextColor="#94A3B8"
                style={{
                  borderWidth: 1,
                  borderColor: c.line,
                  borderRadius: 12,
                  padding: 10,
                  fontSize: 14,
                  color: '#1E293B',
                }}
              />
            </View>

            <Btn bg={c.yellow} onPress={handleSaveSteps} style={{ marginTop: 4 }}>
              Save Steps
            </Btn>
          </View>
        </ModalOverlay>
      )}

      {/* Quick Log Workout Modal */}
      {showWorkoutModal && (
        <ModalOverlay visible>
          <View style={{ width: '100%', maxWidth: 400, backgroundColor: c.card, borderRadius: 24, padding: 22, gap: 12 }}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <Txt s={18} w="800">Log Workout</Txt>
              <Pressable onPress={() => setShowWorkoutModal(false)} accessibilityLabel="Close" style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', marginRight: -8 }}>
                <Icon name="close" size={20} color={c.mute} />
              </Pressable>
            </Row>

            <Row style={{ flexWrap: 'wrap', gap: 6 }}>
              {QUICK_WORKOUT_TYPES.map((type) => {
                const selected = workoutInputLabel === type;
                return (
                  <Pressable
                    key={type}
                    onPress={() => handleWorkoutLabelChange(type)}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderRadius: 999,
                      backgroundColor: selected ? c.yellow : '#F1F5F9',
                    }}
                  >
                    <Txt s={11} w={selected ? '800' : '600'}>{type}</Txt>
                  </Pressable>
                );
              })}
            </Row>

            <View style={{ gap: 6 }}>
              <Txt s={12} color={c.mute}>Workout Type</Txt>
              <TextInput
                value={workoutInputLabel}
                onChangeText={handleWorkoutLabelChange}
                placeholder="e.g. Afternoon strength"
                placeholderTextColor="#94A3B8"
                style={{
                  borderWidth: 1,
                  borderColor: c.line,
                  borderRadius: 12,
                  padding: 10,
                  fontSize: 14,
                  color: '#1E293B',
                }}
              />
            </View>

            <Row style={{ gap: 10 }}>
              <View style={{ flex: 1, gap: 6 }}>
                <Txt s={12} color={c.mute}>Duration (mins)</Txt>
                <TextInput
                  value={workoutInputMins}
                  onChangeText={handleWorkoutMinutesChange}
                  inputMode="numeric"
                  placeholder="e.g. 30"
                  placeholderTextColor="#94A3B8"
                  style={{
                    borderWidth: 1,
                    borderColor: c.line,
                    borderRadius: 12,
                    padding: 10,
                    fontSize: 14,
                    color: '#1E293B',
                  }}
                />
              </View>

              <View style={{ flex: 1, gap: 6 }}>
                <Txt s={12} color={c.mute}>Calories Burned</Txt>
                <TextInput
                  value={workoutInputKcal}
                  onChangeText={(val: string) => {
                    setKcalManuallyEdited(true);
                    setWorkoutInputKcal(val);
                  }}
                  inputMode="numeric"
                  placeholder="e.g. 150"
                  placeholderTextColor="#94A3B8"
                  style={{
                    borderWidth: 1,
                    borderColor: c.line,
                    borderRadius: 12,
                    padding: 10,
                    fontSize: 14,
                    color: '#1E293B',
                  }}
                />
              </View>
            </Row>

            <Btn bg={c.yellow} onPress={handleSaveWorkout} style={{ marginTop: 4 }}>
              Save Workout
            </Btn>
          </View>
        </ModalOverlay>
      )}

      {/* Manual Add Meal Modal */}
      {showAddMealModal && (
        <ModalOverlay visible>
          <View style={{ width: '100%', maxWidth: 420, maxHeight: '90%', backgroundColor: c.card, borderRadius: 24, padding: 22, gap: 14 }}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ flex: 1, marginRight: 10 }}>
                <Txt s={18} w="800">Add Meal Entry</Txt>
                <Txt s={11} color={c.mute}>
                  <Txt s={11} w="700" color="#EF4444">* </Txt>
                  Meal name must not be empty (blank calories auto-fill via AI)
                </Txt>
              </View>
              <Row style={{ alignItems: 'center', gap: 10, flexShrink: 0 }}>
                <Pressable
                  onPress={resetManualEntryForm}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    borderRadius: 999,
                    backgroundColor: c.bg,
                    borderWidth: 1,
                    borderColor: c.line,
                    cursor: 'pointer' as any,
                  }}
                >
                  <Txt s={11} w="700" color={c.mute}>Clear</Txt>
                </Pressable>
                <Pressable onPress={() => { setShowAddMealModal(false); setShowSuggestions(false); setManualFoodError(null); }} accessibilityLabel="Close" style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', marginRight: -8 }}>
                  <Icon name="close" size={20} color={c.mute} />
                </Pressable>
              </Row>
            </Row>

            <ScrollView showsVerticalScrollIndicator={false} nestedScrollEnabled contentContainerStyle={{ gap: 14, paddingBottom: 4 }}>
              {recentMeals.length > 0 && (
                <View style={{ gap: 6 }}>
                  <Txt s={11} w="700" color={c.mute}>Recent Meals</Txt>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <Row style={{ gap: 6 }}>
                      {recentMeals.map((rm) => (
                        <Pressable
                          key={rm.name}
                          onPress={() => {
                            setMealName(rm.name);
                            setMealCategory(rm.category);
                            setMealKcal(String(rm.kcal));
                            setMealProtein(String(rm.protein));
                            setMealCarbs(String(rm.carbs));
                            setMealFat(String(rm.fat));
                            setMealImageUrl(rm.image);
                            setBaseNutrients({
                              kcal: rm.kcal,
                              protein: rm.protein,
                              carbs: rm.carbs,
                              fat: rm.fat,
                              servingSize: '1 serving',
                            });
                            setPortionMultiplier(1.0);
                            setSelectedFraction('1');
                            setSelectedGrams(null);
                            setManualFoodError(null);
                            setShowSuggestions(false);
                          }}
                          style={{
                            backgroundColor: '#F3F4F6',
                            borderRadius: 999,
                            paddingHorizontal: 10,
                            paddingVertical: 5,
                            borderWidth: 1,
                            borderColor: c.line,
                            cursor: 'pointer' as any,
                          }}
                        >
                          <Txt s={11} w="600" color={c.ink}>
                            {getMealEmoji(rm.name, rm.category)} {rm.name} · {rm.kcal} kcal
                          </Txt>
                        </Pressable>
                      ))}
                    </Row>
                  </ScrollView>
                </View>
              )}

              {/* Describe it in words: AI reads the whole sentence and fills the form below */}
              <View
                style={{
                  borderWidth: 1,
                  borderColor: describeOpen ? '#C7D2FE' : c.line,
                  backgroundColor: describeOpen ? '#EEF2FF' : c.card,
                  borderRadius: 16,
                  padding: 12,
                  gap: 10,
                }}
              >
                <Pressable
                  onPress={() => setDescribeOpen((v) => !v)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: describeOpen }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
                >
                  <View style={{ width: 34, height: 34, borderRadius: 12, backgroundColor: '#E0E7FF', alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="sparkles" size={18} color="#4338CA" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Txt s={14} w="800">Describe it in words</Txt>
                    <Txt s={11} color={c.mute}>Several items at once, e.g. "2 roti canai and a teh tarik"</Txt>
                  </View>
                  <View style={{ transform: [{ rotate: describeOpen ? '-90deg' : '90deg' }] }}>
                    <Icon name="arrow" size={14} color={c.mute} />
                  </View>
                </Pressable>

                {describeOpen && (
                  <>
                    <TextInput
                      value={describeText}
                      onChangeText={setDescribeText}
                      multiline
                      maxLength={400}
                      placeholder="e.g. Nasi lemak with fried chicken, half a plate, and an iced Milo"
                      placeholderTextColor="#9CA3AF"
                      style={{
                        minHeight: 72,
                        borderWidth: 1,
                        borderColor: '#C7D2FE',
                        borderRadius: 12,
                        padding: 10,
                        fontSize: 16,
                        backgroundColor: '#FFFFFF',
                        textAlignVertical: 'top' as any,
                      }}
                    />
                    <Btn
                      bg="#4338CA"
                      onPress={handleDescribeMeal}
                      disabled={isDescribing || describeText.trim().length < 3}
                      style={{ minHeight: 44 }}
                    >
                      <Txt s={14} w="800" color="#FFFFFF">{isDescribing ? 'Reading your meal…' : 'Fill in with AI'}</Txt>
                    </Btn>
                    {describedItems.length > 0 && (
                      <View style={{ gap: 2 }}>
                        <Txt s={11} w="700" color={c.mute}>AI read this as</Txt>
                        {describedItems.map((it) => (
                          <Txt key={it} s={12} color={c.ink}>• {it}</Txt>
                        ))}
                        <Txt s={11} color={c.mute} style={{ marginTop: 2 }}>Check the numbers below before saving · AI may make mistakes.</Txt>
                      </View>
                    )}
                  </>
                )}
              </View>

              <View style={{ position: 'relative', gap: 6, zIndex: 20 }}>
                <Txt s={12} color={c.mute}>
                  Meal Name <Txt s={12} w="700" color="#EF4444">*</Txt>
                </Txt>
                <TextInput
                  value={mealName}
                  onChangeText={handleMealNameChange}
                  onFocus={() => {
                    if (mealName.trim() && foodSuggestions.length > 0) {
                      setShowSuggestions(true);
                    }
                  }}
                  onBlur={() => {
                    setTimeout(() => {
                      if (!preventSuggestionsBlurRef.current) {
                        setShowSuggestions(false);
                      }
                    }, 150);
                  }}
                  placeholder="e.g. Nasi Lemak"
                  placeholderTextColor="#9CA3AF"
                  style={{
                    borderWidth: 1,
                    borderColor: manualFoodError ? '#EF4444' : c.line,
                    borderRadius: 12,
                    padding: 10,
                    fontSize: 14,
                    backgroundColor: '#FFFFFF',
                    color: '#1E293B',
                  }}
                />
                {manualFoodError ? (
                  <View style={{ backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>
                    <Txt s={11} w="600" color="#DC2626">🚫 {manualFoodError}</Txt>
                  </View>
                ) : null}
                {!isLoadingFoods && !foodDatasetError && !baseNutrients && mealName.trim().length > 0 && foodSuggestions.length === 0 && (
                  <Row
                    style={{
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      backgroundColor: '#FFFBEB',
                      borderWidth: 1,
                      borderColor: '#FDE68A',
                      borderRadius: 10,
                      paddingHorizontal: 10,
                      paddingVertical: 8,
                      gap: 8,
                    }}
                  >
                    <Txt s={11} color="#78350F" style={{ flex: 1 }}>
                      Not in dataset — enter calories below or auto-fill:
                    </Txt>
                    <Pressable
                      disabled={isEstimatingNutritionAI}
                      onPress={handleEstimateNutritionAI}
                      style={{
                        backgroundColor: '#FEF3C7',
                        borderWidth: 1,
                        borderColor: '#F59E0B',
                        borderRadius: 999,
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        opacity: isEstimatingNutritionAI ? 0.6 : 1,
                        cursor: 'pointer' as any,
                      }}
                    >
                      <Txt s={11} w="700" color="#92400E">
                        {isEstimatingNutritionAI ? '🤖 Estimating...' : '✨ Auto-fill with AI'}
                      </Txt>
                    </Pressable>
                  </Row>
                )}
                {showSuggestions && (isLoadingFoods || foodDatasetError || foodSuggestions.length > 0) && (
                  <View
                    {...({
                      onMouseDown: () => {
                        preventSuggestionsBlurRef.current = true;
                      },
                      onMouseUp: () => {
                        setTimeout(() => {
                          preventSuggestionsBlurRef.current = false;
                        }, 0);
                      },
                    } as any)}
                    style={{
                      position: 'absolute',
                      top: 66,
                      left: 0,
                      right: 0,
                      backgroundColor: '#FFFFFF',
                      borderWidth: 1,
                      borderColor: c.line,
                      borderRadius: 12,
                      maxHeight: 200,
                      zIndex: 50,
                      boxShadow: '0 8px 20px rgba(0,0,0,0.12)',
                    }}
                  >
                    {isLoadingFoods && (
                      <View style={{ padding: 14, alignItems: 'center', justifyContent: 'center' }}>
                        <Txt s={12} color={c.mute}>⏳ Loading dataset...</Txt>
                      </View>
                    )}

                    {!isLoadingFoods && foodDatasetError && (
                      <View style={{ padding: 14, alignItems: 'center', justifyContent: 'center' }}>
                        <Txt s={12} color="#EF4444" style={{ textAlign: 'center' }}>
                          Error loading dataset: {foodDatasetError}
                        </Txt>
                      </View>
                    )}

                    {!isLoadingFoods && !foodDatasetError && foodSuggestions.length > 0 && (
                      <ScrollView style={{ maxHeight: 200 }} nestedScrollEnabled>
                        <Row style={{ justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: c.line, backgroundColor: '#F9FAFB' }}>
                          <Txt s={10} w="700" color={c.mute}>Matching foods</Txt>
                          <Pressable onPress={() => setShowSuggestions(false)} style={{ paddingHorizontal: 4, cursor: 'pointer' as any }}>
                            <Txt s={11} w="700" color={c.mute}>Close</Txt>
                          </Pressable>
                        </Row>
                        {foodSuggestions.map((item) => (
                          <Pressable
                            key={item.id}
                            onPress={() => handleSelectFood(item)}
                            style={({ hovered }: any) => ({
                              paddingVertical: 10,
                              paddingHorizontal: 12,
                              borderBottomWidth: 1,
                              borderBottomColor: c.line,
                              backgroundColor: hovered ? '#F3F4F6' : '#FFFFFF',
                              cursor: 'pointer',
                            })}
                          >
                            <Row style={{ alignItems: 'center', gap: 10 }}>
                              {item.image_url ? (
                                <Image
                                  source={{ uri: item.image_url }}
                                  style={{ width: 36, height: 36, borderRadius: 8, backgroundColor: '#E5E7EB' }}
                                />
                              ) : (
                                <View
                                  style={{
                                    width: 36,
                                    height: 36,
                                    borderRadius: 8,
                                    backgroundColor: '#F3F4F6',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                  }}
                                >
                                  <Txt s={20} style={{ textAlign: 'center', lineHeight: 24 }}>
                                    {getMealEmoji(item.name, item.category)}
                                  </Txt>
                                </View>
                              )}
                              <View style={{ flex: 1 }}>
                                <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                                  <Txt s={13} w="700" style={{ flex: 1, marginRight: 8 }} numberOfLines={1}>
                                    {item.name}
                                  </Txt>
                                  <Txt s={12} w="800" color="#EAB308">
                                    {item.calories} kcal
                                  </Txt>
                                </Row>
                                <Txt s={10} color={c.mute} style={{ marginTop: 2 }}>
                                  Per {item.serving_size} · P: {item.protein_g}g · C: {item.carbs_g}g · F: {item.fat_g}g
                                </Txt>
                              </View>
                            </Row>
                          </Pressable>
                        ))}
                      </ScrollView>
                    )}
                  </View>
                )}
              </View>

              <PortionWheelPicker
                mode={portionMode}
                onModeChange={(m) => {
                  setPortionMode(m);
                  if (m === 'grams' && !selectedGrams) {
                    handleSelectGrams(100);
                  }
                }}
                fractionValue={portionMultiplier}
                onFractionChange={(opt) => handleSelectFraction(opt.label, opt.value)}
                gramsValue={selectedGrams || 100}
                onGramsChange={(g) => handleSelectGrams(g)}
                baseServingLabel={baseNutrients?.servingSize}
              />

              <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <Txt s={11} color={c.mute}>
                  Portion: <Txt s={11} w="700" color={c.ink}>{portionDisplayLabel}</Txt>
                </Txt>
                {baseNutrients ? (
                  <Txt s={11} color="#059669" w="700">Live recalculating</Txt>
                ) : null}
              </Row>

              <View style={{ gap: 6 }}>
                <Txt s={12} color={c.mute}>Category</Txt>
                <Row style={{ gap: 6 }}>
                  {(['Breakfast', 'Lunch', 'Dinner', 'Snacks'] as const).map((cat) => (
                    <Pressable
                      key={cat}
                      onPress={() => setMealCategory(cat)}
                      style={{
                        flex: 1,
                        paddingVertical: 8,
                        borderRadius: 10,
                        backgroundColor: mealCategory === cat ? c.yellow : c.bg,
                        borderWidth: 1,
                        borderColor: mealCategory === cat ? c.ink : 'transparent',
                        alignItems: 'center',
                      }}
                    >
                      <Txt s={11} w={mealCategory === cat ? '700' : '500'}>{cat}</Txt>
                    </Pressable>
                  ))}
                </Row>
              </View>

              <View style={{ gap: 6 }}>
                <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <Txt s={12} color={c.mute}>
                    Calories (kcal)
                  </Txt>
                  <Pressable
                    disabled={isEstimatingNutritionAI}
                    onPress={handleEstimateNutritionAI}
                    style={{
                      backgroundColor: '#FEF3C7',
                      borderWidth: 1,
                      borderColor: '#FDE68A',
                      borderRadius: 999,
                      paddingHorizontal: 10,
                      paddingVertical: 3,
                      opacity: isEstimatingNutritionAI ? 0.6 : 1,
                      cursor: 'pointer' as any,
                    }}
                  >
                    <Txt s={11} w="700" color="#92400E">
                      {isEstimatingNutritionAI ? '🤖 Estimating...' : '✨ Auto-fill with AI'}
                    </Txt>
                  </Pressable>
                </Row>
                <TextInput
                  value={mealKcal}
                  onChangeText={(t: string) => setMealKcal(sanitizeDecimalInput(t))}
                  inputMode="numeric"
                  placeholder="Auto (AI)"
                  placeholderTextColor="#9CA3AF"
                  style={{
                    borderWidth: 1,
                    borderColor: c.line,
                    borderRadius: 12,
                    padding: 10,
                    fontSize: 14,
                    color: '#1E293B',
                    backgroundColor: '#FFFFFF',
                  }}
                />
              </View>

              <Row style={{ gap: 8 }}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Txt s={11} color={c.mute}>Protein (g)</Txt>
                  <TextInput
                    value={mealProtein}
                    onChangeText={(t: string) => setMealProtein(sanitizeDecimalInput(t))}
                    inputMode="decimal"
                    placeholder="e.g. 25"
                    placeholderTextColor="#9CA3AF"
                    style={{
                      borderWidth: 1,
                      borderColor: c.line,
                      borderRadius: 10,
                      padding: 8,
                      fontSize: 13,
                      color: '#1E293B',
                      backgroundColor: '#FFFFFF',
                    }}
                  />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Txt s={11} color={c.mute}>Carbs (g)</Txt>
                  <TextInput
                    value={mealCarbs}
                    onChangeText={(t: string) => setMealCarbs(sanitizeDecimalInput(t))}
                    inputMode="decimal"
                    placeholder="e.g. 55"
                    placeholderTextColor="#9CA3AF"
                    style={{
                      borderWidth: 1,
                      borderColor: c.line,
                      borderRadius: 10,
                      padding: 8,
                      fontSize: 13,
                      color: '#1E293B',
                      backgroundColor: '#FFFFFF',
                    }}
                  />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Txt s={11} color={c.mute}>Fat (g)</Txt>
                  <TextInput
                    value={mealFat}
                    onChangeText={(t: string) => setMealFat(sanitizeDecimalInput(t))}
                    inputMode="decimal"
                    placeholder="e.g. 14"
                    placeholderTextColor="#9CA3AF"
                    style={{
                      borderWidth: 1,
                      borderColor: c.line,
                      borderRadius: 10,
                      padding: 8,
                      fontSize: 13,
                      color: '#1E293B',
                      backgroundColor: '#FFFFFF',
                    }}
                  />
                </View>
              </Row>

              <Btn bg={c.yellow} disabled={isValidatingFoodAI || isEstimatingNutritionAI} onPress={handleQuickAddMeal} style={{ marginTop: 8, opacity: (isValidatingFoodAI || isEstimatingNutritionAI) ? 0.7 : 1 }}>
                {isValidatingFoodAI ? '🤖 Checking food with AI...' : 'Log Meal to Diary'}
              </Btn>
            </ScrollView>
          </View>
        </ModalOverlay>
      )}

      {/* Non-Food Rejection Pop-up Modal */}
      {nonFoodPopupMessage && (
        <ModalOverlay visible>
          <View
            style={{
              width: '100%',
              maxWidth: 340,
              backgroundColor: c.card,
              borderRadius: 24,
              padding: 22,
              alignItems: 'center',
              gap: 12,
              borderWidth: 1,
              borderColor: '#FECACA',
            }}
          >
            <View
              style={{
                width: 56,
                height: 56,
                borderRadius: 28,
                backgroundColor: '#FEE2E2',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Txt s={28}>🚫</Txt>
            </View>
            <Txt s={18} w="800" color="#991B1B" style={{ textAlign: 'center' }}>
              {nonFoodPopupMessage.title}
            </Txt>
            <Txt s={13} color="#475569" style={{ textAlign: 'center', lineHeight: 19 }}>
              {nonFoodPopupMessage.message}
            </Txt>
            <Btn
              bg={c.dark}
              onPress={() => setNonFoodPopupMessage(null)}
              style={{ alignSelf: 'stretch', marginTop: 4 }}
            >
              <Txt s={14} w="800" color="#FFFFFF">OK, Got it</Txt>
            </Btn>
          </View>
        </ModalOverlay>
      )}
    </Screen>
  );
}