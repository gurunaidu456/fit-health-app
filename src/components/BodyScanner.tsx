import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  ImagePlus,
  Loader2,
  RefreshCw,
  RotateCcw,
  ScanLine,
  Timer,
  X,
} from 'lucide-react';
import type { BodyMeasurement, BodyScanRecord, HealthProfile } from '../types/fit';
import { scanBodyWithAi } from '../lib/api';
import { isNativeApp, pickNativePhoto } from '../lib/nativeMedia';
import { compressImageFile, todayIso } from '../lib/storage';
import { BodyMeasurementDiagram } from './BodyMeasurementDiagram';

interface BodyScannerProps {
  profile: HealthProfile;
  saveThumbnails: boolean;
  aiConfigured?: boolean | null;
  onRecheckAi?: () => Promise<boolean>;
  latestMeasurement?: BodyMeasurement;
  onSaveScan: (scan: BodyScanRecord) => void;
  onSaveMeasurement: (m: BodyMeasurement) => void;
}

interface PhotoSlot {
  data: string;
  mimeType: string;
  dataUrl: string;
}

function SilhouetteGuide({ side }: { side: 'front' | 'side' }) {
  return (
    <svg
      viewBox="0 0 80 124"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="h-24 w-auto opacity-65"
      aria-hidden="true"
    >
      <line x1="40" y1="6" x2="40" y2="118" stroke="#FCA5A5" strokeWidth="1" strokeDasharray="3 3" />
      <line x1="12" y1="118" x2="68" y2="118" stroke="#FCA5A5" strokeWidth="1.5" strokeLinecap="round" />
      {side === 'front' ? (
        <g stroke="#DC2626" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="40" cy="20" rx="8" ry="10" fill="#FEF2F2" />
          <path d="M24 38 C28 33, 52 33, 56 38 L61 68 M24 38 L19 68" />
          <path d="M28 40 L30 70 L29 114 M52 40 L50 70 L51 114" />
          <path d="M30 70 H50" strokeDasharray="2 2" />
          <path d="M38 82 L36 114 M42 82 L44 114" />
        </g>
      ) : (
        <g stroke="#DC2626" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="41" cy="20" rx="7" ry="10" fill="#FEF2F2" />
          <path d="M38 30 C46 34, 48 48, 46 66 L44 114" />
          <path d="M36 30 C30 35, 31 50, 34 66 L36 114" />
          <path d="M39 40 L42 66" strokeDasharray="2 2" />
        </g>
      )}
    </svg>
  );
}

export function BodyScanner({
  profile,
  saveThumbnails,
  aiConfigured = null,
  onRecheckAi,
  latestMeasurement,
  onSaveScan,
  onSaveMeasurement,
}: BodyScannerProps) {
  const frontInputRef = useRef<HTMLInputElement>(null);
  const frontCamRef = useRef<HTMLInputElement>(null);
  const sideInputRef = useRef<HTMLInputElement>(null);
  const sideCamRef = useRef<HTMLInputElement>(null);

  const [frontPhoto, setFrontPhoto] = useState<PhotoSlot | null>(null);
  const [sidePhoto, setSidePhoto] = useState<PhotoSlot | null>(null);
  const [loading, setLoading] = useState(false);
  const [rechecking, setRechecking] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<BodyScanRecord | null>(null);

  const handleRecheckAi = async () => {
    if (!onRecheckAi || rechecking) return;
    setRechecking(true);
    try {
      const ok = await onRecheckAi();
      if (ok) {
        setError('');
      } else {
        setError('GEMINI_API_KEY is still not configured on the server. Add it in Settings > Secrets and wait for the server to restart.');
      }
    } finally {
      setRechecking(false);
    }
  };

  // Live Web camera preview state (for Front & Side body photos on web)
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const countdownRef = useRef<number | null>(null);
  const [cameraSide, setCameraSide] = useState<'front' | 'side' | null>(null);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [countdown, setCountdown] = useState<number | null>(null);

  // Manual measurements state
  const [heightCm, setHeightCm] = useState(String(profile.heightCm));
  const [weightKg, setWeightKg] = useState(String(profile.weightKg));
  const [chestCm, setChestCm] = useState('');
  const [waistCm, setWaistCm] = useState('');
  const [hipCm, setHipCm] = useState('');
  const [armsCm, setArmsCm] = useState('');
  const [thighsCm, setThighsCm] = useState('');
  const [measSaved, setMeasSaved] = useState(false);
  const [measError, setMeasError] = useState('');

  const clearCountdown = () => {
    if (countdownRef.current !== null) {
      window.clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
    setCountdown(null);
  };

  const stopCamera = () => {
    clearCountdown();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraSide(null);
  };

  useEffect(() => {
    return () => stopCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startWebCameraStream = async (
    side: 'front' | 'side',
    mode: 'user' | 'environment',
    fallbackRef: RefObject<HTMLInputElement | null>
  ) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      fallbackRef.current?.click();
      return;
    }
    clearCountdown();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: mode } },
        audio: false,
      });
      streamRef.current = stream;
      setFacingMode(mode);
      setCameraSide(side);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch (err) {
      const name = err && typeof err === 'object' && 'name' in err ? String((err as { name?: unknown }).name) : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setError(
          'Camera permission was denied by the browser. Allow camera access in your browser settings, or click Upload to select a photo.'
        );
        return;
      }
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setError('No camera was detected on this device. Please click Upload to select a photo.');
        return;
      }
      // Fallback cleanly to OS file/camera picker if iframe/device restricts live stream
      fallbackRef.current?.click();
    }
  };

  const captureFrame = () => {
    const video = videoRef.current;
    const targetSide = cameraSide;
    if (!video || !targetSide || video.videoWidth === 0 || video.videoHeight === 0) {
      setError('Camera preview is still loading. Please wait a second and try again.');
      return;
    }
    const canvas = document.createElement('canvas');
    const maxDim = 960;
    const largest = Math.max(video.videoWidth, video.videoHeight);
    const scale = largest > maxDim ? maxDim / largest : 1;
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setError('Could not capture photo from camera.');
      return;
    }
    if (facingMode === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    const base64 = dataUrl.split(',')[1] || '';
    const slot: PhotoSlot = { data: base64, mimeType: 'image/jpeg', dataUrl };
    stopCamera();
    if (targetSide === 'front') setFrontPhoto(slot);
    else setSidePhoto(slot);
  };

  const startTimedCapture = () => {
    if (countdown !== null) {
      clearCountdown();
      return;
    }
    let remaining = 3;
    setCountdown(remaining);
    countdownRef.current = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearCountdown();
        captureFrame();
      } else {
        setCountdown(remaining);
      }
    }, 1000);
  };

  const pickPhoto = async (side: 'front' | 'side', file?: File) => {
    if (!file) return;
    setError('');
    try {
      const comp = await compressImageFile(file, 960, 0.8);
      const slot = { data: comp.base64, mimeType: comp.mimeType, dataUrl: comp.dataUrl };
      if (side === 'front') setFrontPhoto(slot);
      else setSidePhoto(slot);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load image.');
    }
  };

  const openSlotSource = async (
    side: 'front' | 'side',
    source: 'camera' | 'gallery',
    fallbackRef: RefObject<HTMLInputElement | null>
  ) => {
    setError('');
    if (!isNativeApp()) {
      if (source === 'camera') {
        await startWebCameraStream(side, facingMode, fallbackRef);
      } else {
        fallbackRef.current?.click();
      }
      return;
    }
    try {
      const photo = await pickNativePhoto(source, 960, 0.8);
      if (!photo) return;
      const slot = { data: photo.base64, mimeType: photo.mimeType, dataUrl: photo.dataUrl };
      if (side === 'front') setFrontPhoto(slot);
      else setSidePhoto(slot);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to access camera or gallery.');
    }
  };

  const runAnalysis = async () => {
    if (aiConfigured === false) {
      setError('Gemini Vision is not configured on the server yet. Add GEMINI_API_KEY in Settings > Secrets.');
      return;
    }
    if (!frontPhoto && !sidePhoto) {
      setError('Upload or capture at least a front or side photo first.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const scan = await scanBodyWithAi({
        frontImage: frontPhoto || undefined,
        sideImage: sidePhoto || undefined,
        profileSummary: `Age ${profile.age}, Height ${profile.heightCm} cm, Weight ${profile.weightKg} kg, Goal: ${profile.fitnessGoal}, Experience: ${profile.workoutExperience}`,
        saveThumbnails,
      });
      setResult(scan);
      onSaveScan(scan);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Body analysis failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveMeasurement = (e: FormEvent) => {
    e.preventDefault();
    setMeasError('');
    const h = Number(heightCm);
    const w = Number(weightKg);
    if (!Number.isFinite(h) || h < 100 || h > 240) {
      setMeasError('Please enter height between 100 and 240 cm.');
      return;
    }
    if (!Number.isFinite(w) || w < 25 || w > 300) {
      setMeasError('Please enter weight between 25 and 300 kg.');
      return;
    }
    const parseOptionalTape = (raw: string, label: string): { ok: true; value?: number } | { ok: false; error: string } => {
      if (!raw.trim()) return { ok: true, value: undefined };
      const num = Number(raw);
      if (!Number.isFinite(num) || num < 10 || num > 250) {
        return { ok: false, error: `${label} measurement must be between 10 and 250 cm.` };
      }
      return { ok: true, value: Math.round(num * 10) / 10 };
    };

    const chest = parseOptionalTape(chestCm, 'Chest');
    if (!chest.ok) return setMeasError(chest.error);
    const waist = parseOptionalTape(waistCm, 'Waist');
    if (!waist.ok) return setMeasError(waist.error);
    const hip = parseOptionalTape(hipCm, 'Hip');
    if (!hip.ok) return setMeasError(hip.error);
    const arms = parseOptionalTape(armsCm, 'Arms');
    if (!arms.ok) return setMeasError(arms.error);
    const thighs = parseOptionalTape(thighsCm, 'Thighs');
    if (!thighs.ok) return setMeasError(thighs.error);

    onSaveMeasurement({
      id: `meas-${Date.now()}`,
      date: todayIso(),
      heightCm: Math.round(h * 10) / 10,
      weightKg: Math.round(w * 10) / 10,
      chestCm: chest.value,
      waistCm: waist.value,
      hipCm: hip.value,
      armsCm: arms.value,
      thighsCm: thighs.value,
    });
    setMeasSaved(true);
    setTimeout(() => setMeasSaved(false), 2500);
  };

  const previewMeasurement: BodyMeasurement = {
    id: 'preview',
    date: todayIso(),
    heightCm: Number(heightCm) || profile.heightCm,
    weightKg: Number(weightKg) || profile.weightKg,
    chestCm: chestCm ? Number(chestCm) : latestMeasurement?.chestCm,
    waistCm: waistCm ? Number(waistCm) : latestMeasurement?.waistCm,
    hipCm: hipCm ? Number(hipCm) : latestMeasurement?.hipCm,
    armsCm: armsCm ? Number(armsCm) : latestMeasurement?.armsCm,
    thighsCm: thighsCm ? Number(thighsCm) : latestMeasurement?.thighsCm,
  };

  return (
    <div className="space-y-5">
      {/* Hidden inputs */}
      <input
        ref={frontInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          pickPhoto('front', e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={frontCamRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          pickPhoto('front', e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={sideInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          pickPhoto('side', e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={sideCamRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          pickPhoto('side', e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* Photo Instructions & Upload Slots */}
      <div className="fit-card-body p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="font-display text-xl font-bold text-red-950">
            AI Body &amp; Posture Scanner
          </h2>
          <p className="text-sm text-red-800/80 mt-0.5 leading-relaxed">
            Get supportive visual posture observations and focus suggestions. Photos cannot reliably measure body fat % or exact inches/cm—use manual tape measurements below for accuracy.
          </p>
        </div>

        {aiConfigured === false && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900 flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              <strong>Gemini Vision unavailable:</strong> GEMINI_API_KEY is not configured on the server yet. Add it in <strong>Settings &gt; Secrets</strong> to enable body posture reviews. Photo upload previews and manual tape measurements below remain fully functional.
            </span>
          </div>
        )}

        {/* Clear Photo-Taking Instructions */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl bg-[#FEF2F2] border border-red-100 p-4 text-xs text-red-950">
          <div>
            <p className="font-semibold">1. Distance &amp; Angle</p>
            <p className="text-red-800/80 mt-0.5 leading-relaxed">
              Stand 2–3 meters back with camera at chest height, capturing head to toe.
            </p>
          </div>
          <div>
            <p className="font-semibold">2. Natural Posture</p>
            <p className="text-red-800/80 mt-0.5 leading-relaxed">
              Relax shoulders, feet hip-width apart, arms resting naturally at sides.
            </p>
          </div>
          <div>
            <p className="font-semibold">3. Bright Lighting</p>
            <p className="text-red-800/80 mt-0.5 leading-relaxed">
              Use even front lighting against a plain wall and wear fitted athletic clothing.
            </p>
          </div>
        </div>

        {/* Live Camera Viewfinder (Front or Side View) */}
        {cameraSide && (
          <div className="rounded-2xl border-2 border-[#DC2626] bg-slate-950 p-4 space-y-3 fit-enter">
            <div className="flex items-center justify-between text-white">
              <div>
                <p className="text-xs font-semibold text-red-300 uppercase tracking-wide">
                  Live Camera
                </p>
                <p className="font-display text-base font-bold">
                  {cameraSide === 'front' ? 'Front View Photo' : 'Side View Photo'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    startWebCameraStream(
                      cameraSide,
                      facingMode === 'user' ? 'environment' : 'user',
                      cameraSide === 'front' ? frontCamRef : sideCamRef
                    )
                  }
                  className="min-h-[38px] rounded-xl bg-white/15 px-3 text-xs font-semibold text-white hover:bg-white/25 inline-flex items-center gap-1.5 transition"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Flip
                </button>
                <button
                  type="button"
                  onClick={stopCamera}
                  aria-label="Close camera"
                  className="min-h-[38px] min-w-[38px] rounded-xl bg-white/15 text-white hover:bg-white/25 flex items-center justify-center transition"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-xl bg-black aspect-[3/4] max-h-[420px] mx-auto flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                onLoadedMetadata={() => videoRef.current?.play().catch(() => {})}
                className={`h-full w-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
              />
              {/* Alignment guide overlay */}
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="scale-[2.2] opacity-40">
                  <SilhouetteGuide side={cameraSide} />
                </div>
              </div>
              {countdown !== null && (
                <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                  <span className="font-display text-7xl font-extrabold text-white drop-shadow-lg tabular-nums">
                    {countdown}
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={captureFrame}
                disabled={countdown !== null}
                className="flex-1 min-h-[46px] rounded-xl bg-[#DC2626] px-4 text-sm font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-60 inline-flex items-center justify-center gap-2 transition fit-btn-press"
              >
                <Camera className="h-4 w-4" />
                Capture {cameraSide === 'front' ? 'Front' : 'Side'} Photo
              </button>
              <button
                type="button"
                onClick={startTimedCapture}
                className="min-h-[46px] rounded-xl bg-white/15 px-4 text-sm font-semibold text-white hover:bg-white/25 inline-flex items-center justify-center gap-1.5 transition"
              >
                <Timer className="h-4 w-4" />
                {countdown !== null ? 'Cancel Timer' : '3s Timer'}
              </button>
              <button
                type="button"
                onClick={stopCamera}
                className="min-h-[46px] rounded-xl border border-white/25 px-4 text-sm font-semibold text-white hover:bg-white/10 transition"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Dual Front & Side Photo Slots with Alignment Silhouettes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
          {([
            {
              side: 'front' as const,
              title: 'Front View Photo',
              photo: frontPhoto,
              camRef: frontCamRef,
              fileRef: frontInputRef,
            },
            {
              side: 'side' as const,
              title: 'Side View Photo',
              photo: sidePhoto,
              camRef: sideCamRef,
              fileRef: sideInputRef,
            },
          ]).map((slot) => (
            <div
              key={slot.side}
              className="rounded-2xl border border-red-200 bg-red-50/35 p-4 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-red-950">{slot.title}</p>
                {slot.photo && (
                  <button
                    type="button"
                    onClick={() => {
                      if (slot.side === 'front') {
                        setFrontPhoto(null);
                        if (!sidePhoto) setResult(null);
                      } else {
                        setSidePhoto(null);
                        if (!frontPhoto) setResult(null);
                      }
                    }}
                    className="min-h-[34px] rounded-lg px-2.5 text-xs font-semibold text-red-700 hover:bg-red-100 inline-flex items-center gap-1 transition"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Retake
                  </button>
                )}
              </div>

              {slot.photo ? (
                <div className="overflow-hidden rounded-xl border border-red-200 bg-white aspect-[3/4] max-h-72 flex items-center justify-center">
                  <img
                    src={slot.photo.dataUrl}
                    alt={`${slot.title} preview`}
                    className="h-full w-full object-contain"
                  />
                </div>
              ) : (
                <div className="rounded-xl border-2 border-dashed border-red-200 bg-white min-h-[236px] flex flex-col items-center justify-center gap-2.5 p-4 text-center flex-1">
                  <SilhouetteGuide side={slot.side} />
                  <p className="text-xs text-slate-500">
                    Align {slot.side} view head to toe
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openSlotSource(slot.side, 'camera', slot.camRef)}
                      className="min-h-[40px] rounded-xl bg-[#DC2626] px-3.5 text-xs font-semibold text-white hover:bg-[#B91C1C] inline-flex items-center gap-1.5 transition fit-btn-press"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      Camera
                    </button>
                    <button
                      type="button"
                      onClick={() => openSlotSource(slot.side, 'gallery', slot.fileRef)}
                      className="min-h-[40px] rounded-xl border border-red-200 bg-white px-3.5 text-xs font-semibold text-red-800 hover:bg-red-50 inline-flex items-center gap-1.5 transition fit-btn-press"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      Upload
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={runAnalysis}
          disabled={loading || aiConfigured === false || (!frontPhoto && !sidePhoto)}
          className="w-full min-h-[48px] rounded-xl bg-[#DC2626] px-6 text-sm font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-50 disabled:cursor-not-allowed transition fit-btn-press inline-flex items-center justify-center gap-2 shadow-sm"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Analyzing posture &amp; proportions...
            </>
          ) : (
            <>
              <ScanLine className="h-4 w-4" />
              Analyse Body Photo
            </>
          )}
        </button>

        {aiConfigured === false && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-medium text-amber-900">
              Analyse Body Photo is paused because <code className="font-semibold">GEMINI_API_KEY</code> is not set in <strong>Settings &rarr; Secrets</strong>.
            </p>
            {onRecheckAi && (
              <button
                type="button"
                onClick={handleRecheckAi}
                disabled={rechecking}
                className="min-h-[34px] rounded-lg border border-amber-400 bg-white px-3 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60 inline-flex items-center gap-1.5 transition"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${rechecking ? 'animate-spin' : ''}`} />
                {rechecking ? 'Checking...' : 'Recheck AI status'}
              </button>
            )}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 border border-red-300 px-4 py-3 text-xs font-medium text-red-800"
          >
            {error}
          </div>
        )}
      </div>

      {/* AI Analysis Output */}
      {result && (
        <div className="fit-card-body p-5 sm:p-6 space-y-4 fit-enter">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#DC2626]">
                Visual Assessment Only (Not a Medical Measurement) &middot; {result.date}
              </p>
              <h3 className="font-display text-xl font-bold text-red-950 mt-0.5">
                Body &amp; Posture Visual Review
              </h3>
            </div>
          </div>

          <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900 flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <span>{result.disclaimer}</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-[#FEF2F2] p-4 border border-red-100">
              <p className="text-xs font-semibold text-red-700">Body Proportions</p>
              <p className="text-sm text-slate-800 mt-1.5 leading-relaxed">
                {result.bodyProportions}
              </p>
            </div>
            <div className="rounded-2xl bg-[#FEF2F2] p-4 border border-red-100">
              <p className="text-xs font-semibold text-red-700">
                General Body Shape Description
              </p>
              <p className="text-sm text-slate-800 mt-1.5 leading-relaxed">
                {result.generalShapeDescription}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-red-100 p-4">
              <p className="text-xs font-semibold text-red-900 mb-2">
                Visible Posture Observations
              </p>
              <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-4">
                {result.postureObservations.map((obs, i) => (
                  <li key={i}>{obs}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-red-100 p-4">
              <p className="text-xs font-semibold text-red-900 mb-2">
                Fitness Goal Suggestions
              </p>
              <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-4">
                {result.fitnessGoalSuggestions.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          </div>

          {result.measurementGuidance && (
            <p className="text-xs text-slate-600 leading-relaxed">
              <strong>Measurement note:</strong> {result.measurementGuidance}
            </p>
          )}
        </div>
      )}

      {/* Reliable Manual Measurements + Live Body Measurement Diagram */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-5">
          <BodyMeasurementDiagram
            heightCm={Number(heightCm) || profile.heightCm}
            weightKg={Number(weightKg) || profile.weightKg}
            latest={previewMeasurement}
            compact
          />
        </div>

        <form
          onSubmit={handleSaveMeasurement}
          className="lg:col-span-7 fit-card-body p-5 sm:p-6 flex flex-col justify-between gap-5"
        >
          <div className="space-y-4">
            <div>
              <p className="text-xs font-semibold text-[#DC2626]">
                Precision Log &middot; Centimetres &amp; Kilograms
              </p>
              <h3 className="font-display text-xl font-bold text-red-950 mt-0.5">
                Manual Body Measurements
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                Track real progress with a flexible measuring tape. Numbers update your Body Measurement Map and progress charts immediately.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {[
                { label: 'Height (cm)', val: heightCm, set: setHeightCm, req: true },
                { label: 'Weight (kg)', val: weightKg, set: setWeightKg, req: true },
                { label: 'Chest (cm)', val: chestCm, set: setChestCm },
                { label: 'Waist (cm)', val: waistCm, set: setWaistCm },
                { label: 'Hip (cm)', val: hipCm, set: setHipCm },
                { label: 'Arms (cm)', val: armsCm, set: setArmsCm },
                { label: 'Thighs (cm)', val: thighsCm, set: setThighsCm },
              ].map((field) => (
                <div key={field.label}>
                  <label className="block text-xs font-semibold text-red-900 mb-1">
                    {field.label}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    required={field.req}
                    value={field.val}
                    onChange={(e) => field.set(e.target.value)}
                    placeholder="—"
                    className="w-full min-h-[44px] rounded-xl border border-red-200 bg-red-50/35 px-3 text-sm tabular-nums focus:border-[#DC2626] focus:outline-none"
                  />
                </div>
              ))}
            </div>

            {measError && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700"
              >
                {measError}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-red-100">
            <button
              type="submit"
              className="min-h-[46px] rounded-xl bg-[#DC2626] px-6 text-sm font-semibold text-white hover:bg-[#B91C1C] transition fit-btn-press shadow-sm"
            >
              Save Measurements
            </button>
            {measSaved && (
              <span className="text-xs font-semibold text-green-700 inline-flex items-center gap-1">
                <Check className="h-4 w-4" />
                Saved to your body profile &amp; progress charts
              </span>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
