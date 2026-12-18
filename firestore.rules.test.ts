/**
 * Security Rules Verification Spec for Brick Kiln Ledger
 * Run with Firebase Emulator + @firebase/rules-unit-testing
 */
import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, query, where, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';

let testEnv: RulesTestEnvironment;

export async function runSecurityRulesTests() {
  testEnv = await initializeTestEnvironment({
    projectId: 'forward-watch-27cdj',
    firestore: {
      rules: readFileSync('firestore.rules', 'utf8'),
    },
  });

  const alice = testEnv.authenticatedContext('alice_uid', {
    email: 'alice@example.com',
    email_verified: true,
  });
  const bob = testEnv.authenticatedContext('bob_uid', {
    email: 'bob@example.com',
    email_verified: true,
  });
  const unverified = testEnv.authenticatedContext('spoof_uid', {
    email: 'spoof@example.com',
    email_verified: false,
  });
  const anon = testEnv.unauthenticatedContext();

  const aliceDb = alice.firestore();
  const bobDb = bob.firestore();
  const unverifiedDb = unverified.firestore();
  const anonDb = anon.firestore();

  // Valid baseline sheet for Alice
  await assertSucceeds(
    setDoc(doc(aliceDb, 'sheets', 'sheet_1'), {
      id: 'sheet_1',
      ownerId: 'alice_uid',
      title: 'Daily Sheet',
      sheetDate: '2026-12-17',
      ratePerThousand: 350,
      entryCount: 0,
      totalBricks: 0,
      totalAmount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 1. Unauthenticated read/create denied
  await assertFails(getDoc(doc(anonDb, 'sheets', 'sheet_1')));

  // 2. Unverified email denied
  await assertFails(
    setDoc(doc(unverifiedDb, 'users', 'spoof_uid'), {
      uid: 'spoof_uid',
      email: 'spoof@example.com',
      displayName: 'Spoofer',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 3. Cross-user identity spoofing denied
  await assertFails(
    setDoc(doc(aliceDb, 'sheets', 'sheet_hijack'), {
      id: 'sheet_hijack',
      ownerId: 'bob_uid',
      title: 'Hijack',
      sheetDate: '2026-12-17',
      ratePerThousand: 350,
      entryCount: 0,
      totalBricks: 0,
      totalAmount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 4. Cross-user entry injection denied
  await assertFails(
    setDoc(doc(bobDb, 'sheets', 'sheet_1', 'entries', 'e1'), {
      id: 'e1',
      sheetId: 'sheet_1',
      ownerId: 'bob_uid',
      name: 'VISHNU',
      qty1: 12,
      qty2: 25,
      orderIndex: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 5. Orphaned entry creation denied
  await assertFails(
    setDoc(doc(aliceDb, 'sheets', 'nonexistent_sheet', 'entries', 'e1'), {
      id: 'e1',
      sheetId: 'nonexistent_sheet',
      ownerId: 'alice_uid',
      name: 'VISHNU',
      qty1: 12,
      qty2: 25,
      orderIndex: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 6. Shadow field on sheet create denied
  await assertFails(
    setDoc(doc(aliceDb, 'sheets', 'sheet_shadow'), {
      id: 'sheet_shadow',
      ownerId: 'alice_uid',
      title: 'Shadow',
      sheetDate: '2026-12-17',
      ratePerThousand: 350,
      entryCount: 0,
      totalBricks: 0,
      totalAmount: 0,
      isAdmin: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Valid entry create for Alice
  await assertSucceeds(
    setDoc(doc(aliceDb, 'sheets', 'sheet_1', 'entries', 'e_valid'), {
      id: 'e_valid',
      sheetId: 'sheet_1',
      ownerId: 'alice_uid',
      name: 'VISHNU',
      qty1: 12,
      qty2: 25,
      orderIndex: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 7. Shadow / immutable field update denied
  await assertFails(
    updateDoc(doc(aliceDb, 'sheets', 'sheet_1', 'entries', 'e_valid'), {
      ownerId: 'bob_uid',
      updatedAt: serverTimestamp(),
    })
  );

  // 8. Invalid ID poisoning denied
  await assertFails(
    setDoc(doc(aliceDb, 'sheets', 'invalid$id'), {
      id: 'invalid$id',
      ownerId: 'alice_uid',
      title: 'Bad',
      sheetDate: '2026-12-17',
      ratePerThousand: 350,
      entryCount: 0,
      totalBricks: 0,
      totalAmount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 9. Malformed sheetDate denied
  await assertFails(
    setDoc(doc(aliceDb, 'sheets', 'sheet_bad_date'), {
      id: 'sheet_bad_date',
      ownerId: 'alice_uid',
      title: 'Bad Date',
      sheetDate: '17-12-2026',
      ratePerThousand: 350,
      entryCount: 0,
      totalBricks: 0,
      totalAmount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 10. Non-positive qty1/qty2 denied
  await assertFails(
    setDoc(doc(aliceDb, 'sheets', 'sheet_1', 'entries', 'e_zero'), {
      id: 'e_zero',
      sheetId: 'sheet_1',
      ownerId: 'alice_uid',
      name: 'VISHNU',
      qty1: 0,
      qty2: 25,
      orderIndex: 2,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 11. Client-forged timestamp denied
  await assertFails(
    setDoc(doc(aliceDb, 'sheets', 'sheet_forged_time'), {
      id: 'sheet_forged_time',
      ownerId: 'alice_uid',
      title: 'Forged Time',
      sheetDate: '2026-12-17',
      ratePerThousand: 350,
      entryCount: 0,
      totalBricks: 0,
      totalAmount: 0,
      createdAt: new Date(0),
      updatedAt: new Date(0),
    })
  );

  // 12. Blanket list scraping denied; scoped owner query allowed
  await assertFails(getDocs(collection(bobDb, 'sheets')));
  await assertSucceeds(
    getDocs(query(collection(aliceDb, 'sheets'), where('ownerId', '==', 'alice_uid')))
  );

  await testEnv.cleanup();
}
