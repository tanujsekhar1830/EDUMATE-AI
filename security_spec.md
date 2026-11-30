# EduMate AI Firestore Security Specification

## 1. Data Invariants
1. Every document at `/users/{userId}` can only be read (`get`), created, updated, or deleted by the authenticated, email-verified user whose `request.auth.uid == userId`.
2. Listing `/users` (`allow list`) is strictly forbidden (`false`) to prevent user enumeration or PII leakage.
3. On create, `uid == userId == request.auth.uid`, `email == request.auth.token.email`, `createdAt == request.time`, `updatedAt == request.time`, and no extra shadow fields are permitted (`hasOnly`).
4. On update, `uid`, `email`, and `createdAt` are immutable, `updatedAt == request.time`, and only explicit allowlisted preference fields (`displayName`, `photoURL`, `memoryEnabled`, `updatedAt`) can change.
5. Subcollection `/users/{userId}/progress/{docId}` enforces the Master Gate (`get(/databases/$(database)/documents/users/$(userId)).data.uid == request.auth.uid`), restricts `docId == 'summary'`, forbids collection listing (`allow list: if false`), binds `uid == userId == request.auth.uid`, bounds all integer metrics and string lengths, preserves immutable `uid` and `createdAt`, and requires `updatedAt == request.time`.
6. All user documents, chat sessions, messages, memories, study activities, quiz attempts, study notes, VARK profiles, and knowledge graph nodes/edges live in user-scoped SQLite tables keyed by verified Firebase UID (`req.user.uid` from `verifyIdToken`), preventing cross-user mixing even if client requests are forged.

## 2. Adversarial Payloads ("Dirty Dozen+")
1. Unauthenticated read of `/users/userA` -> `PERMISSION_DENIED`
2. Cross-user read of `/users/userA` while signed in as `userB` -> `PERMISSION_DENIED`
3. List query on `/users` collection -> `PERMISSION_DENIED`
4. Create `/users/userA` with unverified email (`email_verified == false`) -> `PERMISSION_DENIED`
5. Create `/users/userA` with mismatched `uid: "userB"` -> `PERMISSION_DENIED`
6. Create `/users/userA` with shadow field `isAdmin: true` -> `PERMISSION_DENIED`
7. Create `/users/userA` with spoofed `email` not matching `request.auth.token.email` -> `PERMISSION_DENIED`
8. Create `/users/userA` with client-forged `createdAt` instead of `request.time` -> `PERMISSION_DENIED`
9. Create `/users/bad..id/..` exceeding `isValidId` regex or 128 chars -> `PERMISSION_DENIED`
10. Update `/users/userA` attempting to mutate immutable `uid` or `createdAt` -> `PERMISSION_DENIED`
11. Update `/users/userA` with `displayName` exceeding 120 chars (resource poisoning) -> `PERMISSION_DENIED`
12. Update `/users/userA` with extra unlisted field `role: "admin"` -> `PERMISSION_DENIED`
13. Write `/users/userA/progress/arbitraryDocId` (not `'summary'`) -> `PERMISSION_DENIED`
14. Write `/users/userA/progress/summary` when parent `/users/userA` does not exist or belongs to another UID -> `PERMISSION_DENIED`
15. Write `/users/userA/progress/summary` with negative XP (`cumulativeXp: -50`) or out-of-range VARK score (`varkVisual: 500`) -> `PERMISSION_DENIED`
