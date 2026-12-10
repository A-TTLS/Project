import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, ScrollView, Pressable, SafeAreaView } from 'react-native-web';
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
import RewardsScreen from './screens/RewardsScreen';
import PasswordResetPage from './pages/PasswordResetPage';
import { Txt, Row, c } from './ui';
import type { ActivityLevel, UserMeasurements, UserProfile } from './services/authService';
import { checkSupabaseHealth, supabase } from './services/supabaseClient';

// Opened from a password-reset email? Read this before Supabase clears the
// link's #...type=recovery part from the address bar.
const OPENED_FROM_RESET_LINK =
  typeof window !== 'undefined' && /type=recovery/.test(window.location.hash + window.location.search);

// The wireframe switcher is a team tool: shown in `npm run dev` or with ?prototype=1, hidden for real users.
const PROTOTYPE_MODE =
  import.meta.env.DEV || (typeof window !== 'undefined' && /[?&]prototype=1(&|$)/.test(window.location.search));

// Screens that need a signed-in user
const APP_SCREENS = new Set([
  'Home', 'Social', 'Social · Following', 'Social · Discover', 'Social · Groups',
  'Scan', 'Scan Result', 'Trend', 'Trend · Analytics', 'Trend · Calendar',
  'Profile', 'Rewards', 'Profile Setup',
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
  const [dbStatus, setDbStatus] = useState<'checking' | 'connected' | 'offline'>('checking');
  const [showNavSwitcher, setShowNavSwitcher] = useState(PROTOTYPE_MODE);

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
      setDbStatus(res.connected ? 'connected' : 'offline');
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

  const { toastMessage, reloadUserData, userId, hasCompletedOnboarding } = useApp();
  const hasAutoRedirected = useRef(false);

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

  const allScreens = [
    'Home',
    'Social',
    'Scan',
    'Scan Result',
    'Trend',
    'Trend · Calendar',
    'Profile',
    'Rewards',
    'Landing Page',
    'Login',
    'Register',
    'Profile Setup',
  ];

  const renderActiveScreen = () => {
    if (hasSession === false && !PROTOTYPE_MODE && APP_SCREENS.has(currentScreen)) {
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
      {/* Top Prototype Wireframe Navigation Bar (team/demo builds only) */}
      {PROTOTYPE_MODE && (
      <View
        style={{
          backgroundColor: '#fff',
          borderBottomWidth: 1,
          borderColor: c.line,
          paddingVertical: 6,
          zIndex: 100,
        }}
      >
        <Row style={{ justifyContent: 'space-between', paddingHorizontal: 12, alignItems: 'center' }}>
          <Row style={{ alignItems: 'center', gap: 6 }}>
            <View style={{
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: dbStatus === 'connected' ? '#22c55e' : dbStatus === 'checking' ? '#eab308' : '#ef4444'
            }} />
            <Txt s={11} w="700">CalorieSnap Prototype</Txt>
            <View style={{
              paddingHorizontal: 6,
              paddingVertical: 2,
              borderRadius: 4,
              backgroundColor: dbStatus === 'connected' ? '#dcfce7' : dbStatus === 'checking' ? '#fef9c3' : '#fee2e2',
              marginLeft: 4,
            }}>
              <Txt s={9} w="700" color={dbStatus === 'connected' ? '#15803d' : dbStatus === 'checking' ? '#a16207' : '#b91c1c'}>
                {dbStatus === 'connected' ? 'SUPABASE LIVE' : dbStatus === 'checking' ? 'CONNECTING...' : 'OFFLINE DEMO'}
              </Txt>
            </View>
          </Row>

          <Pressable
            onPress={() => setShowNavSwitcher(!showNavSwitcher)}
            style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, backgroundColor: c.bg }}
          >
            <Txt s={10} color={c.mute}>{showNavSwitcher ? '▲ Hide Switcher' : '▼ Wireframes'}</Txt>
          </Pressable>
        </Row>

        {showNavSwitcher && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ alignItems: 'center', paddingHorizontal: 12, paddingTop: 6, gap: 6 }}
          >
            {allScreens.map((name) => {
              const active = currentScreen === name || (name === 'Social' && currentScreen.startsWith('Social')) || (name === 'Trend' && currentScreen.startsWith('Trend'));
              return (
                <Pressable
                  key={name}
                  onPress={() => setCurrentScreen(name)}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 5,
                    borderRadius: 999,
                    backgroundColor: active ? c.yellow : '#f1f5f9',
                    borderWidth: 1,
                    borderColor: active ? c.ink : '#e2e8f0',
                    cursor: 'pointer' as any,
                  }}
                >
                  <Txt s={11} w={active ? '800' : '600'} color={active ? c.ink : '#475569'}>
                    {name}
                  </Txt>
                </Pressable>
              );
            })}
          </ScrollView>
        )}
      </View>
      )}

      {/* Live Toast Alert Notification */}
      {toastMessage && (
        <View
          style={{
            position: 'fixed' as any,
            top: !PROTOTYPE_MODE ? 'calc(16px + env(safe-area-inset-top))' as any : showNavSwitcher ? 80 : 45,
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
      <AppContent />
    </AppProvider>
  );
}
