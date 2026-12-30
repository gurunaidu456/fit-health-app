import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  FileText,
  ImagePlus,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
  Utensils,
} from 'lucide-react';
import { APP_IMAGES } from '../data/assets';
import type {
  FoodScanResult,
  MealCategory,
  MealEntry,
  NutritionReport,
  ScannedFoodItem,
} from '../types/fit';
import { generateNutritionReportAi, scanFoodWithAi } from '../lib/api';
import { isNativeApp, pickNativePhoto } from '../lib/nativeMedia';
import { compressImageFile, todayIso } from '../lib/storage';
import { SmartImage } from './SmartImage';

interface FoodScannerProps {
  onLogMeals: (entries: MealEntry[]) => void;
  aiConfigured?: boolean | null;
}

const SERVING_MULTIPLIERS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const CATEGORIES: MealCategory[] = ['Breakfast', 'Lunch', 'Snacks', 'Dinner'];

export function FoodScanner({ onLogMeals, aiConfigured = null }: FoodScannerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [imageData, setImageData] = useState<{
    data: string;
    mimeType: string;
    dataUrl: string;
  } | null>(null);
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<FoodScanResult | null>(null);
  const [mealCategory, setMealCategory] = useState<MealCategory>('Lunch');
  const [confirmed, setConfirmed] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [loggedSnapshot, setLoggedSnapshot] = useState(false);
  const [report, setReport] = useState<NutritionReport | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState('');

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const applyCapturedPhoto = (photo: { dataUrl: string; base64: string; mimeType: string }) => {
    setImageData({
      data: photo.base64,
      mimeType: photo.mimeType,
      dataUrl: photo.dataUrl,
    });
    setResult(null);
    setConfirmed(false);
    setSavedNotice('');
  };

  const openNativeGallery = async () => {
    setError('');
    if (!isNativeApp()) {
      fileInputRef.current?.click();
      return;
    }
    try {
      const photo = await pickNativePhoto('gallery', 1024, 0.82);
      if (photo) applyCapturedPhoto(photo);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open gallery.');
    }
  };

  const openLiveCamera = async () => {
    setError('');
    if (isNativeApp()) {
      try {
        const photo = await pickNativePhoto('camera', 1024, 0.82);
        if (photo) applyCapturedPhoto(photo);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to open camera.');
      }
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      cameraInputRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      });
    } catch {
      // Fallback cleanly to file camera picker if iframe/device denies live stream
      cameraInputRef.current?.click();
    }
  };

  const captureFrame = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    const maxW = 1024;
    const scale = video.videoWidth > maxW ? maxW / video.videoWidth : 1;
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
    const base64 = dataUrl.split(',')[1] || '';
    stopCamera();
    setImageData({ data: base64, mimeType: 'image/jpeg', dataUrl });
    setResult(null);
    setConfirmed(false);
    setSavedNotice('');
  };

  const handleFileChange = async (file?: File) => {
    if (!file) return;
    setError('');
    setSavedNotice('');
    setResult(null);
    setConfirmed(false);
    try {
      const compressed = await compressImageFile(file, 1024, 0.82);
      setImageData({
        data: compressed.base64,
        mimeType: compressed.mimeType,
        dataUrl: compressed.dataUrl,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load image.');
    }
  };

  const runScan = async () => {
    if (aiConfigured === false) {
      setError('Gemini Vision is not configured on the server yet. Add GEMINI_API_KEY in Settings > Secrets.');
      return;
    }
    if (!imageData) {
      setError('Please capture or upload a food photo first.');
      return;
    }
    setLoading(true);
    setError('');
    setSavedNotice('');
    setConfirmed(false);
    try {
      const scan = await scanFoodWithAi(imageData, note);
      setResult(scan);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Food scan failed.');
    } finally {
      setLoading(false);
    }
  };

  const updateItem = (id: string, patch: Partial<ScannedFoodItem>) => {
    setLoggedSnapshot(false);
    setSavedNotice('');
    setResult((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map((item) =>
          item.id === id ? { ...item, ...patch } : item
        ),
      };
    });
  };

  const addManualScanItem = () => {
    setLoggedSnapshot(false);
    setSavedNotice('');
    const newItem: ScannedFoodItem = {
      id: `manual-scan-item-${Date.now()}`,
      name: 'New food item',
      servingLabel: '1 serving',
      estimatedGrams: 100,
      servingMultiplier: 1,
      calories: 100,
      protein: 4,
      carbs: 15,
      fat: 2,
      fiber: 1,
      confidence: 'Medium',
    };
    setResult((prev) =>
      prev ? { ...prev, items: [...prev.items, newItem] } : prev
    );
  };

  const removeItem = (id: string) => {
    setLoggedSnapshot(false);
    setSavedNotice('');
    setResult((prev) => {
      if (!prev) return prev;
      return { ...prev, items: prev.items.filter((i) => i.id !== id) };
    });
  };

  const totals = (result?.items || []).reduce(
    (acc, item) => {
      const m = item.servingMultiplier;
      return {
        calories: acc.calories + Math.round(item.calories * m),
        protein: acc.protein + item.protein * m,
        carbs: acc.carbs + item.carbs * m,
        fat: acc.fat + item.fat * m,
        fiber: acc.fiber + item.fiber * m,
      };
    },
    { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
  );

  const handleSaveToTracker = () => {
    if (!result || result.items.length === 0 || loggedSnapshot) return;
    if (result.items.some((i) => !i.name.trim())) {
      setError('Please enter a name for every detected food item before logging.');
      return;
    }
    setError('');
    const today = todayIso();
    const entries: MealEntry[] = result.items.map((item, idx) => {
      const m = item.servingMultiplier;
      return {
        id: `scan-log-${Date.now()}-${idx}`,
        date: today,
        category: mealCategory,
        name: item.name.trim(),
        serving: `${m}× (${item.servingLabel})`,
        calories: Math.max(0, Math.round(item.calories * m)),
        protein: Math.max(0, Math.round(item.protein * m * 10) / 10),
        carbs: Math.max(0, Math.round(item.carbs * m * 10) / 10),
        fat: Math.max(0, Math.round(item.fat * m * 10) / 10),
        fiber: Math.max(0, Math.round(item.fiber * m * 10) / 10),
        source: 'scan',
        isEstimate: true,
        createdAt: new Date().toISOString(),
      };
    });
    onLogMeals(entries);
    setLoggedSnapshot(true);
    setSavedNotice(
      `Added ${entries.length} item${entries.length > 1 ? 's' : ''} (${totals.calories} kcal estimate) to ${mealCategory}.`
    );
  };

  return (
    <div className="space-y-5">
      {/* Hidden inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          handleFileChange(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          handleFileChange(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* Capture / Upload Panel */}
      <div className="fit-card-food p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-display text-xl font-bold text-green-950">
              AI Food Scanner
            </h2>
            <p className="text-sm text-green-800/80 mt-0.5 leading-relaxed">
              Recognizes Indian &amp; everyday dishes: idli, dosa, rice, chapati, dal, sambar, curd, paneer, chicken curry, eggs, biryani, fruits &amp; more.
            </p>
          </div>
          {imageData && (
            <button
              type="button"
              onClick={() => {
                setImageData(null);
                setResult(null);
                setNote('');
                setSavedNotice('');
                setConfirmed(false);
              }}
              className="self-start sm:self-auto min-h-[40px] rounded-xl border border-green-200 px-3.5 text-xs font-semibold text-green-800 hover:bg-green-50 inline-flex items-center gap-1.5 transition fit-btn-press"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retake
            </button>
          )}
        </div>

        {/* Honest server AI status notice */}
        {aiConfigured === false && (
          <div className="mb-4 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900 flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              <strong>Gemini Vision unavailable:</strong> GEMINI_API_KEY is not configured on the server yet. Add it in <strong>Settings &gt; Secrets</strong> to enable photo recognition. You can still upload/preview photos here and log Indian or everyday meals from the Food Tracker database.
            </span>
          </div>
        )}

        {/* Live Camera Stream View */}
        {cameraOpen ? (
          <div className="space-y-3">
            <div className="relative overflow-hidden rounded-2xl bg-slate-900 aspect-[4/3]">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                onLoadedMetadata={() => videoRef.current?.play().catch(() => {})}
                className="h-full w-full object-cover"
              />
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={captureFrame}
                className="flex-1 min-h-[48px] rounded-xl bg-[#16A34A] text-white text-sm font-semibold hover:bg-[#15803D] inline-flex items-center justify-center gap-2"
              >
                <Camera className="h-4 w-4" />
                Capture Food Photo
              </button>
              <button
                type="button"
                onClick={stopCamera}
                className="min-h-[48px] rounded-xl border border-green-200 px-5 text-sm font-semibold text-green-800 hover:bg-green-50"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : imageData ? (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
            <div className="md:col-span-6 overflow-hidden rounded-2xl border border-green-200 bg-green-50 aspect-[4/3]">
              <img
                src={imageData.dataUrl}
                alt="Selected meal preview"
                className="h-full w-full object-cover"
              />
            </div>

            <div className="md:col-span-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-green-900 mb-1.5">
                  Optional meal note (helps estimate portions better)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g., 2 small chapatis, homemade low-oil dal"
                  className="w-full min-h-[44px] rounded-xl border border-green-200 bg-green-50/40 px-3.5 text-sm text-slate-900 focus:border-[#16A34A] focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={runScan}
                disabled={loading || aiConfigured === false}
                className="w-full min-h-[48px] rounded-xl bg-[#16A34A] px-5 text-sm font-semibold text-white hover:bg-[#15803D] disabled:opacity-60 disabled:cursor-not-allowed transition inline-flex items-center justify-center gap-2"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Analyzing meal with AI...
                  </>
                ) : (
                  <>
                    <Utensils className="h-4 w-4" />
                    Analyze Food Photo
                  </>
                )}
              </button>

              <p className="text-xs text-green-800/80 flex items-start gap-2 leading-relaxed">
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Photo-based nutrition numbers are visual estimates only. Please confirm portion sizes before logging.
                </span>
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
            <div className="md:col-span-5 relative overflow-hidden rounded-2xl border border-green-100 min-h-[200px]">
              <SmartImage
                src={APP_IMAGES.foodScannerHero}
                alt="Healthy breakfast bowl ready for food scan"
                tone="food"
                className="h-full w-full object-cover"
              />
            </div>

            <div className="md:col-span-7 flex flex-col justify-center gap-3 rounded-2xl border-2 border-dashed border-green-300 bg-[#F0FDF4] p-6 text-center">
              <p className="font-display text-lg font-bold text-green-950">
                Take or upload a meal photo
              </p>
              <p className="text-xs text-green-800/80 max-w-sm mx-auto">
                Shoot from directly above in bright lighting so multiple items on a plate or thali are clearly separated.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 mt-2">
                <button
                  type="button"
                  onClick={openLiveCamera}
                  className="min-h-[46px] rounded-xl bg-[#16A34A] px-5 text-sm font-semibold text-white hover:bg-[#15803D] transition inline-flex items-center gap-2"
                >
                  <Camera className="h-4 w-4" />
                  Open Camera
                </button>
                <button
                  type="button"
                  onClick={openNativeGallery}
                  className="min-h-[46px] rounded-xl bg-white border border-green-300 px-5 text-sm font-semibold text-green-800 hover:bg-green-50 transition inline-flex items-center gap-2"
                >
                  <ImagePlus className="h-4 w-4" />
                  Upload / Gallery
                </button>
              </div>
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-medium text-red-700"
          >
            {error}
          </div>
        )}
      </div>

      {/* Analysis Result */}
      {result && (
        <div className="fit-card-food p-5 sm:p-6 space-y-5 fit-enter">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-green-700">
                Estimated analysis &middot; {result.items.length} item
                {result.items.length !== 1 ? 's' : ''} detected
              </p>
              <h3 className="font-display text-2xl font-bold text-green-950 mt-0.5">
                {result.mealTitle}
              </h3>
              <p className="text-sm text-slate-600 mt-1">{result.summary}</p>
            </div>
            <div className="rounded-2xl bg-[#F0FDF4] border border-green-200 px-4 py-3 text-right shrink-0">
              <p className="text-[11px] font-medium text-green-700">
                Estimated meal total
              </p>
              <p className="font-display text-2xl font-bold text-green-950 tabular-nums">
                ~{totals.calories} kcal
              </p>
            </div>
          </div>

          {/* Proportional Macro Bar */}
          {totals.protein + totals.carbs + totals.fat > 0 && (
            <div className="space-y-1.5">
              <div className="h-2.5 w-full rounded-full bg-green-100 overflow-hidden flex">
                <div
                  className="h-full bg-[#15803D] transition-all duration-500"
                  style={{
                    width: `${(totals.protein / Math.max(1, totals.protein + totals.carbs + totals.fat)) * 100}%`,
                  }}
                />
                <div
                  className="h-full bg-[#16A34A] transition-all duration-500"
                  style={{
                    width: `${(totals.carbs / Math.max(1, totals.protein + totals.carbs + totals.fat)) * 100}%`,
                  }}
                />
                <div
                  className="h-full bg-emerald-300 transition-all duration-500"
                  style={{
                    width: `${(totals.fat / Math.max(1, totals.protein + totals.carbs + totals.fat)) * 100}%`,
                  }}
                />
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[11px] text-green-900">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-xs bg-[#15803D]" /> Protein
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-xs bg-[#16A34A]" /> Carbs
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-xs bg-emerald-300" /> Fat
                </span>
              </div>
            </div>
          )}

          {/* Macro Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Protein', val: `${Math.round(totals.protein * 10) / 10}g` },
              { label: 'Carbs', val: `${Math.round(totals.carbs * 10) / 10}g` },
              { label: 'Fat', val: `${Math.round(totals.fat * 10) / 10}g` },
              { label: 'Fibre', val: `${Math.round(totals.fiber * 10) / 10}g` },
            ].map((m) => (
              <div
                key={m.label}
                className="rounded-xl bg-[#F0FDF4] border border-green-100 px-3.5 py-2.5"
              >
                <p className="text-xs text-green-700">{m.label} (est.)</p>
                <p className="font-display text-lg font-bold text-green-950 tabular-nums">
                  {m.val}
                </p>
              </div>
            ))}
          </div>

          {/* Clear Estimate Notice */}
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900 flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              <strong>Estimate only:</strong> {result.estimateDisclaimer}
              {result.uncertaintyNote ? ` ${result.uncertaintyNote}` : ''}
            </span>
          </div>

          {/* Editable Detected Items */}
          {result.items.length === 0 ? (
            <p className="text-sm text-slate-500 py-4 text-center">
              No recognizable food items found in this photo. Try retaking with clearer lighting.
            </p>
          ) : (
            <div className="space-y-3">
              {result.items.map((item) => {
                const m = item.servingMultiplier;
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-green-200/80 bg-green-50/30 p-4 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                      <input
                        type="text"
                        value={item.name}
                        aria-label="Edit food name"
                        onChange={(e) =>
                          updateItem(item.id, { name: e.target.value })
                        }
                        className="flex-1 min-h-[40px] rounded-lg border border-green-200 bg-white px-3 text-sm font-semibold text-green-950 focus:border-[#16A34A] focus:outline-none"
                      />
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-green-800 whitespace-nowrap">
                          {item.confidence} conf.
                        </span>
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          aria-label={`Remove ${item.name}`}
                          className="min-h-[38px] min-w-[38px] rounded-lg border border-green-200 bg-white text-slate-500 hover:text-red-600 flex items-center justify-center"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-medium text-green-900 mr-1">
                          Serving ({item.servingLabel}):
                        </span>
                        {SERVING_MULTIPLIERS.map((mult) => (
                          <button
                            key={mult}
                            type="button"
                            onClick={() =>
                              updateItem(item.id, { servingMultiplier: mult })
                            }
                            className={`min-h-[34px] rounded-lg px-2.5 text-xs font-semibold tabular-nums transition ${
                              item.servingMultiplier === mult
                                ? 'bg-[#16A34A] text-white'
                                : 'bg-white border border-green-200 text-green-800 hover:bg-green-100'
                            }`}
                          >
                            {mult}×
                          </button>
                        ))}
                      </div>

                      <div className="text-xs text-slate-700 tabular-nums">
                        <strong className="text-green-950">
                          ~{Math.round(item.calories * m)} kcal
                        </strong>
                        {item.calorieRangeMin !== undefined &&
                          item.calorieRangeMax !== undefined && (
                            <span className="text-green-800/80">
                              {' '}
                              ({Math.round(item.calorieRangeMin * m)}–
                              {Math.round(item.calorieRangeMax * m)})
                            </span>
                          )}{' '}
                        &middot; P {Math.round(item.protein * m * 10) / 10}g &middot; C{' '}
                        {Math.round(item.carbs * m * 10) / 10}g &middot; F{' '}
                        {Math.round(item.fat * m * 10) / 10}g &middot; Fib{' '}
                        {Math.round(item.fiber * m * 10) / 10}g
                      </div>
                    </div>

                    {/* Editable base nutrition estimate values */}
                    <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 pt-2 border-t border-green-100">
                      <label className="text-[11px] text-green-900">
                        Serving desc.
                        <input
                          type="text"
                          value={item.servingLabel}
                          onChange={(e) =>
                            updateItem(item.id, { servingLabel: e.target.value })
                          }
                          className="mt-1 w-full min-h-[34px] rounded-lg border border-green-200 bg-white px-2 text-xs text-slate-900"
                        />
                      </label>
                      <label className="text-[11px] text-green-900">
                        Base kcal
                        <input
                          type="number"
                          min={0}
                          value={item.calories}
                          onChange={(e) =>
                            updateItem(item.id, {
                              calories: Math.max(0, Number(e.target.value) || 0),
                              calorieRangeMin: undefined,
                              calorieRangeMax: undefined,
                            })
                          }
                          className="mt-1 w-full min-h-[34px] rounded-lg border border-green-200 bg-white px-2 text-xs tabular-nums text-slate-900"
                        />
                      </label>
                      <label className="text-[11px] text-green-900">
                        Protein (g)
                        <input
                          type="number"
                          step="0.1"
                          min={0}
                          value={item.protein}
                          onChange={(e) =>
                            updateItem(item.id, {
                              protein: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="mt-1 w-full min-h-[34px] rounded-lg border border-green-200 bg-white px-2 text-xs tabular-nums text-slate-900"
                        />
                      </label>
                      <label className="text-[11px] text-green-900">
                        Carbs (g)
                        <input
                          type="number"
                          step="0.1"
                          min={0}
                          value={item.carbs}
                          onChange={(e) =>
                            updateItem(item.id, {
                              carbs: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="mt-1 w-full min-h-[34px] rounded-lg border border-green-200 bg-white px-2 text-xs tabular-nums text-slate-900"
                        />
                      </label>
                      <label className="text-[11px] text-green-900">
                        Fat (g)
                        <input
                          type="number"
                          step="0.1"
                          min={0}
                          value={item.fat}
                          onChange={(e) =>
                            updateItem(item.id, {
                              fat: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="mt-1 w-full min-h-[34px] rounded-lg border border-green-200 bg-white px-2 text-xs tabular-nums text-slate-900"
                        />
                      </label>
                      <label className="text-[11px] text-green-900">
                        Fibre (g)
                        <input
                          type="number"
                          step="0.1"
                          min={0}
                          value={item.fiber}
                          onChange={(e) =>
                            updateItem(item.id, {
                              fiber: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="mt-1 w-full min-h-[34px] rounded-lg border border-green-200 bg-white px-2 text-xs tabular-nums text-slate-900"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={addManualScanItem}
                className="min-h-[40px] rounded-xl border border-dashed border-green-300 bg-white px-4 text-xs font-semibold text-green-800 hover:bg-green-50 inline-flex items-center gap-1.5 transition"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Missing Food Item
              </button>

              {/* Confirmation & Log Controls */}
              <div className="pt-3 border-t border-green-100 space-y-4">
                <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded accent-[#16A34A]"
                  />
                  <span>
                    I reviewed the detected food names, serving sizes, and estimated nutrition values.
                  </span>
                </label>

                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          setMealCategory(cat);
                          setLoggedSnapshot(false);
                        }}
                        className={`min-h-[40px] rounded-xl px-3.5 text-xs font-semibold transition ${
                          mealCategory === cat
                            ? 'bg-green-900 text-white'
                            : 'bg-[#F0FDF4] text-green-800 border border-green-200 hover:bg-green-100'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={!confirmed || loggedSnapshot}
                    onClick={handleSaveToTracker}
                    className="sm:ml-auto min-h-[46px] rounded-xl bg-[#16A34A] px-6 text-sm font-semibold text-white hover:bg-[#15803D] disabled:opacity-45 transition inline-flex items-center justify-center gap-2"
                  >
                    <Check className="h-4 w-4" />
                    {loggedSnapshot ? `Logged to ${mealCategory}` : `Log to ${mealCategory}`}
                  </button>
                </div>

                {savedNotice && (
                  <div className="rounded-xl bg-[#F0FDF4] border border-green-300 px-4 py-3 text-xs font-semibold text-green-900 flex items-center gap-2">
                    <Check className="h-4 w-4 text-[#16A34A]" />
                    {savedNotice}
                  </div>
                )}

                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={reportLoading || result.items.length === 0 || aiConfigured === false}
                    onClick={async () => {
                      if (aiConfigured === false) {
                        setReportError('Gemini AI is not configured on the server yet. Add GEMINI_API_KEY in Settings > Secrets.');
                        return;
                      }
                      setReportLoading(true);
                      setReportError('');
                      try {
                        const r = await generateNutritionReportAi(
                          result.items.map((item) => {
                            const m = item.servingMultiplier;
                            return {
                              name: item.name,
                              servingLabel: `${m}× (${item.servingLabel})`,
                              calories: Math.round(item.calories * m),
                              protein: Math.round(item.protein * m * 10) / 10,
                              carbs: Math.round(item.carbs * m * 10) / 10,
                              fat: Math.round(item.fat * m * 10) / 10,
                              fiber: Math.round(item.fiber * m * 10) / 10,
                            };
                          })
                        );
                        setReport(r);
                      } catch (err) {
                        setReportError(
                          err instanceof Error
                            ? err.message
                            : 'Could not generate nutrition report.'
                        );
                      } finally {
                        setReportLoading(false);
                      }
                    }}
                    className="min-h-[42px] rounded-xl border border-green-300 bg-white px-4 text-xs font-semibold text-green-900 hover:bg-green-50 disabled:opacity-50 inline-flex items-center gap-1.5 transition"
                  >
                    {reportLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FileText className="h-3.5 w-3.5 text-[#16A34A]" />
                    )}
                    {reportLoading
                      ? 'Generating Nutrition Report...'
                      : 'Generate AI Nutrition Report'}
                  </button>
                </div>

                {reportError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700"
                  >
                    {reportError}
                  </div>
                )}

                {report && (
                  <div className="rounded-2xl bg-[#F0FDF4] border border-green-200 p-4 space-y-3 text-xs">
                    <div>
                      <p className="font-semibold text-[#16A34A]">AI Nutrition Report</p>
                      <h4 className="font-display text-lg font-bold text-green-950">
                        {report.headline}
                      </h4>
                      <p className="text-slate-700 mt-1 leading-relaxed">
                        {report.balanceSummary}
                      </p>
                    </div>
                    {report.macroBreakdownNote && (
                      <p className="text-green-900">{report.macroBreakdownNote}</p>
                    )}
                    {report.strengths.length > 0 && (
                      <div>
                        <p className="font-semibold text-green-950">Strengths</p>
                        <ul className="list-disc pl-4 mt-1 space-y-0.5 text-slate-700">
                          {report.strengths.map((s, i) => (
                            <li key={i}>{s}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {report.improvementTips.length > 0 && (
                      <div>
                        <p className="font-semibold text-green-950">Easy upgrades</p>
                        <ul className="list-disc pl-4 mt-1 space-y-0.5 text-slate-700">
                          {report.improvementTips.map((t, i) => (
                            <li key={i}>{t}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <p className="text-[11px] text-slate-500">{report.disclaimer}</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
