import { useMemo, useState } from 'react';
import { ChartConfiguration } from 'chart.js';
import { useAppStore } from '../store/useAppStore';
import { formatCompactCurrency, formatCurrency, formatNumber, formatPercent, safeDiv } from '../utils/format';
import { ChartCanvas } from '../components/ui/ChartCanvas';
import { FormField, FormulaBox, NumberInput, PageHeader, SectionCard, StatTile } from '../components/ui/Primitives';

type AdPlatform = 'meta' | 'tiktok' | 'shopee';

export function AdsSimulatorModule() {
  const { state } = useAppStore();
  const sym = state.settings.currencySymbol;
  const [platform, setPlatform] = useState<AdPlatform>('meta');

  const [dailyBudget, setDailyBudget] = useState(300000);
  const [cpm, setCpm] = useState(32000);
  const [ctr, setCtr] = useState(1.8);
  const [conversionRate, setConversionRate] = useState(2.5);
  const [aov, setAov] = useState(145000);
  const [grossMarginPct, setGrossMarginPct] = useState(42); // margin sebelum iklan (%)
  const [frequency, setFrequency] = useState(1.4);

  const handlePlatformChange = (p: AdPlatform) => {
    setPlatform(p);
    if (p === 'meta') {
      setCpm(32000);
      setCtr(1.8);
      setConversionRate(2.5);
    } else if (p === 'tiktok') {
      setCpm(24000);
      setCtr(1.4);
      setConversionRate(2.2);
    } else {
      setCpm(18000);
      setCtr(2.8);
      setConversionRate(3.6);
    }
  };

  const sim = useMemo(() => {
    const monthlyBudget = dailyBudget * 30;
    const calcScenario = (label: string, ctrMult: number, crMult: number, cpmMult: number) => {
      const effCpm = cpm * cpmMult;
      const effCtr = ctr * ctrMult;
      const effCr = conversionRate * crMult;

      const impressions = safeDiv(monthlyBudget, effCpm) * 1000;
      const reach = safeDiv(impressions, Math.max(1, frequency));
      const clicks = impressions * (effCtr / 100);
      const cpc = safeDiv(monthlyBudget, clicks);
      const transactions = clicks * (effCr / 100);
      const cpp = safeDiv(monthlyBudget, transactions);
      const revenue = transactions * aov;
      const grossProfitBeforeAds = revenue * (grossMarginPct / 100);
      const netProfitAfterAds = grossProfitBeforeAds - monthlyBudget;
      const roas = safeDiv(revenue, monthlyBudget);
      const roi = safeDiv(netProfitAfterAds, monthlyBudget) * 100;
      const bepRoas = safeDiv(100, Math.max(1, grossMarginPct));

      return {
        label,
        effCpm,
        effCtr,
        effCr,
        impressions,
        reach,
        clicks,
        cpc,
        transactions,
        cpp,
        revenue,
        netProfitAfterAds,
        roas,
        roi,
        bepRoas,
      };
    };

    const pesimis = calcScenario('Pesimis', 0.75, 0.7, 1.15);
    const moderat = calcScenario('Moderat', 1, 1, 1);
    const optimis = calcScenario('Optimis', 1.25, 1.35, 0.9);

    return { monthlyBudget, pesimis, moderat, optimis, list: [pesimis, moderat, optimis] };
  }, [dailyBudget, cpm, ctr, conversionRate, aov, grossMarginPct, frequency]);

  const chartConfig: ChartConfiguration<'bar'> = useMemo(
    () => ({
      type: 'bar',
      data: {
        labels: ['Pesimis', 'Moderat', 'Optimis'],
        datasets: [
          {
            label: 'Budget Iklan',
            data: sim.list.map(() => sim.monthlyBudget),
            backgroundColor: '#94a3b8',
            borderRadius: 4,
          },
          {
            label: 'Omzet dari Iklan',
            data: sim.list.map((s) => Math.round(s.revenue)),
            backgroundColor: '#0f172a',
            borderRadius: 4,
          },
          {
            label: 'Laba Bersih Setelah Iklan',
            data: sim.list.map((s) => Math.round(s.netProfitAfterAds)),
            backgroundColor: sim.list.map((s) => (s.netProfitAfterAds >= 0 ? '#16a34a' : '#dc2626')),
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
            ticks: { font: { size: 11 }, callback: (v) => formatCompactCurrency(Number(v), sym) },
          },
        },
      },
    }),
    [sim, sym]
  );

  const m = sim.moderat;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Simulator Meta Ads, TikTok Ads & Shopee Ads"
        subtitle="Proyeksikan jangkauan, klik, transaksi, ROAS, BEP ROAS, dan laba bersih dengan skenario pesimis, moderat, dan optimis."
        actions={
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {([
              { id: 'meta', label: 'Meta Ads' },
              { id: 'tiktok', label: 'TikTok Ads' },
              { id: 'shopee', label: 'Shopee Ads' },
            ] as { id: AdPlatform; label: string }[]).map((tab) => (
              <button
                key={tab.id}
                onClick={() => handlePlatformChange(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  platform === tab.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatTile label="Budget Iklan Bulanan" value={formatCurrency(sim.monthlyBudget, sym)} meta={`${formatCurrency(dailyBudget, sym)} / hari`} />
        <StatTile label="Omzet dari Iklan (Moderat)" value={formatCurrency(m.revenue, sym)} meta={`${formatNumber(m.transactions)} transaksi`} />
        <StatTile
          label="Laba Bersih Setelah Iklan"
          value={formatCurrency(m.netProfitAfterAds, sym)}
          meta={`ROI Iklan ${formatPercent(m.roi)}`}
          tone={m.netProfitAfterAds >= 0 ? 'positive' : 'negative'}
        />
        <StatTile
          label="ROAS vs BEP ROAS"
          value={`${m.roas.toFixed(2)}x / ${m.bepRoas.toFixed(2)}x`}
          meta={m.roas >= m.bepRoas ? 'Iklan profitable' : 'Di bawah BEP ROAS'}
          tone={m.roas >= m.bepRoas ? 'positive' : 'negative'}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-5">
          <SectionCard title="Parameter Iklan" subtitle="Ubah angka sesuai performa kampanye aktual Anda.">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Budget Iklan Harian">
                <NumberInput value={dailyBudget} onChange={setDailyBudget} prefix={sym} />
              </FormField>
              <FormField label="Budget Bulanan (Otomatis)">
                <div className="px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg text-slate-700">
                  {formatCurrency(sim.monthlyBudget, sym)}
                </div>
              </FormField>
              <FormField label="CPM (Biaya / 1.000 Impresi)">
                <NumberInput value={cpm} onChange={setCpm} prefix={sym} />
              </FormField>
              <FormField label="CTR (Rasio Klik)">
                <NumberInput value={ctr} onChange={setCtr} suffix="%" step={0.1} />
              </FormField>
              <FormField label="Conversion Rate (CR)">
                <NumberInput value={conversionRate} onChange={setConversionRate} suffix="%" step={0.1} />
              </FormField>
              <FormField label="AOV (Rata-rata Transaksi)">
                <NumberInput value={aov} onChange={setAov} prefix={sym} />
              </FormField>
              <FormField label="Margin Sebelum Iklan" hint="Margin setelah HPP, MP, packing">
                <NumberInput value={grossMarginPct} onChange={setGrossMarginPct} suffix="%" step={1} />
              </FormField>
              <FormField label="Frekuensi Tayang">
                <NumberInput value={frequency} onChange={setFrequency} min={1} step={0.1} />
              </FormField>
            </div>
          </SectionCard>
        </div>

        <div className="xl:col-span-7">
          <SectionCard title="Grafik Perbandingan 3 Skenario" subtitle="Budget iklan vs omzet iklan vs laba bersih setelah iklan.">
            <ChartCanvas config={chartConfig} height={275} />
          </SectionCard>
        </div>
      </div>

      {/* Scenario Comparison Table */}
      <SectionCard title="Hasil Simulasi Lengkap (Pesimis, Moderat, Optimis)">
        <div className="overflow-x-auto -mx-5 px-5">
          <table className="w-full text-xs text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-medium">
                <th className="py-2.5 pr-3">Metrik</th>
                <th className="py-2.5 pr-3 text-right">Pesimis</th>
                <th className="py-2.5 pr-3 text-right">Moderat (Basis)</th>
                <th className="py-2.5 text-right">Optimis</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[
                { label: 'Estimasi Jangkauan', fn: (s: typeof m) => formatNumber(s.reach) },
                { label: 'Estimasi Impresi', fn: (s: typeof m) => formatNumber(s.impressions) },
                { label: 'Estimasi Klik', fn: (s: typeof m) => formatNumber(s.clicks) },
                { label: 'CPC (Biaya per Klik)', fn: (s: typeof m) => formatCurrency(s.cpc, sym) },
                { label: 'Estimasi Transaksi', fn: (s: typeof m) => `${formatNumber(s.transactions)} order` },
                { label: 'Cost per Purchase (CPP)', fn: (s: typeof m) => formatCurrency(s.cpp, sym) },
                { label: 'Omzet dari Iklan', fn: (s: typeof m) => formatCurrency(s.revenue, sym) },
                { label: 'ROAS', fn: (s: typeof m) => `${s.roas.toFixed(2)}x` },
                { label: 'BEP ROAS', fn: (s: typeof m) => `${s.bepRoas.toFixed(2)}x` },
                { label: 'ROI Iklan', fn: (s: typeof m) => formatPercent(s.roi) },
                { label: 'Laba Bersih Setelah Iklan', fn: (s: typeof m) => formatCurrency(s.netProfitAfterAds, sym), bold: true },
              ].map((row) => (
                <tr key={row.label} className="hover:bg-slate-50">
                  <td className={`py-2.5 pr-3 ${row.bold ? 'font-semibold text-slate-900' : 'text-slate-600'}`}>{row.label}</td>
                  {sim.list.map((s) => (
                    <td
                      key={s.label}
                      className={`py-2.5 pr-3 last:pr-0 text-right font-mono tabular-nums ${
                        row.bold
                          ? s.netProfitAfterAds >= 0
                            ? 'font-semibold text-emerald-700'
                            : 'font-semibold text-rose-700'
                          : 'text-slate-800'
                      }`}
                    >
                      {row.fn(s)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <FormulaBox
        items={[
          { label: 'Impresi', formula: '(Budget ÷ CPM) × 1.000' },
          { label: 'CPC & CPP', formula: 'Budget ÷ Klik  |  Budget ÷ Transaksi' },
          { label: 'ROAS', formula: 'Omzet dari Iklan ÷ Budget Iklan' },
          { label: 'BEP ROAS', formula: '1 ÷ Margin Sebelum Iklan (%)' },
        ]}
      />
    </div>
  );
}
