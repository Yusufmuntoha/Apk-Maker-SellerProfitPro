import { useMemo, useState } from 'react';
import { ChartConfiguration } from 'chart.js';
import { useAppStore } from '../store/useAppStore';
import { formatCompactCurrency, formatCurrency, formatNumber, safeDiv } from '../utils/format';
import { ChartCanvas } from '../components/ui/ChartCanvas';
import { FormField, FormulaBox, NumberInput, PageHeader, SectionCard, StatTile } from '../components/ui/Primitives';

export function BepCalculatorModule() {
  const { state } = useAppStore();
  const sym = state.settings.currencySymbol;

  const [sellingPrice, setSellingPrice] = useState(149000);
  const [hpp, setHpp] = useState(60000);
  const [variableFeePct, setVariableFeePct] = useState(14); // MP + affiliate + diskon
  const [packingCost, setPackingCost] = useState(3500);
  const [fixedOpsCost, setFixedOpsCost] = useState(state.settings.monthlyOperationalFixed + state.settings.monthlyPayrollFixed);
  const [fixedAdCost, setFixedAdCost] = useState(8000000);
  const [targetProfit, setTargetProfit] = useState(25000000);

  const calc = useMemo(() => {
    const variableCostPerUnit = hpp + packingCost + sellingPrice * (variableFeePct / 100);
    const contributionMargin = sellingPrice - variableCostPerUnit;
    const cmRatio = safeDiv(contributionMargin, sellingPrice);
    const totalFixed = fixedOpsCost + fixedAdCost;

    const bepUnit = contributionMargin > 0 ? Math.ceil(totalFixed / contributionMargin) : 0;
    const bepRevenue = bepUnit * sellingPrice;
    const bepAdsOnlyUnit = contributionMargin > 0 ? Math.ceil(fixedAdCost / contributionMargin) : 0;
    const bepOpsOnlyUnit = contributionMargin > 0 ? Math.ceil(fixedOpsCost / contributionMargin) : 0;
    const bepTargetUnit = contributionMargin > 0 ? Math.ceil((totalFixed + targetProfit) / contributionMargin) : 0;
    const bepTargetRevenue = bepTargetUnit * sellingPrice;

    return {
      variableCostPerUnit,
      contributionMargin,
      cmRatio,
      totalFixed,
      bepUnit,
      bepRevenue,
      bepAdsOnlyUnit,
      bepOpsOnlyUnit,
      bepTargetUnit,
      bepTargetRevenue,
    };
  }, [sellingPrice, hpp, variableFeePct, packingCost, fixedOpsCost, fixedAdCost, targetProfit]);

  const bepChart: ChartConfiguration<'line'> = useMemo(() => {
    const maxUnits = Math.max(200, Math.ceil((calc.bepTargetUnit || calc.bepUnit || 300) * 1.3));
    const step = Math.max(10, Math.round(maxUnits / 8));
    const units: number[] = [];
    for (let u = 0; u <= maxUnits; u += step) units.push(u);

    return {
      type: 'line',
      data: {
        labels: units.map((u) => `${formatNumber(u)} u`),
        datasets: [
          {
            label: 'Total Pendapatan',
            data: units.map((u) => Math.round(u * sellingPrice)),
            borderColor: '#0f172a',
            borderWidth: 2,
            tension: 0.1,
            pointRadius: 2.5,
          },
          {
            label: 'Total Biaya (Tetap + Variabel)',
            data: units.map((u) => Math.round(calc.totalFixed + u * calc.variableCostPerUnit)),
            borderColor: '#dc2626',
            borderWidth: 2,
            borderDash: [5, 4],
            tension: 0.1,
            pointRadius: 2.5,
          },
          {
            label: 'Laba / Rugi',
            data: units.map((u) => Math.round(u * calc.contributionMargin - calc.totalFixed)),
            borderColor: '#16a34a',
            borderWidth: 2,
            tension: 0.1,
            pointRadius: 2.5,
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
            callbacks: { label: (ctx) => `${ctx.dataset.label}: ${formatCurrency(Number(ctx.parsed.y), sym)}` },
          },
        },
        scales: {
          x: { grid: { display: false }, ticks: { font: { size: 11 } } },
          y: {
            grid: { color: '#f1f5f9' },
            ticks: { font: { size: 11 }, callback: (v) => formatCompactCurrency(Number(v), sym) },
          },
        },
      },
    };
  }, [calc, sellingPrice, sym]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kalkulator Break Even Point (BEP)"
        subtitle="Analisis titik impas unit, omzet, biaya iklan, operasional, dan target keuntungan secara visual."
      />

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        <StatTile label="BEP Unit (Titik Impas)" value={`${formatNumber(calc.bepUnit)} unit`} meta={`${formatNumber(Math.ceil(calc.bepUnit / 30))} unit / hari`} />
        <StatTile label="BEP Omzet" value={formatCurrency(calc.bepRevenue, sym)} meta={`Contribution Margin ${(calc.cmRatio * 100).toFixed(1)}%`} />
        <StatTile label="BEP Biaya Iklan Saja" value={`${formatNumber(calc.bepAdsOnlyUnit)} unit`} meta={formatCurrency(calc.bepAdsOnlyUnit * sellingPrice, sym)} />
        <StatTile label="BEP Biaya Operasional Saja" value={`${formatNumber(calc.bepOpsOnlyUnit)} unit`} meta={formatCurrency(calc.bepOpsOnlyUnit * sellingPrice, sym)} />
        <StatTile label="Contribution Margin / Produk" value={formatCurrency(calc.contributionMargin, sym)} tone={calc.contributionMargin > 0 ? 'positive' : 'negative'} />
        <StatTile label="BEP Target Keuntungan" value={`${formatNumber(calc.bepTargetUnit)} unit`} meta={`Omzet ${formatCompactCurrency(calc.bepTargetRevenue, sym)}`} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-5">
          <SectionCard title="Parameter Biaya Tetap & Variabel">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Harga Jual / Unit"><NumberInput value={sellingPrice} onChange={setSellingPrice} prefix={sym} /></FormField>
              <FormField label="HPP / Unit"><NumberInput value={hpp} onChange={setHpp} prefix={sym} /></FormField>
              <FormField label="Biaya Packing / Unit"><NumberInput value={packingCost} onChange={setPackingCost} prefix={sym} /></FormField>
              <FormField label="Biaya Variabel MP + Aff"><NumberInput value={variableFeePct} onChange={setVariableFeePct} suffix="%" step={0.5} /></FormField>
              <FormField label="Biaya Tetap Operasional & Gaji"><NumberInput value={fixedOpsCost} onChange={setFixedOpsCost} prefix={sym} /></FormField>
              <FormField label="Biaya Tetap Iklan / Bulan"><NumberInput value={fixedAdCost} onChange={setFixedAdCost} prefix={sym} /></FormField>
              <div className="sm:col-span-2">
                <FormField label="Target Keuntungan Bulanan"><NumberInput value={targetProfit} onChange={setTargetProfit} prefix={sym} /></FormField>
              </div>
            </div>
            {calc.contributionMargin <= 0 && (
              <div className="mt-4 rounded-lg bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
                Peringatan: Harga jual tidak cukup menutup biaya variabel per unit. Titik impas tidak dapat tercapai.
              </div>
            )}
          </SectionCard>
        </div>

        <div className="xl:col-span-7">
          <SectionCard title="Grafik Titik Impas (Break Even Chart)" subtitle="Perpotongan garis Pendapatan (navy) dan Total Biaya (merah) adalah BEP.">
            <ChartCanvas config={bepChart} height={280} />
          </SectionCard>
        </div>
      </div>

      <FormulaBox
        items={[
          { label: 'Contribution Margin', formula: 'Harga Jual - (HPP + Packing + Biaya Variabel %)' },
          { label: 'BEP Unit', formula: 'Total Biaya Tetap ÷ Contribution Margin per Unit' },
          { label: 'BEP Target Laba', formula: '(Biaya Tetap + Target Laba) ÷ Contribution Margin' },
        ]}
      />
    </div>
  );
}
