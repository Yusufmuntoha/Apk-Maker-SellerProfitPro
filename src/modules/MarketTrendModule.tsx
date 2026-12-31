import { useMemo, useState } from 'react';
import type { ChartConfiguration } from 'chart.js';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  TrendingUp,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import {
  downloadCSV,
  downloadExcel,
  formatCompactCurrency,
  formatNumber,
  formatPercent,
  safeDiv,
  todayISO,
} from '../utils/format';
import { ChartCanvas } from '../components/ui/ChartCanvas';
import { FormField, NumberInput, PageHeader, SectionCard, SelectInput, StatTile } from '../components/ui/Primitives';

type PresetId = 'pessimistic' | 'realistic' | 'optimistic' | 'custom';
type TrendMetric = 'profit' | 'revenue' | 'margin';

interface PlatformAssumption {
  orderGrowthPct: number; // % perubahan jumlah order per bulan
  priceChangePct: number; // % perubahan harga jual rata-rata per bulan
  feeHikePerMonthPct: number; // +poin% kenaikan biaya admin/layanan per bulan
  adsHikePerMonthPct: number; // +poin% kenaikan rasio biaya iklan per bulan
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

// Faktor musiman e-commerce Indonesia (0 = Jan, ..., 11 = Des)
const ID_SEASONALITY = [0.92, 0.94, 1.08, 1.18, 0.96, 0.95, 0.97, 1.02, 1.05, 1.06, 1.24, 1.28];

const PRESETS: Record<Exclude<PresetId, 'custom'>, {
  label: string;
  hppInflationPct: number;
  shopee: PlatformAssumption;
  tiktok: PlatformAssumption;
}> = {
  pessimistic: {
    label: 'Pesimis (Biaya Naik, Persaingan Ketat)',
    hppInflationPct: 1.2,
    shopee: { orderGrowthPct: -2.0, priceChangePct: -0.5, feeHikePerMonthPct: 0.45, adsHikePerMonthPct: 0.55 },
    tiktok: { orderGrowthPct: -1.5, priceChangePct: -1.0, feeHikePerMonthPct: 0.55, adsHikePerMonthPct: 0.65 },
  },
  realistic: {
    label: 'Realistis (Tren Pasar Saat Ini)',
    hppInflationPct: 0.5,
    shopee: { orderGrowthPct: 4.0, priceChangePct: 0.5, feeHikePerMonthPct: 0.25, adsHikePerMonthPct: 0.3 },
    tiktok: { orderGrowthPct: 6.5, priceChangePct: 0.0, feeHikePerMonthPct: 0.35, adsHikePerMonthPct: 0.35 },
  },
  optimistic: {
    label: 'Optimis (Konten & Repeat Order Kuat)',
    hppInflationPct: 0.2,
    shopee: { orderGrowthPct: 9.0, priceChangePct: 1.2, feeHikePerMonthPct: 0.1, adsHikePerMonthPct: 0.1 },
    tiktok: { orderGrowthPct: 14.0, priceChangePct: 0.8, feeHikePerMonthPct: 0.15, adsHikePerMonthPct: 0.15 },
  },
};

function verdictFromMargin(avgMarginPct: number): {
  label: string;
  tone: 'positive' | 'warning' | 'negative';
  desc: string;
} {
  if (avgMarginPct >= 15) {
    return {
      label: 'Sangat Menguntungkan',
      tone: 'positive',
      desc: 'Margin sehat dan cukup tahan menghadapi kenaikan biaya platform.',
    };
  }
  if (avgMarginPct >= 7) {
    return {
      label: 'Masih Menguntungkan',
      tone: 'positive',
      desc: 'Tetap cuan, namun jaga efisiensi iklan dan voucher penjual.',
    };
  }
  if (avgMarginPct >= 0) {
    return {
      label: 'Margin Tipis (Waspada)',
      tone: 'warning',
      desc: 'Rentan rugi jika biaya admin atau CPC iklan naik sedikit saja.',
    };
  }
  return {
    label: 'Berisiko Rugi',
    tone: 'negative',
    desc: 'Proyeksi negatif. Perlu naikkan harga jual atau pangkas biaya iklan/HPP.',
  };
}

interface BaselineStats {
  monthlyOrders: number;
  avgPrice: number;
  avgHpp: number;
  avgPackingOps: number;
  feePct: number;
  adsPct: number;
  affiliatePct: number;
  discountPct: number;
  monthlyRevenue: number;
  monthlyNetProfit: number;
  fromActualSales: boolean;
}

export function MarketTrendModule() {
  const { state, formatMoney, convertAmount, notify } = useAppStore();
  const sym = state.settings.currencySymbol;

  const [horizon, setHorizon] = useState<3 | 6 | 12>(6);
  const [preset, setPreset] = useState<PresetId>('realistic');
  const [metric, setMetric] = useState<TrendMetric>('profit');
  const [useSeasonality, setUseSeasonality] = useState(true);
  const [hppInflationPct, setHppInflationPct] = useState(PRESETS.realistic.hppInflationPct);
  const [shopeeAsm, setShopeeAsm] = useState<PlatformAssumption>(PRESETS.realistic.shopee);
  const [tiktokAsm, setTiktokAsm] = useState<PlatformAssumption>(PRESETS.realistic.tiktok);

  const applyPreset = (id: Exclude<PresetId, 'custom'>) => {
    setPreset(id);
    setHppInflationPct(PRESETS[id].hppInflationPct);
    setShopeeAsm({ ...PRESETS[id].shopee });
    setTiktokAsm({ ...PRESETS[id].tiktok });
  };

  // Compute baseline monthly run-rate from actual recorded sales (or settings fallback)
  const { shopeeBase, tiktokBase, histPeriods, dataDays } = useMemo(() => {
    const sales = state.sales.filter((s) => s.marketplace === 'shopee' || s.marketplace === 'tiktok');
    const uniqueDates = Array.from(new Set(sales.map((s) => s.date))).sort();
    const minDate = uniqueDates[0];
    const maxDate = uniqueDates[uniqueDates.length - 1];
    let spanDays = 30;
    if (minDate && maxDate) {
      const diff = (new Date(maxDate).getTime() - new Date(minDate).getTime()) / (1000 * 60 * 60 * 24) + 1;
      spanDays = Math.max(7, Math.min(365, Math.round(diff)));
    }
    const monthlyFactor = 30 / spanDays;

    const avgProductPrice =
      state.products.length > 0
        ? state.products.reduce((s, p) => s + p.sellingPrice, 0) / state.products.length
        : 120000;
    const avgProductHpp =
      state.products.length > 0
        ? state.products.reduce((s, p) => s + p.hpp, 0) / state.products.length
        : 55000;
    const avgProductPack =
      state.products.length > 0
        ? state.products.reduce((s, p) => s + p.packingCost, 0) / state.products.length
        : 3500;

    const buildBase = (mp: 'shopee' | 'tiktok'): BaselineStats => {
      const rows = sales.filter((s) => s.marketplace === mp);
      if (rows.length === 0) {
        const feeProfile = mp === 'shopee' ? state.settings.shopeeFees : state.settings.tiktokFees;
        const feePct =
          mp === 'shopee'
            ? state.settings.shopeeFees.adminFeePct +
              state.settings.shopeeFees.freeShippingPct +
              state.settings.shopeeFees.promoProgramPct +
              state.settings.shopeeFees.transactionFeePct
            : state.settings.tiktokFees.platformCommissionPct +
              state.settings.tiktokFees.serviceFeePct +
              state.settings.tiktokFees.promoProgramPct +
              state.settings.tiktokFees.extraCommissionPct;
        const adsPct = feeProfile.adsFeePct;
        const affiliatePct =
          mp === 'shopee'
            ? state.settings.shopeeFees.affiliatePct
            : state.settings.tiktokFees.affiliateCreatorPct;
        const orders = 100;
        const rev = orders * avgProductPrice;
        const net =
          rev -
          orders * (avgProductHpp + avgProductPack) -
          rev * ((feePct + adsPct + affiliatePct) / 100);
        return {
          monthlyOrders: orders,
          avgPrice: avgProductPrice,
          avgHpp: avgProductHpp,
          avgPackingOps: avgProductPack,
          feePct,
          adsPct,
          affiliatePct,
          discountPct: 2,
          monthlyRevenue: rev,
          monthlyNetProfit: net,
          fromActualSales: false,
        };
      }

      const qty = rows.reduce((s, r) => s + r.qty, 0);
      const rev = rows.reduce((s, r) => s + r.qty * r.unitPrice, 0);
      const hpp = rows.reduce((s, r) => s + r.qty * r.hppPerUnit, 0);
      const packOps = rows.reduce((s, r) => s + r.qty * r.packingPerUnit + r.operationalCost, 0);
      const mktFee = rows.reduce((s, r) => s + r.marketplaceFee, 0);
      const ads = rows.reduce((s, r) => s + r.adCost, 0);
      const aff = rows.reduce((s, r) => s + r.affiliateFee, 0);
      const disc = rows.reduce((s, r) => s + r.sellerDiscount + r.refundAmount, 0);
      const net = rev - hpp - packOps - mktFee - ads - aff - disc;

      return {
        monthlyOrders: Math.max(1, qty * monthlyFactor),
        avgPrice: safeDiv(rev, qty, avgProductPrice),
        avgHpp: safeDiv(hpp, qty, avgProductHpp),
        avgPackingOps: safeDiv(packOps, qty, avgProductPack),
        feePct: safeDiv(mktFee, rev, 0) * 100,
        adsPct: safeDiv(ads, rev, 0) * 100,
        affiliatePct: safeDiv(aff, rev, 0) * 100,
        discountPct: safeDiv(disc, rev, 0) * 100,
        monthlyRevenue: rev * monthlyFactor,
        monthlyNetProfit: net * monthlyFactor,
        fromActualSales: true,
      };
    };

    // Build historical trend buckets (up to 6 chronological buckets from sales dates)
    const bucketMap = new Map<
      string,
      { label: string; shopeeRev: number; shopeeProfit: number; tiktokRev: number; tiktokProfit: number }
    >();
    const useMonthlyBuckets = spanDays > 45;
    for (const r of sales) {
      const key = useMonthlyBuckets ? r.date.slice(0, 7) : r.date;
      const rev = r.qty * r.unitPrice;
      const profit =
        rev -
        r.qty * (r.hppPerUnit + r.packingPerUnit) -
        r.marketplaceFee -
        r.adCost -
        r.affiliateFee -
        r.sellerDiscount -
        r.operationalCost -
        r.refundAmount;
      const existing = bucketMap.get(key) || {
        label: useMonthlyBuckets
          ? `${MONTH_NAMES[parseInt(key.slice(5, 7), 10) - 1] || key} '${key.slice(2, 4)}`
          : `${r.date.slice(8, 10)}/${r.date.slice(5, 7)}`,
        shopeeRev: 0,
        shopeeProfit: 0,
        tiktokRev: 0,
        tiktokProfit: 0,
      };
      if (r.marketplace === 'shopee') {
        existing.shopeeRev += rev;
        existing.shopeeProfit += profit;
      } else {
        existing.tiktokRev += rev;
        existing.tiktokProfit += profit;
      }
      bucketMap.set(key, existing);
    }

    const sortedBuckets = Array.from(bucketMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([, v]) => v);

    return {
      shopeeBase: buildBase('shopee'),
      tiktokBase: buildBase('tiktok'),
      histPeriods: sortedBuckets,
      dataDays: spanDays,
    };
  }, [state.sales, state.products, state.settings]);

  // Project month-by-month future trend
  const forecastRows = useMemo(() => {
    const now = new Date();
    const monthlyFixedShare =
      (state.settings.monthlyOperationalFixed + state.settings.monthlyPayrollFixed) / 2;

    const projectOne = (base: BaselineStats, asm: PlatformAssumption, step: number, calMonth: number) => {
      const season = useSeasonality ? ID_SEASONALITY[calMonth] : 1;
      const orders = base.monthlyOrders * Math.pow(1 + asm.orderGrowthPct / 100, step) * season;
      const price = base.avgPrice * Math.pow(1 + asm.priceChangePct / 100, step);
      const rev = Math.max(0, orders * price);
      const hpp = orders * base.avgHpp * Math.pow(1 + hppInflationPct / 100, step);
      const packOps = orders * base.avgPackingOps;
      const feePct = Math.max(0, Math.min(45, base.feePct + asm.feeHikePerMonthPct * step));
      const adsPct = Math.max(0, Math.min(40, base.adsPct + asm.adsHikePerMonthPct * step));
      const feeCost = rev * (feePct / 100);
      const adsCost = rev * (adsPct / 100);
      const affCost = rev * (base.affiliatePct / 100);
      const discCost = rev * (base.discountPct / 100);
      const netProfit = rev - hpp - packOps - feeCost - adsCost - affCost - discCost - monthlyFixedShare * 0.25;
      const marginPct = safeDiv(netProfit, rev, 0) * 100;
      return {
        orders,
        rev,
        hpp,
        packOps,
        feePct,
        adsPct,
        feeCost,
        adsCost,
        affCost,
        discCost,
        netProfit,
        marginPct,
      };
    };

    return Array.from({ length: horizon }, (_, idx) => {
      const step = idx + 1;
      const target = new Date(now.getFullYear(), now.getMonth() + step, 1);
      const calMonth = target.getMonth();
      const label = `${MONTH_NAMES[calMonth]} '${String(target.getFullYear()).slice(2)}`;
      const shopee = projectOne(shopeeBase, shopeeAsm, step, calMonth);
      const tiktok = projectOne(tiktokBase, tiktokAsm, step, calMonth);
      const totalRev = shopee.rev + tiktok.rev;
      const totalProfit = shopee.netProfit + tiktok.netProfit;
      const totalMargin = safeDiv(totalProfit, totalRev, 0) * 100;
      return { step, label, calMonth, season: useSeasonality ? ID_SEASONALITY[calMonth] : 1, shopee, tiktok, totalRev, totalProfit, totalMargin };
    });
  }, [horizon, shopeeBase, tiktokBase, shopeeAsm, tiktokAsm, hppInflationPct, useSeasonality, state.settings.monthlyOperationalFixed, state.settings.monthlyPayrollFixed]);

  // Aggregate summary KPIs
  const summary = useMemo(() => {
    const sumShopeeRev = forecastRows.reduce((s, r) => s + r.shopee.rev, 0);
    const sumShopeeProfit = forecastRows.reduce((s, r) => s + r.shopee.netProfit, 0);
    const sumTiktokRev = forecastRows.reduce((s, r) => s + r.tiktok.rev, 0);
    const sumTiktokProfit = forecastRows.reduce((s, r) => s + r.tiktok.netProfit, 0);
    const totalRev = sumShopeeRev + sumTiktokRev;
    const totalProfit = sumShopeeProfit + sumTiktokProfit;
    const shopeeMargin = safeDiv(sumShopeeProfit, sumShopeeRev, 0) * 100;
    const tiktokMargin = safeDiv(sumTiktokProfit, sumTiktokRev, 0) * 100;
    const totalMargin = safeDiv(totalProfit, totalRev, 0) * 100;

    const shopeeFirstLoss = forecastRows.find((r) => r.shopee.netProfit < 0);
    const tiktokFirstLoss = forecastRows.find((r) => r.tiktok.netProfit < 0);

    const last = forecastRows[forecastRows.length - 1];
    const shopeeFeeDelta = last ? last.shopee.feePct - shopeeBase.feePct + (last.shopee.adsPct - shopeeBase.adsPct) : 0;
    const tiktokFeeDelta = last ? last.tiktok.feePct - tiktokBase.feePct + (last.tiktok.adsPct - tiktokBase.adsPct) : 0;

    // Stress test: max extra fee+ads % before margin crosses 0%
    const calcMarginAtExtra = (base: BaselineStats, extraPct: number) => {
      const fixedShare = (state.settings.monthlyOperationalFixed + state.settings.monthlyPayrollFixed) / 8;
      const net =
        base.monthlyRevenue -
        base.monthlyOrders * (base.avgHpp + base.avgPackingOps) -
        base.monthlyRevenue * ((base.feePct + base.adsPct + base.affiliatePct + base.discountPct + extraPct) / 100) -
        fixedShare;
      return safeDiv(net, base.monthlyRevenue, 0) * 100;
    };

    const extraSteps = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20];
    const shopeeTolerance = extraSteps.reduce((maxOk, pct) => (calcMarginAtExtra(shopeeBase, pct) >= 0 ? pct : maxOk), 0);
    const tiktokTolerance = extraSteps.reduce((maxOk, pct) => (calcMarginAtExtra(tiktokBase, pct) >= 0 ? pct : maxOk), 0);

    return {
      sumShopeeRev,
      sumShopeeProfit,
      sumTiktokRev,
      sumTiktokProfit,
      totalRev,
      totalProfit,
      shopeeMargin,
      tiktokMargin,
      totalMargin,
      shopeeFirstLoss,
      tiktokFirstLoss,
      shopeeFeeDelta,
      tiktokFeeDelta,
      extraSteps,
      shopeeStress: extraSteps.map((e) => Number(calcMarginAtExtra(shopeeBase, e).toFixed(1))),
      tiktokStress: extraSteps.map((e) => Number(calcMarginAtExtra(tiktokBase, e).toFixed(1))),
      shopeeTolerance,
      tiktokTolerance,
      verdict: verdictFromMargin(totalMargin),
      shopeeVerdict: verdictFromMargin(shopeeMargin),
      tiktokVerdict: verdictFromMargin(tiktokMargin),
    };
  }, [forecastRows, shopeeBase, tiktokBase, state.settings.monthlyOperationalFixed, state.settings.monthlyPayrollFixed]);

  // Chart 1: Combined Historical Trend + Projected Forecast (Omzet / Laba / Margin)
  const mainTrendConfig = useMemo<ChartConfiguration<'line'>>(() => {
    const histLabels = histPeriods.map((p) => p.label);
    const futureLabels = forecastRows.map((r) => `${r.label}*`);
    const labels = [...histLabels, ...futureLabels];
    const splitIdx = histLabels.length;

    const pickVal = (rev: number, profit: number) => {
      if (metric === 'revenue') return convertAmount(rev);
      if (metric === 'margin') return Number((safeDiv(profit, rev, 0) * 100).toFixed(1));
      return convertAmount(profit);
    };

    const shopeeData = [
      ...histPeriods.map((p) => pickVal(p.shopeeRev, p.shopeeProfit)),
      ...forecastRows.map((r) => pickVal(r.shopee.rev, r.shopee.netProfit)),
    ];
    const tiktokData = [
      ...histPeriods.map((p) => pickVal(p.tiktokRev, p.tiktokProfit)),
      ...forecastRows.map((r) => pickVal(r.tiktok.rev, r.tiktok.netProfit)),
    ];
    const zeroLine = labels.map(() => 0);

    return {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Shopee',
            data: shopeeData,
            borderColor: '#ea580c',
            backgroundColor: 'rgba(234, 88, 12, 0.12)',
            tension: 0.35,
            fill: false,
            borderWidth: 2.5,
            pointRadius: 3.5,
            segment: {
              borderDash: (ctx) => (ctx.p1DataIndex >= splitIdx ? [6, 4] : undefined),
            },
          },
          {
            label: 'TikTok Shop',
            data: tiktokData,
            borderColor: '#0284c7',
            backgroundColor: 'rgba(2, 132, 199, 0.12)',
            tension: 0.35,
            fill: false,
            borderWidth: 2.5,
            pointRadius: 3.5,
            segment: {
              borderDash: (ctx) => (ctx.p1DataIndex >= splitIdx ? [6, 4] : undefined),
            },
          },
          ...(metric !== 'revenue'
            ? [
                {
                  label: 'Batas Untung / Rugi (0)',
                  data: zeroLine,
                  borderColor: 'rgba(225, 29, 72, 0.65)',
                  borderDash: [4, 4],
                  borderWidth: 1.5,
                  pointRadius: 0,
                  fill: false,
                },
              ]
            : []),
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { position: 'top', align: 'end', labels: { boxWidth: 10, font: { size: 11 } } },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const v = Number(ctx.parsed.y ?? 0);
                if (metric === 'margin') return `${ctx.dataset.label}: ${v.toFixed(1)}%`;
                return `${ctx.dataset.label}: ${formatCompactCurrency(v, sym)}`;
              },
            },
          },
        },
        scales: {
          y: {
            ticks: {
              callback: (v) =>
                metric === 'margin' ? `${v}%` : formatCompactCurrency(Number(v), sym),
            },
          },
        },
      },
    };
  }, [histPeriods, forecastRows, metric, convertAmount, sym]);

  // Chart 2: Monthly Net Profit Comparison Bar (Shopee vs TikTok)
  const profitCompareConfig = useMemo<ChartConfiguration<'bar'>>(() => {
    return {
      type: 'bar',
      data: {
        labels: forecastRows.map((r) => r.label),
        datasets: [
          {
            label: 'Laba Bersih Shopee',
            data: forecastRows.map((r) => convertAmount(r.shopee.netProfit)),
            backgroundColor: '#f97316',
            borderRadius: 5,
          },
          {
            label: 'Laba Bersih TikTok Shop',
            data: forecastRows.map((r) => convertAmount(r.tiktok.netProfit)),
            backgroundColor: '#0ea5e9',
            borderRadius: 5,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'top', align: 'end', labels: { boxWidth: 10, font: { size: 11 } } },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.dataset.label}: ${formatCompactCurrency(Number(ctx.parsed.y ?? 0), sym)}`,
            },
          },
        },
        scales: {
          y: {
            ticks: { callback: (v) => formatCompactCurrency(Number(v), sym) },
          },
        },
      },
    };
  }, [forecastRows, convertAmount, sym]);

  // Chart 3: Fee & Ad Pressure Resilience Stress Test
  const stressConfig = useMemo<ChartConfiguration<'line'>>(() => {
    return {
      type: 'line',
      data: {
        labels: summary.extraSteps.map((p) => `+${p}%`),
        datasets: [
          {
            label: 'Margin Shopee (%)',
            data: summary.shopeeStress,
            borderColor: '#ea580c',
            backgroundColor: 'rgba(234, 88, 12, 0.1)',
            tension: 0.3,
            borderWidth: 2.5,
          },
          {
            label: 'Margin TikTok (%)',
            data: summary.tiktokStress,
            borderColor: '#0284c7',
            backgroundColor: 'rgba(2, 132, 199, 0.1)',
            tension: 0.3,
            borderWidth: 2.5,
          },
          {
            label: 'Titik Impas (0%)',
            data: summary.extraSteps.map(() => 0),
            borderColor: 'rgba(225, 29, 72, 0.7)',
            borderDash: [4, 4],
            borderWidth: 1.5,
            pointRadius: 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { position: 'top', align: 'end', labels: { boxWidth: 10, font: { size: 11 } } },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.dataset.label}: ${Number(ctx.parsed.y ?? 0).toFixed(1)}%`,
            },
          },
        },
        scales: {
          y: { ticks: { callback: (v) => `${v}%` } },
        },
      },
    };
  }, [summary]);

  // Chart 4: Cost Structure Comparison (Total Forecast Period)
  const costBreakdownConfig = useMemo<ChartConfiguration<'bar'>>(() => {
    const agg = (pick: 'shopee' | 'tiktok') => ({
      hpp: forecastRows.reduce((s, r) => s + r[pick].hpp, 0),
      fee: forecastRows.reduce((s, r) => s + r[pick].feeCost, 0),
      ads: forecastRows.reduce((s, r) => s + r[pick].adsCost + r[pick].affCost, 0),
      ops: forecastRows.reduce((s, r) => s + r[pick].packOps + r[pick].discCost, 0),
      profit: forecastRows.reduce((s, r) => s + Math.max(0, r[pick].netProfit), 0),
    });
    const sp = agg('shopee');
    const tt = agg('tiktok');

    return {
      type: 'bar',
      data: {
        labels: ['Shopee', 'TikTok Shop'],
        datasets: [
          { label: 'HPP Produk', data: [convertAmount(sp.hpp), convertAmount(tt.hpp)], backgroundColor: '#64748b' },
          { label: 'Biaya Platform', data: [convertAmount(sp.fee), convertAmount(tt.fee)], backgroundColor: '#f59e0b' },
          { label: 'Iklan & Affiliate', data: [convertAmount(sp.ads), convertAmount(tt.ads)], backgroundColor: '#e11d48' },
          { label: 'Packing & Diskon', data: [convertAmount(sp.ops), convertAmount(tt.ops)], backgroundColor: '#94a3b8' },
          { label: 'Laba Bersih', data: [convertAmount(sp.profit), convertAmount(tt.profit)], backgroundColor: '#10b981' },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'top', align: 'end', labels: { boxWidth: 10, font: { size: 11 } } },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.dataset.label}: ${formatCompactCurrency(Number(ctx.parsed.y ?? 0), sym)}`,
            },
          },
        },
        scales: {
          x: { stacked: true },
          y: {
            stacked: true,
            ticks: { callback: (v) => formatCompactCurrency(Number(v), sym) },
          },
        },
      },
    };
  }, [forecastRows, convertAmount, sym]);

  const handleExport = (type: 'csv' | 'excel') => {
    const headers = [
      'Bulan',
      'Faktor Musiman',
      `Omzet Shopee (${sym})`,
      `Laba Shopee (${sym})`,
      'Margin Shopee (%)',
      `Omzet TikTok (${sym})`,
      `Laba TikTok (${sym})`,
      'Margin TikTok (%)',
      `Total Laba Bersih (${sym})`,
      'Status',
    ];
    const rows = forecastRows.map((r) => [
      r.label,
      r.season.toFixed(2),
      Math.round(convertAmount(r.shopee.rev)),
      Math.round(convertAmount(r.shopee.netProfit)),
      r.shopee.marginPct.toFixed(1),
      Math.round(convertAmount(r.tiktok.rev)),
      Math.round(convertAmount(r.tiktok.netProfit)),
      r.tiktok.marginPct.toFixed(1),
      Math.round(convertAmount(r.totalProfit)),
      verdictFromMargin(r.totalMargin).label,
    ]);
    const fname = `prediksi_market_shopee_tiktok_${horizon}bln_${todayISO()}`;
    if (type === 'csv') {
      downloadCSV(`${fname}.csv`, headers, rows);
      notify('Laporan prediksi market (CSV) berhasil diunduh.');
    } else {
      downloadExcel(`${fname}.xlsx`, 'Prediksi Market', headers, rows);
      notify('Laporan prediksi market (Excel) berhasil diunduh.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analisa Market & Prediksi Tren"
        subtitle={`Analisis naik turun penjualan Shopee vs TikTok Shop serta proyeksi kelayakan untung ${horizon} bulan ke depan berdasarkan data transaksi Anda (${dataDays} hari historis).`}
        actions={
          <>
            <button
              type="button"
              onClick={() => handleExport('csv')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => handleExport('excel')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Excel
            </button>
          </>
        }
      />

      {/* Top KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatTile
          label={`Proyeksi Omzet Shopee (${horizon} Bln)`}
          value={formatMoney(summary.sumShopeeRev)}
          meta={`Laba ${formatMoney(summary.sumShopeeProfit)} · Margin ${formatPercent(summary.shopeeMargin)}`}
          tone={summary.shopeeVerdict.tone}
        />
        <StatTile
          label={`Proyeksi Omzet TikTok (${horizon} Bln)`}
          value={formatMoney(summary.sumTiktokRev)}
          meta={`Laba ${formatMoney(summary.sumTiktokProfit)} · Margin ${formatPercent(summary.tiktokMargin)}`}
          tone={summary.tiktokVerdict.tone}
        />
        <StatTile
          label={`Total Laba Bersih (${horizon} Bln)`}
          value={formatMoney(summary.totalProfit)}
          meta={`Dari total omzet ${formatMoney(summary.totalRev)}`}
          tone={summary.totalProfit >= 0 ? 'positive' : 'negative'}
        />
        <StatTile
          label="Kelayakan Jualan ke Depan"
          value={summary.verdict.label}
          meta={`Margin proyeksi rata-rata ${formatPercent(summary.totalMargin)}`}
          tone={summary.verdict.tone}
        />
      </div>

      {/* Main Forecast Controls */}
      <SectionCard
        title="Pengaturan Skenario Pasar (Editable)"
        subtitle="Seluruh asumsi tren pertumbuhan order, harga, inflasi HPP, serta kenaikan biaya marketplace dapat diubah sesuai kondisi pasar terbaru."
        right={
          <div className="flex flex-wrap items-center gap-1.5">
            {(['pessimistic', 'realistic', 'optimistic'] as const).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => applyPreset(id)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium border transition-colors cursor-pointer ${
                  preset === id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                {id === 'pessimistic' ? 'Pesimis' : id === 'realistic' ? 'Realistis' : 'Optimis'}
              </button>
            ))}
          </div>
        }
      >
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* General Forecast Settings */}
          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="text-xs font-semibold text-slate-900">Parameter Proyeksi Umum</div>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Horizon Prediksi">
                <SelectInput
                  value={String(horizon)}
                  onChange={(v) => setHorizon(Number(v) as 3 | 6 | 12)}
                  options={[
                    { value: '3', label: '3 Bulan' },
                    { value: '6', label: '6 Bulan' },
                    { value: '12', label: '12 Bulan' },
                  ]}
                />
              </FormField>
              <FormField label="Inflasi HPP / Bln">
                <NumberInput
                  value={hppInflationPct}
                  onChange={(v) => {
                    setPreset('custom');
                    setHppInflationPct(v);
                  }}
                  suffix="%"
                  min={-10}
                  max={20}
                  step={0.1}
                />
              </FormField>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={useSeasonality}
                onChange={(e) => setUseSeasonality(e.target.checked)}
                className="rounded border-slate-300 accent-emerald-600"
              />
              <span>Sertakan faktor musiman Indonesia (Ramadan, 11.11, 12.12)</span>
            </label>
          </div>

          {/* Shopee Assumptions */}
          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
              <span>Asumsi Pasar Shopee</span>
              <span className="font-mono text-[11px] font-normal text-slate-500">
                Admin+Ads awal: {(shopeeBase.feePct + shopeeBase.adsPct).toFixed(1)}%
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Pertumbuhan Order/Bln">
                <NumberInput
                  value={shopeeAsm.orderGrowthPct}
                  onChange={(v) => {
                    setPreset('custom');
                    setShopeeAsm((p) => ({ ...p, orderGrowthPct: v }));
                  }}
                  suffix="%"
                  min={-50}
                  max={100}
                  step={0.5}
                />
              </FormField>
              <FormField label="Perubahan Harga/Bln">
                <NumberInput
                  value={shopeeAsm.priceChangePct}
                  onChange={(v) => {
                    setPreset('custom');
                    setShopeeAsm((p) => ({ ...p, priceChangePct: v }));
                  }}
                  suffix="%"
                  min={-20}
                  max={20}
                  step={0.2}
                />
              </FormField>
              <FormField label="Kenaikan Admin/Bln">
                <NumberInput
                  value={shopeeAsm.feeHikePerMonthPct}
                  onChange={(v) => {
                    setPreset('custom');
                    setShopeeAsm((p) => ({ ...p, feeHikePerMonthPct: v }));
                  }}
                  suffix="%"
                  min={-2}
                  max={5}
                  step={0.05}
                />
              </FormField>
              <FormField label="Kenaikan Iklan/Bln">
                <NumberInput
                  value={shopeeAsm.adsHikePerMonthPct}
                  onChange={(v) => {
                    setPreset('custom');
                    setShopeeAsm((p) => ({ ...p, adsHikePerMonthPct: v }));
                  }}
                  suffix="%"
                  min={-2}
                  max={5}
                  step={0.05}
                />
              </FormField>
            </div>
          </div>

          {/* TikTok Shop Assumptions */}
          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
              <span>Asumsi Pasar TikTok Shop</span>
              <span className="font-mono text-[11px] font-normal text-slate-500">
                Komisi+Ads awal: {(tiktokBase.feePct + tiktokBase.adsPct).toFixed(1)}%
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Pertumbuhan Order/Bln">
                <NumberInput
                  value={tiktokAsm.orderGrowthPct}
                  onChange={(v) => {
                    setPreset('custom');
                    setTiktokAsm((p) => ({ ...p, orderGrowthPct: v }));
                  }}
                  suffix="%"
                  min={-50}
                  max={100}
                  step={0.5}
                />
              </FormField>
              <FormField label="Perubahan Harga/Bln">
                <NumberInput
                  value={tiktokAsm.priceChangePct}
                  onChange={(v) => {
                    setPreset('custom');
                    setTiktokAsm((p) => ({ ...p, priceChangePct: v }));
                  }}
                  suffix="%"
                  min={-20}
                  max={20}
                  step={0.2}
                />
              </FormField>
              <FormField label="Kenaikan Komisi/Bln">
                <NumberInput
                  value={tiktokAsm.feeHikePerMonthPct}
                  onChange={(v) => {
                    setPreset('custom');
                    setTiktokAsm((p) => ({ ...p, feeHikePerMonthPct: v }));
                  }}
                  suffix="%"
                  min={-2}
                  max={5}
                  step={0.05}
                />
              </FormField>
              <FormField label="Kenaikan Iklan/Bln">
                <NumberInput
                  value={tiktokAsm.adsHikePerMonthPct}
                  onChange={(v) => {
                    setPreset('custom');
                    setTiktokAsm((p) => ({ ...p, adsHikePerMonthPct: v }));
                  }}
                  suffix="%"
                  min={-2}
                  max={5}
                  step={0.05}
                />
              </FormField>
            </div>
          </div>
        </div>
      </SectionCard>

      {/* Main Hero Chart: Historical + Future Forecast */}
      <SectionCard
        title="Grafik Tren Naik Turun & Prediksi Masa Depan (Shopee vs TikTok Shop)"
        subtitle="Garis solid = realisasi penjualan historis Anda. Garis putus-putus (*) = proyeksi masa depan. Di atas garis merah = masih menguntungkan."
        right={
          <div className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-0.5">
            {([
              { id: 'profit', label: 'Laba Bersih' },
              { id: 'revenue', label: 'Omzet' },
              { id: 'margin', label: 'Margin (%)' },
            ] as { id: TrendMetric; label: string }[]).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMetric(m.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                  metric === m.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        }
      >
        <ChartCanvas config={mainTrendConfig} height={310} />
      </SectionCard>

      {/* Secondary Charts Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <SectionCard
          title="Perbandingan Laba Bersih per Bulan"
          subtitle="Melihat platform mana yang diproyeksikan memberi keuntungan terbesar setiap bulan."
        >
          <ChartCanvas config={profitCompareConfig} height={260} />
        </SectionCard>

        <SectionCard
          title="Uji Ketahanan Kenaikan Biaya (Batas Aman)"
          subtitle={`Toleransi tambahan biaya sebelum rugi: Shopee +${summary.shopeeTolerance}% · TikTok Shop +${summary.tiktokTolerance}%`}
        >
          <ChartCanvas config={stressConfig} height={260} />
        </SectionCard>
      </div>

      {/* Cost Breakdown & Data-Driven Verdict */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <SectionCard
          title="Struktur Beban vs Sisa Laba Bersih"
          subtitle={`Total akumulasi ${horizon} bulan ke depan pada kedua platform.`}
        >
          <ChartCanvas config={costBreakdownConfig} height={260} />
        </SectionCard>

        <SectionCard
          title="Kesimpulan & Strategi Berbasis Data"
          subtitle="Rekomendasi matematis berdasarkan margin, tren biaya, dan sensitivitas harga."
        >
          <div className="space-y-3 text-xs">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 flex items-start gap-2.5">
              {summary.totalProfit >= 0 ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1">
                <div className="font-semibold text-slate-900">
                  Verdict Gabungan: {summary.verdict.label}
                </div>
                <p className="text-slate-600 leading-relaxed">{summary.verdict.desc}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-lg border border-slate-200 p-3 space-y-1">
                <div className="flex items-center justify-between font-semibold text-slate-900">
                  <span>Shopee</span>
                  {summary.shopeeMargin >= 0 ? (
                    <ArrowUpRight className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <ArrowDownRight className="w-3.5 h-3.5 text-rose-600" />
                  )}
                </div>
                <div className="text-slate-600">
                  Status: <span className="font-medium text-slate-900">{summary.shopeeVerdict.label}</span>
                </div>
                <div className="text-slate-600">
                  Batas naik biaya: <span className="font-mono font-semibold text-slate-900">+{summary.shopeeTolerance}%</span>
                </div>
                <div className="text-slate-500 text-[11px]">
                  {summary.shopeeFirstLoss
                    ? `Waspada rugi mulai ${summary.shopeeFirstLoss.label}`
                    : `Diproyeksikan tetap untung selama ${horizon} bulan`}
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 p-3 space-y-1">
                <div className="flex items-center justify-between font-semibold text-slate-900">
                  <span>TikTok Shop</span>
                  {summary.tiktokMargin >= 0 ? (
                    <ArrowUpRight className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <ArrowDownRight className="w-3.5 h-3.5 text-rose-600" />
                  )}
                </div>
                <div className="text-slate-600">
                  Status: <span className="font-medium text-slate-900">{summary.tiktokVerdict.label}</span>
                </div>
                <div className="text-slate-600">
                  Batas naik biaya: <span className="font-mono font-semibold text-slate-900">+{summary.tiktokTolerance}%</span>
                </div>
                <div className="text-slate-500 text-[11px]">
                  {summary.tiktokFirstLoss
                    ? `Waspada rugi mulai ${summary.tiktokFirstLoss.label}`
                    : `Diproyeksikan tetap untung selama ${horizon} bulan`}
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-emerald-950 space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                Langkah Penyesuaian Harga yang Disarankan
              </div>
              <p className="text-[11px] leading-relaxed">
                Platform lebih menguntungkan saat ini:{' '}
                <span className="font-semibold">
                  {summary.shopeeMargin >= summary.tiktokMargin ? 'Shopee' : 'TikTok Shop'}
                </span>{' '}
                (selisih margin {formatPercent(Math.abs(summary.shopeeMargin - summary.tiktokMargin))}). Untuk menutup proyeksi kenaikan biaya admin & iklan dalam {horizon} bulan, pertimbangkan penyesuaian harga minimal sekitar{' '}
                <span className="font-mono font-semibold">
                  +{Math.max(0, summary.shopeeFeeDelta).toFixed(1)}%
                </span>{' '}
                di Shopee dan{' '}
                <span className="font-mono font-semibold">
                  +{Math.max(0, summary.tiktokFeeDelta).toFixed(1)}%
                </span>{' '}
                di TikTok Shop (atau alihkan fokus ke SKU bermargin tertinggi & konten organik).
              </p>
            </div>
          </div>
        </SectionCard>
      </div>

      {/* Forecast Data Table */}
      <SectionCard
        title={`Tabel Proyeksi Bulanan (${horizon} Bulan ke Depan)`}
        subtitle="Gunakan tombol CSV atau Excel di bagian atas untuk mengunduh proyeksi lengkap."
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse min-w-[760px]">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-medium">
                <th className="py-2.5 pr-3">Bulan</th>
                <th className="py-2.5 px-2 text-right">Indeks Musim</th>
                <th className="py-2.5 px-2 text-right">Omzet Shopee</th>
                <th className="py-2.5 px-2 text-right">Laba Shopee</th>
                <th className="py-2.5 px-2 text-right">Omzet TikTok</th>
                <th className="py-2.5 px-2 text-right">Laba TikTok</th>
                <th className="py-2.5 px-2 text-right">Total Laba Bersih</th>
                <th className="py-2.5 px-2 text-right">Margin</th>
                <th className="py-2.5 pl-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {forecastRows.map((r) => {
                const v = verdictFromMargin(r.totalMargin);
                return (
                  <tr key={r.label} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-medium text-slate-900 whitespace-nowrap">{r.label}</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-500">
                      {formatNumber(r.season * 100, 0)}%
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700">
                      {formatMoney(r.shopee.rev)}
                    </td>
                    <td
                      className={`py-2.5 px-2 text-right font-mono tabular-nums font-medium ${
                        r.shopee.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {formatMoney(r.shopee.netProfit)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700">
                      {formatMoney(r.tiktok.rev)}
                    </td>
                    <td
                      className={`py-2.5 px-2 text-right font-mono tabular-nums font-medium ${
                        r.tiktok.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {formatMoney(r.tiktok.netProfit)}
                    </td>
                    <td
                      className={`py-2.5 px-2 text-right font-mono tabular-nums font-semibold ${
                        r.totalProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {formatMoney(r.totalProfit)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700">
                      {formatPercent(r.totalMargin)}
                    </td>
                    <td
                      className={`py-2.5 pl-2 font-medium whitespace-nowrap ${
                        v.tone === 'positive'
                          ? 'text-emerald-700'
                          : v.tone === 'warning'
                          ? 'text-amber-700'
                          : 'text-rose-700'
                      }`}
                    >
                      {v.label}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {(!shopeeBase.fromActualSales || !tiktokBase.fromActualSales) && (
          <p className="mt-3 text-[11px] text-slate-500">
            Catatan: Karena salah satu platform belum memiliki transaksi historis yang tercatat, proyeksi platform tersebut sementara menggunakan rata-rata harga/HPP produk dan tarif biaya default Anda.
          </p>
        )}
      </SectionCard>
    </div>
  );
}
