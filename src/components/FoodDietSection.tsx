import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Droplets,
  Loader2,
  MessageCircle,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Utensils,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { APP_IMAGES, getMealCategoryImage } from '../data/assets';
import { INDIAN_NUTRITION_DB } from '../data/nutritionDb';
import type {
  ChatMessage,
  DietPlan,
  DietPlanMeal,
  FitAppState,
  MealCategory,
  MealEntry,
} from '../types/fit';
import { generateDietPlanAi } from '../lib/api';
import { buildCoachContextSummary, offsetIso, todayIso } from '../lib/storage';
import { CircularProgress } from './CircularProgress';
import { FoodNutritionCharts } from './FoodNutritionCharts';
import { FoodScanner } from './FoodScanner';
import { CoachChatPanel } from './CoachChatPanel';
import { SmartImage } from './SmartImage';

type FoodSubTab = 'scanner' | 'tracker' | 'planner' | 'water' | 'chat';

interface FoodDietSectionProps {
  state: FitAppState;
  initialSubTab?: FoodSubTab;
  aiConfigured?: boolean | null;
  onAddMeals: (entries: MealEntry[]) => void;
  onUpdateMeal: (meal: MealEntry) => void;
  onDeleteMeal: (id: string) => void;
  onSetDietPlan: (plan: DietPlan) => void;
  onReplaceDietMeal: (mealId: string, replacement: DietPlanMeal) => void;
  onUpdateWater: (glasses: number) => void;
  onAppendChat: (msg: ChatMessage) => void;
  onClearChat: (channel: 'coach' | 'nutrition') => void;
}

const MEAL_CATEGORIES: MealCategory[] = ['Breakfast', 'Lunch', 'Snacks', 'Dinner'];
const BUDGETS = ['Budget-friendly', 'Moderate', 'Flexible / Premium'];

const NUTRITION_SUGGESTIONS = [
  'What should I eat today?',
  'Can I eat rice during weight loss?',
  'How much protein do I need?',
  'Suggest a healthy breakfast.',
  'What can I eat instead of chicken?',
];

export function FoodDietSection({
  state,
  initialSubTab = 'scanner',
  aiConfigured = null,
  onAddMeals,
  onUpdateMeal,
  onDeleteMeal,
  onSetDietPlan,
  onReplaceDietMeal,
  onUpdateWater,
  onAppendChat,
  onClearChat,
}: FoodDietSectionProps) {
  const [subTab, setSubTab] = useState<FoodSubTab>(initialSubTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [addModalCat, setAddModalCat] = useState<MealCategory | null>(null);
  const [editingMeal, setEditingMeal] = useState<MealEntry | null>(null);

  // Manual meal form
  const [mName, setMName] = useState('');
  const [mServing, setMServing] = useState('1 serving');
  const [mCal, setMCal] = useState('');
  const [mPro, setMPro] = useState('');
  const [mCarb, setMCarb] = useState('');
  const [mFat, setMFat] = useState('');
  const [mFib, setMFib] = useState('');

  // Diet planner state
  const [budget, setBudget] = useState(state.dietPlan?.budget || 'Moderate');
  const [planLoading, setPlanLoading] = useState(false);
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [planError, setPlanError] = useState('');
  const [loggedPlanMealId, setLoggedPlanMealId] = useState<string | null>(null);

  const profile = state.profile!;
  const today = todayIso();
  const todayMeals = state.meals.filter((m) => m.date === today);
  const totalCal = Math.round(todayMeals.reduce((s, m) => s + m.calories, 0));
  const totalPro = Math.round(todayMeals.reduce((s, m) => s + m.protein, 0) * 10) / 10;
  const totalCarb = Math.round(todayMeals.reduce((s, m) => s + m.carbs, 0) * 10) / 10;
  const totalFat = Math.round(todayMeals.reduce((s, m) => s + m.fat, 0) * 10) / 10;
  const totalFib = Math.round(todayMeals.reduce((s, m) => s + m.fiber, 0) * 10) / 10;
  const remainingCal = Math.max(0, profile.dailyCalorieGoal - totalCal);
  const caloriePct = Math.min(100, Math.round((totalCal / Math.max(1, profile.dailyCalorieGoal)) * 100));

  const mealBreakdown = MEAL_CATEGORIES.map((category) => ({
    category,
    calories: Math.round(
      todayMeals.filter((m) => m.category === category).reduce((s, m) => s + m.calories, 0)
    ),
  }));

  const waterGlasses = state.waterLogs.find((w) => w.date === today)?.glasses ?? 0;
  const waterPct = Math.min(
    100,
    Math.round((waterGlasses / Math.max(1, profile.dailyWaterGlassesGoal)) * 100)
  );

  const filteredDb = INDIAN_NUTRITION_DB.filter(
    (item) =>
      item.name.toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
      item.category.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  const openAddMeal = (cat: MealCategory) => {
    setEditingMeal(null);
    setSearchQuery('');
    setAddModalCat(cat);
    setMName('');
    setMServing('1 serving');
    setMCal('');
    setMPro('');
    setMCarb('');
    setMFat('');
    setMFib('');
  };

  const openEditMeal = (meal: MealEntry) => {
    setEditingMeal(meal);
    setAddModalCat(meal.category);
    setMName(meal.name);
    setMServing(meal.serving);
    setMCal(String(meal.calories));
    setMPro(String(meal.protein));
    setMCarb(String(meal.carbs));
    setMFat(String(meal.fat));
    setMFib(String(meal.fiber));
  };

  const saveMealForm = (e: FormEvent) => {
    e.preventDefault();
    if (!addModalCat || !mName.trim()) return;
    const payload: MealEntry = {
      id: editingMeal?.id || `meal-${Date.now()}`,
      date: editingMeal?.date || today,
      category: addModalCat,
      name: mName.trim(),
      serving: mServing.trim() || '1 serving',
      calories: Math.max(0, Math.round(Number(mCal) || 0)),
      protein: Math.max(0, Math.round((Number(mPro) || 0) * 10) / 10),
      carbs: Math.max(0, Math.round((Number(mCarb) || 0) * 10) / 10),
      fat: Math.max(0, Math.round((Number(mFat) || 0) * 10) / 10),
      fiber: Math.max(0, Math.round((Number(mFib) || 0) * 10) / 10),
      source: editingMeal?.source || 'manual',
      isEstimate: editingMeal?.isEstimate,
      createdAt: editingMeal?.createdAt || new Date().toISOString(),
    };
    if (editingMeal) onUpdateMeal(payload);
    else onAddMeals([payload]);
    setAddModalCat(null);
    setEditingMeal(null);
  };

  const handleGeneratePlan = async () => {
    if (aiConfigured === false) {
      setPlanError('Gemini AI is not configured on the server yet. Add GEMINI_API_KEY in Settings > Secrets.');
      return;
    }
    setPlanLoading(true);
    setPlanError('');
    try {
      const res = await generateDietPlanAi({ profile, budget });
      if (res.plan) onSetDietPlan(res.plan);
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : 'Failed to generate diet plan.');
    } finally {
      setPlanLoading(false);
    }
  };

  const handleReplaceMeal = async (meal: DietPlanMeal) => {
    if (aiConfigured === false) {
      setPlanError('Gemini AI is not configured on the server yet. Add GEMINI_API_KEY in Settings > Secrets.');
      return;
    }
    setReplacingId(meal.id);
    setPlanError('');
    try {
      const res = await generateDietPlanAi({
        profile,
        budget,
        replaceSlot: meal.slot,
        currentMealName: meal.foodName,
      });
      if (res.replacementMeal) {
        onReplaceDietMeal(meal.id, res.replacementMeal);
      }
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : 'Could not replace meal.');
    } finally {
      setReplacingId(null);
    }
  };

  const mapSlotToCategory = (slot: DietPlanMeal['slot']): MealCategory => {
    if (slot === 'Breakfast') return 'Breakfast';
    if (slot === 'Lunch') return 'Lunch';
    if (slot === 'Dinner') return 'Dinner';
    return 'Snacks';
  };

  const tabs: { id: FoodSubTab; label: string; icon: typeof Camera }[] = [
    { id: 'scanner', label: 'AI Scanner', icon: Camera },
    { id: 'tracker', label: 'Food Tracker', icon: Utensils },
    { id: 'planner', label: 'Diet Planner', icon: RefreshCw },
    { id: 'water', label: 'Water', icon: Droplets },
    { id: 'chat', label: 'Nutrition Chat', icon: MessageCircle },
  ];

  return (
    <div className="rounded-3xl bg-[#F0FDF4] -mx-1 sm:mx-0 p-4 sm:p-6 border border-green-200/80 space-y-5 fit-enter">
      {/* Editorial Green & White Section Hero */}
      <div className="relative overflow-hidden rounded-3xl bg-green-950 min-h-[168px] sm:min-h-[184px] flex items-end shadow-sm">
        <SmartImage
          src={APP_IMAGES.indianLunch}
          alt="Balanced Indian meal bowl with paneer tikka, dal tadka, chapati, salad, and curd"
          tone="food"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-green-950/90 via-green-950/75 to-green-950/35" />

        <div className="relative z-10 w-full p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="max-w-xl">
            <p className="text-xs font-semibold text-green-300">
              Food &amp; Diet &middot; {profile.foodPreference} &middot; {profile.fitnessGoal}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight mt-1 text-balance">
              Nutrition &amp; Meal Intelligence
            </h1>
            <p className="text-xs sm:text-sm text-green-100/90 mt-1.5 tabular-nums">
              {totalCal} kcal eaten &middot; {remainingCal} kcal remaining &middot; Protein {totalPro}g / {profile.dailyProteinGoal}g
            </p>
          </div>

          <div className="self-start sm:self-auto rounded-2xl bg-white/95 backdrop-blur-md px-4 py-3 flex items-center gap-3 shadow-md">
            <CircularProgress
              value={caloriePct}
              size={60}
              strokeWidth={6}
              trackColor="#DCFCE7"
              progressColor="#16A34A"
              label={`Daily calories ${caloriePct}%`}
            >
              <span className="font-display text-sm font-bold text-green-950 tabular-nums">
                {caloriePct}%
              </span>
            </CircularProgress>
            <div className="tabular-nums">
              <p className="text-[11px] font-medium text-green-700">Daily Goal</p>
              <p className="font-display text-lg font-bold text-green-950 leading-tight">
                {profile.dailyCalorieGoal} kcal
              </p>
              <p className="text-[11px] text-slate-500">
                {waterGlasses}/{profile.dailyWaterGlassesGoal} water
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Sub-navigation */}
      <div className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-white border border-green-200/90 overflow-x-auto no-scrollbar shadow-xs">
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
                  ? 'bg-[#16A34A] text-white shadow-sm'
                  : 'text-green-900 hover:bg-[#F0FDF4]'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* A. AI FOOD SCANNER */}
      {subTab === 'scanner' && (
        <div className="fit-panel">
          <FoodScanner
            aiConfigured={aiConfigured}
            onLogMeals={(entries) => {
              onAddMeals(entries);
            }}
          />
        </div>
      )}

      {/* B. DAILY FOOD TRACKER */}
      {subTab === 'tracker' && (
        <div className="space-y-5 fit-panel">
          {/* Nutrition Charts & Calorie Progress Indicators */}
          <FoodNutritionCharts
            calories={totalCal}
            calorieGoal={profile.dailyCalorieGoal}
            protein={totalPro}
            proteinGoal={profile.dailyProteinGoal}
            carbs={totalCarb}
            fat={totalFat}
            fiber={totalFib}
            mealBreakdown={mealBreakdown}
          />

          {/* Four Healthy Indian Meal Category Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
            {MEAL_CATEGORIES.map((category) => {
              const items = todayMeals.filter((m) => m.category === category);
              const catCal = Math.round(items.reduce((s, m) => s + m.calories, 0));
              const catPro = Math.round(items.reduce((s, m) => s + m.protein, 0) * 10) / 10;
              return (
                <div
                  key={category}
                  className="group fit-card-food fit-card-food-hover overflow-hidden flex flex-col"
                >
                  {/* Meal Photo Strip */}
                  <div className="relative h-32 overflow-hidden">
                    <SmartImage
                      src={getMealCategoryImage(category)}
                      alt={`Healthy Indian ${category.toLowerCase()} inspiration`}
                      tone="food"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-green-950/80 via-green-950/25 to-transparent" />
                    <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2">
                      <div>
                        <h3 className="font-display text-xl font-bold text-white leading-tight">
                          {category}
                        </h3>
                        <p className="text-xs text-green-100 tabular-nums">
                          {catCal} kcal &middot; {catPro}g protein &middot; {items.length} item
                          {items.length !== 1 ? 's' : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openAddMeal(category)}
                        className="min-h-[38px] rounded-xl bg-white px-3.5 text-xs font-semibold text-green-900 hover:bg-green-50 transition fit-btn-press inline-flex items-center gap-1 shadow-sm shrink-0"
                      >
                        <Plus className="h-3.5 w-3.5 text-[#16A34A]" />
                        Add Meal
                      </button>
                    </div>
                  </div>

                  {/* Logged Items Body */}
                  <div className="p-4 sm:p-5 flex-1">
                    {items.length === 0 ? (
                      <div className="py-5 text-center space-y-2">
                        <p className="text-xs text-slate-500">
                          Nothing logged for {category.toLowerCase()} yet.
                        </p>
                        <button
                          type="button"
                          onClick={() => openAddMeal(category)}
                          className="text-xs font-semibold text-[#16A34A] hover:underline"
                        >
                          Search Indian food database &rarr;
                        </button>
                      </div>
                    ) : (
                      <div className="divide-y divide-green-100">
                        {items.map((meal) => (
                          <div
                            key={meal.id}
                            className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900 truncate">
                                {meal.name}
                              </p>
                              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                                {meal.serving} &middot; {meal.calories} kcal
                                {meal.isEstimate ? ' est.' : ''} &middot; P {meal.protein}g &middot; C{' '}
                                {meal.carbs}g &middot; F {meal.fat}g
                              </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditMeal(meal)}
                                aria-label={`Edit ${meal.name}`}
                                className="min-h-[36px] min-w-[36px] rounded-lg text-slate-500 hover:text-green-800 hover:bg-green-50 flex items-center justify-center transition"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteMeal(meal.id)}
                                aria-label={`Delete ${meal.name}`}
                                className="min-h-[36px] min-w-[36px] rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 flex items-center justify-center transition"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* C. AI DIET PLANNER */}
      {subTab === 'planner' && (
        <div className="space-y-5 fit-panel">
          <div className="fit-card-food p-5 sm:p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold text-green-950">
                  AI Personalised Diet Planner
                </h2>
                <p className="text-xs text-green-800/80 mt-1">
                  Built for age {profile.age} &middot; {profile.weightKg} kg &middot; {profile.heightCm} cm &middot; {profile.fitnessGoal} &middot; {profile.foodPreference} &middot; ~{profile.dailyCalorieGoal} kcal/day
                </p>
                {profile.allergies !== 'None' && (
                  <p className="text-xs text-amber-800 mt-1">
                    Avoiding allergies: {profile.allergies}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={handleGeneratePlan}
                disabled={planLoading || aiConfigured === false}
                className="min-h-[46px] rounded-xl bg-[#16A34A] px-5 text-sm font-semibold text-white hover:bg-[#15803D] disabled:opacity-60 disabled:cursor-not-allowed transition fit-btn-press inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-sm"
              >
                {planLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generating Plan...
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-4 w-4" />
                    {state.dietPlan ? 'Regenerate Plan' : 'Generate AI Diet Plan'}
                  </>
                )}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-green-900 mr-1">
                Food budget:
              </span>
              {BUDGETS.map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setBudget(b)}
                  className={`min-h-[38px] rounded-xl px-3.5 text-xs font-semibold transition fit-btn-press ${
                    budget === b
                      ? 'bg-green-900 text-white shadow-xs'
                      : 'bg-[#F0FDF4] text-green-900 border border-green-200 hover:bg-green-100'
                  }`}
                >
                  {b}
                </button>
              ))}
            </div>

            {aiConfigured === false && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900 flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Live AI Diet Planner unavailable:</strong> GEMINI_API_KEY is not configured on the server yet. Add it in <strong>Settings &gt; Secrets</strong> to generate or swap plans. Your existing plan remains viewable and loggable below.
                </span>
              </div>
            )}

            {planError && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-medium text-red-700"
              >
                {planError}
              </div>
            )}
          </div>

          {!state.dietPlan && (
            <div className="fit-card-food p-6 sm:p-8 flex flex-col md:flex-row items-center gap-6">
              <div className="w-full md:w-72 h-44 rounded-2xl overflow-hidden shrink-0 border border-green-100">
                <SmartImage
                  src={APP_IMAGES.foodThali}
                  alt="Wholesome Indian thali inspiration"
                  tone="food"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="text-center md:text-left space-y-2">
                <h3 className="font-display text-xl font-bold text-green-950">
                  Your Indian meal plan starts here
                </h3>
                <p className="text-sm text-green-800/80 max-w-md leading-relaxed">
                  Click &ldquo;Generate AI Diet Plan&rdquo; above to create a 5-meal Indian-inclusive plan tailored to your age, weight, goal, food preference, budget, and allergies.
                </p>
              </div>
            </div>
          )}

          {state.dietPlan && (
            <div className="space-y-4">
              <div className="px-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-xl font-bold text-green-950">
                    {state.dietPlan.planName}
                  </h3>
                  <p className="text-xs text-green-800/80">
                    {state.dietPlan.summary}
                  </p>
                </div>
                <span className="text-sm font-bold text-[#16A34A] tabular-nums shrink-0">
                  Total ~
                  {Math.round(
                    state.dietPlan.meals.reduce((s, m) => s + m.calories, 0)
                  )}{' '}
                  kcal
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
                {state.dietPlan.meals.map((meal) => {
                  const macroTotal = Math.max(1, meal.protein + meal.carbs + meal.fat);
                  return (
                    <div
                      key={meal.id}
                      className="group fit-card-food fit-card-food-hover overflow-hidden flex flex-col"
                    >
                      <div className="relative h-36 overflow-hidden">
                        <SmartImage
                          src={getMealCategoryImage(meal.slot)}
                          alt={`${meal.slot}: ${meal.foodName}`}
                          tone="food"
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-green-950/80 via-green-950/25 to-transparent" />
                        <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2">
                          <span className="text-xs font-semibold text-green-200">
                            {meal.slot}
                          </span>
                          <span className="font-display text-base font-bold text-white tabular-nums">
                            ~{meal.calories} kcal
                          </span>
                        </div>
                      </div>

                      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                        <div className="space-y-2.5">
                          <div>
                            <h4 className="font-display text-lg font-bold text-green-950 leading-snug">
                              {meal.foodName}
                            </h4>
                            <p className="text-xs text-slate-600 mt-0.5">
                              {meal.servingQuantity}
                            </p>
                          </div>

                          {/* Proportional Macro Bar */}
                          <div className="h-2 w-full rounded-full bg-green-100 overflow-hidden flex">
                            <div
                              className="h-full bg-[#15803D]"
                              style={{ width: `${(meal.protein / macroTotal) * 100}%` }}
                            />
                            <div
                              className="h-full bg-[#16A34A]"
                              style={{ width: `${(meal.carbs / macroTotal) * 100}%` }}
                            />
                            <div
                              className="h-full bg-emerald-300"
                              style={{ width: `${(meal.fat / macroTotal) * 100}%` }}
                            />
                          </div>

                          <p className="text-xs text-green-900 tabular-nums">
                            Protein {meal.protein}g &middot; Carbs {meal.carbs}g &middot; Fat{' '}
                            {meal.fat}g &middot; Fibre {meal.fiber}g
                          </p>
                          {meal.prepTip && (
                            <p className="text-xs text-slate-500 italic">
                              Tip: {meal.prepTip}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 pt-3 border-t border-green-100">
                          <button
                            type="button"
                            disabled={replacingId === meal.id || aiConfigured === false}
                            onClick={() => handleReplaceMeal(meal)}
                            className="flex-1 min-h-[42px] rounded-xl border border-green-300 bg-[#F0FDF4] text-xs font-semibold text-green-900 hover:bg-green-100 disabled:opacity-60 disabled:cursor-not-allowed transition fit-btn-press inline-flex items-center justify-center gap-1.5"
                          >
                            {replacingId === meal.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <RefreshCw className="h-3.5 w-3.5" />
                            )}
                            Replace Meal
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onAddMeals([
                                {
                                  id: `dp-log-${Date.now()}`,
                                  date: today,
                                  category: mapSlotToCategory(meal.slot),
                                  name: meal.foodName,
                                  serving: meal.servingQuantity,
                                  calories: meal.calories,
                                  protein: meal.protein,
                                  carbs: meal.carbs,
                                  fat: meal.fat,
                                  fiber: meal.fiber,
                                  source: 'diet-plan',
                                  isEstimate: true,
                                  createdAt: new Date().toISOString(),
                                },
                              ]);
                              setLoggedPlanMealId(meal.id);
                              setTimeout(() => setLoggedPlanMealId(null), 2200);
                            }}
                            className="min-h-[42px] rounded-xl bg-[#16A34A] px-4 text-xs font-semibold text-white hover:bg-[#15803D] transition fit-btn-press inline-flex items-center gap-1.5"
                          >
                            {loggedPlanMealId === meal.id ? (
                              <>
                                <Check className="h-3.5 w-3.5" />
                                Logged
                              </>
                            ) : (
                              'Log Today'
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* D. WATER TRACKER */}
      {subTab === 'water' && (
        <div className="fit-card-food p-5 sm:p-8 space-y-6 fit-panel">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-center gap-5">
              <CircularProgress
                value={waterPct}
                size={104}
                strokeWidth={9}
                trackColor="#DCFCE7"
                progressColor="#16A34A"
                label={`Hydration ${waterPct}%`}
              >
                <span className="font-display text-2xl font-bold text-[#16A34A] tabular-nums leading-none">
                  {waterPct}%
                </span>
                <span className="text-[10px] font-medium text-green-800 mt-1">
                  hydrated
                </span>
              </CircularProgress>
              <div>
                <h2 className="font-display text-2xl font-bold text-green-950">
                  Daily Water Tracker
                </h2>
                <p className="text-sm text-green-800/80 mt-1 tabular-nums">
                  {waterGlasses} of {profile.dailyWaterGlassesGoal} glasses &middot;{' '}
                  {waterGlasses * 250} / {profile.dailyWaterGlassesGoal * 250} ml
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 self-start md:self-auto">
              <button
                type="button"
                onClick={() => onUpdateWater(Math.max(0, waterGlasses - 1))}
                aria-label="Remove 1 glass"
                className="min-h-[46px] min-w-[46px] rounded-xl border border-green-200 bg-[#F0FDF4] text-green-900 hover:bg-green-100 flex items-center justify-center transition fit-btn-press"
              >
                <Minus className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => onUpdateWater(Math.min(24, waterGlasses + 1))}
                className="min-h-[46px] rounded-xl bg-[#16A34A] px-5 text-sm font-semibold text-white hover:bg-[#15803D] inline-flex items-center gap-1.5 transition fit-btn-press shadow-sm"
              >
                <Plus className="h-4 w-4" />
                Add Water
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-green-900 tabular-nums">
              <span>{waterGlasses * 250} ml consumed</span>
              <span>
                {Math.max(0, (profile.dailyWaterGlassesGoal - waterGlasses) * 250)} ml remaining
              </span>
            </div>
            <div className="h-3.5 w-full rounded-full bg-green-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#16A34A] transition-all duration-500"
                style={{ width: `${waterPct}%` }}
              />
            </div>
          </div>

          {/* Interactive Glass Counter Grid */}
          <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-3">
            {Array.from(
              { length: Math.max(profile.dailyWaterGlassesGoal, waterGlasses) },
              (_, i) => {
                const filled = i < waterGlasses;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => onUpdateWater(filled ? i : i + 1)}
                    aria-label={`Set water intake to ${filled ? i : i + 1} glasses`}
                    className={`min-h-[70px] rounded-2xl border flex flex-col items-center justify-center gap-1 transition fit-btn-press ${
                      filled
                        ? 'bg-[#16A34A] border-[#16A34A] text-white shadow-sm'
                        : 'bg-[#F0FDF4] border-green-200 text-green-700 hover:bg-green-100'
                    }`}
                  >
                    <Droplets className="h-5 w-5" />
                    <span className="text-[11px] font-semibold tabular-nums">
                      {i + 1}
                    </span>
                  </button>
                );
              }
            )}
          </div>

          {/* 7-Day Hydration Chart */}
          <div className="pt-5 border-t border-green-100">
            <h3 className="font-display text-lg font-bold text-green-950 mb-3">
              Last 7 days hydration
            </h3>
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={Array.from({ length: 7 }, (_, i) => {
                    const d = offsetIso(6 - i);
                    return {
                      date: d.slice(5),
                      glasses: state.waterLogs.find((w) => w.date === d)?.glasses ?? 0,
                    };
                  })}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#DCFCE7" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#166534' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#166534' }} width={28} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: '#F0FDF4' }}
                    formatter={(val: unknown) => [`${val} glasses (~${Number(val) * 250} ml)`, 'Water']}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #BBF7D0',
                      boxShadow: '0 8px 20px rgba(20, 83, 45, 0.12)',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="glasses" fill="#16A34A" radius={[8, 8, 2, 2]} maxBarSize={44} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* E. AI NUTRITION CHAT */}
      {subTab === 'chat' && (
        <div className="space-y-3 fit-panel">
          {aiConfigured === false && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900 flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                <strong>AI Nutrition Chat offline:</strong> GEMINI_API_KEY is not configured on the server yet. Add it in <strong>Settings &gt; Secrets</strong> to enable Gemini replies.
              </span>
            </div>
          )}
          <CoachChatPanel
            channel="nutrition"
            title="AI Nutrition Assistant"
            subtitle="Answers based on your logged meals, protein goal, preferences, and allergies."
            messages={state.chatMessages}
            suggestions={NUTRITION_SUGGESTIONS}
            contextSummary={
              state.privacy.shareContextWithCoach
                ? buildCoachContextSummary(state)
                : `Goal: ${profile.fitnessGoal}, preference: ${profile.foodPreference}. (Log sharing paused in Privacy settings.)`
            }
            theme="green"
            aiConfigured={aiConfigured}
            onAppendMessage={onAppendChat}
            onClearChannel={() => onClearChat('nutrition')}
          />
        </div>
      )}

      {/* Add / Edit Meal Modal */}
      {addModalCat && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 fit-backdrop">
          <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-white border border-green-200 p-5 sm:p-6 max-h-[90vh] overflow-y-auto fit-sheet fit-scroll space-y-5 shadow-2xl">
            <div className="w-10 h-1 rounded-full bg-slate-300 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-bold text-green-950">
                {editingMeal ? 'Edit Meal' : `Add to ${addModalCat}`}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setAddModalCat(null);
                  setEditingMeal(null);
                }}
                className="min-h-[40px] rounded-xl px-3 text-sm font-medium text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition"
              >
                Close
              </button>
            </div>

            {!editingMeal && (
              <div className="space-y-2.5">
                <div className="relative">
                  <Search className="h-4 w-4 text-green-600 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Quick search Indian foods (idli, dal, paneer, roti...)"
                    className="w-full min-h-[44px] rounded-xl border border-green-200 bg-[#F0FDF4]/60 pl-10 pr-3 text-sm focus:border-[#16A34A] focus:outline-none"
                  />
                </div>
                <div className="max-h-44 overflow-y-auto fit-scroll space-y-1.5 pr-1">
                  {filteredDb.slice(0, 8).map((food) => (
                    <button
                      key={food.id}
                      type="button"
                      onClick={() => {
                        onAddMeals([
                          {
                            id: `db-${Date.now()}-${food.id}`,
                            date: today,
                            category: addModalCat,
                            name: food.name,
                            serving: food.defaultServing,
                            calories: food.calories,
                            protein: food.protein,
                            carbs: food.carbs,
                            fat: food.fat,
                            fiber: food.fiber,
                            source: 'database',
                            isEstimate: true,
                            createdAt: new Date().toISOString(),
                          },
                        ]);
                        setAddModalCat(null);
                      }}
                      className="w-full rounded-xl border border-green-100 bg-green-50/50 hover:bg-green-100/70 px-3.5 py-2.5 flex items-center justify-between text-left transition fit-btn-press"
                    >
                      <span>
                        <span className="block text-xs font-semibold text-green-950">
                          {food.name}
                        </span>
                        <span className="block text-[11px] text-green-800/75">
                          {food.defaultServing} &middot; P {food.protein}g
                        </span>
                      </span>
                      <span className="text-xs font-bold text-[#16A34A] tabular-nums shrink-0">
                        {food.calories} kcal
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={saveMealForm} className="space-y-3 pt-3 border-t border-green-100">
              <p className="text-xs font-semibold text-green-900">
                {editingMeal ? 'Update meal details' : 'Or enter manually'}
              </p>
              <input
                type="text"
                required
                value={mName}
                onChange={(e) => setMName(e.target.value)}
                placeholder="Food name"
                className="w-full min-h-[44px] rounded-xl border border-green-200 px-3.5 text-sm focus:border-[#16A34A] focus:outline-none"
              />
              <input
                type="text"
                value={mServing}
                onChange={(e) => setMServing(e.target.value)}
                placeholder="Serving size (e.g., 1 katori, 2 pieces)"
                className="w-full min-h-[44px] rounded-xl border border-green-200 px-3.5 text-sm focus:border-[#16A34A] focus:outline-none"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  required
                  min={0}
                  value={mCal}
                  onChange={(e) => setMCal(e.target.value)}
                  placeholder="Calories"
                  className="min-h-[44px] rounded-xl border border-green-200 px-3 text-sm tabular-nums focus:border-[#16A34A] focus:outline-none"
                />
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  value={mPro}
                  onChange={(e) => setMPro(e.target.value)}
                  placeholder="Protein (g)"
                  className="min-h-[44px] rounded-xl border border-green-200 px-3 text-sm tabular-nums focus:border-[#16A34A] focus:outline-none"
                />
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  value={mCarb}
                  onChange={(e) => setMCarb(e.target.value)}
                  placeholder="Carbs (g)"
                  className="min-h-[44px] rounded-xl border border-green-200 px-3 text-sm tabular-nums focus:border-[#16A34A] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  value={mFat}
                  onChange={(e) => setMFat(e.target.value)}
                  placeholder="Fat (g)"
                  className="min-h-[44px] rounded-xl border border-green-200 px-3 text-sm tabular-nums focus:border-[#16A34A] focus:outline-none"
                />
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  value={mFib}
                  onChange={(e) => setMFib(e.target.value)}
                  placeholder="Fibre (g)"
                  className="min-h-[44px] rounded-xl border border-green-200 px-3 text-sm tabular-nums focus:border-[#16A34A] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[46px] rounded-xl bg-[#16A34A] text-sm font-semibold text-white hover:bg-[#15803D] transition fit-btn-press"
              >
                {editingMeal ? 'Save Changes' : 'Save Meal'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
