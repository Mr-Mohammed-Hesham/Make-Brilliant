# Security Specification — Make a Brilliant

## 1. Data Invariants
1. **Strict Admin Allowlist:** Only `mohammedhesham872@gmail.com` and `mr.mohamed.hesham93@gmail.com` with `request.auth.token.email_verified == true` have admin privileges. No member can elevate `status`, `chessTitle`, or admin rights.
2. **PII Isolation:** `email` exists only in `/users/{userId}` and can only be `get` by the owner or an admin, and `list` only by an admin. Public/leaderboard lookups use `/usernames/{usernameKey}` which contains zero PII.
3. **Unique Display Name Atomicity:** Every `/users/{userId}` document references a `usernameKey` whose `/usernames/{usernameKey}` document must exist atomically (`existsAfter`) and be owned by the same `uid`. Renaming deletes the old key and creates the new key inside a transaction, preventing duplicate names across users.
4. **Immutable Identity & Timestamps:** `uid`, `email`, and `createdAt` on `/users/{userId}` cannot change after creation; `createdAt` and `updatedAt` must equal `request.time`.
5. **Suspended Member Lockout:** Members with `status == 'suspended'` cannot record new attempts or mutate profile/avatar records.
6. **Safe Avatars & Bounds:** Custom uploaded avatars in `/userAvatars/{userId}` must strictly match `^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$` and stay `<= 32000` bytes, preventing XSS/SVG payloads and document bloat.

## 2. Adversarial Test Matrix ("Dirty Dozen")
1. **Unverified Admin Email Spoof:** `email == 'mohammedhesham872@gmail.com'` with `email_verified: false` -> `PERMISSION_DENIED`.
2. **Non-Admin Privilege Escalation:** Third-party Gmail attempting `update` on `/users/{uid}` setting `chessTitle` or `status: 'active'` when suspended -> `PERMISSION_DENIED`.
3. **Shadow Ghost Field Injection:** Writing `/users/{uid}` with extra field `isAdmin: true` -> rejected by `keys().hasOnly(...)`.
4. **Duplicate Username Hijack:** User B attempting `create` or `update` on `/usernames/{keyOwnedByUserA}` -> rejected because doc exists / `existing().ownerUid != request.auth.uid`.
5. **Cross-User PII Read:** User B attempting `get` or `list` on `/users/{uidA}` -> `PERMISSION_DENIED`.
6. **Cross-User Attempt Injection:** User B attempting `create` on `/users/{uidA}/attempts/{id}` -> `PERMISSION_DENIED`.
7. **Orphaned Username Reference:** Creating `/users/{uid}` without atomically reserving `/usernames/{usernameKey}` -> rejected by `existsAfter(...)`.
8. **XSS SVG Avatar Upload:** Writing `data:image/svg+xml;base64,...` or `javascript:alert(1)` to `/userAvatars/{uid}` -> rejected by regex pattern.
9. **Client Timestamp Forgery:** Submitting a past or future `updatedAt` instead of `request.time` -> `PERMISSION_DENIED`.
10. **ID Poisoning:** Creating a document with 500-char or slash-containing ID -> rejected by `isValidId()`.
11. **Member Publishing Custom Puzzle:** Non-admin trying `create` on `/customPuzzles/{id}` -> `PERMISSION_DENIED`.
12. **Member Modifying App Announcement:** Non-admin trying `update` on `/appConfig/global` -> `PERMISSION_DENIED`.
