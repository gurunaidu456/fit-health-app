import type {
  DietPlan,
  FitAppState,
  HealthProfile,
  UserAccount,
} from '../types/fit';
import { getPresetWorkout } from '../data/exercises';

const STORAGE_KEY = 'fit_app_state_v1';
const ACCOUNTS_KEY = 'fit_local_accounts_v1';

export function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function offsetIso(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function calculateNutritionTargets(profile: Omit<HealthProfile, 'dailyCalorieGoal' | 'dailyProteinGoal' | 'dailyWaterGlassesGoal'>) {
  const genderAdj =
    profile.gender === 'Male' ? 5 : profile.gender === 'Female' ? -161 : -78;
  const bmr =
    10 * profile.weightKg + 6.25 * profile.heightCm - 5 * profile.age + genderAdj;
  const multiplierMap: Record<HealthProfile['activityLevel'], number> = {
    Sedentary: 1.2,
    'Lightly active': 1.375,
    'Moderately active': 1.55,
    'Very active': 1.725,
    Athlete: 1.9,
  };
  let tdee = bmr * (multiplierMap[profile.activityLevel] || 1.45);
  if (profile.fitnessGoal === 'Weight loss') tdee -= 400;
  if (profile.fitnessGoal === 'Muscle gain') tdee += 250;

  const dailyCalorieGoal = Math.max(1300, Math.min(3800, Math.round(tdee / 25) * 25));
  const proteinFactor =
    profile.fitnessGoal === 'Muscle gain'
      ? 1.8
      : profile.fitnessGoal === 'Weight loss'
        ? 1.6
        : 1.35;
  const dailyProteinGoal = Math.max(55, Math.round(profile.weightKg * proteinFactor));
  const dailyWaterGlassesGoal = Math.max(
    8,
    Math.min(14, Math.round((profile.weightKg * 35) / 250))
  );

  return { dailyCalorieGoal, dailyProteinGoal, dailyWaterGlassesGoal };
}

export function calculateBmi(weightKg: number, heightCm: number): {
  value: number;
  label: string;
} {
  if (!weightKg || !heightCm) return { value: 0, label: 'Unknown' };
  const h = heightCm / 100;
  const bmi = Math.round((weightKg / (h * h)) * 10) / 10;
  let label = 'Healthy range';
  if (bmi < 18.5) label = 'Underweight range';
  else if (bmi >= 25 && bmi < 30) label = 'Overweight range';
  else if (bmi >= 30) label = 'Elevated range';
  return { value: bmi, label };
}

export function createEmptyState(account: UserAccount | null = null): FitAppState {
  return {
    account,
    profile: null,
    meals: [],
    dietPlan: null,
    dietHistory: [],
    waterLogs: [],
    bodyScans: [],
    measurements: [],
    weightHistory: [],
    activeWorkout: null,
    workoutHistory: [],
    chatMessages: [],
    privacy: {
      saveBodyScanThumbnails: true,
      shareContextWithCoach: true,
    },
  };
}

export function createDemoDietPlan(): DietPlan {
  return {
    id: 'demo-diet-1',
    planName: 'Balanced Indian Everyday Plan',
    summary:
      'High-protein, home-friendly Indian meals built around steady energy, fiber, and simple prep.',
    hydrationTip:
      'Have 1 glass of water before each main meal and keep buttermilk or infused water handy in the afternoon.',
    budget: 'Moderate',
    generatedAt: new Date().toISOString(),
    meals: [
      {
        id: 'dm-1',
        slot: 'Breakfast',
        foodName: 'Steamed Idli with Sambar & Boiled Eggs / Sprouts',
        servingQuantity: '2 idlis + 1 katori sambar + 1 bowl moong sprouts',
        calories: 360,
        protein: 19,
        carbs: 54,
        fat: 6,
        fiber: 8,
        prepTip: 'Add chopped cucumber, tomato, and lime juice to the sprouts.',
      },
      {
        id: 'dm-2',
        slot: 'Mid-morning snack',
        foodName: 'Fresh Apple & Roasted Chana',
        servingQuantity: '1 medium apple + 30g roasted chana',
        calories: 185,
        protein: 7,
        carbs: 34,
        fat: 2.5,
        fiber: 6,
      },
      {
        id: 'dm-3',
        slot: 'Lunch',
        foodName: 'Whole Wheat Chapati, Dal Tadka, Grilled Paneer & Curd',
        servingQuantity: '2 chapatis + 1 katori dal + 75g paneer + 1 katori curd',
        calories: 590,
        protein: 32,
        carbs: 66,
        fat: 21,
        fiber: 10,
      },
      {
        id: 'dm-4',
        slot: 'Evening snack',
        foodName: 'Spiced Buttermilk & Handful of Almonds',
        servingQuantity: '1 glass chaas + 10 soaked almonds',
        calories: 135,
        protein: 6,
        carbs: 8,
        fat: 9,
        fiber: 2,
      },
      {
        id: 'dm-5',
        slot: 'Dinner',
        foodName: 'Kachumber Salad, Light Dal, Sabzi & 1 Chapati',
        servingQuantity: '1 bowl salad + 1 katori moong dal + 1 katori mix veg + 1 chapati',
        calories: 430,
        protein: 18,
        carbs: 58,
        fat: 12,
        fiber: 11,
      },
    ],
  };
}

export function createDemoState(): FitAppState {
  const demoAccount: UserAccount = {
    id: 'guest-demo-user',
    email: 'guest@fit-demo.local',
    provider: 'guest',
    isDemo: true,
    createdAt: new Date().toISOString(),
  };

  const baseProfile = {
    fullName: 'Aarav Sharma',
    age: 28,
    heightCm: 174,
    weightKg: 74.2,
    gender: 'Male',
    activityLevel: 'Moderately active' as const,
    foodPreference: 'Vegetarian' as const,
    fitnessGoal: 'Weight loss' as const,
    workoutExperience: 'Intermediate' as const,
    workoutLocation: 'Home workout' as const,
    equipment: 'Yoga mat, pair of 8kg dumbbells, resistance band',
    allergies: 'None',
    dietaryRestrictions: 'Low refined sugar',
  };
  const targets = calculateNutritionTargets(baseProfile);
  const demoPlan = createDemoDietPlan();
  const today = todayIso();

  return {
    account: demoAccount,
    profile: { ...baseProfile, ...targets },
    dietPlan: demoPlan,
    dietHistory: [demoPlan],
    meals: [
      {
        id: 'm-demo-1',
        date: today,
        category: 'Breakfast',
        name: 'Steamed Idli & Sambar',
        serving: '2 medium idlis + 1 katori sambar',
        calories: 226,
        protein: 8.4,
        carbs: 39,
        fat: 3.6,
        fiber: 5,
        source: 'database',
        isEstimate: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'm-demo-2',
        date: today,
        category: 'Breakfast',
        name: 'Moong Sprouts Chaat',
        serving: '1 bowl (~120g)',
        calories: 132,
        protein: 9.4,
        carbs: 21,
        fat: 0.9,
        fiber: 5.4,
        source: 'database',
        isEstimate: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'm-demo-3',
        date: today,
        category: 'Lunch',
        name: 'Whole Wheat Chapati & Dal Tadka',
        serving: '2 chapatis + 1 katori dal',
        calories: 365,
        protein: 14.2,
        carbs: 60,
        fat: 7.6,
        fiber: 9.7,
        source: 'database',
        isEstimate: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'm-demo-4',
        date: today,
        category: 'Lunch',
        name: 'Grilled Paneer & Fresh Curd',
        serving: '80g paneer + 1 small katori curd',
        calories: 274,
        protein: 18.1,
        carbs: 7.7,
        fat: 19.3,
        fiber: 0.3,
        source: 'scan',
        isEstimate: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'm-demo-5',
        date: today,
        category: 'Snacks',
        name: 'Fresh Apple',
        serving: '1 medium (~150g)',
        calories: 78,
        protein: 0.4,
        carbs: 21,
        fat: 0.2,
        fiber: 3.6,
        source: 'database',
        isEstimate: true,
        createdAt: new Date().toISOString(),
      },
    ],
    waterLogs: [
      { date: offsetIso(6), glasses: 8 },
      { date: offsetIso(5), glasses: 7 },
      { date: offsetIso(4), glasses: 9 },
      { date: offsetIso(3), glasses: 10 },
      { date: offsetIso(2), glasses: 8 },
      { date: offsetIso(1), glasses: 9 },
      { date: today, glasses: 6 },
    ],
    weightHistory: [
      { id: 'w-1', date: offsetIso(28), weightKg: 76.4 },
      { id: 'w-2', date: offsetIso(21), weightKg: 75.8 },
      { id: 'w-3', date: offsetIso(14), weightKg: 75.2 },
      { id: 'w-4', date: offsetIso(7), weightKg: 74.7 },
      { id: 'w-5', date: today, weightKg: 74.2 },
    ],
    measurements: [
      {
        id: 'bm-1',
        date: offsetIso(28),
        heightCm: 174,
        weightKg: 76.4,
        chestCm: 99,
        waistCm: 89,
        hipCm: 98,
        armsCm: 33.5,
        thighsCm: 56,
      },
      {
        id: 'bm-2',
        date: today,
        heightCm: 174,
        weightKg: 74.2,
        chestCm: 98.5,
        waistCm: 86.5,
        hipCm: 96.5,
        armsCm: 33.8,
        thighsCm: 55.2,
      },
    ],
    bodyScans: [],
    activeWorkout: getPresetWorkout('Full body workout', 'Intermediate'),
    workoutHistory: [
      {
        id: 'ws-1',
        date: offsetIso(5),
        title: 'Intermediate Full Body Strength',
        category: 'Full body workout',
        durationSeconds: 1980,
        completedExercises: 5,
        totalExercises: 5,
        completedAt: new Date(Date.now() - 5 * 86400000).toISOString(),
      },
      {
        id: 'ws-2',
        date: offsetIso(3),
        title: 'Intermediate Core & Posture Stability',
        category: 'Belly and core strengthening',
        durationSeconds: 1380,
        completedExercises: 4,
        totalExercises: 4,
        completedAt: new Date(Date.now() - 3 * 86400000).toISOString(),
      },
      {
        id: 'ws-3',
        date: offsetIso(1),
        title: 'Intermediate Metabolic Fat-Burn Circuit',
        category: 'Weight loss',
        durationSeconds: 1860,
        completedExercises: 5,
        totalExercises: 5,
        completedAt: new Date(Date.now() - 1 * 86400000).toISOString(),
      },
    ],
    chatMessages: [
      {
        id: 'msg-welcome',
        role: 'assistant',
        channel: 'coach',
        text: 'Welcome to FIT, Aarav. I can see your goal is weight loss with vegetarian meals, and you have logged 1,075 kcal so far today with 50g protein. Ask me what to have for dinner, how to hit your protein target, or to tweak your workout.',
        createdAt: new Date().toISOString(),
      },
    ],
    privacy: {
      saveBodyScanThumbnails: true,
      shareContextWithCoach: true,
    },
  };
}

const ACCOUNT_DATA_PREFIX = 'fit_app_data_v1_';

export function loadFitState(): FitAppState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as FitAppState;
  } catch {
    return null;
  }
}

export function loadAccountState(accountId: string): FitAppState | null {
  try {
    const raw = localStorage.getItem(`${ACCOUNT_DATA_PREFIX}${accountId}`);
    if (!raw) return null;
    return JSON.parse(raw) as FitAppState;
  } catch {
    return null;
  }
}

export function saveFitState(state: FitAppState): void {
  try {
    const serialized = JSON.stringify(state);
    localStorage.setItem(STORAGE_KEY, serialized);
    if (state.account && !state.account.isDemo) {
      localStorage.setItem(`${ACCOUNT_DATA_PREFIX}${state.account.id}`, serialized);
    }
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearFitState(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}

/* Local-only salted password hashing via Web Crypto SHA-256 */
function bufferToHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashPasswordLocal(
  password: string,
  salt?: string
): Promise<{ salt: string; hash: string }> {
  const actualSalt =
    salt ||
    Array.from(crypto.getRandomValues(new Uint8Array(16)))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  const encoded = new TextEncoder().encode(`${actualSalt}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return { salt: actualSalt, hash: bufferToHex(digest) };
}

function getLocalAccounts(): UserAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as UserAccount[];
  } catch {
    return [];
  }
}

function saveLocalAccounts(accounts: UserAccount[]): void {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore
  }
}

export async function registerLocalAccount(
  email: string,
  password: string
): Promise<{ ok: true; account: UserAccount } | { ok: false; error: string }> {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !normalized.includes('@')) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  if (password.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters long.' };
  }
  const accounts = getLocalAccounts();
  if (accounts.some((a) => a.email === normalized)) {
    return {
      ok: false,
      error: 'An account with this email already exists on this device. Please log in.',
    };
  }
  const { salt, hash } = await hashPasswordLocal(password);
  const account: UserAccount = {
    id: `local-${Date.now()}`,
    email: normalized,
    provider: 'email',
    isDemo: false,
    createdAt: new Date().toISOString(),
    passwordSalt: salt,
    passwordHash: hash,
  };
  saveLocalAccounts([...accounts, account]);
  // Strip password hash from active session snapshot
  const safeAccount: UserAccount = {
    id: account.id,
    email: account.email,
    provider: account.provider,
    isDemo: false,
    createdAt: account.createdAt,
  };
  return { ok: true, account: safeAccount };
}

export async function loginLocalAccount(
  email: string,
  password: string
): Promise<{ ok: true; account: UserAccount } | { ok: false; error: string }> {
  const normalized = email.trim().toLowerCase();
  const accounts = getLocalAccounts();
  const found = accounts.find((a) => a.email === normalized);
  if (!found || !found.passwordSalt || !found.passwordHash) {
    return {
      ok: false,
      error: 'No local account found for this email. Create an account or try Guest demo mode.',
    };
  }
  const { hash } = await hashPasswordLocal(password, found.passwordSalt);
  if (hash !== found.passwordHash) {
    return { ok: false, error: 'Incorrect password. Please try again.' };
  }
  const safeAccount: UserAccount = {
    id: found.id,
    email: found.email,
    provider: found.provider,
    isDemo: false,
    createdAt: found.createdAt,
  };
  return { ok: true, account: safeAccount };
}

export async function resetLocalPassword(
  email: string,
  newPassword: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const normalized = email.trim().toLowerCase();
  if (newPassword.length < 6) {
    return { ok: false, error: 'New password must be at least 6 characters.' };
  }
  const accounts = getLocalAccounts();
  const idx = accounts.findIndex((a) => a.email === normalized);
  if (idx === -1) {
    return {
      ok: false,
      error: 'No local account found with that email on this device.',
    };
  }
  const { salt, hash } = await hashPasswordLocal(newPassword);
  accounts[idx] = { ...accounts[idx], passwordSalt: salt, passwordHash: hash };
  saveLocalAccounts(accounts);
  return { ok: true };
}

export function deleteLocalAccount(email: string, accountId?: string): void {
  const normalized = email.trim().toLowerCase();
  const accounts = getLocalAccounts();
  const toDelete = accounts.filter((a) => a.email === normalized);
  toDelete.forEach((acc) => {
    try {
      localStorage.removeItem(`${ACCOUNT_DATA_PREFIX}${acc.id}`);
    } catch {
      // Ignore
    }
  });
  if (accountId) {
    try {
      localStorage.removeItem(`${ACCOUNT_DATA_PREFIX}${accountId}`);
    } catch {
      // Ignore
    }
  }
  const remaining = accounts.filter((a) => a.email !== normalized);
  saveLocalAccounts(remaining);
  clearFitState();
}

export function compressImageFile(
  file: File,
  maxDimension = 1024,
  quality = 0.82
): Promise<{ dataUrl: string; base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file could not be decoded as an image.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const mimeType = 'image/jpeg';
        const dataUrl = canvas.toDataURL(mimeType, quality);
        const base64 = dataUrl.split(',')[1] || '';
        resolve({ dataUrl, base64, mimeType });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function buildCoachContextSummary(state: FitAppState): string {
  const p = state.profile;
  if (!p) return 'No user health profile set yet.';
  const today = todayIso();
  const todayMeals = state.meals.filter((m) => m.date === today);
  const totalCal = Math.round(todayMeals.reduce((s, m) => s + m.calories, 0));
  const totalPro = Math.round(todayMeals.reduce((s, m) => s + m.protein, 0));
  const water = state.waterLogs.find((w) => w.date === today)?.glasses ?? 0;
  const recentWorkouts = state.workoutHistory
    .slice(0, 4)
    .map((w) => `${w.date}: ${w.title} (${Math.round(w.durationSeconds / 60)} min)`)
    .join('; ');
  const latestWeight = state.weightHistory.at(-1)?.weightKg ?? p.weightKg;
  const latestMeas = state.measurements.at(-1);

  return [
    `Name: ${p.fullName}, Age: ${p.age}, Height: ${p.heightCm} cm, Current weight: ${latestWeight} kg`,
    `Goal: ${p.fitnessGoal}, Activity: ${p.activityLevel}, Food preference: ${p.foodPreference}`,
    `Allergies: ${p.allergies || 'None'}, Dietary restrictions: ${p.dietaryRestrictions || 'None'}`,
    `Workout setting: ${p.workoutLocation} (${p.workoutExperience}), Equipment: ${p.equipment || 'Bodyweight'}`,
    `Daily targets: ${p.dailyCalorieGoal} kcal, ${p.dailyProteinGoal}g protein, ${p.dailyWaterGlassesGoal} glasses water`,
    `Today (${today}) logged: ${totalCal} kcal, ${totalPro}g protein, ${water} glasses water`,
    todayMeals.length
      ? `Today's meals: ${todayMeals.map((m) => `${m.category} - ${m.name} (${m.calories} kcal)`).join('; ')}`
      : 'Today’s meals: none logged yet.',
    state.dietPlan
      ? `Active diet plan: ${state.dietPlan.planName} (${state.dietPlan.meals.map((m) => `${m.slot}: ${m.foodName}`).join(' | ')})`
      : 'Active diet plan: none generated yet.',
    latestMeas
      ? `Latest manual measurements (${latestMeas.date}): Waist ${latestMeas.waistCm ?? '-'} cm, Chest ${latestMeas.chestCm ?? '-'} cm, Hip ${latestMeas.hipCm ?? '-'} cm`
      : '',
    recentWorkouts ? `Recent workouts: ${recentWorkouts}` : 'Recent workouts: none yet.',
  ]
    .filter(Boolean)
    .join('\n');
}
