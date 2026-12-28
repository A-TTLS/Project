import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, SafeAreaView } from 'react-native-web';
import { AppProvider, useApp } from './context/AppContext';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import MeasurementsPage from './pages/MeasurementsPage';
import ActivityPage from './pages/ActivityPage';
import HomeScreen from './screens/HomeScreen';
import ScanScreen from './screens/ScanScreen';
import ScanResultScreen from './screens/ScanResultScreen';
import SocialScreen from './screens/SocialScreen';
import TrendScreen from './screens/TrendScreen';
import ProfileScreen from './screens/ProfileScreen';
import WorkoutScreen from './screens/WorkoutScreen';
import RewardsScreen from './screens/RewardsScreen';
import PasswordResetPage from './pages/PasswordResetPage';
import { Txt, c } from './ui';
import type { ActivityLevel, UserMeasurements, UserProfile } from './services/authService';
import { ProfileViewerProvider } from './components/ProfileViewer';
import { checkSupabaseHealth, supabase } from './services/supabaseClient';
import {
  getNextDueReminder,
  markReminderSent,
  sendBrowserNotification,
  type ActiveReminderNotification,
} from './services/reminderService';
import { syncNativeMealReminders } from './services/nativeNotificationsService';
import { registerPushServiceWorker } from './services/webPushClientService';

// Opened from a password-reset email? Read this before Supabase clears the
// link's #...type=recovery part from the address bar.
const OPENED_FROM_RESET_LINK =
  typeof window !== 'undefined' && /type=recovery/.test(window.location.hash + window.location.search);

// Screens that need a signed-in user
const APP_SCREENS = new Set([
  'Home', 'Social', 'Social · Following', 'Social · Discover', 'Social · Groups',
  'Scan', 'Scan Result', 'Trend', 'Trend · Analytics', 'Trend · Calendar',
  'Profile', 'Rewards', 'Profile Setup', 'Workouts', 'Workouts · Log',
]);

// Sign-in and onboarding screens. Moving between these and the app replaces the history
// entry, so the phone's back button never returns to Login after signing in.
const AUTH_SCREENS = new Set([
  'Landing Page', 'landing', 'Login', 'login', 'Register', 'Forgot Password', 'Reset Password', 'Profile Setup',
]);

function AppContent() {
  const [currentScreen, setScreenState] = useState(OPENED_FROM_RESET_LINK ? 'Reset Password' : 'Landing Page');
  const screenRef = useRef(currentScreen);

  // Each screen change adds a browser history entry, so the phone's back button/gesture
  // goes to the previous screen instead of leaving the app.
  const setCurrentScreen = useCallback((next: string | ((prev: string) => string)) => {
    const prev = screenRef.current;
    const target = typeof next === 'function' ? next(prev) : next;
    if (!target || target === prev) return;
    try {
      if (AUTH_SCREENS.has(prev) !== AUTH_SCREENS.has(target)) window.history.replaceState({ screen: target }, '');
      else window.history.pushState({ screen: target }, '');
    } catch { /* history unavailable */ }
    screenRef.current = target;
    setScreenState(target);
    window.scrollTo?.(0, 0);
  }, []);

  useEffect(() => {
    try { window.history.replaceState({ screen: screenRef.current }, ''); } catch { /* ignore */ }
    const onPop = (e: PopStateEvent) => {
      const s = e.state?.screen;
      if (typeof s === 'string') {
        screenRef.current = s;
        setScreenState(s);
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  // null = still checking the saved session
  const [hasSession, setHasSession] = useState<boolean | null>(null);

  // Signed-in users skip the Landing page; signed-out users never see app screens
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const signedIn = Boolean(data.session);
      setHasSession(signedIn);
      if (signedIn && !OPENED_FROM_RESET_LINK) {
        setCurrentScreen((prev) => (prev === 'Landing Page' ? 'Home' : prev));
      }
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setHasSession(Boolean(session));
      if (event === 'SIGNED_OUT') setCurrentScreen('Landing Page');
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // A password-reset link signs the user in with a recovery session; show the new-password form.
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setCurrentScreen('Reset Password');
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Check Supabase Backend Health on load
  useEffect(() => {
    checkSupabaseHealth().then((res) => {
      console.log(`[CalorieSnap] Supabase Backend: ${res.connected ? '🟢 CONNECTED' : '🔴 OFFLINE'} (${res.message})`);
    });
  }, []);

  // Onboarding state - blank initial inputs for real user biometrics
  const [user, setUser] = useState<UserProfile | null>(null);
  const [measurements, setMeasurements] = useState<UserMeasurements>({
    gender: '' as any,
    age: '',
    height: '',
    weight: '',
    target: '',
    units: 'metric',
  });
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>('moderate');

  const {
    toastMessage,
    reloadUserData,
    userId,
    hasCompletedOnboarding,
    todayMeals,
    waterMl,
    addWater,
    preferences,
  } = useApp();
  const hasAutoRedirected = useRef(false);
  const [activeReminder, setActiveReminder] = useState<ActiveReminderNotification | null>(null);

  // Schedule gentle meal & water reminders (9:00 AM Breakfast, 1:00 PM Lunch, 7:00 PM Dinner + Water)
  useEffect(() => {
    if (!hasSession || !userId || preferences.mealReminders === false) return;
    if (!APP_SCREENS.has(currentScreen)) return;

    const evaluateReminders = () => {
      const due = getNextDueReminder({
        todayMeals,
        waterMl,
        waterGoalMl: preferences.waterGoalMl,
      });
      if (due) {
        markReminderSent(due.slotId);
        sendBrowserNotification(due);
        setActiveReminder(due);
      }
    };

    const initialTimer = window.setTimeout(evaluateReminders, 1200);
    const intervalId = window.setInterval(evaluateReminders, 60_000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') evaluateReminders();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [hasSession, userId, currentScreen, todayMeals, waterMl, preferences.mealReminders, preferences.waterGoalMl]);

  // Register PWA Service Worker on web so background Web Push works when app is closed
  useEffect(() => {
    void registerPushServiceWorker();
  }, []);

  // Keep native Android/iOS Capacitor OS-level alarms (9 AM, 1 PM, 7 PM) synced when meals/prefs change
  useEffect(() => {
    if (!hasSession || !userId) return;
    void syncNativeMealReminders({
      enabled: preferences.mealReminders !== false,
      todayMeals,
      waterMl,
      waterGoalMl: preferences.waterGoalMl,
    });
  }, [hasSession, userId, todayMeals, waterMl, preferences.mealReminders, preferences.waterGoalMl]);

  // Listen for manual preview triggers from ReminderSheet
  useEffect(() => {
    const onPreview = (e: Event) => {
      const custom = e as CustomEvent<ActiveReminderNotification>;
      if (custom.detail) setActiveReminder(custom.detail);
    };
    window.addEventListener('caloriesnap:preview-reminder', onPreview);
    return () => window.removeEventListener('caloriesnap:preview-reminder', onPreview);
  }, []);

  // Auto-route first-time Google sign-up / login to Profile Setup once if biometrics not yet completed
  useEffect(() => {
    if (!userId) {
      hasAutoRedirected.current = false;
      return;
    }

    if (!hasAutoRedirected.current && hasCompletedOnboarding === false && !OPENED_FROM_RESET_LINK) {
      hasAutoRedirected.current = true;
      console.log('[CalorieSnap Auth] First-time login detected without biometrics — routing to Profile Setup');
      setCurrentScreen('Profile Setup');
    }
  }, [userId, hasCompletedOnboarding]);


  const renderActiveScreen = () => {
    if (hasSession === false && APP_SCREENS.has(currentScreen)) {
      return (
        <LandingPage
          onNavigate={(page) => {
            if (page === 'login') setCurrentScreen('Login');
            else if (page === 'register') setCurrentScreen('Register');
            else setCurrentScreen('Landing Page');
          }}
        />
      );
    }
    switch (currentScreen) {
      // Main App Wireframes
      case 'Home':
        return <HomeScreen onNavigate={setCurrentScreen} />;
      case 'Social':
      case 'Social · Following':
        return <SocialScreen onNavigate={setCurrentScreen} initialTab={0} />;
      case 'Social · Discover':
        return <SocialScreen onNavigate={setCurrentScreen} initialTab={1} />;
      case 'Social · Groups':
        return <SocialScreen onNavigate={setCurrentScreen} initialTab={2} />;
      case 'Scan':
        return <ScanScreen onNavigate={setCurrentScreen} />;
      case 'Scan Result':
        return <ScanResultScreen onNavigate={setCurrentScreen} />;
      case 'Trend':
      case 'Trend · Analytics':
        return <TrendScreen onNavigate={setCurrentScreen} initialTab={0} />;
      case 'Trend · Calendar':
        return <TrendScreen onNavigate={setCurrentScreen} initialTab={1} />;
      case 'Profile':
        return (
          <ProfileScreen
            onNavigate={setCurrentScreen}
            onLogOut={() => setCurrentScreen('Landing Page')}
          />
        );
      case 'Rewards':
        return <RewardsScreen onNavigate={setCurrentScreen} />;
      case 'Workouts':
        return <WorkoutScreen onNavigate={setCurrentScreen} />;
      case 'Workouts · Log':
        return <WorkoutScreen onNavigate={setCurrentScreen} openLog />;

      // Onboarding & Auth Flow
      case 'Landing Page':
      case 'landing':
        return (
          <LandingPage
            onNavigate={(page) => {
              if (page === 'login') setCurrentScreen('Login');
              else if (page === 'register') setCurrentScreen('Register');
              else setCurrentScreen('Landing Page');
            }}
          />
        );
      case 'Login':
      case 'login':
        return (
          <LoginPage
            onGoBack={() => setCurrentScreen('Landing Page')}
            onGoToRegister={() => setCurrentScreen('Register')}
            onForgotPassword={() => setCurrentScreen('Forgot Password')}
            onSignedIn={() => {
              if (hasCompletedOnboarding === false) {
                setCurrentScreen('Profile Setup');
              } else {
                setCurrentScreen('Home');
              }
            }}
          />
        );
      case 'Forgot Password':
        return (
          <PasswordResetPage
            mode="request"
            onGoBack={() => setCurrentScreen('Login')}
            onDone={() => setCurrentScreen('Home')}
          />
        );
      case 'Reset Password':
        return (
          <PasswordResetPage
            mode="update"
            onGoBack={() => setCurrentScreen('Login')}
            onDone={async () => {
              await reloadUserData();
              setCurrentScreen('Home');
            }}
          />
        );
      case 'Register':
      case 'register':
        return (
          <RegisterPage
            onCreated={(newUser) => {
              setUser(newUser);
              setCurrentScreen('Profile Setup');
            }}
            onGoBack={() => setCurrentScreen('Landing Page')}
            onGoToLogin={() => setCurrentScreen('Login')}
          />
        );
      case 'Profile Setup':
      case 'measurements':
        return (
          <MeasurementsPage
            initialValues={measurements}
            onBack={() => setCurrentScreen('Home')}
            onChange={setMeasurements}
            onContinue={() => setCurrentScreen('Activity Setup')}
          />
        );
      case 'Activity Setup':
      case 'activity':
        return (
          <ActivityPage
            level={activityLevel}
            measurements={measurements}
            onBack={() => setCurrentScreen('Profile Setup')}
            onComplete={async () => {
              await reloadUserData();
              setCurrentScreen('Home');
            }}
            onLevelChange={setActivityLevel}
          />
        );

      default:
        return <HomeScreen onNavigate={setCurrentScreen} />;
    }
  };

  return (
    <View style={{ minHeight: '100vh', width: '100%', backgroundColor: c.bg, display: 'flex', flexDirection: 'column' }}>
      {/* Gentle Meal & Water Reminder Banner (9 AM Breakfast · 1 PM Lunch · 7 PM Dinner + Water) */}
      {activeReminder && (
        <div
          role="status"
          aria-live="polite"
          className="result-tooltip-pop"
          style={{
            position: 'fixed',
            top: 'calc(14px + env(safe-area-inset-top, 0px))',
            left: 14,
            right: 14,
            zIndex: 10001,
            display: 'flex',
            justifyContent: 'center',
            pointerEvents: 'none',
          }}
        >
          <div
            className="scan-glass"
            style={{
              width: '100%',
              maxWidth: 440,
              pointerEvents: 'auto',
              borderRadius: 22,
              padding: '13px 15px',
              background: 'rgba(255, 255, 255, 0.96)',
              border: '1.5px solid var(--scan-yellow-end)',
              boxShadow: '0 14px 36px rgba(27, 35, 64, 0.18)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              boxSizing: 'border-box',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 13,
                  background: 'linear-gradient(135deg, var(--scan-yellow-start), var(--scan-yellow-end))',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 19,
                  flexShrink: 0,
                }}
              >
                {activeReminder.emoji}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--scan-navy)' }}>
                  {activeReminder.title}
                </div>
                <div style={{ fontSize: 12, color: 'var(--scan-muted)', marginTop: 2, lineHeight: 1.4 }}>
                  {activeReminder.body}
                </div>
              </div>
              <button
                type="button"
                aria-label="Dismiss reminder"
                onClick={() => setActiveReminder(null)}
                style={{
                  border: 'none',
                  background: 'rgba(27, 35, 64, 0.07)',
                  color: 'var(--scan-navy)',
                  width: 26,
                  height: 26,
                  borderRadius: '50%',
                  fontSize: 13,
                  fontWeight: 800,
                  cursor: 'pointer',
                  flexShrink: 0,
                  padding: 0,
                }}
              >
                ×
              </button>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              {activeReminder.needsMeal && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveReminder(null);
                    setCurrentScreen('Scan');
                  }}
                  style={{
                    flex: 1,
                    height: 36,
                    borderRadius: 12,
                    border: 'none',
                    background: 'linear-gradient(135deg, var(--scan-yellow-start), var(--scan-yellow-end))',
                    color: 'var(--scan-navy)',
                    fontSize: 12,
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  Snap Meal
                </button>
              )}
              {activeReminder.needsWater && (
                <button
                  type="button"
                  onClick={() => {
                    addWater(250);
                    setActiveReminder(null);
                  }}
                  style={{
                    flex: 1,
                    height: 36,
                    borderRadius: 12,
                    border: '1px solid var(--scan-info-end)',
                    background: 'linear-gradient(135deg, var(--scan-info-start), var(--scan-info-end))',
                    color: 'var(--scan-info-ink)',
                    fontSize: 12,
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  +250 ml Water 💧
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Live Toast Alert Notification */}
      {toastMessage && (
        <View
          style={{
            position: 'fixed' as any,
            top: 'calc(16px + env(safe-area-inset-top))' as any,
            left: 20,
            right: 20,
            zIndex: 10000,
            alignItems: 'center',
            pointerEvents: 'none' as any,
          }}
        >
          <View
            accessibilityRole={'alert' as any}
            style={{
              maxWidth: 440,
              backgroundColor: '#1e293b',
              paddingVertical: 10,
              paddingHorizontal: 18,
              borderRadius: 24,
              boxShadow: '0 6px 18px rgba(0,0,0,0.25)',
              borderWidth: 1,
              borderColor: '#334155',
            }}
          >
            <Txt s={12} w="600" color="#fff">
              {toastMessage}
            </Txt>
          </View>
        </View>
      )}

      {/* Active Screen Rendering */}
      <View style={{ flex: 1, width: '100%', position: 'relative' }}>
        {renderActiveScreen()}
      </View>
    </View>
  );
}

export default function App() {
  return (
    <AppProvider>
      {/* SCRUM-79: lets any screen open another user's profile */}
      <ProfileViewerProvider>
        <AppContent />
      </ProfileViewerProvider>
    </AppProvider>
  );
}
