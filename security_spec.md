# FIT Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Single-Tenant Isolation**: Every document lives under `/users/{userId}` (or its subcollections). Only the authenticated, email-verified user whose `request.auth.uid == userId` may read, list, create, update, or delete their own documents.
2. **Master Gate Parent Sync**: Every subcollection write (`create`/`update`) requires that `/users/{userId}` exists and belongs to `request.auth.uid`.
3. **Identity Integrity & Immutability**: Every document carries `ownerId == request.auth.uid` on `create`, and `ownerId` and `createdAt` can never change on `update`.
4. **No Body Photographs in Firestore**: `bodyScans` documents explicitly disallow `frontThumbnail`, `sideThumbnail`, or any extra image fields via strict `hasOnly(...)` allowlists.
5. **PII Isolation**: User `email` resides solely in `/users/{userId}` and is readable only by the owning user (`isOwner(userId)`).
6. **Temporal Integrity**: `createdAt` must equal `request.time` on `create`, and `updatedAt` must equal `request.time` on mutable `update` operations.
7. **Path Variable Hardening & Strict Bounds**: Every document ID matches `^[a-zA-Z0-9_\-]+$` (max 128 chars). Every string and array enforces explicit `.size()` bounds matching `firebase-blueprint.json`.
8. **Immutable History**: Completed `workoutHistory` sessions and `chatMessages` cannot be mutated after creation (only created or deleted on account purge / clear chat).

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with `PERMISSION_DENIED`)
1. **Cross-user read** of `/users/victimUid/meals/m1` by `attackerUid`.
2. **Identity spoofing** on `create` of `/users/attackerUid/meals/m2` with `ownerId: "victimUid"`.
3. **Unverified email write** (`request.auth.token.email_verified == false`) on `/users/u1`.
4. **Shadow field injection** on `/users/u1` adding `isAdmin: true` or `role: "superadmin"`.
5. **Sensitive photo smuggling** on `/users/u1/bodyScans/s1` adding `frontThumbnail: "data:image/jpeg;base64,..."`.
6. **ID poisoning** on `/users/u1/meals/<150-char invalid id with spaces>` or `../evil`.
7. **Oversized string poisoning** on `/users/u1/chatMessages/c1` with `text` > 4000 characters.
8. **Oversized array poisoning** on `/users/u1/bodyScans/s1` with `postureObservations` having 20 items (> 12 max).
9. **Client timestamp forgery** on `/users/u1/meals/m3` setting `createdAt` to a past timestamp instead of `request.time`.
10. **Immutable owner mutation** on `update` of `/users/u1/profile/main` changing `ownerId` or `createdAt`.
11. **Mutating completed workout history** via `update` on `/users/u1/workoutHistory/ws1`.
12. **Blanket list query** on `/users/victimUid/meals` by `attackerUid` or unauthenticated client.

## 3. Master Source of Truth Relationships
- `/users/{userId}` is the Master Source of Truth for `userId`.
- All 10 subcollections (`profile`, `meals`, `dietPlans`, `waterLogs`, `bodyScans`, `measurements`, `weightHistory`, `workouts`, `workoutHistory`, `chatMessages`) derive access strictly from `userId == request.auth.uid`, `email_verified == true`, parent existence (on write), and `ownerId == request.auth.uid`.
