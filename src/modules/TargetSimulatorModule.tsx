import { useMemo, useState } from 'react';
import { ChartConfiguration } from 'chart.js';
import { useAppStore } from '../store/useAppStore';
import { formatCompactCurrency, formatCurrency, formatNumber, safeDiv } from '../utils/format';
import { ChartCanvas } from '../components/ui/ChartCanvas';
import { FormField, FormulaBox, NumberInput, PageHeader, SectionCard, StatTile } from '../components/ui/Primitives';

export function TargetSimulatorModule() {
  const { state } = useAppStore();
  const sym = state.settings.currencySymbol;

  const [mode, setMode] = useState<'profit' | 'revenue'>('profit');
  const [targetMonthlyProfit, setTargetMonthlyProfit] = useState(30000000);
  const [targetMonthlyRevenue, setTargetMonthlyRevenue] = useState(150000000);
  const [avgSellingPrice, setAvgSellingPrice] = useState(125000);
  const [avgHppPerUnit, setAvgHppPerUnit] = useState(50000);
  const [avgProfitPerOrder, setAvgProfitPerOrder] = useState(25000);
  const [avgUnitsPerOrder, setAvgUnitsPerOrder] = useState(1.2);
  const [adRatioPct, setAdRatioPct] = useState(10);
  const [stockBufferDays, setStockBufferDays] = useState(15);

  const calc = useMemo(() => {
    const ordersPerMonth =
      mode === 'profit'
        ? Math.ceil(safeDiv(targetMonthlyProfit, Math.max(1, avgProfitPerOrder)))
        : Math.ceil(safeDiv(targetMonthlyRevenue, Math.max(1, avgSellingPrice * avgUnitsPerOrder)));

    const unitsPerMonth = Math.ceil(ordersPerMonth * avgUnitsPerOrder);
    const unitsPerDay = Math.ceil(unitsPerMonth / 30);
    const ordersPerDay = Math.ceil(ordersPerMonth / 30);
    const requiredRevenue = unitsPerMonth * avgSellingPrice;
    const requiredAdBudget = requiredRevenue * (adRatioPct / 100);
    const estimatedMonthlyProfit = ordersPerMonth * avgProfitPerOrder;
    const workingCapital = unitsPerDay * stockBufferDays * avgHppPerUnit + requiredAdBudget * 0.5;
    const dailyTargetRevenue = requiredRevenue / 30;

    return {
      ordersPerMonth,
      ordersPerDay,
      unitsPerMonth,
      unitsPerDay,
      requiredRevenue,
      dailyTargetRevenue,
      requiredAdBudget,
      estimatedMonthlyProfit,
      workingCapital,
    };
  }, [mode, targetMonthlyProfit, targetMonthlyRevenue, avgSellingPrice, avgHppPerUnit, avgProfitPerOrder, avgUnitsPerOrder, adRatioPct, stockBufferDays]);

  const milestonesChart: ChartConfiguration<'line'> = useMemo(() => {
    const labels = ['Hari 5', 'Hari 10', 'Hari 15', 'Hari 20', 'Hari 25', 'Hari 30'];
    const days = [5, 10, 15, 20, 25, 30];
    return {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Target Omzet Kumulatif',
            data: days.map((d) => Math.round(calc.dailyTargetRevenue * d)),
            borderColor: '#0f172a',
            backgroundColor: 'rgba(15, 23, 42, 0.08)',
            borderWidth: 2,
            fill: true,
            tension: 0.2,
          },
          {
            label: 'Estimasi Laba Bersih Kumulatif',
            data: days.map((d) => Math.round((calc.estimatedMonthlyProfit / 30) * d)),
            borderColor: '#16a34a',
            backgroundColor: 'rgba(22, 163, 74, 0.1)',
            borderWidth: 2,
            fill: true,
            tension: 0.2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'top', align: 'end', labels: { boxWidth: 10, font: { size: 11 } } },
          tooltip: {
            callbacks: { label: (ctx) => `${ctx.dataset.label}: ${formatCurrency(Number(ctx.parsed.y), sym)}` },
          },
        },
        scales: {
          x: { grid: { display: false } },
          y: {
            grid: { color: '#f1f5f9' },
            ticks: { font: { size: 11 }, callback: (v) => formatCompactCurrency(Number(v), sym) },
          },
        },
      },
    };
  }, [calc, sym]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Simulator Target Penjualan"
        subtitle="Ubah target laba bersih atau omzet bulanan menjadi target unit harian, modal kerja, dan budget iklan yang realistis."
        actions={
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              onClick={() => setMode('profit')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                mode === 'profit' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Basis Target Laba
            </button>
            <button
              onClick={() => setMode('revenue')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                mode === 'revenue' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Basis Target Omzet
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        <StatTile label="Target Produk Terjual / Hari" value={`${formatNumber(calc.unitsPerDay)} unit`} meta={`${formatNumber(calc.ordersPerDay)} pesanan / hari`} />
        <StatTile label="Target Produk Terjual / Bulan" value={`${formatNumber(calc.unitsPerMonth)} unit`} meta={`${formatNumber(calc.ordersPerMonth)} pesanan / bulan`} />
        <StatTile label="Omzet yang Harus Dicapai" value={formatCurrency(calc.requiredRevenue, sym)} meta={`${formatCurrency(calc.dailyTargetRevenue, sym)} / hari`} />
        <StatTile label="Modal Kerja Dibutuhkan" value={formatCurrency(calc.workingCapital, sym)} meta={`Buffer stok ${stockBufferDays} hari + 50% iklan`} />
        <StatTile label="Budget Iklan Diperlukan" value={formatCurrency(calc.requiredAdBudget, sym)} meta={`${adRatioPct}% dari target omzet`} />
        <StatTile label="Estimasi Laba Bersih Bulanan" value={formatCurrency(calc.estimatedMonthlyProfit, sym)} tone="positive" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-5">
          <SectionCard title="Parameter Target Bisnis">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {mode === 'profit' ? (
                <div className="sm:col-span-2">
                  <FormField label="Target Laba Bersih Bulanan">
                    <NumberInput value={targetMonthlyProfit} onChange={setTargetMonthlyProfit} prefix={sym} />
                  </FormField>
                </div>
              ) : (
                <div className="sm:col-span-2">
                  <FormField label="Target Omzet Bulanan">
                    <NumberInput value={targetMonthlyRevenue} onChange={setTargetMonthlyRevenue} prefix={sym} />
                  </FormField>
                </div>
              )}
              <FormField label="Rata-rata Harga Jual / Unit">
                <NumberInput value={avgSellingPrice} onChange={setAvgSellingPrice} prefix={sym} />
              </FormField>
              <FormField label="Rata-rata HPP / Unit">
                <NumberInput value={avgHppPerUnit} onChange={setAvgHppPerUnit} prefix={sym} />
              </FormField>
              <FormField label="Rata-rata Laba / Transaksi">
                <NumberInput value={avgProfitPerOrder} onChange={setAvgProfitPerOrder} prefix={sym} />
              </FormField>
              <FormField label="Rata-rata Unit / Pesanan">
                <NumberInput value={avgUnitsPerOrder} onChange={setAvgUnitsPerOrder} min={1} step={0.1} />
              </FormField>
              <FormField label="Rasio Budget Iklan">
                <NumberInput value={adRatioPct} onChange={setAdRatioPct} suffix="%" step={0.5} />
              </FormField>
              <FormField label="Buffer Stok Modal Kerja">
                <NumberInput value={stockBufferDays} onChange={setStockBufferDays} suffix="hari" />
              </FormField>
            </div>
          </SectionCard>
        </div>

        <div className="xl:col-span-7">
          <SectionCard title="Proyeksi Pencapaian Kumulatif 30 Hari">
            <ChartCanvas config={milestonesChart} height={260} />
          </SectionCard>
        </div>
      </div>

      <FormulaBox
        items={[
          { label: 'Target Pesanan / Bulan', formula: 'Target Laba Bersih ÷ Rata-rata Laba per Transaksi' },
          { label: 'Target Unit / Hari', formula: '(Pesanan / Bulan × Unit / Pesanan) ÷ 30 hari' },
          { label: 'Modal Kerja', formula: '(Unit Harian × Buffer Hari × HPP) + 50% Budget Iklan' },
        ]}
      />
    </div>
  );
}
