import { useMemo, useState } from 'react';
import { ChartConfiguration } from 'chart.js';
import { AlertTriangle, Download, FileSpreadsheet, FileText, Printer, Save } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { TaxSettings } from '../types';
import { formatPercent, todayISO } from '../utils/format';
import { calculateIndonesianTaxes, UMKM_ANNUAL_THRESHOLD_IDR, UMKM_MAX_OMZET_IDR } from '../utils/tax';
import { exportFormattedCSV, exportFormattedExcelWorkbook, printFormattedPDF } from '../utils/export';
import { ChartCanvas } from '../components/ui/ChartCanvas';
import { FormField, FormulaBox, NumberInput, PageHeader, SectionCard, SelectInput, StatTile } from '../components/ui/Primitives';

export function TaxCalculatorModule() {
  const { state, updateSettings, formatMoney, convertAmount, notify } = useAppStore();
  const { currencyCode, exchangeRates } = state.settings;

  const [taxConfig, setTaxConfig] = useState<TaxSettings>(state.settings.tax);
  const [grossRevenue, setGrossRevenue] = useState(145000000);
  const [netRevenue, setNetRevenue] = useState(136000000);
  const [netProfitBeforeTax, setNetProfitBeforeTax] = useState(28500000);

  const loadFromTransactions = () => {
    const gross = state.sales.reduce((s, r) => s + r.qty * r.unitPrice, 0);
    const disc = state.sales.reduce((s, r) => s + r.sellerDiscount, 0);
    const ref = state.sales.reduce((s, r) => s + r.refundAmount, 0);
    const netRev = Math.max(0, gross - disc - ref);
    const totalExp = state.sales.reduce(
      (s, r) =>
        s +
        r.qty * r.hppPerUnit +
        r.qty * r.packingPerUnit +
        r.marketplaceFee +
        r.adCost +
        r.affiliateFee +
        r.operationalCost,
      0
    );
    setGrossRevenue(gross);
    setNetRevenue(netRev);
    setNetProfitBeforeTax(netRev - totalExp);
    notify('Data omzet dan laba berhasil ditarik dari transaksi penjualan.');
  };

  const result = useMemo(
    () =>
      calculateIndonesianTaxes({
        grossRevenue,
        netRevenue,
        netProfitBeforeTax,
        tax: taxConfig,
      }),
    [grossRevenue, netRevenue, netProfitBeforeTax, taxConfig]
  );

  // Perbandingan PPh Final UMKM 0.5% vs PPh Badan (Pasal 31E 11%)
  const comparison = useMemo(() => {
    const umkmTax = calculateIndonesianTaxes({
      grossRevenue,
      netRevenue,
      netProfitBeforeTax,
      tax: { ...taxConfig, enablePpn: false, enablePphFinalUmkm: true, enableNetProfitTax: false },
    }).pphFinalAmount;
    const corporateFacilityTax = calculateIndonesianTaxes({
      grossRevenue,
      netRevenue,
      netProfitBeforeTax,
      tax: { ...taxConfig, enablePpn: false, enablePphFinalUmkm: false, enableNetProfitTax: true, netProfitTaxRatePct: 22, applyUmkmFacility50: true },
    }).netProfitTaxAmount;
    const corporateFullTax = calculateIndonesianTaxes({
      grossRevenue,
      netRevenue,
      netProfitBeforeTax,
      tax: { ...taxConfig, enablePpn: false, enablePphFinalUmkm: false, enableNetProfitTax: true, netProfitTaxRatePct: 22, applyUmkmFacility50: false },
    }).netProfitTaxAmount;
    return { umkmTax, corporateFacilityTax, corporateFullTax };
  }, [grossRevenue, netRevenue, netProfitBeforeTax, taxConfig]);

  const chartConfig: ChartConfiguration<'bar'> = useMemo(
    () => ({
      type: 'bar',
      data: {
        labels: ['PPN', 'PPh Final UMKM', 'PPh Laba Bersih', 'Total Beban Pajak', 'Laba Setelah Pajak'],
        datasets: [
          {
            label: `Nilai (${currencyCode})`,
            data: [
              convertAmount(result.ppnAmount),
              convertAmount(result.pphFinalAmount),
              convertAmount(result.netProfitTaxAmount),
              convertAmount(result.totalTaxBurden),
              convertAmount(result.netProfitAfterTax),
            ],
            backgroundColor: ['#475569', '#0f172a', '#64748b', '#dc2626', result.netProfitAfterTax >= 0 ? '#16a34a' : '#dc2626'],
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
    [result, currencyCode, convertAmount]
  );

  const handleSaveDefaults = () => {
    updateSettings({ tax: taxConfig });
    notify('Pengaturan pajak Indonesia disimpan sebagai default.');
  };

  const getExportRows = () => [
    ['Omzet Bruto', grossRevenue, formatPercent(100)],
    ['Pendapatan Bersih (Setelah Diskon & Refund)', netRevenue, formatPercent(grossRevenue > 0 ? (netRevenue / grossRevenue) * 100 : 0)],
    ['DPP (Dasar Pengenaan Pajak PPN)', result.dpp, `${taxConfig.ppnMode === 'inclusive' ? 'Inclusive' : 'Exclusive'}`],
    [`PPN (${taxConfig.ppnRatePct}%)`, taxConfig.enablePpn ? result.ppnAmount : 0, taxConfig.enablePpn ? 'Aktif' : 'Nonaktif'],
    ['Omzet Bebas PPh Final UMKM (Sisa Rp 500jt OP)', result.pphFinalExemptApplied, taxConfig.umkmEntityType === 'individual' ? 'Orang Pribadi' : 'Badan'],
    ['Dasar PPh Final UMKM', result.pphFinalTaxableBase, `${taxConfig.pphFinalRatePct}%`],
    [`PPh Final UMKM (${taxConfig.pphFinalRatePct}%)`, result.pphFinalAmount, taxConfig.enablePphFinalUmkm ? 'Aktif' : 'Nonaktif'],
    ['Laba Bersih Sebelum Pajak', netProfitBeforeTax, formatPercent(grossRevenue > 0 ? (netProfitBeforeTax / grossRevenue) * 100 : 0)],
    [`PPh Laba Bersih (${result.netProfitTaxRateEffective.toFixed(1)}%)`, result.netProfitTaxAmount, taxConfig.enableNetProfitTax ? 'Aktif' : 'Nonaktif'],
    ['Total Beban Pajak Seller', result.totalTaxBurden, formatPercent(result.effectiveTaxOnRevenuePct)],
    ['Laba Bersih Setelah Pajak', result.netProfitAfterTax, formatPercent(grossRevenue > 0 ? (result.netProfitAfterTax / grossRevenue) * 100 : 0)],
  ];

  const handleExportCSV = () => {
    exportFormattedCSV(
      `sellerprofit_pajak_${todayISO()}`,
      ['Komponen Perhitungan Pajak', `Nominal (${currencyCode})`, 'Keterangan / Tarif'],
      getExportRows().map((r) => [r[0], Number(convertAmount(Number(r[1])).toFixed(2)), r[2]]),
      [`Laporan Perhitungan Pajak Indonesia — ${state.settings.storeName}`, `Tanggal: ${todayISO()}`, `Mata Uang: ${currencyCode}`]
    );
    notify('Laporan pajak berhasil diexport ke CSV.');
  };

  const handleExportExcel = () => {
    exportFormattedExcelWorkbook(
      `sellerprofit_pajak_${todayISO()}`,
      {
        title: 'Laporan Perhitungan Pajak E-Commerce Indonesia',
        storeName: state.settings.storeName,
        currencyCode,
        exchangeRate: exchangeRates[currencyCode],
      },
      [
        {
          sheetName: 'Ringkasan Pajak',
          headers: ['Komponen Perhitungan Pajak', `Nominal (${currencyCode})`, 'Keterangan / Tarif'],
          rows: getExportRows().map((r) => [r[0], Number(convertAmount(Number(r[1])).toFixed(2)), r[2]]),
        },
        {
          sheetName: 'Perbandingan Skema',
          headers: ['Skema Pajak Penghasilan', `Estimasi Pajak (${currencyCode})`],
          rows: [
            ['PPh Final UMKM 0.5% (PP 55/2022)', Number(convertAmount(comparison.umkmTax).toFixed(2))],
            ['PPh Badan Fasilitas 50% (Pasal 31E - 11%)', Number(convertAmount(comparison.corporateFacilityTax).toFixed(2))],
            ['PPh Badan Tarif Penuh (22%)', Number(convertAmount(comparison.corporateFullTax).toFixed(2))],
          ],
        },
      ]
    );
    notify('Laporan pajak berhasil diexport ke Excel (.xlsx).');
  };

  const handleExportPDF = () => {
    printFormattedPDF({
      title: 'Laporan Estimasi Pajak Indonesia',
      subtitle: 'Ringkasan perhitungan PPN, PPh Final UMKM (PP 55/2022), dan Pajak Penghasilan atas laba bersih.',
      storeName: state.settings.storeName,
      businessName: state.settings.businessName,
      ownerName: state.settings.ownerName,
      logoDataUrl: state.settings.logoDataUrl,
      currencyCode,
      exchangeRates,
      kpis: [
        { label: `PPN (${taxConfig.ppnRatePct}%)`, value: formatMoney(result.ppnAmount), note: taxConfig.enablePpn ? taxConfig.ppnMode : 'Nonaktif' },
        { label: `PPh Final (${taxConfig.pphFinalRatePct}%)`, value: formatMoney(result.pphFinalAmount), note: taxConfig.enablePphFinalUmkm ? 'Aktif' : 'Nonaktif' },
        { label: 'Total Beban Pajak', value: formatMoney(result.totalTaxBurden), note: `${formatPercent(result.effectiveTaxOnRevenuePct)} dari omzet` },
        { label: 'Laba Setelah Pajak', value: formatMoney(result.netProfitAfterTax), note: `${formatPercent(result.effectiveTaxOnProfitPct)} tarif efektif laba` },
      ],
      sections: [
        {
          heading: 'Rincian Perhitungan Pajak',
          headers: ['Komponen', 'Nominal', 'Catatan'],
          rows: getExportRows(),
          moneyCols: [1],
          boldRows: [9, 10],
        },
        {
          heading: 'Perbandingan Skema PPh (Tahunan / Periode)',
          headers: ['Skema Pajak', 'Estimasi Beban Pajak'],
          rows: [
            ['PPh Final UMKM 0.5% atas Omzet', comparison.umkmTax],
            ['PPh Badan Fasilitas 50% (11% dari Laba)', comparison.corporateFacilityTax],
            ['PPh Badan Tarif Penuh (22% dari Laba)', comparison.corporateFullTax],
          ],
          moneyCols: [1],
        },
      ],
      footnote:
        'Catatan: Perhitungan ini adalah simulasi estimasi manajerial berdasarkan tarif umum perpajakan Indonesia (PPN 11%, PP 55/2022 PPh Final 0.5%, dan Pasal 17/31E UU PPh). Konsultasikan pelaporan SPT resmi dengan konsultan pajak terdaftar.',
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kalkulator Pajak Indonesia"
        subtitle="Simulasi PPN 11%, PPh Final UMKM 0,5% (PP 55/2022 dengan fasilitas bebas omzet Rp 500 juta Orang Pribadi), dan PPh Badan atas laba bersih."
        actions={
          <>
            <button
              onClick={loadFromTransactions}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Tarik Transaksi
            </button>
            <button
              onClick={handleExportCSV}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Excel
            </button>
            <button
              onClick={handleExportPDF}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              PDF
            </button>
            <button
              onClick={handleSaveDefaults}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Simpan Default
            </button>
          </>
        }
      />

      {result.exceedsUmkmLimit && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            Omzet kumulatif + periode ini melebihi batas UMKM <strong>Rp 4,8 miliar/tahun</strong>. Wajib pajak berpotensi wajib PKP (PPN) dan beralih ke pembukuan PPh Badan / Pasal 17.
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatTile
          label={`PPN (${taxConfig.ppnRatePct}%)`}
          value={formatMoney(result.ppnAmount)}
          meta={taxConfig.enablePpn ? `Mode ${taxConfig.ppnMode === 'inclusive' ? 'Inclusive' : 'Exclusive'}` : 'Nonaktif (Non-PKP)'}
        />
        <StatTile
          label={`PPh Final UMKM (${taxConfig.pphFinalRatePct}%)`}
          value={formatMoney(result.pphFinalAmount)}
          meta={taxConfig.enablePphFinalUmkm ? `Dasar: ${formatMoney(result.pphFinalTaxableBase)}` : 'Nonaktif'}
        />
        <StatTile
          label="Total Beban Pajak Seller"
          value={formatMoney(result.totalTaxBurden)}
          meta={`${formatPercent(result.effectiveTaxOnRevenuePct)} dari omzet bruto`}
          tone={result.totalTaxBurden > 0 ? 'warning' : 'neutral'}
        />
        <StatTile
          label="Laba Bersih Setelah Pajak"
          value={formatMoney(result.netProfitAfterTax)}
          meta={`Beban ${formatPercent(result.effectiveTaxOnProfitPct)} terhadap laba`}
          tone={result.netProfitAfterTax >= 0 ? 'positive' : 'negative'}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-6 space-y-4">
          <SectionCard title="Basis Nilai Keuangan (Input dalam IDR)">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <FormField label="Omzet Bruto"><NumberInput value={grossRevenue} onChange={setGrossRevenue} prefix="Rp" /></FormField>
              <FormField label="Pendapatan Bersih"><NumberInput value={netRevenue} onChange={setNetRevenue} prefix="Rp" /></FormField>
              <FormField label="Laba Bersih Sebelum Pajak"><NumberInput value={netProfitBeforeTax} onChange={setNetProfitBeforeTax} prefix="Rp" min={-1000000000} /></FormField>
            </div>
          </SectionCard>

          <SectionCard title="Konfigurasi Tarif & Skema Pajak Indonesia">
            <div className="space-y-4">
              {/* PPN */}
              <div className="pb-4 border-b border-slate-100 space-y-3">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={taxConfig.enablePpn}
                    onChange={(e) => setTaxConfig({ ...taxConfig, enablePpn: e.target.checked })}
                    className="rounded border-slate-300"
                  />
                  Aktifkan PPN (PKP / Pajak Pertambahan Nilai)
                </label>
                {taxConfig.enablePpn && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pl-6">
                    <FormField label="Tarif PPN">
                      <NumberInput value={taxConfig.ppnRatePct} onChange={(v) => setTaxConfig({ ...taxConfig, ppnRatePct: v })} suffix="%" step={0.5} />
                    </FormField>
                    <FormField label="Mode Perhitungan">
                      <SelectInput
                        value={taxConfig.ppnMode}
                        onChange={(v) => setTaxConfig({ ...taxConfig, ppnMode: v as 'exclusive' | 'inclusive' })}
                        options={[
                          { value: 'exclusive', label: 'Exclusive (ditambah di atas harga)' },
                          { value: 'inclusive', label: 'Inclusive (sudah termasuk di harga)' },
                        ]}
                      />
                    </FormField>
                  </div>
                )}
              </div>

              {/* PPh Final UMKM */}
              <div className="pb-4 border-b border-slate-100 space-y-3">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={taxConfig.enablePphFinalUmkm}
                    onChange={(e) => setTaxConfig({ ...taxConfig, enablePphFinalUmkm: e.target.checked })}
                    className="rounded border-slate-300"
                  />
                  Aktifkan PPh Final UMKM (PP 55/2022 atas Omzet Bruto)
                </label>
                {taxConfig.enablePphFinalUmkm && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pl-6">
                    <FormField label="Tarif PPh Final">
                      <NumberInput value={taxConfig.pphFinalRatePct} onChange={(v) => setTaxConfig({ ...taxConfig, pphFinalRatePct: v })} suffix="%" step={0.1} />
                    </FormField>
                    <FormField label="Jenis Wajib Pajak">
                      <SelectInput
                        value={taxConfig.umkmEntityType}
                        onChange={(v) => setTaxConfig({ ...taxConfig, umkmEntityType: v as 'individual' | 'corporate' })}
                        options={[
                          { value: 'individual', label: 'Orang Pribadi (Bebas Rp 500jt)' },
                          { value: 'corporate', label: 'Badan (PT / CV / PT Perorangan)' },
                        ]}
                      />
                    </FormField>
                    <FormField label="Omzet YTD (Rp)" hint="Kumulatif tahun ini">
                      <NumberInput value={taxConfig.annualRevenueYtd} onChange={(v) => setTaxConfig({ ...taxConfig, annualRevenueYtd: v })} prefix="Rp" />
                    </FormField>
                  </div>
                )}
              </div>

              {/* PPh Badan / Laba Bersih */}
              <div className="space-y-3">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={taxConfig.enableNetProfitTax}
                    onChange={(e) => setTaxConfig({ ...taxConfig, enableNetProfitTax: e.target.checked })}
                    className="rounded border-slate-300"
                  />
                  Aktifkan Pajak Penghasilan atas Laba Bersih (PPh Badan / Pasal 17)
                </label>
                {taxConfig.enableNetProfitTax && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pl-6 items-end">
                    <FormField label="Tarif PPh Dasar">
                      <NumberInput value={taxConfig.netProfitTaxRatePct} onChange={(v) => setTaxConfig({ ...taxConfig, netProfitTaxRatePct: v })} suffix="%" step={0.5} />
                    </FormField>
                    <label className="flex items-center gap-2 text-xs text-slate-700 pb-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={taxConfig.applyUmkmFacility50}
                        onChange={(e) => setTaxConfig({ ...taxConfig, applyUmkmFacility50: e.target.checked })}
                        className="rounded border-slate-300"
                      />
                      Fasilitas Pasal 31E (diskon 50% tarif)
                    </label>
                  </div>
                )}
              </div>
            </div>
          </SectionCard>
        </div>

        <div className="xl:col-span-6 space-y-4">
          <SectionCard title="Grafik Beban Pajak & Laba Bersih Setelah Pajak">
            <ChartCanvas config={chartConfig} height={250} />
          </SectionCard>

          <SectionCard title="Perbandingan Efisiensi Skema PPh" subtitle="Membantu menilai kapan PPh Final UMKM 0,5% lebih hemat dibanding pembukuan PPh Badan.">
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between pb-2 border-b border-slate-100">
                <span className="text-slate-600">PPh Final UMKM 0,5% (PP 55/2022)</span>
                <span className="font-mono font-semibold tabular-nums text-slate-900">{formatMoney(comparison.umkmTax)}</span>
              </div>
              <div className="flex justify-between pb-2 border-b border-slate-100">
                <span className="text-slate-600">PPh Badan Fasilitas 50% (Pasal 31E — 11%)</span>
                <span className="font-mono font-semibold tabular-nums text-slate-900">{formatMoney(comparison.corporateFacilityTax)}</span>
              </div>
              <div className="flex justify-between pb-2 border-b border-slate-100">
                <span className="text-slate-600">PPh Badan Tarif Penuh (22%)</span>
                <span className="font-mono font-semibold tabular-nums text-slate-900">{formatMoney(comparison.corporateFullTax)}</span>
              </div>
              <div className="pt-1 text-[11px] text-slate-500">
                Batas bebas omzet OP: <span className="font-mono">Rp {UMKM_ANNUAL_THRESHOLD_IDR.toLocaleString('id-ID')}</span>/thn · Batas UMKM: <span className="font-mono">Rp {UMKM_MAX_OMZET_IDR.toLocaleString('id-ID')}</span>/thn.
              </div>
            </div>
          </SectionCard>
        </div>
      </div>

      <FormulaBox
        items={[
          { label: 'PPN Exclusive', formula: 'PPN = DPP × Tarif%  |  Total = DPP + PPN' },
          { label: 'PPN Inclusive', formula: 'DPP = Gross ÷ (1 + Tarif%)  |  PPN = Gross - DPP' },
          { label: 'PPh Final UMKM', formula: 'MAX(0, Omzet - Sisa Rp 500jt OP) × 0,5%' },
          { label: 'PPh Badan (31E)', formula: 'Laba Bersih × (Tarif 22% × 50% = 11%)' },
        ]}
      />
    </div>
  );
}
