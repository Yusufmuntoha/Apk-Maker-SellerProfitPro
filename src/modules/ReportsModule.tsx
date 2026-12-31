import { useMemo, useState } from 'react';
import { FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { FilterMarketplace } from '../types';
import {
  availableStock,
  daysAgoISO,
  formatDateID,
  formatPercent,
  marketplaceLabel,
  safeDiv,
  todayISO,
} from '../utils/format';
import { calculateIndonesianTaxes } from '../utils/tax';
import { exportFormattedCSV, exportFormattedExcelWorkbook, printFormattedPDF } from '../utils/export';
import { EmptyState, PageHeader, SectionCard } from '../components/ui/Primitives';

type ReportTab =
  | 'pnl'
  | 'tax'
  | 'cashflow'
  | 'sales'
  | 'marketplace'
  | 'ads'
  | 'product_profit'
  | 'affiliate'
  | 'stock'
  | 'mp_perf';

const REPORT_TABS: { id: ReportTab; label: string }[] = [
  { id: 'pnl', label: 'Laba Rugi' },
  { id: 'tax', label: 'Pajak Indonesia' },
  { id: 'cashflow', label: 'Arus Kas' },
  { id: 'sales', label: 'Penjualan' },
  { id: 'marketplace', label: 'Biaya Marketplace' },
  { id: 'ads', label: 'Biaya Iklan' },
  { id: 'product_profit', label: 'Keuntungan Produk' },
  { id: 'affiliate', label: 'Komisi Affiliate' },
  { id: 'stock', label: 'Stok' },
  { id: 'mp_perf', label: 'Performa Marketplace' },
];

export function ReportsModule() {
  const { state, formatMoney, convertAmount, notify } = useAppStore();
  const { currencyCode, exchangeRates } = state.settings;

  const [activeTab, setActiveTab] = useState<ReportTab>('pnl');
  const [dateFrom, setDateFrom] = useState(daysAgoISO(29));
  const [dateTo, setDateTo] = useState(todayISO());
  const [mpFilter, setMpFilter] = useState<FilterMarketplace>('all');

  const sales = useMemo(
    () =>
      state.sales.filter((s) => {
        if (dateFrom && s.date < dateFrom) return false;
        if (dateTo && s.date > dateTo) return false;
        if (mpFilter !== 'all' && s.marketplace !== mpFilter) return false;
        return true;
      }),
    [state.sales, dateFrom, dateTo, mpFilter]
  );

  const cashflows = useMemo(
    () =>
      state.cashflows.filter((c) => {
        if (dateFrom && c.date < dateFrom) return false;
        if (dateTo && c.date > dateTo) return false;
        if (mpFilter !== 'all' && c.marketplace && c.marketplace !== mpFilter) return false;
        return true;
      }),
    [state.cashflows, dateFrom, dateTo, mpFilter]
  );

  const reportData = useMemo((): {
    title: string;
    headers: string[];
    rows: (string | number)[][];
    isMoneyCols?: number[];
    boldRows?: number[];
  } => {
    if (activeTab === 'pnl' || activeTab === 'tax') {
      const omzet = sales.reduce((s, r) => s + r.qty * r.unitPrice, 0);
      const disc = sales.reduce((s, r) => s + r.sellerDiscount, 0);
      const ref = sales.reduce((s, r) => s + r.refundAmount, 0);
      const netRev = Math.max(0, omzet - disc - ref);
      const hpp = sales.reduce((s, r) => s + r.qty * r.hppPerUnit, 0);
      const pack = sales.reduce((s, r) => s + r.qty * r.packingPerUnit, 0);
      const mp = sales.reduce((s, r) => s + r.marketplaceFee, 0);
      const ad = sales.reduce((s, r) => s + r.adCost, 0);
      const aff = sales.reduce((s, r) => s + r.affiliateFee, 0);
      const ops = sales.reduce((s, r) => s + r.operationalCost, 0);
      const grossProfit = netRev - hpp - pack;
      const netProfitBeforeTax = grossProfit - mp - ad - aff - ops;
      const tax = calculateIndonesianTaxes({
        grossRevenue: omzet,
        netRevenue: netRev,
        netProfitBeforeTax,
        tax: state.settings.tax,
      });

      if (activeTab === 'tax') {
        return {
          title: 'Laporan Estimasi Pajak Indonesia',
          headers: ['Komponen Pajak', `Nominal (${currencyCode})`, 'Tarif / Status'],
          rows: [
            ['Omzet Bruto Periode', omzet, '100.0%'],
            ['Pendapatan Bersih', netRev, formatPercent(safeDiv(netRev, omzet) * 100)],
            ['DPP PPN', tax.dpp, state.settings.tax.enablePpn ? state.settings.tax.ppnMode : 'Nonaktif'],
            [`PPN (${state.settings.tax.ppnRatePct}%)`, state.settings.tax.enablePpn ? tax.ppnAmount : 0, state.settings.tax.enablePpn ? 'Aktif' : 'Nonaktif'],
            ['Dasar PPh Final UMKM', tax.pphFinalTaxableBase, `${state.settings.tax.pphFinalRatePct}%`],
            [`PPh Final UMKM`, tax.pphFinalAmount, state.settings.tax.enablePphFinalUmkm ? 'Aktif' : 'Nonaktif'],
            ['Laba Bersih Sebelum Pajak', netProfitBeforeTax, formatPercent(safeDiv(netProfitBeforeTax, netRev) * 100)],
            [`PPh Laba Bersih (${tax.netProfitTaxRateEffective.toFixed(1)}%)`, tax.netProfitTaxAmount, state.settings.tax.enableNetProfitTax ? 'Aktif' : 'Nonaktif'],
            ['Total Beban Pajak Seller', tax.totalTaxBurden, formatPercent(tax.effectiveTaxOnRevenuePct)],
            ['Laba Bersih Setelah Pajak', tax.netProfitAfterTax, formatPercent(safeDiv(tax.netProfitAfterTax, netRev) * 100)],
          ],
          isMoneyCols: [1],
          boldRows: [6, 8, 9],
        };
      }

      return {
        title: 'Laporan Laba Rugi',
        headers: ['Komponen', `Nominal (${currencyCode})`, 'Porsi Omzet'],
        rows: [
          ['Penjualan Kotor (Omzet)', omzet, '100.0%'],
          ['Diskon Seller', -disc, formatPercent(safeDiv(disc, omzet) * 100)],
          ['Refund / Retur', -ref, formatPercent(safeDiv(ref, omzet) * 100)],
          ['Pendapatan Bersih', netRev, formatPercent(safeDiv(netRev, omzet) * 100)],
          ['HPP Produk', -hpp, formatPercent(safeDiv(hpp, omzet) * 100)],
          ['Biaya Packing', -pack, formatPercent(safeDiv(pack, omzet) * 100)],
          ['Laba Kotor', grossProfit, formatPercent(safeDiv(grossProfit, netRev) * 100)],
          ['Biaya Marketplace', -mp, formatPercent(safeDiv(mp, omzet) * 100)],
          ['Biaya Iklan', -ad, formatPercent(safeDiv(ad, omzet) * 100)],
          ['Komisi Affiliate', -aff, formatPercent(safeDiv(aff, omzet) * 100)],
          ['Biaya Operasional', -ops, formatPercent(safeDiv(ops, omzet) * 100)],
          ['Laba Sebelum Pajak', netProfitBeforeTax, formatPercent(safeDiv(netProfitBeforeTax, netRev) * 100)],
          ['Estimasi Pajak Seller (PPN/PPh)', -tax.totalTaxBurden, formatPercent(tax.effectiveTaxOnRevenuePct)],
          ['Laba Bersih Setelah Pajak', tax.netProfitAfterTax, formatPercent(safeDiv(tax.netProfitAfterTax, netRev) * 100)],
        ],
        isMoneyCols: [1],
        boldRows: [3, 6, 11, 13],
      };
    }

    if (activeTab === 'cashflow') {
      return {
        title: 'Laporan Arus Kas',
        headers: ['Tanggal', 'Jenis', 'Kategori', 'Keterangan', `Nominal (${currencyCode})`],
        rows: [...cashflows]
          .sort((a, b) => (a.date < b.date ? 1 : -1))
          .map((c) => [formatDateID(c.date), c.type === 'in' ? 'Kas Masuk' : 'Kas Keluar', c.category, c.description, c.type === 'in' ? c.amount : -c.amount]),
        isMoneyCols: [4],
      };
    }

    if (activeTab === 'sales') {
      return {
        title: 'Laporan Penjualan',
        headers: ['Tanggal', 'Produk', 'Marketplace', 'Qty', `Harga (${currencyCode})`, `Omzet (${currencyCode})`, `Diskon (${currencyCode})`, `Laba Bersih (${currencyCode})`],
        rows: [...sales]
          .sort((a, b) => (a.date < b.date ? 1 : -1))
          .map((s) => {
            const gross = s.qty * s.unitPrice;
            const net = Math.max(0, gross - s.sellerDiscount - s.refundAmount);
            const profit = net - s.qty * s.hppPerUnit - s.qty * s.packingPerUnit - s.marketplaceFee - s.adCost - s.affiliateFee - s.operationalCost;
            return [formatDateID(s.date), s.productName, marketplaceLabel(s.marketplace), s.qty, s.unitPrice, gross, s.sellerDiscount, profit];
          }),
        isMoneyCols: [4, 5, 6, 7],
      };
    }

    if (activeTab === 'marketplace') {
      return {
        title: 'Laporan Biaya Marketplace',
        headers: ['Tanggal', 'Marketplace', 'Produk', `Omzet (${currencyCode})`, `Potongan MP (${currencyCode})`, '% dari Omzet'],
        rows: sales.map((s) => {
          const gross = s.qty * s.unitPrice;
          return [formatDateID(s.date), marketplaceLabel(s.marketplace), s.productName, gross, s.marketplaceFee, formatPercent(safeDiv(s.marketplaceFee, gross) * 100)];
        }),
        isMoneyCols: [3, 4],
      };
    }

    if (activeTab === 'ads') {
      return {
        title: 'Laporan Biaya Iklan',
        headers: ['Tanggal', 'Marketplace', 'Produk', `Biaya Iklan (${currencyCode})`, `Pendapatan (${currencyCode})`, 'ROAS'],
        rows: sales.map((s) => {
          const netRev = Math.max(0, s.qty * s.unitPrice - s.sellerDiscount - s.refundAmount);
          return [formatDateID(s.date), marketplaceLabel(s.marketplace), s.productName, s.adCost, netRev, `${safeDiv(netRev, s.adCost).toFixed(2)}x`];
        }),
        isMoneyCols: [3, 4],
      };
    }

    if (activeTab === 'product_profit') {
      const m = new Map<string, { qty: number; rev: number; profit: number }>();
      for (const s of sales) {
        const curr = m.get(s.productName) || { qty: 0, rev: 0, profit: 0 };
        const netRev = Math.max(0, s.qty * s.unitPrice - s.sellerDiscount - s.refundAmount);
        const profit = netRev - s.qty * s.hppPerUnit - s.qty * s.packingPerUnit - s.marketplaceFee - s.adCost - s.affiliateFee - s.operationalCost;
        curr.qty += s.qty;
        curr.rev += netRev;
        curr.profit += profit;
        m.set(s.productName, curr);
      }
      return {
        title: 'Laporan Keuntungan Produk',
        headers: ['Nama Produk', 'Total Qty', `Pendapatan (${currencyCode})`, `Laba Bersih (${currencyCode})`, 'Margin Bersih'],
        rows: Array.from(m.entries())
          .sort((a, b) => b[1].profit - a[1].profit)
          .map(([name, d]) => [name, d.qty, d.rev, d.profit, formatPercent(safeDiv(d.profit, d.rev) * 100)]),
        isMoneyCols: [2, 3],
      };
    }

    if (activeTab === 'affiliate') {
      return {
        title: 'Laporan Komisi Affiliate',
        headers: ['Tanggal', 'Marketplace', 'Produk', `Pendapatan (${currencyCode})`, `Komisi (${currencyCode})`, '% Komisi'],
        rows: sales.map((s) => {
          const netRev = Math.max(0, s.qty * s.unitPrice - s.sellerDiscount - s.refundAmount);
          return [formatDateID(s.date), marketplaceLabel(s.marketplace), s.productName, netRev, s.affiliateFee, formatPercent(safeDiv(s.affiliateFee, netRev) * 100)];
        }),
        isMoneyCols: [3, 4],
      };
    }

    if (activeTab === 'stock') {
      return {
        title: 'Laporan Stok & Nilai Persediaan',
        headers: ['SKU', 'Nama Produk', 'Marketplace', 'Stok Tersedia', 'Min Stok', `HPP (${currencyCode})`, `Nilai Stok (${currencyCode})`],
        rows: state.products.map((p) => {
          const avail = availableStock(p);
          return [p.sku, p.name, marketplaceLabel(p.marketplace), avail, p.minStock, p.hpp, avail * p.hpp];
        }),
        isMoneyCols: [5, 6],
      };
    }

    // mp_perf
    const groups = new Map<string, { orders: number; qty: number; rev: number; mpFee: number; adCost: number; profit: number }>();
    for (const s of sales) {
      const k = marketplaceLabel(s.marketplace);
      const curr = groups.get(k) || { orders: 0, qty: 0, rev: 0, mpFee: 0, adCost: 0, profit: 0 };
      const netRev = Math.max(0, s.qty * s.unitPrice - s.sellerDiscount - s.refundAmount);
      const profit = netRev - s.qty * s.hppPerUnit - s.qty * s.packingPerUnit - s.marketplaceFee - s.adCost - s.affiliateFee - s.operationalCost;
      curr.orders += 1;
      curr.qty += s.qty;
      curr.rev += netRev;
      curr.mpFee += s.marketplaceFee;
      curr.adCost += s.adCost;
      curr.profit += profit;
      groups.set(k, curr);
    }
    return {
      title: 'Laporan Performa Marketplace',
      headers: ['Marketplace', 'Transaksi', 'Unit Terjual', `Pendapatan (${currencyCode})`, `Biaya MP (${currencyCode})`, `Biaya Iklan (${currencyCode})`, `Laba Bersih (${currencyCode})`, 'Margin'],
      rows: Array.from(groups.entries()).map(([mp, d]) => [
        mp,
        d.orders,
        d.qty,
        d.rev,
        d.mpFee,
        d.adCost,
        d.profit,
        formatPercent(safeDiv(d.profit, d.rev) * 100),
      ]),
      isMoneyCols: [3, 4, 5, 6],
    };
  }, [activeTab, sales, cashflows, state.products, state.settings.tax, currencyCode]);

  const convertRowsForSheet = (rows: (string | number)[][], moneyCols?: number[]) =>
    rows.map((r) =>
      r.map((cell, i) => (moneyCols?.includes(i) && typeof cell === 'number' ? Number(convertAmount(cell).toFixed(2)) : cell))
    );

  const handleExportCSV = () => {
    exportFormattedCSV(
      `sellerprofit_${activeTab}_${dateTo}`,
      reportData.headers,
      convertRowsForSheet(reportData.rows, reportData.isMoneyCols),
      [
        `${reportData.title} — ${state.settings.storeName}`,
        `Periode: ${formatDateID(dateFrom)} s/d ${formatDateID(dateTo)} | Marketplace: ${marketplaceLabel(mpFilter)}`,
        `Mata Uang: ${currencyCode} (1 ${currencyCode} = Rp ${exchangeRates[currencyCode].toLocaleString('id-ID')})`,
      ]
    );
    notify(`${reportData.title} berhasil diexport ke CSV.`);
  };

  const handleExportExcel = () => {
    exportFormattedExcelWorkbook(
      `sellerprofit_${activeTab}_${dateTo}`,
      {
        title: reportData.title,
        storeName: state.settings.storeName,
        periodLabel: `${formatDateID(dateFrom)} – ${formatDateID(dateTo)}`,
        currencyCode,
        exchangeRate: exchangeRates[currencyCode],
      },
      [
        {
          sheetName: reportData.title,
          headers: reportData.headers,
          rows: convertRowsForSheet(reportData.rows, reportData.isMoneyCols),
        },
      ]
    );
    notify(`${reportData.title} berhasil diexport ke Excel (.xlsx).`);
  };

  const handlePrintPDF = () => {
    printFormattedPDF({
      title: reportData.title,
      subtitle: `Laporan keuangan resmi untuk channel ${marketplaceLabel(mpFilter)} dengan konversi mata uang ${currencyCode}.`,
      storeName: state.settings.storeName,
      businessName: state.settings.businessName,
      ownerName: state.settings.ownerName,
      logoDataUrl: state.settings.logoDataUrl,
      currencyCode,
      exchangeRates,
      periodLabel: `${formatDateID(dateFrom)} – ${formatDateID(dateTo)}`,
      sections: [
        {
          heading: reportData.title,
          headers: reportData.headers,
          rows: reportData.rows,
          moneyCols: reportData.isMoneyCols,
          boldRows: reportData.boldRows,
        },
      ],
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Laporan Keuangan"
        subtitle={`10 laporan operasional, pajak, dan keuangan siap cetak (PDF) atau export ke CSV dan Excel (.xlsx) dalam mata uang ${currencyCode}.`}
        actions={
          <div className="flex flex-wrap items-center gap-2 no-print">
            <button onClick={handleExportCSV} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
              <FileText className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button onClick={handleExportExcel} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Export Excel
            </button>
            <button onClick={handlePrintPDF} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer">
              <Printer className="w-3.5 h-3.5" />
              Cetak / PDF
            </button>
          </div>
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-white border border-slate-200 rounded-xl p-2 no-print">
        {REPORT_TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === tab.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4 no-print">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500 font-medium">Periode:</span>
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono" />
          <span className="text-xs text-slate-400">s/d</span>
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono" />
        </div>
        <select
          value={mpFilter}
          onChange={(e) => setMpFilter(e.target.value as FilterMarketplace)}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
        >
          <option value="all">Semua Marketplace</option>
          <option value="shopee">Shopee</option>
          <option value="tiktok">TikTok Shop</option>
          <option value="lainnya">Marketplace Lain</option>
          <option value="langsung">Langsung</option>
        </select>
      </div>

      <SectionCard
        title={reportData.title}
        subtitle={`${state.settings.storeName} · Periode ${formatDateID(dateFrom)} – ${formatDateID(dateTo)} · ${marketplaceLabel(mpFilter)}`}
      >
        {reportData.rows.length === 0 ? (
          <EmptyState title="Tidak ada data untuk periode ini" description="Ubah filter tanggal atau marketplace, atau tambahkan data transaksi baru." />
        ) : (
          <div className="overflow-x-auto -mx-5 px-5">
            <table className="w-full text-xs text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-medium">
                  {reportData.headers.map((h, i) => (
                    <th key={h} className={`py-2.5 pr-3 last:pr-0 ${i >= 1 && (reportData.isMoneyCols?.includes(i) || i === reportData.headers.length - 1) ? 'text-right' : ''}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reportData.rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-slate-50">
                    {row.map((cell, cIdx) => {
                      const isMoney = reportData.isMoneyCols?.includes(cIdx) && typeof cell === 'number';
                      const isBoldRow = reportData.boldRows?.includes(rIdx);
                      const isNegative = typeof cell === 'number' && cell < 0;
                      return (
                        <td
                          key={cIdx}
                          className={`py-2.5 pr-3 last:pr-0 ${isBoldRow ? 'font-semibold text-slate-900' : 'text-slate-700'} ${
                            isMoney || cIdx === reportData.headers.length - 1 ? 'text-right font-mono tabular-nums' : ''
                          } ${isMoney && isNegative ? 'text-rose-700' : isMoney && String(row[0]).includes('Setelah Pajak') ? 'text-emerald-700' : ''}`}
                        >
                          {isMoney ? formatMoney(cell as number) : String(cell)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
