import { useMemo, useState } from 'react';
import { ChartConfiguration } from 'chart.js';
import { Download, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { formatPercent, safeDiv, todayISO } from '../utils/format';
import { calculateIndonesianTaxes } from '../utils/tax';
import { exportFormattedCSV, exportFormattedExcelWorkbook, printFormattedPDF } from '../utils/export';
import { ChartCanvas } from '../components/ui/ChartCanvas';
import { FormField, FormulaBox, NumberInput, PageHeader, SectionCard, SelectInput, StatTile } from '../components/ui/Primitives';

export function ProfitLossModule() {
  const { state, formatMoney, convertAmount, notify } = useAppStore();
  const { currencyCode, exchangeRates } = state.settings;

  // Pendapatan (basis IDR)
  const [grossSales, setGrossSales] = useState(145000000);
  const [sellerDiscount, setSellerDiscount] = useState(5500000);
  const [refund, setRefund] = useState(2100000);
  const [retur, setRetur] = useState(1400000);

  // Pengeluaran (basis IDR)
  const [hpp, setHpp] = useState(58000000);
  const [marketplaceFee, setMarketplaceFee] = useState(18500000);
  const [packing, setPacking] = useState(3800000);
  const [sellerShipping, setSellerShipping] = useState(2200000);
  const [adCost, setAdCost] = useState(12500000);
  const [affiliateFee, setAffiliateFee] = useState(8200000);
  const [salary, setSalary] = useState(state.settings.monthlyPayrollFixed);
  const [utilities, setUtilities] = useState(1850000);
  const [operational, setOperational] = useState(3600000);
  const [otherExpense, setOtherExpense] = useState(1200000);

  // Pajak Indonesia (mengikuti default pengaturan)
  const [enablePpn, setEnablePpn] = useState(state.settings.tax.enablePpn);
  const [ppnRatePct, setPpnRatePct] = useState(state.settings.tax.ppnRatePct);
  const [ppnMode, setPpnMode] = useState<'exclusive' | 'inclusive'>(state.settings.tax.ppnMode);
  const [enablePphFinal, setEnablePphFinal] = useState(state.settings.tax.enablePphFinalUmkm);
  const [pphFinalPct, setPphFinalPct] = useState(state.settings.tax.pphFinalRatePct);
  const [enableNetTax, setEnableNetTax] = useState(state.settings.tax.enableNetProfitTax);
  const [netTaxPct, setNetTaxPct] = useState(state.settings.tax.netProfitTaxRatePct);

  const loadFromTransactions = () => {
    const rev = state.sales.reduce((sum, s) => sum + s.qty * s.unitPrice, 0);
    const disc = state.sales.reduce((sum, s) => sum + s.sellerDiscount, 0);
    const ref = state.sales.reduce((sum, s) => sum + s.refundAmount, 0);
    const h = state.sales.reduce((sum, s) => sum + s.qty * s.hppPerUnit, 0);
    const mp = state.sales.reduce((sum, s) => sum + s.marketplaceFee, 0);
    const pk = state.sales.reduce((sum, s) => sum + s.qty * s.packingPerUnit, 0);
    const ad = state.sales.reduce((sum, s) => sum + s.adCost, 0);
    const aff = state.sales.reduce((sum, s) => sum + s.affiliateFee, 0);
    const op = state.sales.reduce((sum, s) => sum + s.operationalCost, 0);
    const sal = state.employees.reduce(
      (sum, e) => sum + e.baseSalary + e.salesCommission + e.targetBonus + e.bpjsCost + e.allowance,
      0
    );

    setGrossSales(rev);
    setSellerDiscount(disc);
    setRefund(ref);
    setRetur(0);
    setHpp(h);
    setMarketplaceFee(mp);
    setPacking(pk);
    setAdCost(ad);
    setAffiliateFee(aff);
    setOperational(op);
    setSalary(sal);
    notify('Data laba rugi berhasil ditarik dari transaksi & payroll.');
  };

  const calc = useMemo(() => {
    const netRevenue = grossSales - sellerDiscount - refund - retur;
    const cogs = hpp + packing + sellerShipping;
    const grossProfit = netRevenue - cogs;
    const operatingExpenses = marketplaceFee + adCost + affiliateFee + salary + utilities + operational;
    const operatingProfit = grossProfit - operatingExpenses;
    const totalExpense = cogs + operatingExpenses + otherExpense;
    const netProfitBeforeTax = operatingProfit - otherExpense;

    const tax = calculateIndonesianTaxes({
      grossRevenue: grossSales,
      netRevenue,
      netProfitBeforeTax,
      tax: {
        ...state.settings.tax,
        enablePpn,
        ppnRatePct,
        ppnMode,
        enablePphFinalUmkm: enablePphFinal,
        pphFinalRatePct: pphFinalPct,
        enableNetProfitTax: enableNetTax,
        netProfitTaxRatePct: netTaxPct,
      },
    });

    const gpm = safeDiv(grossProfit, netRevenue) * 100;
    const npmBeforeTax = safeDiv(netProfitBeforeTax, netRevenue) * 100;
    const npmAfterTax = safeDiv(tax.netProfitAfterTax, netRevenue) * 100;
    const roi = safeDiv(tax.netProfitAfterTax, totalExpense + tax.totalTaxBurden) * 100;

    return {
      netRevenue,
      cogs,
      grossProfit,
      operatingExpenses,
      operatingProfit,
      totalExpense,
      netProfitBeforeTax,
      tax,
      gpm,
      npmBeforeTax,
      npmAfterTax,
      roi,
    };
  }, [
    grossSales,
    sellerDiscount,
    refund,
    retur,
    hpp,
    packing,
    sellerShipping,
    marketplaceFee,
    adCost,
    affiliateFee,
    salary,
    utilities,
    operational,
    otherExpense,
    enablePpn,
    ppnRatePct,
    ppnMode,
    enablePphFinal,
    pphFinalPct,
    enableNetTax,
    netTaxPct,
    state.settings.tax,
  ]);

  const pnlRows = useMemo(
    () => [
      ['Penjualan Kotor (Omzet)', grossSales, formatPercent(100)],
      ['Diskon Seller', -sellerDiscount, formatPercent(safeDiv(sellerDiscount, grossSales) * 100)],
      ['Refund & Retur', -(refund + retur), formatPercent(safeDiv(refund + retur, grossSales) * 100)],
      ['Pendapatan Bersih', calc.netRevenue, formatPercent(safeDiv(calc.netRevenue, grossSales) * 100)],
      ['HPP + Packing + Ongkir Seller', -calc.cogs, formatPercent(safeDiv(calc.cogs, grossSales) * 100)],
      ['Laba Kotor', calc.grossProfit, formatPercent(calc.gpm)],
      ['Biaya Marketplace', -marketplaceFee, formatPercent(safeDiv(marketplaceFee, grossSales) * 100)],
      ['Biaya Iklan', -adCost, formatPercent(safeDiv(adCost, grossSales) * 100)],
      ['Komisi Affiliate', -affiliateFee, formatPercent(safeDiv(affiliateFee, grossSales) * 100)],
      ['Gaji Karyawan', -salary, formatPercent(safeDiv(salary, grossSales) * 100)],
      ['Listrik, Internet & Operasional', -(utilities + operational), formatPercent(safeDiv(utilities + operational, grossSales) * 100)],
      ['Biaya Lainnya', -otherExpense, formatPercent(safeDiv(otherExpense, grossSales) * 100)],
      ['Laba Bersih Sebelum Pajak', calc.netProfitBeforeTax, formatPercent(calc.npmBeforeTax)],
      [`PPN (${ppnRatePct}% ${ppnMode})`, enablePpn ? -calc.tax.ppnAmount : 0, enablePpn ? 'Aktif' : 'Nonaktif'],
      [`PPh Final UMKM (${pphFinalPct}%)`, enablePphFinal ? -calc.tax.pphFinalAmount : 0, enablePphFinal ? 'Aktif' : 'Nonaktif'],
      [`PPh atas Laba Bersih`, enableNetTax ? -calc.tax.netProfitTaxAmount : 0, enableNetTax ? 'Aktif' : 'Nonaktif'],
      ['Total Beban Pajak Seller', -calc.tax.totalTaxBurden, formatPercent(calc.tax.effectiveTaxOnRevenuePct)],
      ['Laba Bersih Setelah Pajak', calc.tax.netProfitAfterTax, formatPercent(calc.npmAfterTax)],
    ],
    [
      grossSales,
      sellerDiscount,
      refund,
      retur,
      calc,
      marketplaceFee,
      adCost,
      affiliateFee,
      salary,
      utilities,
      operational,
      otherExpense,
      enablePpn,
      ppnRatePct,
      ppnMode,
      enablePphFinal,
      pphFinalPct,
      enableNetTax,
    ]
  );

  const handleExportCSV = () => {
    exportFormattedCSV(
      `sellerprofit_pnl_${todayISO()}`,
      ['Komponen Laba Rugi', `Nominal (${currencyCode})`, 'Porsi / Status'],
      pnlRows.map((r) => [r[0], Number(convertAmount(Number(r[1])).toFixed(2)), r[2]]),
      [`Laporan Profit & Loss — ${state.settings.storeName}`, `Tanggal: ${todayISO()}`, `Mata Uang: ${currencyCode}`]
    );
    notify('Laporan Profit & Loss berhasil diexport ke CSV.');
  };

  const handleExportExcel = () => {
    exportFormattedExcelWorkbook(
      `sellerprofit_pnl_${todayISO()}`,
      {
        title: 'Laporan Laba Rugi (Profit & Loss) + Pajak',
        storeName: state.settings.storeName,
        currencyCode,
        exchangeRate: exchangeRates[currencyCode],
      },
      [
        {
          sheetName: 'Profit & Loss',
          headers: ['Komponen Laba Rugi', `Nominal (${currencyCode})`, 'Porsi / Status'],
          rows: pnlRows.map((r) => [r[0], Number(convertAmount(Number(r[1])).toFixed(2)), r[2]]),
        },
      ]
    );
    notify('Laporan Profit & Loss berhasil diexport ke Excel (.xlsx).');
  };

  const handleExportPDF = () => {
    printFormattedPDF({
      title: 'Laporan Laba Rugi (Profit & Loss)',
      subtitle: 'Laporan kinerja pendapatan, beban operasional, estimasi pajak Indonesia (PPN & PPh), dan laba bersih.',
      storeName: state.settings.storeName,
      businessName: state.settings.businessName,
      ownerName: state.settings.ownerName,
      logoDataUrl: state.settings.logoDataUrl,
      currencyCode,
      exchangeRates,
      kpis: [
        { label: 'Pendapatan Bersih', value: formatMoney(calc.netRevenue) },
        { label: 'Laba Sebelum Pajak', value: formatMoney(calc.netProfitBeforeTax), note: `NPM ${formatPercent(calc.npmBeforeTax)}` },
        { label: 'Total Pajak Seller', value: formatMoney(calc.tax.totalTaxBurden), note: `${formatPercent(calc.tax.effectiveTaxOnRevenuePct)} omzet` },
        { label: 'Laba Setelah Pajak', value: formatMoney(calc.tax.netProfitAfterTax), note: `NPM ${formatPercent(calc.npmAfterTax)}` },
      ],
      sections: [
        {
          heading: 'Rincian Laba Rugi & Pajak',
          headers: ['Komponen', 'Nominal', 'Porsi / Status'],
          rows: pnlRows,
          moneyCols: [1],
          boldRows: [3, 5, 12, 16, 17],
        },
      ],
      footnote:
        'Catatan Pajak: Jika PPN disetel ke mode Exclusive, PPN dipungut dari pembeli di atas harga jual sehingga tidak mengurangi laba bersih seller. Jika mode Inclusive, PPN dikeluarkan dari pendapatan bersih.',
    });
  };

  const pnlChart: ChartConfiguration<'bar'> = useMemo(
    () => ({
      type: 'bar',
      data: {
        labels: ['Pendapatan Bersih', 'HPP & Packing', 'Biaya Ops & MP', 'Pajak Seller', 'Laba Setelah Pajak'],
        datasets: [
          {
            data: [
              convertAmount(calc.netRevenue),
              convertAmount(calc.cogs),
              convertAmount(calc.operatingExpenses + otherExpense),
              convertAmount(calc.tax.totalTaxBurden),
              convertAmount(calc.tax.netProfitAfterTax),
            ],
            backgroundColor: ['#0f172a', '#64748b', '#94a3b8', '#d97706', calc.tax.netProfitAfterTax >= 0 ? '#16a34a' : '#dc2626'],
            borderRadius: 5,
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
          y: { grid: { color: '#f1f5f9' }, ticks: { font: { size: 11 } } },
        },
      },
    }),
    [calc, otherExpense, currencyCode, convertAmount]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kalkulator Profit & Loss"
        subtitle="Laporan laba rugi terstruktur dengan estimasi pajak Indonesia (PPN & PPh Final UMKM) serta export langsung ke CSV, Excel, dan PDF."
        actions={
          <>
            <button onClick={loadFromTransactions} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
              <Download className="w-3.5 h-3.5" />
              Tarik Data
            </button>
            <button onClick={handleExportCSV} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
              <FileText className="w-3.5 h-3.5" />
              CSV
            </button>
            <button onClick={handleExportExcel} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Excel
            </button>
            <button onClick={handleExportPDF} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer">
              <Printer className="w-3.5 h-3.5" />
              Cetak PDF
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4">
        <StatTile label="Pendapatan Bersih" value={formatMoney(calc.netRevenue)} />
        <StatTile label="Laba Kotor" value={formatMoney(calc.grossProfit)} meta={`GPM ${formatPercent(calc.gpm)}`} />
        <StatTile label="Laba Sebelum Pajak" value={formatMoney(calc.netProfitBeforeTax)} meta={`NPM ${formatPercent(calc.npmBeforeTax)}`} />
        <StatTile label="Total Beban Pajak" value={formatMoney(calc.tax.totalTaxBurden)} meta={`PPN + PPh`} tone={calc.tax.totalTaxBurden > 0 ? 'warning' : 'neutral'} />
        <StatTile label="Laba Setelah Pajak" value={formatMoney(calc.tax.netProfitAfterTax)} meta={`NPM ${formatPercent(calc.npmAfterTax)}`} tone={calc.tax.netProfitAfterTax >= 0 ? 'positive' : 'negative'} />
        <StatTile label="ROI Setelah Pajak" value={formatPercent(calc.roi)} tone={calc.roi >= 0 ? 'positive' : 'negative'} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <SectionCard title="A. Pendapatan (Input dalam IDR)">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Penjualan Kotor (Omzet)"><NumberInput value={grossSales} onChange={setGrossSales} prefix="Rp" /></FormField>
            <FormField label="Diskon Seller"><NumberInput value={sellerDiscount} onChange={setSellerDiscount} prefix="Rp" /></FormField>
            <FormField label="Refund"><NumberInput value={refund} onChange={setRefund} prefix="Rp" /></FormField>
            <FormField label="Retur"><NumberInput value={retur} onChange={setRetur} prefix="Rp" /></FormField>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-200 flex justify-between text-sm font-semibold">
            <span>Pendapatan Bersih ({currencyCode})</span>
            <span className="font-mono tabular-nums">{formatMoney(calc.netRevenue)}</span>
          </div>
        </SectionCard>

        <SectionCard title="B. Pengeluaran (Input dalam IDR)">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="HPP Produk"><NumberInput value={hpp} onChange={setHpp} prefix="Rp" /></FormField>
            <FormField label="Biaya Marketplace"><NumberInput value={marketplaceFee} onChange={setMarketplaceFee} prefix="Rp" /></FormField>
            <FormField label="Biaya Packing"><NumberInput value={packing} onChange={setPacking} prefix="Rp" /></FormField>
            <FormField label="Ongkir Ditanggung Seller"><NumberInput value={sellerShipping} onChange={setSellerShipping} prefix="Rp" /></FormField>
            <FormField label="Biaya Iklan"><NumberInput value={adCost} onChange={setAdCost} prefix="Rp" /></FormField>
            <FormField label="Komisi Affiliate"><NumberInput value={affiliateFee} onChange={setAffiliateFee} prefix="Rp" /></FormField>
            <FormField label="Gaji Karyawan"><NumberInput value={salary} onChange={setSalary} prefix="Rp" /></FormField>
            <FormField label="Listrik & Internet"><NumberInput value={utilities} onChange={setUtilities} prefix="Rp" /></FormField>
            <FormField label="Biaya Operasional"><NumberInput value={operational} onChange={setOperational} prefix="Rp" /></FormField>
            <FormField label="Biaya Lainnya"><NumberInput value={otherExpense} onChange={setOtherExpense} prefix="Rp" /></FormField>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-200 flex justify-between text-sm font-semibold">
            <span>Total Pengeluaran ({currencyCode})</span>
            <span className="font-mono tabular-nums">{formatMoney(calc.totalExpense)}</span>
          </div>
        </SectionCard>
      </div>

      {/* Tax Toggle Section */}
      <SectionCard title="C. Pajak Indonesia (Terintegrasi Otomatis)" subtitle="Aktifkan PPN 11%, PPh Final UMKM 0,5%, atau PPh atas laba bersih sesuai status usaha Anda.">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-2.5 border border-slate-200 rounded-lg p-3.5">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-900 cursor-pointer">
              <input type="checkbox" checked={enablePpn} onChange={(e) => setEnablePpn(e.target.checked)} className="rounded border-slate-300" />
              PPN ({ppnRatePct}%)
            </label>
            <div className="grid grid-cols-2 gap-2">
              <NumberInput value={ppnRatePct} onChange={setPpnRatePct} suffix="%" step={0.5} />
              <SelectInput
                value={ppnMode}
                onChange={(v) => setPpnMode(v as 'exclusive' | 'inclusive')}
                options={[
                  { value: 'exclusive', label: 'Exclusive' },
                  { value: 'inclusive', label: 'Inclusive' },
                ]}
              />
            </div>
            <div className="text-xs font-mono text-slate-600">Estimasi: {formatMoney(calc.tax.ppnAmount)}</div>
          </div>

          <div className="space-y-2.5 border border-slate-200 rounded-lg p-3.5">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-900 cursor-pointer">
              <input type="checkbox" checked={enablePphFinal} onChange={(e) => setEnablePphFinal(e.target.checked)} className="rounded border-slate-300" />
              PPh Final UMKM (Omzet)
            </label>
            <NumberInput value={pphFinalPct} onChange={setPphFinalPct} suffix="%" step={0.1} />
            <div className="text-xs font-mono text-slate-600">Estimasi: {formatMoney(calc.tax.pphFinalAmount)}</div>
          </div>

          <div className="space-y-2.5 border border-slate-200 rounded-lg p-3.5">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-900 cursor-pointer">
              <input type="checkbox" checked={enableNetTax} onChange={(e) => setEnableNetTax(e.target.checked)} className="rounded border-slate-300" />
              PPh Laba Bersih
            </label>
            <NumberInput value={netTaxPct} onChange={setNetTaxPct} suffix="%" step={0.5} />
            <div className="text-xs font-mono text-slate-600">Estimasi: {formatMoney(calc.tax.netProfitTaxAmount)}</div>
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Ringkasan Visual Laba Rugi & Pajak">
        <ChartCanvas config={pnlChart} height={260} />
      </SectionCard>

      <FormulaBox
        items={[
          { label: 'Pendapatan Bersih', formula: 'Penjualan Kotor - Diskon Seller - Refund - Retur' },
          { label: 'Laba Sebelum Pajak', formula: 'Laba Kotor - (MP + Iklan + Aff + Gaji + Utilitas + Ops + Lain)' },
          { label: 'Laba Setelah Pajak', formula: 'Laba Sebelum Pajak - (PPN Inclusive + PPh Final + PPh Laba)' },
          { label: 'ROI Setelah Pajak', formula: '(Laba Setelah Pajak ÷ (Pengeluaran + Pajak)) × 100%' },
        ]}
      />
    </div>
  );
}
