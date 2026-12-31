import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  ADMIN_EMAIL,
  ApprovalStatus,
  getOrCreateUserLicense,
  LicensePlan,
  OWNER_NAME,
  redeemActivationCode,
  requestOwnerApproval,
  TRIAL_DURATION_MS,
} from '../lib/license';
import { useAuth } from './useAuth';
import { useAppStore } from './useAppStore';

const GUEST_TRIAL_KEY = 'sellerprofit_pro_guest_trial_start_v1';

interface LicenseContextValue {
  plan: LicensePlan;
  approvalStatus: ApprovalStatus;
  paymentNote: string;
  approvedBy: string;
  isAdmin: boolean;
  isLifetime: boolean;
  isExpired: boolean;
  loading: boolean;
  trialStartedAtMs: number;
  trialEndsAtMs: number;
  remainingMs: number;
  formattedRemaining: string;
  upgradeModalOpen: boolean;
  openUpgradeModal: () => void;
  closeUpgradeModal: () => void;
  redeemCode: (code: string) => Promise<{ ok: boolean; message: string }>;
  submitApprovalRequest: (note: string) => Promise<{ ok: boolean; message: string }>;
  refreshLicense: () => Promise<void>;
}

const LicenseContext = createContext<LicenseContextValue | null>(null);

function getOrInitGuestTrialStart(): number {
  try {
    const raw = localStorage.getItem(GUEST_TRIAL_KEY);
    if (raw) {
      const parsed = parseInt(raw, 10);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
    const now = Date.now();
    localStorage.setItem(GUEST_TRIAL_KEY, String(now));
    return now;
  } catch {
    return Date.now();
  }
}

function saveTrialFloor(uid: string, ms: number): void {
  try {
    const key = `sellerprofit_pro_trial_floor_${uid}`;
    const existing = Number(localStorage.getItem(key) || '0');
    if (!existing || ms < existing) {
      localStorage.setItem(key, String(ms));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function getTrialFloor(uid: string): number {
  try {
    const key = `sellerprofit_pro_trial_floor_${uid}`;
    const saved = Number(localStorage.getItem(key) || '0');
    const guest = getOrInitGuestTrialStart();
    if (saved > 0) return Math.min(saved, guest);
    return guest;
  } catch {
    return getOrInitGuestTrialStart();
  }
}

function formatCountdown(ms: number): string {
  if (ms <= 0) return '0j 00m 00d';
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${h}j ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}d`;
}

export function LicenseProvider({ children }: { children: React.ReactNode }) {
  const { user, authReady } = useAuth();
  const { notify } = useAppStore();

  const [plan, setPlan] = useState<LicensePlan>('trial');
  const [approvalStatus, setApprovalStatus] = useState<ApprovalStatus>('none');
  const [paymentNote, setPaymentNote] = useState('');
  const [approvedBy, setApprovedBy] = useState('');
  const [trialStartedAtMs, setTrialStartedAtMs] = useState<number>(() => getOrInitGuestTrialStart());
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);

  const isAdmin = Boolean(user && user.emailVerified && user.email === ADMIN_EMAIL);

  const loadLicense = useCallback(async () => {
    if (!authReady) return;
    setLoading(true);
    try {
      if (!user) {
        const guestStart = getOrInitGuestTrialStart();
        setTrialStartedAtMs(guestStart);
        setPlan('trial');
        setApprovalStatus('none');
        setPaymentNote('');
        setApprovedBy('');
      } else if (user.emailVerified && user.email === ADMIN_EMAIL) {
        setPlan('lifetime');
        setApprovalStatus('approved');
        setApprovedBy(OWNER_NAME);
        setTrialStartedAtMs(Date.now());
        // Still ensure owner doc exists in Firestore for listing visibility
        void getOrCreateUserLicense(user).catch(() => {});
      } else {
        const record = await getOrCreateUserLicense(user);
        saveTrialFloor(user.uid, record.trialStartedAtMs);
        // Only grant permanent access if BOTH plan === 'lifetime' AND owner approved
        const approvedLifetime = record.plan === 'lifetime' && record.approvalStatus === 'approved';
        setPlan(approvedLifetime ? 'lifetime' : 'trial');
        setApprovalStatus(record.approvalStatus);
        setPaymentNote(record.paymentNote);
        setApprovedBy(record.approvedBy);
        // Compute strictly from server-locked trialStartedAt + 5h
        setTrialStartedAtMs(record.trialStartedAtMs);
      }
    } catch {
      // Never grant permanent access or reset trial when offline/unverified
      setPlan('trial');
      setApprovalStatus('none');
      setApprovedBy('');
      setTrialStartedAtMs(user ? getTrialFloor(user.uid) : getOrInitGuestTrialStart());
    } finally {
      setLoading(false);
    }
  }, [authReady, user]);

  useEffect(() => {
    void loadLicense();
  }, [loadLicense]);

  // 1-second live countdown ticker while on trial
  useEffect(() => {
    if (plan === 'lifetime' || isAdmin) return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [plan, isAdmin]);

  const trialEndsAtMs = trialStartedAtMs + TRIAL_DURATION_MS;
  const isLifetime = isAdmin || (plan === 'lifetime' && approvalStatus === 'approved');
  const remainingMs = isLifetime ? TRIAL_DURATION_MS : Math.max(0, trialEndsAtMs - nowMs);
  const isExpired = !loading && !isLifetime && remainingMs <= 0;

  const submitApprovalRequest = useCallback(
    async (note: string): Promise<{ ok: boolean; message: string }> => {
      if (!user) {
        return {
          ok: false,
          message: 'Silakan masuk dengan akun Google terlebih dahulu sebelum mengajukan persetujuan.',
        };
      }
      try {
        await requestOwnerApproval(user, note);
        setApprovalStatus('pending');
        setPaymentNote(note.trim().slice(0, 200));
        setApprovedBy('');
        notify('Pengajuan terkirim. Menunggu persetujuan owner Yusuf Muntoha.');
        return {
          ok: true,
          message: 'Pengajuan berhasil dikirim. Akses permanen aktif setelah disetujui oleh Yusuf Muntoha.',
        };
      } catch {
        return {
          ok: false,
          message: 'Gagal mengirim pengajuan. Periksa koneksi internet Anda lalu coba lagi.',
        };
      }
    },
    [user, notify]
  );

  const redeemCode = useCallback(
    async (rawCode: string): Promise<{ ok: boolean; message: string }> => {
      if (!user) {
        return {
          ok: false,
          message: 'Silakan masuk dengan akun Google terlebih dahulu untuk mengaktifkan kode dari owner.',
        };
      }
      const res = await redeemActivationCode(user, rawCode);
      if (res.ok) {
        setPlan('lifetime');
        setApprovalStatus('approved');
        setApprovedBy(`${OWNER_NAME} (Kode)`);
        setUpgradeModalOpen(false);
        notify('Selamat! Akses permanen yang disetujui owner telah aktif selamanya.');
        return { ok: true, message: 'Lisensi permanen berhasil diaktifkan.' };
      }
      return { ok: false, message: res.message };
    },
    [user, notify]
  );

  return (
    <LicenseContext.Provider
      value={{
        plan: isLifetime ? 'lifetime' : 'trial',
        approvalStatus: isAdmin ? 'approved' : approvalStatus,
        paymentNote,
        approvedBy: isAdmin ? OWNER_NAME : approvedBy,
        isAdmin,
        isLifetime,
        isExpired,
        loading,
        trialStartedAtMs,
        trialEndsAtMs,
        remainingMs,
        formattedRemaining: formatCountdown(remainingMs),
        upgradeModalOpen,
        openUpgradeModal: () => setUpgradeModalOpen(true),
        closeUpgradeModal: () => setUpgradeModalOpen(false),
        redeemCode,
        submitApprovalRequest,
        refreshLicense: loadLicense,
      }}
    >
      {children}
    </LicenseContext.Provider>
  );
}

export function useLicense(): LicenseContextValue {
  const ctx = useContext(LicenseContext);
  if (!ctx) throw new Error('useLicense harus digunakan di dalam LicenseProvider');
  return ctx;
}
