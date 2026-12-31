import React, { useRef, useState } from 'react';
import {
  Check,
  Clock,
  CloudDownload,
  CloudUpload,
  Download,
  Eye,
  KeyRound,
  LogIn,
  LogOut,
  Moon,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { useAuth } from '../store/useAuth';
import { useLicense } from '../store/useLicense';
import { AppTheme, useTheme } from '../store/useTheme';
import { LIFETIME_PRICE_IDR } from '../lib/license';
import { AppState, CurrencyCode } from '../types';
import { downloadJSON, todayISO } from '../utils/format';
import { CURRENCY_LIST, DEFAULT_EXCHANGE_RATES, getCurrencyMeta } from '../utils/tax';
import { FormField, NumberInput, PageHeader, SectionCard, SelectInput, TextInput } from '../components/ui/Primitives';
import { AdminLicensePanel } from '../components/AdminLicensePanel';

export function SettingsModule() {
  const {
    state,
    updateSettings,
    importFullState,
    removeSampleData,
    restoreSampleData,
    resetAllData,
    confirm,
    notify,
  } = useAppStore();
  const { user, isSigningIn, isSyncing, lastSyncedAt, signInWithGoogle, signOutUser, pushToCloud, pullFromCloud } =
    useAuth();
  const { isAdmin, isLifetime, isExpired, formattedRemaining, openUpgradeModal } = useLicense();
  const { theme, setTheme } = useTheme();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const [form, setForm] = useState(state.settings);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const meta = getCurrencyMeta(form.currencyCode);
    updateSettings({ ...form, currencySymbol: meta.symbol });
    notify('Pengaturan bisnis, mata uang, dan pajak berhasil disimpan.');
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_000_000) {
      notify('Ukuran logo maksimal 1 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setForm((prev) => ({ ...prev, logoDataUrl: dataUrl }));
      updateSettings({ logoDataUrl: dataUrl });
      notify('Logo toko berhasil diperbarui.');
    };
    reader.readAsDataURL(file);
  };

  const handleBackup = () => {
    downloadJSON(`sellerprofit_backup_${todayISO()}.json`, state);
    notify('File backup JSON berhasil diunduh.');
  };

  const handleRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '')) as AppState;
        if (!parsed.settings || !Array.isArray(parsed.products) || !Array.isArray(parsed.sales)) {
          notify('Format file backup tidak valid.', 'error');
          return;
        }
        importFullState(parsed);
        setForm(parsed.settings);
      } catch {
        notify('Gagal membaca file JSON backup.', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const sampleCount =
    state.products.filter((p) => p.isSample).length +
    state.sales.filter((s) => s.isSample).length +
    state.cashflows.filter((c) => c.isSample).length +
    state.employees.filter((e) => e.isSample).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pengaturan Aplikasi"
        subtitle="Kelola profil bisnis, mode warna mata sehat, logo toko, kurs multi-mata uang, pengaturan pajak default, akun cloud, lisensi, dan backup."
      />

      {/* Eye-Comfort Theme Selector */}
      <SectionCard
        title="Tampilan & Kesehatan Mata"
        subtitle="Pilih mode warna layar yang paling nyaman agar mata tidak cepat lelah saat menganalisis laporan."
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {([
            {
              id: 'light',
              title: 'Mode Terang',
              desc: 'Bersih dan tajam untuk pencahayaan ruangan terang.',
              swatchBg: '#f8fafc',
              swatchCard: '#ffffff',
              swatchBorder: '#e2e8f0',
              icon: Sun,
            },
            {
              id: 'comfort',
              title: 'Mode Nyaman (Mata Sehat)',
              desc: 'Nuansa kertas hangat rendah cahaya biru untuk pemakaian lama.',
              swatchBg: '#f3ecdf',
              swatchCard: '#fbf7ef',
              swatchBorder: '#d8cbb4',
              icon: Eye,
            },
            {
              id: 'dark',
              title: 'Mode Gelap',
              desc: 'Latar gelap rendah silau untuk ruangan redup atau malam hari.',
              swatchBg: '#0b1120',
              swatchCard: '#111a2b',
              swatchBorder: '#26354d',
              icon: Moon,
            },
          ] as {
            id: AppTheme;
            title: string;
            desc: string;
            swatchBg: string;
            swatchCard: string;
            swatchBorder: string;
            icon: React.ComponentType<{ className?: string }>;
          }[]).map((opt) => {
            const Icon = opt.icon;
            const active = theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setTheme(opt.id);
                  notify(`Tampilan diubah ke ${opt.title}.`, 'info');
                }}
                aria-pressed={active}
                className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                  active
                    ? 'border-emerald-600 ring-1 ring-emerald-600 bg-emerald-50/40'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div
                  className="h-10 rounded-lg border p-1.5 flex items-center gap-1.5 mb-2.5"
                  style={{ backgroundColor: opt.swatchBg, borderColor: opt.swatchBorder }}
                >
                  <div
                    className="flex-1 h-full rounded border"
                    style={{ backgroundColor: opt.swatchCard, borderColor: opt.swatchBorder }}
                  />
                  <div className="w-5 h-full rounded bg-emerald-600 shrink-0" />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    {opt.title}
                  </span>
                  {active && <Check className="w-4 h-4 text-emerald-600 shrink-0" />}
                </div>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">{opt.desc}</p>
              </button>
            );
          })}
        </div>
      </SectionCard>

      {/* License & Trial Status */}
      <SectionCard
        title="Status Lisensi Aplikasi"
        subtitle={`Gunakan gratis selama 3 jam trial. Upgrade ke paket permanen seharga Rp ${LIFETIME_PRICE_IDR.toLocaleString('id-ID')} sekali bayar untuk akses selamanya.`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs">
            {isLifetime ? (
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <Clock className={`w-4 h-4 shrink-0 mt-0.5 ${isExpired ? 'text-rose-600' : 'text-amber-600'}`} />
            )}
            <div>
              <div className="font-semibold text-slate-900">
                {isAdmin
                  ? 'Admin — Akses Permanen'
                  : isLifetime
                  ? 'Akses Permanen (Lifetime) Aktif'
                  : isExpired
                  ? 'Masa Trial 3 Jam Telah Berakhir'
                  : 'Mode Trial Gratis 3 Jam'}
              </div>
              <div className="text-slate-600 mt-0.5">
                {isLifetime
                  ? 'Seluruh 19 modul, export laporan, dan fitur cloud aktif selamanya tanpa biaya langganan.'
                  : isExpired
                  ? 'Silakan beli paket permanen Rp 79.000 atau masukkan kode aktivasi untuk melanjutkan.'
                  : (
                    <>
                      Sisa waktu percobaan:{' '}
                      <span className="font-mono font-semibold tabular-nums text-slate-900">
                        {formattedRemaining}
                      </span>
                    </>
                  )}
              </div>
            </div>
          </div>
          {!isLifetime && (
            <button
              type="button"
              onClick={openUpgradeModal}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700 cursor-pointer whitespace-nowrap shrink-0"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Upgrade Rp 79.000 / Kode
            </button>
          )}
        </div>
      </SectionCard>

      <AdminLicensePanel />

      {/* Optional Account & Cloud Sync */}
      <SectionCard
        title="Akun & Sinkronisasi Cloud (Opsional)"
        subtitle="Login tidak diwajibkan. Gunakan akun Google jika ingin menyimpan cadangan data toko di cloud dan membukanya dari perangkat lain."
      >
        {!user ? (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="text-xs text-slate-600">
              Mode saat ini: <span className="font-semibold text-slate-900">Penyimpanan Lokal (Browser)</span>. Seluruh data tersimpan offline di perangkat ini.
            </div>
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={isSigningIn}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer disabled:opacity-60 shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              {isSigningIn ? 'Membuka Login...' : 'Masuk dengan Google'}
            </button>
          </div>
        ) : (
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Avatar'}
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-slate-900 text-white flex items-center justify-center font-semibold text-sm shrink-0">
                  {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 text-xs">
                <div className="font-semibold text-slate-900 truncate">{user.displayName || 'Pengguna Google'}</div>
                <div className="text-slate-500 truncate">{user.email}</div>
                {lastSyncedAt && <div className="text-[11px] text-emerald-700">Terakhir sinkron: {lastSyncedAt}</div>}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void pushToCloud()}
                disabled={isSyncing}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer disabled:opacity-60"
              >
                <CloudUpload className="w-3.5 h-3.5" />
                {isSyncing ? 'Memproses...' : 'Simpan ke Cloud'}
              </button>
              <button
                type="button"
                onClick={() =>
                  confirm({
                    title: 'Muat Data dari Cloud?',
                    message: 'Data lokal saat ini akan diganti dengan backup cloud terakhir akun Anda.',
                    confirmLabel: 'Muat Data',
                    onConfirm: () => void pullFromCloud(),
                  })
                }
                disabled={isSyncing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-60"
              >
                <CloudDownload className="w-3.5 h-3.5" />
                Muat dari Cloud
              </button>
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Keluar
              </button>
            </div>
          </div>
        )}
      </SectionCard>

      <form onSubmit={handleSave} className="space-y-5">
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          <SectionCard title="Profil Bisnis & Toko">
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                  {form.logoDataUrl ? (
                    <img src={form.logoDataUrl} alt="Logo Toko" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-lg font-bold text-slate-400">
                      {(form.storeName || 'SP').slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-slate-700">Logo Toko</div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Upload Logo
                    </button>
                    {form.logoDataUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setForm({ ...form, logoDataUrl: '' });
                          updateSettings({ logoDataUrl: '' });
                        }}
                        className="text-xs text-rose-600 hover:underline cursor-pointer"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                  <input ref={logoInputRef} type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField label="Nama Bisnis / Perusahaan">
                  <TextInput value={form.businessName} onChange={(v) => setForm({ ...form, businessName: v })} />
                </FormField>
                <FormField label="Nama Toko Online">
                  <TextInput value={form.storeName} onChange={(v) => setForm({ ...form, storeName: v })} />
                </FormField>
                <FormField label="Nama Pemilik">
                  <TextInput value={form.ownerName} onChange={(v) => setForm({ ...form, ownerName: v })} />
                </FormField>
                <FormField label="Mata Uang Tampilan Default">
                  <SelectInput
                    value={form.currencyCode}
                    onChange={(v) => {
                      const code = v as CurrencyCode;
                      setForm({ ...form, currencyCode: code, currencySymbol: getCurrencyMeta(code).symbol });
                    }}
                    options={CURRENCY_LIST.map((c) => ({ value: c.code, label: c.label }))}
                  />
                </FormField>
              </div>
            </div>
          </SectionCard>

          <SectionCard title="Target & Beban Tetap Default">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Target Margin Laba Bersih Default">
                <NumberInput value={form.defaultProfitTargetPct} onChange={(v) => setForm({ ...form, defaultProfitTargetPct: v })} suffix="%" />
              </FormField>
              <FormField label="Saldo Awal Kas (IDR)">
                <NumberInput value={form.openingCashBalance} onChange={(v) => setForm({ ...form, openingCashBalance: v })} prefix="Rp" />
              </FormField>
              <FormField label="Operasional Tetap / Bulan (IDR)">
                <NumberInput value={form.monthlyOperationalFixed} onChange={(v) => setForm({ ...form, monthlyOperationalFixed: v })} prefix="Rp" />
              </FormField>
              <FormField label="Total Gaji Tetap / Bulan (IDR)">
                <NumberInput value={form.monthlyPayrollFixed} onChange={(v) => setForm({ ...form, monthlyPayrollFixed: v })} prefix="Rp" />
              </FormField>
            </div>
            <div className="mt-5 pt-4 border-t border-slate-200 flex justify-end">
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
              >
                Simpan Pengaturan
              </button>
            </div>
          </SectionCard>
        </div>

        {/* Multi-Currency Exchange Rates */}
        <SectionCard
          title="Kurs Konversi Multi-Mata Uang (Basis 1 Unit ke IDR)"
          subtitle="Sesuaikan kurs tukar agar seluruh laporan USD, SGD, MYR, EUR, CNY, dan JPY akurat."
          right={
            <button
              type="button"
              onClick={() => setForm({ ...form, exchangeRates: { ...DEFAULT_EXCHANGE_RATES } })}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 underline cursor-pointer"
            >
              Reset Kurs Default
            </button>
          }
        >
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
            {CURRENCY_LIST.filter((c) => c.code !== 'IDR').map((c) => (
              <FormField key={c.code} label={`1 ${c.code} (${c.symbol}) =`}>
                <NumberInput
                  value={form.exchangeRates[c.code]}
                  onChange={(v) =>
                    setForm({
                      ...form,
                      exchangeRates: { ...form.exchangeRates, [c.code]: Math.max(1, v) },
                    })
                  }
                  prefix="Rp"
                />
              </FormField>
            ))}
          </div>
          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
            >
              Simpan Kurs & Pengaturan
            </button>
          </div>
        </SectionCard>
      </form>

      {/* Default Marketplace Rates Shortcut Info */}
      <SectionCard title="Ringkasan Tarif Default Marketplace & Pajak">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
          <div>
            <div className="font-semibold text-slate-900 mb-2">Shopee ({state.settings.shopeeFees.storeStatus})</div>
            <div className="space-y-1 text-slate-600">
              <div className="flex justify-between"><span>Biaya Admin</span><span className="font-mono">{state.settings.shopeeFees.adminFeePct}%</span></div>
              <div className="flex justify-between"><span>Program Gratis Ongkir</span><span className="font-mono">{state.settings.shopeeFees.freeShippingPct}%</span></div>
              <div className="flex justify-between"><span>Biaya Transaksi</span><span className="font-mono">{state.settings.shopeeFees.transactionFeePct}%</span></div>
              <div className="flex justify-between"><span>Affiliate Default</span><span className="font-mono">{state.settings.shopeeFees.affiliatePct}%</span></div>
            </div>
          </div>
          <div>
            <div className="font-semibold text-slate-900 mb-2">TikTok Shop ({state.settings.tiktokFees.storeStatus})</div>
            <div className="space-y-1 text-slate-600">
              <div className="flex justify-between"><span>Komisi Platform</span><span className="font-mono">{state.settings.tiktokFees.platformCommissionPct}%</span></div>
              <div className="flex justify-between"><span>Biaya Layanan</span><span className="font-mono">{state.settings.tiktokFees.serviceFeePct}%</span></div>
              <div className="flex justify-between"><span>Komisi Tambahan</span><span className="font-mono">{state.settings.tiktokFees.extraCommissionPct}%</span></div>
              <div className="flex justify-between"><span>Affiliate Creator Default</span><span className="font-mono">{state.settings.tiktokFees.affiliateCreatorPct}%</span></div>
            </div>
          </div>
          <div>
            <div className="font-semibold text-slate-900 mb-2">Pajak Indonesia</div>
            <div className="space-y-1 text-slate-600">
              <div className="flex justify-between"><span>PPN ({state.settings.tax.ppnRatePct}%)</span><span className="font-mono">{state.settings.tax.enablePpn ? state.settings.tax.ppnMode : 'Nonaktif'}</span></div>
              <div className="flex justify-between"><span>PPh Final UMKM</span><span className="font-mono">{state.settings.tax.enablePphFinalUmkm ? `${state.settings.tax.pphFinalRatePct}%` : 'Nonaktif'}</span></div>
              <div className="flex justify-between"><span>PPh Badan / Laba</span><span className="font-mono">{state.settings.tax.enableNetProfitTax ? `${state.settings.tax.netProfitTaxRatePct}%` : 'Nonaktif'}</span></div>
              <div className="flex justify-between"><span>Jenis Wajib Pajak</span><span className="font-mono">{state.settings.tax.umkmEntityType === 'individual' ? 'OP' : 'Badan'}</span></div>
            </div>
          </div>
        </div>
      </SectionCard>

      {/* Data Management */}
      <SectionCard title="Manajemen Data Lokal (Offline Storage)" subtitle="Seluruh data disimpan otomatis di LocalStorage browser Anda dan tidak dikirim ke server luar.">
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleBackup}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Backup Data (JSON)
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Restore Data
          </button>
          <input ref={fileInputRef} type="file" accept="application/json" onChange={handleRestore} className="hidden" />

          {sampleCount > 0 ? (
            <button
              type="button"
              onClick={() =>
                confirm({
                  title: 'Hapus Data Contoh?',
                  message: `Sebanyak ${sampleCount} baris data contoh akan dihapus. Data asli yang Anda tambahkan manual tetap aman.`,
                  confirmLabel: 'Hapus Data Contoh',
                  danger: true,
                  onConfirm: removeSampleData,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-800 hover:bg-amber-100 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Hapus Data Contoh ({sampleCount})
            </button>
          ) : (
            <button
              type="button"
              onClick={restoreSampleData}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Muat Data Contoh
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              confirm({
                title: 'Reset Seluruh Data?',
                message: 'Semua produk, transaksi penjualan, arus kas, dan karyawan akan dihapus permanen. Pastikan Anda sudah membuat backup terlebih dahulu.',
                confirmLabel: 'Ya, Reset Semua',
                danger: true,
                onConfirm: resetAllData,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-4 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Data
          </button>
        </div>
      </SectionCard>
    </div>
  );
}
