import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Dumbbell,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  ScanLine,
  Timer,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { APP_IMAGES } from '../data/assets';
import {
  getPresetWorkout,
  WORKOUT_CATEGORIES,
  WORKOUT_LEVELS,
} from '../data/exercises';
import type {
  BodyMeasurement,
  BodyScanRecord,
  FitAppState,
  WorkoutCategory,
  WorkoutExperience,
  WorkoutPlan,
  WorkoutSession,
} from '../types/fit';
import { generateWorkoutPlanAi } from '../lib/api';
import { calculateBmi, offsetIso, todayIso } from '../lib/storage';
import { BodyMeasurementDiagram } from './BodyMeasurementDiagram';
import { BodyScanner } from './BodyScanner';
import { CircularProgress } from './CircularProgress';
import { ExerciseIllustration } from './ExerciseIllustration';
import { SmartImage } from './SmartImage';

type WorkoutSubTab = 'scanner' | 'body-profile' | 'planner' | 'tracker';

interface BodyWorkoutSectionProps {
  state: FitAppState;
  initialSubTab?: WorkoutSubTab;
  aiConfigured?: boolean | null;
  onRecheckAi?: () => Promise<boolean>;
  onSaveScan: (scan: BodyScanRecord) => void;
  onSaveMeasurement: (m: BodyMeasurement) => void;
  onSetActiveWorkout: (plan: WorkoutPlan) => void;
  onCompleteWorkoutSession: (session: WorkoutSession) => void;
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function BodyWorkoutSection({
  state,
  initialSubTab = 'planner',
  aiConfigured = null,
  onRecheckAi,
  onSaveScan,
  onSaveMeasurement,
  onSetActiveWorkout,
  onCompleteWorkoutSession,
}: BodyWorkoutSectionProps) {
  const profile = state.profile!;
  const [subTab, setSubTab] = useState<WorkoutSubTab>(initialSubTab);

  // Planner selection
  const [selectedCategory, setSelectedCategory] = useState<WorkoutCategory>(
    state.activeWorkout?.category || 'Full body workout'
  );
  const [selectedLevel, setSelectedLevel] = useState<WorkoutExperience>(
    state.activeWorkout?.level || profile.workoutExperience
  );
  const [aiLoading, setAiLoading] = useState(false);
  const [planError, setPlanError] = useState('');

  // Live Workout Tracker state
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});
  const [completedBanner, setCompletedBanner] = useState('');

  const activePlan =
    state.activeWorkout || getPresetWorkout(selectedCategory, selectedLevel);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const handleLoadPreset = (cat: WorkoutCategory, lvl: WorkoutExperience) => {
    setSelectedCategory(cat);
    setSelectedLevel(lvl);
    setPlanError('');
    const plan = getPresetWorkout(cat, lvl);
    onSetActiveWorkout(plan);
    setCheckedIds({});
    setElapsedSeconds(0);
    setTimerRunning(false);
    setCompletedBanner('');
  };

  const handleGenerateAiWorkout = async () => {
    if (aiConfigured === false) {
      setPlanError('Gemini AI is not configured on the server yet. Add GEMINI_API_KEY in Settings > Secrets.');
      return;
    }
    setAiLoading(true);
    setPlanError('');
    try {
      const plan = await generateWorkoutPlanAi({
        category: selectedCategory,
        level: selectedLevel,
        profile,
      });
      onSetActiveWorkout(plan);
      setCheckedIds({});
      setElapsedSeconds(0);
      setTimerRunning(false);
      setCompletedBanner('');
    } catch (err) {
      setPlanError(
        err instanceof Error ? err.message : 'Unable to generate workout plan.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  const toggleExercise = (id: string) => {
    setCheckedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const completedCount = activePlan.exercises.filter((e) => checkedIds[e.id]).length;
  const sessionPct = activePlan.exercises.length
    ? Math.round((completedCount / activePlan.exercises.length) * 100)
    : 0;

  const handleCompleteWorkout = () => {
    if (activePlan.exercises.length === 0) return;
    const duration = Math.max(60, elapsedSeconds);
    onCompleteWorkoutSession({
      id: `ws-${Date.now()}`,
      date: todayIso(),
      title: activePlan.title,
      category: activePlan.category,
      durationSeconds: duration,
      completedExercises: completedCount,
      totalExercises: activePlan.exercises.length,
      completedAt: new Date().toISOString(),
    });
    setTimerRunning(false);
    setCompletedBanner(
      `Saved "${activePlan.title}" (${completedCount}/${activePlan.exercises.length} exercises, ${Math.round(duration / 60)} min) to your workout history.`
    );
  };

  const markAllExercises = () => {
    const allChecked: Record<string, boolean> = {};
    activePlan.exercises.forEach((ex) => {
      allChecked[ex.id] = true;
    });
    setCheckedIds(allChecked);
  };

  const latestMeas = state.measurements.at(-1);
  const currentWeight =
    state.weightHistory.at(-1)?.weightKg ?? latestMeas?.weightKg ?? profile.weightKg;
  const bmi = calculateBmi(currentWeight, profile.heightCm);

  const weekSet = new Set(Array.from({ length: 7 }, (_, i) => offsetIso(i)));
  const weeklyHistory = state.workoutHistory.filter((w) => weekSet.has(w.date));
  const weeklyGoalPct = Math.min(100, Math.round((weeklyHistory.length / 4) * 100));
  const weeklyMinutes = Math.round(
    weeklyHistory.reduce((s, w) => s + w.durationSeconds, 0) / 60
  );

  const measChartData = state.measurements
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((m) => ({
      date: m.date.slice(5),
      waist: m.waistCm,
      chest: m.chestCm,
      hip: m.hipCm,
    }));

  const tabs: { id: WorkoutSubTab; label: string; icon: typeof Dumbbell }[] = [
    { id: 'scanner', label: 'Body Scanner', icon: ScanLine },
    { id: 'body-profile', label: 'Body Profile', icon: Activity },
    { id: 'planner', label: 'Workout Planner', icon: Dumbbell },
    { id: 'tracker', label: 'Workout Tracker', icon: Timer },
  ];

  return (
    <div className="rounded-3xl bg-[#FEF2F2] -mx-1 sm:mx-0 p-4 sm:p-6 border border-red-200/80 space-y-5 fit-enter">
      {/* Editorial Red & White Section Hero */}
      <div className="relative overflow-hidden rounded-3xl bg-red-950 min-h-[168px] sm:min-h-[184px] flex items-end shadow-sm">
        <SmartImage
          src={APP_IMAGES.workoutStrengthDemo}
          alt="Athlete demonstrating crisp dumbbell forward lunge on red exercise mat"
          tone="workout"
          className="absolute inset-0 h-full w-full object-cover object-top"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-red-950/92 via-red-950/75 to-red-950/35" />

        <div className="relative z-10 w-full p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="max-w-xl">
            <p className="text-xs font-semibold text-red-300">
              Body &amp; Workout &middot; {profile.workoutLocation} &middot; {profile.workoutExperience}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight mt-1 text-balance">
              Body Analysis &amp; Training
            </h1>
            <p className="text-xs sm:text-sm text-red-100/90 mt-1.5 tabular-nums">
              {weeklyHistory.length} sessions logged &middot; {weeklyMinutes} active min this week &middot; Goal: {profile.fitnessGoal}
            </p>
          </div>

          <div className="self-start sm:self-auto rounded-2xl bg-white/95 backdrop-blur-md px-4 py-3 flex items-center gap-3 shadow-md">
            <CircularProgress
              value={weeklyGoalPct}
              size={60}
              strokeWidth={6}
              trackColor="#FEE2E2"
              progressColor="#DC2626"
              label={`Weekly workout target ${weeklyGoalPct}%`}
            >
              <span className="font-display text-sm font-bold text-red-950 tabular-nums">
                {weeklyHistory.length}/4
              </span>
            </CircularProgress>
            <div className="tabular-nums">
              <p className="text-[11px] font-medium text-red-700">Weekly Pace</p>
              <p className="font-display text-lg font-bold text-red-950 leading-tight">
                {weeklyMinutes} min
              </p>
              <p className="text-[11px] text-slate-500">
                BMI ~{bmi.value}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-white border border-red-200/90 overflow-x-auto no-scrollbar shadow-xs">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`min-h-[42px] whitespace-nowrap shrink-0 rounded-xl px-4 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition fit-btn-press flex-1 sm:flex-none ${
                active
                  ? 'bg-[#DC2626] text-white shadow-sm'
                  : 'text-red-900 hover:bg-[#FEF2F2]'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* A. AI BODY SCANNER */}
      {subTab === 'scanner' && (
        <div className="fit-panel">
          <BodyScanner
            profile={profile}
            aiConfigured={aiConfigured}
            onRecheckAi={onRecheckAi}
            saveThumbnails={state.privacy.saveBodyScanThumbnails}
            latestMeasurement={latestMeas}
            onSaveScan={onSaveScan}
            onSaveMeasurement={onSaveMeasurement}
          />
        </div>
      )}

      {/* B. BODY PROFILE */}
      {subTab === 'body-profile' && (
        <div className="space-y-5 fit-panel">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              { label: 'Current weight', value: `${currentWeight} kg`, sub: 'Latest logged' },
              { label: 'Height', value: `${profile.heightCm} cm`, sub: 'Profile height' },
              { label: 'BMI estimate', value: `${bmi.value}`, sub: bmi.label },
              {
                label: 'Waist',
                value: latestMeas?.waistCm ? `${latestMeas.waistCm} cm` : '—',
                sub: 'Manual tape',
              },
              { label: 'Fitness goal', value: profile.fitnessGoal, sub: profile.activityLevel },
            ].map((card) => (
              <div key={card.label} className="fit-card-body fit-card-body-hover p-4">
                <p className="text-xs font-medium text-red-700">{card.label}</p>
                <p className="font-display text-xl font-bold text-red-950 tabular-nums mt-1">
                  {card.value}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">{card.sub}</p>
              </div>
            ))}
          </div>

          {/* Interactive Body Measurement Diagram + Trend Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-5">
              <BodyMeasurementDiagram
                heightCm={profile.heightCm}
                weightKg={currentWeight}
                latest={latestMeas}
              />
            </div>

            <div className="lg:col-span-7 fit-card-body p-5 sm:p-6 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[#DC2626]">Trend View</p>
                  <h2 className="font-display text-xl font-bold text-red-950">
                    Measurement Progress (cm)
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSubTab('scanner')}
                  className="min-h-[38px] rounded-xl bg-[#FEF2F2] border border-red-200 px-3.5 text-xs font-semibold text-red-800 hover:bg-red-100 transition fit-btn-press"
                >
                  + Log Tape
                </button>
              </div>

              {measChartData.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center rounded-2xl bg-[#FEF2F2]/60 border border-dashed border-red-200 py-14 px-6 text-center gap-2">
                  <p className="font-display text-base font-bold text-red-950">
                    Plot your real body progress
                  </p>
                  <p className="text-xs text-slate-600 max-w-xs">
                    Log manual chest, waist, and hip tape readings to unlock your progress lines here.
                  </p>
                </div>
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={measChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#FEE2E2" vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#991B1B' }} axisLine={false} tickLine={false} />
                      <YAxis
                        domain={['auto', 'auto']}
                        tick={{ fontSize: 11, fill: '#991B1B' }}
                        width={36}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '12px',
                          border: '1px solid #FECACA',
                          boxShadow: '0 8px 20px rgba(127, 29, 29, 0.12)',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Line type="monotone" dataKey="waist" stroke="#DC2626" strokeWidth={2.5} dot={{ r: 3.5 }} name="Waist" />
                      <Line type="monotone" dataKey="chest" stroke="#0F172A" strokeWidth={2.5} dot={{ r: 3.5 }} name="Chest" />
                      <Line type="monotone" dataKey="hip" stroke="#EF4444" strokeWidth={2.5} strokeDasharray="4 3" dot={{ r: 3 }} name="Hip" />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Measurement History Table */}
          <div className="fit-card-body p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-red-950">
                Body Measurement History
              </h2>
              <button
                type="button"
                onClick={() => setSubTab('scanner')}
                className="min-h-[38px] rounded-xl bg-[#FEF2F2] border border-red-200 px-3.5 text-xs font-semibold text-red-800 hover:bg-red-100 transition fit-btn-press"
              >
                + Add Measurement
              </button>
            </div>

            {state.measurements.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                No manual measurements recorded yet. Add your first set inside the Body Scanner tab.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="border-b border-red-100 text-red-900">
                    <tr>
                      <th className="py-2.5 pr-4 font-semibold">Date</th>
                      <th className="py-2.5 px-3 font-semibold">Weight</th>
                      <th className="py-2.5 px-3 font-semibold">Chest</th>
                      <th className="py-2.5 px-3 font-semibold">Waist</th>
                      <th className="py-2.5 px-3 font-semibold">Hip</th>
                      <th className="py-2.5 px-3 font-semibold">Arms</th>
                      <th className="py-2.5 pl-3 font-semibold">Thighs</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-red-50 text-slate-700">
                    {[...state.measurements].reverse().map((m) => (
                      <tr key={m.id} className="hover:bg-red-50/40 transition-colors">
                        <td className="py-3 pr-4 font-medium text-slate-900">{m.date}</td>
                        <td className="py-3 px-3">{m.weightKg} kg</td>
                        <td className="py-3 px-3">{m.chestCm ? `${m.chestCm} cm` : '—'}</td>
                        <td className="py-3 px-3">{m.waistCm ? `${m.waistCm} cm` : '—'}</td>
                        <td className="py-3 px-3">{m.hipCm ? `${m.hipCm} cm` : '—'}</td>
                        <td className="py-3 px-3">{m.armsCm ? `${m.armsCm} cm` : '—'}</td>
                        <td className="py-3 pl-3">{m.thighsCm ? `${m.thighsCm} cm` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* C. AI WORKOUT PLANNER & D. EXERCISE INSTRUCTIONS */}
      {subTab === 'planner' && (
        <div className="space-y-5 fit-panel">
          <div className="fit-card-body p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-red-950">
                  AI Workout Planner
                </h2>
                <p className="text-xs text-red-800/80 mt-0.5">
                  Choose any of 10 categories and difficulty level, then load instantly or customize with Gemini AI.
                </p>
              </div>
              <button
                type="button"
                onClick={handleGenerateAiWorkout}
                disabled={aiLoading || aiConfigured === false}
                className="min-h-[44px] rounded-xl bg-[#DC2626] px-5 text-sm font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-60 disabled:cursor-not-allowed transition fit-btn-press inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-sm"
              >
                {aiLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-4 w-4" />
                    Generate AI Plan
                  </>
                )}
              </button>
            </div>

            {/* Difficulty Levels */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-red-900 mr-1">Level:</span>
              {WORKOUT_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => handleLoadPreset(selectedCategory, lvl)}
                  className={`min-h-[38px] rounded-xl px-4 text-xs font-semibold transition fit-btn-press ${
                    selectedLevel === lvl
                      ? 'bg-red-950 text-white shadow-xs'
                      : 'bg-[#FEF2F2] text-red-900 border border-red-200 hover:bg-red-100'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>

            {/* 10 Workout Categories */}
            <div className="flex flex-wrap gap-2">
              {WORKOUT_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleLoadPreset(cat, selectedLevel)}
                  className={`min-h-[38px] rounded-xl px-3.5 text-xs font-semibold transition fit-btn-press ${
                    selectedCategory === cat
                      ? 'bg-[#DC2626] text-white shadow-xs'
                      : 'bg-white text-red-900 border border-red-200 hover:bg-red-50'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {aiConfigured === false && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900 flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  <strong>AI custom workout generation offline:</strong> GEMINI_API_KEY is not configured on the server yet. Add it in <strong>Settings &gt; Secrets</strong> to generate custom Gemini workouts. All 10 guided preset workout categories and levels below work immediately.
                </span>
              </div>
            )}

            {planError && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 border border-red-300 px-4 py-3 text-xs font-medium text-red-800"
              >
                {planError}
              </div>
            )}
          </div>

          {/* Active Workout Plan Hero Banner */}
          <div className="relative overflow-hidden rounded-3xl bg-red-950 text-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-md">
            <SmartImage
              src={APP_IMAGES.workoutMobilityDemo}
              alt="Active workout training session background"
              tone="workout"
              className="absolute inset-0 h-full w-full object-cover opacity-25"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-red-950 via-red-950/90 to-red-900/75" />
            <div className="relative z-10">
              <p className="text-xs font-semibold text-red-200">
                {activePlan.category} &middot; {activePlan.level} &middot;{' '}
                {activePlan.source === 'ai' ? 'AI Custom Plan' : 'FIT Guided Plan'}
              </p>
              <h3 className="font-display text-2xl sm:text-3xl font-bold mt-0.5">
                {activePlan.title}
              </h3>
              <p className="text-xs sm:text-sm text-red-100/90 mt-1 tabular-nums">
                {activePlan.exercises.length} exercises &middot; ~
                {activePlan.estimatedMinutes} min &middot; ~
                {activePlan.estimatedCaloriesBurn} kcal est.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSubTab('tracker');
                setTimerRunning(true);
              }}
              className="relative z-10 min-h-[48px] rounded-xl bg-white px-6 text-sm font-semibold text-red-900 hover:bg-red-50 transition fit-btn-press inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-sm"
            >
              <Play className="h-4 w-4" />
              Start This Workout
            </button>
          </div>

          {/* Warmup & Cooldown */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="fit-card-body p-4">
              <p className="font-semibold text-[#DC2626]">Warm-up</p>
              <p className="text-slate-600 mt-1 leading-relaxed">{activePlan.warmup}</p>
            </div>
            <div className="fit-card-body p-4">
              <p className="font-semibold text-[#DC2626]">Cool-down</p>
              <p className="text-slate-600 mt-1 leading-relaxed">{activePlan.cooldown}</p>
            </div>
          </div>

          {/* Consistent Exercise Guidance Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
            {activePlan.exercises.map((ex, idx) => (
              <div
                key={ex.id}
                className="group fit-card-body fit-card-body-hover p-5 flex flex-col gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#DC2626] tabular-nums">
                      Exercise {idx + 1} &middot; {ex.difficulty}
                    </p>
                    <h4 className="font-display text-lg font-bold text-red-950 mt-0.5 leading-snug">
                      {ex.name}
                    </h4>
                  </div>
                  <div className="text-right text-xs font-semibold text-slate-900 tabular-nums shrink-0 rounded-xl bg-[#FEF2F2] border border-red-100 px-3 py-1.5">
                    {ex.sets} &times; {ex.reps}
                    <span className="block text-[11px] font-normal text-red-800/80">
                      Rest {ex.restSeconds}s
                    </span>
                  </div>
                </div>

                <ExerciseIllustration
                  illustrationKey={ex.illustrationKey}
                  exerciseName={ex.name}
                />

                <div className="space-y-2 text-xs flex-1">
                  <p className="text-slate-700 leading-relaxed">
                    <strong className="text-red-950">Target muscles:</strong>{' '}
                    {ex.targetMuscles}
                  </p>
                  <p className="text-slate-700 leading-relaxed">
                    <strong className="text-red-950">Starting position:</strong>{' '}
                    {ex.startingPosition}
                  </p>
                  <div>
                    <strong className="text-red-950">Step-by-step form:</strong>
                    <ol className="list-decimal pl-4 mt-1 space-y-1 text-slate-600 leading-relaxed">
                      {ex.instructions.map((stepText, sIdx) => (
                        <li key={sIdx}>{stepText}</li>
                      ))}
                    </ol>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* E. WORKOUT TRACKER */}
      {subTab === 'tracker' && (
        <div className="space-y-5 fit-panel">
          {/* Live Timer Card with Session Progress Ring */}
          <div className="fit-card-body p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-center gap-5">
              <CircularProgress
                value={sessionPct}
                size={104}
                strokeWidth={9}
                trackColor="#FEE2E2"
                progressColor="#DC2626"
                label={`Workout completion ${sessionPct}%`}
              >
                <span className="font-display text-2xl font-bold text-[#DC2626] tabular-nums leading-none">
                  {sessionPct}%
                </span>
                <span className="text-[10px] font-medium text-red-900 mt-1">
                  {completedCount}/{activePlan.exercises.length}
                </span>
              </CircularProgress>

              <div>
                <p className="text-xs font-semibold text-[#DC2626]">
                  Active Session &middot; {activePlan.category}
                </p>
                <h2 className="font-display text-2xl font-bold text-red-950 mt-0.5">
                  {activePlan.title}
                </h2>
                <p className="font-mono text-3xl sm:text-4xl font-semibold text-slate-900 tabular-nums mt-2">
                  {formatTimer(elapsedSeconds)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setTimerRunning((r) => !r)}
                className="min-h-[46px] rounded-xl bg-[#DC2626] px-5 text-sm font-semibold text-white hover:bg-[#B91C1C] transition fit-btn-press inline-flex items-center gap-2 shadow-sm"
              >
                {timerRunning ? (
                  <>
                    <Pause className="h-4 w-4" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" />
                    {elapsedSeconds > 0 ? 'Resume' : 'Start Workout'}
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setTimerRunning(false);
                  setElapsedSeconds(0);
                  setCheckedIds({});
                  setCompletedBanner('');
                }}
                className="min-h-[46px] rounded-xl border border-red-200 bg-[#FEF2F2] px-4 text-sm font-semibold text-red-900 hover:bg-red-100 transition fit-btn-press inline-flex items-center gap-1.5"
              >
                <RotateCcw className="h-4 w-4" />
                Reset
              </button>

              <button
                type="button"
                onClick={handleCompleteWorkout}
                className="min-h-[46px] rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800 transition fit-btn-press inline-flex items-center gap-2"
              >
                <CheckCircle2 className="h-4 w-4" />
                Complete Workout
              </button>
            </div>
          </div>

          {completedBanner && (
            <div className="rounded-xl bg-green-50 border border-green-200 px-4 py-3 text-xs font-semibold text-green-800 flex items-center gap-2 fit-enter">
              <Check className="h-4 w-4" />
              {completedBanner}
            </div>
          )}

          {/* Exercise Checklist */}
          <div className="fit-card-body p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-bold text-red-950">
                  Exercise Checklist
                </h3>
                <p className="text-xs text-slate-500 tabular-nums">
                  {completedCount} of {activePlan.exercises.length} exercises completed
                </p>
              </div>
              <button
                type="button"
                onClick={markAllExercises}
                className="min-h-[36px] rounded-xl border border-red-200 bg-[#FEF2F2] px-3.5 text-xs font-semibold text-red-800 hover:bg-red-100 transition fit-btn-press"
              >
                Mark All Done
              </button>
            </div>

            <div className="h-2.5 w-full rounded-full bg-red-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#DC2626] transition-all duration-500"
                style={{ width: `${sessionPct}%` }}
              />
            </div>

            <div className="divide-y divide-red-100">
              {activePlan.exercises.map((ex) => {
                const done = Boolean(checkedIds[ex.id]);
                return (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => toggleExercise(ex.id)}
                    className="w-full py-3.5 flex items-center justify-between gap-3 text-left group fit-btn-press"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`h-6 w-6 rounded-lg border flex items-center justify-center shrink-0 transition ${
                          done
                            ? 'bg-[#DC2626] border-[#DC2626] text-white'
                            : 'border-red-300 bg-white group-hover:bg-red-50'
                        }`}
                      >
                        {done && <Check className="h-4 w-4" />}
                      </span>
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-semibold transition-colors ${
                            done ? 'line-through text-slate-400' : 'text-slate-900'
                          }`}
                        >
                          {ex.name}
                        </p>
                        <p className="text-xs text-slate-500">{ex.targetMuscles}</p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-red-900 tabular-nums whitespace-nowrap shrink-0">
                      {ex.sets} &times; {ex.reps}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Weekly Workout History */}
          <div className="fit-card-body p-5 sm:p-6 space-y-3">
            <h3 className="font-display text-lg font-bold text-red-950">
              Weekly Workout History
            </h3>
            {state.workoutHistory.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 text-center">
                Complete your first workout above to see it tracked here.
              </p>
            ) : (
              <div className="divide-y divide-red-100">
                {state.workoutHistory.slice(0, 10).map((session) => (
                  <div
                    key={session.id}
                    className="py-3.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {session.title}
                      </p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {session.date} &middot; {session.category}
                      </p>
                    </div>
                    <div className="text-right text-xs tabular-nums shrink-0">
                      <p className="font-semibold text-[#DC2626]">
                        {Math.round(session.durationSeconds / 60)} min
                      </p>
                      <p className="text-slate-500">
                        {session.completedExercises}/{session.totalExercises} exercises
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
