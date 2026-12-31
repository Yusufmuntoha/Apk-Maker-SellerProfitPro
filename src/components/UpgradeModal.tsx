import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  Copy,
  Download,
  KeyRound,
  Landmark,
  Lock,
  LogIn,
  MessageCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useLicense } from '../store/useLicense';
import { useAuth } from '../store/useAuth';
import { useAppStore } from '../store/useAppStore';
import {
  LIFETIME_PRICE_IDR,
  OWNER_BANK_ACCOUNT,
  OWNER_BANK_NAME,
  OWNER_NAME,
  OWNER_WA_DISPLAY,
  OWNER_WA_NUMBER,
  TRIAL_DURATION_HOURS,
} from '../lib/license';
import { downloadJSON, todayISO } from '../utils/format';

export function UpgradeModal({
  locked = false,
  onOpenLogin,
}: {
  locked?: boolean;
  onOpenLogin?: (mode: 'buyer' | 'owner') => void;
}) {
  const {
    isLifetime,
    isExpired,
    approvalStatus,
    paymentNote: savedPaymentNote,
    formattedRemaining,
    upgradeModalOpen,
    closeUpgradeModal,
    redeemCode,
    submitApprovalRequest,
    refreshLicense,
  } = useLicense();
  const { user, isSigningIn, signInWithGoogle } = useAuth();
  const { state, notify } = useAppStore();

  const [codeInput, setCodeInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [submittingCode, setSubmittingCode] = useState(false);
  const [submittingApproval, setSubmittingApproval] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [approvalMsg, setApprovalMsg] = useState('');
  const [copiedRek, setCopiedRek] = useState(false);

  const isVisible = locked ? isExpired : upgradeModalOpen && !isLifetime;
  if (!isVisible) return null;

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!codeInput.trim()) {
      setErrorMsg('Masukkan kode aktivasi dari owner.');
      return;
    }
    setSubmittingCode(true);
    try {
      const res = await redeemCode(codeInput);
      if (!res.ok) {
        setErrorMsg(res.message);
      } else {
        setCodeInput('');
      }
    } catch {
      setErrorMsg('Gagal mengaktifkan kode. Silakan muat ulang halaman dan coba lagi.');
    } finally {
      setSubmittingCode(false);
    }
  };

  const handleRequestApproval = async (e: React.FormEvent) => {
    e.preventDefault();
    setApprovalMsg('');
    setSubmittingApproval(true);
    try {
      const res = await submitApprovalRequest(noteInput);
      if (!res.ok) {
        setApprovalMsg(res.message);
      } else {
        setNoteInput('');
      }
    } finally {
      setSubmittingApproval(false);
    }
  };

  const handleRefreshStatus = async () => {
    setCheckingStatus(true);
    try {
      await refreshLicense();
      notify('Status persetujuan telah diperbarui.', 'info');
    } finally {
      setCheckingStatus(false);
    }
  };

  const handleBackupLocal = () => {
    downloadJSON(`sellerprofit_backup_${todayISO()}.json`, state);
    notify('Backup JSON data Anda berhasil diunduh.');
  };

  const handleCopyAccount = async () => {
    try {
      await navigator.clipboard.writeText(OWNER_BANK_ACCOUNT);
      setCopiedRek(true);
      notify(`Nomor rekening ${OWNER_BANK_NAME} berhasil disalin.`, 'info');
      window.setTimeout(() => setCopiedRek(false), 2000);
    } catch {
      notify('Gagal menyalin nomor rekening.', 'error');
    }
  };

  const waMessage = encodeURIComponent(
    `Halo Pak ${OWNER_NAME}, saya ingin konfirmasi pembelian & meminta persetujuan akses permanen SELLERPROFIT PRO seharga Rp ${LIFETIME_PRICE_IDR.toLocaleString('id-ID')}.\n` +
      `Tujuan Transfer: ${OWNER_BANK_NAME} ${OWNER_BANK_ACCOUNT} a.n. ${OWNER_NAME}\n` +
      (user?.email ? `Email akun: ${user.email}\n` : '') +
      (savedPaymentNote || noteInput ? `Catatan transfer: ${savedPaymentNote || noteInput}\n` : '') +
      `Mohon persetujuan akses permanen untuk akun saya. Terima kasih!`
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-sm p-4 overflow-y-auto no-print">
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden my-6">
        <div className="bg-slate-900 px-6 py-5 text-white flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-300">
              {locked ? <Lock className="w-3.5 h-3.5 text-amber-400" /> : <Clock className="w-3.5 h-3.5 text-emerald-400" />}
              <span>
                {locked
                  ? `Masa Trial ${TRIAL_DURATION_HOURS} Jam Telah Berakhir`
                  : `Sisa Trial Gratis: ${formattedRemaining}`}
              </span>
            </div>
            <h2 className="mt-1.5 text-lg font-bold tracking-tight">
              Akses Permanen SELLERPROFIT PRO
            </h2>
          </div>
          {!locked && (
            <button
              onClick={closeUpgradeModal}
              className="text-slate-400 hover:text-white cursor-pointer"
              aria-label="Tutup"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="p-6 space-y-5">
          {/* Price & Payment Info Box */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-emerald-800">Paket Lifetime (Sekali Bayar)</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                  Rp {LIFETIME_PRICE_IDR.toLocaleString('id-ID')}
                </div>
                <div className="text-[11px] text-slate-600 mt-0.5">
                  Hanya aktif setelah disetujui oleh owner <span className="font-semibold text-slate-800">{OWNER_NAME}</span>.
                </div>
              </div>
              <a
                href={`https://wa.me/${OWNER_WA_NUMBER}?text=${waMessage}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                Konfirmasi WhatsApp
              </a>
            </div>

            <div className="rounded-lg border border-emerald-200/80 bg-white px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
              <div className="flex items-start gap-2.5 min-w-0">
                <Landmark className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900">
                    {OWNER_BANK_NAME} · a.n. {OWNER_NAME}
                  </div>
                  <div className="font-mono text-sm font-bold tracking-wide text-slate-900 tabular-nums mt-0.5">
                    {OWNER_BANK_ACCOUNT}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    WhatsApp Persetujuan:{' '}
                    <span className="font-mono font-medium text-slate-700">{OWNER_WA_DISPLAY}</span> a.n. {OWNER_NAME}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyAccount()}
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-center"
              >
                {copiedRek ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedRek ? 'Tersalin' : 'Salin Rekening'}
              </button>
            </div>
          </div>

          {/* Mandatory Owner Approval Section */}
          <div className="border-t border-slate-200 pt-4 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <ShieldCheck className="w-3.5 h-3.5 text-slate-600" />
              Konfirmasi & Persetujuan Owner
            </div>

            {!user ? (
              <div className="space-y-2.5">
                <p className="text-xs text-slate-500">
                  Masuk dengan akun Google terlebih dahulu agar owner <span className="font-medium text-slate-700">{OWNER_NAME}</span> dapat memverifikasi dan menyetujui akses permanen ke akun Anda.
                </p>
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  disabled={isSigningIn}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer disabled:opacity-60"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  {isSigningIn ? 'Membuka login Google...' : 'Masuk dengan Google'}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {approvalStatus === 'pending' ? (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        Menunggu Persetujuan Owner
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleRefreshStatus()}
                        disabled={checkingStatus}
                        className="inline-flex items-center gap-1 text-[11px] font-medium underline cursor-pointer disabled:opacity-60"
                      >
                        <RefreshCw className={`w-3 h-3 ${checkingStatus ? 'animate-spin' : ''}`} />
                        Cek Status
                      </button>
                    </div>
                    <p className="text-[11px] text-amber-800">
                      Akun belum memiliki akses permanen hingga pembayaran dikonfirmasi dan disetujui oleh <span className="font-semibold">{OWNER_NAME}</span> via WhatsApp <span className="font-mono">{OWNER_WA_DISPLAY}</span>.
                    </p>
                    {savedPaymentNote && (
                      <div className="text-[11px] text-amber-900/90">
                        Catatan Anda: <span className="font-medium">{savedPaymentNote}</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <form onSubmit={handleRequestApproval} className="space-y-2">
                    {approvalStatus === 'rejected' && (
                      <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-800 flex items-start gap-2">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>
                          Pengajuan sebelumnya belum disetujui. Pastikan pembayaran sudah masuk ke {OWNER_BANK_NAME} {OWNER_BANK_ACCOUNT} lalu konfirmasi via WhatsApp {OWNER_WA_DISPLAY}.
                        </span>
                      </div>
                    )}
                    <div className="text-[11px] text-slate-500">
                      Sudah transfer Rp 79.000? Kirim pengajuan agar akun Anda muncul di daftar persetujuan owner:
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={noteInput}
                        onChange={(e) => setNoteInput(e.target.value)}
                        maxLength={200}
                        placeholder="Nama pengirim / no. WA Anda"
                        className="flex-1 min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-900"
                      />
                      <button
                        type="submit"
                        disabled={submittingApproval}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {submittingApproval ? 'Mengirim...' : 'Ajukan Persetujuan'}
                      </button>
                    </div>
                    {approvalMsg && <div className="text-xs text-rose-700">{approvalMsg}</div>}
                  </form>
                )}

                {/* Redeem Owner-Issued Activation Code */}
                <form onSubmit={handleRedeem} className="border-t border-slate-100 pt-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                    <KeyRound className="w-3.5 h-3.5 text-slate-500" />
                    Atau masukkan kode aktivasi resmi dari {OWNER_NAME}:
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={codeInput}
                      onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                      placeholder="Contoh: SPP-ABCD-1234"
                      className="flex-1 min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono uppercase tracking-wide text-slate-900 outline-none focus:border-slate-900"
                    />
                    <button
                      type="submit"
                      disabled={submittingCode}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                    >
                      {submittingCode ? 'Memeriksa...' : 'Aktifkan'}
                    </button>
                  </div>
                  {errorMsg && <div className="text-xs text-rose-700">{errorMsg}</div>}
                  <div className="text-[11px] text-slate-400">
                    Akun aktif: {user.email}
                  </div>
                </form>
              </div>
            )}
          </div>

          <div className="border-t border-slate-100 pt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleBackupLocal}
                className="inline-flex items-center gap-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Backup Data
              </button>
              {onOpenLogin && !user && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (!locked) closeUpgradeModal();
                      onOpenLogin('buyer');
                    }}
                    className="text-emerald-700 hover:underline font-medium cursor-pointer"
                  >
                    Login Pembeli
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!locked) closeUpgradeModal();
                      onOpenLogin('owner');
                    }}
                    className="text-slate-700 hover:underline font-medium cursor-pointer"
                  >
                    Login Owner
                  </button>
                </>
              )}
            </div>
            {!locked && (
              <button
                type="button"
                onClick={closeUpgradeModal}
                className="text-slate-500 hover:text-slate-900 font-medium cursor-pointer"
              >
                Lanjutkan Trial
              </button>
            )}
          </div>
          <div className="text-center text-[10px] text-slate-400">
            © {new Date().getFullYear()} SELLERPROFIT PRO · Aplikasi ini dibuat oleh Witwitan Official Grup
          </div>
        </div>
      </div>
    </div>
  );
}
