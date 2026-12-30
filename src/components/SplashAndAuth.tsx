import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import { APP_IMAGES } from '../data/assets';
import type { AuthMode, UserAccount } from '../types/fit';
import { auth, googleProvider } from '../lib/firebase';
import {
  loginLocalAccount,
  registerLocalAccount,
  resetLocalPassword,
} from '../lib/storage';
import { BrandLogo } from './BrandLogo';
import { SmartImage } from './SmartImage';

interface SplashAndAuthProps {
  mode: Exclude<AuthMode, 'onboarding' | 'app'>;
  setMode: (mode: Exclude<AuthMode, 'onboarding' | 'app'>) => void;
  onAuthenticated: (account: UserAccount, isGuest: boolean) => void;
}

export function SplashAndAuth({
  mode,
  setMode,
  onAuthenticated,
}: SplashAndAuthProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  const resetFormState = (target: Exclude<AuthMode, 'onboarding' | 'app'>) => {
    setError('');
    setNotice('');
    setMode(target);
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const result = await loginLocalAccount(email, password);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onAuthenticated(result.account, false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const result = await registerLocalAccount(email, password);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onAuthenticated(result.account, false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgot = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const result = await resetLocalPassword(email, password);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setNotice('Your local password has been updated. You can now log in.');
      setPassword('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGuestDemo = () => {
    onAuthenticated(
      {
        id: 'guest-demo-user',
        email: 'guest@fit-demo.local',
        provider: 'guest',
        isDemo: true,
        createdAt: new Date().toISOString(),
      },
      true
    );
  };

  const handleGoogleSignIn = async () => {
    if (googleBusy) return;
    setError('');
    setNotice('');
    setGoogleBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const user = cred.user;
      onAuthenticated(
        {
          id: user.uid,
          email: user.email || 'user@fit.cloud',
          provider: 'firebase-google',
          isDemo: false,
          createdAt: user.metadata.creationTime || new Date().toISOString(),
        },
        false
      );
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: string }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      if (code === 'auth/popup-blocked') {
        setError('Sign-in popup was blocked by your browser. Please allow popups and try again.');
        return;
      }
      if (code === 'auth/unauthorized-domain') {
        setError('This domain is not yet authorized in Firebase Authentication settings.');
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : 'Google sign-in failed. Please try again.'
      );
    } finally {
      setGoogleBusy(false);
    }
  };

  if (mode === 'splash') {
    return (
      <div className="min-h-screen bg-white text-slate-900 flex flex-col lg:grid lg:grid-cols-12">
        {/* Visual Hero Side */}
        <div className="relative lg:col-span-7 min-h-[46vh] lg:min-h-screen overflow-hidden bg-slate-900">
          <SmartImage
            src={APP_IMAGES.splashHero}
            alt="Sunlit modern fitness studio with stretching athlete and fresh apple"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/25 to-slate-950/30" />

          {/* Top Brand Lockup */}
          <div className="absolute top-6 left-6 lg:top-10 lg:left-10">
            <BrandLogo size="lg" inverted />
          </div>

          {/* Bottom Editorial Caption on Image */}
          <div className="absolute bottom-8 left-6 right-6 lg:bottom-12 lg:left-10 lg:right-12 max-w-xl">
            <p className="text-xs font-semibold tracking-wide text-green-300 mb-2">
              Nutrition &middot; Body &middot; Coaching
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-white leading-[1.1] text-balance">
              Your AI Health &amp; Fitness Partner.
            </h1>
            <p className="mt-3 text-sm sm:text-base text-slate-200 max-w-md leading-relaxed">
              Scan Indian and everyday meals, generate balanced diet plans, build guided workouts, and track real progress in one clean space.
            </p>
          </div>
        </div>

        {/* Action Panel */}
        <div className="lg:col-span-5 flex flex-col justify-center px-6 py-10 sm:px-10 lg:px-14 bg-white">
          <div className="max-w-sm w-full mx-auto space-y-8 fit-enter">
            <div>
              <div className="hidden lg:block mb-6">
                <BrandLogo size="md" />
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
                Build healthier days without guesswork.
              </h2>
              <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
                Two focused worlds working together: calm green nutrition tracking and bold red strength coaching.
              </p>
            </div>

            {/* Domain Split Preview */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-[#F0FDF4] p-4 border border-green-200/70">
                <p className="text-sm font-semibold text-green-800">Food &amp; Diet</p>
                <p className="mt-1 text-xs text-green-700/80">
                  Meal scanner, trackers &amp; Indian plans
                </p>
              </div>
              <div className="rounded-2xl bg-[#FEF2F2] p-4 border border-red-200/70">
                <p className="text-sm font-semibold text-red-800">Body &amp; Workout</p>
                <p className="mt-1 text-xs text-red-700/80">
                  Posture check, splits &amp; guided form
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                onClick={() => resetFormState('register')}
                className="w-full min-h-[48px] rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white hover:bg-slate-800 transition fit-btn-press flex items-center justify-center gap-2 shadow-sm"
              >
                Get Started
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => resetFormState('login')}
                className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-900 hover:bg-slate-50 transition fit-btn-press"
              >
                Login
              </button>

              <button
                type="button"
                onClick={handleGuestDemo}
                className="w-full min-h-[44px] rounded-xl px-4 py-2 text-sm font-medium text-green-700 hover:bg-green-50 transition flex items-center justify-center gap-1.5"
              >
                <Sparkles className="h-4 w-4" />
                Explore Guest Demo Mode
              </button>
            </div>

            <p className="text-xs text-slate-500 flex items-start gap-2 leading-relaxed">
              <ShieldCheck className="h-4 w-4 shrink-0 text-slate-400 mt-0.5" />
              <span>
                Sign in with Google to privately sync your profile, meals, diet plans, workouts, and progress with Firebase. Body scan photos are never uploaded to cloud storage.
              </span>
            </p>
          </div>
        </div>
      </div>
    );
  }

  const titleMap = {
    login: 'Welcome back',
    register: 'Create your FIT account',
    forgot: 'Reset local password',
  };

  const subtitleMap = {
    login: 'Sign in to access your profile, food logs, and training history on this device.',
    register: 'Start your personalized nutrition and workout journey.',
    forgot: 'Update the password stored for your email on this browser.',
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:grid lg:grid-cols-12">
      {/* Compact Desktop Visual Panel */}
      <div className="hidden lg:flex lg:col-span-5 relative overflow-hidden bg-slate-900 flex-col justify-between p-10">
        <SmartImage
          src={APP_IMAGES.splashHero}
          alt="FIT training studio"
          className="absolute inset-0 h-full w-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-slate-950/50" />
        <div className="relative z-10">
          <BrandLogo size="md" inverted />
        </div>
        <div className="relative z-10 space-y-4">
          <h2 className="font-display text-3xl font-bold text-white leading-tight text-balance">
            Track food with clarity. Train with purpose.
          </h2>
          <p className="text-sm text-slate-200 leading-relaxed max-w-sm">
            Personalized for everyday Indian and global meals, guided home or gym workouts, and honest progress tracking.
          </p>
        </div>
      </div>

      {/* Form Panel */}
      <div className="flex-1 lg:col-span-7 flex flex-col justify-center px-5 py-8 sm:px-10">
        <div className="w-full max-w-md mx-auto fit-enter">
          <div className="flex items-center justify-between mb-8">
            <button
              type="button"
              onClick={() => resetFormState('splash')}
              className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 transition"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>
            <div className="lg:hidden">
              <BrandLogo size="sm" />
            </div>
          </div>

          <div className="fit-card p-6 sm:p-8">
            <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
              {titleMap[mode]}
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              {subtitleMap[mode]}
            </p>

            {mode !== 'forgot' && (
              <div className="mt-6 space-y-3">
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={googleBusy}
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 transition flex items-center justify-center gap-2.5"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.5 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.57-5.17 3.57-8.82z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                    />
                  </svg>
                  {googleBusy ? 'Signing in...' : 'Continue with Google (Cloud Sync)'}
                </button>

                <div className="relative py-1">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-slate-200" />
                  </div>
                  <div className="relative flex justify-center">
                    <span className="bg-white px-3 text-xs text-slate-400">
                      or local device email account
                    </span>
                  </div>
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mt-4 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700"
              >
                {error}
              </div>
            )}
            {notice && (
              <div className="mt-4 rounded-xl bg-green-50 border border-green-200 px-3.5 py-2.5 text-xs font-medium text-green-800 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {notice}
              </div>
            )}

            <form
              className="mt-4 space-y-4"
              onSubmit={
                mode === 'login'
                  ? handleLogin
                  : mode === 'register'
                    ? handleRegister
                    : handleForgot
              }
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Email address
                </label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    {mode === 'forgot' ? 'New password' : 'Password'}
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => resetFormState('forgot')}
                      className="text-xs font-medium text-slate-600 hover:text-slate-900"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white pl-10 pr-11 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Confirm password
                  </label>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 transition"
              >
                {submitting
                  ? 'Please wait...'
                  : mode === 'login'
                    ? 'Login'
                    : mode === 'register'
                      ? 'Create Account'
                      : 'Update Local Password'}
              </button>
            </form>

            <div className="mt-5 pt-5 border-t border-slate-100 flex flex-col gap-2.5 text-center">
              {mode === 'login' ? (
                <p className="text-xs text-slate-600">
                  New to FIT?{' '}
                  <button
                    type="button"
                    onClick={() => resetFormState('register')}
                    className="font-semibold text-slate-900 hover:underline"
                  >
                    Create account
                  </button>
                </p>
              ) : (
                <p className="text-xs text-slate-600">
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => resetFormState('login')}
                    className="font-semibold text-slate-900 hover:underline"
                  >
                    Login
                  </button>
                </p>
              )}

              <button
                type="button"
                onClick={handleGuestDemo}
                className="min-h-[42px] rounded-xl bg-green-50 text-green-800 hover:bg-green-100 transition text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <UserCheck className="h-4 w-4" />
                Enter Guest Demo Mode (Sample Data)
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
