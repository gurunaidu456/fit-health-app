import { GoogleGenAI } from '@google/genai';

const MODEL = 'gemini-helium';
const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BASE64_LENGTH = 8_000_000; // ~6MB raw binary image

export interface ImagePayload {
  data: string;
  mime_type: string;
}

export interface FoodItemForReport {
  name: string;
  servingLabel?: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
}

export interface UserProfileInput {
  age?: number;
  heightCm?: number;
  weightKg?: number;
  gender?: string;
  activityLevel?: string;
  fitnessGoal?: string;
  foodPreference?: string;
  workoutExperience?: string;
  workoutLocation?: string;
  equipment?: string;
  allergies?: string;
  dietaryRestrictions?: string;
  dailyCalorieGoal?: number;
  budget?: string;
  replaceSlot?: string;
  currentMealName?: string;
  category?: string;
  level?: string;
}

export interface UserContextInput {
  contextSummary?: string;
  mode?: 'coach' | 'nutrition' | string;
  history?: Array<{ role?: string; text?: string }>;
}

export class AiServiceError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new AiServiceError(
      'Gemini AI is not configured on the server (missing GEMINI_API_KEY).',
      503
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function cleanText(value: unknown, maxLen = 400): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function clampNum(value: unknown, min: number, max: number, fallback = 0): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n * 10) / 10));
}

export function validateImageInput(raw: unknown): ImagePayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const data = typeof obj.data === 'string' ? obj.data.trim() : '';
  const mimeRaw =
    typeof obj.mimeType === 'string'
      ? obj.mimeType
      : typeof obj.mime_type === 'string'
        ? obj.mime_type
        : '';
  const mime = mimeRaw.trim().toLowerCase();
  if (!data || !ALLOWED_IMAGE_MIME_TYPES.has(mime)) return null;
  const stripped = data.includes(',') ? data.split(',').pop()?.trim() || '' : data;
  if (!stripped || stripped.length > MAX_BASE64_LENGTH) return null;
  if (!/^[A-Za-z0-9+/=]+$/.test(stripped)) return null;
  return { data: stripped, mime_type: mime };
}

function parseJsonStrict<T>(rawText: string | undefined, context: string): T {
  const raw = (rawText ?? '').trim();
  if (!raw) {
    throw new AiServiceError(`Empty response from Gemini during ${context}.`, 502);
  }
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : raw;
  try {
    return JSON.parse(candidate) as T;
  } catch {
    throw new AiServiceError(
      `Gemini returned an invalid structured format during ${context}.`,
      502
    );
  }
}

async function runWithRetry<T>(fn: () => Promise<T>, context: string, retries = 1): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof AiServiceError) throw err;
      lastErr = err;
      const msg = err instanceof Error ? err.message : '';
      const retryable =
        msg.includes('503') || msg.includes('timeout') || msg.includes('ECONNRESET');
      if (!retryable || attempt === retries) break;
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
    }
  }

  const message = lastErr instanceof Error ? lastErr.message : 'Upstream AI error';
  if (
    message.includes('API_KEY_INVALID') ||
    message.includes('PERMISSION_DENIED') ||
    message.includes('403')
  ) {
    throw new AiServiceError(
      'AI service key is unavailable or invalid. Please check your server configuration.',
      401
    );
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    throw new AiServiceError(
      'AI rate limit reached right now. Please wait a moment and try again.',
      429
    );
  }
  throw new AiServiceError(
    `Unable to complete ${context} right now. ${message.slice(0, 180)}`,
    502
  );
}

/**
 * 1. analyseFoodImage(image, portion)
 * Recognizes visible food items (Indian & global), estimates serving sizes,
 * and returns estimated calories and nutrients with explicit uncertainty ranges.
 */
export async function analyseFoodImage(image: ImagePayload, portion = '') {
  const ai = getClient();
  const safePortion = cleanText(portion, 300);

  const prompt = `Analyze this food photo carefully. Identify ALL visible food items, including Indian dishes (idli, dosa, rice, chapati, roti, dal, sambar, curd, raita, paneer, chicken curry, eggs, biryani, poha, upma, rajma, chole, sabzi, chutney, paratha, fruits, vegetables, salads, milk, etc.) and global foods.

Portion / user note: ${safePortion || 'Not specified — use standard single serving estimates.'}

Rules:
- ALL calorie and nutrient numbers are visual estimates with uncertainty, never exact values.
- For each item include realistic calorieRangeMin and calorieRangeMax to show estimation uncertainty.
- Provide practical serving descriptions (e.g., "2 medium pieces (~100g)", "1 katori (~150g)", "1 chapati (~35g)").
- If no food is clearly visible, return an empty items array and explain in summary.
- Ask the user to confirm serving sizes in estimateDisclaimer.`;

  const interaction = await runWithRetry(
    () =>
      ai.interactions.create({
        model: MODEL,
        system_instruction:
          'You are FIT Nutrition Vision, an expert Indian and global dietetics food recognizer. Return strictly valid JSON matching the schema. Always frame calorie and nutrition figures as estimates with uncertainty.',
        input: [
          { type: 'image', mime_type: image.mime_type, data: image.data },
          { type: 'text', text: prompt },
        ],
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              mealTitle: { type: 'string' },
              summary: { type: 'string' },
              estimateDisclaimer: { type: 'string' },
              uncertaintyNote: { type: 'string' },
              items: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    servingLabel: { type: 'string' },
                    estimatedGrams: { type: 'number' },
                    calories: { type: 'number' },
                    calorieRangeMin: { type: 'number' },
                    calorieRangeMax: { type: 'number' },
                    protein: { type: 'number' },
                    carbs: { type: 'number' },
                    fat: { type: 'number' },
                    fiber: { type: 'number' },
                    cuisineTag: { type: 'string' },
                    confidence: { type: 'string', enum: ['High', 'Medium', 'Low'] },
                    notes: { type: 'string' },
                  },
                  required: [
                    'name',
                    'servingLabel',
                    'estimatedGrams',
                    'calories',
                    'protein',
                    'carbs',
                    'fat',
                    'fiber',
                    'confidence',
                  ],
                },
              },
            },
            required: ['mealTitle', 'summary', 'estimateDisclaimer', 'items'],
          },
        },
      }),
    'food image analysis'
  );

  const parsed = parseJsonStrict<Record<string, unknown>>(
    interaction.output_text,
    'food image analysis'
  );
  const rawItems = Array.isArray(parsed.items) ? parsed.items : [];

  const items = rawItems.slice(0, 20).map((entry) => {
    const item = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const calories = clampInt(item.calories, 0, 5000, 0);
    const minDefault = Math.round(calories * 0.85);
    const maxDefault = Math.round(calories * 1.15);
    return {
      name: cleanText(item.name, 120) || 'Food item',
      servingLabel: cleanText(item.servingLabel, 120) || '1 serving',
      estimatedGrams: clampInt(item.estimatedGrams, 5, 2000, 100),
      calories,
      calorieRangeMin: clampInt(item.calorieRangeMin, 0, 6000, minDefault),
      calorieRangeMax: clampInt(item.calorieRangeMax, 0, 6000, maxDefault),
      protein: clampNum(item.protein, 0, 300, 0),
      carbs: clampNum(item.carbs, 0, 500, 0),
      fat: clampNum(item.fat, 0, 300, 0),
      fiber: clampNum(item.fiber, 0, 150, 0),
      cuisineTag: cleanText(item.cuisineTag, 40) || undefined,
      confidence:
        item.confidence === 'High' || item.confidence === 'Low'
          ? item.confidence
          : 'Medium',
      notes: cleanText(item.notes, 200) || undefined,
    };
  });

  return {
    mealTitle: cleanText(parsed.mealTitle, 120) || 'Scanned Meal',
    summary:
      cleanText(parsed.summary, 400) ||
      'Estimated nutrition based on visible food items.',
    estimateDisclaimer:
      cleanText(parsed.estimateDisclaimer, 350) ||
      'All calorie and nutrient figures from photos are estimates with uncertainty. Please confirm serving sizes before logging.',
    uncertaintyNote:
      cleanText(parsed.uncertaintyNote, 300) ||
      'Hidden cooking oils, ghee, gravies, and exact portion depth can shift calories by roughly ±15–25%.',
    items,
  };
}

/**
 * 2. generateNutritionReport(foodItems)
 * Evaluates a list of confirmed/logged food items and produces a concise,
 * actionable nutrition report with balance feedback, micronutrient highlights,
 * and healthier Indian-friendly suggestions.
 */
export async function generateNutritionReport(foodItems: FoodItemForReport[]) {
  const ai = getClient();
  const safeItems = foodItems
    .slice(0, 30)
    .map((f) => ({
      name: cleanText(f.name, 120),
      servingLabel: cleanText(f.servingLabel || '1 serving', 100),
      calories: clampInt(f.calories, 0, 5000, 0),
      protein: clampNum(f.protein, 0, 300, 0),
      carbs: clampNum(f.carbs, 0, 500, 0),
      fat: clampNum(f.fat, 0, 300, 0),
      fiber: clampNum(f.fiber, 0, 150, 0),
    }))
    .filter((f) => f.name.length > 0);

  if (safeItems.length === 0) {
    throw new AiServiceError('Provide at least one valid food item to generate a report.', 400);
  }

  const totals = safeItems.reduce(
    (acc, item) => ({
      calories: acc.calories + item.calories,
      protein: Math.round((acc.protein + item.protein) * 10) / 10,
      carbs: Math.round((acc.carbs + item.carbs) * 10) / 10,
      fat: Math.round((acc.fat + item.fat) * 10) / 10,
      fiber: Math.round((acc.fiber + item.fiber) * 10) / 10,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
  );

  const itemsText = safeItems
    .map(
      (i) =>
        `- ${i.name} (${i.servingLabel}): ${i.calories} kcal, P ${i.protein}g, C ${i.carbs}g, F ${i.fat}g, Fib ${i.fiber}g`
    )
    .join('\n');

  const prompt = `Review these food items and produce a practical, non-medical nutrition report.

Food items:
${itemsText}

Calculated totals: ${totals.calories} kcal | Protein ${totals.protein}g | Carbs ${totals.carbs}g | Fat ${totals.fat}g | Fibre ${totals.fiber}g

Guidelines:
- Be supportive, balanced, and practical (include approachable Indian swaps where relevant).
- Clearly label nutrition assessments as estimates, never medical advice.
- Focus on protein adequacy, fiber/satiety, carb/fat balance, likely micronutrients, and 2–3 easy upgrades.`;

  const interaction = await runWithRetry(
    () =>
      ai.interactions.create({
        model: MODEL,
        system_instruction:
          'You are FIT Nutrition Analyst. Return concise, balanced, non-medical nutrition reports strictly matching the requested JSON schema.',
        input: prompt,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              headline: { type: 'string' },
              balanceSummary: { type: 'string' },
              macroBreakdownNote: { type: 'string' },
              strengths: { type: 'array', items: { type: 'string' } },
              improvementTips: { type: 'array', items: { type: 'string' } },
              micronutrientHighlights: { type: 'array', items: { type: 'string' } },
              disclaimer: { type: 'string' },
            },
            required: [
              'headline',
              'balanceSummary',
              'macroBreakdownNote',
              'strengths',
              'improvementTips',
              'disclaimer',
            ],
          },
        },
      }),
    'nutrition report generation'
  );

  const parsed = parseJsonStrict<Record<string, unknown>>(
    interaction.output_text,
    'nutrition report generation'
  );

  return {
    totals,
    headline: cleanText(parsed.headline, 120) || 'Nutrition Summary',
    balanceSummary: cleanText(parsed.balanceSummary, 500) || '',
    macroBreakdownNote: cleanText(parsed.macroBreakdownNote, 400) || '',
    strengths: Array.isArray(parsed.strengths)
      ? parsed.strengths.slice(0, 6).map((s) => cleanText(s, 200)).filter(Boolean)
      : [],
    improvementTips: Array.isArray(parsed.improvementTips)
      ? parsed.improvementTips.slice(0, 6).map((s) => cleanText(s, 200)).filter(Boolean)
      : [],
    micronutrientHighlights: Array.isArray(parsed.micronutrientHighlights)
      ? parsed.micronutrientHighlights
          .slice(0, 6)
          .map((s) => cleanText(s, 180))
          .filter(Boolean)
      : [],
    disclaimer:
      cleanText(parsed.disclaimer, 300) ||
      'Estimated nutrition summary for general wellness only — not a medical diagnosis or prescription.',
  };
}

/**
 * 3. generateDietPlan(userProfile)
 * Generates a full 5-slot Indian-inclusive daily meal plan or replaces one meal slot.
 */
export async function generateDietPlan(userProfile: UserProfileInput) {
  const ai = getClient();
  const age = clampInt(userProfile.age, 13, 100, 28);
  const heightCm = clampInt(userProfile.heightCm, 120, 230, 170);
  const weightKg = clampNum(userProfile.weightKg, 30, 250, 70);
  const targetCalories = clampInt(userProfile.dailyCalorieGoal, 1200, 4500, 2000);
  const budget = cleanText(userProfile.budget || 'Moderate', 60);
  const replaceSlot = cleanText(userProfile.replaceSlot || '', 40);
  const currentMealName = cleanText(userProfile.currentMealName || '', 120);

  const instruction = replaceSlot
    ? `Replace ONLY the "${replaceSlot}" meal (currently "${currentMealName}") with a fresh, nutritious Indian-friendly alternative matching the user's profile and similar calorie/protein budget. Return a single-item array inside meals.`
    : `Create a balanced, practical 1-day Indian-inclusive meal plan with ALL FIVE meal slots in exact order:
1. "Breakfast"
2. "Mid-morning snack"
3. "Lunch"
4. "Evening snack"
5. "Dinner"`;

  const prompt = `${instruction}

User profile:
- Age: ${age}
- Height: ${heightCm} cm
- Weight: ${weightKg} kg
- Activity level: ${cleanText(userProfile.activityLevel || 'Moderate', 60)}
- Goal: ${cleanText(userProfile.fitnessGoal || 'Maintain weight', 60)}
- Food preference: ${cleanText(userProfile.foodPreference || 'Vegetarian', 60)}
- Allergies: ${cleanText(userProfile.allergies || 'None', 200)}
- Dietary restrictions: ${cleanText(userProfile.dietaryRestrictions || 'None', 200)}
- Food budget: ${budget}
- Daily target calories: ~${targetCalories} kcal

Guidelines:
- Include approachable Indian staples respecting Vegetarian / Vegan / Non-vegetarian preferences and strictly avoiding allergies.
- Never recommend extreme starvation diets or unsafe supplements.
- Keep calorie and macro numbers realistic estimates.`;

  const interaction = await runWithRetry(
    () =>
      ai.interactions.create({
        model: MODEL,
        system_instruction:
          'You are FIT Nutrition Planner specializing in balanced Indian and everyday meals. Return strictly valid JSON matching the schema.',
        input: prompt,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              planName: { type: 'string' },
              summary: { type: 'string' },
              hydrationTip: { type: 'string' },
              meals: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    slot: {
                      type: 'string',
                      enum: [
                        'Breakfast',
                        'Mid-morning snack',
                        'Lunch',
                        'Evening snack',
                        'Dinner',
                      ],
                    },
                    foodName: { type: 'string' },
                    servingQuantity: { type: 'string' },
                    calories: { type: 'number' },
                    protein: { type: 'number' },
                    carbs: { type: 'number' },
                    fat: { type: 'number' },
                    fiber: { type: 'number' },
                    prepTip: { type: 'string' },
                  },
                  required: [
                    'slot',
                    'foodName',
                    'servingQuantity',
                    'calories',
                    'protein',
                    'carbs',
                    'fat',
                    'fiber',
                  ],
                },
              },
            },
            required: ['planName', 'summary', 'meals'],
          },
        },
      }),
    'diet plan generation'
  );

  const parsed = parseJsonStrict<Record<string, unknown>>(
    interaction.output_text,
    'diet plan generation'
  );
  const rawMeals = Array.isArray(parsed.meals) ? parsed.meals : [];
  if (rawMeals.length === 0) {
    throw new AiServiceError('AI returned an empty diet plan. Please try again.', 502);
  }

  return {
    planName: cleanText(parsed.planName, 120) || 'Personalized Daily Plan',
    summary: cleanText(parsed.summary, 400) || '',
    hydrationTip: cleanText(parsed.hydrationTip, 280) || undefined,
    meals: rawMeals.slice(0, 6).map((entry) => {
      const m = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
      return {
        slot: cleanText(m.slot, 40) || replaceSlot || 'Lunch',
        foodName: cleanText(m.foodName, 160) || 'Balanced Indian meal',
        servingQuantity: cleanText(m.servingQuantity, 120) || '1 serving',
        calories: clampInt(m.calories, 0, 2500, 350),
        protein: clampNum(m.protein, 0, 200, 10),
        carbs: clampNum(m.carbs, 0, 300, 40),
        fat: clampNum(m.fat, 0, 150, 10),
        fiber: clampNum(m.fiber, 0, 80, 4),
        prepTip: cleanText(m.prepTip, 200) || undefined,
      };
    }),
  };
}

/**
 * 4. analyseBodyImage(frontImage, sideImage)
 * Supportive, non-medical visual posture & proportion observations ONLY.
 * Never claims exact body fat percentage, weight, or precise tape measurements.
 */
export async function analyseBodyImage(
  frontImage: ImagePayload | null,
  sideImage: ImagePayload | null,
  profileSummary = ''
) {
  if (!frontImage && !sideImage) {
    throw new AiServiceError(
      'Please provide at least a front or side photo (JPEG, PNG, or WebP under 6 MB).',
      400
    );
  }

  const ai = getClient();
  const contentBlocks: Array<
    | { type: 'image'; mime_type: string; data: string }
    | { type: 'text'; text: string }
  > = [];

  if (frontImage) {
    contentBlocks.push({
      type: 'image',
      mime_type: frontImage.mime_type,
      data: frontImage.data,
    });
  }
  if (sideImage) {
    contentBlocks.push({
      type: 'image',
      mime_type: sideImage.mime_type,
      data: sideImage.data,
    });
  }

  const views =
    frontImage && sideImage ? 'front and side' : frontImage ? 'front' : 'side';

  contentBlocks.push({
    type: 'text',
    text: `Review the provided ${views} standing photo(s) strictly as a respectful, non-medical visual fitness assessment.

User context: ${cleanText(profileSummary, 700) || 'Not provided'}

Strict rules:
- Return visual observations ONLY.
- NEVER claim exact body fat percentage, precise body weight, medical diagnosis, or exact cm/inch measurements from photos.
- Focus on visible body proportions, general frame description, posture cues (shoulders, head alignment, back curvature if visible), and supportive fitness goal suggestions.
- Recommend manual tape measurements for reliable progress tracking.`,
  });

  const interaction = await runWithRetry(
    () =>
      ai.interactions.create({
        model: MODEL,
        system_instruction:
          'You are FIT Body & Posture Coach. Be respectful, encouraging, and strictly non-medical. Never claim accurate body fat percentage or exact measurements from photos. Return valid JSON matching the schema.',
        input: contentBlocks,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              imageQualityNote: { type: 'string' },
              bodyProportions: { type: 'string' },
              generalShapeDescription: { type: 'string' },
              postureObservations: { type: 'array', items: { type: 'string' } },
              measurementGuidance: { type: 'string' },
              fitnessGoalSuggestions: { type: 'array', items: { type: 'string' } },
              recommendedFocusAreas: { type: 'array', items: { type: 'string' } },
              disclaimer: { type: 'string' },
            },
            required: [
              'imageQualityNote',
              'bodyProportions',
              'generalShapeDescription',
              'postureObservations',
              'measurementGuidance',
              'fitnessGoalSuggestions',
              'recommendedFocusAreas',
              'disclaimer',
            ],
          },
        },
      }),
    'body image analysis'
  );

  const parsed = parseJsonStrict<Record<string, unknown>>(
    interaction.output_text,
    'body image analysis'
  );

  return {
    visualAssessmentOnly: true,
    imageQualityNote: cleanText(parsed.imageQualityNote, 300),
    bodyProportions: cleanText(parsed.bodyProportions, 500),
    generalShapeDescription: cleanText(parsed.generalShapeDescription, 400),
    postureObservations: Array.isArray(parsed.postureObservations)
      ? parsed.postureObservations.slice(0, 8).map((s) => cleanText(s, 220)).filter(Boolean)
      : [],
    measurementGuidance: cleanText(parsed.measurementGuidance, 350),
    fitnessGoalSuggestions: Array.isArray(parsed.fitnessGoalSuggestions)
      ? parsed.fitnessGoalSuggestions.slice(0, 6).map((s) => cleanText(s, 220)).filter(Boolean)
      : [],
    recommendedFocusAreas: Array.isArray(parsed.recommendedFocusAreas)
      ? parsed.recommendedFocusAreas.slice(0, 6).map((s) => cleanText(s, 140)).filter(Boolean)
      : [],
    disclaimer:
      cleanText(parsed.disclaimer, 350) ||
      'Visual assessment only — photos cannot accurately measure body fat percentage, medical status, or exact dimensions. Use manual tape measurements for reliable tracking.',
  };
}

/**
 * 5. generateWorkoutPlan(userProfile)
 * Generates a personalized workout tailored to goals, level, category, and equipment.
 */
export async function generateWorkoutPlan(userProfile: UserProfileInput) {
  const ai = getClient();
  const category = cleanText(userProfile.category || 'Full body workout', 80);
  const level = cleanText(userProfile.level || userProfile.workoutExperience || 'Beginner', 40);
  const age = clampInt(userProfile.age, 13, 100, 28);

  const prompt = `Design a safe, effective, well-structured workout session.

Category: ${category}
Difficulty level: ${level}
User profile:
- Age: ${age}
- Goal: ${cleanText(userProfile.fitnessGoal || 'Maintain weight', 60)}
- Setting: ${cleanText(userProfile.workoutLocation || 'Home workout', 40)}
- Equipment available: ${cleanText(userProfile.equipment || 'Bodyweight only', 200)}
- Experience: ${cleanText(userProfile.workoutExperience || level, 40)}

Return 5 to 7 exercises with clear form coaching. For illustrationKey pick the closest match from: "squat", "pushup", "plank", "lunge", "row", "deadlift", "shoulder", "arm", "cardio", "core".`;

  const interaction = await runWithRetry(
    () =>
      ai.interactions.create({
        model: MODEL,
        system_instruction:
          'You are FIT Certified Strength & Conditioning Coach. Build progressive, safe, non-extreme workouts tailored to user experience and equipment. Return valid JSON matching the schema.',
        input: prompt,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              category: { type: 'string' },
              level: { type: 'string', enum: ['Beginner', 'Intermediate', 'Advanced'] },
              estimatedMinutes: { type: 'number' },
              estimatedCaloriesBurn: { type: 'number' },
              warmup: { type: 'string' },
              cooldown: { type: 'string' },
              exercises: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    targetMuscles: { type: 'string' },
                    startingPosition: { type: 'string' },
                    instructions: { type: 'array', items: { type: 'string' } },
                    sets: { type: 'number' },
                    reps: { type: 'string' },
                    restSeconds: { type: 'number' },
                    difficulty: {
                      type: 'string',
                      enum: ['Beginner', 'Intermediate', 'Advanced'],
                    },
                    illustrationKey: {
                      type: 'string',
                      enum: [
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
                      ],
                    },
                  },
                  required: [
                    'name',
                    'targetMuscles',
                    'startingPosition',
                    'instructions',
                    'sets',
                    'reps',
                    'restSeconds',
                    'difficulty',
                    'illustrationKey',
                  ],
                },
              },
            },
            required: [
              'title',
              'category',
              'level',
              'estimatedMinutes',
              'warmup',
              'cooldown',
              'exercises',
            ],
          },
        },
      }),
    'workout generation'
  );

  const parsed = parseJsonStrict<Record<string, unknown>>(
    interaction.output_text,
    'workout generation'
  );
  const rawExercises = Array.isArray(parsed.exercises) ? parsed.exercises : [];
  if (rawExercises.length === 0) {
    throw new AiServiceError('AI returned an empty workout plan. Please try again.', 502);
  }

  return {
    title: cleanText(parsed.title, 120) || `${level} ${category}`,
    category: cleanText(parsed.category, 80) || category,
    level:
      parsed.level === 'Intermediate' || parsed.level === 'Advanced'
        ? parsed.level
        : 'Beginner',
    estimatedMinutes: clampInt(parsed.estimatedMinutes, 10, 120, 30),
    estimatedCaloriesBurn: clampInt(parsed.estimatedCaloriesBurn, 50, 1200, 220),
    warmup: cleanText(parsed.warmup, 300) || '3–5 min dynamic mobility.',
    cooldown: cleanText(parsed.cooldown, 300) || '3–5 min static stretching.',
    exercises: rawExercises.slice(0, 10).map((entry) => {
      const ex = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
      return {
        name: cleanText(ex.name, 120) || 'Exercise',
        targetMuscles: cleanText(ex.targetMuscles, 140) || 'Full body',
        startingPosition: cleanText(ex.startingPosition, 240) || 'Neutral posture.',
        instructions: Array.isArray(ex.instructions)
          ? ex.instructions.slice(0, 6).map((s) => cleanText(s, 220)).filter(Boolean)
          : ['Move smoothly with controlled breathing.'],
        sets: clampInt(ex.sets, 1, 8, 3),
        reps: cleanText(ex.reps, 40) || '10–12 reps',
        restSeconds: clampInt(ex.restSeconds, 15, 240, 60),
        difficulty:
          ex.difficulty === 'Intermediate' || ex.difficulty === 'Advanced'
            ? ex.difficulty
            : 'Beginner',
        illustrationKey: cleanText(ex.illustrationKey, 20) || 'core',
      };
    }),
  };
}

/**
 * 6. chatWithFitCoach(message, userContext)
 * Grounded conversational coaching assistant for nutrition, exercise form,
 * substitutions, and weekly progress reviews.
 */
export async function chatWithFitCoach(message: string, userContext: UserContextInput = {}) {
  const safeMessage = cleanText(message, 1500);
  if (!safeMessage) {
    throw new AiServiceError('Please enter a message.', 400);
  }

  const ai = getClient();
  const mode = userContext.mode === 'nutrition' ? 'nutrition' : 'coach';
  const contextSummary = cleanText(userContext.contextSummary || '', 3500);
  const historyRaw = Array.isArray(userContext.history)
    ? userContext.history.slice(-12)
    : [];

  const historyLines = historyRaw
    .map((item) => {
      if (!item || typeof item !== 'object') return '';
      const role = item.role === 'assistant' ? 'Coach' : 'User';
      const text = cleanText(item.text, 800);
      return text ? `${role}: ${text}` : '';
    })
    .filter(Boolean)
    .join('\n');

  const systemInstruction =
    mode === 'nutrition'
      ? 'You are FIT Nutrition Assistant inside the Food & Diet section. Give practical, encouraging guidance tailored to Indian and everyday home-cooked meals. Never diagnose medical conditions, prescribe medicine, or recommend extreme diets.'
      : 'You are FIT AI Coach, a warm, practical health and fitness partner. Answer nutrition, meal substitution, exercise form, and progress review questions using user context when provided. Never diagnose medical conditions, prescribe medicine, or recommend extreme diets.';

  const fullInput = [
    contextSummary ? `USER SNAPSHOT:\n${contextSummary}` : '',
    historyLines ? `RECENT CONVERSATION:\n${historyLines}` : '',
    `USER MESSAGE:\n${safeMessage}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const interaction = await runWithRetry(
    () =>
      ai.interactions.create({
        model: MODEL,
        system_instruction: systemInstruction,
        input: fullInput,
        generation_config: { thinking_level: 'low' },
        store: false,
      }),
    'FIT AI Coach chat'
  );

  const reply = interaction.output_text?.trim();
  if (!reply) {
    throw new AiServiceError('Empty response received from FIT AI Coach.', 502);
  }
  return { reply };
}
