import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChartConfiguration } from 'chart.js';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Compass,
  Download,
  ExternalLink,
  FileSpreadsheet,
  History,
  Info,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Store,
  Tag,
  Trash2,
  TrendingUp,
  Upload,
} from 'lucide-react';
import { ModuleId } from '../types';
import { useAppStore } from '../store/useAppStore';
import {
  availableStock,
  downloadCSV,
  downloadExcel,
  formatDateID,
  formatNumber,
  formatPercent,
  generateId,
  safeDiv,
  todayISO,
} from '../utils/format';
import {
  ALL_CATEGORY_OPTIONS,
  detectStoreCategory,
  deriveStoreLevel,
} from '../utils/storeCategories';
import {
  downloadSellerCentreTemplate,
  parseSellerCentreFile,
  SellerCentreImportSummary,
} from '../utils/sellerCentreImport';
import { ChartCanvas } from '../components/ui/ChartCanvas';
import {
  FormField,
  NumberInput,
  PageHeader,
  SectionCard,
  SelectInput,
  StatTile,
  TextInput,
} from '../components/ui/Primitives';

interface StoreDiagnosisModuleProps {
  onNavigate: (moduleId: ModuleId) => void;
}

type DiagnosisPlatform = 'all' | 'shopee' | 'tiktok';
type DataSourceMode = 'internal' | 'manual';

interface ManualMetricsInput {
  monthlyRevenueIdr: number;
  monthlyOrders: number;
  netMarginPct: number;
  adminFeePct: number;
  adsRatioPct: number;
  roas: number;
  refundRatePct: number;
  cancellationRatePct: number;
  lateShipmentPct: number;
  chatResponsePct: number;
  rating: number;
  conversionRatePct: number;
}

interface HealthDimension {
  key: string;
  label: string;
  shortLabel: string;
  score: number; // 0..100
  valueText: string;
  targetText: string;
  status: 'bagus' | 'waspada' | 'buruk';
  why: string;
  recommendation: string;
  actionLabel: string;
  targetModule: ModuleId;
}

interface DiagnosisSnapshot {
  id: string;
  date: string;
  storeName: string;
  username: string;
  platform: DiagnosisPlatform;
  mode: DataSourceMode;
  overallScore: number;
  grade: 'A' | 'B' | 'C' | 'D';
  statusLabel: string;
  monthlyRevenueIdr: number;
  monthlyOrders: number;
  netMarginPct: number;
  dimensions: HealthDimension[];
  // Auto-detected category & extra diagnostic profile (optional for older saved history)
  categoryId?: string;
  categoryLabel?: string;
  categoryConfidencePct?: number;
  categoryConfidenceLabel?: 'Tinggi' | 'Sedang' | 'Estimasi Umum';
  matchedKeywords?: string[];
  storeLevel?: string;
  penaltyRisk?: 'Rendah' | 'Sedang' | 'Tinggi';
  penaltyScore?: number;
  competitiveness?: 'Unggul di Kategori' | 'Setara Rata-rata' | 'Tertinggal';
  peakSeason?: string;
  categoryCharacteristics?: string;
  categoryTips?: string[];
  // Official Seller Centre score entered by user for honest side-by-side comparison
  officialScoreRaw?: number | null;
  officialScoreScale?: OfficialScoreScale;
  hasSellerCentreMetrics?: boolean;
}

type OfficialScoreScale = 'none' | 'tiktok_5' | 'shopee_100' | 'shopee_penalty';

function formatOfficialScore(raw?: number | null, scale?: OfficialScoreScale): string | null {
  if (raw === null || raw === undefined || !Number.isFinite(raw) || !scale || scale === 'none') {
    return null;
  }
  if (scale === 'tiktok_5') return `${raw.toFixed(1)} / 5.0 (TikTok Shop)`;
  if (scale === 'shopee_100') return `${Math.round(raw)} / 100 (Shopee)`;
  return `${Math.round(raw)} Poin Penalti (Shopee)`;
}

function interpretOfficialScore(
  raw?: number | null,
  scale?: OfficialScoreScale
): { label: string; tone: 'positive' | 'warning' | 'negative' } | null {
  if (raw === null || raw === undefined || !Number.isFinite(raw) || !scale || scale === 'none') {
    return null;
  }
  if (scale === 'tiktok_5') {
    if (raw >= 4.5) return { label: 'Sangat Baik (Aman)', tone: 'positive' };
    if (raw >= 3.5) return { label: 'Cukup / Perlu Dijaga', tone: 'warning' };
    return { label: 'Rendah (Waspada Penalti)', tone: 'negative' };
  }
  if (scale === 'shopee_100') {
    if (raw >= 85) return { label: 'Sangat Baik (Prima)', tone: 'positive' };
    if (raw >= 70) return { label: 'Cukup / Perlu Optimasi', tone: 'warning' };
    return { label: 'Rendah (Perlu Perbaikan)', tone: 'negative' };
  }
  // shopee_penalty (0 = terbaik, makin tinggi makin berisiko)
  if (raw <= 2) return { label: 'Aman (Risiko Rendah)', tone: 'positive' };
  if (raw <= 5) return { label: 'Waspada (Jaga SLA)', tone: 'warning' };
  return { label: 'Tinggi (Risiko Pembatasan)', tone: 'negative' };
}

const STORAGE_KEY = 'sellerprofit_store_diagnostics_v1';

const DEFAULT_MANUAL_INPUT: ManualMetricsInput = {
  monthlyRevenueIdr: 45_000_000,
  monthlyOrders: 420,
  netMarginPct: 12,
  adminFeePct: 11.5,
  adsRatioPct: 9.5,
  roas: 4.2,
  refundRatePct: 2.2,
  cancellationRatePct: 1.8,
  lateShipmentPct: 2.5,
  chatResponsePct: 91,
  rating: 4.8,
  conversionRatePct: 3.1,
};

function clamp(v: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(v)));
}

function statusFromScore(score: number): 'bagus' | 'waspada' | 'buruk' {
  if (score >= 75) return 'bagus';
  if (score >= 50) return 'waspada';
  return 'buruk';
}

function gradeFromScore(score: number): {
  grade: 'A' | 'B' | 'C' | 'D';
  label: string;
  tone: 'positive' | 'warning' | 'negative';
  summary: string;
} {
  if (score >= 85) {
    return {
      grade: 'A',
      label: 'Sangat Sehat (Prima)',
      tone: 'positive',
      summary:
        'Fondasi bisnis dan performa toko berada di level atas. Fokus utama Anda adalah mempertahankan konsistensi layanan, mengunci stok SKU pemenang, dan melakukan ekspansi secara terukur.',
    };
  }
  if (score >= 70) {
    return {
      grade: 'B',
      label: 'Sehat (Stabil)',
      tone: 'positive',
      summary:
        'Toko berjalan sehat dan menguntungkan, namun masih ada 1–2 area yang bisa dirapikan agar skor naik ke grade A dan lebih tahan terhadap kenaikan biaya platform.',
    };
  }
  if (score >= 50) {
    return {
      grade: 'C',
      label: 'Perlu Perhatian',
      tone: 'warning',
      summary:
        'Beberapa indikator kesehatan toko mulai menggerus laba atau berisiko menurunkan ranking produk. Segera perbaiki item berprioritas tinggi sebelum meningkatkan budget iklan.',
    };
  }
  return {
    grade: 'D',
    label: 'Kritis (Wajib Perbaikan)',
    tone: 'negative',
    summary:
      'Kondisi toko saat ini berisiko merugi atau terkena penalti performa marketplace. Hentikan dulu ekspansi iklan yang boros dan benahi harga jual, HPP, serta operasional inti secara bertahap.',
  };
}

function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, '').replace(/\s+/g, '');
}

function platformLabel(p: DiagnosisPlatform): string {
  if (p === 'shopee') return 'Shopee';
  if (p === 'tiktok') return 'TikTok Shop';
  return 'Semua Platform';
}

export function StoreDiagnosisModule({ onNavigate }: StoreDiagnosisModuleProps) {
  const { state, formatMoney, notify, confirm } = useAppStore();

  const [storeName, setStoreName] = useState(state.settings.storeName || 'Toko Saya');
  const [username, setUsername] = useState(
    normalizeUsername(state.settings.storeName || '').toLowerCase()
  );
  const [productKeywords, setProductKeywords] = useState('');
  const [manualCategoryId, setManualCategoryId] = useState<string>('auto');
  const [officialScoreScale, setOfficialScoreScale] = useState<OfficialScoreScale>('none');
  const [officialScoreInput, setOfficialScoreInput] = useState<string>('');
  const [platform, setPlatform] = useState<DiagnosisPlatform>('shopee');
  const [mode, setMode] = useState<DataSourceMode>('internal');
  const [manual, setManual] = useState<ManualMetricsInput>(DEFAULT_MANUAL_INPUT);
  const [analyzedSnapshot, setAnalyzedSnapshot] = useState<DiagnosisSnapshot | null>(null);
  const [importSummary, setImportSummary] = useState<SellerCentreImportSummary | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsImporting(true);
    try {
      const summary = await parseSellerCentreFile(file);
      setImportSummary(summary);
      setMode('manual');
      if (summary.platform !== 'unknown') {
        setPlatform(summary.platform);
      }
      if (summary.productSampleKeywords) {
        setProductKeywords(summary.productSampleKeywords);
      }
      setManual((prev) => ({
        ...prev,
        monthlyRevenueIdr: summary.monthlyRevenueIdr > 0 ? summary.monthlyRevenueIdr : prev.monthlyRevenueIdr,
        monthlyOrders: summary.monthlyOrders > 0 ? summary.monthlyOrders : prev.monthlyOrders,
        cancellationRatePct: summary.cancellationRatePct,
        refundRatePct: summary.refundRatePct,
        lateShipmentPct: summary.lateShipmentPct !== null ? summary.lateShipmentPct : prev.lateShipmentPct,
        adminFeePct: summary.adminFeePct !== null ? summary.adminFeePct : prev.adminFeePct,
      }));
      notify(
        `Berhasil membaca ${summary.totalRows} baris dari "${summary.fileName}". Statistik otomatis terisi!`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membaca file Excel/CSV.';
      notify(msg, 'error');
    } finally {
      setIsImporting(false);
      e.target.value = '';
    }
  };

  const parsedOfficialScore =
    officialScoreScale !== 'none' && officialScoreInput.trim() !== ''
      ? Number(officialScoreInput.replace(',', '.'))
      : null;

  const [history, setHistory] = useState<DiagnosisSnapshot[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore storage read errors
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
    } catch {
      // Ignore storage write errors
    }
  }, [history]);

  // Live automatic category detection based on store name, username, product keywords, & catalog
  const liveDetection = useMemo(() => {
    const texts: string[] = [storeName, username, productKeywords];
    if (mode === 'internal') {
      const scoped = state.products.filter((p) =>
        platform === 'all' ? true : p.marketplace === platform
      );
      const list = scoped.length > 0 ? scoped : state.products;
      for (const p of list) {
        texts.push(p.name, p.category);
      }
    }
    return detectStoreCategory(texts, manualCategoryId);
  }, [storeName, username, productKeywords, mode, platform, state.products, manualCategoryId]);

  // Compute live internal store statistics from recorded sales, products & cashflow
  const computeInternalDiagnosis = (
    targetStoreName: string,
    targetUsername: string,
    targetPlatform: DiagnosisPlatform
  ): DiagnosisSnapshot => {
    const detection = liveDetection;
    const bm = detection.profile.benchmarks;
    const filteredSales = state.sales.filter((s) =>
      targetPlatform === 'all' ? true : s.marketplace === targetPlatform
    );

    const hasSales = filteredSales.length > 0;
    const totalRevenue = filteredSales.reduce((acc, s) => acc + s.qty * s.unitPrice, 0);
    const totalQty = filteredSales.reduce((acc, s) => acc + s.qty, 0);
    const totalHpp = filteredSales.reduce((acc, s) => acc + s.qty * s.hppPerUnit, 0);
    const totalPacking = filteredSales.reduce((acc, s) => acc + s.qty * s.packingPerUnit, 0);
    const totalMpFee = filteredSales.reduce((acc, s) => acc + s.marketplaceFee, 0);
    const totalAds = filteredSales.reduce((acc, s) => acc + s.adCost, 0);
    const totalAffiliate = filteredSales.reduce((acc, s) => acc + s.affiliateFee, 0);
    const totalDiscount = filteredSales.reduce((acc, s) => acc + s.sellerDiscount, 0);
    const totalOps = filteredSales.reduce((acc, s) => acc + s.operationalCost, 0);
    const totalRefund = filteredSales.reduce((acc, s) => acc + s.refundAmount, 0);
    const totalNetProfit =
      totalRevenue -
      totalHpp -
      totalPacking -
      totalMpFee -
      totalAds -
      totalAffiliate -
      totalDiscount -
      totalOps -
      totalRefund;

    // Date span normalized to 30-day run rate
    const dates = filteredSales.map((s) => new Date(s.date).getTime()).filter(Number.isFinite);
    const spanDays =
      dates.length > 1
        ? Math.max(1, Math.round((Math.max(...dates) - Math.min(...dates)) / 86_400_000) + 1)
        : 30;
    const monthlyFactor = 30 / Math.max(spanDays, 1);
    const monthlyRevenueIdr = hasSales ? totalRevenue * Math.min(monthlyFactor, 30) : 0;
    const monthlyOrders = hasSales ? Math.round(totalQty * Math.min(monthlyFactor, 30)) : 0;

    // Ratios
    const netMarginPct = hasSales ? safeDiv(totalNetProfit, totalRevenue) * 100 : 0;
    const feePct = hasSales ? safeDiv(totalMpFee + totalAffiliate + totalDiscount, totalRevenue) * 100 : 0;
    const adsRatioPct = hasSales ? safeDiv(totalAds, totalRevenue) * 100 : 0;
    const roas = totalAds > 0 ? safeDiv(totalRevenue, totalAds) : totalRevenue > 0 ? 10 : 0;
    const refundRatePct = hasSales ? safeDiv(totalRefund, totalRevenue) * 100 : 0;

    // Inventory health
    const scopedProducts = state.products.filter((p) =>
      targetPlatform === 'all' ? true : p.marketplace === targetPlatform
    );
    const productsToCheck = scopedProducts.length > 0 ? scopedProducts : state.products;
    const healthyStockCount = productsToCheck.filter(
      (p) => availableStock(p) > p.minStock
    ).length;
    const outOfStockCount = productsToCheck.filter((p) => availableStock(p) === 0).length;
    const stockSafeRatio =
      productsToCheck.length > 0 ? (healthyStockCount / productsToCheck.length) * 100 : 60;

    // Cashflow health
    const totalIn = state.cashflows
      .filter((c) => c.type === 'in')
      .reduce((acc, c) => acc + c.amount, 0);
    const totalOut = state.cashflows
      .filter((c) => c.type === 'out')
      .reduce((acc, c) => acc + c.amount, 0);
    const cashRatio = totalOut > 0 ? safeDiv(totalIn, totalOut) : totalIn > 0 ? 1.5 : 1;

    // Score calculations (0..100) tailored to detected category benchmarks
    const marginScore = !hasSales
      ? 40
      : clamp(
          netMarginPct < 0
            ? 20 + netMarginPct * 2
            : 35 + (netMarginPct / Math.max(bm.netMarginPct, 1)) * 48
        );
    const feeScore = !hasSales
      ? 55
      : clamp(100 - Math.max(0, feePct - bm.adminFeePct * 0.55) * 4.2);
    const adsScore = !hasSales
      ? 50
      : totalAds === 0
      ? 80
      : clamp(
          adsRatioPct <= bm.adsRatioPct * 0.65
            ? 95
            : 100 - (adsRatioPct - bm.adsRatioPct * 0.55) * 4.4
        );
    const refundScore = !hasSales
      ? 60
      : clamp(100 - (refundRatePct / Math.max(bm.refundRatePct, 0.5)) * 22);
    const stockScore = clamp(stockSafeRatio - outOfStockCount * 8);
    const cashScore = clamp(cashRatio >= 1.25 ? 92 : cashRatio >= 1.0 ? 74 : cashRatio * 68);

    const dimensions: HealthDimension[] = [
      {
        key: 'margin',
        label: 'Profitabilitas (Margin Bersih)',
        shortLabel: 'Margin',
        score: marginScore,
        valueText: hasSales ? formatPercent(netMarginPct) : 'Belum ada data',
        targetText: `≥ ${bm.netMarginPct}% (${detection.profile.label.split(',')[0]})`,
        status: statusFromScore(marginScore),
        why: !hasSales
          ? 'Belum ada transaksi tercatat pada platform ini sehingga margin aktual belum terbaca.'
          : netMarginPct >= bm.netMarginPct
          ? `Margin laba bersih melampaui standar kategori ${detection.profile.label} (≥ ${bm.netMarginPct}%).`
          : netMarginPct >= bm.netMarginPct * 0.5
          ? `Masih untung, tetapi di bawah standar ideal kategori ${detection.profile.label} (≥ ${bm.netMarginPct}%).`
          : 'Margin terlalu tipis atau negatif sehingga omzet besar tidak menghasilkan keuntungan memadai.',
        recommendation: !hasSales
          ? 'Catat minimal 5–10 transaksi terbaru di tombol Catat Penjualan agar diagnosa profit akurat.'
          : marginScore >= 75
          ? 'Pertahankan struktur harga saat ini, kunci kontrak harga HPP dengan supplier utama, dan alihkan fokus ke produk dengan margin tertinggi.'
          : 'Evaluasi ulang harga jual minimal naik 5–10%, negosiasi HPP supplier, atau kurangi subsidi voucher penjual pada SKU bermargin tipis.',
        actionLabel: 'Kalkulator Harga Jual',
        targetModule: 'pricing',
      },
      {
        key: 'fees',
        label: 'Efisiensi Potongan Platform',
        shortLabel: 'Potongan',
        score: feeScore,
        valueText: hasSales ? formatPercent(feePct) : 'Belum ada data',
        targetText: `≤ ${bm.adminFeePct}%`,
        status: statusFromScore(feeScore),
        why: !hasSales
          ? 'Biaya admin, affiliate, dan diskon belum tercatat pada transaksi platform ini.'
          : feePct <= bm.adminFeePct
          ? `Total potongan admin, affiliate, dan voucher penjual masih sesuai standar kategori ${detection.profile.label}.`
          : 'Beban gabungan biaya admin, program promo, komisi affiliate, dan voucher menggerus porsi besar omzet.',
        recommendation:
          feeScore >= 75
            ? 'Pertahankan seleksi program promosi marketplace—ikut hanya kampanye yang memberi kenaikan volume nyata tanpa membebani margin.'
            : 'Matikan program berbayar yang ROI-nya rendah, batasi voucher penjual dengan minimum belanja, dan review persentase komisi affiliate.',
        actionLabel: 'Biaya Marketplace',
        targetModule: 'marketplace',
      },
      {
        key: 'ads',
        label: 'Efisiensi Iklan & ROAS',
        shortLabel: 'Iklan',
        score: adsScore,
        valueText: !hasSales
          ? 'Belum ada data'
          : totalAds > 0
          ? `${formatPercent(adsRatioPct)} (${roas.toFixed(1)}x ROAS)`
          : '0% (Organik)',
        targetText: `≤ ${bm.adsRatioPct}% (ROAS ≥ ${bm.roasMin.toFixed(1)}x)`,
        status: statusFromScore(adsScore),
        why: !hasSales
          ? 'Belum ada biaya iklan tercatat.'
          : totalAds === 0
          ? 'Penjualan berjalan organik tanpa ketergantungan iklan berbayar.'
          : adsRatioPct <= bm.adsRatioPct
          ? `Rasio biaya iklan terhadap omzet masih sangat sehat untuk kategori ${detection.profile.label}.`
          : 'Porsi belanja iklan terlalu tinggi terhadap omzet sehingga menekan laba bersih.',
        recommendation:
          adsScore >= 75
            ? 'Pertahankan kata kunci/kreatif pemenang, naikkan budget iklan secara bertahap (maks. +15%/minggu), dan perkuat konten organik.'
            : 'Matikan iklan pada kata kunci/SKU dengan ROAS di bawah titik impas, perbaiki foto sampul & judul produk, lalu alokasikan budget hanya ke SKU konversi tinggi.',
        actionLabel: 'Simulator Iklan',
        targetModule: 'ads',
      },
      {
        key: 'refund',
        label: 'Tingkat Refund & Retur',
        shortLabel: 'Refund',
        score: refundScore,
        valueText: hasSales ? formatPercent(refundRatePct) : 'Belum ada data',
        targetText: `≤ ${bm.refundRatePct}%`,
        status: statusFromScore(refundScore),
        why: !hasSales
          ? 'Belum ada catatan refund pada periode ini.'
          : refundRatePct <= bm.refundRatePct
          ? 'Tingkat pengembalian barang sangat rendah, menandakan ekspektasi pembeli terpenuhi.'
          : `Rasio refund melebihi standar kategori ${detection.profile.label} (≤ ${bm.refundRatePct}%) sehingga menguras laba bersih & ongkir balik.`,
        recommendation:
          refundScore >= 75
            ? 'Pertahankan standar quality control (QC), video packing untuk order bernilai tinggi, dan deskripsi ukuran/warna yang jelas.'
            : 'Audit alasan retur terbanyak, tingkatkan proteksi packing, pastikan foto/deskripsi jujur sesuai fisik barang, dan cek QC sebelum kirim.',
        actionLabel: 'Profit & Loss',
        targetModule: 'pnl',
      },
      {
        key: 'stock',
        label: 'Kesehatan Stok & SKU',
        shortLabel: 'Stok',
        score: stockScore,
        valueText: `${healthyStockCount}/${productsToCheck.length} SKU aman`,
        targetText: '≥ 85% SKU aman',
        status: statusFromScore(stockScore),
        why:
          outOfStockCount > 0
            ? `Ada ${outOfStockCount} produk habis stok (0 unit) yang berpotensi memutus trafik dan menurunkan ranking toko.`
            : stockSafeRatio >= 85
            ? 'Sebagian besar SKU berada di atas batas stok minimum dan siap melayani lonjakan order.'
            : 'Beberapa SKU sudah mendekati batas stok minimum sehingga rawan kehabisan saat promo besar.',
        recommendation:
          stockScore >= 75
            ? 'Pertahankan buffer stok aman untuk SKU terlaris (minimal stok 2–3 minggu penjualan) terutama menjelang tanggal kembar dan Ramadan.'
            : 'Segera restok produk yang habis atau menipis, prioritaskan modal pada SKU berputar cepat, dan bersihkan stok mati dengan promo bundling.',
        actionLabel: 'Produk & Inventory',
        targetModule: 'inventory',
      },
      {
        key: 'cashflow',
        label: 'Likuiditas Arus Kas',
        shortLabel: 'Arus Kas',
        score: cashScore,
        valueText: `${cashRatio.toFixed(2)}x (Masuk/Keluar)`,
        targetText: '≥ 1.25x',
        status: statusFromScore(cashScore),
        why:
          cashRatio >= 1.25
            ? 'Arus kas masuk jauh melampaui kas keluar—modal putaran toko berada pada posisi aman.'
            : cashRatio >= 1.0
            ? 'Arus kas impas/tipis; jeda pencairan dana marketplace perlu diawasi.'
            : 'Kas keluar lebih besar dari kas masuk. Jika dibiarkan, operasional atau belanja stok bisa tersendat.',
        recommendation:
          cashScore >= 75
            ? 'Pertahankan cadangan kas darurat setara 1–2 bulan biaya operasional tetap dan sisihkan dana pajak sejak awal.'
            : 'Tunda belanja non-prioritas, percepat perputaran stok lambat dengan flash sale terukur, dan pantau jadwal pencairan dana dari marketplace.',
        actionLabel: 'Simulator Cashflow',
        targetModule: 'cashflow',
      },
    ];

    const weights = [0.28, 0.16, 0.16, 0.14, 0.13, 0.13];
    const overallScore = clamp(
      dimensions.reduce((sum, d, idx) => sum + d.score * weights[idx], 0)
    );
    const gradeMeta = gradeFromScore(overallScore);
    const levelInfo = deriveStoreLevel(
      overallScore,
      undefined,
      undefined,
      hasSales ? refundRatePct : undefined,
      undefined,
      undefined
    );

    return {
      id: generateId('diag'),
      date: todayISO(),
      storeName: targetStoreName.trim() || state.settings.storeName || 'Toko Saya',
      username: normalizeUsername(targetUsername),
      platform: targetPlatform,
      mode: 'internal',
      overallScore,
      grade: gradeMeta.grade,
      statusLabel: gradeMeta.label,
      monthlyRevenueIdr,
      monthlyOrders,
      netMarginPct,
      dimensions,
      categoryId: detection.profile.id,
      categoryLabel: detection.profile.label,
      categoryConfidencePct: detection.confidencePct,
      categoryConfidenceLabel: detection.confidenceLabel,
      matchedKeywords: detection.matchedKeywords,
      storeLevel: 'Belum Terukur (butuh data Seller Centre)',
      penaltyRisk: levelInfo.penaltyRisk,
      penaltyScore: levelInfo.penaltyScore,
      competitiveness: levelInfo.competitiveness,
      peakSeason: detection.profile.peakSeason,
      categoryCharacteristics: detection.profile.categoryCharacteristics,
      categoryTips:
        overallScore >= 70
          ? detection.profile.categoryTipsGood
          : detection.profile.categoryTipsImprove,
      officialScoreRaw: parsedOfficialScore,
      officialScoreScale,
      hasSellerCentreMetrics: false,
    };
  };

  // Compute manual Seller Centre / public audit diagnosis
  const computeManualDiagnosis = (
    targetStoreName: string,
    targetUsername: string,
    targetPlatform: DiagnosisPlatform,
    m: ManualMetricsInput
  ): DiagnosisSnapshot => {
    const detection = liveDetection;
    const bm = detection.profile.benchmarks;

    const marginScore = clamp(
      m.netMarginPct < 0
        ? 15 + m.netMarginPct * 2
        : 35 + (m.netMarginPct / Math.max(bm.netMarginPct, 1)) * 48
    );
    const feeScore = clamp(100 - Math.max(0, m.adminFeePct - bm.adminFeePct * 0.55) * 4.5);
    const adsScore = clamp(
      m.roas >= bm.roasMin * 1.25 && m.adsRatioPct <= bm.adsRatioPct
        ? 95
        : (m.roas >= bm.roasMin ? 80 : m.roas >= bm.roasMin * 0.65 ? 54 : 30) -
            Math.max(0, m.adsRatioPct - bm.adsRatioPct) * 2.2
    );
    const opsBadTotal =
      (m.refundRatePct / Math.max(bm.refundRatePct, 0.5)) * 2.0 +
      m.cancellationRatePct * 1.2 +
      m.lateShipmentPct;
    const opsScore = clamp(100 - opsBadTotal * 6.0);
    const ratingScore = clamp(((m.rating - 3.8) / (5.0 - 3.8)) * 100);
    const chatScore = clamp((m.chatResponsePct - 50) * 2);
    const reputationScore = clamp(ratingScore * 0.65 + chatScore * 0.35);
    const convScore = clamp((m.conversionRatePct / Math.max(bm.conversionRatePct, 0.5)) * 82);

    const dimensions: HealthDimension[] = [
      {
        key: 'margin',
        label: 'Profitabilitas (Margin Bersih)',
        shortLabel: 'Margin',
        score: marginScore,
        valueText: formatPercent(m.netMarginPct),
        targetText: `≥ ${bm.netMarginPct}% (${detection.profile.label.split(',')[0]})`,
        status: statusFromScore(marginScore),
        why:
          m.netMarginPct >= bm.netMarginPct
            ? `Margin bersih melampaui standar kategori ${detection.profile.label} (≥ ${bm.netMarginPct}%).`
            : m.netMarginPct >= bm.netMarginPct * 0.5
            ? `Masih untung, tetapi di bawah rata-rata kategori ${detection.profile.label}.`
            : 'Margin terlalu tipis atau merugi—berbahaya bila volume order dipaksakan naik.',
        recommendation:
          marginScore >= 75
            ? 'Pertahankan harga jual dan sisihkan sebagian laba sebagai cadangan stok produk unggulan serta dana pajak.'
            : 'Hitung ulang harga jual ideal, cari efisiensi HPP dari supplier, atau lakukan bundling agar nilai pesanan (AOV) naik.',
        actionLabel: 'Kalkulator Harga Jual',
        targetModule: 'pricing',
      },
      {
        key: 'fees',
        label: 'Beban Biaya Admin & Komisi',
        shortLabel: 'Biaya Admin',
        score: feeScore,
        valueText: formatPercent(m.adminFeePct),
        targetText: `≤ ${bm.adminFeePct}%`,
        status: statusFromScore(feeScore),
        why:
          m.adminFeePct <= bm.adminFeePct
            ? `Persentase potongan marketplace sesuai standar kategori ${detection.profile.label}.`
            : 'Potongan platform terlalu tinggi sehingga menggerus bagian besar omzet kotor.',
        recommendation:
          feeScore >= 75
            ? 'Pertahankan pemantauan berkala tiap ada perubahan tarif admin/layanan baru dari Shopee maupun TikTok Shop.'
            : 'Tinjau ulang program berbayar yang tidak menaikkan konversi secara nyata, dan hitung ulang harga jual agar potongan otomatis tertutup.',
        actionLabel: 'Biaya Marketplace',
        targetModule: 'marketplace',
      },
      {
        key: 'ads',
        label: 'Efisiensi Iklan & ROAS',
        shortLabel: 'Iklan',
        score: adsScore,
        valueText: `${formatPercent(m.adsRatioPct)} (${m.roas.toFixed(1)}x ROAS)`,
        targetText: `≤ ${bm.adsRatioPct}% · ROAS ≥ ${bm.roasMin.toFixed(1)}x`,
        status: statusFromScore(adsScore),
        why:
          m.roas >= bm.roasMin && m.adsRatioPct <= bm.adsRatioPct
            ? `Iklan bekerja efektif sesuai standar kategori ${detection.profile.label} tanpa mengorbankan margin.`
            : 'ROAS rendah atau biaya iklan terlalu besar dibanding omzet yang dihasilkan.',
        recommendation:
          adsScore >= 75
            ? 'Pertahankan kampanye iklan yang sudah stabil, duplikasi format kreatif terbaik, dan pantau perubahan CPC tiap minggu.'
            : 'Hentikan sementara kata kunci/video iklan ber-ROAS rendah, perbaiki thumbnail & hook konten, lalu uji kembali dengan budget kecil.',
        actionLabel: 'Simulator Iklan',
        targetModule: 'ads',
      },
      {
        key: 'ops',
        label: 'Operasional (Retur, Batal & Telat)',
        shortLabel: 'Operasional',
        score: opsScore,
        valueText: `Retur ${formatPercent(m.refundRatePct)} · Batal ${formatPercent(m.cancellationRatePct)} · Telat ${formatPercent(m.lateShipmentPct)}`,
        targetText: `Retur ≤ ${bm.refundRatePct}% · Batal ≤ 2% · Telat ≤ 2%`,
        status: statusFromScore(opsScore),
        why:
          opsScore >= 75
            ? 'Kecepatan kirim, akurasi stok, dan kepuasan barang diterima sangat solid.'
            : 'Tingkat pembatalan, keterlambatan kirim, atau retur berisiko memicu poin penalti dan menurunkan kepercayaan pembeli.',
        recommendation:
          opsScore >= 75
            ? 'Pertahankan SOP packing & jadwal pickup kurir, serta sinkronkan stok real-time menjelang kampanye tanggal kembar.'
            : 'Perketat SOP QC sebelum kirim, tambah stok buffer SKU laris agar tidak batal karena habis, dan majukan jam cut-off packing harian.',
        actionLabel: 'Produk & Inventory',
        targetModule: 'inventory',
      },
      {
        key: 'reputation',
        label: 'Reputasi Toko (Rating & Chat)',
        shortLabel: 'Reputasi',
        score: reputationScore,
        valueText: `Rating ${m.rating.toFixed(1)}/5 · Chat ${formatPercent(m.chatResponsePct, 0)}`,
        targetText: 'Rating ≥ 4.8 · Chat ≥ 90%',
        status: statusFromScore(reputationScore),
        why:
          reputationScore >= 75
            ? 'Rating tinggi dan respon chat cepat menjadi aset kepercayaan utama yang membantu konversi organik.'
            : 'Rating di bawah 4.7 atau balasan chat lambat membuat calon pembeli ragu dan beralih ke kompetitor.',
        recommendation:
          reputationScore >= 75
            ? 'Pertahankan template sapaan cepat dan follow-up purna jual yang ramah agar ulasan bintang 5 terus mengalir.'
            : 'Aktifkan fitur pesan otomatis di luar jam kerja, tanggapi komplain dengan solusi cepat (bukan defensif), dan selipkan kartu panduan/ucapan di paket.',
        actionLabel: 'Gaji & Karyawan',
        targetModule: 'payroll',
      },
      {
        key: 'conversion',
        label: 'Daya Konversi Toko',
        shortLabel: 'Konversi',
        score: convScore,
        valueText: formatPercent(m.conversionRatePct),
        targetText: `≥ ${bm.conversionRatePct}%`,
        status: statusFromScore(convScore),
        why:
          m.conversionRatePct >= bm.conversionRatePct
            ? `Daya konversi memenuhi atau melampaui standar kategori ${detection.profile.label}.`
            : 'Banyak pengunjung melihat produk, namun sedikit yang langsung checkout.',
        recommendation:
          convScore >= 75
            ? 'Pertahankan kejelasan foto varian, video singkat produk, serta penawaran bundling agar tingkat konversi tetap tinggi.'
            : 'Uji perubahan foto utama, tambahkan bukti ulasan nyata di slide ke-2, rapikan deskripsi manfaat produk, dan jalankan uji skenario promo/voucher.',
        actionLabel: 'Diskon & Promo',
        targetModule: 'promo',
      },
    ];

    const weights = [0.24, 0.14, 0.16, 0.18, 0.14, 0.14];
    const overallScore = clamp(
      dimensions.reduce((sum, d, idx) => sum + d.score * weights[idx], 0)
    );
    const gradeMeta = gradeFromScore(overallScore);
    const levelInfo = deriveStoreLevel(
      overallScore,
      m.rating,
      m.chatResponsePct,
      m.refundRatePct,
      m.cancellationRatePct,
      m.lateShipmentPct
    );

    return {
      id: generateId('diag'),
      date: todayISO(),
      storeName: targetStoreName.trim() || 'Toko Dianalisis',
      username: normalizeUsername(targetUsername),
      platform: targetPlatform,
      mode: 'manual',
      overallScore,
      grade: gradeMeta.grade,
      statusLabel: gradeMeta.label,
      monthlyRevenueIdr: m.monthlyRevenueIdr,
      monthlyOrders: m.monthlyOrders,
      netMarginPct: m.netMarginPct,
      dimensions,
      categoryId: detection.profile.id,
      categoryLabel: detection.profile.label,
      categoryConfidencePct: detection.confidencePct,
      categoryConfidenceLabel: detection.confidenceLabel,
      matchedKeywords: detection.matchedKeywords,
      storeLevel: levelInfo.level,
      penaltyRisk: levelInfo.penaltyRisk,
      penaltyScore: levelInfo.penaltyScore,
      competitiveness: levelInfo.competitiveness,
      peakSeason: detection.profile.peakSeason,
      categoryCharacteristics: detection.profile.categoryCharacteristics,
      categoryTips:
        overallScore >= 70
          ? detection.profile.categoryTipsGood
          : detection.profile.categoryTipsImprove,
      officialScoreRaw: parsedOfficialScore,
      officialScoreScale,
      hasSellerCentreMetrics: true,
    };
  };

  const handleAnalyze = (saveToHistory = true) => {
    const cleanName = storeName.trim();
    if (!cleanName && !username.trim()) {
      notify('Masukkan nama toko atau username toko terlebih dulu.', 'warning');
      return;
    }

    const displayName = cleanName || `@${normalizeUsername(username)}`;
    const snapshot =
      mode === 'internal'
        ? computeInternalDiagnosis(displayName, username, platform)
        : computeManualDiagnosis(displayName, username, platform, manual);

    setAnalyzedSnapshot(snapshot);
    if (saveToHistory) {
      setHistory((prev) => [snapshot, ...prev].slice(0, 20));
      notify(`Diagnosa kesehatan "${snapshot.storeName}" selesai (Skor ${snapshot.overallScore}/100 · Grade ${snapshot.grade}).`);
    }
  };

  const handleDeleteHistory = (id: string) => {
    confirm({
      title: 'Hapus Riwayat Diagnosa',
      message: 'Hapus hasil diagnosa ini dari daftar riwayat tersimpan?',
      confirmLabel: 'Hapus',
      danger: true,
      onConfirm: () => {
        setHistory((prev) => prev.filter((h) => h.id !== id));
        if (analyzedSnapshot?.id === id) setAnalyzedSnapshot(null);
        notify('Riwayat diagnosa dihapus.', 'info');
      },
    });
  };

  // Compute current active report (auto-preview or saved result)
  const activeReport = analyzedSnapshot;
  const gradeMeta = activeReport ? gradeFromScore(activeReport.overallScore) : null;

  const badDimensions = activeReport
    ? activeReport.dimensions.filter((d) => d.score < 75).sort((a, b) => a.score - b.score)
    : [];
  const goodDimensions = activeReport
    ? activeReport.dimensions.filter((d) => d.score >= 75).sort((a, b) => b.score - a.score)
    : [];

  // Past audits for the same store name/username to display trend delta
  const sameStoreHistory = useMemo(() => {
    if (!activeReport) return [];
    const key = (activeReport.username || activeReport.storeName).toLowerCase();
    return history
      .filter((h) => (h.username || h.storeName).toLowerCase() === key)
      .slice()
      .reverse();
  }, [activeReport, history]);

  const previousScore =
    sameStoreHistory.length >= 2 ? sameStoreHistory[sameStoreHistory.length - 2].overallScore : null;
  const scoreDelta =
    activeReport && previousScore !== null ? activeReport.overallScore - previousScore : null;

  // Chart 1: Radar Chart (6 Health Pillars vs Target 80)
  const radarConfig = useMemo<ChartConfiguration<'radar'> | null>(() => {
    if (!activeReport) return null;
    return {
      type: 'radar',
      data: {
        labels: activeReport.dimensions.map((d) => d.shortLabel),
        datasets: [
          {
            label: activeReport.storeName,
            data: activeReport.dimensions.map((d) => d.score),
            backgroundColor: 'rgba(16, 185, 129, 0.22)',
            borderColor: '#059669',
            borderWidth: 2,
            pointBackgroundColor: '#059669',
            pointRadius: 3.5,
          },
          {
            label: 'Target Ideal (80)',
            data: activeReport.dimensions.map(() => 80),
            backgroundColor: 'rgba(100, 116, 139, 0.06)',
            borderColor: '#94a3b8',
            borderDash: [5, 4],
            borderWidth: 1.5,
            pointRadius: 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          r: {
            min: 0,
            max: 100,
            ticks: {
              stepSize: 20,
              font: { size: 10 },
            },
            pointLabels: {
              font: { size: 11, weight: 'bold' },
            },
            angleLines: { color: 'rgba(148,163,184,0.2)' },
            grid: { color: 'rgba(148,163,184,0.2)' },
          },
        },
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } },
        },
      },
    };
  }, [activeReport]);

  // Chart 2: Pillar Score Bar Chart
  const barConfig = useMemo<ChartConfiguration<'bar'> | null>(() => {
    if (!activeReport) return null;
    return {
      type: 'bar',
      data: {
        labels: activeReport.dimensions.map((d) => d.shortLabel),
        datasets: [
          {
            label: 'Skor Kesehatan (0–100)',
            data: activeReport.dimensions.map((d) => d.score),
            backgroundColor: activeReport.dimensions.map((d) =>
              d.score >= 75 ? '#059669' : d.score >= 50 ? '#d97706' : '#e11d48'
            ),
            borderRadius: 6,
            maxBarThickness: 44,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: {
            min: 0,
            max: 100,
            ticks: { stepSize: 20, font: { size: 11 } },
          },
          x: {
            ticks: { font: { size: 11 } },
          },
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => `Skor: ${ctx.parsed.y}/100`,
            },
          },
        },
      },
    };
  }, [activeReport]);

  // Chart 3: Historical Score Line (when store has >= 2 diagnoses)
  const historyTrendConfig = useMemo<ChartConfiguration<'line'> | null>(() => {
    if (sameStoreHistory.length < 2) return null;
    return {
      type: 'line',
      data: {
        labels: sameStoreHistory.map((h) => formatDateID(h.date)),
        datasets: [
          {
            label: 'Skor Kesehatan',
            data: sameStoreHistory.map((h) => h.overallScore),
            borderColor: '#059669',
            backgroundColor: 'rgba(16, 185, 129, 0.14)',
            fill: true,
            tension: 0.3,
            pointRadius: 4,
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: { min: 0, max: 100, ticks: { stepSize: 20, font: { size: 11 } } },
          x: { ticks: { font: { size: 11 } } },
        },
        plugins: {
          legend: { display: false },
        },
      },
    };
  }, [sameStoreHistory]);

  const handleExportCSV = () => {
    if (!activeReport) return;
    const headers = [
      'Toko',
      'Username',
      'Kategori Terdeteksi',
      'Level Toko',
      'Risiko Penalti',
      'Platform',
      'Tanggal',
      'Aspek Diagnosa',
      'Skor (0-100)',
      'Status',
      'Nilai Saat Ini',
      'Target Sehat',
      'Diagnosa',
      'Rekomendasi',
    ];
    const rows = activeReport.dimensions.map((d) => [
      activeReport.storeName,
      activeReport.username || '-',
      activeReport.categoryLabel || 'Umum / Multi-Kategori',
      activeReport.storeLevel || '-',
      activeReport.penaltyRisk || '-',
      platformLabel(activeReport.platform),
      activeReport.date,
      d.label,
      d.score,
      d.status === 'bagus' ? 'Bagus' : d.status === 'waspada' ? 'Waspada' : 'Perlu Perbaikan',
      d.valueText,
      d.targetText,
      d.why,
      d.recommendation,
    ]);
    downloadCSV(
      `diagnosa_toko_${normalizeUsername(activeReport.storeName || 'store')}_${activeReport.date}.csv`,
      headers,
      rows
    );
    notify('Laporan diagnosa CSV berhasil diunduh.');
  };

  const handleExportExcel = () => {
    if (!activeReport) return;
    const headers = [
      'Kategori',
      'Level Toko',
      'Aspek Diagnosa',
      'Skor',
      'Status',
      'Nilai Saat Ini',
      'Target Sehat',
      'Analisa',
      'Rekomendasi',
    ];
    const rows = activeReport.dimensions.map((d) => [
      activeReport.categoryLabel || 'Umum / Multi-Kategori',
      activeReport.storeLevel || '-',
      d.label,
      d.score,
      d.status === 'bagus' ? 'Bagus' : d.status === 'waspada' ? 'Waspada' : 'Perlu Perbaikan',
      d.valueText,
      d.targetText,
      d.why,
      d.recommendation,
    ]);
    downloadExcel(
      `diagnosa_toko_${normalizeUsername(activeReport.storeName || 'store')}_${activeReport.date}.xlsx`,
      'Diagnosa Toko',
      headers,
      rows
    );
    notify('Laporan diagnosa Excel berhasil diunduh.');
  };

  const cleanUser = normalizeUsername(username);
  const publicUrl = cleanUser
    ? platform === 'tiktok'
      ? `https://www.tiktok.com/@${encodeURIComponent(cleanUser)}`
      : `https://shopee.co.id/${encodeURIComponent(cleanUser)}`
    : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analisa & Diagnosa Kesehatan Toko"
        subtitle="Masukkan nama atau username toko untuk mengecek skor kesehatan, statistik kunci, rekomendasi perbaikan (jika kurang baik), serta panduan mempertahankan performa (jika sudah bagus)."
        actions={
          activeReport ? (
            <div className="flex flex-wrap items-center gap-2 no-print">
              <button
                type="button"
                onClick={handleExportCSV}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Excel
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                PDF
              </button>
            </div>
          ) : undefined
        }
      />

      {/* Input & Store Lookup Panel */}
      <SectionCard
        title="Identitas Toko & Sumber Statistik"
        subtitle="Pilih apakah ingin menganalisa otomatis dari data transaksi toko di aplikasi ini atau memasukkan statistik dari Seller Centre toko mana saja."
      >
        <div className="space-y-4">
          {/* Source Mode Toggle */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 no-print">
            <button
              type="button"
              onClick={() => setMode('internal')}
              className={`text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                mode === 'internal'
                  ? 'border-emerald-600 bg-emerald-50/60 ring-1 ring-emerald-600'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <Activity className="w-4 h-4 text-emerald-700" />
                Otomatis dari Data Aplikasi
              </div>
              <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                Menghitung skor langsung dari transaksi penjualan, stok produk, dan arus kas yang
                sudah Anda catat di SELLERPROFIT PRO.
              </p>
            </button>
            <button
              type="button"
              onClick={() => setMode('manual')}
              className={`text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                mode === 'manual'
                  ? 'border-emerald-600 bg-emerald-50/60 ring-1 ring-emerald-600'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <Store className="w-4 h-4 text-emerald-700" />
                Input Statistik Seller Centre / Audit Toko Lain
              </div>
              <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                Masukkan angka rating, chat, pembatalan, retur, ROAS, dan margin dari Shopee/TikTok
                Seller Centre untuk diagnosa toko mana pun.
              </p>
            </button>
          </div>

          {/* Store Identity Fields */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <FormField label="Nama Toko">
              <TextInput
                value={storeName}
                onChange={setStoreName}
                placeholder="Contoh: Witwitan Official Store"
              />
            </FormField>
            <FormField label="Username Toko (opsional)">
              <TextInput
                value={username}
                onChange={setUsername}
                placeholder="Contoh: witwitan_store"
              />
            </FormField>
            <FormField label="Platform yang Dianalisa">
              <SelectInput
                value={platform}
                onChange={(v) => setPlatform(v as DiagnosisPlatform)}
                options={[
                  { value: 'all', label: 'Semua Platform (Gabungan)' },
                  { value: 'shopee', label: 'Shopee' },
                  { value: 'tiktok', label: 'TikTok Shop' },
                ]}
              />
            </FormField>
          </div>

          {/* Product Keywords & Live Category Detection */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField label="Produk Utama / Kata Kunci (membantu deteksi kategori)">
              <TextInput
                value={productKeywords}
                onChange={setProductKeywords}
                placeholder="Contoh: benih cabai, pupuk NPK, pestisida organik..."
              />
            </FormField>
            <FormField label="Kategori Toko (Otomatis / Koreksi Manual)">
              <SelectInput
                value={manualCategoryId}
                onChange={setManualCategoryId}
                options={[
                  {
                    value: 'auto',
                    label: `Deteksi Otomatis: ${liveDetection.profile.label} (${liveDetection.confidencePct}%)`,
                  },
                  ...ALL_CATEGORY_OPTIONS.map((c) => ({ value: c.id, label: c.label })),
                ]}
              />
            </FormField>
          </div>

          {/* Live Detection Preview Strip */}
          <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/50 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
            <div className="flex items-start gap-2 min-w-0">
              <Tag className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="font-semibold text-slate-900">
                  Kategori Terdeteksi: {liveDetection.profile.label}
                </span>
                <span className="ml-2 text-[11px] font-mono tabular-nums text-emerald-800">
                  Keyakinan {liveDetection.confidencePct}% ({liveDetection.confidenceLabel})
                </span>
                {liveDetection.matchedKeywords.length > 0 && (
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    Kata kunci cocok: {liveDetection.matchedKeywords.join(', ')}
                  </div>
                )}
              </div>
            </div>
            <div className="text-[11px] text-slate-600 whitespace-nowrap shrink-0">
              Target margin kategori: ≥ {liveDetection.profile.benchmarks.netMarginPct}%
            </div>
          </div>

          {/* Optional Official Seller Centre Score for Side-by-Side Comparison */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1 border-t border-slate-100">
            <FormField label="Skala Skor Asli di Seller Centre (opsional)">
              <SelectInput
                value={officialScoreScale}
                onChange={(v) => setOfficialScoreScale(v as OfficialScoreScale)}
                options={[
                  { value: 'none', label: 'Belum diisi (hanya hitung skor bisnis internal)' },
                  { value: 'tiktok_5', label: 'TikTok Shop — Skor Performa (0.0 – 5.0)' },
                  { value: 'shopee_100', label: 'Shopee — Skor Kesehatan Toko (0 – 100)' },
                  { value: 'shopee_penalty', label: 'Shopee — Poin Penalti (0 – 15+)' },
                ]}
              />
            </FormField>
            {officialScoreScale !== 'none' && (
              <FormField
                label={
                  officialScoreScale === 'tiktok_5'
                    ? 'Skor Asli TikTok Shop Anda (contoh: 4.6)'
                    : officialScoreScale === 'shopee_100'
                    ? 'Skor Asli Shopee Anda (contoh: 92)'
                    : 'Poin Penalti Shopee Anda (contoh: 0)'
                }
              >
                <input
                  type="text"
                  inputMode="decimal"
                  value={officialScoreInput}
                  onChange={(e) => setOfficialScoreInput(e.target.value)}
                  placeholder={
                    officialScoreScale === 'tiktok_5'
                      ? 'Masukkan angka 0.0 – 5.0'
                      : officialScoreScale === 'shopee_100'
                      ? 'Masukkan angka 0 – 100'
                      : 'Masukkan jumlah poin penalti'
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono tabular-nums text-slate-900 placeholder:text-slate-400 outline-none focus:border-slate-900"
                />
              </FormField>
            )}
          </div>

          {/* Transparent Data Honesty Notice + Public Storefront Link */}
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[11px] text-amber-950">
            <div className="flex items-start gap-2">
              <Info className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
              <span className="leading-relaxed">
                <strong>Penting — Kenapa skor bisa berbeda dari Seller Centre?</strong> Aplikasi ini{' '}
                tidak dapat menarik skor resmi privat dari Shopee atau TikTok Shop.{' '}
                <strong>Skor Bisnis Internal (0–100)</strong> mengukur kesehatan margin, potongan
                admin, iklan, retur, stok & arus kas — bukan skor SLA resmi marketplace. Isi{' '}
                <em>Skor Asli Seller Centre</em> di atas untuk perbandingan berdampingan yang akurat.
              </span>
            </div>
            {publicUrl && (
              <a
                href={publicUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap shrink-0 no-print"
              >
                <span>Buka Toko Publik</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>

          {/* Import Excel / CSV from Shopee or TikTok Seller Centre */}
          <div className="rounded-xl border border-dashed border-emerald-400/70 bg-emerald-50/40 p-4 space-y-3 no-print">
            <input
              ref={importInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleImportFile}
              className="hidden"
            />
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                  <Upload className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>Import File Excel / CSV Shopee &amp; TikTok Seller Centre</span>
                </div>
                <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                  Unduh laporan <strong>Daftar Pesanan (.xlsx / .csv)</strong> dari Shopee atau
                  TikTok Shop Seller Centre lalu unggah di sini. Omzet, order, pembatalan, retur,
                  keterlambatan kirim, potongan admin, dan kata kunci kategori produk akan terisi
                  otomatis. Semua data diproses langsung di perangkat Anda.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    downloadSellerCentreTemplate();
                    notify('Template Excel berhasil diunduh.', 'info');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Template
                </button>
                <button
                  type="button"
                  disabled={isImporting}
                  onClick={() => importInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {isImporting ? 'Membaca file...' : 'Upload Excel / CSV'}
                </button>
              </div>
            </div>

            {importSummary && (
              <div className="rounded-lg border border-emerald-200 bg-white p-3 text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-slate-900">
                    Hasil Import: {importSummary.fileName}
                    <span className="ml-2 text-[11px] font-normal text-emerald-700">
                      (
                      {importSummary.platform === 'shopee'
                        ? 'Format Shopee'
                        : importSummary.platform === 'tiktok'
                        ? 'Format TikTok Shop'
                        : 'Format Umum'}
                      )
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setImportSummary(null)}
                    className="text-[11px] text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    Tutup ringkasan
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono tabular-nums text-slate-700">
                  <div>
                    <span className="text-slate-500 font-sans block">Baris / Order Unik</span>
                    <strong>
                      {formatNumber(importSummary.totalRows)} /{' '}
                      {formatNumber(importSummary.uniqueOrderCount)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 font-sans block">Periode Data</span>
                    <strong className="font-sans">{importSummary.dateRangeText}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 font-sans block">Batal / Retur</span>
                    <strong>
                      {formatPercent(importSummary.cancellationRatePct)} /{' '}
                      {formatPercent(importSummary.refundRatePct)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 font-sans block">Est. Omzet 30 Hari</span>
                    <strong>{formatMoney(importSummary.monthlyRevenueIdr)}</strong>
                  </div>
                </div>
                <div className="pt-1 border-t border-slate-100 text-[11px] text-slate-600 leading-relaxed space-y-0.5">
                  <div>
                    <span className="font-semibold text-emerald-700">Terisi otomatis:</span>{' '}
                    {importSummary.fieldsFound.join(', ')}.
                  </div>
                  <div>
                    <span className="font-semibold text-amber-700">Perlu cek/isi manual:</span>{' '}
                    {importSummary.fieldsMissing.join(', ')} (tidak ada di export daftar pesanan).
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Manual Seller Centre Metrics Inputs */}
          {mode === 'manual' && (
            <div className="pt-2 border-t border-slate-100 space-y-3">
              <div className="text-xs font-semibold text-slate-900">
                Masukkan Statistik Toko (dari Seller Centre / Halaman Toko)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                <FormField label="Omzet Bulanan (Rp)">
                  <NumberInput
                    value={manual.monthlyRevenueIdr}
                    min={0}
                    step={500000}
                    onChange={(v) => setManual((p) => ({ ...p, monthlyRevenueIdr: v }))}
                  />
                </FormField>
                <FormField label="Jumlah Order / Bln">
                  <NumberInput
                    value={manual.monthlyOrders}
                    min={0}
                    step={10}
                    onChange={(v) => setManual((p) => ({ ...p, monthlyOrders: v }))}
                  />
                </FormField>
                <FormField label="Margin Laba Bersih (%)">
                  <NumberInput
                    value={manual.netMarginPct}
                    min={-100}
                    max={100}
                    step={0.5}
                    onChange={(v) => setManual((p) => ({ ...p, netMarginPct: v }))}
                  />
                </FormField>
                <FormField label="Total Potongan Admin (%)">
                  <NumberInput
                    value={manual.adminFeePct}
                    min={0}
                    max={60}
                    step={0.5}
                    onChange={(v) => setManual((p) => ({ ...p, adminFeePct: v }))}
                  />
                </FormField>
                <FormField label="Rasio Biaya Iklan (%)">
                  <NumberInput
                    value={manual.adsRatioPct}
                    min={0}
                    max={100}
                    step={0.5}
                    onChange={(v) => setManual((p) => ({ ...p, adsRatioPct: v }))}
                  />
                </FormField>
                <FormField label="ROAS Iklan (x)">
                  <NumberInput
                    value={manual.roas}
                    min={0}
                    max={50}
                    step={0.1}
                    onChange={(v) => setManual((p) => ({ ...p, roas: v }))}
                  />
                </FormField>
                <FormField label="Tingkat Retur/Refund (%)">
                  <NumberInput
                    value={manual.refundRatePct}
                    min={0}
                    max={100}
                    step={0.2}
                    onChange={(v) => setManual((p) => ({ ...p, refundRatePct: v }))}
                  />
                </FormField>
                <FormField label="Tingkat Pembatalan (%)">
                  <NumberInput
                    value={manual.cancellationRatePct}
                    min={0}
                    max={100}
                    step={0.2}
                    onChange={(v) => setManual((p) => ({ ...p, cancellationRatePct: v }))}
                  />
                </FormField>
                <FormField label="Keterlambatan Kirim (%)">
                  <NumberInput
                    value={manual.lateShipmentPct}
                    min={0}
                    max={100}
                    step={0.2}
                    onChange={(v) => setManual((p) => ({ ...p, lateShipmentPct: v }))}
                  />
                </FormField>
                <FormField label="Performa Chat (%)">
                  <NumberInput
                    value={manual.chatResponsePct}
                    min={0}
                    max={100}
                    step={1}
                    onChange={(v) => setManual((p) => ({ ...p, chatResponsePct: v }))}
                  />
                </FormField>
                <FormField label="Rating Toko (0–5.0)">
                  <NumberInput
                    value={manual.rating}
                    min={0}
                    max={5}
                    step={0.1}
                    onChange={(v) => setManual((p) => ({ ...p, rating: v }))}
                  />
                </FormField>
                <FormField label="Konversi Penjualan (%)">
                  <NumberInput
                    value={manual.conversionRatePct}
                    min={0}
                    max={100}
                    step={0.1}
                    onChange={(v) => setManual((p) => ({ ...p, conversionRatePct: v }))}
                  />
                </FormField>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 no-print">
            <button
              type="button"
              onClick={() => handleAnalyze(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors cursor-pointer"
            >
              <Activity className="w-4 h-4" />
              Analisa & Diagnosa Toko
            </button>
          </div>
        </div>
      </SectionCard>

      {/* Diagnostic Results */}
      {!activeReport ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-2">
          <Store className="w-8 h-8 mx-auto text-slate-300" />
          <div className="text-sm font-semibold text-slate-900">
            Siap Menganalisa Kesehatan Toko
          </div>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            Isi nama toko atau username di atas, pilih sumber statistik, lalu klik{' '}
            <span className="font-semibold text-slate-700">Analisa & Diagnosa Toko</span> untuk
            melihat skor kesehatan, grafik statistik, dan rekomendasi lengkap.
          </p>
        </div>
      ) : (
        <>
          {/* Overall Score KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatTile
              label={`Indeks Bisnis Internal (${activeReport.grade})`}
              value={`${activeReport.overallScore} / 100`}
              meta={
                scoreDelta !== null
                  ? `Bukan skor resmi platform · ${scoreDelta >= 0 ? '+' : ''}${scoreDelta} poin`
                  : 'Profit, biaya, iklan, retur & kas'
              }
              tone={gradeMeta?.tone || 'neutral'}
            />
            {formatOfficialScore(activeReport.officialScoreRaw, activeReport.officialScoreScale) ? (
              <StatTile
                label="Skor Asli Seller Centre"
                value={
                  formatOfficialScore(
                    activeReport.officialScoreRaw,
                    activeReport.officialScoreScale
                  ) || '-'
                }
                meta={
                  interpretOfficialScore(
                    activeReport.officialScoreRaw,
                    activeReport.officialScoreScale
                  )?.label || 'Diinput dari Seller Centre'
                }
                tone={
                  interpretOfficialScore(
                    activeReport.officialScoreRaw,
                    activeReport.officialScoreScale
                  )?.tone || 'neutral'
                }
              />
            ) : (
              <StatTile
                label="Estimasi Omzet / Bulan"
                value={formatMoney(activeReport.monthlyRevenueIdr)}
                meta={`${platformLabel(activeReport.platform)} · ${formatNumber(activeReport.monthlyOrders)} order/bln`}
              />
            )}
            <StatTile
              label="Margin Laba Bersih"
              value={formatPercent(activeReport.netMarginPct)}
              meta={activeReport.netMarginPct >= 15 ? 'Sehat (≥ 15%)' : 'Target ideal ≥ 15%'}
              tone={
                activeReport.netMarginPct >= 15
                  ? 'positive'
                  : activeReport.netMarginPct >= 7
                  ? 'warning'
                  : 'negative'
              }
            />
            <StatTile
              label="Ringkasan Diagnosa"
              value={`${goodDimensions.length} Bagus · ${badDimensions.length} Perlu Aksi`}
              meta={`${activeReport.mode === 'internal' ? 'Data Internal Aplikasi' : 'Input Seller Centre'} · ${formatDateID(activeReport.date)}`}
              tone={badDimensions.length === 0 ? 'positive' : badDimensions.length >= 3 ? 'negative' : 'warning'}
            />
          </div>

          {/* Executive Verdict Banner */}
          <div
            className={`rounded-xl border p-4 sm:p-5 flex items-start gap-3 ${
              gradeMeta?.tone === 'positive'
                ? 'bg-emerald-50/70 border-emerald-200'
                : gradeMeta?.tone === 'warning'
                ? 'bg-amber-50/70 border-amber-200'
                : 'bg-rose-50/70 border-rose-200'
            }`}
          >
            {gradeMeta?.tone === 'positive' ? (
              <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  gradeMeta?.tone === 'warning' ? 'text-amber-700' : 'text-rose-700'
                }`}
              />
            )}
            <div className="space-y-1 min-w-0">
              <div className="text-sm font-bold text-slate-900">
                Hasil Diagnosa: {activeReport.storeName}
                {activeReport.username ? ` (@${activeReport.username})` : ''} — Grade{' '}
                {activeReport.grade} ({activeReport.statusLabel})
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">{gradeMeta?.summary}</p>
            </div>
          </div>

          {/* Auto-Detected Store Profile Card (Category, Level, Penalty Risk, Competitiveness, Peak Season) */}
          <SectionCard
            title="Profil Deteksi Otomatis Toko"
            subtitle="Deteksi kategori berdasarkan nama/username toko, kata kunci produk, dan katalog (dibandingkan dengan benchmark e-commerce Indonesia)."
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                  <Tag className="w-3.5 h-3.5 text-emerald-700" />
                  Kategori Toko
                </div>
                <div className="text-sm font-bold text-slate-900 mt-1">
                  {activeReport.categoryLabel || 'Umum / Multi-Kategori'}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Keyakinan {activeReport.categoryConfidencePct ?? 45}% (
                  {activeReport.categoryConfidenceLabel || 'Estimasi Umum'})
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                  Potensi Level Toko
                </div>
                <div className="text-sm font-bold text-slate-900 mt-1">
                  {activeReport.hasSellerCentreMetrics === false
                    ? 'Perlu Input Seller Centre'
                    : activeReport.storeLevel || 'Reguler Sehat'}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {activeReport.hasSellerCentreMetrics === false
                    ? 'Pilih mode Seller Centre untuk cek rating/chat/batal'
                    : `Indeks Bisnis ${activeReport.overallScore}/100 · Grade ${activeReport.grade}`}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                  <ShieldAlert
                    className={`w-3.5 h-3.5 ${
                      activeReport.hasSellerCentreMetrics === false
                        ? 'text-slate-400'
                        : activeReport.penaltyRisk === 'Tinggi'
                        ? 'text-rose-600'
                        : activeReport.penaltyRisk === 'Sedang'
                        ? 'text-amber-600'
                        : 'text-emerald-700'
                    }`}
                  />
                  Risiko Penalti Performa
                </div>
                {activeReport.hasSellerCentreMetrics === false ? (
                  <>
                    <div className="text-sm font-bold text-slate-700 mt-1">
                      Belum Diukur
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Butuh data batal, telat kirim & poin penalti
                    </div>
                  </>
                ) : (
                  <>
                    <div
                      className={`text-sm font-bold mt-1 ${
                        activeReport.penaltyRisk === 'Tinggi'
                          ? 'text-rose-700'
                          : activeReport.penaltyRisk === 'Sedang'
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {activeReport.penaltyRisk || 'Rendah'} ({activeReport.penaltyScore ?? 0}/100)
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Estimasi dari retur/batal/telat/rating input Anda
                    </div>
                  </>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                  <Compass className="w-3.5 h-3.5 text-emerald-700" />
                  Daya Saing Kategori
                </div>
                <div className="text-sm font-bold text-slate-900 mt-1">
                  {activeReport.competitiveness || 'Setara Rata-rata'}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  vs standar {activeReport.categoryLabel?.split(',')[0] || 'Umum'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5">
                <div className="font-semibold text-slate-900">
                  Karakteristik & Musim Puncak Kategori
                </div>
                <p className="text-slate-600 leading-relaxed">
                  {activeReport.categoryCharacteristics ||
                    'Menggunakan standar rata-rata marketplace Indonesia.'}
                </p>
                <div className="pt-1 text-slate-700">
                  <span className="font-semibold text-slate-900">Musim Puncak: </span>
                  {activeReport.peakSeason || 'Ramadan, 11.11, dan 12.12'}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5">
                <div className="font-semibold text-slate-900">
                  {activeReport.overallScore >= 70
                    ? `Tips Mempertahankan — ${activeReport.categoryLabel || 'Kategori Toko'}`
                    : `Tips Perbaikan Khusus — ${activeReport.categoryLabel || 'Kategori Toko'}`}
                </div>
                <ul className="list-disc pl-4 space-y-1 text-slate-600 leading-relaxed">
                  {(activeReport.categoryTips || []).map((tip, i) => (
                    <li key={i}>{tip}</li>
                  ))}
                </ul>
              </div>
            </div>
          </SectionCard>

          {/* Visual Statistics Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <SectionCard
              title="Peta Keseimbangan Kesehatan Toko"
              subtitle="Perbandingan skor 6 pilar kesehatan toko terhadap target ideal (80)."
            >
              {radarConfig && <ChartCanvas config={radarConfig} height={290} />}
            </SectionCard>

            <SectionCard
              title="Skor per Aspek Statistik"
              subtitle="Hijau (≥75) sehat & perlu dipertahankan · Kuning (50–74) waspada · Merah (<50) prioritas perbaikan."
            >
              {barConfig && <ChartCanvas config={barConfig} height={290} />}
            </SectionCard>
          </div>

          {/* Historical Score Trend (if re-audited >= 2 times) */}
          {historyTrendConfig && (
            <SectionCard
              title={`Tren Skor Kesehatan — ${activeReport.storeName}`}
              subtitle="Pantau apakah perbaikan yang Anda lakukan berhasil menaikkan kesehatan toko dari waktu ke waktu."
            >
              <ChartCanvas config={historyTrendConfig} height={220} />
            </SectionCard>
          )}

          {/* Actionable Recommendations Split: Improve (Bad/Warning) vs Maintain (Good) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Perlu Diperbaiki */}
            <SectionCard
              title={`Rekomendasi Perbaikan (${badDimensions.length})`}
              subtitle="Langkah konkret untuk mengangkat indikator toko yang masih rendah atau waspada."
            >
              {badDimensions.length === 0 ? (
                <div className="py-8 text-center text-xs text-emerald-700 space-y-1.5">
                  <CheckCircle2 className="w-6 h-6 mx-auto" />
                  <div className="font-semibold">Tidak ada indikator kritis atau waspada!</div>
                  <p className="text-slate-600">
                    Seluruh 6 aspek kesehatan toko berada di zona sehat. Fokus pada panel sebelah
                    kanan untuk mempertahankan dan mengembangkan performa ini.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {badDimensions.map((d) => (
                    <div
                      key={d.key}
                      className={`rounded-xl border p-3.5 space-y-2 ${
                        d.status === 'buruk'
                          ? 'border-rose-200 bg-rose-50/40'
                          : 'border-amber-200 bg-amber-50/40'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-slate-900">{d.label}</div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-600 mt-0.5">
                            Saat ini: {d.valueText} · Target: {d.targetText}
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-mono font-bold tabular-nums px-2 py-0.5 rounded-md shrink-0 ${
                            d.status === 'buruk'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {d.score}/100
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 leading-relaxed">{d.why}</p>
                      <div className="text-xs text-slate-900 leading-relaxed">
                        <span className="font-semibold">Apa yang harus dilakukan: </span>
                        {d.recommendation}
                      </div>
                      <div className="flex justify-end pt-0.5 no-print">
                        <button
                          type="button"
                          onClick={() => onNavigate(d.targetModule)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-900 hover:text-emerald-700 cursor-pointer"
                        >
                          <span>Buka {d.actionLabel}</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>

            {/* Pertahankan & Kembangkan */}
            <SectionCard
              title={`Rekomendasi Pertahankan Performa (${goodDimensions.length})`}
              subtitle="Strategi menjaga keunggulan statistik yang sudah bagus agar tetap stabil dan terus bertumbuh."
            >
              {goodDimensions.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500 space-y-1.5">
                  <TrendingUp className="w-6 h-6 mx-auto text-slate-300" />
                  <div className="font-semibold text-slate-700">
                    Belum ada aspek yang mencapai zona sehat (≥ 75)
                  </div>
                  <p>
                    Terapkan terlebih dulu rekomendasi perbaikan di sebelah kiri, lalu lakukan
                    diagnosa ulang dalam 7–14 hari untuk melihat peningkatan skor.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {goodDimensions.map((d) => (
                    <div
                      key={d.key}
                      className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-slate-900">{d.label}</div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-600 mt-0.5">
                            Saat ini: {d.valueText} · Target: {d.targetText}
                          </div>
                        </div>
                        <span className="text-[11px] font-mono font-bold tabular-nums px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 shrink-0">
                          {d.score}/100
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 leading-relaxed">{d.why}</p>
                      <div className="text-xs text-slate-900 leading-relaxed">
                        <span className="font-semibold">Cara mempertahankan: </span>
                        {d.recommendation}
                      </div>
                      <div className="flex justify-end pt-0.5 no-print">
                        <button
                          type="button"
                          onClick={() => onNavigate(d.targetModule)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                        >
                          <span>Pantau di {d.actionLabel}</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>
          </div>

          {/* Complete Metric Breakdown Table */}
          <SectionCard
            title="Tabel Rincian Statistik & Diagnosa"
            subtitle="Ringkasan seluruh indikator kesehatan toko beserta status dan target ideal."
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pr-4 font-semibold">Aspek</th>
                    <th className="py-2.5 px-3 font-semibold">Nilai Saat Ini</th>
                    <th className="py-2.5 px-3 font-semibold">Target Sehat</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Skor</th>
                    <th className="py-2.5 pl-3 font-semibold text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeReport.dimensions.map((d) => (
                    <tr key={d.key}>
                      <td className="py-2.5 pr-4 font-medium text-slate-900">{d.label}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">
                        {d.valueText}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500">
                        {d.targetText}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold tabular-nums text-right text-slate-900">
                        {d.score}
                      </td>
                      <td className="py-2.5 pl-3 text-right">
                        <span
                          className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                            d.status === 'bagus'
                              ? 'bg-emerald-100 text-emerald-800'
                              : d.status === 'waspada'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {d.status === 'bagus'
                            ? 'Bagus'
                            : d.status === 'waspada'
                            ? 'Waspada'
                            : 'Perlu Perbaikan'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </>
      )}

      {/* Saved Diagnosis History */}
      {history.length > 0 && (
        <SectionCard
          title="Riwayat Diagnosa Toko"
          subtitle="Tersimpan otomatis di perangkat ini. Klik salah satu riwayat untuk membuka kembali hasil diagnosanya."
          className="no-print"
        >
          <div className="divide-y divide-slate-100">
            {history.map((item) => {
              const isSelected = activeReport?.id === item.id;
              return (
                <div
                  key={item.id}
                  className={`py-2.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-2 ${
                    isSelected ? 'opacity-100' : 'opacity-90'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setAnalyzedSnapshot(item);
                      setStoreName(item.storeName);
                      setUsername(item.username);
                      setPlatform(item.platform);
                      setMode(item.mode);
                    }}
                    className="flex items-center gap-3 text-left min-w-0 flex-1 cursor-pointer hover:text-emerald-700"
                  >
                    <History className="w-4 h-4 text-slate-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {item.storeName}
                        {item.username ? ` (@${item.username})` : ''}
                        <span className="ml-2 font-normal text-slate-500">
                          · {platformLabel(item.platform)}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {formatDateID(item.date)} ·{' '}
                        {item.categoryLabel ? `${item.categoryLabel} · ` : ''}
                        {item.mode === 'internal' ? 'Data Aplikasi' : 'Input Seller Centre'}
                        {item.storeLevel ? ` · ${item.storeLevel}` : ''}
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-[11px] font-mono font-bold tabular-nums px-2 py-0.5 rounded-md ${
                        item.overallScore >= 70
                          ? 'bg-emerald-100 text-emerald-800'
                          : item.overallScore >= 50
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {item.overallScore} ({item.grade})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteHistory(item.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      aria-label={`Hapus diagnosa ${item.storeName}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </SectionCard>
      )}
    </div>
  );
}
