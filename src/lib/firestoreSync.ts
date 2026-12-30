import { deleteUser, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  BodyMeasurement,
  BodyScanRecord,
  ChatMessage,
  DietPlan,
  FitAppState,
  HealthProfile,
  MealEntry,
  UserAccount,
  WaterLog,
  WeightEntry,
  WorkoutPlan,
  WorkoutSession,
} from '../types/fit';
import { db, handleFirestoreError, OperationType } from './firebase';

const SAFE_ID_RE = /^[a-zA-Z0-9_\-]+$/;

function safeId(raw: string, prefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 128);
  if (cleaned && SAFE_ID_RE.test(cleaned)) return cleaned;
  return `${prefix}-${Date.now()}`;
}

function clampStr(value: string | undefined | null, maxLen: number, fallback = ''): string {
  const s = (value ?? fallback).trim();
  return s.slice(0, maxLen);
}

function clampNum(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function safeDate(value: string): string {
  if (isIsoDate(value)) return value;
  return new Date().toISOString().slice(0, 10);
}

function clampStringArray(items: string[] | undefined, maxItems: number, maxStrLen = 500): string[] {
  return (items || [])
    .slice(0, maxItems)
    .map((s) => clampStr(String(s), maxStrLen))
    .filter(Boolean);
}

function userDocRef(uid: string) {
  return doc(db, 'users', uid);
}

function toUserAccount(user: User): UserAccount {
  return {
    id: user.uid,
    email: user.email || 'user@fit.cloud',
    provider: 'firebase-google',
    isDemo: false,
    createdAt: user.metadata.creationTime || new Date().toISOString(),
  };
}

export async function ensureCloudUserDoc(
  user: User,
  defaults?: Partial<{ profileCompleted: boolean; privacySaveThumbnails: boolean; privacyShareCoach: boolean }>
): Promise<{ profileCompleted: boolean; privacySaveThumbnails: boolean; privacyShareCoach: boolean }> {
  const path = `users/${user.uid}`;
  const ref = userDocRef(user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        profileCompleted: Boolean(data.profileCompleted),
        privacySaveThumbnails: Boolean(data.privacySaveThumbnails ?? false),
        privacyShareCoach: Boolean(data.privacyShareCoach ?? true),
      };
    }
    const payload = {
      ownerId: user.uid,
      email: clampStr(user.email, 254, 'user@fit.cloud'),
      profileCompleted: defaults?.profileCompleted ?? false,
      privacySaveThumbnails: defaults?.privacySaveThumbnails ?? false,
      privacyShareCoach: defaults?.privacyShareCoach ?? true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      profileCompleted: payload.profileCompleted,
      privacySaveThumbnails: payload.privacySaveThumbnails,
      privacyShareCoach: payload.privacyShareCoach,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateCloudPrivacy(
  uid: string,
  patch: Partial<FitAppState['privacy']>
): Promise<void> {
  const path = `users/${uid}`;
  const updates: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (typeof patch.saveBodyScanThumbnails === 'boolean') {
    updates.privacySaveThumbnails = patch.saveBodyScanThumbnails;
  }
  if (typeof patch.shareContextWithCoach === 'boolean') {
    updates.privacyShareCoach = patch.shareContextWithCoach;
  }
  try {
    await updateDoc(userDocRef(uid), updates);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveCloudProfile(uid: string, profile: HealthProfile): Promise<void> {
  const profilePath = `users/${uid}/profile/main`;
  const ref = doc(db, 'users', uid, 'profile', 'main');
  try {
    const existingSnap = await getDoc(ref);
    const body: Record<string, unknown> = {
      ownerId: uid,
      fullName: clampStr(profile.fullName, 120, 'FIT Member'),
      age: clampNum(Math.round(profile.age), 10, 120),
      heightCm: clampNum(profile.heightCm, 50, 260),
      weightKg: clampNum(profile.weightKg, 20, 400),
      activityLevel: profile.activityLevel,
      foodPreference: profile.foodPreference,
      fitnessGoal: profile.fitnessGoal,
      workoutExperience: profile.workoutExperience,
      workoutLocation: profile.workoutLocation,
      equipment: clampStr(profile.equipment, 300),
      allergies: clampStr(profile.allergies, 300),
      dietaryRestrictions: clampStr(profile.dietaryRestrictions, 300),
      dailyCalorieGoal: clampNum(Math.round(profile.dailyCalorieGoal), 800, 6000),
      dailyProteinGoal: clampNum(Math.round(profile.dailyProteinGoal), 20, 500),
      dailyWaterGlassesGoal: clampNum(Math.round(profile.dailyWaterGlassesGoal), 1, 30),
      updatedAt: serverTimestamp(),
    };
    if (profile.gender) {
      body.gender = clampStr(profile.gender, 40);
    }

    if (existingSnap.exists()) {
      const { ownerId: _o, ...mutableFields } = body;
      await updateDoc(ref, mutableFields);
    } else {
      await setDoc(ref, { ...body, createdAt: serverTimestamp() });
      await updateDoc(userDocRef(uid), {
        profileCompleted: true,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, profilePath);
  }
}

export async function addCloudMeals(uid: string, entries: MealEntry[]): Promise<void> {
  if (entries.length === 0) return;
  const colPath = `users/${uid}/meals`;
  try {
    const batch = writeBatch(db);
    for (const m of entries) {
      const id = safeId(m.id, 'meal');
      const ref = doc(db, 'users', uid, 'meals', id);
      batch.set(ref, {
        ownerId: uid,
        id,
        date: safeDate(m.date),
        category: m.category,
        name: clampStr(m.name, 160, 'Meal'),
        serving: clampStr(m.serving, 120),
        calories: clampNum(m.calories, 0, 10000),
        protein: clampNum(m.protein, 0, 1000),
        carbs: clampNum(m.carbs, 0, 1500),
        fat: clampNum(m.fat, 0, 1000),
        fiber: clampNum(m.fiber, 0, 300),
        source: m.source,
        isEstimate: Boolean(m.isEstimate),
        loggedAt: clampStr(m.createdAt || new Date().toISOString(), 40),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, colPath);
  }
}

export async function updateCloudMeal(uid: string, m: MealEntry): Promise<void> {
  const id = safeId(m.id, 'meal');
  const path = `users/${uid}/meals/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'meals', id), {
      date: safeDate(m.date),
      category: m.category,
      name: clampStr(m.name, 160, 'Meal'),
      serving: clampStr(m.serving, 120),
      calories: clampNum(m.calories, 0, 10000),
      protein: clampNum(m.protein, 0, 1000),
      carbs: clampNum(m.carbs, 0, 1500),
      fat: clampNum(m.fat, 0, 1000),
      fiber: clampNum(m.fiber, 0, 300),
      source: m.source,
      isEstimate: Boolean(m.isEstimate),
      loggedAt: clampStr(m.createdAt || new Date().toISOString(), 40),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteCloudMeal(uid: string, mealId: string): Promise<void> {
  const id = safeId(mealId, 'meal');
  const path = `users/${uid}/meals/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'meals', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveCloudDietPlan(uid: string, plan: DietPlan): Promise<void> {
  const id = safeId(plan.id, 'diet');
  const path = `users/${uid}/dietPlans/${id}`;
  const ref = doc(db, 'users', uid, 'dietPlans', id);
  const meals = (plan.meals || []).slice(0, 10).map((m) => ({
    id: safeId(m.id, 'dm'),
    slot: m.slot,
    foodName: clampStr(m.foodName, 180),
    servingQuantity: clampStr(m.servingQuantity, 160),
    calories: clampNum(m.calories, 0, 5000),
    protein: clampNum(m.protein, 0, 300),
    carbs: clampNum(m.carbs, 0, 500),
    fat: clampNum(m.fat, 0, 300),
    fiber: clampNum(m.fiber, 0, 120),
    ...(m.prepTip ? { prepTip: clampStr(m.prepTip, 260) } : {}),
  }));
  const base: Record<string, unknown> = {
    planName: clampStr(plan.planName, 160, 'Daily Diet Plan'),
    summary: clampStr(plan.summary, 800),
    budget: clampStr(plan.budget, 60, 'Moderate'),
    meals,
    updatedAt: serverTimestamp(),
  };
  if (plan.hydrationTip) {
    base.hydrationTip = clampStr(plan.hydrationTip, 400);
  }
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, base);
    } else {
      await setDoc(ref, {
        ...base,
        ownerId: uid,
        id,
        generatedAt: clampStr(plan.generatedAt || new Date().toISOString(), 40),
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function setCloudWaterLog(uid: string, date: string, glasses: number): Promise<void> {
  const safeD = safeDate(date);
  const path = `users/${uid}/waterLogs/${safeD}`;
  const ref = doc(db, 'users', uid, 'waterLogs', safeD);
  const clampedGlasses = clampNum(Math.round(glasses), 0, 40);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        glasses: clampedGlasses,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        date: safeD,
        glasses: clampedGlasses,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveCloudBodyScan(uid: string, scan: BodyScanRecord): Promise<void> {
  // Never store body photographs or base64 thumbnails in Firestore
  const id = safeId(scan.id, 'scan');
  const path = `users/${uid}/bodyScans/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'bodyScans', id), {
      ownerId: uid,
      id,
      date: safeDate(scan.date),
      imageQualityNote: clampStr(scan.imageQualityNote, 500),
      bodyProportions: clampStr(scan.bodyProportions, 800),
      generalShapeDescription: clampStr(scan.generalShapeDescription, 800),
      postureObservations: clampStringArray(scan.postureObservations, 12),
      measurementGuidance: clampStr(scan.measurementGuidance, 800),
      fitnessGoalSuggestions: clampStringArray(scan.fitnessGoalSuggestions, 12),
      recommendedFocusAreas: clampStringArray(scan.recommendedFocusAreas, 12),
      disclaimer: clampStr(scan.disclaimer, 600),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveCloudMeasurement(uid: string, m: BodyMeasurement): Promise<void> {
  const id = safeId(m.id, 'bm');
  const path = `users/${uid}/measurements/${id}`;
  const payload: Record<string, unknown> = {
    ownerId: uid,
    id,
    date: safeDate(m.date),
    heightCm: clampNum(m.heightCm, 50, 260),
    weightKg: clampNum(m.weightKg, 20, 400),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (typeof m.chestCm === 'number') payload.chestCm = clampNum(m.chestCm, 10, 250);
  if (typeof m.waistCm === 'number') payload.waistCm = clampNum(m.waistCm, 10, 250);
  if (typeof m.hipCm === 'number') payload.hipCm = clampNum(m.hipCm, 10, 250);
  if (typeof m.armsCm === 'number') payload.armsCm = clampNum(m.armsCm, 10, 250);
  if (typeof m.thighsCm === 'number') payload.thighsCm = clampNum(m.thighsCm, 10, 250);
  try {
    await setDoc(doc(db, 'users', uid, 'measurements', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveCloudWeight(uid: string, entry: WeightEntry): Promise<void> {
  const safeD = safeDate(entry.date);
  const id = safeId(`w-${safeD}`, 'w');
  const path = `users/${uid}/weightHistory/${id}`;
  const ref = doc(db, 'users', uid, 'weightHistory', id);
  const mutable: Record<string, unknown> = {
    date: safeD,
    weightKg: clampNum(entry.weightKg, 20, 400),
    updatedAt: serverTimestamp(),
  };
  if (entry.note) mutable.note = clampStr(entry.note, 240);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, mutable);
    } else {
      await setDoc(ref, {
        ...mutable,
        ownerId: uid,
        id,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveCloudActiveWorkout(uid: string, plan: WorkoutPlan): Promise<void> {
  const path = `users/${uid}/workouts/active`;
  const ref = doc(db, 'users', uid, 'workouts', 'active');
  const exercises = (plan.exercises || []).slice(0, 20).map((ex) => ({
    id: safeId(ex.id, 'ex'),
    name: clampStr(ex.name, 140),
    targetMuscles: clampStr(ex.targetMuscles, 160),
    startingPosition: clampStr(ex.startingPosition, 400),
    instructions: clampStringArray(ex.instructions, 10, 300),
    sets: clampNum(Math.round(ex.sets), 1, 20),
    reps: clampStr(ex.reps, 40),
    restSeconds: clampNum(Math.round(ex.restSeconds), 0, 600),
    difficulty: ex.difficulty,
    illustrationKey: ex.illustrationKey,
  }));
  const mutable: Record<string, unknown> = {
    id: safeId(plan.id, 'wk'),
    title: clampStr(plan.title, 160, 'Workout Plan'),
    category: clampStr(plan.category, 80, 'Full body workout'),
    level: plan.level,
    estimatedMinutes: clampNum(Math.round(plan.estimatedMinutes), 1, 300),
    estimatedCaloriesBurn: clampNum(Math.round(plan.estimatedCaloriesBurn), 0, 5000),
    warmup: clampStr(plan.warmup, 600),
    cooldown: clampStr(plan.cooldown, 600),
    exercises,
    source: plan.source,
    planCreatedAt: clampStr(plan.createdAt || new Date().toISOString(), 40),
    updatedAt: serverTimestamp(),
  };
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, mutable);
    } else {
      await setDoc(ref, {
        ...mutable,
        ownerId: uid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveCloudWorkoutSession(uid: string, session: WorkoutSession): Promise<void> {
  const id = safeId(session.id, 'ws');
  const path = `users/${uid}/workoutHistory/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'workoutHistory', id), {
      ownerId: uid,
      id,
      date: safeDate(session.date),
      title: clampStr(session.title, 160, 'Workout'),
      category: clampStr(session.category, 80, 'General'),
      durationSeconds: clampNum(Math.round(session.durationSeconds), 0, 86400),
      completedExercises: clampNum(Math.round(session.completedExercises), 0, 100),
      totalExercises: clampNum(Math.round(session.totalExercises), 0, 100),
      completedAt: clampStr(session.completedAt || new Date().toISOString(), 40),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveCloudChatMessage(uid: string, msg: ChatMessage): Promise<void> {
  const id = safeId(msg.id, 'msg');
  const path = `users/${uid}/chatMessages/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'chatMessages', id), {
      ownerId: uid,
      id,
      role: msg.role,
      channel: msg.channel,
      text: clampStr(msg.text, 4000, ' '),
      sentAt: clampStr(msg.createdAt || new Date().toISOString(), 40),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function clearCloudChatChannel(
  uid: string,
  channel: 'coach' | 'nutrition'
): Promise<void> {
  const colPath = `users/${uid}/chatMessages`;
  try {
    const q = query(
      collection(db, colPath),
      where('ownerId', '==', uid),
      where('channel', '==', channel),
      limit(100)
    );
    const snap = await getDocs(q);
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, colPath);
  }
}

export async function loadUserCloudState(user: User): Promise<FitAppState> {
  const uid = user.uid;
  const userMeta = await ensureCloudUserDoc(user);
  const account = toUserAccount(user);

  const fetchList = async <T,>(
    sub: string,
    maxItems: number,
    mapper: (data: Record<string, unknown>) => T
  ): Promise<T[]> => {
    const colPath = `users/${uid}/${sub}`;
    try {
      const q = query(
        collection(db, colPath),
        where('ownerId', '==', uid),
        limit(maxItems)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => mapper(d.data() as Record<string, unknown>));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, colPath);
    }
  };

  let profile: HealthProfile | null = null;
  const profilePath = `users/${uid}/profile/main`;
  try {
    const pSnap = await getDoc(doc(db, 'users', uid, 'profile', 'main'));
    if (pSnap.exists()) {
      const d = pSnap.data();
      profile = {
        fullName: String(d.fullName || 'FIT Member'),
        age: Number(d.age || 25),
        heightCm: Number(d.heightCm || 170),
        weightKg: Number(d.weightKg || 70),
        gender: d.gender ? String(d.gender) : undefined,
        activityLevel: d.activityLevel,
        foodPreference: d.foodPreference,
        fitnessGoal: d.fitnessGoal,
        workoutExperience: d.workoutExperience,
        workoutLocation: d.workoutLocation,
        equipment: String(d.equipment || ''),
        allergies: String(d.allergies || ''),
        dietaryRestrictions: String(d.dietaryRestrictions || ''),
        dailyCalorieGoal: Number(d.dailyCalorieGoal || 2000),
        dailyProteinGoal: Number(d.dailyProteinGoal || 100),
        dailyWaterGlassesGoal: Number(d.dailyWaterGlassesGoal || 8),
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, profilePath);
  }

  let activeWorkout: WorkoutPlan | null = null;
  const workoutPath = `users/${uid}/workouts/active`;
  try {
    const wSnap = await getDoc(doc(db, 'users', uid, 'workouts', 'active'));
    if (wSnap.exists()) {
      const d = wSnap.data();
      activeWorkout = {
        id: String(d.id),
        title: String(d.title),
        category: d.category,
        level: d.level,
        estimatedMinutes: Number(d.estimatedMinutes || 30),
        estimatedCaloriesBurn: Number(d.estimatedCaloriesBurn || 200),
        warmup: String(d.warmup || ''),
        cooldown: String(d.cooldown || ''),
        exercises: Array.isArray(d.exercises) ? d.exercises : [],
        source: d.source === 'ai' ? 'ai' : 'library',
        createdAt: String(d.planCreatedAt || new Date().toISOString()),
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, workoutPath);
  }

  const [meals, dietHistory, waterLogs, bodyScans, measurements, weightHistory, workoutHistory, chatMessages] =
    await Promise.all([
      fetchList<MealEntry>('meals', 150, (d) => ({
        id: String(d.id),
        date: String(d.date),
        category: d.category as MealEntry['category'],
        name: String(d.name),
        serving: String(d.serving || ''),
        calories: Number(d.calories || 0),
        protein: Number(d.protein || 0),
        carbs: Number(d.carbs || 0),
        fat: Number(d.fat || 0),
        fiber: Number(d.fiber || 0),
        source: d.source as MealEntry['source'],
        isEstimate: Boolean(d.isEstimate),
        createdAt: String(d.loggedAt || new Date().toISOString()),
      })),
      fetchList<DietPlan>('dietPlans', 20, (d) => ({
        id: String(d.id),
        planName: String(d.planName),
        summary: String(d.summary || ''),
        hydrationTip: d.hydrationTip ? String(d.hydrationTip) : undefined,
        budget: String(d.budget || 'Moderate'),
        generatedAt: String(d.generatedAt || new Date().toISOString()),
        meals: Array.isArray(d.meals) ? (d.meals as DietPlan['meals']) : [],
      })),
      fetchList<WaterLog>('waterLogs', 60, (d) => ({
        date: String(d.date),
        glasses: Number(d.glasses || 0),
      })),
      fetchList<BodyScanRecord>('bodyScans', 20, (d) => ({
        id: String(d.id),
        date: String(d.date),
        imageQualityNote: String(d.imageQualityNote || ''),
        bodyProportions: String(d.bodyProportions || ''),
        generalShapeDescription: String(d.generalShapeDescription || ''),
        postureObservations: Array.isArray(d.postureObservations) ? (d.postureObservations as string[]) : [],
        measurementGuidance: String(d.measurementGuidance || ''),
        fitnessGoalSuggestions: Array.isArray(d.fitnessGoalSuggestions) ? (d.fitnessGoalSuggestions as string[]) : [],
        recommendedFocusAreas: Array.isArray(d.recommendedFocusAreas) ? (d.recommendedFocusAreas as string[]) : [],
        disclaimer: String(d.disclaimer || ''),
      })),
      fetchList<BodyMeasurement>('measurements', 60, (d) => ({
        id: String(d.id),
        date: String(d.date),
        heightCm: Number(d.heightCm || 170),
        weightKg: Number(d.weightKg || 70),
        chestCm: typeof d.chestCm === 'number' ? d.chestCm : undefined,
        waistCm: typeof d.waistCm === 'number' ? d.waistCm : undefined,
        hipCm: typeof d.hipCm === 'number' ? d.hipCm : undefined,
        armsCm: typeof d.armsCm === 'number' ? d.armsCm : undefined,
        thighsCm: typeof d.thighsCm === 'number' ? d.thighsCm : undefined,
      })),
      fetchList<WeightEntry>('weightHistory', 120, (d) => ({
        id: String(d.id),
        date: String(d.date),
        weightKg: Number(d.weightKg || 70),
        note: d.note ? String(d.note) : undefined,
      })),
      fetchList<WorkoutSession>('workoutHistory', 100, (d) => ({
        id: String(d.id),
        date: String(d.date),
        title: String(d.title),
        category: String(d.category),
        durationSeconds: Number(d.durationSeconds || 0),
        completedExercises: Number(d.completedExercises || 0),
        totalExercises: Number(d.totalExercises || 0),
        completedAt: String(d.completedAt || new Date().toISOString()),
      })),
      fetchList<ChatMessage>('chatMessages', 80, (d) => ({
        id: String(d.id),
        role: d.role === 'assistant' ? 'assistant' : 'user',
        channel: d.channel === 'nutrition' ? 'nutrition' : 'coach',
        text: String(d.text),
        createdAt: String(d.sentAt || new Date().toISOString()),
      })),
    ]);

  // Sort locally to avoid needing composite Firestore indexes for MVP
  meals.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  dietHistory.sort((a, b) => b.generatedAt.localeCompare(a.generatedAt));
  waterLogs.sort((a, b) => a.date.localeCompare(b.date));
  bodyScans.sort((a, b) => b.date.localeCompare(a.date));
  measurements.sort((a, b) => a.date.localeCompare(b.date));
  weightHistory.sort((a, b) => a.date.localeCompare(b.date));
  workoutHistory.sort((a, b) => b.completedAt.localeCompare(a.completedAt));
  chatMessages.sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  return {
    account,
    profile,
    meals,
    dietPlan: dietHistory[0] || null,
    dietHistory,
    waterLogs,
    bodyScans,
    measurements,
    weightHistory,
    activeWorkout,
    workoutHistory,
    chatMessages,
    privacy: {
      saveBodyScanThumbnails: userMeta.privacySaveThumbnails,
      shareContextWithCoach: userMeta.privacyShareCoach,
    },
  };
}

const SUBCOLLECTIONS = [
  'meals',
  'dietPlans',
  'waterLogs',
  'bodyScans',
  'measurements',
  'weightHistory',
  'workoutHistory',
  'chatMessages',
] as const;

export async function deleteCloudUserAccount(user: User): Promise<void> {
  const uid = user.uid;
  try {
    // Delete singletons
    const singletonBatch = writeBatch(db);
    singletonBatch.delete(doc(db, 'users', uid, 'profile', 'main'));
    singletonBatch.delete(doc(db, 'users', uid, 'workouts', 'active'));
    await singletonBatch.commit();

    // Delete bounded subcollections
    for (const sub of SUBCOLLECTIONS) {
      const colPath = `users/${uid}/${sub}`;
      const q = query(
        collection(db, colPath),
        where('ownerId', '==', uid),
        limit(200)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }

    // Delete root user doc
    await deleteDoc(userDocRef(uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }

  // Finally delete the Firebase Auth user
  await deleteUser(user);
}
