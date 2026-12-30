import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import type {
  ActivityLevel,
  FitnessGoal,
  FoodPreference,
  HealthProfile,
  WorkoutExperience,
  WorkoutLocation,
} from '../types/fit';
import { calculateNutritionTargets } from '../lib/storage';
import { BrandLogo } from './BrandLogo';

interface HealthOnboardingProps {
  initialProfile?: HealthProfile | null;
  submitLabel?: string;
  onComplete: (profile: HealthProfile) => void;
  onCancel?: () => void;
}

const ACTIVITY_OPTIONS: { value: ActivityLevel; note: string }[] = [
  { value: 'Sedentary', note: 'Desk work, light daily movement' },
  { value: 'Lightly active', note: 'Walks or 1–2 light sessions/week' },
  { value: 'Moderately active', note: '3–4 structured workouts/week' },
  { value: 'Very active', note: '5–6 intense sessions/week' },
  { value: 'Athlete', note: 'Daily heavy training or sports' },
];

const FOOD_OPTIONS: FoodPreference[] = ['Vegetarian', 'Non-vegetarian', 'Vegan'];
const GOAL_OPTIONS: { value: FitnessGoal; desc: string }[] = [
  { value: 'Weight loss', desc: 'Steady calorie deficit with muscle protection' },
  { value: 'Muscle gain', desc: 'Lean surplus paired with strength training' },
  { value: 'Maintain weight', desc: 'Balanced energy, recovery, and habits' },
];

const EXPERIENCE_OPTIONS: WorkoutExperience[] = [
  'Beginner',
  'Intermediate',
  'Advanced',
];

const LOCATION_OPTIONS: WorkoutLocation[] = ['Home workout', 'Gym workout'];

export function HealthOnboarding({
  initialProfile,
  submitLabel = 'Save Health Profile & Start',
  onComplete,
  onCancel,
}: HealthOnboardingProps) {
  const [step, setStep] = useState(0);
  const [fullName, setFullName] = useState(initialProfile?.fullName || '');
  const [age, setAge] = useState(String(initialProfile?.age || 28));
  const [heightCm, setHeightCm] = useState(String(initialProfile?.heightCm || 170));
  const [weightKg, setWeightKg] = useState(String(initialProfile?.weightKg || 70));
  const [gender, setGender] = useState(initialProfile?.gender || '');
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>(
    initialProfile?.activityLevel || 'Moderately active'
  );
  const [foodPreference, setFoodPreference] = useState<FoodPreference>(
    initialProfile?.foodPreference || 'Vegetarian'
  );
  const [fitnessGoal, setFitnessGoal] = useState<FitnessGoal>(
    initialProfile?.fitnessGoal || 'Weight loss'
  );
  const [workoutExperience, setWorkoutExperience] = useState<WorkoutExperience>(
    initialProfile?.workoutExperience || 'Beginner'
  );
  const [workoutLocation, setWorkoutLocation] = useState<WorkoutLocation>(
    initialProfile?.workoutLocation || 'Home workout'
  );
  const [equipment, setEquipment] = useState(
    initialProfile?.equipment || 'Yoga mat, bodyweight'
  );
  const [allergies, setAllergies] = useState(initialProfile?.allergies || '');
  const [dietaryRestrictions, setDietaryRestrictions] = useState(
    initialProfile?.dietaryRestrictions || ''
  );
  const [error, setError] = useState('');

  const previewTargets = calculateNutritionTargets({
    fullName: fullName || 'Member',
    age: Math.max(13, Number(age) || 28),
    heightCm: Math.max(120, Number(heightCm) || 170),
    weightKg: Math.max(30, Number(weightKg) || 70),
    gender: gender || undefined,
    activityLevel,
    foodPreference,
    fitnessGoal,
    workoutExperience,
    workoutLocation,
    equipment,
    allergies,
    dietaryRestrictions,
  });

  const validateStep = () => {
    setError('');
    if (step === 0) {
      if (!fullName.trim()) {
        setError('Please enter your full name.');
        return false;
      }
      const ageNum = Number(age);
      const hNum = Number(heightCm);
      const wNum = Number(weightKg);
      if (!ageNum || ageNum < 13 || ageNum > 100) {
        setError('Please enter an age between 13 and 100.');
        return false;
      }
      if (!hNum || hNum < 120 || hNum > 230) {
        setError('Please enter height in cm between 120 and 230.');
        return false;
      }
      if (!wNum || wNum < 30 || wNum > 250) {
        setError('Please enter weight in kg between 30 and 250.');
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (!validateStep()) return;
    if (step < 2) setStep((s) => s + 1);
    else {
      onComplete({
        fullName: fullName.trim(),
        age: Math.round(Number(age)),
        heightCm: Math.round(Number(heightCm)),
        weightKg: Math.round(Number(weightKg) * 10) / 10,
        gender: gender || undefined,
        activityLevel,
        foodPreference,
        fitnessGoal,
        workoutExperience,
        workoutLocation,
        equipment: equipment.trim() || 'Bodyweight only',
        allergies: allergies.trim() || 'None',
        dietaryRestrictions: dietaryRestrictions.trim() || 'None',
        ...previewTargets,
      });
    }
  };

  const steps = ['Basics & Activity', 'Goals & Food', 'Training & Needs'];

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6 flex flex-col justify-center">
      <div className="max-w-xl w-full mx-auto fit-enter">
        <div className="flex items-center justify-between mb-6">
          <BrandLogo size="sm" />
          <span className="text-xs font-medium text-slate-500 tabular-nums">
            Step {step + 1} of 3 &middot; {steps[step]}
          </span>
        </div>

        {/* Progress Bar */}
        <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden mb-6">
          <div
            className="h-full bg-slate-900 transition-all duration-300"
            style={{ width: `${((step + 1) / 3) * 100}%` }}
          />
        </div>

        <div className="rounded-3xl bg-white p-6 sm:p-8 border border-slate-200/80 shadow-sm">
          {error && (
            <div
              role="alert"
              className="mb-4 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700"
            >
              {error}
            </div>
          )}

          {step === 0 && (
            <div className="space-y-4">
              <div>
                <h1 className="font-display text-2xl font-bold text-slate-900">
                  Tell FIT about yourself
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  Used to estimate realistic daily calories, protein, and hydration targets.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Full name
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g., Priya Nair"
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Age
                  </label>
                  <input
                    type="number"
                    min={13}
                    max={100}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3.5 text-sm tabular-nums focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Height (cm)
                  </label>
                  <input
                    type="number"
                    min={120}
                    max={230}
                    value={heightCm}
                    onChange={(e) => setHeightCm(e.target.value)}
                    className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3.5 text-sm tabular-nums focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Weight (kg)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min={30}
                    max={250}
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3.5 text-sm tabular-nums focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Gender (optional)
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {['Female', 'Male', 'Non-binary', 'Prefer not'].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setGender(opt === 'Prefer not' ? '' : opt)}
                      className={`min-h-[42px] rounded-xl border px-2 text-xs font-semibold transition ${
                        (opt === 'Prefer not' ? gender === '' : gender === opt)
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Activity level
                </label>
                <div className="space-y-2">
                  {ACTIVITY_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setActivityLevel(opt.value)}
                      className={`w-full rounded-xl border px-3.5 py-2.5 text-left transition flex items-center justify-between ${
                        activityLevel === opt.value
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <span>
                        <span className="block text-sm font-semibold">{opt.value}</span>
                        <span
                          className={`block text-xs ${
                            activityLevel === opt.value
                              ? 'text-slate-300'
                              : 'text-slate-500'
                          }`}
                        >
                          {opt.note}
                        </span>
                      </span>
                      {activityLevel === opt.value && <Check className="h-4 w-4 shrink-0" />}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-2xl font-bold text-slate-900">
                  Fitness goal &amp; food preferences
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  Tailors your meal plans, AI coach, and daily calorie targets.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Primary fitness goal
                </label>
                <div className="space-y-2">
                  {GOAL_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setFitnessGoal(opt.value)}
                      className={`w-full rounded-xl border px-4 py-3 text-left transition flex items-center justify-between ${
                        fitnessGoal === opt.value
                          ? 'border-red-600 bg-[#FEF2F2] text-red-900'
                          : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <span>
                        <span className="block text-sm font-semibold">{opt.value}</span>
                        <span className="block text-xs opacity-75">{opt.desc}</span>
                      </span>
                      {fitnessGoal === opt.value && (
                        <Check className="h-4 w-4 text-red-600 shrink-0" />
                      )}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Food preference
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {FOOD_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setFoodPreference(opt)}
                      className={`min-h-[46px] rounded-xl border px-2 text-xs sm:text-sm font-semibold transition ${
                        foodPreference === opt
                          ? 'border-green-600 bg-[#F0FDF4] text-green-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Live Target Preview */}
              <div className="rounded-2xl bg-[#F0FDF4] border border-green-200 p-4">
                <p className="text-xs font-semibold text-green-800 mb-2">
                  Estimated daily targets (adjustable later)
                </p>
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div>
                    <p className="font-display text-xl font-bold text-green-900 tabular-nums">
                      {previewTargets.dailyCalorieGoal}
                    </p>
                    <p className="text-[11px] text-green-700">kcal / day</p>
                  </div>
                  <div>
                    <p className="font-display text-xl font-bold text-green-900 tabular-nums">
                      {previewTargets.dailyProteinGoal}g
                    </p>
                    <p className="text-[11px] text-green-700">protein</p>
                  </div>
                  <div>
                    <p className="font-display text-xl font-bold text-green-900 tabular-nums">
                      {previewTargets.dailyWaterGlassesGoal}
                    </p>
                    <p className="text-[11px] text-green-700">glasses water</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h1 className="font-display text-2xl font-bold text-slate-900">
                  Training setup &amp; dietary notes
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  So workouts match your equipment and diet plans stay allergy-safe.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Workout experience
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {EXPERIENCE_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setWorkoutExperience(opt)}
                      className={`min-h-[44px] rounded-xl border text-xs sm:text-sm font-semibold transition ${
                        workoutExperience === opt
                          ? 'border-red-600 bg-[#FEF2F2] text-red-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Where do you prefer to train?
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {LOCATION_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setWorkoutLocation(opt)}
                      className={`min-h-[46px] rounded-xl border text-sm font-semibold transition ${
                        workoutLocation === opt
                          ? 'border-red-600 bg-[#FEF2F2] text-red-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Available workout equipment
                </label>
                <input
                  type="text"
                  value={equipment}
                  onChange={(e) => setEquipment(e.target.value)}
                  placeholder="e.g., Yoga mat, dumbbells, resistance bands, full gym"
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Food allergies (if any)
                </label>
                <input
                  type="text"
                  value={allergies}
                  onChange={(e) => setAllergies(e.target.value)}
                  placeholder="e.g., Peanuts, shellfish, lactose, or leave blank"
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Dietary restrictions (optional)
                </label>
                <input
                  type="text"
                  value={dietaryRestrictions}
                  onChange={(e) => setDietaryRestrictions(e.target.value)}
                  placeholder="e.g., Low sodium, diabetic-friendly, Jain, gluten-free"
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Navigation Controls */}
          <div className="mt-7 pt-5 border-t border-slate-100 flex items-center justify-between gap-3">
            {step > 0 ? (
              <button
                type="button"
                onClick={() => setStep((s) => s - 1)}
                className="min-h-[46px] rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
            ) : onCancel ? (
              <button
                type="button"
                onClick={onCancel}
                className="min-h-[46px] rounded-xl px-4 text-sm font-medium text-slate-500 hover:text-slate-800 transition"
              >
                Cancel
              </button>
            ) : (
              <div />
            )}

            <button
              type="button"
              onClick={handleNext}
              className="min-h-[46px] rounded-xl bg-slate-900 px-6 text-sm font-semibold text-white hover:bg-slate-800 transition inline-flex items-center gap-2"
            >
              {step === 2 ? submitLabel : 'Continue'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
