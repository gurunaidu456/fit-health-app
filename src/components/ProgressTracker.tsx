import { useState, type FormEvent } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Check, Plus } from 'lucide-react';
import type { FitAppState } from '../types/fit';
import { offsetIso, todayIso } from '../lib/storage';

interface ProgressTrackerProps {
  state: FitAppState;
  onAddWeight: (weightKg: number, note?: string) => void;
}

const TOOLTIP_STYLE = {
  borderRadius: '12px',
  border: '1px solid #E2E8F0',
  boxShadow: '0 10px 24px -8px rgba(15, 23, 42, 0.14)',
  fontSize: '12px',
};

export function ProgressTracker({ state, onAddWeight }: ProgressTrackerProps) {
  const [range, setRange] = useState<'weekly' | 'monthly'>('weekly');
  const [newWeight, setNewWeight] = useState(
    String(state.weightHistory.at(-1)?.weightKg ?? state.profile?.weightKg ?? 70)
  );
  const [weightNote, setWeightNote] = useState('');
  const [saved, setSaved] = useState(false);
  const [weightError, setWeightError] = useState('');

  const profile = state.profile!;
  const daysCount = range === 'weekly' ? 7 : 30;
  const dateRange = Array.from({ length: daysCount }, (_, i) =>
    offsetIso(daysCount - 1 - i)
  );

  // Weight chart data
  const weightData = state.weightHistory
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(range === 'weekly' ? -7 : -30)
    .map((w) => ({
      date: w.date.slice(5),
      weight: w.weightKg,
    }));

  // Measurement chart data
  const measData = state.measurements
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((m) => ({
      date: m.date.slice(5),
      waist: m.waistCm,
      chest: m.chestCm,
      hip: m.hipCm,
    }));

  // Daily calories consistency + water + workouts
  const dailySeries = dateRange.map((d) => {
    const dayMeals = state.meals.filter((m) => m.date === d);
    const cal = Math.round(dayMeals.reduce((s, m) => s + m.calories, 0));
    const water = state.waterLogs.find((w) => w.date === d)?.glasses ?? 0;
    const workouts = state.workoutHistory.filter((w) => w.date === d).length;
    return {
      date: d.slice(5),
      calories: cal,
      water,
      workouts,
    };
  });

  const loggedFoodDays = dailySeries.filter((d) => d.calories > 0).length;
  const totalWorkouts = dailySeries.reduce((s, d) => s + d.workouts, 0);
  const avgWater =
    Math.round(
      (dailySeries.reduce((s, d) => s + d.water, 0) / Math.max(1, daysCount)) * 10
    ) / 10;

  const handleLogWeight = (e: FormEvent) => {
    e.preventDefault();
    setWeightError('');
    const w = Number(newWeight);
    if (!Number.isFinite(w) || w < 25 || w > 300) {
      setWeightError('Please enter a realistic weight between 25 and 300 kg.');
      return;
    }
    onAddWeight(Math.round(w * 10) / 10, weightNote.trim() || undefined);
    setWeightNote('');
    setSaved(true);
    setTimeout(() => setSaved(false), 2200);
  };

  return (
    <div className="space-y-6 fit-enter">
      {/* Header + Range Selector */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Progress Tracker &middot; Updated {todayIso()}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Your Trends &amp; Consistency
          </h1>
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl bg-slate-200/75 p-1 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setRange('weekly')}
            className={`min-h-[38px] rounded-lg px-4 text-xs font-semibold transition fit-btn-press ${
              range === 'weekly'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Weekly (7d)
          </button>
          <button
            type="button"
            onClick={() => setRange('monthly')}
            className={`min-h-[38px] rounded-lg px-4 text-xs font-semibold transition fit-btn-press ${
              range === 'monthly'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Monthly (30d)
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="fit-card fit-card-interactive p-5">
          <p className="text-xs font-medium text-slate-500">Current weight</p>
          <p className="font-display text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {state.weightHistory.at(-1)?.weightKg ?? profile.weightKg} kg
          </p>
        </div>
        <div className="fit-card fit-card-interactive p-5">
          <p className="text-xs font-medium text-slate-500">Food tracking days</p>
          <p className="font-display text-2xl font-bold text-[#16A34A] tabular-nums mt-1">
            {loggedFoodDays} / {daysCount}
          </p>
        </div>
        <div className="fit-card fit-card-interactive p-5">
          <p className="text-xs font-medium text-slate-500">Workouts completed</p>
          <p className="font-display text-2xl font-bold text-[#DC2626] tabular-nums mt-1">
            {totalWorkouts}
          </p>
        </div>
        <div className="fit-card fit-card-interactive p-5">
          <p className="text-xs font-medium text-slate-500">Avg. water intake</p>
          <p className="font-display text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {avgWater}{' '}
            <span className="text-xs font-normal text-slate-500">glasses/day</span>
          </p>
        </div>
      </div>

      {/* Add Weight Manually */}
      <form
        onSubmit={handleLogWeight}
        className="fit-card p-5 flex flex-col sm:flex-row sm:items-end gap-3"
      >
        <div className="w-full sm:w-40">
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Log weight (kg)
          </label>
          <input
            type="number"
            step="0.1"
            min={25}
            max={300}
            required
            value={newWeight}
            onChange={(e) => setNewWeight(e.target.value)}
            className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm tabular-nums focus:border-slate-900 focus:outline-none"
          />
        </div>
        <div className="flex-1">
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Optional note
          </label>
          <input
            type="text"
            value={weightNote}
            onChange={(e) => setWeightNote(e.target.value)}
            placeholder="e.g., Morning weigh-in before breakfast"
            className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm focus:border-slate-900 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          className="min-h-[44px] rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800 transition fit-btn-press inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
        >
          {saved ? (
            <>
              <Check className="h-4 w-4 text-green-400" />
              Saved
            </>
          ) : (
            <>
              <Plus className="h-4 w-4" />
              Add Weight
            </>
          )}
        </button>
      </form>
      {weightError && (
        <div
          role="alert"
          className="-mt-3 rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs font-medium text-red-700"
        >
          {weightError}
        </div>
      )}

      {/* Interactive Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Weight History Area Chart */}
        <div className="fit-card p-5 sm:p-6">
          <div className="mb-4">
            <p className="text-xs font-semibold text-[#DC2626]">Body Trend</p>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Weight History (kg)
            </h2>
          </div>
          {weightData.length === 0 ? (
            <p className="text-sm text-slate-500 py-14 text-center">
              Log your first weight entry above to plot trends.
            </p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={weightData}>
                  <defs>
                    <linearGradient id="fitWeightGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#DC2626" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#DC2626" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis
                    domain={['auto', 'auto']}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    width={40}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Area
                    type="monotone"
                    dataKey="weight"
                    stroke="#DC2626"
                    strokeWidth={3}
                    fillOpacity={1}
                    fill="url(#fitWeightGrad)"
                    dot={{ r: 4, fill: '#DC2626', strokeWidth: 2, stroke: '#fff' }}
                    name="Weight (kg)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Water Tracking */}
        <div className="fit-card p-5 sm:p-6">
          <div className="mb-4">
            <p className="text-xs font-semibold text-[#16A34A]">Hydration</p>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Water Tracking (glasses)
            </h2>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} width={32} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: '#F0FDF4' }} />
                <Bar dataKey="water" fill="#16A34A" radius={[8, 8, 2, 2]} name="Glasses" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Body Measurements */}
        <div className="fit-card p-5 sm:p-6">
          <div className="mb-4">
            <p className="text-xs font-semibold text-[#DC2626]">Tape Readings</p>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Body Measurements (cm)
            </h2>
          </div>
          {measData.length === 0 ? (
            <p className="text-sm text-slate-500 py-14 text-center">
              Add manual tape measurements in Body &amp; Workout to see trends.
            </p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={measData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis
                    domain={['auto', 'auto']}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    width={40}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Line type="monotone" dataKey="waist" stroke="#DC2626" strokeWidth={2.5} dot={{ r: 3.5 }} name="Waist" />
                  <Line type="monotone" dataKey="chest" stroke="#0F172A" strokeWidth={2.5} dot={{ r: 3.5 }} name="Chest" />
                  <Line type="monotone" dataKey="hip" stroke="#16A34A" strokeWidth={2.5} dot={{ r: 3.5 }} name="Hip" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Food Consistency / Calories */}
        <div className="fit-card p-5 sm:p-6">
          <div className="mb-4">
            <p className="text-xs font-semibold text-[#16A34A]">Nutrition</p>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Food Tracking Consistency (kcal)
            </h2>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} width={42} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: '#F0FDF4' }} />
                <Bar dataKey="calories" fill="#15803D" radius={[8, 8, 2, 2]} name="Calories" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Workout Completion */}
        <div className="fit-card p-5 sm:p-6 lg:col-span-2">
          <div className="mb-4">
            <p className="text-xs font-semibold text-[#DC2626]">Training</p>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Workout Completion (sessions)
            </h2>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} width={32} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: '#FEF2F2' }} />
                <Bar dataKey="workouts" fill="#DC2626" radius={[8, 8, 2, 2]} name="Workouts" maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
