import {
  ArrowRight,
  Droplets,
  Dumbbell,
  Flame,
  Plus,
  TrendingUp,
  Utensils,
} from 'lucide-react';
import { APP_IMAGES } from '../data/assets';
import type { FitAppState, MainTab } from '../types/fit';
import { offsetIso, todayIso } from '../lib/storage';
import { CircularProgress } from './CircularProgress';
import { SmartImage } from './SmartImage';

interface HomeDashboardProps {
  state: FitAppState;
  onNavigate: (tab: MainTab, subTab?: string) => void;
  onAddWater: () => void;
  onOpenScanChoice: () => void;
}

export function HomeDashboard({
  state,
  onNavigate,
  onAddWater,
  onOpenScanChoice,
}: HomeDashboardProps) {
  const profile = state.profile!;
  const today = todayIso();
  const todayMeals = state.meals.filter((m) => m.date === today);
  const consumed = Math.round(todayMeals.reduce((s, m) => s + m.calories, 0));
  const protein = Math.round(todayMeals.reduce((s, m) => s + m.protein, 0));
  const remaining = Math.max(0, profile.dailyCalorieGoal - consumed);
  const caloriePct = Math.min(100, Math.round((consumed / Math.max(1, profile.dailyCalorieGoal)) * 100));
  const proteinPct = Math.min(100, Math.round((protein / Math.max(1, profile.dailyProteinGoal)) * 100));
  const waterGlasses = state.waterLogs.find((w) => w.date === today)?.glasses ?? 0;
  const waterPct = Math.min(
    100,
    Math.round((waterGlasses / Math.max(1, profile.dailyWaterGlassesGoal)) * 100)
  );

  // Last 7 days activity overview
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const iso = offsetIso(6 - i);
    const label = new Date(`${iso}T12:00:00`).toLocaleDateString('en-IN', {
      weekday: 'narrow',
    });
    const hasWorkout = state.workoutHistory.some((w) => w.date === iso);
    const hasMeal = state.meals.some((m) => m.date === iso);
    return { iso, label, hasWorkout, hasMeal };
  });
  const weekDates = new Set(weekDays.map((d) => d.iso));
  const weeklyWorkouts = state.workoutHistory.filter((w) => weekDates.has(w.date));
  const weeklyMinutes = Math.round(
    weeklyWorkouts.reduce((s, w) => s + w.durationSeconds, 0) / 60
  );

  const dateLabel = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const firstName = profile.fullName.split(' ')[0] || 'Friend';
  const latestWeight = state.weightHistory.at(-1)?.weightKg ?? profile.weightKg;
  const firstWeight = state.weightHistory[0]?.weightKg ?? profile.weightKg;
  const weightDelta = Math.round((latestWeight - firstWeight) * 10) / 10;

  return (
    <div className="space-y-6">
      {/* Greeting Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 fit-enter">
        <div>
          <p className="text-xs font-medium text-slate-500">{dateLabel}</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-0.5 text-balance">
            Welcome back, {firstName}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {profile.fitnessGoal} &middot; {profile.foodPreference} &middot;{' '}
            {profile.workoutLocation}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('profile')}
          className="self-start sm:self-auto flex items-center gap-3 rounded-2xl bg-white border border-slate-200/90 px-3.5 py-2 shadow-xs hover:border-slate-300 hover:bg-slate-50 transition fit-btn-press"
        >
          <span className="h-9 w-9 rounded-full bg-slate-900 text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
            {firstName.charAt(0).toUpperCase()}
          </span>
          <span className="text-left">
            <span className="block text-sm font-semibold text-slate-900 leading-tight">
              {profile.fullName}
            </span>
            <span className="block text-xs text-slate-500 tabular-nums">
              {latestWeight} kg &middot; {profile.heightCm} cm
            </span>
          </span>
        </button>
      </div>

      {/* Daily Snapshot Metrics Grid (Consistent cards + staggered motion) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
        {/* Calories Card */}
        <div className="fit-card fit-card-interactive p-5 flex items-center gap-4 fit-stagger-1">
          <CircularProgress
            value={caloriePct}
            size={88}
            strokeWidth={8}
            trackColor="#DCFCE7"
            progressColor="#16A34A"
            label={`Calories eaten ${caloriePct}%`}
          >
            <span className="font-display text-lg font-bold text-slate-900 tabular-nums leading-none">
              {caloriePct}%
            </span>
            <span className="text-[10px] text-slate-500 mt-0.5">eaten</span>
          </CircularProgress>

          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 flex items-center gap-1">
              <Flame className="h-3.5 w-3.5 text-[#16A34A]" />
              Calories today
            </p>
            <p className="font-display text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
              {remaining}
            </p>
            <p className="text-xs text-slate-600 tabular-nums">
              left of {profile.dailyCalorieGoal} kcal
            </p>
            <p className="text-[11px] text-slate-400 tabular-nums mt-1">
              {consumed} kcal consumed
            </p>
          </div>
        </div>

        {/* Protein Progress */}
        <div className="fit-card fit-card-interactive p-5 flex flex-col justify-between fit-stagger-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Protein progress</p>
            <span className="text-xs font-semibold text-[#16A34A] tabular-nums">
              {proteinPct}%
            </span>
          </div>
          <div className="mt-2">
            <p className="font-display text-2xl font-bold text-slate-900 tabular-nums">
              {protein}g{' '}
              <span className="text-sm font-normal text-slate-500">
                / {profile.dailyProteinGoal}g
              </span>
            </p>
            <div className="h-2.5 w-full rounded-full bg-green-100 mt-3 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#16A34A] transition-all duration-500"
                style={{ width: `${proteinPct}%` }}
              />
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('food', 'tracker')}
            className="mt-3 text-xs font-semibold text-[#15803D] hover:text-green-900 text-left transition"
          >
            Log a high-protein meal &rarr;
          </button>
        </div>

        {/* Water Intake */}
        <div className="fit-card fit-card-interactive p-5 flex flex-col justify-between fit-stagger-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500 flex items-center gap-1">
              <Droplets className="h-3.5 w-3.5 text-[#16A34A]" />
              Water intake
            </p>
            <button
              type="button"
              onClick={onAddWater}
              aria-label="Add 1 glass of water"
              className="min-h-[36px] min-w-[36px] rounded-full bg-[#F0FDF4] text-[#16A34A] border border-green-200 hover:bg-green-100 flex items-center justify-center transition fit-btn-press"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-1">
            <p className="font-display text-2xl font-bold text-slate-900 tabular-nums">
              {waterGlasses}{' '}
              <span className="text-sm font-normal text-slate-500">
                / {profile.dailyWaterGlassesGoal} glasses
              </span>
            </p>
            <div className="h-2.5 w-full rounded-full bg-green-100 mt-3 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#16A34A] transition-all duration-500"
                style={{ width: `${waterPct}%` }}
              />
            </div>
          </div>
          <p className="mt-3 text-xs text-slate-500 tabular-nums">
            ~{waterGlasses * 250} ml logged today
          </p>
        </div>

        {/* Weekly Progress */}
        <div className="fit-card fit-card-interactive p-5 flex flex-col justify-between fit-stagger-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500 flex items-center gap-1">
              <TrendingUp className="h-3.5 w-3.5 text-[#DC2626]" />
              Weekly progress
            </p>
            <span className="text-xs font-semibold text-slate-700 tabular-nums">
              {weeklyWorkouts.length} sessions
            </span>
          </div>
          <div className="mt-1.5 space-y-2.5">
            <p className="font-display text-2xl font-bold text-slate-900 tabular-nums">
              {weeklyMinutes}{' '}
              <span className="text-sm font-normal text-slate-500">min active</span>
            </p>
            {/* 7-day consistency bars */}
            <div className="grid grid-cols-7 gap-1 items-end">
              {weekDays.map((day) => (
                <div key={day.iso} className="flex flex-col items-center gap-1">
                  <div className="w-full h-3.5 flex flex-col gap-0.5 justify-end">
                    <span
                      className={`block w-full h-1.5 rounded-full ${
                        day.hasWorkout ? 'bg-[#DC2626]' : 'bg-slate-200/80'
                      }`}
                      title={day.hasWorkout ? 'Workout logged' : 'No workout'}
                    />
                    <span
                      className={`block w-full h-1.5 rounded-full ${
                        day.hasMeal ? 'bg-[#16A34A]' : 'bg-slate-200/60'
                      }`}
                      title={day.hasMeal ? 'Food logged' : 'No meal'}
                    />
                  </div>
                  <span className="text-[10px] font-medium text-slate-400">
                    {day.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('progress')}
            className="mt-2.5 text-xs font-semibold text-[#DC2626] hover:text-red-800 text-left tabular-nums transition"
          >
            {weightDelta > 0 ? `+${weightDelta}` : weightDelta} kg &middot; View charts &rarr;
          </button>
        </div>
      </div>

      {/* TWO LARGE SIGNATURE MAIN CARDS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch fit-stagger-2">
        {/* CARD 1: FOOD & DIET (GREEN & WHITE) */}
        <div className="group rounded-3xl bg-[#F0FDF4] border border-green-200/90 overflow-hidden flex flex-col fit-card-food-hover">
          <div className="relative h-52 sm:h-60 overflow-hidden">
            <SmartImage
              src={APP_IMAGES.foodThali}
              alt="Healthy balanced Indian meal with idli, dal, paneer, chapati, salad, and curd"
              tone="food"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-green-950/85 via-green-950/25 to-transparent" />
            <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-green-200">
                  Nutrition &middot; Scanner &middot; Diet Plan
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight mt-0.5">
                  FOOD &amp; DIET
                </h2>
              </div>
              <span className="h-11 w-11 rounded-2xl bg-white/95 text-[#16A34A] flex items-center justify-center shrink-0 shadow-sm">
                <Utensils className="h-5 w-5" />
              </span>
            </div>
          </div>

          <div className="p-6 flex-1 flex flex-col justify-between gap-5">
            <div>
              <p className="text-base font-semibold text-green-950">
                Scan food and understand your nutrition.
              </p>
              <p className="mt-1.5 text-sm text-green-800/80 leading-relaxed">
                Identify Indian &amp; everyday dishes from photos, view macro charts across all four meals, build tailored diet plans, and track hydration.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('food', 'scanner')}
                className="min-h-[48px] rounded-xl bg-[#16A34A] px-5 py-3 text-sm font-semibold text-white hover:bg-[#15803D] transition fit-btn-press inline-flex items-center gap-2 shadow-sm"
              >
                Explore Food &amp; Diet
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('food', 'tracker')}
                className="min-h-[48px] rounded-xl bg-white border border-green-300 px-4 py-3 text-sm font-semibold text-green-900 hover:bg-green-100/60 transition fit-btn-press"
              >
                Daily Tracker
              </button>
            </div>
          </div>
        </div>

        {/* CARD 2: BODY & WORKOUT (RED & WHITE) */}
        <div className="group rounded-3xl bg-[#FEF2F2] border border-red-200/90 overflow-hidden flex flex-col fit-card-body-hover">
          <div className="relative h-52 sm:h-60 overflow-hidden">
            <SmartImage
              src={APP_IMAGES.workoutHero}
              alt="Athlete performing goblet squat in clean bright sunlit gym"
              tone="workout"
              className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.04]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-red-950/85 via-red-950/25 to-transparent" />
            <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-red-200">
                  Posture &middot; Plans &middot; Tracker
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight mt-0.5">
                  BODY &amp; WORKOUT
                </h2>
              </div>
              <span className="h-11 w-11 rounded-2xl bg-white/95 text-[#DC2626] flex items-center justify-center shrink-0 shadow-sm">
                <Dumbbell className="h-5 w-5" />
              </span>
            </div>
          </div>

          <div className="p-6 flex-1 flex flex-col justify-between gap-5">
            <div>
              <p className="text-base font-semibold text-red-950">
                Understand your body and build your fitness.
              </p>
              <p className="mt-1.5 text-sm text-red-800/80 leading-relaxed">
                Check posture cues with the AI Body Scanner, track manual tape measurements on an interactive body map, and train across 10 guided categories.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('workout', 'planner')}
                className="min-h-[48px] rounded-xl bg-[#DC2626] px-5 py-3 text-sm font-semibold text-white hover:bg-[#B91C1C] transition fit-btn-press inline-flex items-center gap-2 shadow-sm"
              >
                Explore Body &amp; Workout
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('workout', 'scanner')}
                className="min-h-[48px] rounded-xl bg-white border border-red-300 px-4 py-3 text-sm font-semibold text-red-900 hover:bg-red-100/60 transition fit-btn-press"
              >
                Body Scan
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Today's Workout Preview + Quick Actions Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch fit-stagger-3">
        <div className="lg:col-span-7 fit-card fit-card-interactive p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="h-14 w-14 rounded-2xl overflow-hidden shrink-0 border border-red-100 hidden sm:block">
              <SmartImage
                src={APP_IMAGES.workoutStrengthDemo}
                alt="Today's featured workout"
                tone="workout"
                className="h-full w-full object-cover object-top"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#DC2626]">Today&apos;s workout</p>
              <h3 className="font-display text-lg font-bold text-slate-900 mt-0.5 truncate">
                {state.activeWorkout?.title || 'Full Body Starter Session'}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                {state.activeWorkout?.exercises.length || 5} exercises &middot; ~
                {state.activeWorkout?.estimatedMinutes || 30} min &middot;{' '}
                {state.activeWorkout?.level || profile.workoutExperience}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('workout', 'tracker')}
            className="min-h-[44px] rounded-xl bg-[#DC2626] px-5 text-sm font-semibold text-white hover:bg-[#B91C1C] transition fit-btn-press whitespace-nowrap shrink-0 shadow-xs"
          >
            Start Workout
          </button>
        </div>

        <div className="lg:col-span-5 rounded-3xl bg-slate-900 text-white p-5 sm:p-6 flex items-center justify-between gap-4 shadow-md">
          <div>
            <p className="text-xs font-semibold text-green-400">Instant Scan</p>
            <h3 className="font-display text-lg font-bold mt-0.5">
              Scan a meal or check posture
            </h3>
            <p className="text-xs text-slate-300 mt-1">
              Open Food Scan or Body Scan in one tap.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenScanChoice}
            className="min-h-[44px] rounded-xl bg-white px-4 text-sm font-semibold text-slate-900 hover:bg-slate-100 transition fit-btn-press whitespace-nowrap shrink-0"
          >
            Quick Scan
          </button>
        </div>
      </div>
    </div>
  );
}
