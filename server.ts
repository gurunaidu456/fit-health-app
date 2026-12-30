import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  AiServiceError,
  analyseBodyImage,
  analyseFoodImage,
  chatWithFitCoach,
  generateDietPlan,
  generateNutritionReport,
  generateWorkoutPlan,
  isGeminiConfigured,
  validateImageInput,
  type FoodItemForReport,
  type UserProfileInput,
} from './server/geminiService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);

function sendAiError(res: Response, err: unknown, label: string) {
  if (err instanceof AiServiceError) {
    if (err.status < 500 || err.status === 503) {
      console.warn(`[FIT API] ${label} (${err.status}): ${err.message}`);
    } else {
      console.error(`[FIT API Error] ${label}:`, err);
    }
    res.status(err.status).json({ error: err.message });
    return;
  }
  console.error(`[FIT API Error] ${label}:`, err);
  res.status(502).json({
    error: `Unable to complete ${label} right now.`,
  });
}

const ALLOWED_ORIGINS = new Set(
  [
    'https://localhost',
    'capacitor://localhost',
    ...(process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  ]
);

const app = express();
app.disable('x-powered-by');
app.use('/api', (req: Request, res: Response, next) => {
  const origin = req.headers.origin;
  if (typeof origin === 'string' && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});
app.use(express.json({ limit: '16mb' }));
app.use((err: unknown, _req: Request, res: Response, next: (e?: unknown) => void) => {
  if (err && typeof err === 'object' && 'type' in err) {
    const errType = String((err as { type?: string }).type);
    if (errType === 'entity.too.large') {
      res.status(413).json({
        error: 'Uploaded image is too large. Please choose a smaller photo (under 6 MB).',
      });
      return;
    }
    if (errType === 'entity.parse.failed') {
      res.status(400).json({ error: 'Invalid JSON request payload.' });
      return;
    }
  }
  next(err);
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    aiConfigured: isGeminiConfigured(),
    app: 'FIT',
  });
});

// 1. analyseFoodImage(image, portion)
app.post('/api/ai/scan-food', async (req: Request, res: Response) => {
  const image = validateImageInput(req.body?.image);
  if (!image) {
    res.status(400).json({
      error: 'Please provide a valid JPEG, PNG, or WebP food photo under 6 MB.',
    });
    return;
  }
  const portion =
    typeof req.body?.portion === 'string'
      ? req.body.portion
      : typeof req.body?.note === 'string'
        ? req.body.note
        : '';
  try {
    const result = await analyseFoodImage(image, portion);
    res.json(result);
  } catch (err) {
    sendAiError(res, err, 'food scan');
  }
});

// 2. generateNutritionReport(foodItems)
app.post('/api/ai/nutrition-report', async (req: Request, res: Response) => {
  const foodItems = Array.isArray(req.body?.foodItems)
    ? (req.body.foodItems as FoodItemForReport[])
    : [];
  if (foodItems.length === 0) {
    res.status(400).json({ error: 'Please provide at least one food item.' });
    return;
  }
  try {
    const report = await generateNutritionReport(foodItems);
    res.json(report);
  } catch (err) {
    sendAiError(res, err, 'nutrition report');
  }
});

// 3. generateDietPlan(userProfile)
app.post('/api/ai/diet-plan', async (req: Request, res: Response) => {
  const profile = (req.body?.profile || req.body?.userProfile || {}) as UserProfileInput;
  const userProfile: UserProfileInput = {
    ...profile,
    dailyCalorieGoal: Number(req.body?.targetCalories) || profile.dailyCalorieGoal,
    budget: typeof req.body?.budget === 'string' ? req.body.budget : profile.budget,
    replaceSlot:
      typeof req.body?.replaceSlot === 'string'
        ? req.body.replaceSlot
        : profile.replaceSlot,
    currentMealName:
      typeof req.body?.currentMealName === 'string'
        ? req.body.currentMealName
        : profile.currentMealName,
  };
  try {
    const plan = await generateDietPlan(userProfile);
    res.json(plan);
  } catch (err) {
    sendAiError(res, err, 'diet plan generation');
  }
});

// 4. analyseBodyImage(frontImage, sideImage)
app.post('/api/ai/scan-body', async (req: Request, res: Response) => {
  const frontImage = validateImageInput(req.body?.frontImage);
  const sideImage = validateImageInput(req.body?.sideImage);
  const profileSummary =
    typeof req.body?.profileSummary === 'string' ? req.body.profileSummary : '';
  try {
    const assessment = await analyseBodyImage(frontImage, sideImage, profileSummary);
    res.json(assessment);
  } catch (err) {
    sendAiError(res, err, 'body scan');
  }
});

// 5. generateWorkoutPlan(userProfile)
app.post('/api/ai/workout-plan', async (req: Request, res: Response) => {
  const profile = (req.body?.profile || req.body?.userProfile || {}) as UserProfileInput;
  const userProfile: UserProfileInput = {
    ...profile,
    category: typeof req.body?.category === 'string' ? req.body.category : profile.category,
    level: typeof req.body?.level === 'string' ? req.body.level : profile.level,
  };
  try {
    const workout = await generateWorkoutPlan(userProfile);
    res.json(workout);
  } catch (err) {
    sendAiError(res, err, 'workout generation');
  }
});

// 6. chatWithFitCoach(message, userContext)
app.post('/api/ai/coach', async (req: Request, res: Response) => {
  const message = typeof req.body?.message === 'string' ? req.body.message : '';
  try {
    const result = await chatWithFitCoach(message, {
      mode: typeof req.body?.mode === 'string' ? req.body.mode : 'coach',
      contextSummary:
        typeof req.body?.contextSummary === 'string' ? req.body.contextSummary : '',
      history: Array.isArray(req.body?.history) ? req.body.history : [],
    });
    res.json(result);
  } catch (err) {
    sendAiError(res, err, 'FIT AI Coach chat');
  }
});

async function start() {
  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found' });
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FIT server listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start FIT server:', err);
  process.exit(1);
});
