# Security Specification — SellerProfit Pro Cloud Sync

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`private`, `workspace`, `products`, `sales`, `cashflows`, `employees`) is strictly isolated to its owner (`request.auth.uid == userId` and `email_verified == true`).
2. PII (`email`) is isolated in `/users/{userId}/private/profile` and never stored on `/users/{userId}`.
3. All `ownerId` / `uid` fields must match `request.auth.uid` on create and remain immutable on update.
4. All `createdAt` and `updatedAt` timestamps must match `request.time`.
5. All single-document IDs must pass `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
6. Base64 image blobs (`logoDataUrl`) are excluded from Firestore sync.
7. Every `allow list` rule enforces `resource.data.ownerId == request.auth.uid`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read** of `/users/u1/products/p1`
2. **Cross-user read** of `/users/u2/private/profile` by `u1`
3. **Unverified email write** to `/users/u1/workspace/main` with `email_verified: false`
4. **Identity spoofing** creating `/users/u1/products/p1` with `ownerId: "u2"`
5. **Shadow field injection** creating `/users/u1/products/p1` with extra `isAdmin: true`
6. **ID poisoning** creating `/users/u1/sales/${"a".repeat(200)}`
7. **Timestamp forgery** creating `/users/u1/cashflows/c1` with client `Date.now()` instead of `request.time`
8. **Immutable ownerId hijack** updating `/users/u1/employees/e1` to change `ownerId` to `"u2"`
9. **Immutable createdAt mutation** updating `/users/u1/workspace/main` to change `createdAt`
10. **Value poisoning** updating `/users/u1/products/p1` setting `hpp: "invalid"` or `name` > 160 chars
11. **Unbounded array injection** setting `scenarios` with > 10 items on `/users/u1/workspace/main`
12. **Blanket list query** attempting `collection('users/u2/sales')` as `u1`
