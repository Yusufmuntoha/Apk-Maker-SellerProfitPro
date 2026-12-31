import { useMemo, useState } from 'react';
import { ChartConfiguration } from 'chart.js';
import { RotateCcw, Save } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { formatCurrency, formatPercent, safeDiv } from '../utils/format';
import { ChartCanvas } from '../components/ui/ChartCanvas';
import { FormField, FormulaBox, NumberInput, PageHeader, SectionCard, StatTile, TextInput } from '../components/ui/Primitives';

export function PricingCalculatorModule() {
  const { state, addProduct, notify } = useAppStore();
  const sym = state.settings.currencySymbol;
  const [marketplace, setMarketplace] = useState<'shopee' | 'tiktok'>('shopee');

  const [productName, setProductName] = useState('Kemeja Linen Oversize');
  const [hpp, setHpp] = useState(55000);
  const [packingCost, setPackingCost] = useState(3500);
  const [laborCost, setLaborCost] = useState(4000);
  const [opsPerProduct, setOpsPerProduct] = useState(3000);

  const [adminPct, setAdminPct] = useState(state.settings.shopeeFees.adminFeePct);
  const [servicePct, setServicePct] = useState(state.settings.shopeeFees.transactionFeePct);
  const [freeShipPct, setFreeShipPct] = useState(state.settings.shopeeFees.freeShippingPct);
  const [affiliatePct, setAffiliatePct] = useState(state.settings.shopeeFees.affiliatePct);
  const [sellerVoucher, setSellerVoucher] = useState(2000);
  const [discountPct, setDiscountPct] = useState(3);
  const [adCostPerOrder, setAdCostPerOrder] = useState(8500);
  const [otherCost, setOtherCost] = useState(1500);
  const [targetProfit, setTargetProfit] = useState(25000);
  const [taxPct, setTaxPct] = useState(0.5); // contoh PPh final UMKM 0.5%

  const applyPreset = (mp: 'shopee' | 'tiktok') => {
    setMarketplace(mp);
    if (mp === 'shopee') {
      const f = state.settings.shopeeFees;
      setAdminPct(f.adminFeePct);
      setServicePct(f.transactionFeePct);
      setFreeShipPct(f.freeShippingPct);
      setAffiliatePct(f.affiliatePct);
      setSellerVoucher(f.sellerVoucherFixed);
      setOtherCost(f.otherFeeFixed);
    } else {
      const f = state.settings.tiktokFees;
      setAdminPct(f.platformCommissionPct);
      setServicePct(f.serviceFeePct);
      setFreeShipPct(f.promoProgramPct);
      setAffiliatePct(f.affiliateCreatorPct);
      setSellerVoucher(f.sellerVoucherFixed);
      setOtherCost(f.otherFeeFixed);
    }
    notify(`Tarif default ${mp === 'shopee' ? 'Shopee' : 'TikTok Shop'} dimuat.`, 'info');
  };

  const result = useMemo(() => {
    const modalPerProduct = hpp + packingCost + laborCost + opsPerProduct;
    const pctMp = (adminPct + servicePct + freeShipPct) / 100;
    const pctVariableAll = (adminPct + servicePct + freeShipPct + affiliatePct + discountPct + taxPct) / 100;
    const fixedSalesCost = sellerVoucher + adCostPerOrder + otherCost;

    const denom = Math.max(0.05, 1 - pctVariableAll);

    // Harga jual minimum (BEP / laba = 0)
    const minPriceRaw = (modalPerProduct + fixedSalesCost) / denom;
    const minPrice = Math.ceil(minPriceRaw / 500) * 500;

    // Harga jual ideal (sesuai target keuntungan bersih)
    const idealPriceRaw = (modalPerProduct + fixedSalesCost + targetProfit) / denom;
    const idealPrice = Math.ceil(idealPriceRaw / 500) * 500;

    // Harga jual kompetitif (50% target laba)
    const compPriceRaw = (modalPerProduct + fixedSalesCost + targetProfit * 0.5) / denom;
    const competitivePrice = Math.ceil(compPriceRaw / 500) * 500;

    const evaluateAtPrice = (price: number) => {
      const mpFee = price * pctMp;
      const affiliateFee = price * (affiliatePct / 100);
      const discountFee = price * (discountPct / 100);
      const taxFee = price * (taxPct / 100);
      const totalSellingCost = mpFee + affiliateFee + discountFee + taxFee + fixedSalesCost;
      const netProfit = price - modalPerProduct - totalSellingCost;
      const marginPct = safeDiv(netProfit, price) * 100;
      const roiPct = safeDiv(netProfit, modalPerProduct + totalSellingCost) * 100;
      return { price, mpFee, affiliateFee, discountFee, taxFee, totalSellingCost, netProfit, marginPct, roiPct };
    };

    const idealEval = evaluateAtPrice(idealPrice);

    const simulationSteps = [-0.2, -0.1, -0.05, 0, 0.05, 0.1, 0.2, 0.3].map((delta) => {
      const p = Math.max(1000, Math.round((idealPrice * (1 + delta)) / 1000) * 1000);
      return evaluateAtPrice(p);
    });

    return {
      modalPerProduct,
      fixedSalesCost,
      pctMp,
      pctVariableAll,
      minPrice,
      idealPrice,
      competitivePrice,
      idealEval,
      simulationSteps,
    };
  }, [
    hpp,
    packingCost,
    laborCost,
    opsPerProduct,
    adminPct,
    servicePct,
    freeShipPct,
    affiliatePct,
    sellerVoucher,
    discountPct,
    adCostPerOrder,
    otherCost,
    targetProfit,
    taxPct,
  ]);

  const simChartConfig: ChartConfiguration<'bar'> = useMemo(
    () => ({
      type: 'bar',
      data: {
        labels: result.simulationSteps.map((s) => formatCurrency(s.price, sym)),
        datasets: [
          {
            label: 'Laba Bersih / Unit',
            data: result.simulationSteps.map((s) => Math.round(s.netProfit)),
            backgroundColor: result.simulationSteps.map((s) => (s.netProfit >= 0 ? '#16a34a' : '#dc2626')),
            borderRadius: 4,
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
              label: (ctx) => `Laba Bersih: ${formatCurrency(Number(ctx.parsed.y), sym)}`,
            },
          },
        },
        scales: {
          x: { grid: { display: false }, ticks: { font: { size: 10 } } },
          y: {
            grid: { color: '#f1f5f9' },
            ticks: { font: { size: 11 }, callback: (v) => formatCurrency(Number(v), sym) },
          },
        },
      },
    }),
    [result.simulationSteps, sym]
  );

  const handleSaveToInventory = () => {
    if (!productName.trim()) {
      notify('Masukkan nama produk terlebih dahulu.', 'error');
      return;
    }
    const sku = `SP-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    addProduct({
      sku,
      name: productName.trim(),
      category: 'Produk Baru',
      hpp,
      sellingPrice: result.idealPrice,
      initialStock: 50,
      stockIn: 0,
      stockOut: 0,
      minStock: 10,
      supplier: 'Supplier Utama',
      packingCost,
      marketplace,
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kalkulator Harga Jual Produk"
        subtitle="Hitung harga jual minimum, kompetitif, dan ideal dengan seluruh komponen biaya Shopee atau TikTok Shop yang dapat diedit manual."
        actions={
          <>
            <button
              onClick={() => applyPreset(marketplace)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Muat Tarif Default
            </button>
            <button
              onClick={handleSaveToInventory}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Simpan ke Inventory
            </button>
          </>
        }
      />

      {/* Result KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatTile label="Harga Jual Minimum (BEP)" value={formatCurrency(result.minPrice, sym)} meta="Titik impas (laba Rp 0)" />
        <StatTile label="Harga Jual Kompetitif" value={formatCurrency(result.competitivePrice, sym)} meta="50% target laba bersih" />
        <StatTile
          label="Harga Jual Ideal"
          value={formatCurrency(result.idealPrice, sym)}
          meta={`Laba ${formatCurrency(result.idealEval.netProfit, sym)} / unit`}
          tone="positive"
        />
        <StatTile
          label="Margin & ROI (Ideal)"
          value={`${formatPercent(result.idealEval.marginPct)} / ${formatPercent(result.idealEval.roiPct)}`}
          meta="Margin bersih / ROI modal"
          tone={result.idealEval.netProfit >= targetProfit ? 'positive' : 'warning'}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Form Inputs */}
        <div className="xl:col-span-7 space-y-4">
          <SectionCard
            title="Parameter Produk & Biaya"
            right={
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
                <button
                  onClick={() => applyPreset('shopee')}
                  className={`px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                    marketplace === 'shopee' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Shopee
                </button>
                <button
                  onClick={() => applyPreset('tiktok')}
                  className={`px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                    marketplace === 'tiktok' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  TikTok Shop
                </button>
              </div>
            }
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <FormField label="Nama Produk">
                  <TextInput value={productName} onChange={setProductName} placeholder="Nama produk" />
                </FormField>
              </div>
              <FormField label="Harga Pokok Produk (HPP)">
                <NumberInput value={hpp} onChange={setHpp} prefix={sym} />
              </FormField>
              <FormField label="Biaya Packing per Produk">
                <NumberInput value={packingCost} onChange={setPackingCost} prefix={sym} />
              </FormField>
              <FormField label="Biaya Tenaga Kerja per Produk">
                <NumberInput value={laborCost} onChange={setLaborCost} prefix={sym} />
              </FormField>
              <FormField label="Biaya Operasional per Produk">
                <NumberInput value={opsPerProduct} onChange={setOpsPerProduct} prefix={sym} />
              </FormField>
              <FormField label="Biaya Admin Marketplace">
                <NumberInput value={adminPct} onChange={setAdminPct} suffix="%" step={0.1} />
              </FormField>
              <FormField label="Biaya Layanan Marketplace">
                <NumberInput value={servicePct} onChange={setServicePct} suffix="%" step={0.1} />
              </FormField>
              <FormField label="Program Gratis Ongkir">
                <NumberInput value={freeShipPct} onChange={setFreeShipPct} suffix="%" step={0.1} />
              </FormField>
              <FormField label="Biaya Affiliate">
                <NumberInput value={affiliatePct} onChange={setAffiliatePct} suffix="%" step={0.1} />
              </FormField>
              <FormField label="Biaya Voucher Seller">
                <NumberInput value={sellerVoucher} onChange={setSellerVoucher} prefix={sym} />
              </FormField>
              <FormField label="Biaya Diskon Toko">
                <NumberInput value={discountPct} onChange={setDiscountPct} suffix="%" step={0.5} />
              </FormField>
              <FormField label="Biaya Iklan per Transaksi">
                <NumberInput value={adCostPerOrder} onChange={setAdCostPerOrder} prefix={sym} />
              </FormField>
              <FormField label="Biaya Lain-lain">
                <NumberInput value={otherCost} onChange={setOtherCost} prefix={sym} />
              </FormField>
              <FormField label="Target Keuntungan Bersih">
                <NumberInput value={targetProfit} onChange={setTargetProfit} prefix={sym} />
              </FormField>
              <FormField label="Pajak / Biaya Tambahan">
                <NumberInput value={taxPct} onChange={setTaxPct} suffix="%" step={0.1} />
              </FormField>
            </div>
          </SectionCard>
        </div>

        {/* Cost Breakdown */}
        <div className="xl:col-span-5 space-y-4">
          <SectionCard title="Rincian Perhitungan pada Harga Ideal">
            <div className="space-y-2.5 text-sm">
              {[
                { label: 'Total Modal per Produk (HPP+Packing+TK+Ops)', val: result.modalPerProduct, bold: true },
                { label: 'Potongan Admin, Layanan & Gratis Ongkir', val: result.idealEval.mpFee },
                { label: 'Komisi Affiliate', val: result.idealEval.affiliateFee },
                { label: 'Diskon & Voucher Seller', val: result.idealEval.discountFee + sellerVoucher },
                { label: 'Biaya Iklan per Transaksi', val: adCostPerOrder },
                { label: 'Pajak & Biaya Lain-lain', val: result.idealEval.taxFee + otherCost },
                { label: 'Total Biaya Penjualan', val: result.idealEval.totalSellingCost, bold: true },
              ].map((row) => (
                <div key={row.label} className={`flex items-center justify-between gap-2 pb-2 border-b border-slate-100 ${row.bold ? 'font-semibold text-slate-900' : 'text-slate-600'}`}>
                  <span className="text-xs">{row.label}</span>
                  <span className="font-mono text-xs tabular-nums whitespace-nowrap">{formatCurrency(row.val, sym)}</span>
                </div>
              ))}
              <div className="flex items-center justify-between pt-2 text-sm font-semibold">
                <span className="text-slate-900">Estimasi Laba Bersih / Unit</span>
                <span className={`font-mono tabular-nums ${result.idealEval.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                  {formatCurrency(result.idealEval.netProfit, sym)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Total Potongan Persentase Variabel</span>
                <span className="font-mono tabular-nums">{formatPercent(result.pctVariableAll * 100)}</span>
              </div>
              {result.pctVariableAll >= 0.9 && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
                  Peringatan: Total potongan persentase terlalu tinggi (≥90%). Turunkan komisi atau diskon agar harga jual tetap rasional.
                </div>
              )}
            </div>
          </SectionCard>

          <SectionCard title="Grafik Sensitivitas Harga Jual" subtitle="Perbandingan laba bersih pada berbagai titik harga.">
            <ChartCanvas config={simChartConfig} height={220} />
          </SectionCard>
        </div>
      </div>

      {/* Simulation Table */}
      <SectionCard title="Simulasi Keuntungan pada Berbagai Harga Jual">
        <div className="overflow-x-auto -mx-5 px-5">
          <table className="w-full text-xs text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-medium">
                <th className="py-2.5 pr-3">Harga Jual</th>
                <th className="py-2.5 pr-3 text-right">Potongan MP</th>
                <th className="py-2.5 pr-3 text-right">Total Biaya Jual</th>
                <th className="py-2.5 pr-3 text-right">Laba Bersih</th>
                <th className="py-2.5 pr-3 text-right">Margin</th>
                <th className="py-2.5 text-right">ROI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {result.simulationSteps.map((row, idx) => (
                <tr key={idx} className={Math.abs(row.price - result.idealPrice) < 1000 ? 'bg-emerald-50/60' : 'hover:bg-slate-50'}>
                  <td className="py-2.5 pr-3 font-mono font-semibold tabular-nums text-slate-900">
                    {formatCurrency(row.price, sym)}
                    {Math.abs(row.price - result.idealPrice) < 1000 && (
                      <span className="ml-2 text-[11px] font-sans font-medium text-emerald-700">· Ideal</span>
                    )}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-600">{formatCurrency(row.mpFee, sym)}</td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-600">{formatCurrency(row.totalSellingCost, sym)}</td>
                  <td className={`py-2.5 pr-3 text-right font-mono font-semibold tabular-nums ${row.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {formatCurrency(row.netProfit, sym)}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatPercent(row.marginPct)}</td>
                  <td className="py-2.5 text-right font-mono tabular-nums">{formatPercent(row.roiPct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <FormulaBox
        items={[
          { label: 'Total Modal Produk', formula: 'HPP + Packing + Tenaga Kerja + Operasional' },
          { label: 'Harga Jual Ideal', formula: '(Modal + Biaya Tetap + Target Laba) ÷ (1 - %Biaya Variabel)' },
          { label: 'Margin Bersih', formula: '(Laba Bersih ÷ Harga Jual) × 100%' },
          { label: 'ROI per Produk', formula: '(Laba Bersih ÷ (Modal + Biaya Jual)) × 100%' },
        ]}
      />
    </div>
  );
}
