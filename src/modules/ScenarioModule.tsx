import { useMemo } from 'react';
import { ChartConfiguration } from 'chart.js';
import { useAppStore } from '../store/useAppStore';
import { ScenarioData } from '../types';
import { formatCompactCurrency, formatCurrency, formatPercent, safeDiv } from '../utils/format';
import { ChartCanvas } from '../components/ui/ChartCanvas';
import { FormField, NumberInput, PageHeader, SectionCard, TextInput } from '../components/ui/Primitives';

export function ScenarioModule() {
  const { state, updateScenarios } = useAppStore();
  const sym = state.settings.currencySymbol;
  const scenarios = state.scenarios;

  const updateOne = (id: 'A' | 'B' | 'C', partial: Partial<ScenarioData>) => {
    const next = scenarios.map((sc) => (sc.id === id ? { ...sc, ...partial } : sc));
    updateScenarios(next);
  };

  const results = useMemo(() => {
    return scenarios.map((s) => {
      const revenue = s.sellingPrice * s.orders;
      const totalHpp = s.hpp * s.orders;
      const adminFee = revenue * (s.adminPct / 100);
      const affiliateFee = revenue * (s.affiliatePct / 100);
      const totalCost = totalHpp + adminFee + affiliateFee + s.adBudget + s.operationalCost;
      const netProfit = revenue - totalCost;
      const margin = safeDiv(netProfit, revenue) * 100;
      const roi = safeDiv(netProfit, totalCost) * 100;
      const roas = safeDiv(revenue, s.adBudget);
      return { ...s, revenue, totalHpp, adminFee, affiliateFee, totalCost, netProfit, margin, roi, roas };
    });
  }, [scenarios]);

  const baseA = results[0];

  const chartConfig: ChartConfiguration<'bar'> = useMemo(
    () => ({
      type: 'bar',
      data: {
        labels: results.map((r) => `Skenario ${r.id}`),
        datasets: [
          {
            label: 'Omzet',
            data: results.map((r) => Math.round(r.revenue)),
            backgroundColor: '#0f172a',
            borderRadius: 5,
          },
          {
            label: 'Total Biaya',
            data: results.map((r) => Math.round(r.totalCost)),
            backgroundColor: '#94a3b8',
            borderRadius: 5,
          },
          {
            label: 'Laba Bersih',
            data: results.map((r) => Math.round(r.netProfit)),
            backgroundColor: results.map((r) => (r.netProfit >= 0 ? '#16a34a' : '#dc2626')),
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
    }),
    [results, sym]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Simulasi Skenario Bisnis (What If Analysis)"
        subtitle="Bandingkan Skenario A, B, dan C secara real-time saat mengubah harga jual, HPP, admin, affiliate, iklan, conversion rate, dan operasional."
      />

      {/* Editable 3 Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {results.map((sc) => {
          const delta = sc.netProfit - baseA.netProfit;
          return (
            <SectionCard
              key={sc.id}
              title={`Skenario ${sc.id}`}
              subtitle={sc.id === 'A' ? 'Skenario pembanding dasar' : `Selisih laba vs A: ${delta >= 0 ? '+' : ''}${formatCurrency(delta, sym)}`}
            >
              <div className="space-y-3">
                <FormField label="Nama Skenario">
                  <TextInput value={sc.name} onChange={(v) => updateOne(sc.id, { name: v })} />
                </FormField>
                <div className="grid grid-cols-2 gap-3">
                  <FormField label="Harga Jual">
                    <NumberInput value={sc.sellingPrice} onChange={(v) => updateOne(sc.id, { sellingPrice: v })} prefix={sym} />
                  </FormField>
                  <FormField label="HPP / Unit">
                    <NumberInput value={sc.hpp} onChange={(v) => updateOne(sc.id, { hpp: v })} prefix={sym} />
                  </FormField>
                  <FormField label="Biaya Admin">
                    <NumberInput value={sc.adminPct} onChange={(v) => updateOne(sc.id, { adminPct: v })} suffix="%" step={0.5} />
                  </FormField>
                  <FormField label="Affiliate">
                    <NumberInput value={sc.affiliatePct} onChange={(v) => updateOne(sc.id, { affiliatePct: v })} suffix="%" step={0.5} />
                  </FormField>
                  <FormField label="Budget Iklan">
                    <NumberInput value={sc.adBudget} onChange={(v) => updateOne(sc.id, { adBudget: v })} prefix={sym} />
                  </FormField>
                  <FormField label="Conversion Rate">
                    <NumberInput value={sc.conversionRate} onChange={(v) => updateOne(sc.id, { conversionRate: v })} suffix="%" step={0.1} />
                  </FormField>
                  <FormField label="Jumlah Pesanan">
                    <NumberInput value={sc.orders} onChange={(v) => updateOne(sc.id, { orders: v })} suffix="ord" />
                  </FormField>
                  <FormField label="Operasional">
                    <NumberInput value={sc.operationalCost} onChange={(v) => updateOne(sc.id, { operationalCost: v })} prefix={sym} />
                  </FormField>
                </div>

                <div className="mt-3 pt-3 border-t border-slate-200 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Omzet</span>
                    <span className="font-mono font-medium tabular-nums">{formatCurrency(sc.revenue, sym)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Margin / ROI / ROAS</span>
                    <span className="font-mono tabular-nums">{formatPercent(sc.margin)} · {formatPercent(sc.roi)} · {sc.roas.toFixed(2)}x</span>
                  </div>
                  <div className="flex justify-between text-sm font-semibold pt-1">
                    <span>Laba Bersih</span>
                    <span className={`font-mono tabular-nums ${sc.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {formatCurrency(sc.netProfit, sym)}
                    </span>
                  </div>
                </div>
              </div>
            </SectionCard>
          );
        })}
      </div>

      <SectionCard title="Grafik Perbandingan Skenario A, B, dan C">
        <ChartCanvas config={chartConfig} height={270} />
      </SectionCard>
    </div>
  );
}
