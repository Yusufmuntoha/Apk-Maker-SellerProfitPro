import { useMemo, useState } from 'react';
import { ChartConfiguration } from 'chart.js';
import { Plus, Trash2 } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { FilterMarketplace } from '../types';
import {
  daysAgoISO,
  formatDateID,
  formatNumber,
  formatPercent,
  marketplaceLabel,
  safeDiv,
  todayISO,
} from '../utils/format';
import { calculateIndonesianTaxes } from '../utils/tax';
import { ChartCanvas } from '../components/ui/ChartCanvas';
import { EmptyState, FormulaBox, PageHeader, SectionCard, StatTile } from '../components/ui/Primitives';

type TimeGranularity = 'daily' | 'weekly' | 'monthly';

export function DashboardModule({ onOpenAddSale }: { onOpenAddSale: () => void }) {
  const { state, formatMoney, convertAmount, deleteSale, confirm } = useAppStore();
  const currencyCode = state.settings.currencyCode;

  const [dateFrom, setDateFrom] = useState(daysAgoISO(29));
  const [dateTo, setDateTo] = useState(todayISO());
  const [mpFilter, setMpFilter] = useState<FilterMarketplace>('all');
  const [granularity, setGranularity] = useState<TimeGranularity>('daily');

  const filteredSales = useMemo(() => {
    return state.sales.filter((s) => {
      if (dateFrom && s.date < dateFrom) return false;
      if (dateTo && s.date > dateTo) return false;
      if (mpFilter !== 'all' && s.marketplace !== mpFilter) return false;
      return true;
    });
  }, [state.sales, dateFrom, dateTo, mpFilter]);

  const metrics = useMemo(() => {
    let omzet = 0;
    let totalUnit = 0;
    let modalProduk = 0;
    let biayaPacking = 0;
    let biayaMP = 0;
    let biayaIklan = 0;
    let biayaAffiliate = 0;
    let biayaOpsVariabel = 0;
    let diskonSeller = 0;
    let refundTotal = 0;

    for (const s of filteredSales) {
      omzet += s.qty * s.unitPrice;
      totalUnit += s.qty;
      modalProduk += s.qty * s.hppPerUnit;
      biayaPacking += s.qty * s.packingPerUnit;
      biayaMP += s.marketplaceFee;
      biayaIklan += s.adCost;
      biayaAffiliate += s.affiliateFee;
      biayaOpsVariabel += s.operationalCost;
      diskonSeller += s.sellerDiscount;
      refundTotal += s.refundAmount;
    }

    const pendapatanBersih = Math.max(0, omzet - diskonSeller - refundTotal);
    const totalModalDanPacking = modalProduk + biayaPacking;
    const labaKotor = pendapatanBersih - totalModalDanPacking;
    const totalBiayaOperasional = biayaOpsVariabel + biayaPacking;
    const totalPengeluaran = modalProduk + biayaMP + biayaIklan + biayaAffiliate + totalBiayaOperasional;
    const labaBersih = pendapatanBersih - totalPengeluaran;
    const marginBersih = safeDiv(labaBersih, pendapatanBersih) * 100;
    const roiBisnis = safeDiv(labaBersih, totalPengeluaran) * 100;
    const roasIklan = safeDiv(pendapatanBersih, biayaIklan);

    // BEP penjualan dalam Rupiah berdasarkan contribution margin ratio
    const avgVarCostRatio = safeDiv(
      modalProduk + biayaPacking + biayaMP + biayaAffiliate,
      pendapatanBersih,
      0.7
    );
    const cmRatio = Math.max(0.05, 1 - avgVarCostRatio);
    const fixedBasis = biayaIklan + biayaOpsVariabel;
    const bepPenjualan = safeDiv(fixedBasis, cmRatio);

    const tax = calculateIndonesianTaxes({
      grossRevenue: omzet,
      netRevenue: pendapatanBersih,
      netProfitBeforeTax: labaBersih,
      tax: state.settings.tax,
    });

    return {
      omzet,
      pendapatanBersih,
      diskonSeller,
      refundTotal,
      totalUnit,
      modalProduk,
      biayaPacking,
      biayaMP,
      biayaIklan,
      biayaAffiliate,
      biayaOpsVariabel,
      totalBiayaOperasional,
      totalPengeluaran,
      labaKotor,
      labaBersih,
      marginBersih,
      roiBisnis,
      roasIklan,
      bepPenjualan,
      tax,
    };
  }, [filteredSales, state.settings.tax]);

  // Grouped time series for Daily / Weekly / Monthly charts
  const seriesData = useMemo(() => {
    const buckets = new Map<string, { revenue: number; netProfit: number; ops: number; totalExpense: number }>();

    const getBucketKey = (isoDate: string) => {
      if (granularity === 'monthly') return isoDate.slice(0, 7);
      if (granularity === 'weekly') {
        const d = new Date(isoDate + 'T00:00:00');
        const day = d.getDay();
        const diff = d.getDate() - day + (day === 0 ? -6 : 1);
        const monday = new Date(d.setDate(diff));
        return monday.toISOString().slice(0, 10);
      }
      return isoDate;
    };

    for (const s of filteredSales) {
      const key = getBucketKey(s.date);
      const curr = buckets.get(key) || { revenue: 0, netProfit: 0, ops: 0, totalExpense: 0 };
      const rev = Math.max(0, s.qty * s.unitPrice - s.sellerDiscount - s.refundAmount);
      const exp =
        s.qty * s.hppPerUnit +
        s.qty * s.packingPerUnit +
        s.marketplaceFee +
        s.adCost +
        s.affiliateFee +
        s.operationalCost;
      curr.revenue += rev;
      curr.totalExpense += exp;
      curr.netProfit += rev - exp;
      curr.ops += s.operationalCost + s.qty * s.packingPerUnit;
      buckets.set(key, curr);
    }

    const sortedKeys = Array.from(buckets.keys()).sort();
    const labels = sortedKeys.map((k) => {
      if (granularity === 'monthly') return k;
      if (granularity === 'weekly') return `Mgg ${k.slice(5)}`;
      return `${k.slice(8, 10)}/${k.slice(5, 7)}`;
    });

    return {
      labels,
      revenue: sortedKeys.map((k) => buckets.get(k)!.revenue),
      netProfit: sortedKeys.map((k) => buckets.get(k)!.netProfit),
      ops: sortedKeys.map((k) => buckets.get(k)!.ops),
      totalExpense: sortedKeys.map((k) => buckets.get(k)!.totalExpense),
    };
  }, [filteredSales, granularity]);

  const marketplaceComparison = useMemo(() => {
    const groups = {
      shopee: { rev: 0, profit: 0, units: 0 },
      tiktok: { rev: 0, profit: 0, units: 0 },
      lainnya: { rev: 0, profit: 0, units: 0 },
      langsung: { rev: 0, profit: 0, units: 0 },
    };
    for (const s of filteredSales) {
      const g = groups[s.marketplace];
      const rev = Math.max(0, s.qty * s.unitPrice - s.sellerDiscount - s.refundAmount);
      const exp =
        s.qty * s.hppPerUnit +
        s.qty * s.packingPerUnit +
        s.marketplaceFee +
        s.adCost +
        s.affiliateFee +
        s.operationalCost;
      g.rev += rev;
      g.profit += rev - exp;
      g.units += s.qty;
    }
    return groups;
  }, [filteredSales]);

  const revenueChartConfig: ChartConfiguration<'line'> = useMemo(
    () => ({
      type: 'line',
      data: {
        labels: seriesData.labels,
        datasets: [
          {
            label: 'Pendapatan Bersih',
            data: seriesData.revenue.map((v) => convertAmount(v)),
            borderColor: '#0f172a',
            backgroundColor: 'rgba(15, 23, 42, 0.08)',
            borderWidth: 2,
            fill: true,
            tension: 0.3,
            pointRadius: 2.5,
          },
          {
            label: 'Total Pengeluaran',
            data: seriesData.totalExpense.map((v) => convertAmount(v)),
            borderColor: '#94a3b8',
            backgroundColor: 'transparent',
            borderWidth: 1.75,
            borderDash: [5, 4],
            tension: 0.3,
            pointRadius: 2,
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
              label: (ctx) => `${ctx.dataset.label}: ${currencyCode} ${Number(ctx.parsed.y).toLocaleString('id-ID', { maximumFractionDigits: 2 })}`,
            },
          },
        },
        scales: {
          x: { grid: { display: false }, ticks: { font: { size: 11 } } },
          y: {
            grid: { color: '#f1f5f9' },
            ticks: { font: { size: 11 }, callback: (v) => `${Number(v).toLocaleString('id-ID', { notation: 'compact' })}` },
          },
        },
      },
    }),
    [seriesData, currencyCode, convertAmount]
  );

  const profitChartConfig: ChartConfiguration<'bar'> = useMemo(
    () => ({
      type: 'bar',
      data: {
        labels: seriesData.labels,
        datasets: [
          {
            label: 'Laba Bersih',
            data: seriesData.netProfit.map((v) => convertAmount(v)),
            backgroundColor: seriesData.netProfit.map((v) => (v >= 0 ? '#16a34a' : '#dc2626')),
            borderRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => `Laba Bersih: ${currencyCode} ${Number(ctx.parsed.y).toLocaleString('id-ID', { maximumFractionDigits: 2 })}`,
            },
          },
        },
        scales: {
          x: { grid: { display: false }, ticks: { font: { size: 11 } } },
          y: {
            grid: { color: '#f1f5f9' },
            ticks: { font: { size: 11 }, callback: (v) => `${Number(v).toLocaleString('id-ID', { notation: 'compact' })}` },
          },
        },
      },
    }),
    [seriesData, currencyCode, convertAmount]
  );

  const opsChartConfig: ChartConfiguration<'line'> = useMemo(
    () => ({
      type: 'line',
      data: {
        labels: seriesData.labels,
        datasets: [
          {
            label: 'Biaya Operasional & Packing',
            data: seriesData.ops.map((v) => convertAmount(v)),
            borderColor: '#475569',
            backgroundColor: 'rgba(71, 85, 105, 0.12)',
            borderWidth: 2,
            fill: true,
            tension: 0.25,
            pointRadius: 2.5,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => `${currencyCode} ${Number(ctx.parsed.y).toLocaleString('id-ID', { maximumFractionDigits: 2 })}`,
            },
          },
        },
        scales: {
          x: { grid: { display: false }, ticks: { font: { size: 11 } } },
          y: {
            grid: { color: '#f1f5f9' },
            ticks: { font: { size: 11 }, callback: (v) => `${Number(v).toLocaleString('id-ID', { notation: 'compact' })}` },
          },
        },
      },
    }),
    [seriesData, currencyCode, convertAmount]
  );

  const mpChartConfig: ChartConfiguration<'bar'> = useMemo(
    () => ({
      type: 'bar',
      data: {
        labels: ['Shopee', 'TikTok Shop'],
        datasets: [
          {
            label: 'Pendapatan Bersih',
            data: [convertAmount(marketplaceComparison.shopee.rev), convertAmount(marketplaceComparison.tiktok.rev)],
            backgroundColor: '#0f172a',
            borderRadius: 5,
          },
          {
            label: 'Laba Bersih',
            data: [convertAmount(marketplaceComparison.shopee.profit), convertAmount(marketplaceComparison.tiktok.profit)],
            backgroundColor: '#16a34a',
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
              label: (ctx) => `${ctx.dataset.label}: ${currencyCode} ${Number(ctx.parsed.y).toLocaleString('id-ID', { maximumFractionDigits: 2 })}`,
            },
          },
        },
        scales: {
          x: { grid: { display: false } },
          y: {
            grid: { color: '#f1f5f9' },
            ticks: { font: { size: 11 }, callback: (v) => `${Number(v).toLocaleString('id-ID', { notation: 'compact' })}` },
          },
        },
      },
    }),
    [marketplaceComparison, currencyCode, convertAmount]
  );

  const revVsExpConfig: ChartConfiguration<'doughnut'> = useMemo(
    () => ({
      type: 'doughnut',
      data: {
        labels: ['Modal (HPP)', 'Biaya Marketplace', 'Biaya Iklan', 'Affiliate', 'Operasional & Packing', 'Laba Bersih'],
        datasets: [
          {
            data: [
              convertAmount(metrics.modalProduk),
              convertAmount(metrics.biayaMP),
              convertAmount(metrics.biayaIklan),
              convertAmount(metrics.biayaAffiliate),
              convertAmount(metrics.totalBiayaOperasional),
              convertAmount(Math.max(0, metrics.labaBersih)),
            ],
            backgroundColor: ['#0f172a', '#475569', '#64748b', '#94a3b8', '#cbd5e1', '#16a34a'],
            borderWidth: 1,
            borderColor: '#ffffff',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '62%',
        plugins: {
          legend: { position: 'right', labels: { boxWidth: 10, font: { size: 11 } } },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.label}: ${currencyCode} ${Number(ctx.parsed).toLocaleString('id-ID', { maximumFractionDigits: 2 })}`,
            },
          },
        },
      },
    }),
    [metrics, currencyCode, convertAmount]
  );

  const recentSales = useMemo(
    () => [...filteredSales].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 10),
    [filteredSales]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard Utama"
        subtitle={`${state.settings.storeName} · Ringkasan performa penjualan, biaya, profitabilitas, dan titik impas secara real-time.`}
        actions={
          <button
            onClick={onOpenAddSale}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Catat Penjualan
          </button>
        }
      />

      {/* Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500 mr-1">Marketplace:</span>
          {(['all', 'shopee', 'tiktok', 'langsung'] as FilterMarketplace[]).map((mp) => (
            <button
              key={mp}
              onClick={() => setMpFilter(mp)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                mpFilter === mp
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:text-slate-900'
              }`}
            >
              {marketplaceLabel(mp)}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono text-slate-700"
          />
          <span className="text-xs text-slate-400">s/d</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono text-slate-700"
          />
          <button
            onClick={() => {
              setDateFrom(daysAgoISO(6));
              setDateTo(todayISO());
            }}
            className="px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-900 bg-slate-100 rounded-md cursor-pointer"
          >
            7 Hari
          </button>
          <button
            onClick={() => {
              setDateFrom(daysAgoISO(29));
              setDateTo(todayISO());
            }}
            className="px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-900 bg-slate-100 rounded-md cursor-pointer"
          >
            30 Hari
          </button>
        </div>
      </div>

      {/* 12 KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
        <StatTile label="Total Omzet Penjualan" value={formatMoney(metrics.omzet)} meta={`Bersih: ${formatMoney(metrics.pendapatanBersih)}`} />
        <StatTile label="Total Produk Terjual" value={`${formatNumber(metrics.totalUnit)} unit`} meta={`${filteredSales.length} catatan transaksi`} />
        <StatTile label="Total Modal Produk (HPP)" value={formatMoney(metrics.modalProduk)} meta={`${formatPercent(safeDiv(metrics.modalProduk, metrics.omzet) * 100)} dari omzet`} />
        <StatTile label="Total Biaya Marketplace" value={formatMoney(metrics.biayaMP)} meta={`+ Affiliate ${formatMoney(metrics.biayaAffiliate)}`} />
        <StatTile label="Total Biaya Iklan" value={formatMoney(metrics.biayaIklan)} meta={`Rasio iklan ${formatPercent(safeDiv(metrics.biayaIklan, metrics.omzet) * 100)}`} />
        <StatTile label="Total Biaya Operasional" value={formatMoney(metrics.totalBiayaOperasional)} meta={`Termasuk packing ${formatMoney(metrics.biayaPacking)}`} />
        <StatTile label="Total Laba Kotor" value={formatMoney(metrics.labaKotor)} meta={`GPM ${formatPercent(safeDiv(metrics.labaKotor, metrics.pendapatanBersih) * 100)}`} />
        <StatTile
          label="Total Laba Bersih"
          value={formatMoney(metrics.labaBersih)}
          meta={`Est. pajak ${formatMoney(metrics.tax.totalTaxBurden)} (${currencyCode})`}
          tone={metrics.labaBersih >= 0 ? 'positive' : 'negative'}
        />
        <StatTile
          label="Margin Keuntungan Bersih"
          value={formatPercent(metrics.marginBersih)}
          meta={`Target default: ${state.settings.defaultProfitTargetPct}%`}
          tone={metrics.marginBersih >= state.settings.defaultProfitTargetPct ? 'positive' : metrics.marginBersih >= 0 ? 'neutral' : 'negative'}
        />
        <StatTile
          label="ROI Bisnis"
          value={formatPercent(metrics.roiBisnis)}
          meta="Laba bersih ÷ total pengeluaran"
          tone={metrics.roiBisnis >= 0 ? 'positive' : 'negative'}
        />
        <StatTile
          label="ROAS Iklan"
          value={`${metrics.roasIklan.toFixed(2)}x`}
          meta="Pendapatan bersih ÷ biaya iklan"
          tone={metrics.roasIklan >= 4 ? 'positive' : metrics.roasIklan >= 2 ? 'warning' : 'negative'}
        />
        <StatTile
          label="BEP Penjualan"
          value={formatMoney(metrics.bepPenjualan)}
          meta={metrics.pendapatanBersih >= metrics.bepPenjualan ? 'Melampaui titik impas' : 'Di bawah titik impas'}
        />
      </div>

      {/* Primary Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <SectionCard
          title="Grafik Omzet & Pengeluaran"
          subtitle="Perbandingan tren pendapatan bersih terhadap total pengeluaran."
          right={
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
              {([
                { id: 'daily', label: 'Harian' },
                { id: 'weekly', label: 'Mingguan' },
                { id: 'monthly', label: 'Bulanan' },
              ] as { id: TimeGranularity; label: string }[]).map((g) => (
                <button
                  key={g.id}
                  onClick={() => setGranularity(g.id)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded cursor-pointer ${
                    granularity === g.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          }
        >
          {seriesData.labels.length > 0 ? (
            <ChartCanvas config={revenueChartConfig} height={260} />
          ) : (
            <EmptyState title="Belum ada data grafik" description="Catat transaksi penjualan atau ubah filter tanggal untuk menampilkan tren omzet." />
          )}
        </SectionCard>

        <SectionCard
          title="Grafik Laba Bersih"
          subtitle="Hijau menunjukkan laba positif, merah menunjukkan rugi bersih."
        >
          {seriesData.labels.length > 0 ? (
            <ChartCanvas config={profitChartConfig} height={260} />
          ) : (
            <EmptyState title="Belum ada data laba" description="Tambahkan data penjualan untuk memantau profitabilitas harian." />
          )}
        </SectionCard>
      </div>

      {/* Secondary Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <SectionCard title="Grafik Biaya Operasional" subtitle="Tren biaya packing dan operasional variabel.">
          <ChartCanvas config={opsChartConfig} height={220} />
        </SectionCard>

        <SectionCard title="Performa Shopee vs TikTok Shop" subtitle="Perbandingan pendapatan bersih dan laba bersih.">
          <ChartCanvas config={mpChartConfig} height={220} />
        </SectionCard>

        <SectionCard title="Struktur Pendapatan & Pengeluaran" subtitle="Alokasi setiap komponen biaya dan laba bersih.">
          <ChartCanvas config={revVsExpConfig} height={220} />
        </SectionCard>
      </div>

      {/* Formula Reference */}
      <FormulaBox
        items={[
          { label: 'Laba Kotor', formula: 'Pendapatan Bersih - (HPP + Packing)' },
          { label: 'Laba Bersih', formula: 'Pendapatan Bersih - HPP - MP - Iklan - Affiliate - Ops' },
          { label: 'ROI Bisnis', formula: '(Laba Bersih ÷ Total Pengeluaran) × 100%' },
          { label: 'ROAS Iklan', formula: 'Pendapatan Bersih ÷ Total Biaya Iklan' },
          { label: 'Margin Bersih', formula: '(Laba Bersih ÷ Pendapatan Bersih) × 100%' },
          { label: 'BEP Penjualan', formula: 'Biaya Tetap (Iklan+Ops) ÷ Contribution Margin Ratio' },
        ]}
      />

      {/* Recent Transactions Table */}
      <SectionCard
        title="Transaksi Penjualan Terbaru"
        subtitle={`Menampilkan ${recentSales.length} transaksi terbaru sesuai filter aktif.`}
      >
        {recentSales.length === 0 ? (
          <EmptyState
            title="Belum ada transaksi penjualan"
            description="Mulai catat transaksi Shopee atau TikTok Shop untuk melihat analisis otomatis."
            actionLabel="Catat Penjualan Pertama"
            onAction={onOpenAddSale}
          />
        ) : (
          <div className="overflow-x-auto -mx-5 px-5">
            <table className="w-full text-xs text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-medium">
                  <th className="py-2.5 pr-3">Tanggal</th>
                  <th className="py-2.5 pr-3">Produk</th>
                  <th className="py-2.5 pr-3">Channel</th>
                  <th className="py-2.5 pr-3 text-right">Qty</th>
                  <th className="py-2.5 pr-3 text-right">Omzet</th>
                  <th className="py-2.5 pr-3 text-right">Biaya MP</th>
                  <th className="py-2.5 pr-3 text-right">Iklan</th>
                  <th className="py-2.5 pr-3 text-right">Laba Bersih</th>
                  <th className="py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentSales.map((s) => {
                  const gross = s.qty * s.unitPrice;
                  const netRev = Math.max(0, gross - s.sellerDiscount - s.refundAmount);
                  const netProfit =
                    netRev -
                    s.qty * s.hppPerUnit -
                    s.qty * s.packingPerUnit -
                    s.marketplaceFee -
                    s.adCost -
                    s.affiliateFee -
                    s.operationalCost;
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatDateID(s.date)}
                      </td>
                      <td className="py-2.5 pr-3 font-medium text-slate-900">{s.productName}</td>
                      <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">{marketplaceLabel(s.marketplace)}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{s.qty}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatMoney(gross)}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-600">{formatMoney(s.marketplaceFee)}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-600">{formatMoney(s.adCost)}</td>
                      <td className={`py-2.5 pr-3 text-right font-mono font-semibold tabular-nums ${netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {formatMoney(netProfit)}
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          onClick={() =>
                            confirm({
                              title: 'Hapus Transaksi?',
                              message: `Transaksi "${s.productName}" tanggal ${formatDateID(s.date)} akan dihapus permanen.`,
                              confirmLabel: 'Hapus',
                              danger: true,
                              onConfirm: () => deleteSale(s.id),
                            })
                          }
                          className="text-slate-400 hover:text-rose-600 cursor-pointer p-1"
                          aria-label="Hapus transaksi"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
