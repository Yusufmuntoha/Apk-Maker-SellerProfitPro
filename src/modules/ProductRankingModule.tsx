import { useMemo, useState } from 'react';
import { ChartConfiguration } from 'chart.js';
import { FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { formatNumber, formatPercent, safeDiv, todayISO } from '../utils/format';
import { exportFormattedCSV, exportFormattedExcelWorkbook, printFormattedPDF } from '../utils/export';
import { ChartCanvas } from '../components/ui/ChartCanvas';
import { EmptyState, PageHeader, SectionCard, StatTile } from '../components/ui/Primitives';

type SortKey = 'netProfit' | 'revenue' | 'netMargin' | 'roi' | 'units';

export function ProductRankingModule() {
  const { state, formatMoney, convertAmount, notify } = useAppStore();
  const { currencyCode, exchangeRates } = state.settings;
  const [sortBy, setSortBy] = useState<SortKey>('netProfit');

  const ranking = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        units: number;
        txCount: number;
        revenue: number;
        hpp: number;
        mpFee: number;
        adCost: number;
        otherCost: number;
      }
    >();

    for (const s of state.sales) {
      const curr = map.get(s.productName) || {
        name: s.productName,
        units: 0,
        txCount: 0,
        revenue: 0,
        hpp: 0,
        mpFee: 0,
        adCost: 0,
        otherCost: 0,
      };
      const netRev = Math.max(0, s.qty * s.unitPrice - s.sellerDiscount - s.refundAmount);
      curr.units += s.qty;
      curr.txCount += 1;
      curr.revenue += netRev;
      curr.hpp += s.qty * s.hppPerUnit;
      curr.mpFee += s.marketplaceFee;
      curr.adCost += s.adCost;
      curr.otherCost += s.qty * s.packingPerUnit + s.affiliateFee + s.operationalCost;
      map.set(s.productName, curr);
    }

    const list = Array.from(map.values()).map((r) => {
      const totalExpense = r.hpp + r.mpFee + r.adCost + r.otherCost;
      const netProfit = r.revenue - totalExpense;
      const netMargin = safeDiv(netProfit, r.revenue) * 100;
      const roi = safeDiv(netProfit, totalExpense) * 100;
      const status =
        netProfit <= 0 || netMargin < 8
          ? 'Perlu Evaluasi'
          : netMargin >= state.settings.defaultProfitTargetPct
          ? 'Unggulan'
          : 'Sehat';
      return { ...r, totalExpense, netProfit, netMargin, roi, status };
    });

    list.sort((a, b) => b[sortBy] - a[sortBy]);
    return list;
  }, [state.sales, state.settings.defaultProfitTargetPct, sortBy]);

  const topProduct = ranking[0];
  const needsReview = ranking.filter((r) => r.status === 'Perlu Evaluasi');

  const handleExportCSV = () => {
    exportFormattedCSV(
      `sellerprofit_performa_produk_${todayISO()}`,
      ['Rank', 'Nama Produk', 'Terjual (Unit)', `Omzet Bersih (${currencyCode})`, `HPP (${currencyCode})`, `Biaya MP (${currencyCode})`, `Biaya Iklan (${currencyCode})`, `Laba Bersih (${currencyCode})`, 'Margin', 'ROI', 'Status'],
      ranking.map((r, i) => [
        i + 1,
        r.name,
        r.units,
        Number(convertAmount(r.revenue).toFixed(2)),
        Number(convertAmount(r.hpp).toFixed(2)),
        Number(convertAmount(r.mpFee).toFixed(2)),
        Number(convertAmount(r.adCost).toFixed(2)),
        Number(convertAmount(r.netProfit).toFixed(2)),
        formatPercent(r.netMargin),
        formatPercent(r.roi),
        r.status,
      ]),
      [`Analisis Performa Produk — ${state.settings.storeName}`, `Tanggal: ${todayISO()}`, `Mata Uang: ${currencyCode}`]
    );
    notify('Analisis performa produk berhasil diexport ke CSV.');
  };

  const handleExportExcel = () => {
    exportFormattedExcelWorkbook(
      `sellerprofit_performa_produk_${todayISO()}`,
      {
        title: 'Analisis Performa & Profitabilitas Produk',
        storeName: state.settings.storeName,
        currencyCode,
        exchangeRate: exchangeRates[currencyCode],
      },
      [
        {
          sheetName: 'Ranking Produk',
          headers: ['Rank', 'Nama Produk', 'Terjual (Unit)', `Omzet Bersih (${currencyCode})`, `HPP (${currencyCode})`, `Biaya MP (${currencyCode})`, `Biaya Iklan (${currencyCode})`, `Laba Bersih (${currencyCode})`, 'Margin', 'ROI', 'Status'],
          rows: ranking.map((r, i) => [
            i + 1,
            r.name,
            r.units,
            Number(convertAmount(r.revenue).toFixed(2)),
            Number(convertAmount(r.hpp).toFixed(2)),
            Number(convertAmount(r.mpFee).toFixed(2)),
            Number(convertAmount(r.adCost).toFixed(2)),
            Number(convertAmount(r.netProfit).toFixed(2)),
            formatPercent(r.netMargin),
            formatPercent(r.roi),
            r.status,
          ]),
        },
      ]
    );
    notify('Analisis performa produk berhasil diexport ke Excel (.xlsx).');
  };

  const handleExportPDF = () => {
    printFormattedPDF({
      title: 'Laporan Analisis Performa Produk',
      subtitle: 'Peringkat produk paling menguntungkan dan daftar produk yang perlu dievaluasi margin maupun biaya iklannya.',
      storeName: state.settings.storeName,
      businessName: state.settings.businessName,
      ownerName: state.settings.ownerName,
      logoDataUrl: state.settings.logoDataUrl,
      currencyCode,
      exchangeRates,
      kpis: [
        { label: 'Total Produk', value: `${ranking.length} SKU` },
        { label: 'Produk Teratas', value: topProduct ? topProduct.name : '-' },
        { label: 'Laba Teratas', value: topProduct ? formatMoney(topProduct.netProfit) : '-' },
        { label: 'Perlu Evaluasi', value: `${needsReview.length} produk` },
      ],
      sections: [
        {
          heading: 'Tabel Ranking Profitabilitas Produk',
          headers: ['#', 'Produk', 'Unit', 'Omzet Bersih', 'Biaya MP', 'Iklan', 'Laba Bersih', 'Margin', 'Status'],
          rows: ranking.map((r, i) => [
            i + 1,
            r.name,
            r.units,
            r.revenue,
            r.mpFee,
            r.adCost,
            r.netProfit,
            formatPercent(r.netMargin),
            r.status,
          ]),
          moneyCols: [3, 4, 5, 6],
        },
      ],
    });
  };

  const chartConfig: ChartConfiguration<'bar'> = useMemo(
    () => ({
      type: 'bar',
      data: {
        labels: ranking.slice(0, 8).map((r) => (r.name.length > 22 ? r.name.slice(0, 22) + '…' : r.name)),
        datasets: [
          {
            label: `Pendapatan Bersih (${currencyCode})`,
            data: ranking.slice(0, 8).map((r) => convertAmount(r.revenue)),
            backgroundColor: '#0f172a',
            borderRadius: 4,
          },
          {
            label: `Laba Bersih (${currencyCode})`,
            data: ranking.slice(0, 8).map((r) => convertAmount(r.netProfit)),
            backgroundColor: ranking.slice(0, 8).map((r) => (r.netProfit >= 0 ? '#16a34a' : '#dc2626')),
            borderRadius: 4,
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
              label: (ctx) => `${ctx.dataset.label}: ${Number(ctx.parsed.y).toLocaleString('id-ID', { maximumFractionDigits: 2 })}`,
            },
          },
        },
        scales: {
          x: { grid: { display: false }, ticks: { font: { size: 10 } } },
          y: { grid: { color: '#f1f5f9' }, ticks: { font: { size: 11 } } },
        },
      },
    }),
    [ranking, currencyCode, convertAmount]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analisis Produk Paling Menguntungkan"
        subtitle="Peringkat performa setiap produk berdasarkan laba bersih, margin, ROI, biaya iklan, dan biaya marketplace."
        actions={
          <>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
            >
              <option value="netProfit">Urutkan: Laba Bersih</option>
              <option value="revenue">Urutkan: Omzet</option>
              <option value="netMargin">Urutkan: Margin Bersih</option>
              <option value="roi">Urutkan: ROI</option>
              <option value="units">Urutkan: Unit Terjual</option>
            </select>
            <button onClick={handleExportCSV} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
              <FileText className="w-3.5 h-3.5" />
              CSV
            </button>
            <button onClick={handleExportExcel} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Excel
            </button>
            <button onClick={handleExportPDF} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer">
              <Printer className="w-3.5 h-3.5" />
              PDF
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatTile label="Total Produk Dianalisis" value={`${ranking.length} produk`} />
        <StatTile
          label="Produk Paling Menguntungkan"
          value={topProduct ? topProduct.name : '-'}
          meta={topProduct ? `Laba ${formatMoney(topProduct.netProfit)}` : 'Belum ada data'}
          tone="positive"
        />
        <StatTile
          label="Perlu Evaluasi Margin"
          value={`${needsReview.length} produk`}
          meta={needsReview.length > 0 ? 'Margin < 8% atau merugi' : 'Seluruh produk sehat'}
          tone={needsReview.length > 0 ? 'warning' : 'positive'}
        />
      </div>

      {ranking.length === 0 ? (
        <EmptyState title="Belum ada data transaksi produk" description="Catat transaksi penjualan terlebih dahulu untuk melihat peringkat profitabilitas produk." />
      ) : (
        <>
          <SectionCard title="Grafik Perbandingan Omzet vs Laba Bersih Produk">
            <ChartCanvas config={chartConfig} height={260} />
          </SectionCard>

          <SectionCard title="Tabel Ranking Profitabilitas Produk">
            <div className="overflow-x-auto -mx-5 px-5">
              <table className="w-full text-xs text-left border-collapse min-w-[900px]">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-medium">
                    <th className="py-2.5 pr-3">Rank</th>
                    <th className="py-2.5 pr-3">Nama Produk</th>
                    <th className="py-2.5 pr-3 text-right">Terjual</th>
                    <th className="py-2.5 pr-3 text-right">Omzet Bersih</th>
                    <th className="py-2.5 pr-3 text-right">HPP</th>
                    <th className="py-2.5 pr-3 text-right">Biaya MP</th>
                    <th className="py-2.5 pr-3 text-right">Biaya Iklan</th>
                    <th className="py-2.5 pr-3 text-right">Laba Bersih</th>
                    <th className="py-2.5 pr-3 text-right">Margin</th>
                    <th className="py-2.5 pr-3 text-right">ROI</th>
                    <th className="py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ranking.map((r, idx) => (
                    <tr key={r.name} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3 font-mono font-semibold text-slate-500">#{idx + 1}</td>
                      <td className="py-2.5 pr-3 font-medium text-slate-900">{r.name}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatNumber(r.units)} u</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatMoney(r.revenue)}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-600">{formatMoney(r.hpp)}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-600">{formatMoney(r.mpFee)}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-600">{formatMoney(r.adCost)}</td>
                      <td className={`py-2.5 pr-3 text-right font-mono font-semibold tabular-nums ${r.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {formatMoney(r.netProfit)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatPercent(r.netMargin)}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatPercent(r.roi)}</td>
                      <td className={`py-2.5 text-right font-medium whitespace-nowrap ${
                        r.status === 'Unggulan' ? 'text-emerald-700' : r.status === 'Perlu Evaluasi' ? 'text-rose-700' : 'text-slate-700'
                      }`}>
                        {r.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </>
      )}
    </div>
  );
}
