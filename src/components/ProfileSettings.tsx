import { useState } from 'react';
import {
  Database,
  Download,
  LogOut,
  Pencil,
  Shield,
  Trash2,
} from 'lucide-react';
import type { FitAppState } from '../types/fit';

interface ProfileSettingsProps {
  state: FitAppState;
  accountBusy?: boolean;
  cloudError?: string;
  onEditProfile: () => void;
  onUpdatePrivacy: (patch: Partial<FitAppState['privacy']>) => void;
  onLogout: () => void;
  onDeleteAccount: () => void;
}

export function ProfileSettings({
  state,
  accountBusy = false,
  cloudError = '',
  onEditProfile,
  onUpdatePrivacy,
  onLogout,
  onDeleteAccount,
}: ProfileSettingsProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const profile = state.profile!;
  const account = state.account!;
  const isCloud = account.provider === 'firebase-google';

  const handleExportData = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fit-data-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 fit-enter max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-16 w-16 rounded-2xl bg-slate-900 text-white font-display text-2xl font-bold flex items-center justify-center shrink-0">
            {profile.fullName.charAt(0).toUpperCase()}
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              {profile.fullName}
            </h1>
            <p className="text-sm text-slate-500">
              {account.email} &middot;{' '}
              {account.isDemo
                ? 'Guest Demo Mode'
                : isCloud
                  ? 'Firebase Cloud Account'
                  : 'Local Device Account'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onEditProfile}
          className="self-start sm:self-auto min-h-[44px] rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800 inline-flex items-center gap-2 transition"
        >
          <Pencil className="h-4 w-4" />
          Edit Health Profile
        </button>
      </div>

      {/* Honest Storage Notice */}
      {isCloud ? (
        <div className="rounded-2xl bg-green-50 border border-green-200 p-4 flex items-start gap-3 text-xs text-green-900">
          <Database className="h-4 w-4 text-green-700 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong>Firebase Cloud Sync Active:</strong> Your profile, meals, diet plans, water logs, measurements, workouts, and coach chat are privately saved to your Firebase account. Body scan photographs are never stored in Firestore.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3 text-xs text-amber-900">
          <Database className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong>Local Browser Storage:</strong> This session is stored only on this device. Sign in with Google to privately sync your data across devices with Firebase.
          </p>
        </div>
      )}

      {cloudError && (
        <div role="alert" className="rounded-2xl bg-red-50 border border-red-200 p-4 text-xs font-medium text-red-800">
          {cloudError}
        </div>
      )}

      {/* Personal Info & Health Summary */}
      <div className="fit-card p-6 grid grid-cols-2 sm:grid-cols-3 gap-y-5 gap-x-4 text-sm">
        <div>
          <p className="text-xs text-slate-500">Age / Height / Weight</p>
          <p className="font-semibold text-slate-900 tabular-nums mt-0.5">
            {profile.age}y &middot; {profile.heightCm} cm &middot; {profile.weightKg} kg
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Fitness goal</p>
          <p className="font-semibold text-red-700 mt-0.5">{profile.fitnessGoal}</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Food preference</p>
          <p className="font-semibold text-green-700 mt-0.5">{profile.foodPreference}</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Activity level</p>
          <p className="font-semibold text-slate-900 mt-0.5">{profile.activityLevel}</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Allergies</p>
          <p className="font-semibold text-slate-900 mt-0.5">{profile.allergies}</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Dietary restrictions</p>
          <p className="font-semibold text-slate-900 mt-0.5">
            {profile.dietaryRestrictions}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Workout preference</p>
          <p className="font-semibold text-slate-900 mt-0.5">
            {profile.workoutLocation} ({profile.workoutExperience})
          </p>
        </div>
        <div className="col-span-2">
          <p className="text-xs text-slate-500">Equipment</p>
          <p className="font-semibold text-slate-900 mt-0.5">{profile.equipment}</p>
        </div>
      </div>

      {/* History Lists */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="fit-card p-5 space-y-3">
          <h2 className="font-display text-lg font-bold text-slate-900">
            Diet Plan History
          </h2>
          {state.dietHistory.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">No saved diet plans yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {state.dietHistory.slice(0, 5).map((plan) => (
                <div key={plan.id} className="py-2.5">
                  <p className="text-sm font-semibold text-slate-900">{plan.planName}</p>
                  <p className="text-xs text-slate-500">
                    {plan.budget} &middot; {plan.meals.length} meals &middot;{' '}
                    {plan.generatedAt.slice(0, 10)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="fit-card p-5 space-y-3">
          <h2 className="font-display text-lg font-bold text-slate-900">
            Workout History
          </h2>
          {state.workoutHistory.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">No completed workouts yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {state.workoutHistory.slice(0, 5).map((wk) => (
                <div key={wk.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{wk.title}</p>
                    <p className="text-xs text-slate-500">{wk.date}</p>
                  </div>
                  <span className="text-xs font-semibold text-red-700 tabular-nums">
                    {Math.round(wk.durationSeconds / 60)} min
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Saved Body Scans */}
      <div className="fit-card p-5 space-y-3">
        <h2 className="font-display text-lg font-bold text-slate-900">
          Saved Body Scans
        </h2>
        {state.bodyScans.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">
            No body scans saved yet. Run a scan inside Body &amp; Workout.
          </p>
        ) : (
          <div className="space-y-3">
            {state.bodyScans.slice(0, 4).map((scan) => (
              <div
                key={scan.id}
                className="rounded-2xl border border-slate-200 p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-red-700">{scan.date}</p>
                  <p className="text-[11px] text-slate-500">Visual assessment only</p>
                </div>
                {(scan.frontThumbnail || scan.sideThumbnail) && (
                  <div className="flex items-center gap-2">
                    {scan.frontThumbnail && (
                      <img
                        src={scan.frontThumbnail}
                        alt="Saved front view thumbnail"
                        className="h-20 w-16 rounded-lg object-cover border border-slate-200"
                      />
                    )}
                    {scan.sideThumbnail && (
                      <img
                        src={scan.sideThumbnail}
                        alt="Saved side view thumbnail"
                        className="h-20 w-16 rounded-lg object-cover border border-slate-200"
                      />
                    )}
                  </div>
                )}
                <p className="text-sm text-slate-800">{scan.generalShapeDescription}</p>
                {scan.postureObservations[0] && (
                  <p className="text-xs text-slate-500">
                    {scan.postureObservations[0]}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Privacy Settings */}
      <div className="fit-card p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
          <Shield className="h-5 w-5 text-slate-700" />
          Privacy Settings
        </h2>

        <label className="flex items-start justify-between gap-4 cursor-pointer">
          <div>
            <p className="text-sm font-semibold text-slate-900">
              Save body scan thumbnails locally
            </p>
            <p className="text-xs text-slate-500">
              When off, only text posture feedback is kept after analysis.
            </p>
          </div>
          <input
            type="checkbox"
            checked={state.privacy.saveBodyScanThumbnails}
            onChange={(e) =>
              onUpdatePrivacy({ saveBodyScanThumbnails: e.target.checked })
            }
            className="mt-1 h-5 w-5 rounded accent-slate-900"
          />
        </label>

        <label className="flex items-start justify-between gap-4 cursor-pointer pt-3 border-t border-slate-100">
          <div>
            <p className="text-sm font-semibold text-slate-900">
              Share profile &amp; logs with FIT AI Coach
            </p>
            <p className="text-xs text-slate-500">
              Allows FIT AI Coach to tailor meal and workout answers to your tracked data.
            </p>
          </div>
          <input
            type="checkbox"
            checked={state.privacy.shareContextWithCoach}
            onChange={(e) =>
              onUpdatePrivacy({ shareContextWithCoach: e.target.checked })
            }
            className="mt-1 h-5 w-5 rounded accent-slate-900"
          />
        </label>
      </div>

      {/* Account Actions */}
      <div className="fit-card p-5 sm:p-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExportData}
            className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-2 transition"
          >
            <Download className="h-4 w-4" />
            Export My Data
          </button>
          <button
            type="button"
            onClick={onLogout}
            disabled={accountBusy}
            className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 inline-flex items-center gap-2 transition"
          >
            <LogOut className="h-4 w-4" />
            Logout
          </button>
        </div>

        <button
          type="button"
          onClick={() => setConfirmDelete(true)}
          disabled={accountBusy}
          className="min-h-[44px] rounded-xl border border-red-200 bg-red-50 px-4 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60 inline-flex items-center gap-2 transition"
        >
          <Trash2 className="h-4 w-4" />
          {accountBusy ? 'Deleting...' : 'Delete Account'}
        </button>
      </div>

      {/* In-app Delete Account Confirmation Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4 fit-backdrop">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 space-y-4 border border-slate-200">
            <h3 className="font-display text-xl font-bold text-slate-900">
              {isCloud ? 'Delete Firebase account & data?' : 'Delete account & local data?'}
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isCloud
                ? 'This will permanently delete your profile, meals, diet plans, workouts, measurements, and chat history from Firebase Cloud Firestore and remove your account.'
                : 'This will permanently remove your local account, profile, meals, diet plans, workouts, and measurements from this browser.'}
            </p>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDelete(false);
                  onDeleteAccount();
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-red-600 text-sm font-semibold text-white hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
