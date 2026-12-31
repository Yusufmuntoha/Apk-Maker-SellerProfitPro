import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

export const ADMIN_EMAIL = 'deknuris1@gmail.com';
export const OWNER_NAME = 'Yusuf Muntoha';
export const OWNER_WA_DISPLAY = '0881 6516 240';
export const OWNER_WA_NUMBER = '628816516240';
export const OWNER_BANK_NAME = 'Bank Mandiri';
export const OWNER_BANK_ACCOUNT = '1380017707568';
export const TRIAL_DURATION_HOURS = 3;
export const TRIAL_DURATION_MS = TRIAL_DURATION_HOURS * 60 * 60 * 1000;
export const LIFETIME_PRICE_IDR = 79000;

export type LicensePlan = 'trial' | 'lifetime';
export type ApprovalStatus = 'none' | 'pending' | 'approved' | 'rejected';

export interface UserLicenseRecord {
  ownerId: string;
  email: string;
  displayName: string;
  plan: LicensePlan;
  trialStartedAtMs: number;
  trialEndsAtMs: number;
  licenseKey: string;
  approvalStatus: ApprovalStatus;
  paymentNote: string;
  approvedBy: string;
}

export interface LicenseCodeRecord {
  code: string;
  plan: 'lifetime';
  priceIdr: number;
  used: boolean;
  usedBy: string;
  buyerNote: string;
  createdAtMs: number;
}

function toMs(val: unknown): number {
  if (val && typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return Date.now();
}

export async function getOrCreateUserLicense(user: User): Promise<UserLicenseRecord> {
  const uid = user.uid;
  const ref = doc(db, 'licenses', uid);
  const path = `licenses/${uid}`;
  const isAdmin = user.emailVerified && user.email === ADMIN_EMAIL;

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      const startedMs = toMs(data.trialStartedAt);
      const endsMs = toMs(data.trialEndsAt);
      const rawStatus = String(data.approvalStatus || '');
      const approvalStatus: ApprovalStatus =
        rawStatus === 'pending' || rawStatus === 'approved' || rawStatus === 'rejected' || rawStatus === 'none'
          ? rawStatus
          : data.plan === 'lifetime' || isAdmin
          ? 'approved'
          : 'none';
      return {
        ownerId: String(data.ownerId || uid),
        email: String(data.email || user.email || ''),
        displayName: String(data.displayName || user.displayName || 'Seller'),
        plan: isAdmin ? 'lifetime' : data.plan === 'lifetime' && approvalStatus === 'approved' ? 'lifetime' : 'trial',
        trialStartedAtMs: startedMs,
        trialEndsAtMs: endsMs,
        licenseKey: String(data.licenseKey || ''),
        approvalStatus: isAdmin ? 'approved' : approvalStatus,
        paymentNote: String(data.paymentNote || ''),
        approvedBy: isAdmin ? OWNER_NAME : String(data.approvedBy || ''),
      };
    }

    const nowMs = Date.now();
    const trialEnds = Timestamp.fromMillis(nowMs + TRIAL_DURATION_MS);
    const payload = {
      ownerId: uid,
      email: String(user.email || '').slice(0, 254),
      displayName: String(user.displayName || 'Seller').slice(0, 120),
      plan: isAdmin ? 'lifetime' : 'trial',
      trialStartedAt: serverTimestamp(),
      trialEndsAt: trialEnds,
      licenseKey: isAdmin ? 'ADMIN-OWNER' : '',
      approvalStatus: isAdmin ? 'approved' : 'none',
      paymentNote: '',
      approvedBy: isAdmin ? OWNER_NAME : '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);

    return {
      ownerId: uid,
      email: payload.email,
      displayName: payload.displayName,
      plan: isAdmin ? 'lifetime' : 'trial',
      trialStartedAtMs: nowMs,
      trialEndsAtMs: nowMs + TRIAL_DURATION_MS,
      licenseKey: payload.licenseKey,
      approvalStatus: payload.approvalStatus as ApprovalStatus,
      paymentNote: '',
      approvedBy: payload.approvedBy,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function requestOwnerApproval(
  user: User,
  paymentNote: string
): Promise<void> {
  await getOrCreateUserLicense(user);
  const licRef = doc(db, 'licenses', user.uid);
  const cleanNote = paymentNote.trim().slice(0, 200);
  try {
    await updateDoc(licRef, {
      plan: 'trial',
      licenseKey: '',
      approvalStatus: 'pending',
      paymentNote: cleanNote,
      approvedBy: '',
      email: String(user.email || '').slice(0, 254),
      displayName: String(user.displayName || 'Seller').slice(0, 120),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `licenses/${user.uid}`);
  }
}

export async function redeemActivationCode(
  user: User,
  rawCode: string
): Promise<{ ok: true } | { ok: false; message: string }> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (code.length < 4 || code.length > 64) {
    return { ok: false, message: 'Format kode aktivasi tidak valid.' };
  }

  const codeRef = doc(db, 'licenseCodes', code);
  const licRef = doc(db, 'licenses', user.uid);

  let codeSnap;
  try {
    codeSnap = await getDoc(codeRef);
  } catch {
    return { ok: false, message: 'Gagal memeriksa kode aktivasi. Periksa koneksi Anda.' };
  }

  if (!codeSnap.exists()) {
    return { ok: false, message: 'Kode aktivasi tidak ditemukan.' };
  }

  const codeData = codeSnap.data();
  if (codeData.used) {
    return { ok: false, message: 'Kode aktivasi ini sudah pernah digunakan.' };
  }

  // Ensure license doc exists first and preserve paymentNote for legacy docs
  const existingLic = await getOrCreateUserLicense(user);
  if (existingLic.plan === 'lifetime' && existingLic.approvalStatus === 'approved') {
    return { ok: true };
  }

  // Atomic batch write required by Firestore rules (getAfter invariant)
  try {
    const batch = writeBatch(db);
    batch.update(codeRef, {
      used: true,
      usedBy: user.uid,
      updatedAt: serverTimestamp(),
    });
    batch.update(licRef, {
      plan: 'lifetime',
      licenseKey: code,
      approvalStatus: 'approved',
      approvedBy: `${OWNER_NAME} (Kode)`,
      paymentNote: (existingLic.paymentNote || '').slice(0, 200),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return { ok: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `licenses/${user.uid}`);
  }
}

// ---- Admin Functions (Protected by Firestore rules: isAdmin()) ----

export function generateActivationCodeString(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const part = () =>
    Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `SPP-${part()}-${part()}`;
}

export async function adminCreateLicenseCode(buyerNote: string): Promise<LicenseCodeRecord> {
  const code = generateActivationCodeString();
  const ref = doc(db, 'licenseCodes', code);
  const cleanNote = buyerNote.trim().slice(0, 160);
  try {
    await setDoc(ref, {
      code,
      plan: 'lifetime',
      priceIdr: LIFETIME_PRICE_IDR,
      used: false,
      usedBy: '',
      buyerNote: cleanNote,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      code,
      plan: 'lifetime',
      priceIdr: LIFETIME_PRICE_IDR,
      used: false,
      usedBy: '',
      buyerNote: cleanNote,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `licenseCodes/${code}`);
  }
}

export async function adminListLicenseCodes(): Promise<LicenseCodeRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'licenseCodes'), where('plan', '==', 'lifetime'), limit(100))
    );
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          code: String(data.code || d.id),
          plan: 'lifetime' as const,
          priceIdr: Number(data.priceIdr || LIFETIME_PRICE_IDR),
          used: Boolean(data.used),
          usedBy: String(data.usedBy || ''),
          buyerNote: String(data.buyerNote || ''),
          createdAtMs: toMs(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'licenseCodes');
  }
}

export async function adminDeleteLicenseCode(code: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'licenseCodes', code));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `licenseCodes/${code}`);
  }
}

export async function adminListUserLicenses(): Promise<UserLicenseRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'licenses'), where('plan', 'in', ['trial', 'lifetime']), limit(100))
    );
    return snap.docs
      .map((d) => {
        const data = d.data();
        const rawStatus = String(data.approvalStatus || '');
        const approvalStatus: ApprovalStatus =
          rawStatus === 'pending' || rawStatus === 'approved' || rawStatus === 'rejected' || rawStatus === 'none'
            ? rawStatus
            : data.plan === 'lifetime'
            ? 'approved'
            : 'none';
        return {
          ownerId: String(data.ownerId || d.id),
          email: String(data.email || ''),
          displayName: String(data.displayName || 'Seller'),
          plan: data.plan === 'lifetime' ? ('lifetime' as const) : ('trial' as const),
          trialStartedAtMs: toMs(data.trialStartedAt),
          trialEndsAtMs: toMs(data.trialEndsAt),
          licenseKey: String(data.licenseKey || ''),
          approvalStatus,
          paymentNote: String(data.paymentNote || ''),
          approvedBy: String(data.approvedBy || ''),
        };
      })
      .sort((a, b) => {
        // Pending approval requests always float to the top for the owner
        if (a.approvalStatus === 'pending' && b.approvalStatus !== 'pending') return -1;
        if (b.approvalStatus === 'pending' && a.approvalStatus !== 'pending') return 1;
        return b.trialStartedAtMs - a.trialStartedAtMs;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'licenses');
  }
}

export async function adminSetUserPlan(
  targetUid: string,
  plan: LicensePlan,
  options?: {
    licenseKey?: string;
    approvalStatus?: ApprovalStatus;
    approvedBy?: string;
    paymentNote?: string;
  }
): Promise<void> {
  try {
    const isLifetime = plan === 'lifetime';
    await updateDoc(doc(db, 'licenses', targetUid), {
      plan,
      licenseKey: isLifetime ? (options?.licenseKey || 'OWNER-APPROVED').slice(0, 64) : '',
      approvalStatus: options?.approvalStatus || (isLifetime ? 'approved' : 'rejected'),
      approvedBy: isLifetime ? (options?.approvedBy || OWNER_NAME).slice(0, 120) : '',
      paymentNote: (options?.paymentNote ?? '').slice(0, 200),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `licenses/${targetUid}`);
  }
}
