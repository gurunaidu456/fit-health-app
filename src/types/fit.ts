export type MealCategory = 'Breakfast' | 'Lunch' | 'Snacks' | 'Dinner';

export type DietPlanSlot =
  | 'Breakfast'
  | 'Mid-morning snack'
  | 'Lunch'
  | 'Evening snack'
  | 'Dinner';

export type ActivityLevel =
  | 'Sedentary'
  | 'Lightly active'
  | 'Moderately active'
  | 'Very active'
  | 'Athlete';

export type FoodPreference = 'Vegetarian' | 'Non-vegetarian' | 'Vegan';

export type FitnessGoal = 'Weight loss' | 'Muscle gain' | 'Maintain weight';

export type WorkoutExperience = 'Beginner' | 'Intermediate' | 'Advanced';

export type WorkoutLocation = 'Home workout' | 'Gym workout';

export type WorkoutCategory =
  | 'Weight loss'
  | 'Muscle building'
  | 'Full body workout'
  | 'Belly and core strengthening'
  | 'Leg workout'
  | 'Chest workout'
  | 'Back workout'
  | 'Arm workout'
  | 'Home workout'
  | 'Gym workout';

export type IllustrationKey =
  | 'squat'
  | 'pushup'
  | 'plank'
  | 'lunge'
  | 'row'
  | 'deadlift'
  | 'shoulder'
  | 'arm'
  | 'cardio'
  | 'core';

export type MainTab = 'home' | 'food' | 'workout' | 'progress' | 'coach' | 'profile';

export type AuthMode = 'splash' | 'login' | 'register' | 'forgot' | 'onboarding' | 'app';

export interface UserAccount {
  id: string;
  email: string;
  provider: 'email' | 'guest' | 'google-local' | 'firebase-google';
  isDemo: boolean;
  createdAt: string;
  passwordSalt?: string;
  passwordHash?: string;
}

export interface HealthProfile {
  fullName: string;
  age: number;
  heightCm: number;
  weightKg: number;
  gender?: string;
  activityLevel: ActivityLevel;
  foodPreference: FoodPreference;
  fitnessGoal: FitnessGoal;
  workoutExperience: WorkoutExperience;
  workoutLocation: WorkoutLocation;
  equipment: string;
  allergies: string;
  dietaryRestrictions: string;
  dailyCalorieGoal: number;
  dailyProteinGoal: number;
  dailyWaterGlassesGoal: number;
}

export interface ScannedFoodItem {
  id: string;
  name: string;
  servingLabel: string;
  estimatedGrams: number;
  servingMultiplier: number;
  calories: number;
  calorieRangeMin?: number;
  calorieRangeMax?: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  cuisineTag?: string;
  confidence: 'High' | 'Medium' | 'Low';
  notes?: string;
}

export interface FoodScanResult {
  mealTitle: string;
  summary: string;
  estimateDisclaimer: string;
  uncertaintyNote?: string;
  items: ScannedFoodItem[];
  imagePreview?: string;
  scannedAt: string;
}

export interface NutritionReport {
  totals: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber: number;
  };
  headline: string;
  balanceSummary: string;
  macroBreakdownNote: string;
  strengths: string[];
  improvementTips: string[];
  micronutrientHighlights: string[];
  disclaimer: string;
}

export interface MealEntry {
  id: string;
  date: string; // YYYY-MM-DD
  category: MealCategory;
  name: string;
  serving: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  source: 'manual' | 'scan' | 'diet-plan' | 'database';
  isEstimate?: boolean;
  createdAt: string;
}

export interface DietPlanMeal {
  id: string;
  slot: DietPlanSlot;
  foodName: string;
  servingQuantity: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  prepTip?: string;
}

export interface DietPlan {
  id: string;
  planName: string;
  summary: string;
  hydrationTip?: string;
  budget: string;
  generatedAt: string;
  meals: DietPlanMeal[];
}

export interface WaterLog {
  date: string; // YYYY-MM-DD
  glasses: number; // each glass ~250ml
}

export interface BodyScanRecord {
  id: string;
  date: string;
  imageQualityNote: string;
  bodyProportions: string;
  generalShapeDescription: string;
  postureObservations: string[];
  measurementGuidance: string;
  fitnessGoalSuggestions: string[];
  recommendedFocusAreas: string[];
  disclaimer: string;
  frontThumbnail?: string;
  sideThumbnail?: string;
}

export interface BodyMeasurement {
  id: string;
  date: string; // YYYY-MM-DD
  heightCm: number;
  weightKg: number;
  chestCm?: number;
  waistCm?: number;
  hipCm?: number;
  armsCm?: number;
  thighsCm?: number;
}

export interface WeightEntry {
  id: string;
  date: string; // YYYY-MM-DD
  weightKg: number;
  note?: string;
}

export interface Exercise {
  id: string;
  name: string;
  targetMuscles: string;
  startingPosition: string;
  instructions: string[];
  sets: number;
  reps: string;
  restSeconds: number;
  difficulty: WorkoutExperience;
  illustrationKey: IllustrationKey;
}

export interface WorkoutPlan {
  id: string;
  title: string;
  category: WorkoutCategory;
  level: WorkoutExperience;
  estimatedMinutes: number;
  estimatedCaloriesBurn: number;
  warmup: string;
  cooldown: string;
  exercises: Exercise[];
  source: 'library' | 'ai';
  createdAt: string;
}

export interface WorkoutSession {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  category: string;
  durationSeconds: number;
  completedExercises: number;
  totalExercises: number;
  completedAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  channel: 'coach' | 'nutrition';
}

export interface FitAppState {
  account: UserAccount | null;
  profile: HealthProfile | null;
  meals: MealEntry[];
  dietPlan: DietPlan | null;
  dietHistory: DietPlan[];
  waterLogs: WaterLog[];
  bodyScans: BodyScanRecord[];
  measurements: BodyMeasurement[];
  weightHistory: WeightEntry[];
  activeWorkout: WorkoutPlan | null;
  workoutHistory: WorkoutSession[];
  chatMessages: ChatMessage[];
  privacy: {
    saveBodyScanThumbnails: boolean;
    shareContextWithCoach: boolean;
  };
}
