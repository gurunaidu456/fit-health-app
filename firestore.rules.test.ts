/**
 * Security TDD spec for FIT Firestore Security Rules (Dirty Dozen payloads).
 * Run with @firebase/rules-unit-testing against the local Firestore Emulator when available.
 */

export interface DirtyPayloadCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  authUid: string | null;
  emailVerified: boolean;
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyPayloadCase[] = [
  {
    id: 1,
    name: 'Cross-user read of victim meal entry',
    operation: 'get',
    authUid: 'attackerUid',
    emailVerified: true,
    path: '/users/victimUid/meals/m1',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Identity spoofing via mismatched ownerId on create',
    operation: 'create',
    authUid: 'attackerUid',
    emailVerified: true,
    path: '/users/attackerUid/meals/m2',
    payload: { ownerId: 'victimUid', id: 'm2', date: '2026-12-30', category: 'Lunch', name: 'Dal', serving: '1 katori', calories: 180, protein: 9, carbs: 28, fat: 4, fiber: 6, source: 'manual', isEstimate: true, loggedAt: '2026-12-30T10:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified email account write',
    operation: 'create',
    authUid: 'u1',
    emailVerified: false,
    path: '/users/u1',
    payload: { ownerId: 'u1', email: 'u1@example.com', profileCompleted: false, privacySaveThumbnails: false, privacyShareCoach: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow field privilege escalation (isAdmin / role)',
    operation: 'create',
    authUid: 'u1',
    emailVerified: true,
    path: '/users/u1',
    payload: { ownerId: 'u1', email: 'u1@example.com', profileCompleted: false, privacySaveThumbnails: false, privacyShareCoach: true, isAdmin: true, role: 'admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Body photo base64 smuggling into bodyScans',
    operation: 'create',
    authUid: 'u1',
    emailVerified: true,
    path: '/users/u1/bodyScans/s1',
    payload: { ownerId: 'u1', id: 's1', date: '2026-12-30', imageQualityNote: 'Clear', bodyProportions: 'Balanced', generalShapeDescription: 'Athletic', postureObservations: ['Level shoulders'], measurementGuidance: 'Use tape', fitnessGoalSuggestions: ['Core work'], recommendedFocusAreas: ['Core'], disclaimer: 'Visual only', frontThumbnail: 'data:image/jpeg;base64,/9j/4AAQ' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Path variable ID poisoning (>128 chars or invalid chars)',
    operation: 'create',
    authUid: 'u1',
    emailVerified: true,
    path: `/users/u1/meals/${'bad id!'.repeat(25)}`,
    payload: { ownerId: 'u1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Oversized chat message string (>4000 chars)',
    operation: 'create',
    authUid: 'u1',
    emailVerified: true,
    path: '/users/u1/chatMessages/c1',
    payload: { ownerId: 'u1', id: 'c1', role: 'user', channel: 'coach', text: 'x'.repeat(4001), sentAt: '2026-12-30T10:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Oversized postureObservations array (>12 items)',
    operation: 'create',
    authUid: 'u1',
    emailVerified: true,
    path: '/users/u1/bodyScans/s2',
    payload: { ownerId: 'u1', id: 's2', date: '2026-12-30', imageQualityNote: 'Clear', bodyProportions: 'Balanced', generalShapeDescription: 'General', postureObservations: Array.from({ length: 15 }, (_, i) => `obs-${i}`), measurementGuidance: 'Tape', fitnessGoalSuggestions: ['Strength'], recommendedFocusAreas: ['Legs'], disclaimer: 'Non-medical' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client-forged createdAt timestamp (not request.time)',
    operation: 'create',
    authUid: 'u1',
    emailVerified: true,
    path: '/users/u1/meals/m3',
    payload: { ownerId: 'u1', id: 'm3', date: '2026-12-30', category: 'Breakfast', name: 'Idli', serving: '2 idlis', calories: 140, protein: 4, carbs: 28, fat: 1, fiber: 2, source: 'manual', isEstimate: true, loggedAt: '2026-12-30T10:00:00Z', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Immutable ownerId mutation on health profile update',
    operation: 'update',
    authUid: 'u1',
    emailVerified: true,
    path: '/users/u1/profile/main',
    payload: { ownerId: 'otherUid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Update attempt on immutable completed workout session',
    operation: 'update',
    authUid: 'u1',
    emailVerified: true,
    path: '/users/u1/workoutHistory/ws1',
    payload: { durationSeconds: 9999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unauthorized list query across another user collection',
    operation: 'list',
    authUid: 'attackerUid',
    emailVerified: true,
    path: '/users/victimUid/meals',
    expected: 'PERMISSION_DENIED',
  },
];
