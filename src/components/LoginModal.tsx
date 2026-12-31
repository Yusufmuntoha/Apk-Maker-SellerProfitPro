import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CloudDownload,
  CloudUpload,
  Crown,
  LogOut,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../store/useAuth';
import { useAppStore } from '../store/useAppStore';
import { useLicense } from '../store/useLicense';
import {
  ADMIN_EMAIL,
  getOrCreateUserLicense,
  OWNER_NAME,
  OWNER_WA_DISPLAY,
} from '../lib/license';

export type LoginMode = 'buyer' | 'owner';

interface LoginModalProps {
  open: boolean;
  initialMode?: LoginMode;
  onClose: () => void;
  onOwnerAuthenticated?: () => void;
}

function GoogleIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
      />
    </svg>
  );
}

export function LoginModal({
  open,
  initialMode = 'buyer',
  onClose,
  onOwnerAuthenticated,
}: LoginModalProps) {
  const { user, isSigningIn, isSyncing, lastSyncedAt, signInWithGoogle, signOutUser, pushToCloud, pullFromCloud } =
    useAuth();
  const { confirm, notify } = useAppStore();
  const { isAdmin, isLifetime, approvalStatus, approvedBy, refreshLicense, openUpgradeModal } = useLicense();

  const [mode, setMode] = useState<LoginMode>(initialMode);
  const [verifying, setVerifying] = useState(false);
  const [portalError, setPortalError] = useState('');

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setPortalError('');
    }
  }, [open, initialMode]);

  if (!open) return null;

  const handleOwnerLogin = async () => {
    setPortalError('');
    setVerifying(true);
    try {
      const signedInUser = await signInWithGoogle();
      if (!signedInUser) return;
      if (!signedInUser.emailVerified || signedInUser.email !== ADMIN_EMAIL) {
        await signOutUser(true);
        setPortalError(
          `Akses ditolak. Portal ini khusus untuk akun Owner terverifikasi (${OWNER_NAME}). Akun ${signedInUser.email || ''} bukan akun owner.`
        );
        return;
      }
      await refreshLicense();
      notify(`Selamat datang, Owner ${OWNER_NAME}. Membuka Panel Persetujuan.`);
      onOwnerAuthenticated?.();
      onClose();
    } finally {
      setVerifying(false);
    }
  };

  const handleBuyerLogin = async () => {
    setPortalError('');
    setVerifying(true);
    try {
      const signedInUser = await signInWithGoogle();
      if (!signedInUser) return;
      const record = await getOrCreateUserLicense(signedInUser);
      await refreshLicense();

      if (signedInUser.emailVerified && signedInUser.email === ADMIN_EMAIL) {
        notify(`Masuk sebagai Owner ${OWNER_NAME} (Akses Permanen).`);
        onClose();
        return;
      }

      if (record.plan === 'lifetime' && record.approvalStatus === 'approved') {
        notify('Akses permanen Anda terverifikasi. Selamat menggunakan SELLERPROFIT PRO.');
        onClose();
        return;
      }

      if (record.approvalStatus === 'pending') {
        setPortalError(
          `Akun ${signedInUser.email} masih menunggu persetujuan Owner ${OWNER_NAME} (WhatsApp ${OWNER_WA_DISPLAY}). Akses permanen belum aktif.`
        );
      } else if (record.approvalStatus === 'rejected') {
        setPortalError(
          `Pengajuan akun ${signedInUser.email} belum disetujui. Pastikan pembayaran Rp 79.000 sudah dikonfirmasi via WhatsApp ${OWNER_WA_DISPLAY}.`
        );
      } else {
        setPortalError(
          `Akun ${signedInUser.email} belum terdaftar sebagai pembeli yang disetujui Owner ${OWNER_NAME}. Silakan konfirmasi pembayaran terlebih dahulu.`
        );
      }
    } catch {
      setPortalError('Gagal memverifikasi status lisensi. Periksa koneksi internet Anda lalu coba lagi.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 overflow-y-auto no-print">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden my-6">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-slate-900 text-white">
          <div className="flex items-center gap-2 min-w-0">
            {user ? (
              isAdmin ? (
                <Crown className="w-4 h-4 text-amber-400 shrink-0" />
              ) : (
                <UserCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              )
            ) : mode === 'owner' ? (
              <Crown className="w-4 h-4 text-amber-400 shrink-0" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <h3 className="text-sm font-semibold truncate">
              {user
                ? isAdmin
                  ? `Akun Owner — ${OWNER_NAME}`
                  : isLifetime
                  ? 'Akun Pembeli Terverifikasi'
                  : 'Status Akun Pengguna'
                : mode === 'owner'
                ? 'Login Khusus Owner'
                : 'Login Khusus Pembeli Permanen'}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white cursor-pointer"
            aria-label="Tutup dialog akun"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6">
          {!user ? (
            <div className="space-y-5">
              {/* Two Distinct Verified Login Portals */}
              <div className="grid grid-cols-2 rounded-lg bg-slate-100 p-1 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('buyer');
                    setPortalError('');
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-md py-2 px-2 text-xs font-medium transition-colors cursor-pointer ${
                    mode === 'buyer'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Login Pembeli</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('owner');
                    setPortalError('');
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-md py-2 px-2 text-xs font-medium transition-colors cursor-pointer ${
                    mode === 'owner'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Crown className="w-3.5 h-3.5 shrink-0" />
                  <span>Login Owner</span>
                </button>
              </div>

              {mode === 'buyer' ? (
                <div className="space-y-4">
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-950 space-y-1">
                    <div className="font-semibold">Portal Pembeli Terverifikasi (Rp 79.000)</div>
                    <p className="text-emerald-900/90 leading-relaxed">
                      Khusus akun Google yang sudah membeli paket dan telah disetujui oleh Owner <span className="font-semibold">{OWNER_NAME}</span> (WhatsApp <span className="font-mono">{OWNER_WA_DISPLAY}</span>). Akun yang belum disetujui tidak akan mendapat akses permanen.
                    </p>
                  </div>

                  {portalError && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{portalError}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleBuyerLogin()}
                    disabled={isSigningIn || verifying}
                    className="w-full inline-flex items-center justify-center gap-2.5 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <GoogleIcon />
                    {isSigningIn || verifying
                      ? 'Memverifikasi Akun Pembeli...'
                      : 'Masuk sebagai Pembeli (Google)'}
                  </button>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        openUpgradeModal();
                      }}
                      className="text-emerald-700 hover:underline font-medium cursor-pointer"
                    >
                      Belum beli / ajukan persetujuan
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Lanjut Trial
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-950 space-y-1">
                    <div className="font-semibold">Portal Khusus Owner — {OWNER_NAME}</div>
                    <p className="text-amber-900/90 leading-relaxed">
                      Hanya akun Google terverifikasi milik owner yang dapat masuk di sini untuk memverifikasi pembayaran pembeli, menyetujui/mencabut akses permanen, dan menerbitkan kode aktivasi.
                    </p>
                  </div>

                  {portalError && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{portalError}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleOwnerLogin()}
                    disabled={isSigningIn || verifying}
                    className="w-full inline-flex items-center justify-center gap-2.5 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <GoogleIcon />
                    {isSigningIn || verifying
                      ? 'Memverifikasi Otoritas Owner...'
                      : 'Masuk sebagai Owner (Google)'}
                  </button>

                  <div className="text-center text-[11px] text-slate-400">
                    Akses selain akun owner akan otomatis ditolak & dikeluarkan.
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Authenticated Account Header */}
              <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Foto Profil'}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-full object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-slate-900 text-white flex items-center justify-center font-semibold text-sm shrink-0">
                    {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-slate-900 truncate">
                    {user.displayName || 'Pengguna Google'}
                  </div>
                  <div className="text-xs text-slate-500 truncate">{user.email}</div>
                  <div
                    className={`text-[11px] font-medium mt-0.5 ${
                      isAdmin || isLifetime
                        ? 'text-emerald-700'
                        : approvalStatus === 'pending'
                        ? 'text-amber-700'
                        : 'text-rose-700'
                    }`}
                  >
                    {isAdmin
                      ? `Owner Terverifikasi (${OWNER_NAME})`
                      : isLifetime
                      ? `Pembeli Permanen · Disetujui oleh ${approvedBy || OWNER_NAME}`
                      : approvalStatus === 'pending'
                      ? 'Menunggu Persetujuan Owner'
                      : approvalStatus === 'rejected'
                      ? 'Ditolak / Belum Terverifikasi Bayar'
                      : 'Belum Disetujui Permanen (Mode Trial)'}
                  </div>
                </div>
              </div>

              {/* Role-Specific Primary Action */}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    onOwnerAuthenticated?.();
                    onClose();
                  }}
                  className="w-full inline-flex items-center justify-between gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Crown className="w-4 h-4 shrink-0" />
                    Buka Panel Verifikasi Pembeli
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              )}

              {!isAdmin && !isLifetime && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-2">
                  <div>
                    {portalError ||
                      `Akun ini belum disetujui sebagai pembeli permanen oleh Owner ${OWNER_NAME}.`}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      openUpgradeModal();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-slate-800 cursor-pointer"
                  >
                    Konfirmasi Pembayaran / Ajukan Persetujuan
                  </button>
                </div>
              )}

              {/* Cloud Sync Actions */}
              <div className="space-y-2.5">
                {lastSyncedAt && (
                  <div className="text-[11px] text-emerald-700">
                    Sinkronisasi cloud terakhir: {lastSyncedAt}
                  </div>
                )}
                <button
                  onClick={pushToCloud}
                  disabled={isSyncing}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <CloudUpload className="w-4 h-4" />
                  {isSyncing ? 'Menyimpan...' : 'Simpan Data Lokal ke Cloud'}
                </button>

                <button
                  onClick={() =>
                    confirm({
                      title: 'Muat Data dari Cloud?',
                      message: 'Data lokal saat ini akan diganti dengan backup terakhir yang tersimpan di akun cloud Anda.',
                      confirmLabel: 'Muat Data',
                      onConfirm: () => {
                        void pullFromCloud();
                      },
                    })
                  }
                  disabled={isSyncing}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <CloudDownload className="w-4 h-4" />
                  Muat Backup dari Cloud
                </button>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                <button
                  onClick={async () => {
                    await signOutUser();
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700 hover:text-rose-800 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Keluar dari Akun
                </button>
                <button
                  onClick={onClose}
                  className="rounded-lg bg-slate-100 px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200 cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          )}
        </div>
        <div className="px-6 py-2.5 border-t border-slate-100 bg-slate-50 text-center text-[10px] text-slate-400">
          © {new Date().getFullYear()} SELLERPROFIT PRO · Aplikasi ini dibuat oleh Witwitan Official Grup
        </div>
      </div>
    </div>
  );
}
