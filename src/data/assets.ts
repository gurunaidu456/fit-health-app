import type { IllustrationKey, MealCategory } from '../types/fit';

export const APP_IMAGES = {
  splashHero: '/src/assets/images/fit_hero_splash_1798650373977.jpg',
  foodThali: '/src/assets/images/food_indian_thali_1798650375310.jpg',
  foodScannerHero: '/src/assets/images/food_scanner_hero_1798650376024.jpg',
  indianBreakfast: '/src/assets/images/indian_breakfast_idli_1798651227380.jpg',
  indianLunch: '/src/assets/images/indian_protein_bowl_1798651226358.jpg',
  indianDinner: '/src/assets/images/indian_dinner_curry_1798651228288.jpg',
  indianSnacks: '/src/assets/images/indian_healthy_snacks_1798651229142.jpg',
  workoutHero: '/src/assets/images/workout_strength_hero_1798650375061.jpg',
  workoutStrengthDemo: '/src/assets/images/workout_strength_demo_1798651230053.jpg',
  workoutMobilityDemo: '/src/assets/images/workout_mobility_cardio_1798651230164.jpg',
  exerciseCore: '/src/assets/images/exercise_guide_core_1798650375171.jpg',
} as const;

export function getMealCategoryImage(category: MealCategory | string): string {
  const lower = category.toLowerCase();
  if (lower.includes('breakfast')) return APP_IMAGES.indianBreakfast;
  if (lower.includes('lunch')) return APP_IMAGES.indianLunch;
  if (lower.includes('dinner')) return APP_IMAGES.indianDinner;
  if (lower.includes('snack')) return APP_IMAGES.indianSnacks;
  return APP_IMAGES.foodThali;
}

export function getExerciseDemoImage(key: IllustrationKey): string | null {
  switch (key) {
    case 'squat':
      return APP_IMAGES.workoutHero;
    case 'lunge':
      return APP_IMAGES.workoutStrengthDemo;
    case 'pushup':
    case 'cardio':
      return APP_IMAGES.workoutMobilityDemo;
    case 'plank':
      return APP_IMAGES.exerciseCore;
    default:
      return null;
  }
}
