import React, { createContext, useContext, useState, useEffect, useRef, type ReactNode } from 'react';
import { supabase, isSupabaseConfigured } from '../services/supabaseClient';
import { authService } from '../services/authService';
import type { VisionRecognitionResult } from '../services/visionService';
import { weightService, type WeightLog } from '../services/weightService';
import { stripTranslatedChinese } from '../utils/textSanitizer';
import {
  calculateTargetsFromProfile,
  validateTargets,
  type DailyTargets,
} from '../services/targetService';

export interface CapturedMeal {
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  image?: string;
  imageFile?: Blob | File;
  location?: string;
  visionResult: VisionRecognitionResult;
}

export interface MealItem {
  id: string;
  name: string;
  category: 'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks';
  meta: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  logged: boolean;
  time?: string;
  image?: string;
  imageUrl?: string;
  photo_url?: string | null;
  photoUrl?: string | null;
  portionMultiplier?: number;
  location?: string;
}

export interface WeightLogItem {
  id: string;
  weightKg: number;
  recordedAt: string;
  note?: string | null;
}

export interface VoucherItem {
  id: string;
  brand: string;
  title: string;
  points: number;
  discount: string;
  color: string;
}

export interface ClaimedVoucher {
  id: string;
  brand: string;
  title: string;
  code: string;
  expiry: string;
}

export interface SocialPost {
  id: string;
  mealId?: string | null;
  user: string;
  place: string;
  kcal: string;
  pct: string;
  caption: string;
  streak?: number;
  avatarUrl?: string;
  image?: string;
  image_url?: string;
  likes: number;
  liked: boolean;
  comments: string[];
}

export interface GroupMember {
  name: string;
  streak: string;
  pct: string;
  slots: number;
  nudged?: boolean;
}

interface AppContextType {
  // User Authentication & Profile
  userId: string | null;
  userEmail: string;
  userName: string;
  userHandle: string;
  userBio: string;
  streakDays: number;
  snapPoints: number;
  followersCount: number;
  followingCount: number;
  groupsCount: number;
  currentWeight: number;
  targetWeight: number;
  weightHistory: WeightLogItem[];
  bmi: number;
  calorieGoal: number;
  proteinGoal: number;
  carbsGoal: number;
  fatGoal: number;
  /** SCRUM-29: true when the user set their own target; profile changes then leave it alone. */
  isCustomTarget: boolean;
  /** SCRUM-30: the target calculated from the user's profile. */
  calculatedTargets: DailyTargets;
  userGender: string;
  /** SCRUM-28: saves a custom target if it is within safe bounds. Returns error messages otherwise. */
  setCustomTargets: (t: DailyTargets) => Promise<{ success: boolean; errors?: Record<string, string> }>;
  /** SCRUM-30: replaces the custom target with the calculated one. */
  resetToCalculatedTargets: () => Promise<void>;
  hasCompletedOnboarding: boolean | null;
  setHasCompletedOnboarding: (val: boolean | null) => void;
  setCurrentUser: (u: { id?: string; email?: string; name?: string; username?: string }) => Promise<void>;
  updateProfile: (profile: Partial<{
    name: string;
    username: string;
    bio: string;
    targetWeight: number;
    currentWeight: number;
    calorieGoal: number;
    proteinGoal: number;
    carbsGoal: number;
    fatGoal: number;
    isCustomTarget: boolean;
  }>, options?: { silent?: boolean }) => Promise<boolean>;
  signOut: () => Promise<void>;
  /** Checks the current password, then changes it in Supabase Auth */
  changePassword: (currentPassword: string, newPassword: string) => Promise<{ success: boolean; error?: string }>;
  /** Permanently deletes the account and its data (database/member3_account_settings.sql) */
  deleteAccount: () => Promise<{ success: boolean; error?: string }>;
  preferences: AppPreferences;
  updatePreferences: (patch: Partial<AppPreferences>) => Promise<void>;
  avatarUrl: string | null;
  uploadAvatar: (file: File) => Promise<{ success: boolean; error?: string }>;

  // Daily Nutrition & Metrics
  consumedKcal: number;
  burnedKcal: number;
  proteinGrams: number;
  carbsGrams: number;
  fatsGrams: number;
  waterMl: number;
  stepsCount: number;
  workoutMins: number;
  workoutLabel: string;
  todayMeals: MealItem[];
  capturedMeal: CapturedMeal | null;
  setCapturedMeal: (meal: CapturedMeal | null) => void;
  editingMeal: MealItem | null;
  setEditingMeal: (meal: MealItem | null) => void;
  addWater: (amount?: number) => void;
  addSteps: (amount?: number) => Promise<void>;
  logWeight: (weightKg: number, note?: string) => Promise<any>;
  /** Adds to today's totals and saves the session on its own (workout_sessions). */
  logWorkout: (minutes: number, kcalBurned: number, label?: string, intensity?: 'Light' | 'Moderate' | 'Hard') => Promise<void>;
  /**
   * share: who sees the auto post. Leave it out to follow the Profile settings
   * (Auto-Share Meals / Private Profile); null = log without posting.
   */
  logMeal: (meal: Omit<MealItem, 'id' | 'logged'>, share?: 'public' | 'circle' | 'private' | null) => Promise<void>;
  updateMeal: (id: string, updatedFields: Partial<Omit<MealItem, 'id' | 'logged'>>) => Promise<any>;
  deleteMeal: (id: string) => Promise<void>;

  // Rewards & Missions
  claimedVouchers: ClaimedVoucher[];
  availableVouchers: VoucherItem[];
  claimVoucher: (voucher: VoucherItem) => { success: boolean; message: string };

  // Social Community
  followingPosts: SocialPost[];
  discoverPosts: SocialPost[];
  groupMembers: GroupMember[];
  toggleLikePost: (postId: string, isDiscover?: boolean) => void;
  addPostComment: (postId: string, comment: string, isDiscover?: boolean) => void;
  nudgeMember: (memberName: string) => void;

  // Toast / Feedback
  toastMessage: string | null;
  showToast: (msg: string) => void;
  reloadUserData: () => Promise<void>;
}

export function getLocalYYYYMMDD(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayTimeRange(d: Date = new Date()): { startIso: string; endIso: string } {
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
  const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
  return {
    startIso: start.toISOString(),
    endIso: end.toISOString(),
  };
}

function getInitialProfileCache(): Record<string, any> {
  if (typeof window === 'undefined') return {};
  try {
    const onboarding = localStorage.getItem('caloriesnap_onboarding_data');
    const profile = localStorage.getItem('caloriesnap_profile_cache');
    const parsedOnboarding = onboarding ? JSON.parse(onboarding) : {};
    const parsedProfile = profile ? JSON.parse(profile) : {};
    return { ...parsedOnboarding, ...parsedProfile };
  } catch {
    return {};
  }
}

function getInitialDayState(): {
  meals: MealItem[];
  water: number;
  steps: number;
  workout: number;
  burned: number;
  workoutLabel: string;
} {
  if (typeof window === 'undefined') {
    return { meals: [], water: 0, steps: 0, workout: 0, burned: 0, workoutLabel: 'Afternoon strength' };
  }
  try {
    const todayStr = getLocalYYYYMMDD();
    const lastActiveDate = localStorage.getItem('caloriesnap_active_date');
    if (lastActiveDate !== todayStr) {
      localStorage.setItem('caloriesnap_active_date', todayStr);
      localStorage.removeItem('caloriesnap_today_meals');
      localStorage.removeItem('caloriesnap_today_metrics');
      return { meals: [], water: 0, steps: 0, workout: 0, burned: 0, workoutLabel: 'Afternoon strength' };
    }
    const cachedMeals = localStorage.getItem('caloriesnap_today_meals');
    const cachedMetrics = localStorage.getItem('caloriesnap_today_metrics');
    const parsedMeals = cachedMeals ? JSON.parse(cachedMeals) : [];
    const parsedMetrics = cachedMetrics
      ? JSON.parse(cachedMetrics)
      : { water: 0, steps: 0, workout: 0, burned: 0, workoutLabel: 'Afternoon strength' };
    return {
      meals: parsedMeals,
      water: parsedMetrics.water || 0,
      steps: parsedMetrics.steps || 0,
      workout: parsedMetrics.workout || 0,
      burned: parsedMetrics.burned || 0,
      workoutLabel: parsedMetrics.workoutLabel || 'Afternoon strength',
    };
  } catch {
    return { meals: [], water: 0, steps: 0, workout: 0, burned: 0, workoutLabel: 'Afternoon strength' };
  }
}

/** Settings saved per device (and to profiles.app_preferences when that column exists). */
export interface AppPreferences {
  units: 'metric' | 'imperial';
  /** Auto-shared meals go to the user's circle only instead of public Discover */
  privateProfile: boolean;
  /** Post a feed card automatically after logging a meal */
  autoShareMeals: boolean;
  /** Gentle meal & water reminders at 9:00 AM, 1:00 PM, and 7:00 PM */
  mealReminders: boolean;
  waterGoalMl: number;
  stepGoal: number;
}

export const DEFAULT_PREFERENCES: AppPreferences = {
  units: 'metric',
  privateProfile: false,
  autoShareMeals: true,
  mealReminders: true,
  waterGoalMl: 2000,
  stepGoal: 8000,
};

function getInitialPreferences(): AppPreferences {
  if (typeof window === 'undefined') return DEFAULT_PREFERENCES;
  try {
    const raw = localStorage.getItem('caloriesnap_preferences');
    return raw ? { ...DEFAULT_PREFERENCES, ...JSON.parse(raw) } : DEFAULT_PREFERENCES;
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const initialCache = getInitialProfileCache();
  const initialDay = getInitialDayState();

  // Auth state
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string>(initialCache.email || '');

  // User Profile State
  const [userName, setUserName] = useState<string>(
    initialCache.name || initialCache.full_name || 'CalorieSnap User'
  );
  const [userHandle, setUserHandle] = useState<string>(
    initialCache.username || '@user'
  );
  const [userBio, setUserBio] = useState<string>(
    initialCache.bio || ''
  );
  const [streakDays, setStreakDays] = useState<number>(initialCache.streak_days ?? 0);
  const [snapPoints, setSnapPoints] = useState<number>(initialCache.snap_points ?? 100);
  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [groupsCount, setGroupsCount] = useState(1);
  const [userHeightCm, setUserHeightCm] = useState<number>(
    Number(initialCache.height_cm) || 165
  );
  const [currentWeight, setCurrentWeight] = useState<number>(
    Number(initialCache.currentWeight ?? initialCache.current_weight_kg) || 55.0
  );
  const [targetWeight, setTargetWeight] = useState<number>(
    Number(initialCache.targetWeight ?? initialCache.target_weight_kg) || 52.0
  );
  const [weightHistory, setWeightHistory] = useState<WeightLogItem[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const cached = localStorage.getItem('caloriesnap_weight_history');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [bmi, setBmi] = useState<number>(() => {
    const w = Number(initialCache.currentWeight ?? initialCache.current_weight_kg) || 55.0;
    const h = (Number(initialCache.height_cm) || 165) / 100;
    const calc = Math.round((w / (h * h)) * 10) / 10;
    return calc > 10 && calc < 60 ? calc : 21.2;
  });
  const [calorieGoal, setCalorieGoal] = useState<number>(
    Number(initialCache.calorieGoal ?? initialCache.daily_calorie_target) || 1850
  );
  const [proteinGoal, setProteinGoal] = useState<number>(
    Number(initialCache.proteinGoal ?? initialCache.target_protein_g) || 90
  );
  const [carbsGoal, setCarbsGoal] = useState<number>(
    Number(initialCache.carbsGoal ?? initialCache.target_carbs_g) || 230
  );
  const [fatGoal, setFatGoal] = useState<number>(
    Number(initialCache.fatGoal ?? initialCache.target_fat_g) || 62
  );
  const [isCustomTarget, setIsCustomTarget] = useState<boolean>(
    Boolean(initialCache.isCustomTarget ?? initialCache.is_custom_target)
  );
  const [userGender, setUserGender] = useState<string>(initialCache.gender || 'Other');
  const [userAge, setUserAge] = useState<number>(Number(initialCache.age) || 21);
  const [activityLevel, setActivityLevel] = useState<string>(initialCache.activity_level || 'light');
  const [preferences, setPreferences] = useState<AppPreferences>(getInitialPreferences);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialCache.avatar_url || null);

  // User onboarding completion status
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState<boolean | null>(() => {
    try {
      const cached = localStorage.getItem('caloriesnap_onboarding_data');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed.current_weight_kg && parsed.height_cm) return true;
      }
    } catch { }
    return null;
  });

  // Daily Metrics
  const [burnedKcal, setBurnedKcal] = useState<number>(initialDay.burned);
  const [waterMl, setWaterMl] = useState<number>(initialDay.water);
  const waterRef = useRef(initialDay.water);
  const waterPending = useRef(0);
  useEffect(() => {
    waterRef.current = waterMl;
  }, [waterMl]);
  const [stepsCount, setStepsCount] = useState<number>(initialDay.steps);
  const [workoutMins, setWorkoutMins] = useState<number>(initialDay.workout);
  const [workoutLabel, setWorkoutLabel] = useState<string>(initialDay.workoutLabel || 'Afternoon strength');
  const [weightLogs, setWeightLogs] = useState<WeightLog[]>([]);

  // Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Meals List
  const [todayMeals, setTodayMeals] = useState<MealItem[]>(initialDay.meals);
  const [capturedMeal, setCapturedMeal] = useState<CapturedMeal | null>(null);
  const [editingMeal, setEditingMeal] = useState<MealItem | null>(null);

  // Derived Macronutrient and Calorie Totals
  const consumedKcal = todayMeals.filter(m => m.logged).reduce((sum, m) => sum + m.kcal, 0);
  const proteinGrams = Math.round(todayMeals.filter(m => m.logged).reduce((sum, m) => sum + m.protein, 0) * 10) / 10;
  const carbsGrams = Math.round(todayMeals.filter(m => m.logged).reduce((sum, m) => sum + m.carbs, 0) * 10) / 10;
  const fatsGrams = Math.round(todayMeals.filter(m => m.logged).reduce((sum, m) => sum + m.fat, 0) * 10) / 10;

  // Rewards and Vouchers
  const [availableVouchers] = useState<VoucherItem[]>([
    // Coffee
    { id: 'v_starbucks', brand: 'Starbucks', title: 'RM5 Off Americano / Cold Brew', points: 300, discount: 'RM5 Off', color: '#E0F2FE' },
    { id: 'v_cbtl', brand: 'The Coffee Bean & Tea Leaf', title: 'RM4 Off Unsweetened Brewed Coffee / Tea', points: 250, discount: 'RM4 Off', color: '#E0E7FF' },
    { id: 'v_zus', brand: 'ZUS Coffee', title: 'RM2 Off ZUS Clean Brew (Americano / Cold Brew)', points: 200, discount: 'RM2 Off', color: '#E0E7FF' },
    // Drinks
    { id: 'v_boost', brand: 'Boost Juice', title: '15% Off Boost Juice Low-Sugar Smoothie', points: 400, discount: '15% Off', color: '#D8EDF8' },
    { id: 'v_chagee', brand: 'CHAGEE', title: 'RM3 Off Fresh Milk Tea (Zero Sugar / Less Sweet)', points: 250, discount: 'RM3 Off', color: '#FFEFA0' },
    // Salad & Bowls
    { id: 'v_salad_atelier', brand: 'Salad Atelier', title: 'RM5 Off Salad Atelier Nourish Bowl', points: 350, discount: 'RM5 Off', color: '#DDF0D3' },
    { id: 'v_fish_bowl', brand: 'The Fish Bowl', title: 'RM5 Off Custom Poke Bowl', points: 350, discount: 'RM5 Off', color: '#DDF0D3' },
    { id: 'v_la_juiceria', brand: 'La Juiceria Superfoods', title: 'RM6 Off Cold-Pressed Juice & Superfood Bowl', points: 400, discount: 'RM6 Off', color: '#DDF0D3' },
    { id: 'v_subway', brand: 'Subway', title: 'RM4 Off Any 6-Inch Sub Set (Chicken Teriyaki, Tuna, Roasted Chicken, Turkey Breast, Egg Mayo & Veggie Delite)', points: 250, discount: 'RM4 Off', color: '#DDF0D3' },
    { id: 'v_grabfood', brand: 'GrabFood', title: 'RM5 Off Healthy Meals Delivery', points: 350, discount: 'RM5 Off', color: '#DDF0D3' },
    // Quick Meals
    { id: 'v_familymart', brand: 'FamilyMart', title: 'RM3 Off Steamed Chicken Breast / Salmon Onigiri', points: 200, discount: 'RM3 Off', color: '#FDE2D2' },
    { id: 'v_cumart', brand: 'CU Mart', title: 'RM3 Off Grilled Chicken Salad / Protein Bento', points: 200, discount: 'RM3 Off', color: '#FDE2D2' },
    // Bread
    { id: 'v_tedboy', brand: 'Tedboy Bakery', title: 'RM4 Off Wholemeal Artisan Loaf', points: 250, discount: 'RM4 Off', color: '#FEF3C7' },
    { id: 'v_lavender', brand: 'Lavender Bakery', title: 'RM4 Off Multigrain & High-Fiber Bread', points: 250, discount: 'RM4 Off', color: '#FEF3C7' },
    { id: 'v_verbena', brand: 'Verbena', title: 'RM4 Off Wholemeal & Multi-Grain Bread', points: 250, discount: 'RM4 Off', color: '#FEF3C7' },
    { id: 'v_verrona', brand: 'Verrona', title: 'RM4 Off Low-Sugar European / Sourdough Bread', points: 250, discount: 'RM4 Off', color: '#FEF3C7' },
    // Nuts & Snacks
    { id: 'v_sig_nuts', brand: 'Signature Market', title: 'RM5 Off Roasted Pistachios, Walnuts & Mixed Nuts', points: 300, discount: 'RM5 Off', color: '#FCE7F3' },
    { id: 'v_sig_granola', brand: 'Signature Market', title: 'RM4 Off Low-GI Granola & Trail Mix', points: 250, discount: 'RM4 Off', color: '#FCE7F3' },
    { id: 'v_llaollao', brand: 'llaollao', title: 'RM4 Off Natural Frozen Yogurt with Fresh Fruits', points: 250, discount: 'RM4 Off', color: '#FCE7F3' },
    // Fruits & Groceries
    { id: 'v_jaya_grocer', brand: 'Jaya Grocer', title: 'RM10 Off Fresh Fruits, Produce & Lean Protein', points: 600, discount: 'RM10 Off', color: '#DCFCE7' },
    { id: 'v_village_grocer', brand: 'Village Grocer', title: 'RM8 Off Fresh Fruits, Organic Greens & Healthy Groceries', points: 500, discount: 'RM8 Off', color: '#DCFCE7' },
    { id: 'v_mbg', brand: 'MBG Fruit Shop', title: 'RM5 Off Fresh Cut Fruits & Berry Pack', points: 300, discount: 'RM5 Off', color: '#DCFCE7' },
  ]);

  const [claimedVouchers, setClaimedVouchers] = useState<ClaimedVoucher[]>([
    {
      id: 'c1',
      brand: 'FamilyMart',
      title: 'RM3 Off Oden Set',
      code: 'SNAP-FM-9482',
      expiry: '28 Oct 2026',
    },
  ]);

  // Social Community Feed
  const [followingPosts, setFollowingPosts] = useState<SocialPost[]>([
    {
      id: 'p1',
      user: 'Ryan Koh · Arked Meranti',
      place: 'Lunch snap · 12:45 PM',
      kcal: '540 kcal',
      pct: '29% of daily target',
      caption: 'Nasi campur with steamed chicken, pak choy & tauhu goreng. Staying clean before evening badminton 🏸',
      likes: 18,
      liked: false,
      comments: ['Solid protein ratio bro!', 'Clean macros!'],
    },
    {
      id: 'p2',
      user: 'Aina Sofea · UTM Scholar Inn',
      place: 'Breakfast · 8:10 AM',
      kcal: '380 kcal',
      pct: '21% of daily target',
      caption: 'Avocado sourdough & soft-boiled eggs before morning lab. 8-day streak going strong! 🥑🍳',
      likes: 24,
      liked: true,
      comments: ['Inspiring streak Aina!', 'Love the aesthetic'],
    },
  ]);

  const [discoverPosts, setDiscoverPosts] = useState<SocialPost[]>([
    {
      id: 'd1',
      user: 'Marcus Chen · SUB6 Cafe',
      place: 'Post-Workout · 3:30 PM',
      kcal: '620 kcal',
      pct: '34% of daily target',
      caption: 'Grilled chicken breast wrap + iced americano. Post gym refuel! 💪',
      likes: 42,
      liked: false,
      comments: ['Gym grind!'],
    },
    {
      id: 'd2',
      user: 'Priya Nair · Scholar Mart',
      place: 'Snack snap · 4:15 PM',
      kcal: '160 kcal',
      pct: '9% of daily target',
      caption: 'Greek yogurt with fresh blueberries and chia seeds. 🫐',
      likes: 31,
      liked: false,
      comments: ['So refreshing!'],
    },
  ]);

  // Group Circle
  const [groupMembers, setGroupMembers] = useState<GroupMember[]>([
    { name: 'Marcus Chen', streak: '14-day streak', pct: '88% of daily goal', slots: 3 },
    { name: 'Sarah Lee', streak: '9-day streak', pct: '74% of daily goal', slots: 2 },
    { name: 'Amirul Hakim', streak: '4-day streak', pct: '52% of daily goal', slots: 2 },
    { name: 'Chloe Lim', streak: '1-day streak', pct: '38% of daily goal', slots: 1 },
  ]);

  // Set Current User manually
  const setCurrentUser = async (u: { id?: string; email?: string; name?: string; username?: string }) => {
    if (u.id) setUserId(u.id);
    if (u.email) setUserEmail(u.email);
    if (u.name) setUserName(u.name);
    if (u.username) {
      const clean = u.username.startsWith('@') ? u.username : `@${u.username}`;
      setUserHandle(clean);
    }
    try {
      const prev = JSON.parse(localStorage.getItem('caloriesnap_profile_cache') || '{}');
      localStorage.setItem('caloriesnap_profile_cache', JSON.stringify({
        ...prev,
        email: u.email || prev.email,
        name: u.name || prev.name,
        username: u.username || prev.username,
      }));
    } catch { }
  };

  // Load live Supabase user & data
  const loadUserData = async () => {
    if (!isSupabaseConfigured) return;

    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) {
        setUserId(null);
        return;
      }

      setUserId(user.id);
      if (user.email) setUserEmail(user.email);

      const metaFullName = user.user_metadata?.full_name || user.email?.split('@')[0] || 'Student';
      const metaUsername = user.user_metadata?.username || `@${user.email?.split('@')[0] || 'student'}`;
      setUserName(metaFullName);
      setUserHandle(metaUsername.startsWith('@') ? metaUsername : `@${metaUsername}`);

      // Stored streaks only change when a meal is added or removed, so a streak
      // that broke since then still shows its old number. Recalculate stale ones
      // first (database/member3_refresh_streaks.sql). If that SQL has not been
      // run yet, the call fails quietly and the stored number is used as before.
      try {
        await supabase.rpc('refresh_streaks');
      } catch {
        /* keep loading */
      }

      // 1. Fetch user profile from database
      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      if (profile) {
        const isComplete = Boolean(
          (profile.height_cm && profile.current_weight_kg) ||
          (profile.daily_calorie_target && profile.daily_calorie_target !== 1850) ||
          localStorage.getItem('caloriesnap_onboarding_completed') === 'true'
        );
        setHasCompletedOnboarding(isComplete);

        if (profile.full_name) setUserName(profile.full_name);
        if (profile.username) {
          const raw = profile.username.startsWith('@') ? profile.username : `@${profile.username}`;
          setUserHandle(raw);
        }
        setUserBio(profile.bio ?? '');
        if (profile.streak_days !== undefined && profile.streak_days !== null) setStreakDays(profile.streak_days);
        if (profile.snap_points !== undefined && profile.snap_points !== null) setSnapPoints(profile.snap_points);
        if (profile.height_cm) setUserHeightCm(Number(profile.height_cm));
        if (profile.current_weight_kg) setCurrentWeight(Number(profile.current_weight_kg));
        if (profile.target_weight_kg) setTargetWeight(Number(profile.target_weight_kg));
        if (profile.daily_calorie_target) setCalorieGoal(profile.daily_calorie_target);
        if (profile.target_protein_g) setProteinGoal(Number(profile.target_protein_g));
        if (profile.target_carbs_g) setCarbsGoal(Number(profile.target_carbs_g));
        if (profile.target_fat_g) setFatGoal(Number(profile.target_fat_g));
        if (profile.gender) setUserGender(profile.gender);
        if (profile.age) setUserAge(Number(profile.age));
        if (profile.activity_level) setActivityLevel(profile.activity_level);
        setAvatarUrl(profile.avatar_url || null);
        if (profile.app_preferences && typeof profile.app_preferences === 'object') {
          const merged = { ...DEFAULT_PREFERENCES, ...profile.app_preferences };
          setPreferences(merged);
          try { localStorage.setItem('caloriesnap_preferences', JSON.stringify(merged)); } catch { }
        }
        if (profile.is_custom_target !== undefined && profile.is_custom_target !== null) {
          setIsCustomTarget(Boolean(profile.is_custom_target));
        }

        const curW = Number(profile.current_weight_kg) || currentWeight;
        const curH = Number(profile.height_cm) || userHeightCm;
        if (curH && curW) {
          const hM = curH / 100;
          const calculatedBmi = Math.round((curW / (hM * hM)) * 10) / 10;
          if (calculatedBmi > 10 && calculatedBmi < 60) setBmi(calculatedBmi);
        }

        try {
          localStorage.setItem('caloriesnap_profile_cache', JSON.stringify({
            name: profile.full_name,
            username: profile.username,
            bio: profile.bio,
            height_cm: profile.height_cm,
            currentWeight: profile.current_weight_kg,
            targetWeight: profile.target_weight_kg,
            calorieGoal: profile.daily_calorie_target,
            proteinGoal: profile.target_protein_g,
            carbsGoal: profile.target_carbs_g,
            fatGoal: profile.target_fat_g,
            isCustomTarget: profile.is_custom_target ?? undefined,
            gender: profile.gender,
            age: profile.age,
            activity_level: profile.activity_level,
            avatar_url: profile.avatar_url,
            streak_days: profile.streak_days,
            snap_points: profile.snap_points,
          }));
        } catch { }
      } else {
        setHasCompletedOnboarding(false);
        await supabase.from('profiles').upsert({
          id: user.id,
          email: user.email,
          full_name: metaFullName,
          username: metaUsername.startsWith('@') ? metaUsername : `@${metaUsername}`,
          bio: null,
          daily_calorie_target: 1850,
          streak_days: 1,
          snap_points: 100,
        }).then(() => { });
      }

      // 2. Fetch today's metrics (water, steps, workout)
      const todayStr = getLocalYYYYMMDD();
      const { data: metrics } = await supabase
        .from('daily_metrics')
        .select('*')
        .eq('user_id', user.id)
        .eq('metric_date', todayStr)
        .maybeSingle();

      if (metrics) {
        const wVal = metrics.water_ml ?? 0;
        const sVal = metrics.steps_count ?? 0;
        const wkVal = metrics.workout_minutes ?? 0;
        const bVal = metrics.workout_calories_burned ?? 0;
        const lblVal = metrics.workout_label || 'Afternoon strength';

        setWaterMl(wVal);
        setStepsCount(sVal);
        setWorkoutMins(wkVal);
        setBurnedKcal(bVal);
        setWorkoutLabel(lblVal);

        try {
          localStorage.setItem('caloriesnap_today_metrics', JSON.stringify({
            water: wVal,
            steps: sVal,
            workout: wkVal,
            burned: bVal,
            workoutLabel: lblVal,
          }));
        } catch { }
      } else {
        setWaterMl(0);
        setStepsCount(0);
        setWorkoutMins(0);
        setBurnedKcal(0);
        setWorkoutLabel('Afternoon strength');
        try {
          localStorage.setItem('caloriesnap_today_metrics', JSON.stringify({
            water: 0,
            steps: 0,
            workout: 0,
            burned: 0,
            workoutLabel: 'Afternoon strength',
          }));
        } catch { }
      }

      // 3. Fetch today's meals within exact local day boundaries
      const { startIso, endIso } = getTodayTimeRange();
      const { data: meals } = await supabase
        .from('meals')
        .select('*')
        .eq('user_id', user.id)
        .gte('logged_at', startIso)
        .lte('logged_at', endIso)
        .order('logged_at', { ascending: false });

      if (meals && meals.length > 0) {
        const formatPortionMeta = (mult: number) => {
          if (Math.abs(mult - 0.25) < 0.02) return '1/4';
          if (Math.abs(mult - 0.33) < 0.02) return '1/3';
          if (Math.abs(mult - 0.5) < 0.02) return '1/2';
          if (Math.abs(mult - 1) < 0.02) return '';
          return `${Math.round(mult * 100) / 100}x`;
        };
        const mapped: MealItem[] = meals.map((m: any) => {
          const savedMult = Number(m.portion_multiplier);
          const portionMultiplier = Number.isFinite(savedMult) && savedMult > 0 ? savedMult : 1;
          const portionText = formatPortionMeta(portionMultiplier);
          const resolvedPhoto = m.photo_url || m.image_url;
          return {
            id: m.id,
            name: stripTranslatedChinese(m.name) || m.name,
            category: m.category,
            meta: portionText ? `${m.category} · ${portionText} · Logged` : `${m.category} · Logged`,
            kcal: m.calories,
            protein: Number(m.protein_g) || 0,
            carbs: Number(m.carbs_g) || 0,
            fat: Number(m.fat_g) || 0,
            logged: true,
            time: new Date(m.logged_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            image: resolvedPhoto,
            imageUrl: resolvedPhoto,
            photo_url: m.photo_url || null,
            photoUrl: m.photo_url || null,
            portionMultiplier,
          };
        });
        setTodayMeals(mapped);
        try {
          localStorage.setItem('caloriesnap_today_meals', JSON.stringify(mapped));
        } catch { }
      } else {
        setTodayMeals([]);
        try {
          localStorage.setItem('caloriesnap_today_meals', JSON.stringify([]));
        } catch { }
      }

      // 3b. Fetch real weight history logs from Supabase
      const { data: wLogs } = await supabase
        .from('weight_logs')
        .select('id, weight_kg, recorded_at, note')
        .eq('user_id', user.id)
        .order('recorded_at', { ascending: true })
        .limit(30);

      if (wLogs && wLogs.length > 0) {
        const mappedWeights: WeightLogItem[] = wLogs.map((w: any) => ({
          id: w.id,
          weightKg: Number(w.weight_kg),
          recordedAt: w.recorded_at,
          note: w.note,
        }));
        setWeightHistory(mappedWeights);
        const latestW = mappedWeights[mappedWeights.length - 1].weightKg;
        setCurrentWeight(latestW);
        try {
          localStorage.setItem('caloriesnap_weight_history', JSON.stringify(mappedWeights));
        } catch { }
      } else if (profile?.current_weight_kg) {
        setWeightHistory([
          {
            id: 'initial-profile',
            weightKg: Number(profile.current_weight_kg),
            recordedAt: profile.updated_at || new Date().toISOString(),
          },
        ]);
      }

      // 4. Fetch All Public Posts
      await fetchPublicPosts(user.id);
    } catch (err) {
      console.warn('Failed to load user data from Supabase:', err);
    }
  };

  // Helper to fetch all public social posts
  const fetchPublicPosts = async (currentUserId?: string | null) => {
    if (!isSupabaseConfigured) return;
    try {
      const { data: dbPosts, error } = await supabase
        .from('social_posts')
        .select(`
          id,
          meal_id,
          caption,
          location_name,
          image_url,
          calories,
          pct_daily_goal,
          visibility,
          created_at,
          profiles:user_id (
            full_name,
            username,
            avatar_url,
            streak_days
          ),
          post_likes (
            user_id
          ),
          post_comments (
            id,
            content,
            created_at,
            profiles:user_id (
              username,
              full_name
            )
          )
        `)
        .eq('visibility', 'public')
        .order('created_at', { ascending: false })
        .limit(30);

      if (error) throw error;

      if (dbPosts && dbPosts.length > 0) {
        const mappedPosts: SocialPost[] = dbPosts.map((p: any) => {
          const profile = Array.isArray(p.profiles) ? p.profiles[0] : p.profiles;
          const authorName = profile?.full_name || profile?.username || 'Campus Foodie';
          const authorStreak = profile?.streak_days || 1;
          const authorAvatar = profile?.avatar_url || undefined;
          const location = typeof p.location_name === 'string' ? p.location_name.trim() : '';
          const postDate = new Date(p.created_at).toLocaleDateString([], { month: 'short', day: 'numeric' });

          const likesArr = p.post_likes || [];
          const commentsArr = p.post_comments || [];

          const hasLiked = currentUserId ? likesArr.some((l: any) => l.user_id === currentUserId) : false;
          const formattedComments = commentsArr.map((cm: any) => {
            const cmAuthor = Array.isArray(cm.profiles) ? cm.profiles[0] : cm.profiles;
            const uname = cmAuthor?.username || cmAuthor?.full_name || 'peer';
            return `${uname.startsWith('@') ? uname : `@${uname}`}  ${cm.content}`;
          });

          return {
            id: p.id,
            mealId: p.meal_id ?? null,
            user: authorName,
            place: location ? `${location} · ${postDate}` : postDate,
            kcal: `${p.calories || 0} kcal`,
            pct: `${p.pct_daily_goal || 0}% of daily target`,
            caption: stripTranslatedChinese(p.caption || ''),
            streak: authorStreak,
            avatarUrl: authorAvatar,
            image: p.image_url,
            image_url: p.image_url,
            likes: likesArr.length,
            liked: hasLiked,
            comments: formattedComments,
          };
        });

        setDiscoverPosts(mappedPosts);
      }
    } catch (err) {
      console.warn('Failed to load public posts:', err);
    }
  };

  useEffect(() => {
    loadUserData();

    let channel: any = null;
    if (isSupabaseConfigured) {
      channel = supabase
        .channel('public:social_posts')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'social_posts' },
          () => {
            void fetchPublicPosts(userId);
          }
        )
        .subscribe();
    }

    if (isSupabaseConfigured) {
      const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
        if (session?.user) {
          setUserId(session.user.id);
          if (session.user.email) setUserEmail(session.user.email);
          const fName = session.user.user_metadata?.full_name || session.user.email?.split('@')[0] || 'Student';
          const uName = session.user.user_metadata?.username || `@${session.user.email?.split('@')[0] || 'student'}`;
          setUserName(fName);
          setUserHandle(uName.startsWith('@') ? uName : `@${uName}`);
          await loadUserData();
        } else if (event === 'SIGNED_OUT') {
          setUserId(null);
          setUserEmail('');
          setUserName('CalorieSnap User');
          setUserHandle('@user');
        }
      });

      return () => {
        subscription.unsubscribe();
        if (channel) {
          supabase.removeChannel(channel);
        }
      };
    }
  }, []);

  useEffect(() => {
    const checkDayRollover = () => {
      const todayStr = getLocalYYYYMMDD();
      const lastActiveDate = localStorage.getItem('caloriesnap_active_date');
      if (lastActiveDate && lastActiveDate !== todayStr) {
        localStorage.setItem('caloriesnap_active_date', todayStr);
        setTodayMeals([]);
        setWaterMl(0);
        setStepsCount(0);
        setWorkoutMins(0);
        setBurnedKcal(0);
        try {
          localStorage.removeItem('caloriesnap_today_meals');
          localStorage.removeItem('caloriesnap_today_metrics');
        } catch { }
        void loadUserData();
      }
    };

    window.addEventListener('focus', checkDayRollover);
    document.addEventListener('visibilitychange', checkDayRollover);
    const interval = setInterval(checkDayRollover, 60000);

    return () => {
      window.removeEventListener('focus', checkDayRollover);
      document.removeEventListener('visibilitychange', checkDayRollover);
      clearInterval(interval);
    };
  }, []);

  // Water Hydration Action (+250ml or undo delta)
  const addWater = async (amount = 250) => {
    const saveLocal = (total: number) => {
      try {
        const prevMetrics = JSON.parse(localStorage.getItem('caloriesnap_today_metrics') || '{}');
        localStorage.setItem('caloriesnap_today_metrics', JSON.stringify({ ...prevMetrics, water: total }));
      } catch { }
    };

    const newWater = Math.max(0, waterRef.current + amount);
    waterRef.current = newWater;
    setWaterMl(newWater);
    saveLocal(newWater);
    showToast(`${amount > 0 ? '+' : ''}${amount}ml Water logged (${newWater}ml total)`);

    if (isSupabaseConfigured && userId) {
      const todayStr = getLocalYYYYMMDD();
      waterPending.current += 1;
      try {
        const { data, error } = await supabase.rpc('add_water', { p_ml: amount, p_date: todayStr });
        if (error) {
          await supabase.from('daily_metrics').upsert({
            user_id: userId,
            metric_date: todayStr,
            water_ml: waterRef.current,
          }, { onConflict: 'user_id,metric_date' });
        } else if (typeof data === 'number' && waterPending.current === 1) {
          waterRef.current = data;
          setWaterMl(data);
          saveLocal(data);
        }
      } catch (err) {
        console.warn('Failed to persist water to Supabase:', err);
      } finally {
        waterPending.current -= 1;
      }
    }
  };

  // Steps Action (+steps, persisted to localStorage and Supabase daily_metrics)
  const addSteps = async (amount = 1000) => {
    const cleanAmount = Math.round(Number(amount) || 0);
    if (cleanAmount <= 0) return;

    const newSteps = Math.max(0, stepsCount + cleanAmount);
    setStepsCount(newSteps);

    try {
      const prevMetrics = JSON.parse(localStorage.getItem('caloriesnap_today_metrics') || '{}');
      localStorage.setItem(
        'caloriesnap_today_metrics',
        JSON.stringify({ ...prevMetrics, steps: newSteps })
      );
    } catch { }

    showToast(`+${cleanAmount.toLocaleString()} steps logged (${newSteps.toLocaleString()} total)`);

    if (isSupabaseConfigured && userId) {
      try {
        const todayStr = getLocalYYYYMMDD();
        await supabase.from('daily_metrics').upsert(
          {
            user_id: userId,
            metric_date: todayStr,
            steps_count: newSteps,
          },
          { onConflict: 'user_id,metric_date' }
        );
      } catch (err) {
        console.warn('Failed to persist steps to Supabase:', err);
      }
    }
  };

  // Log Weight Action (updates currentWeight, BMI, weightHistory, and Supabase weight_logs)
  const logWeight = async (weightKg: number, note?: string) => {
    const cleanWeight = Math.round(Number(weightKg) * 10) / 10;
    if (!cleanWeight || cleanWeight <= 0) return { success: false, error: 'Invalid weight' };

    const tempId = `w_${Date.now()}`;
    const nowIso = new Date().toISOString();
    const newEntry: WeightLogItem = {
      id: tempId,
      weightKg: cleanWeight,
      recordedAt: nowIso,
      note: note?.trim() || null,
    };

    setCurrentWeight(cleanWeight);
    const hM = (userHeightCm || 165) / 100;
    const calculatedBmi = Math.round((cleanWeight / (hM * hM)) * 10) / 10;
    if (calculatedBmi > 10 && calculatedBmi < 60) setBmi(calculatedBmi);

    if (!isCustomTarget && cleanWeight !== currentWeight) {
      void updateProfile({ currentWeight: cleanWeight }, { silent: true });
    }

    setWeightHistory((prev) => {
      const updated = [...prev, newEntry];
      try {
        localStorage.setItem('caloriesnap_weight_history', JSON.stringify(updated));
      } catch { }
      return updated;
    });

    try {
      const prevCache = JSON.parse(localStorage.getItem('caloriesnap_profile_cache') || '{}');
      localStorage.setItem(
        'caloriesnap_profile_cache',
        JSON.stringify({ ...prevCache, currentWeight: cleanWeight, current_weight_kg: cleanWeight })
      );
    } catch { }

    const res = await weightService.logWeight(userId || 'local_user', cleanWeight, note);
    if (res.success && res.data) {
      setWeightLogs((prev) => {
        const withoutOld = prev.filter((l) => l.id !== res.data!.id);
        const updated = [...withoutOld, res.data!].sort(
          (a, b) => new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime()
        );
        return updated;
      });
      setWeightHistory((prev) =>
        prev.map((item) => (item.id === tempId ? { ...item, id: res.data!.id } : item))
      );
      showToast(`Weight logged: ${cleanWeight.toFixed(1)} kg`);
    } else {
      showToast(`Weight updated to ${cleanWeight.toFixed(1)} kg`);
    }
    return res;
  };

  // Log Workout Action
  const logWorkout = async (
    minutes: number,
    kcalBurned: number,
    label = 'Workout',
    intensity?: 'Light' | 'Moderate' | 'Hard',
  ) => {
    const cleanMins = Math.max(0, Math.round(minutes));
    const cleanKcal = Math.max(0, Math.round(kcalBurned));
    if (cleanMins <= 0 && cleanKcal <= 0) return;

    const newWorkoutMins = workoutMins + cleanMins;
    const newBurnedKcal = burnedKcal + cleanKcal;
    const cleanLabel = label.trim() || 'Workout';

    setWorkoutMins(newWorkoutMins);
    setBurnedKcal(newBurnedKcal);
    setWorkoutLabel(cleanLabel);

    try {
      const prevMetrics = JSON.parse(localStorage.getItem('caloriesnap_today_metrics') || '{}');
      localStorage.setItem(
        'caloriesnap_today_metrics',
        JSON.stringify({
          ...prevMetrics,
          workout: newWorkoutMins,
          burned: newBurnedKcal,
          workoutLabel: cleanLabel,
        })
      );
    } catch { }

    showToast(`Logged ${cleanMins}m (${cleanKcal} kcal burned)`);

    if (isSupabaseConfigured && userId) {
      try {
        const todayStr = getLocalYYYYMMDD();
        await supabase.from('daily_metrics').upsert(
          {
            user_id: userId,
            metric_date: todayStr,
            workout_minutes: newWorkoutMins,
            workout_calories_burned: newBurnedKcal,
            workout_label: cleanLabel,
          },
          { onConflict: 'user_id,metric_date' }
        );
      } catch (err) {
        console.warn('Failed to persist workout to Supabase:', err);
      }
      // Each session on its own, so history can show every workout of the day
      // (database/member3_workout_sessions.sql). Without that table this just fails quietly.
      try {
        const { error } = await supabase.from('workout_sessions').insert({
          user_id: userId,
          session_date: getLocalYYYYMMDD(),
          label: cleanLabel.slice(0, 60),
          minutes: cleanMins,
          kcal: cleanKcal,
          intensity: intensity ?? null,
        });
        if (error) console.warn('Workout session not saved:', error.message);
      } catch (err) {
        console.warn('Workout session not saved:', err);
      }
    }
  };

  // Log Meal Action
  const logMeal = async (newMeal: Omit<MealItem, 'id' | 'logged'>, share?: 'public' | 'circle' | 'private' | null) => {
    const tempId = `m_${Date.now()}`;
    const cleanMealName = stripTranslatedChinese(newMeal.name) || newMeal.name;
    const rawPortion = Number(newMeal.portionMultiplier);
    const normalizedPortion =
      Number.isFinite(rawPortion) && rawPortion > 0 ? Math.round(rawPortion * 100) / 100 : 1;
    const mealItem: MealItem = {
      ...newMeal,
      name: cleanMealName,
      portionMultiplier: normalizedPortion,
      imageUrl: newMeal.imageUrl || newMeal.image,
      photo_url: newMeal.photo_url ?? null,
      photoUrl: newMeal.photoUrl ?? newMeal.photo_url ?? null,
      id: tempId,
      logged: true,
      time: newMeal.time || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setTodayMeals((prev) => {
      const updated = [mealItem, ...prev];
      try {
        localStorage.setItem('caloriesnap_today_meals', JSON.stringify(updated));
      } catch { }
      return updated;
    });

    const rawImg = newMeal.photo_url || newMeal.photoUrl || newMeal.imageUrl || newMeal.image;
    const postImage =
      rawImg && (/^https?:\/\//.test(rawImg) || rawImg.startsWith('/') || rawImg.startsWith('data:image/'))
        ? rawImg
        : null;
    const dailyGoal = calorieGoal || 1850;
    const pct = Math.round((newMeal.kcal / dailyGoal) * 100);
    const caption = `Just logged ${cleanMealName} for ${newMeal.category.toLowerCase()} · ${newMeal.kcal} kcal · ${newMeal.protein}g protein`;
    const resolvedLocation = newMeal.location?.trim() || null;

    const optimisticPost: SocialPost = {
      id: `sp_${Date.now()}`,
      mealId: tempId,
      user: userName || 'CalorieSnap User',
      place: resolvedLocation ? `${resolvedLocation} · just now` : 'just now',
      kcal: `${newMeal.kcal} kcal`,
      pct: `${pct}% of daily target`,
      caption,
      streak: streakDays,
      image: postImage || undefined,
      image_url: postImage || undefined,
      likes: 0,
      liked: false,
      comments: [],
    };
    const shareVisibility =
      share !== undefined && share !== null ? share : preferences.privateProfile ? 'circle' : 'public';
    const shouldShare = share === undefined ? preferences.autoShareMeals : share !== null;
    if (shouldShare && shareVisibility !== 'private') {
      setFollowingPosts((prev) => [optimisticPost, ...prev]);
      if (shareVisibility === 'public') setDiscoverPosts((prev) => [optimisticPost, ...prev]);
    }

    showToast(`Logged "${cleanMealName}" (+${newMeal.kcal} kcal)`);

    if (isSupabaseConfigured && userId) {
      try {
        const { data, error } = await supabase.from('meals').insert({
          user_id: userId,
          name: cleanMealName,
          category: newMeal.category,
          calories: Math.round(newMeal.kcal),
          protein_g: Number(newMeal.protein) || 0,
          carbs_g: Number(newMeal.carbs) || 0,
          fat_g: Number(newMeal.fat) || 0,
          portion_multiplier: normalizedPortion,
          image_url: postImage,
          photo_url: newMeal.photo_url ?? null,
          is_public: true,
          logged_at: new Date().toISOString(),
        }).select().single();

        if (data) {
          setTodayMeals((prev) => {
            const updated = prev.map((m) => (m.id === tempId ? { ...m, id: data.id } : m));
            try {
              localStorage.setItem('caloriesnap_today_meals', JSON.stringify(updated));
            } catch { }
            return updated;
          });
          setFollowingPosts((prev) => prev.map((p) => (p.mealId === tempId ? { ...p, mealId: data.id } : p)));
          setDiscoverPosts((prev) => prev.map((p) => (p.mealId === tempId ? { ...p, mealId: data.id } : p)));
        }
        if (error) {
          console.warn('Supabase meals insert error:', error.message);
        }

        if (shouldShare) {
          await supabase.from('social_posts').insert({
            user_id: userId,
            meal_id: data?.id || null,
            location_name: resolvedLocation,
            caption,
            image_url: postImage,
            calories: newMeal.kcal,
            pct_daily_goal: pct,
            visibility: shareVisibility,
            created_at: new Date().toISOString(),
          });

          void fetchPublicPosts(userId);
        }
      } catch (err) {
        console.warn('Failed to save meal to Supabase:', err);
      }
    }
  };

  // Delete Meal Action (also removes any linked social_posts entry)
  const deleteMeal = async (id: string) => {
    setTodayMeals((prev) => {
      const updated = prev.filter((m) => m.id !== id);
      try {
        localStorage.setItem('caloriesnap_today_meals', JSON.stringify(updated));
      } catch { }
      return updated;
    });
    setFollowingPosts((prev) => prev.filter((p) => p.mealId !== id));
    setDiscoverPosts((prev) => prev.filter((p) => p.mealId !== id));
    showToast('Meal and linked post removed.');

    if (isSupabaseConfigured && userId && !id.startsWith('m_')) {
      try {
        // Delete linked social post(s) FIRST because social_posts.meal_id uses ON DELETE SET NULL
        const { error: postDelError } = await supabase
          .from('social_posts')
          .delete()
          .eq('meal_id', id)
          .eq('user_id', userId);
        if (postDelError) {
          console.warn('Failed to delete linked social post in Supabase:', postDelError.message);
        }

        const { error: mealDelError } = await supabase
          .from('meals')
          .delete()
          .eq('id', id)
          .eq('user_id', userId);
        if (mealDelError) {
          console.warn('Failed to delete meal in Supabase:', mealDelError.message);
        }

        void fetchPublicPosts(userId);
      } catch (err) {
        console.warn('Failed to delete meal in Supabase:', err);
      }
    }
  };

  const updateMeal = async (id: string, updatedFields: Partial<Omit<MealItem, 'id' | 'logged'>>) => {
    const existing = todayMeals.find((meal) => meal.id === id);
    if (!existing) return;
    const nextPhotoUrl =
      updatedFields.photo_url !== undefined
        ? updatedFields.photo_url
        : updatedFields.photoUrl !== undefined
          ? updatedFields.photoUrl
          : existing.photo_url ?? existing.photoUrl ?? null;
    const merged = {
      ...existing,
      ...updatedFields,
      photo_url: nextPhotoUrl,
      photoUrl: nextPhotoUrl,
      imageUrl: updatedFields.imageUrl ?? nextPhotoUrl ?? existing.imageUrl,
      image: updatedFields.image ?? nextPhotoUrl ?? existing.image,
      id: existing.id,
      logged: existing.logged,
    };
    const rawPortion = Number(merged.portionMultiplier);
    const normalizedPortion =
      Number.isFinite(rawPortion) && rawPortion > 0 ? Math.round(rawPortion * 100) / 100 : 1;
    const updatedMeal: MealItem = {
      ...merged,
      name: stripTranslatedChinese(merged.name) || merged.name,
      portionMultiplier: normalizedPortion,
    };
    setTodayMeals((prev) => {
      const updated = prev.map((meal) => (meal.id === id ? updatedMeal : meal));
      try { localStorage.setItem('caloriesnap_today_meals', JSON.stringify(updated)); } catch { }
      return updated;
    });
    if (isSupabaseConfigured && userId && !id.startsWith('m_')) {
      try {
        const { error } = await supabase.from('meals').update({
          name: updatedMeal.name,
          category: updatedMeal.category,
          calories: Math.round(updatedMeal.kcal),
          protein_g: Number(updatedMeal.protein) || 0,
          carbs_g: Number(updatedMeal.carbs) || 0,
          fat_g: Number(updatedMeal.fat) || 0,
          portion_multiplier: normalizedPortion,
          image_url: updatedMeal.imageUrl || updatedMeal.image || null,
          photo_url: nextPhotoUrl,
        }).eq('id', id).eq('user_id', userId);
        if (error) console.warn('Supabase meal update error:', error.message);
        if (updatedFields.location !== undefined) {
          const nextLocationName = updatedFields.location.trim() || null;
          const { error: postLocError } = await supabase
            .from('social_posts')
            .update({ location_name: nextLocationName })
            .eq('meal_id', id)
            .eq('user_id', userId);
          if (postLocError) console.warn('Supabase social post location update error:', postLocError.message);
          else void fetchPublicPosts(userId);
        }
      } catch (error) { console.warn('Failed to update meal in Supabase:', error); }
    }
    showToast(`Updated "${updatedMeal.name}" (${updatedMeal.kcal} kcal)`);
    return { success: true };
  };

  // Weight Tracking Actions
  const fetchWeightLogs = async (timeframe: '7D' | '30D' | 'All' = '7D') => {
    if (!userId) return weightLogs;
    const logs = await weightService.fetchWeightLogs(userId, timeframe);
    setWeightLogs(logs);
    return logs;
  };

  const deleteWeightLog = async (id: string) => {
    const ok = await weightService.deleteWeightLog(id, userId || '');
    if (ok) {
      setWeightLogs((prev) => prev.filter((l) => l.id !== id));
      showToast('Weight log deleted.');
      return { success: true };
    }
    return { success: false, error: 'Failed to delete weight log' };
  };

  // Profile Update Action
  type ProfilePatch = Partial<{
    name: string;
    username: string;
    bio: string;
    targetWeight: number;
    currentWeight: number;
    calorieGoal: number;
    proteinGoal: number;
    carbsGoal: number;
    fatGoal: number;
    isCustomTarget: boolean;
  }>;

  const calculatedTargets: DailyTargets = calculateTargetsFromProfile({
    gender: userGender,
    age: userAge,
    heightCm: userHeightCm,
    weightKg: currentWeight,
    targetWeightKg: targetWeight,
    activityLevel,
  });

  const updateProfile = async (
    rawPatch: ProfilePatch,
    options: { silent?: boolean } = {}
  ): Promise<boolean> => {
    const patch: ProfilePatch = { ...rawPatch };
    const nextIsCustom = patch.isCustomTarget ?? isCustomTarget;
    const weightChanged =
      (patch.currentWeight !== undefined && patch.currentWeight !== currentWeight) ||
      (patch.targetWeight !== undefined && patch.targetWeight !== targetWeight);
    const goalsInPatch =
      patch.calorieGoal !== undefined ||
      patch.proteinGoal !== undefined ||
      patch.carbsGoal !== undefined ||
      patch.fatGoal !== undefined;

    if (weightChanged && !goalsInPatch && !nextIsCustom) {
      const recalculated = calculateTargetsFromProfile({
        gender: userGender,
        age: userAge,
        heightCm: userHeightCm,
        weightKg: patch.currentWeight ?? currentWeight,
        targetWeightKg: patch.targetWeight ?? targetWeight,
        activityLevel,
      });
      patch.calorieGoal = recalculated.kcal;
      patch.proteinGoal = recalculated.protein;
      patch.carbsGoal = recalculated.carbs;
      patch.fatGoal = recalculated.fat;
    }

    if (patch.name !== undefined) setUserName(patch.name);
    if (patch.username !== undefined) setUserHandle(patch.username);
    if (patch.bio !== undefined) setUserBio(patch.bio);
    if (patch.targetWeight !== undefined) setTargetWeight(patch.targetWeight);
    if (patch.currentWeight !== undefined) {
      setCurrentWeight(patch.currentWeight);
      const hM = (userHeightCm || 165) / 100;
      const calculatedBmi = Math.round((patch.currentWeight / (hM * hM)) * 10) / 10;
      if (calculatedBmi > 10 && calculatedBmi < 60) setBmi(calculatedBmi);
    }
    if (patch.calorieGoal !== undefined) setCalorieGoal(patch.calorieGoal);
    if (patch.proteinGoal !== undefined) setProteinGoal(patch.proteinGoal);
    if (patch.carbsGoal !== undefined) setCarbsGoal(patch.carbsGoal);
    if (patch.fatGoal !== undefined) setFatGoal(patch.fatGoal);
    if (patch.isCustomTarget !== undefined) setIsCustomTarget(patch.isCustomTarget);
    if (patch.currentWeight || patch.calorieGoal) {
      setHasCompletedOnboarding(true);
      try { localStorage.setItem('caloriesnap_onboarding_completed', 'true'); } catch { }
    }

    try {
      const prev = JSON.parse(localStorage.getItem('caloriesnap_profile_cache') || '{}');
      localStorage.setItem('caloriesnap_profile_cache', JSON.stringify({
        ...prev,
        ...patch,
      }));
    } catch { }

    if (!options.silent) showToast('Profile & Goals updated!');

    if (isSupabaseConfigured && userId) {
      try {
        const updatePayload: Record<string, any> = {
          updated_at: new Date().toISOString(),
        };
        if (patch.name !== undefined) updatePayload.full_name = patch.name;
        if (patch.username !== undefined) updatePayload.username = patch.username;
        if (patch.bio !== undefined) updatePayload.bio = patch.bio;
        if (patch.targetWeight !== undefined) updatePayload.target_weight_kg = patch.targetWeight;
        if (patch.currentWeight !== undefined) updatePayload.current_weight_kg = patch.currentWeight;
        if (patch.calorieGoal !== undefined) updatePayload.daily_calorie_target = patch.calorieGoal;
        if (patch.proteinGoal !== undefined) updatePayload.target_protein_g = patch.proteinGoal;
        if (patch.carbsGoal !== undefined) updatePayload.target_carbs_g = patch.carbsGoal;
        if (patch.fatGoal !== undefined) updatePayload.target_fat_g = patch.fatGoal;
        if (patch.isCustomTarget !== undefined) updatePayload.is_custom_target = patch.isCustomTarget;

        let { error } = await supabase
          .from('profiles')
          .update(updatePayload)
          .eq('id', userId);

        if (error && 'is_custom_target' in updatePayload && /is_custom_target/i.test(error.message)) {
          console.warn('profiles.is_custom_target missing; run database/member3_custom_target.sql');
          delete updatePayload.is_custom_target;
          ({ error } = await supabase
            .from('profiles')
            .update(updatePayload)
            .eq('id', userId));
        }

        if (error) {
          console.warn('Supabase profile update warning:', error.message);
        }
      } catch (err) {
        console.warn('Failed to persist profile to Supabase:', err);
      }
    }
    return true;
  };

  const setCustomTargets = async (
    t: DailyTargets
  ): Promise<{ success: boolean; errors?: Record<string, string> }> => {
    const clean: DailyTargets = {
      kcal: Math.round(Number(t.kcal)),
      protein: Math.round(Number(t.protein)),
      carbs: Math.round(Number(t.carbs)),
      fat: Math.round(Number(t.fat)),
    };
    const errors = validateTargets(clean, userGender);
    if (Object.keys(errors).length > 0) {
      return { success: false, errors: errors as Record<string, string> };
    }
    await updateProfile(
      {
        calorieGoal: clean.kcal,
        proteinGoal: clean.protein,
        carbsGoal: clean.carbs,
        fatGoal: clean.fat,
        isCustomTarget: true,
      },
      { silent: true }
    );
    showToast('Custom daily target saved');
    return { success: true };
  };

  const resetToCalculatedTargets = async () => {
    await updateProfile(
      {
        calorieGoal: calculatedTargets.kcal,
        proteinGoal: calculatedTargets.protein,
        carbsGoal: calculatedTargets.carbs,
        fatGoal: calculatedTargets.fat,
        isCustomTarget: false,
      },
      { silent: true }
    );
    showToast('Target reset to your calculated target');
  };

  const updatePreferences = async (patch: Partial<AppPreferences>) => {
    const next = { ...preferences, ...patch };
    setPreferences(next);
    try { localStorage.setItem('caloriesnap_preferences', JSON.stringify(next)); } catch { }
    if (isSupabaseConfigured && userId) {
      const { error } = await supabase.from('profiles').update({ app_preferences: next }).eq('id', userId);
      if (error) console.warn('Preferences saved on this device only:', error.message);
    }
  };

  const changePassword = async (
    currentPassword: string,
    newPassword: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (!isSupabaseConfigured || !userId || !userEmail) {
      return { success: false, error: 'Please sign in to change your password.' };
    }
    const { error: checkError } = await supabase.auth.signInWithPassword({
      email: userEmail,
      password: currentPassword,
    });
    if (checkError) {
      return { success: false, error: 'Current password is incorrect. If you signed up with Google, use "Forgot password" on the login page to set one.' };
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) return { success: false, error: error.message };
    return { success: true };
  };

  const uploadAvatar = async (file: File): Promise<{ success: boolean; error?: string }> => {
    if (!file.type.startsWith('image/')) return { success: false, error: 'Please choose an image file.' };
    if (file.size > 2 * 1024 * 1024) return { success: false, error: 'Image must be 2 MB or smaller.' };
    if (!isSupabaseConfigured || !userId) return { success: false, error: 'Please sign in to upload a photo.' };

    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
    const path = `${userId}/avatar-${Date.now()}.${ext}`;
    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(path, file, { upsert: true, contentType: file.type });
    if (uploadError) return { success: false, error: `Upload failed: ${uploadError.message}` };

    const { data } = supabase.storage.from('avatars').getPublicUrl(path);
    const url = data.publicUrl;
    const { error } = await supabase.from('profiles').update({ avatar_url: url }).eq('id', userId);
    if (error) return { success: false, error: error.message };

    setAvatarUrl(url);
    try {
      const prev = JSON.parse(localStorage.getItem('caloriesnap_profile_cache') || '{}');
      localStorage.setItem('caloriesnap_profile_cache', JSON.stringify({ ...prev, avatar_url: url }));
    } catch { }
    return { success: true };
  };

  const signOut = async () => {
    await authService.signOut();
    setUserId(null);
    setUserEmail('');
    setUserName('CalorieSnap User');
    setUserHandle('@user');
    setUserBio('');
    setTodayMeals([]);
    setWeightHistory([]);
    setCapturedMeal(null);
    setEditingMeal(null);
    setWaterMl(0);
    setStepsCount(0);
    setWorkoutMins(0);
    setBurnedKcal(0);
    setHasCompletedOnboarding(null);
    setAvatarUrl(null);
    setPreferences(DEFAULT_PREFERENCES);
    setIsCustomTarget(false);
    try {
      localStorage.removeItem('caloriesnap_preferences');
      localStorage.removeItem('caloriesnap_profile_cache');
      localStorage.removeItem('caloriesnap_onboarding_data');
      localStorage.removeItem('caloriesnap_today_meals');
      localStorage.removeItem('caloriesnap_today_metrics');
      localStorage.removeItem('caloriesnap_weight_history');
    } catch { }
    showToast('Signed out successfully.');
  };

  const deleteAccount = async (): Promise<{ success: boolean; error?: string }> => {
    if (!isSupabaseConfigured || !userId) {
      return { success: false, error: 'Please sign in to delete your account.' };
    }
    try {
      const { data: files } = await supabase.storage.from('avatars').list(userId);
      if (files && files.length > 0) {
        await supabase.storage.from('avatars').remove(files.map((f) => `${userId}/${f.name}`));
      }
    } catch { }

    const { error } = await supabase.rpc('delete_own_account');
    if (error) {
      console.warn('delete_own_account failed:', error.message);
      return { success: false, error: 'Your account could not be deleted. Please try again later.' };
    }
    await signOut();
    return { success: true };
  };

  // Claim Voucher
  const claimVoucher = (voucher: VoucherItem) => {
    if (snapPoints < voucher.points) {
      return { success: false, message: `Need ${voucher.points - snapPoints} more SnapPoints to claim this voucher.` };
    }
    setSnapPoints((p) => p - voucher.points);
    const code = `SNAP-${voucher.brand.substring(0, 3).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
    const claimed: ClaimedVoucher = {
      id: `c_${Date.now()}`,
      brand: voucher.brand,
      title: voucher.title,
      code,
      expiry: '31 Dec 2026',
    };
    setClaimedVouchers((prev) => [claimed, ...prev]);
    showToast(`Claimed ${voucher.title}! Code: ${code}`);

    if (isSupabaseConfigured && userId) {
      supabase.from('claimed_vouchers').insert({
        user_id: userId,
        voucher_id: voucher.id,
        voucher_code: code,
        expires_at: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString(),
      }).then(() => { });
    }

    return { success: true, message: `Claimed! Voucher added to My Wallet.` };
  };

  // Social actions
  const toggleLikePost = async (postId: string, isDiscover = false) => {
    const setter = isDiscover ? setDiscoverPosts : setFollowingPosts;
    let willLike = false;
    setter((prev) =>
      prev.map((p) => {
        if (p.id === postId) {
          willLike = !p.liked;
          return { ...p, liked: willLike, likes: willLike ? p.likes + 1 : Math.max(0, p.likes - 1) };
        }
        return p;
      })
    );

    if (isSupabaseConfigured && userId && !postId.startsWith('p') && !postId.startsWith('d')) {
      try {
        if (willLike) {
          await supabase.from('post_likes').insert({ post_id: postId, user_id: userId });
        } else {
          await supabase.from('post_likes').delete().eq('post_id', postId).eq('user_id', userId);
        }
      } catch (err) {
        console.warn('Failed to persist post like to Supabase:', err);
      }
    }
  };

  const addPostComment = async (postId: string, comment: string, isDiscover = false) => {
    if (!comment.trim()) return;
    const cleanComment = comment.trim();
    const setter = isDiscover ? setDiscoverPosts : setFollowingPosts;
    setter((prev) =>
      prev.map((p) => {
        if (p.id === postId) {
          return { ...p, comments: [...p.comments, `${userHandle}  ${cleanComment}`] };
        }
        return p;
      })
    );
    showToast('Comment posted!');

    if (isSupabaseConfigured && userId && !postId.startsWith('p') && !postId.startsWith('d')) {
      try {
        await supabase.from('post_comments').insert({
          post_id: postId,
          user_id: userId,
          content: cleanComment,
        });
      } catch (err) {
        console.warn('Failed to persist post comment to Supabase:', err);
      }
    }
  };

  const nudgeMember = (memberName: string) => {
    setGroupMembers((prev) =>
      prev.map((m) => (m.name === memberName ? { ...m, nudged: true } : m))
    );
    showToast(`Nudged ${memberName} to log dinner!`);
  };

  return (
    <AppContext.Provider
      value={{
        userId,
        userEmail,
        userName,
        userHandle,
        userBio,
        streakDays,
        snapPoints,
        followersCount,
        followingCount,
        groupsCount,
        currentWeight,
        targetWeight,
        weightHistory,
        bmi,
        calorieGoal,
        proteinGoal,
        carbsGoal,
        fatGoal,
        isCustomTarget,
        calculatedTargets,
        userGender,
        setCustomTargets,
        resetToCalculatedTargets,
        hasCompletedOnboarding,
        setHasCompletedOnboarding,
        setCurrentUser,
        updateProfile,
        signOut,
        changePassword,
        deleteAccount,
        preferences,
        updatePreferences,
        avatarUrl,
        uploadAvatar,

        consumedKcal,
        burnedKcal,
        proteinGrams,
        carbsGrams,
        fatsGrams,
        waterMl,
        stepsCount,
        workoutMins,
        workoutLabel,
        logWorkout,
        todayMeals,
        capturedMeal,
        setCapturedMeal,
        editingMeal,
        setEditingMeal,
        addWater,
        addSteps,
        logWeight,
        logMeal,
        updateMeal,
        deleteMeal,

        claimedVouchers,
        availableVouchers,
        claimVoucher,

        followingPosts,
        discoverPosts,
        groupMembers,
        toggleLikePost,
        addPostComment,
        nudgeMember,

        toastMessage,
        showToast,
        reloadUserData: loadUserData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}