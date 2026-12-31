import { useMemo, useState } from 'react';
import { ChartConfiguration } from 'chart.js';
import { useAppStore } from '../store/useAppStore';
import { formatCurrency, formatPercent, safeDiv } from '../utils/format';
import { ChartCanvas } from '../components/ui/ChartCanvas';
import { FormField, FormulaBox, NumberInput, PageHeader, SectionCard, StatTile } from '../components/ui/Primitives';

export function AffiliateCalculatorModule() {
  const { state } = useAppStore();
  const sym = state.settings.currencySymbol;

  const [sellingPrice, setSellingPrice] = useState(129000);
  const [hpp, setHpp] = useState(48000);
  const [marketplacePct, setMarketplacePct] = useState(10.5);
  const [affiliatePct, setAffiliatePct] = useState(10);
  const [packingCost, setPackingCost] = useState(3500);
  const [opsCost, setOpsCost] = useState(2500);
  const [targetProfit, setTargetProfit] = useState(20000);

  const calc = useMemo(() => {
    const mpFee = sellingPrice * (marketplacePct / 100);
    const evalCommission = (pct: number) => {
      const commission = sellingPrice * (pct / 100);
      const totalCost = hpp + mpFee + commission + packingCost + opsCost;
      const netProfit = sellingPrice - totalCost;
      const margin = safeDiv(netProfit, sellingPrice) * 100;
      return { pct, commission, totalCost, netProfit, margin };
    };

    const current = evalCommission(affiliatePct);
    const maxSafeNominal = sellingPrice - hpp - mpFee - packingCost - opsCost - targetProfit;
    const maxSafePct = Math.max(0, safeDiv(maxSafeNominal, sellingPrice) * 100);

    const tiers = [5, 10, 15, 20, 25].map((pct) => evalCommission(pct));
    return { mpFee, current, maxSafeNominal, maxSafePct, tiers };
  }, [sellingPrice, hpp, marketplacePct, affiliatePct, packingCost, opsCost, targetProfit]);

  const tierChart: ChartConfiguration<'bar'> = useMemo(
    () => ({
      type: 'bar',
      data: {
        labels: calc.tiers.map((t) => `Komisi ${t.pct}%`),
        datasets: [
          {
            label: 'Komisi Affiliate',
            data: calc.tiers.map((t) => Math.round(t.commission)),
            backgroundColor: '#64748b',
            borderRadius: 4,
          },
          {
            label: 'Laba Bersih Seller',
            data: calc.tiers.map((t) => Math.round(t.netProfit)),
            backgroundColor: calc.tiers.map((t) => (t.netProfit >= targetProfit ? '#16a34a' : t.netProfit >= 0 ? '#d97706' : '#dc2626')),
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
            callbacks: { label: (ctx) => `${ctx.dataset.label}: ${formatCurrency(Number(ctx.parsed.y), sym)}` },
          },
        },
        scales: {
          x: { grid: { display: false } },
          y: {
            grid: { color: '#f1f5f9' },
            ticks: { font: { size: 11 }, callback: (v) => formatCurrency(Number(v), sym) },
          },
        },
      },
    }),
    [calc.tiers, targetProfit, sym]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kalkulator Affiliate"
        subtitle="Tentukan persentase komisi creator affiliate yang aman agar keuntungan seller tetap terjaga."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatTile label="Nominal Komisi Affiliate" value={formatCurrency(calc.current.commission, sym)} meta={`${affiliatePct}% dari harga jual`} />
        <StatTile label="Total Biaya Transaksi" value={formatCurrency(calc.current.totalCost, sym)} meta="HPP + MP + Affiliate + Packing + Ops" />
        <StatTile
          label="Laba Bersih Seller"
          value={formatCurrency(calc.current.netProfit, sym)}
          meta={`Margin ${formatPercent(calc.current.margin)}`}
          tone={calc.current.netProfit >= targetProfit ? 'positive' : calc.current.netProfit >= 0 ? 'warning' : 'negative'}
        />
        <StatTile
          label="Komisi Maksimum Aman"
          value={formatPercent(calc.maxSafePct)}
          meta={`Maks ${formatCurrency(Math.max(0, calc.maxSafeNominal), sym)} / order`}
          tone={calc.maxSafePct >= affiliatePct ? 'positive' : 'negative'}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-5">
          <SectionCard title="Parameter Produk & Komisi">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Harga Jual Produk"><NumberInput value={sellingPrice} onChange={setSellingPrice} prefix={sym} /></FormField>
              <FormField label="HPP Produk"><NumberInput value={hpp} onChange={setHpp} prefix={sym} /></FormField>
              <FormField label="Biaya Marketplace"><NumberInput value={marketplacePct} onChange={setMarketplacePct} suffix="%" step={0.1} /></FormField>
              <FormField label="Komisi Affiliate"><NumberInput value={affiliatePct} onChange={setAffiliatePct} suffix="%" step={0.5} /></FormField>
              <FormField label="Biaya Packing"><NumberInput value={packingCost} onChange={setPackingCost} prefix={sym} /></FormField>
              <FormField label="Biaya Operasional"><NumberInput value={opsCost} onChange={setOpsCost} prefix={sym} /></FormField>
              <div className="sm:col-span-2">
                <FormField label="Target Keuntungan Minimum Seller">
                  <NumberInput value={targetProfit} onChange={setTargetProfit} prefix={sym} />
                </FormField>
              </div>
            </div>
          </SectionCard>
        </div>

        <div className="xl:col-span-7">
          <SectionCard title="Simulasi Komisi 5%, 10%, 15%, 20%, dan 25%" subtitle="Hijau mencapai target laba, kuning masih untung tapi di bawah target, merah rugi.">
            <ChartCanvas config={tierChart} height={260} />
          </SectionCard>
        </div>
      </div>

      <SectionCard title="Tabel Perbandingan Tier Komisi Affiliate">
        <div className="overflow-x-auto -mx-5 px-5">
          <table className="w-full text-xs text-left border-collapse min-w-[600px]">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-medium">
                <th className="py-2.5 pr-3">Tier Komisi</th>
                <th className="py-2.5 pr-3 text-right">Nominal Komisi</th>
                <th className="py-2.5 pr-3 text-right">Total Biaya</th>
                <th className="py-2.5 pr-3 text-right">Laba Bersih Seller</th>
                <th className="py-2.5 pr-3 text-right">Margin</th>
                <th className="py-2.5 text-right">Evaluasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {calc.tiers.map((t) => {
                const status =
                  t.netProfit < 0
                    ? { label: 'Rugi', cls: 'text-rose-700' }
                    : t.netProfit < targetProfit
                    ? { label: 'Di Bawah Target', cls: 'text-amber-700' }
                    : { label: 'Aman', cls: 'text-emerald-700' };
                return (
                  <tr key={t.pct} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">{t.pct}%</td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatCurrency(t.commission, sym)}</td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-600">{formatCurrency(t.totalCost, sym)}</td>
                    <td className={`py-2.5 pr-3 text-right font-mono font-semibold tabular-nums ${t.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {formatCurrency(t.netProfit, sym)}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatPercent(t.margin)}</td>
                    <td className={`py-2.5 text-right font-medium ${status.cls}`}>{status.label}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <FormulaBox
        items={[
          { label: 'Komisi Affiliate', formula: 'Harga Jual × Persentase Komisi' },
          { label: 'Komisi Maks Aman', formula: '(Harga - HPP - MP - Packing - Ops - Target Laba) ÷ Harga' },
        ]}
      />
    </div>
  );
}
