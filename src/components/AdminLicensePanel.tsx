import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, KeyRound, Plus, RefreshCw, ShieldAlert, Trash2, Users, XCircle } from 'lucide-react';
import {
  ADMIN_EMAIL,
  adminCreateLicenseCode,
  adminDeleteLicenseCode,
  adminListLicenseCodes,
  adminListUserLicenses,
  adminSetUserPlan,
  LicenseCodeRecord,
  LIFETIME_PRICE_IDR,
  OWNER_NAME,
  OWNER_WA_DISPLAY,
  UserLicenseRecord,
} from '../lib/license';
import { useAppStore } from '../store/useAppStore';
import { useLicense } from '../store/useLicense';
import { SectionCard } from './ui/Primitives';

export function AdminLicensePanel() {
  const { isAdmin } = useLicense();
  const { notify, confirm } = useAppStore();

  const [codes, setCodes] = useState<LicenseCodeRecord[]>([]);
  const [users, setUsers] = useState<UserLicenseRecord[]>([]);
  const [buyerNote, setBuyerNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedCode, setCopiedCode] = useState('');

  const loadAll = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const [cList, uList] = await Promise.all([
        adminListLicenseCodes(),
        adminListUserLicenses(),
      ]);
      setCodes(cList);
      setUsers(uList);
    } catch {
      notify('Gagal memuat daftar lisensi.', 'error');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, notify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  if (!isAdmin) return null;

  const pendingCount = users.filter((u) => u.plan !== 'lifetime' && u.approvalStatus === 'pending').length;

  const handleGenerate = async () => {
    try {
      const created = await adminCreateLicenseCode(buyerNote);
      setCodes((prev) => [created, ...prev]);
      setBuyerNote('');
      notify(`Kode aktivasi ${created.code} berhasil dibuat.`);
    } catch {
      notify('Gagal membuat kode aktivasi.', 'error');
    }
  };

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      notify(`Kode ${code} disalin ke clipboard.`, 'info');
      window.setTimeout(() => setCopiedCode(''), 2000);
    } catch {
      notify('Gagal menyalin kode.', 'error');
    }
  };

  const handleApprove = async (u: UserLicenseRecord) => {
    try {
      await adminSetUserPlan(u.ownerId, 'lifetime', {
        licenseKey: 'OWNER-APPROVED',
        approvalStatus: 'approved',
        approvedBy: OWNER_NAME,
        paymentNote: u.paymentNote || '',
      });
      setUsers((prev) =>
        prev.map((item) =>
          item.ownerId === u.ownerId
            ? {
                ...item,
                plan: 'lifetime',
                licenseKey: 'OWNER-APPROVED',
                approvalStatus: 'approved',
                approvedBy: OWNER_NAME,
              }
            : item
        )
      );
      notify(`Akses permanen untuk ${u.email || u.displayName} telah disetujui oleh ${OWNER_NAME}.`);
    } catch {
      notify('Gagal menyetujui akun.', 'error');
    }
  };

  const handleRejectOrRevoke = (u: UserLicenseRecord, isRevoke: boolean) => {
    confirm({
      title: isRevoke ? 'Cabut Akses Permanen?' : 'Tolak Pengajuan?',
      message: isRevoke
        ? `Akses permanen akun ${u.email || u.displayName} akan dicabut kembali ke status trial/belum disetujui.`
        : `Pengajuan akses permanen untuk ${u.email || u.displayName} akan ditandai ditolak.`,
      confirmLabel: isRevoke ? 'Ya, Cabut Akses' : 'Tolak',
      danger: true,
      onConfirm: () => {
        void adminSetUserPlan(u.ownerId, 'trial', {
          licenseKey: '',
          approvalStatus: 'rejected',
          approvedBy: '',
          paymentNote: u.paymentNote || '',
        })
          .then(() => {
            setUsers((prev) =>
              prev.map((item) =>
                item.ownerId === u.ownerId
                  ? {
                      ...item,
                      plan: 'trial',
                      licenseKey: '',
                      approvalStatus: 'rejected',
                      approvedBy: '',
                    }
                  : item
              )
            );
            notify(
              isRevoke
                ? `Akses permanen ${u.email || u.displayName} telah dicabut.`
                : `Pengajuan ${u.email || u.displayName} ditolak.`,
              'info'
            );
          })
          .catch(() => notify('Gagal memperbarui status akun.', 'error'));
      },
    });
  };

  const statusLabel = (u: UserLicenseRecord) => {
    if (u.plan === 'lifetime' && u.approvalStatus === 'approved') {
      return { text: `Permanen · Disetujui`, cls: 'text-emerald-700' };
    }
    if (u.approvalStatus === 'pending') {
      return { text: 'Menunggu Persetujuan', cls: 'text-amber-700 font-semibold' };
    }
    if (u.approvalStatus === 'rejected') {
      return { text: 'Ditolak / Belum Bayar', cls: 'text-rose-700' };
    }
    return { text: 'Trial 3 Jam', cls: 'text-slate-600' };
  };

  return (
    <SectionCard
      title={`Panel Persetujuan Owner — ${OWNER_NAME}`}
      subtitle={`Akses permanen (Rp ${LIFETIME_PRICE_IDR.toLocaleString('id-ID')}) hanya aktif setelah Anda setujui setelah konfirmasi WhatsApp ${OWNER_WA_DISPLAY}.`}
      right={
        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Muat Ulang
        </button>
      }
    >
      <div className="space-y-6">
        {pendingCount > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 text-amber-700" />
            <span>
              Ada <span className="font-semibold tabular-nums">{pendingCount}</span> akun menunggu persetujuan akses permanen. Pastikan transfer Rp 79.000 sudah masuk sebelum menekan <span className="font-semibold">Setujui Permanen</span>.
            </span>
          </div>
        )}

        {/* User Licenses List */}
        <div className="space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
            <Users className="w-3.5 h-3.5" />
            Daftar Akun & Persetujuan Pembeli ({users.length})
          </div>
          {users.length === 0 ? (
            <div className="text-xs text-slate-500">Belum ada pengguna yang login selain akun Anda.</div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs text-left border-collapse min-w-[660px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                    <th className="py-2 px-3">Pengguna</th>
                    <th className="py-2 px-3">Catatan Transfer</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3 text-right">Keputusan Owner</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => {
                    const st = statusLabel(u);
                    const isOwnerAccount = u.email === ADMIN_EMAIL;
                    return (
                      <tr key={u.ownerId} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-slate-900">{u.displayName}</div>
                          <div className="text-[11px] text-slate-500">{u.email || u.ownerId}</div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 max-w-[180px] truncate" title={u.paymentNote}>
                          {u.paymentNote || '-'}
                        </td>
                        <td className={`py-2.5 px-3 font-medium ${st.cls}`}>
                          <div>{st.text}</div>
                          {u.approvedBy && (
                            <div className="text-[10px] text-slate-400 font-normal">oleh {u.approvedBy}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          {isOwnerAccount ? (
                            <span className="text-[11px] text-slate-400">Akun Owner</span>
                          ) : u.plan !== 'lifetime' ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleApprove(u)}
                                className="rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-700 cursor-pointer"
                              >
                                Setujui Permanen
                              </button>
                              {u.approvalStatus === 'pending' && (
                                <button
                                  type="button"
                                  onClick={() => handleRejectOrRevoke(u, false)}
                                  className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100 cursor-pointer"
                                >
                                  <XCircle className="w-3 h-3" />
                                  Tolak
                                </button>
                              )}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleRejectOrRevoke(u, true)}
                              className="rounded-md border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                            >
                              Cabut Akses
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Create One-Time Activation Code (Owner Only) */}
        <div className="space-y-3 border-t border-slate-200 pt-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
            <KeyRound className="w-3.5 h-3.5" />
            Buat Kode Aktivasi Sekali Pakai (Khusus Pembeli Terverifikasi)
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={buyerNote}
              onChange={(e) => setBuyerNote(e.target.value)}
              placeholder="Catatan pembeli (misal: Budi - Sudah TF Mandiri)"
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-900"
            />
            <button
              type="button"
              onClick={() => void handleGenerate()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Buat Kode Baru
            </button>
          </div>

          {codes.length > 0 && (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs text-left border-collapse min-w-[560px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                    <th className="py-2 px-3">Kode</th>
                    <th className="py-2 px-3">Catatan Pembeli</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {codes.map((c) => (
                    <tr key={c.code} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-mono font-semibold text-slate-900">{c.code}</td>
                      <td className="py-2 px-3 text-slate-600">{c.buyerNote || '-'}</td>
                      <td className={`py-2 px-3 font-medium ${c.used ? 'text-slate-500' : 'text-emerald-700'}`}>
                        {c.used ? 'Sudah dipakai' : 'Tersedia'}
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => void handleCopy(c.code)}
                          className="text-slate-500 hover:text-slate-900 p-1 cursor-pointer"
                          title="Salin kode"
                        >
                          {copiedCode === c.code ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            confirm({
                              title: 'Hapus Kode?',
                              message: `Kode ${c.code} akan dihapus permanen.`,
                              confirmLabel: 'Hapus',
                              danger: true,
                              onConfirm: () => {
                                void adminDeleteLicenseCode(c.code).then(() => {
                                  setCodes((prev) => prev.filter((item) => item.code !== c.code));
                                  notify('Kode aktivasi dihapus.', 'info');
                                });
                              },
                            })
                          }
                          className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                          title="Hapus kode"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </SectionCard>
  );
}
