import { Capacitor } from '@capacitor/core';
import type {
  BodyScanRecord,
  DietPlan,
  DietPlanMeal,
  DietPlanSlot,
  Exercise,
  FoodScanResult,
  HealthProfile,
  IllustrationKey,
  NutritionReport,
  ScannedFoodItem,
  WorkoutCategory,
  WorkoutExperience,
  WorkoutPlan,
} from '../types/fit';

function normalizeApiBaseUrl(): string {
  const raw = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:') {
      return parsed.origin + parsed.pathname.replace(/\/+$/, '');
    }
    // Reject insecure remote HTTP URLs (Android enforces cleartextTraffic=false).
    return '';
  } catch {
    return '';
  }
}

const API_BASE_URL = normalizeApiBaseUrl();

export function hasConfiguredRemoteApi(): boolean {
  if (!Capacitor.isNativePlatform()) return true;
  return Boolean(API_BASE_URL);
}

function resolveApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (API_BASE_URL) {
    return `${API_BASE_URL}${normalizedPath}`;
  }
  return normalizedPath;
}

export async function fetchAiHealthStatus(): Promise<boolean> {
  if (Capacitor.isNativePlatform() && !API_BASE_URL) {
    return false;
  }
  try {
    const res = await fetch(resolveApiUrl('/api/health'));
    if (!res.ok) return false;
    const data = (await res.json()) as { aiConfigured?: boolean };
    return Boolean(data.aiConfigured);
  } catch {
    return false;
  }
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  if (Capacitor.isNativePlatform() && !API_BASE_URL) {
    throw new Error(
      'Backend API URL is not configured for this Android build. Set VITE_API_BASE_URL to your HTTPS FIT server URL and rebuild.'
    );
  }
  const res = await fetch(resolveApiUrl(url), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  let payload: Record<string, unknown> = {};
  try {
    payload = (await res.json()) as Record<string, unknown>;
  } catch {
    throw new Error('Unexpected response from server.');
  }
  if (!res.ok) {
    throw new Error(
      typeof payload.error === 'string'
        ? payload.error
        : `Request failed (${res.status}).`
    );
  }
  return payload as T;
}

export async function scanFoodWithAi(
  image: { data: string; mimeType: string; dataUrl: string },
  portion?: string
): Promise<FoodScanResult> {
  const raw = await postJson<{
    mealTitle: string;
    summary: string;
    estimateDisclaimer: string;
    uncertaintyNote?: string;
    items: Array<Record<string, unknown>>;
  }>('/api/ai/scan-food', {
    image: { data: image.data, mimeType: image.mimeType },
    portion,
  });

  const items: ScannedFoodItem[] = (raw.items || []).map((item, idx) => ({
    id: `scan-item-${Date.now()}-${idx}`,
    name: String(item.name || 'Food item'),
    servingLabel: String(item.servingLabel || '1 serving'),
    estimatedGrams: Math.max(10, Number(item.estimatedGrams) || 100),
    servingMultiplier: 1,
    calories: Math.max(0, Math.round(Number(item.calories) || 0)),
    calorieRangeMin:
      typeof item.calorieRangeMin === 'number'
        ? Math.max(0, Math.round(item.calorieRangeMin))
        : undefined,
    calorieRangeMax:
      typeof item.calorieRangeMax === 'number'
        ? Math.max(0, Math.round(item.calorieRangeMax))
        : undefined,
    protein: Math.max(0, Math.round((Number(item.protein) || 0) * 10) / 10),
    carbs: Math.max(0, Math.round((Number(item.carbs) || 0) * 10) / 10),
    fat: Math.max(0, Math.round((Number(item.fat) || 0) * 10) / 10),
    fiber: Math.max(0, Math.round((Number(item.fiber) || 0) * 10) / 10),
    cuisineTag: item.cuisineTag ? String(item.cuisineTag) : undefined,
    confidence:
      item.confidence === 'High' || item.confidence === 'Low'
        ? item.confidence
        : 'Medium',
    notes: item.notes ? String(item.notes) : undefined,
  }));

  return {
    mealTitle: raw.mealTitle || 'Scanned Meal',
    summary:
      raw.summary ||
      'Estimated nutrition based on visible items. Please review serving sizes before logging.',
    estimateDisclaimer:
      raw.estimateDisclaimer ||
      'All calorie and macro numbers from photos are estimates only. Adjust serving sizes to match your plate.',
    uncertaintyNote: raw.uncertaintyNote,
    items,
    imagePreview: image.dataUrl,
    scannedAt: new Date().toISOString(),
  };
}

export async function generateNutritionReportAi(
  foodItems: Array<{
    name: string;
    servingLabel?: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber?: number;
  }>
): Promise<NutritionReport> {
  return postJson<NutritionReport>('/api/ai/nutrition-report', { foodItems });
}

export async function scanBodyWithAi(payload: {
  frontImage?: { data: string; mimeType: string; dataUrl: string };
  sideImage?: { data: string; mimeType: string; dataUrl: string };
  profileSummary: string;
  saveThumbnails: boolean;
}): Promise<BodyScanRecord> {
  const raw = await postJson<{
    imageQualityNote: string;
    bodyProportions: string;
    generalShapeDescription: string;
    postureObservations: string[];
    measurementGuidance: string;
    fitnessGoalSuggestions: string[];
    recommendedFocusAreas: string[];
    disclaimer: string;
  }>('/api/ai/scan-body', {
    frontImage: payload.frontImage
      ? { data: payload.frontImage.data, mimeType: payload.frontImage.mimeType }
      : undefined,
    sideImage: payload.sideImage
      ? { data: payload.sideImage.data, mimeType: payload.sideImage.mimeType }
      : undefined,
    profileSummary: payload.profileSummary,
  });

  return {
    id: `body-scan-${Date.now()}`,
    date: new Date().toISOString().slice(0, 10),
    imageQualityNote: raw.imageQualityNote || '',
    bodyProportions: raw.bodyProportions || '',
    generalShapeDescription: raw.generalShapeDescription || '',
    postureObservations: Array.isArray(raw.postureObservations)
      ? raw.postureObservations.map(String)
      : [],
    measurementGuidance: raw.measurementGuidance || '',
    fitnessGoalSuggestions: Array.isArray(raw.fitnessGoalSuggestions)
      ? raw.fitnessGoalSuggestions.map(String)
      : [],
    recommendedFocusAreas: Array.isArray(raw.recommendedFocusAreas)
      ? raw.recommendedFocusAreas.map(String)
      : [],
    disclaimer:
      raw.disclaimer ||
      'Photos cannot accurately measure body fat percentage or exact dimensions. Use manual tape measurements for reliable tracking.',
    frontThumbnail: payload.saveThumbnails ? payload.frontImage?.dataUrl : undefined,
    sideThumbnail: payload.saveThumbnails ? payload.sideImage?.dataUrl : undefined,
  };
}

export async function generateDietPlanAi(params: {
  profile: HealthProfile;
  budget: string;
  replaceSlot?: DietPlanSlot;
  currentMealName?: string;
}): Promise<{
  plan?: DietPlan;
  replacementMeal?: DietPlanMeal;
}> {
  const raw = await postJson<{
    planName: string;
    summary: string;
    hydrationTip?: string;
    meals: Array<Record<string, unknown>>;
  }>('/api/ai/diet-plan', {
    profile: params.profile,
    budget: params.budget,
    targetCalories: params.profile.dailyCalorieGoal,
    replaceSlot: params.replaceSlot,
    currentMealName: params.currentMealName,
  });

  const meals: DietPlanMeal[] = (raw.meals || []).map((m, idx) => ({
    id: `dp-meal-${Date.now()}-${idx}`,
    slot: (m.slot as DietPlanSlot) || params.replaceSlot || 'Lunch',
    foodName: String(m.foodName || 'Balanced Indian meal'),
    servingQuantity: String(m.servingQuantity || '1 serving'),
    calories: Math.max(0, Math.round(Number(m.calories) || 0)),
    protein: Math.max(0, Math.round((Number(m.protein) || 0) * 10) / 10),
    carbs: Math.max(0, Math.round((Number(m.carbs) || 0) * 10) / 10),
    fat: Math.max(0, Math.round((Number(m.fat) || 0) * 10) / 10),
    fiber: Math.max(0, Math.round((Number(m.fiber) || 0) * 10) / 10),
    prepTip: m.prepTip ? String(m.prepTip) : undefined,
  }));

  if (params.replaceSlot && meals[0]) {
    return { replacementMeal: { ...meals[0], slot: params.replaceSlot } };
  }

  return {
    plan: {
      id: `diet-${Date.now()}`,
      planName: raw.planName || 'Personalized Daily Plan',
      summary: raw.summary || 'Tailored daily Indian-friendly meal plan.',
      hydrationTip: raw.hydrationTip,
      budget: params.budget,
      generatedAt: new Date().toISOString(),
      meals,
    },
  };
}

export async function generateWorkoutPlanAi(params: {
  category: WorkoutCategory;
  level: WorkoutExperience;
  profile: HealthProfile;
}): Promise<WorkoutPlan> {
  const raw = await postJson<{
    title: string;
    category: string;
    level: WorkoutExperience;
    estimatedMinutes: number;
    estimatedCaloriesBurn?: number;
    warmup: string;
    cooldown: string;
    exercises: Array<Record<string, unknown>>;
  }>('/api/ai/workout-plan', params);

  const validKeys = new Set<IllustrationKey>([
    'squat',
    'pushup',
    'plank',
    'lunge',
    'row',
    'deadlift',
    'shoulder',
    'arm',
    'cardio',
    'core',
  ]);

  const exercises: Exercise[] = (raw.exercises || []).map((ex, idx) => {
    const key = String(ex.illustrationKey || 'core') as IllustrationKey;
    return {
      id: `ai-ex-${Date.now()}-${idx}`,
      name: String(ex.name || 'Exercise'),
      targetMuscles: String(ex.targetMuscles || 'Full body'),
      startingPosition: String(ex.startingPosition || 'Maintain neutral spine.'),
      instructions: Array.isArray(ex.instructions)
        ? ex.instructions.map(String)
        : ['Perform each repetition smoothly with controlled breathing.'],
      sets: Math.max(1, Math.round(Number(ex.sets) || 3)),
      reps: String(ex.reps || '10–12 reps'),
      restSeconds: Math.max(15, Math.round(Number(ex.restSeconds) || 60)),
      difficulty:
        ex.difficulty === 'Beginner' ||
        ex.difficulty === 'Intermediate' ||
        ex.difficulty === 'Advanced'
          ? ex.difficulty
          : params.level,
      illustrationKey: validKeys.has(key) ? key : 'core',
    };
  });

  return {
    id: `ai-wk-${Date.now()}`,
    title: raw.title || `${params.level} ${params.category}`,
    category: params.category,
    level: params.level,
    estimatedMinutes: Math.max(10, Math.round(Number(raw.estimatedMinutes) || 30)),
    estimatedCaloriesBurn: Math.max(
      60,
      Math.round(Number(raw.estimatedCaloriesBurn) || 220)
    ),
    warmup: raw.warmup || '3–5 minutes of light mobility and dynamic stretching.',
    cooldown: raw.cooldown || '3–5 minutes of slow breathing and static stretching.',
    exercises,
    source: 'ai',
    createdAt: new Date().toISOString(),
  };
}

export async function askFitCoach(params: {
  message: string;
  mode: 'coach' | 'nutrition';
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  contextSummary: string;
}): Promise<string> {
  const raw = await postJson<{ reply: string }>('/api/ai/coach', params);
  return raw.reply;
}
