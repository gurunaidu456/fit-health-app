import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Dumbbell,
  Home,
  LineChart,
  MessageSquareHeart,
  ScanLine,
  User,
  Utensils,
  X,
} from 'lucide-react';
import type {
  AuthMode,
  BodyMeasurement,
  BodyScanRecord,
  ChatMessage,
  DietPlan,
  DietPlanMeal,
  FitAppState,
  HealthProfile,
  MainTab,
  MealEntry,
  UserAccount,
  WorkoutPlan,
  WorkoutSession,
} from './types/fit';
import {
  buildCoachContextSummary,
  calculateNutritionTargets,
  clearFitState,
  createDemoState,
  createEmptyState,
  deleteLocalAccount,
  loadAccountState,
  loadFitState,
  saveFitState,
  todayIso,
} from './lib/storage';
import { onAuthStateChanged, signOut, type User as FirebaseUser } from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import { fetchAiHealthStatus } from './lib/api';
import { auth } from './lib/firebase';
import {
  addCloudMeals,
  clearCloudChatChannel,
  deleteCloudMeal,
  deleteCloudUserAccount,
  loadUserCloudState,
  saveCloudActiveWorkout,
  saveCloudBodyScan,
  saveCloudChatMessage,
  saveCloudDietPlan,
  saveCloudMeasurement,
  saveCloudProfile,
  saveCloudWeight,
  saveCloudWorkoutSession,
  setCloudWaterLog,
  updateCloudMeal,
  updateCloudPrivacy,
} from './lib/firestoreSync';
import { registerAndroidBackButton } from './lib/nativeBootstrap';
import { getPresetWorkout } from './data/exercises';
import { BrandLogo } from './components/BrandLogo';
import { SplashAndAuth } from './components/SplashAndAuth';
import { HealthOnboarding } from './components/HealthOnboarding';
import { HomeDashboard } from './components/HomeDashboard';
import { FoodDietSection } from './components/FoodDietSection';
import { BodyWorkoutSection } from './components/BodyWorkoutSection';
import { ProgressTracker } from './components/ProgressTracker';
import { CoachChatPanel } from './components/CoachChatPanel';
import { ProfileSettings } from './components/ProfileSettings';

const COACH_SUGGESTIONS = [
  'Review my week and suggest one improvement.',
  'What should I eat for dinner to hit my protein goal?',
  'Suggest a healthy Indian breakfast under 350 kcal.',
  'How do I improve my squat form safely?',
  'Give me vegetarian substitutes for chicken.',
];

export default function App() {
  const [state, setState] = useState<FitAppState>(() => loadFitState() || createEmptyState());
  const [authMode, setAuthMode] = useState<AuthMode>(() => {
    const existing = loadFitState();
    if (existing?.account && existing?.profile) return 'app';
    if (existing?.account) return 'onboarding';
    return 'splash';
  });
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [foodSubTabKey, setFoodSubTabKey] = useState<{ tab: 'scanner' | 'tracker' | 'planner' | 'water' | 'chat'; nonce: number }>({
    tab: 'scanner',
    nonce: 0,
  });
  const [workoutSubTabKey, setWorkoutSubTabKey] = useState<{ tab: 'scanner' | 'body-profile' | 'planner' | 'tracker'; nonce: number }>({
    tab: 'planner',
    nonce: 0,
  });
  const [scanSheetOpen, setScanSheetOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [accountBusy, setAccountBusy] = useState(false);
  const [cloudError, setCloudError] = useState('');
  const firebaseUserRef = useRef<FirebaseUser | null>(null);

  const isCloudUser = state.account?.provider === 'firebase-google' && Boolean(firebaseUserRef.current);

  const reportCloudError = useCallback((err: unknown, label: string) => {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[FIT Cloud Sync] ${label}:`, msg);
    setCloudError(`Cloud sync failed (${label}). Changes are kept locally for this session.`);
  }, []);

  const syncCloud = useCallback(
    (label: string, fn: (uid: string) => Promise<void>) => {
      const uid = firebaseUserRef.current?.uid;
      if (!uid || state.account?.provider !== 'firebase-google') return;
      void fn(uid).catch((err) => reportCloudError(err, label));
    },
    [state.account?.provider, reportCloudError]
  );

  const recheckAiStatus = useCallback(async (): Promise<boolean> => {
    const ok = await fetchAiHealthStatus();
    setAiConfigured(ok);
    return ok;
  }, []);

  useEffect(() => {
    let active = true;
    fetchAiHealthStatus().then((ok) => {
      if (active) setAiConfigured(ok);
    });
    return () => {
      active = false;
    };
  }, []);

  // Firebase Auth readiness gate & automatic cloud hydration
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      firebaseUserRef.current = user;
      if (!user) {
        setAuthReady(true);
        return;
      }
      setCloudLoading(true);
      setCloudError('');
      try {
        const cloudState = await loadUserCloudState(user);
        setState(cloudState);
        setAuthMode(cloudState.profile ? 'app' : 'onboarding');
        setActiveTab('home');
      } catch (err) {
        reportCloudError(err, 'loading account');
        const fallbackAccount: UserAccount = {
          id: user.uid,
          email: user.email || 'user@fit.cloud',
          provider: 'firebase-google',
          isDemo: false,
          createdAt: user.metadata.creationTime || new Date().toISOString(),
        };
        setState(createEmptyState(fallbackAccount));
        setAuthMode('onboarding');
      } finally {
        setCloudLoading(false);
        setAuthReady(true);
      }
    });
    return unsubscribe;
  }, [reportCloudError]);

  // Persist local sessions to localStorage (cloud sessions keep no body photos in Firestore)
  useEffect(() => {
    if (state.account && state.account.provider !== 'firebase-google') {
      saveFitState(state);
    }
  }, [state]);

  // Android hardware / gesture back-button handler
  const backStateRef = useRef({
    scanSheetOpen,
    editingProfile,
    activeTab,
    authMode,
  });
  backStateRef.current = {
    scanSheetOpen,
    editingProfile,
    activeTab,
    authMode,
  };

  useEffect(() => {
    return registerAndroidBackButton(() => {
      const curr = backStateRef.current;
      if (curr.scanSheetOpen) {
        setScanSheetOpen(false);
        return true;
      }
      if (curr.editingProfile) {
        setEditingProfile(false);
        return true;
      }
      if (curr.authMode === 'login' || curr.authMode === 'register' || curr.authMode === 'forgot') {
        setAuthMode(curr.authMode === 'forgot' ? 'login' : 'splash');
        return true;
      }
      if (curr.authMode === 'app' && curr.activeTab !== 'home') {
        setActiveTab('home');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return true;
      }
      // On home or splash root screen, let Capacitor minimize the app
      return false;
    });
  }, []);

  const navigate = (tab: MainTab, subTab?: string) => {
    setActiveTab(tab);
    setScanSheetOpen(false);
    if (tab === 'food' && subTab) {
      setFoodSubTabKey((prev) => ({
        tab: subTab as 'scanner' | 'tracker' | 'planner' | 'water' | 'chat',
        nonce: prev.nonce + 1,
      }));
    }
    if (tab === 'workout' && subTab) {
      setWorkoutSubTabKey((prev) => ({
        tab: subTab as 'scanner' | 'body-profile' | 'planner' | 'tracker',
        nonce: prev.nonce + 1,
      }));
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAuthenticated = (account: UserAccount, isGuest: boolean) => {
    setCloudError('');
    if (account.provider === 'firebase-google') {
      // onAuthStateChanged hydrates cloud state automatically
      return;
    }
    if (isGuest) {
      const demo = createDemoState();
      setState(demo);
      setAuthMode('app');
      setActiveTab('home');
      return;
    }
    const existingAccountData = loadAccountState(account.id);
    if (existingAccountData?.profile) {
      setState({ ...existingAccountData, account });
      setAuthMode('app');
      setActiveTab('home');
      return;
    }
    setState(createEmptyState(account));
    setAuthMode('onboarding');
  };

  const handleCompleteProfile = (profile: HealthProfile) => {
    const today = todayIso();
    const initialWeightEntry = { id: `w-${today}`, date: today, weightKg: profile.weightKg };
    const defaultWorkout =
      state.activeWorkout ||
      getPresetWorkout('Full body workout', profile.workoutExperience);
    const alreadyHasWeight = state.weightHistory.some((w) => w.date === today);

    setState((prev) => ({
      ...prev,
      profile,
      activeWorkout: prev.activeWorkout || defaultWorkout,
      weightHistory: prev.weightHistory.some((w) => w.date === today)
        ? prev.weightHistory
        : [...prev.weightHistory, initialWeightEntry],
    }));

    syncCloud('saving profile', async (uid) => {
      await saveCloudProfile(uid, profile);
      if (!state.activeWorkout) {
        await saveCloudActiveWorkout(uid, defaultWorkout);
      }
      if (!alreadyHasWeight) {
        await saveCloudWeight(uid, initialWeightEntry);
      }
    });

    setEditingProfile(false);
    setAuthMode('app');
    setActiveTab('home');
  };

  // Mutations
  const addMeals = (entries: MealEntry[]) => {
    setState((prev) => ({ ...prev, meals: [...entries, ...prev.meals] }));
    syncCloud('saving meals', (uid) => addCloudMeals(uid, entries));
  };

  const updateMeal = (meal: MealEntry) => {
    setState((prev) => ({
      ...prev,
      meals: prev.meals.map((m) => (m.id === meal.id ? meal : m)),
    }));
    syncCloud('updating meal', (uid) => updateCloudMeal(uid, meal));
  };

  const deleteMeal = (id: string) => {
    setState((prev) => ({
      ...prev,
      meals: prev.meals.filter((m) => m.id !== id),
    }));
    syncCloud('deleting meal', (uid) => deleteCloudMeal(uid, id));
  };

  const setDietPlan = (plan: DietPlan) => {
    setState((prev) => ({
      ...prev,
      dietPlan: plan,
      dietHistory: [plan, ...prev.dietHistory].slice(0, 12),
    }));
    syncCloud('saving diet plan', (uid) => saveCloudDietPlan(uid, plan));
  };

  const replaceDietMeal = (mealId: string, replacement: DietPlanMeal) => {
    const updatedPlan = state.dietPlan
      ? {
          ...state.dietPlan,
          meals: state.dietPlan.meals.map((m) => (m.id === mealId ? replacement : m)),
        }
      : null;
    if (!updatedPlan) return;
    setState((prev) => ({
      ...prev,
      dietPlan: updatedPlan,
    }));
    syncCloud('updating diet plan', (uid) => saveCloudDietPlan(uid, updatedPlan));
  };

  const updateWater = (glasses: number) => {
    const today = todayIso();
    setState((prev) => {
      const exists = prev.waterLogs.some((w) => w.date === today);
      const next = exists
        ? prev.waterLogs.map((w) => (w.date === today ? { ...w, glasses } : w))
        : [...prev.waterLogs, { date: today, glasses }];
      return { ...prev, waterLogs: next };
    });
    syncCloud('saving water intake', (uid) => setCloudWaterLog(uid, today, glasses));
  };

  const addWaterGlass = () => {
    const today = todayIso();
    const current = state.waterLogs.find((w) => w.date === today)?.glasses ?? 0;
    updateWater(Math.min(24, current + 1));
  };

  const saveBodyScan = (scan: BodyScanRecord) => {
    setState((prev) => ({
      ...prev,
      bodyScans: [scan, ...prev.bodyScans].slice(0, 15),
    }));
    syncCloud('saving body scan', (uid) => saveCloudBodyScan(uid, scan));
  };

  const saveMeasurement = (m: BodyMeasurement) => {
    let updatedProfile = state.profile;
    if (updatedProfile) {
      const updatedBase = { ...updatedProfile, heightCm: m.heightCm, weightKg: m.weightKg };
      const targets = calculateNutritionTargets(updatedBase);
      updatedProfile = { ...updatedBase, ...targets };
    }
    const weightEntry = { id: `w-${m.date}`, date: m.date, weightKg: m.weightKg };
    setState((prev) => ({
      ...prev,
      measurements: [...prev.measurements, m],
      weightHistory: [
        ...prev.weightHistory.filter((w) => w.date !== m.date),
        weightEntry,
      ],
      profile: updatedProfile,
    }));
    syncCloud('saving measurement', async (uid) => {
      await saveCloudMeasurement(uid, m);
      await saveCloudWeight(uid, weightEntry);
      if (updatedProfile) await saveCloudProfile(uid, updatedProfile);
    });
  };

  const addWeight = (weightKg: number, note?: string) => {
    const today = todayIso();
    let updatedProfile = state.profile;
    if (updatedProfile) {
      const updatedBase = { ...updatedProfile, weightKg };
      const targets = calculateNutritionTargets(updatedBase);
      updatedProfile = { ...updatedBase, ...targets };
    }
    const weightEntry = { id: `w-${today}`, date: today, weightKg, note };
    setState((prev) => ({
      ...prev,
      weightHistory: [
        ...prev.weightHistory.filter((w) => w.date !== today),
        weightEntry,
      ],
      profile: updatedProfile,
    }));
    syncCloud('saving weight', async (uid) => {
      await saveCloudWeight(uid, weightEntry);
      if (updatedProfile) await saveCloudProfile(uid, updatedProfile);
    });
  };

  const setActiveWorkout = (plan: WorkoutPlan) => {
    setState((prev) => ({ ...prev, activeWorkout: plan }));
    syncCloud('saving workout plan', (uid) => saveCloudActiveWorkout(uid, plan));
  };

  const completeWorkoutSession = (session: WorkoutSession) => {
    setState((prev) => ({
      ...prev,
      workoutHistory: [session, ...prev.workoutHistory],
    }));
    syncCloud('saving workout history', (uid) => saveCloudWorkoutSession(uid, session));
  };

  const appendChat = (msg: ChatMessage) => {
    setState((prev) => ({
      ...prev,
      chatMessages: [...prev.chatMessages, msg].slice(-60),
    }));
    syncCloud('saving chat message', (uid) => saveCloudChatMessage(uid, msg));
  };

  const clearChat = (channel: 'coach' | 'nutrition') => {
    setState((prev) => ({
      ...prev,
      chatMessages: prev.chatMessages.filter((m) => m.channel !== channel),
    }));
    syncCloud('clearing chat', (uid) => clearCloudChatChannel(uid, channel));
  };

  const handleLogout = async () => {
    setCloudError('');
    if (firebaseUserRef.current) {
      try {
        await signOut(auth);
      } catch (err) {
        reportCloudError(err, 'signing out');
      }
      firebaseUserRef.current = null;
    }
    clearFitState();
    setState(createEmptyState());
    setAuthMode('splash');
    setActiveTab('home');
  };

  const handleDeleteAccount = async () => {
    setCloudError('');
    if (state.account?.provider === 'firebase-google' && firebaseUserRef.current) {
      setAccountBusy(true);
      try {
        await deleteCloudUserAccount(firebaseUserRef.current);
        firebaseUserRef.current = null;
        clearFitState();
        setState(createEmptyState());
        setAuthMode('splash');
        setActiveTab('home');
      } catch (err) {
        const code =
          err && typeof err === 'object' && 'code' in err
            ? String((err as { code?: string }).code)
            : '';
        if (code === 'auth/requires-recent-login') {
          setCloudError('For security, please log out, sign back in with Google, and then click Delete Account.');
        } else {
          setCloudError(
            err instanceof Error
              ? err.message
              : 'Could not delete your Firebase account. Please try again.'
          );
        }
      } finally {
        setAccountBusy(false);
      }
      return;
    }
    if (state.account?.email) {
      deleteLocalAccount(state.account.email, state.account.id);
    } else {
      clearFitState();
    }
    setState(createEmptyState());
    setAuthMode('splash');
    setActiveTab('home');
  };

  // Initial Firebase Auth check / cloud hydration spinner
  if (!authReady || cloudLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 p-6">
        <BrandLogo size="md" />
        <div className="inline-flex items-center gap-2 text-sm font-medium text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-slate-900" />
          {cloudLoading ? 'Loading your private FIT account...' : 'Starting FIT...'}
        </div>
      </div>
    );
  }

  // Screen gating
  if (authMode === 'splash' || authMode === 'login' || authMode === 'register' || authMode === 'forgot') {
    return (
      <SplashAndAuth
        mode={authMode}
        setMode={(m) => setAuthMode(m)}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  if (authMode === 'onboarding' || editingProfile || !state.profile) {
    return (
      <HealthOnboarding
        initialProfile={state.profile}
        submitLabel={editingProfile ? 'Save Changes' : 'Save Health Profile & Start'}
        onComplete={handleCompleteProfile}
        onCancel={editingProfile ? () => setEditingProfile(false) : undefined}
      />
    );
  }

  const coachContext = state.privacy.shareContextWithCoach
    ? buildCoachContextSummary(state)
    : `User fitness goal: ${state.profile.fitnessGoal}, preference: ${state.profile.foodPreference}. (Detailed log sharing paused by privacy setting.)`;

  const desktopNav: { id: MainTab; label: string; icon: typeof Home; accent?: string }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'food', label: 'Food & Diet', icon: Utensils, accent: 'text-[#16A34A]' },
    { id: 'workout', label: 'Body & Workout', icon: Dumbbell, accent: 'text-[#DC2626]' },
    { id: 'progress', label: 'Progress', icon: LineChart },
    { id: 'coach', label: 'FIT AI Coach', icon: MessageSquareHeart },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar Navigation */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 p-5 z-30">
        <div className="mb-8 px-1">
          <BrandLogo size="md" />
        </div>

        <nav className="flex-1 space-y-1.5">
          {desktopNav.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const activeStyle =
              item.id === 'food'
                ? 'bg-[#F0FDF4] text-green-900 border-green-200'
                : item.id === 'workout'
                  ? 'bg-[#FEF2F2] text-red-900 border-red-200'
                  : 'bg-slate-900 text-white border-slate-900';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`w-full min-h-[46px] rounded-xl border px-3.5 text-sm font-semibold flex items-center gap-3 transition fit-btn-press ${
                  active
                    ? activeStyle
                    : 'border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? '' : item.accent || ''}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Quick Scan CTA */}
        <div className="pt-4 border-t border-slate-100 space-y-3">
          <button
            type="button"
            onClick={() => setScanSheetOpen(true)}
            className="w-full min-h-[46px] rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 inline-flex items-center justify-center gap-2 transition fit-btn-press shadow-sm"
          >
            <ScanLine className="h-4 w-4" />
            Quick Scan
          </button>
          <p className="text-[11px] text-slate-500 px-1 leading-snug">
            {isCloudUser
              ? 'Synced with Firebase'
              : state.account?.isDemo
                ? 'Guest demo data'
                : 'Saved locally'}
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Compact Mobile Top Header */}
        <header className="lg:hidden sticky top-0 z-30 pt-safe bg-white/95 backdrop-blur-md border-b border-slate-200 px-4">
          <div className="h-14 flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="min-h-[44px] flex items-center"
          >
            <BrandLogo size="sm" />
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('progress')}
              aria-label="Progress charts"
              className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center transition ${
                activeTab === 'progress'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <LineChart className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate('coach')}
              className={`min-h-[38px] rounded-xl px-3 text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                activeTab === 'coach'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
              }`}
            >
              <MessageSquareHeart className="h-3.5 w-3.5" />
              Coach
            </button>
          </div>
          </div>
        </header>

        {/* Scrollable Workspace */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-28 lg:pb-10">
          {cloudError && activeTab !== 'profile' && (
            <div role="alert" className="mb-4 rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs font-medium text-amber-900 flex items-center justify-between gap-3">
              <span>{cloudError}</span>
              <button
                type="button"
                onClick={() => setCloudError('')}
                className="text-amber-800 hover:underline font-semibold shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}
          {activeTab === 'home' && (
            <HomeDashboard
              state={state}
              onNavigate={navigate}
              onAddWater={addWaterGlass}
              onOpenScanChoice={() => setScanSheetOpen(true)}
            />
          )}

          {activeTab === 'food' && (
            <FoodDietSection
              key={foodSubTabKey.nonce}
              state={state}
              initialSubTab={foodSubTabKey.tab}
              aiConfigured={aiConfigured}
              onAddMeals={addMeals}
              onUpdateMeal={updateMeal}
              onDeleteMeal={deleteMeal}
              onSetDietPlan={setDietPlan}
              onReplaceDietMeal={replaceDietMeal}
              onUpdateWater={updateWater}
              onAppendChat={appendChat}
              onClearChat={clearChat}
            />
          )}

          {activeTab === 'workout' && (
            <BodyWorkoutSection
              key={workoutSubTabKey.nonce}
              state={state}
              initialSubTab={workoutSubTabKey.tab}
              aiConfigured={aiConfigured}
              onRecheckAi={recheckAiStatus}
              onSaveScan={saveBodyScan}
              onSaveMeasurement={saveMeasurement}
              onSetActiveWorkout={setActiveWorkout}
              onCompleteWorkoutSession={completeWorkoutSession}
            />
          )}

          {activeTab === 'progress' && (
            <ProgressTracker state={state} onAddWeight={addWeight} />
          )}

          {activeTab === 'coach' && (
            <div className="max-w-4xl space-y-4 fit-enter">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Personalized guidance &middot; Non-medical coaching
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                  FIT AI Coach
                </h1>
              </div>
              {aiConfigured === false && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900">
                  <strong>Live AI Coach offline:</strong> GEMINI_API_KEY is not configured on the server yet. Add it in <strong>Settings &gt; Secrets</strong> to enable Gemini replies.
                </div>
              )}
              <CoachChatPanel
                channel="coach"
                title="FIT AI Coach"
                subtitle="Connected to your profile, confirmed food logs, diet plan, and workouts."
                messages={state.chatMessages}
                suggestions={COACH_SUGGESTIONS}
                contextSummary={coachContext}
                aiConfigured={aiConfigured}
                onAppendMessage={appendChat}
                onClearChannel={() => clearChat('coach')}
              />
            </div>
          )}

          {activeTab === 'profile' && (
            <ProfileSettings
              state={state}
              accountBusy={accountBusy}
              cloudError={cloudError}
              onEditProfile={() => setEditingProfile(true)}
              onUpdatePrivacy={(patch) => {
                setState((prev) => ({
                  ...prev,
                  privacy: { ...prev.privacy, ...patch },
                }));
                syncCloud('updating privacy', (uid) => updateCloudPrivacy(uid, patch));
              }}
              onLogout={() => {
                void handleLogout();
              }}
              onDeleteAccount={() => {
                void handleDeleteAccount();
              }}
            />
          )}
        </main>
      </div>

      {/* Mobile Floating Bottom Navigation (5 Buttons: HOME / FOOD / SCAN / WORKOUT / PROFILE) */}
      <nav
        aria-label="Primary navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-5 items-center h-16 px-1">
          <button
            type="button"
            onClick={() => navigate('home')}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition ${
              activeTab === 'home' ? 'text-slate-900' : 'text-slate-400'
            }`}
          >
            <Home className="h-5 w-5" />
            <span className="text-[10px] font-semibold tracking-wide">HOME</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('food')}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition ${
              activeTab === 'food' ? 'text-[#16A34A]' : 'text-slate-400'
            }`}
          >
            <Utensils className="h-5 w-5" />
            <span className="text-[10px] font-semibold tracking-wide">FOOD</span>
          </button>

          {/* Elevated Middle SCAN Button */}
          <div className="flex flex-col items-center justify-center -mt-4">
            <button
              type="button"
              onClick={() => setScanSheetOpen(true)}
              aria-label="Open Scan choices"
              className="h-12 w-12 rounded-2xl bg-slate-900 text-white shadow-lg shadow-slate-900/25 flex items-center justify-center active:scale-95 transition"
            >
              <ScanLine className="h-5 w-5" />
            </button>
            <span className="text-[10px] font-bold tracking-wide text-slate-900 mt-0.5">
              SCAN
            </span>
          </div>

          <button
            type="button"
            onClick={() => navigate('workout')}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition ${
              activeTab === 'workout' ? 'text-[#DC2626]' : 'text-slate-400'
            }`}
          >
            <Dumbbell className="h-5 w-5" />
            <span className="text-[10px] font-semibold tracking-wide">WORKOUT</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('profile')}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition ${
              activeTab === 'profile' ? 'text-slate-900' : 'text-slate-400'
            }`}
          >
            <User className="h-5 w-5" />
            <span className="text-[10px] font-semibold tracking-wide">PROFILE</span>
          </button>
        </div>
      </nav>

      {/* SCAN Choice Bottom Sheet / Modal (FOOD SCAN & BODY SCAN) */}
      {scanSheetOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 fit-backdrop"
          onClick={() => setScanSheetOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-6 space-y-5 fit-sheet"
          >
            <div className="w-10 h-1 rounded-full bg-slate-300 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Choose a Scan
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Powered by Gemini vision analysis
                </p>
              </div>
              <button
                type="button"
                onClick={() => setScanSheetOpen(false)}
                aria-label="Close scan menu"
                className="min-h-[40px] min-w-[40px] rounded-xl text-slate-500 hover:bg-slate-100 flex items-center justify-center"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3">
              <button
                type="button"
                onClick={() => navigate('food', 'scanner')}
                className="fit-card-food-hover rounded-2xl bg-[#F0FDF4] border border-green-200 p-4 flex items-center gap-4 text-left hover:bg-green-100/70 transition fit-btn-press"
              >
                <span className="h-12 w-12 rounded-2xl bg-[#16A34A] text-white flex items-center justify-center shrink-0 shadow-sm">
                  <Camera className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-display text-lg font-bold text-green-950">
                    FOOD SCAN
                  </p>
                  <p className="text-xs text-green-800/80">
                    Identify Indian &amp; everyday meals and estimate macros
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => navigate('workout', 'scanner')}
                className="fit-card-body-hover rounded-2xl bg-[#FEF2F2] border border-red-200 p-4 flex items-center gap-4 text-left hover:bg-red-100/70 transition fit-btn-press"
              >
                <span className="h-12 w-12 rounded-2xl bg-[#DC2626] text-white flex items-center justify-center shrink-0 shadow-sm">
                  <ScanLine className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-display text-lg font-bold text-red-950">
                    BODY SCAN
                  </p>
                  <p className="text-xs text-red-800/80">
                    Upload front/side photos for posture review &amp; goal tips
                  </p>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
