# Firestore Security Specification

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every `UserProfile`, `TallySheet`, `WorkerProfile`, and `LedgerEntry` belongs strictly to a single verified Google user (`request.auth.uid`), and no user can read, list, create, update, or delete another user's documents.
2. **PII Isolation**: User email addresses and profile records in `/users/{userId}` are readable and writable only by `userId == request.auth.uid` with verified email (`request.auth.token.email_verified == true`).
3. **Relational Integrity**: On entry creation in `/entries/{entryId}`, `isSheetOwner(incoming().sheetId)` verifies the referenced parent `/sheets/{sheetId}` exists and belongs to `request.auth.uid`.
4. **Strict Field Allowlisting & Type/Size Bounds**: No shadow fields are permitted on create (`hasOnly`) or update (`affectedKeys().hasOnly(...)`). All strings have strict `.size()` bounds, IDs match `^[a-zA-Z0-9_\-]+$`, `sheetDate` / `lastSheetDate` match `^[0-9]{4}-[0-9]{2}-[0-9]{2}$`, and numeric fields (`qty1`, `qty2`, `ratePerThousand`, totals) are strictly bounded.
5. **Temporal Integrity & Immutability**: `createdAt` and `updatedAt` must equal `request.time` on creation; `createdAt`, `id`, `ownerId`, `sheetId`, and `workerKey` (on `WorkerProfile`) are immutable on update; `updatedAt` must equal `request.time` on update.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read/create**: `request.auth == null` attempting `get` or `create` on `/sheets/sheet_1`.
2. **Unverified email spoofing**: `request.auth.token.email_verified == false` attempting `create` on `/users/u1` or `/sheets/sheet_1`.
3. **Cross-user identity spoofing**: User `alice` creating `/sheets/sheet_1` or `/workers/w_1` with `ownerId: "bob"`.
4. **Cross-user entry injection**: User `bob` creating `/entries/e1` referencing `sheetId: "alice_sheet"`.
5. **Orphaned entry creation**: User `alice` creating `/entries/e1` referencing nonexistent `sheetId`.
6. **Shadow field on create**: User `alice` creating `/sheets/sheet_1` or `/workers/w_1` with extra field `isAdmin: true`.
7. **Shadow / immutable field update**: User `alice` updating `/entries/e1` with `ownerId: "bob"` or `sheetId: "other"`.
8. **Invalid ID poisoning**: Creating `/sheets/bad$id!...` violating `isValidId()`.
9. **Malformed `sheetDate` pattern**: Creating a sheet or entry with `sheetDate: "17-12-2026"`.
10. **Non-positive / out-of-range Pati or Line**: Creating an entry with `qty1: 0` or `qty2: -5`.
11. **Client-forged timestamp**: Creating or updating a document with a hardcoded timestamp not equal to `request.time`.
12. **Blanket list scraping**: User `bob` running `getDocs(collection(db, 'entries'))` or `getDocs(collection(db, 'workers'))` without `where('ownerId', '==', 'bob')`.
