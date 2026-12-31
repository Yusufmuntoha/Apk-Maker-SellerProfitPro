import { useMemo, useState } from 'react';
import { ChartConfiguration } from 'chart.js';
import { Save } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { formatCurrency, formatPercent, safeDiv } from '../utils/format';
import { ChartCanvas } from '../components/ui/ChartCanvas';
import { FormField, NumberInput, PageHeader, SectionCard, StatTile, TextInput } from '../components/ui/Primitives';

export function MarketplaceSimulatorModule() {
  const { state, updateSettings, notify } = useAppStore();
  const sym = state.settings.currencySymbol;

  const [samplePrice, setSamplePrice] = useState(149000);
  const [sampleHpp, setSampleHpp] = useState(65000);
  const [samplePacking, setSamplePacking] = useState(3500);
  const [monthlyOrders, setMonthlyOrders] = useState(300);

  const [shopee, setShopee] = useState(state.settings.shopeeFees);
  const [tiktok, setTiktok] = useState(state.settings.tiktokFees);

  const calc = useMemo(() => {
    const calcSide = (pcts: number[], fixed: number) => {
      const totalPct = pcts.reduce((a, b) => a + b, 0);
      const pctCost = samplePrice * (totalPct / 100);
      const totalFees = pctCost + fixed;
      const settlement = samplePrice - totalFees;
      const netProfit = settlement - sampleHpp - samplePacking;
      const margin = safeDiv(netProfit, samplePrice) * 100;
      return {
        totalPct,
        pctCost,
        fixed,
        totalFees,
        settlement,
        netProfit,
        margin,
        monthlyProfit: netProfit * monthlyOrders,
        monthlyFees: totalFees * monthlyOrders,
      };
    };

    const s = calcSide(
      [shopee.adminFeePct, shopee.freeShippingPct, shopee.promoProgramPct, shopee.transactionFeePct, shopee.affiliatePct, shopee.adsFeePct],
      shopee.sellerVoucherFixed + shopee.otherFeeFixed
    );
    const t = calcSide(
      [tiktok.platformCommissionPct, tiktok.serviceFeePct, tiktok.promoProgramPct, tiktok.affiliateCreatorPct, tiktok.extraCommissionPct, tiktok.adsFeePct],
      tiktok.sellerVoucherFixed + tiktok.otherFeeFixed
    );
    return { s, t };
  }, [samplePrice, sampleHpp, samplePacking, monthlyOrders, shopee, tiktok]);

  const compareChart: ChartConfiguration<'bar'> = useMemo(
    () => ({
      type: 'bar',
      data: {
        labels: ['Total Potongan / Unit', 'Dana Diterima (Settlement)', 'Laba Bersih / Unit'],
        datasets: [
          {
            label: 'Shopee',
            data: [Math.round(calc.s.totalFees), Math.round(calc.s.settlement), Math.round(calc.s.netProfit)],
            backgroundColor: '#0f172a',
            borderRadius: 5,
          },
          {
            label: 'TikTok Shop',
            data: [Math.round(calc.t.totalFees), Math.round(calc.t.settlement), Math.round(calc.t.netProfit)],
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
              label: (ctx) => `${ctx.dataset.label}: ${formatCurrency(Number(ctx.parsed.y), sym)}`,
            },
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
    [calc, sym]
  );

  const handleSaveDefaults = () => {
    updateSettings({ shopeeFees: shopee, tiktokFees: tiktok });
    notify('Tarif Shopee dan TikTok Shop disimpan sebagai default aplikasi.');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Simulator Biaya Marketplace"
        subtitle="Sesuaikan seluruh tarif Shopee dan TikTok Shop secara manual sesuai kategori produk, status toko, dan program terbaru."
        actions={
          <button
            onClick={handleSaveDefaults}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            Simpan Tarif Default
          </button>
        }
      />

      {/* Base Simulation Product */}
      <SectionCard title="Basis Simulasi Produk">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <FormField label="Harga Jual Produk">
            <NumberInput value={samplePrice} onChange={setSamplePrice} prefix={sym} />
          </FormField>
          <FormField label="HPP Produk">
            <NumberInput value={sampleHpp} onChange={setSampleHpp} prefix={sym} />
          </FormField>
          <FormField label="Biaya Packing">
            <NumberInput value={samplePacking} onChange={setSamplePacking} prefix={sym} />
          </FormField>
          <FormField label="Estimasi Order / Bulan">
            <NumberInput value={monthlyOrders} onChange={setMonthlyOrders} suffix="order" />
          </FormField>
        </div>
      </SectionCard>

      {/* Summary Comparison Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatTile label="Total Potongan Shopee" value={`${formatPercent(calc.s.totalPct)} + ${formatCurrency(calc.s.fixed, sym)}`} meta={`Rp ${Math.round(calc.s.totalFees).toLocaleString('id-ID')} / order`} />
        <StatTile label="Laba Bersih Shopee / Bulan" value={formatCurrency(calc.s.monthlyProfit, sym)} meta={`Margin ${formatPercent(calc.s.margin)}`} tone={calc.s.monthlyProfit >= 0 ? 'positive' : 'negative'} />
        <StatTile label="Total Potongan TikTok Shop" value={`${formatPercent(calc.t.totalPct)} + ${formatCurrency(calc.t.fixed, sym)}`} meta={`Rp ${Math.round(calc.t.totalFees).toLocaleString('id-ID')} / order`} />
        <StatTile label="Laba Bersih TikTok / Bulan" value={formatCurrency(calc.t.monthlyProfit, sym)} meta={`Margin ${formatPercent(calc.t.margin)}`} tone={calc.t.monthlyProfit >= 0 ? 'positive' : 'negative'} />
      </div>

      {/* Editable Fee Columns */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <SectionCard title="Komponen Biaya Shopee" subtitle="Seluruh persentase dapat diedit bebas sesuai kebijakan terbaru.">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="Status Toko">
              <TextInput value={shopee.storeStatus} onChange={(v) => setShopee({ ...shopee, storeStatus: v })} />
            </FormField>
            <FormField label="Kategori Produk">
              <TextInput value={shopee.category} onChange={(v) => setShopee({ ...shopee, category: v })} />
            </FormField>
            <FormField label="Biaya Administrasi">
              <NumberInput value={shopee.adminFeePct} onChange={(v) => setShopee({ ...shopee, adminFeePct: v })} suffix="%" step={0.1} />
            </FormField>
            <FormField label="Layanan Gratis Ongkir">
              <NumberInput value={shopee.freeShippingPct} onChange={(v) => setShopee({ ...shopee, freeShippingPct: v })} suffix="%" step={0.1} />
            </FormField>
            <FormField label="Biaya Program Promo">
              <NumberInput value={shopee.promoProgramPct} onChange={(v) => setShopee({ ...shopee, promoProgramPct: v })} suffix="%" step={0.1} />
            </FormField>
            <FormField label="Biaya Transaksi">
              <NumberInput value={shopee.transactionFeePct} onChange={(v) => setShopee({ ...shopee, transactionFeePct: v })} suffix="%" step={0.1} />
            </FormField>
            <FormField label="Biaya Affiliate">
              <NumberInput value={shopee.affiliatePct} onChange={(v) => setShopee({ ...shopee, affiliatePct: v })} suffix="%" step={0.1} />
            </FormField>
            <FormField label="Biaya Iklan Shopee">
              <NumberInput value={shopee.adsFeePct} onChange={(v) => setShopee({ ...shopee, adsFeePct: v })} suffix="%" step={0.1} />
            </FormField>
            <FormField label="Voucher Diskon Penjual">
              <NumberInput value={shopee.sellerVoucherFixed} onChange={(v) => setShopee({ ...shopee, sellerVoucherFixed: v })} prefix={sym} />
            </FormField>
            <FormField label="Biaya Tambahan Lainnya">
              <NumberInput value={shopee.otherFeeFixed} onChange={(v) => setShopee({ ...shopee, otherFeeFixed: v })} prefix={sym} />
            </FormField>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between text-xs">
            <span className="text-slate-600">Dana cair bersih (settlement) per unit</span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">{formatCurrency(calc.s.settlement, sym)}</span>
          </div>
        </SectionCard>

        <SectionCard title="Komponen Biaya TikTok Shop" subtitle="Seluruh persentase dapat diedit bebas sesuai kategori & komisi kreator.">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="Status Toko">
              <TextInput value={tiktok.storeStatus} onChange={(v) => setTiktok({ ...tiktok, storeStatus: v })} />
            </FormField>
            <FormField label="Kategori Produk">
              <TextInput value={tiktok.category} onChange={(v) => setTiktok({ ...tiktok, category: v })} />
            </FormField>
            <FormField label="Komisi Platform">
              <NumberInput value={tiktok.platformCommissionPct} onChange={(v) => setTiktok({ ...tiktok, platformCommissionPct: v })} suffix="%" step={0.1} />
            </FormField>
            <FormField label="Biaya Layanan">
              <NumberInput value={tiktok.serviceFeePct} onChange={(v) => setTiktok({ ...tiktok, serviceFeePct: v })} suffix="%" step={0.1} />
            </FormField>
            <FormField label="Program Promosi">
              <NumberInput value={tiktok.promoProgramPct} onChange={(v) => setTiktok({ ...tiktok, promoProgramPct: v })} suffix="%" step={0.1} />
            </FormField>
            <FormField label="Biaya Affiliate Creator">
              <NumberInput value={tiktok.affiliateCreatorPct} onChange={(v) => setTiktok({ ...tiktok, affiliateCreatorPct: v })} suffix="%" step={0.1} />
            </FormField>
            <FormField label="Komisi Tambahan">
              <NumberInput value={tiktok.extraCommissionPct} onChange={(v) => setTiktok({ ...tiktok, extraCommissionPct: v })} suffix="%" step={0.1} />
            </FormField>
            <FormField label="Biaya Iklan TikTok Ads">
              <NumberInput value={tiktok.adsFeePct} onChange={(v) => setTiktok({ ...tiktok, adsFeePct: v })} suffix="%" step={0.1} />
            </FormField>
            <FormField label="Voucher Seller">
              <NumberInput value={tiktok.sellerVoucherFixed} onChange={(v) => setTiktok({ ...tiktok, sellerVoucherFixed: v })} prefix={sym} />
            </FormField>
            <FormField label="Biaya Tambahan Lainnya">
              <NumberInput value={tiktok.otherFeeFixed} onChange={(v) => setTiktok({ ...tiktok, otherFeeFixed: v })} prefix={sym} />
            </FormField>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between text-xs">
            <span className="text-slate-600">Dana cair bersih (settlement) per unit</span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">{formatCurrency(calc.t.settlement, sym)}</span>
          </div>
        </SectionCard>
      </div>

      <SectionCard title="Perbandingan Potongan & Laba Bersih" subtitle="Shopee dibandingkan TikTok Shop berdasarkan basis simulasi produk.">
        <ChartCanvas config={compareChart} height={260} />
      </SectionCard>
    </div>
  );
}
