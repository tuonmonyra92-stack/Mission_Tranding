# Security Specification — Cambodia Mission Order & Expense System

## 1. Data Invariants
1. **Strict Owner Isolation**: Every settings document (`/users/{userId}`), mission order (`/users/{userId}/missions/{missionId}`), and daily expense (`/users/{userId}/expenses/{expenseId}`) belongs strictly to `request.auth.uid == userId` with `request.auth.token.email_verified == true`.
2. **Identity & ID Integrity**: Every written document must embed `ownerId == request.auth.uid` (and `id == missionId` / `id == expenseId`), matching `^[a-zA-Z0-9_\-]+$` with length `1..128`.
3. **Immutable Ownership & Creation Metadata**: `ownerId`, `id`, `createdAt`, and `firestoreCreatedAt` can never be altered on update.
4. **Server-Enforced Timestamps**: `firestoreCreatedAt == request.time` on create; `updatedAt == request.time` on both create and update.
5. **Bounded Payload & Asset Size**: Strings, arrays (`destinations <= 30`, `members <= 50`, `budgetItems <= 100`, `branchCheckIns <= 50`, `splitWith <= 50`, `settledParticipants <= 50`), and compressed signature/stamp data URLs (`<= 180000` bytes) are strictly capped.
6. **Zero Ghost Fields**: `data.keys().hasAll(...)` + `data.keys().hasOnly(...)` on every write, plus `affectedKeys().hasOnly(...)` on every update action.

## 2. "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. Unauthenticated read or write (`request.auth == null`) to `/users/u1/missions/m1`.
2. Unverified email user (`email_verified: false`) attempting create/update on `/users/u1/expenses/e1`.
3. Cross-user read/list/write (`auth.uid == "u2"` accessing `/users/u1/missions`).
4. Cross-user `ownerId` spoofing (`auth.uid == "u1"` creating `/users/u1/missions/m1` with `ownerId: "u2"`).
5. Path-ID mismatch (`id: "other-id"` inside `/users/u1/missions/m1`).
6. Poisoned document ID (`missionId` > 128 chars or containing invalid symbols like `m1$bad`).
7. Ghost/shadow field injection (`isAdmin: true` or `extraField: 1`) on create or update.
8. Client-forged `firestoreCreatedAt` or `updatedAt` timestamp (not `request.time`).
9. Mutating immutable `ownerId`, `createdAt`, or `firestoreCreatedAt` during an update.
10. Invalid `status` enum value (e.g., `status: "hacked"`) or invalid `currency` enum (`"EUR"`).
11. Oversized array (`members.size() > 50` or `splitWith.size() > 50`) or oversized signature payload (`> 180000` chars).
12. `list` query against `/users` collection or `/users/{otherUid}/expenses`.
