import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { formatCurrency, formatPercent, safeDiv } from '../utils/format';
import { FormField, NumberInput, PageHeader, SectionCard, StatTile } from '../components/ui/Primitives';

type PromoType = 'percent' | 'nominal' | 'bundling' | 'b2g1' | 'paket';

export function PromoSimulatorModule() {
  const { state } = useAppStore();
  const sym = state.settings.currencySymbol;

  const [promoType, setPromoType] = useState<PromoType>('percent');
  const [normalPrice, setNormalPrice] = useState(149000);
  const [strikethroughPrice, setStrikethroughPrice] = useState(199000);
  const [hpp, setHpp] = useState(58000);
  const [packingCost, setPackingCost] = useState(3500);
  const [mpFeePct, setMpFeePct] = useState(12);
  const [discountPct, setDiscountPct] = useState(15);
  const [discountNominal, setDiscountNominal] = useState(20000);
  const [bundleQty, setBundleQty] = useState(2);
  const [bundlePrice, setBundlePrice] = useState(259000);
  const [sellerVoucher, setSellerVoucher] = useState(5000);
  const [freeShipSubsidy, setFreeShipSubsidy] = useState(3000);

  const calc = useMemo(() => {
    const unitMpBefore = normalPrice * (mpFeePct / 100);
    const profitBeforePromo = normalPrice - hpp - packingCost - unitMpBefore;

    let qtySold = 1;
    let totalNormalPrice = normalPrice;
    let promoGross = normalPrice;
    let totalHppAndPack = hpp + packingCost;

    if (promoType === 'percent') {
      promoGross = normalPrice * (1 - discountPct / 100);
    } else if (promoType === 'nominal') {
      promoGross = Math.max(0, normalPrice - discountNominal);
    } else if (promoType === 'bundling' || promoType === 'paket') {
      qtySold = Math.max(2, bundleQty);
      totalNormalPrice = normalPrice * qtySold;
      promoGross = bundlePrice;
      totalHppAndPack = (hpp + packingCost) * qtySold;
    } else if (promoType === 'b2g1') {
      qtySold = 3;
      totalNormalPrice = normalPrice * 3;
      promoGross = normalPrice * 2;
      totalHppAndPack = (hpp + packingCost) * 3;
    }

    const netBuyerPaid = Math.max(0, promoGross - sellerVoucher);
    const mpAfter = netBuyerPaid * (mpFeePct / 100);
    const totalDiscount = Math.max(0, totalNormalPrice - netBuyerPaid);
    const profitAfterPromo = netBuyerPaid - totalHppAndPack - mpAfter - freeShipSubsidy;
    const profitBeforeTotal = profitBeforePromo * (promoType === 'b2g1' ? 2 : qtySold);
    const marginAfter = safeDiv(profitAfterPromo, netBuyerPaid) * 100;
    const strikethroughDisplayPct = strikethroughPrice > 0 ? ((strikethroughPrice - netBuyerPaid / qtySold) / strikethroughPrice) * 100 : 0;

    return {
      qtySold,
      totalNormalPrice,
      netBuyerPaid,
      totalDiscount,
      mpAfter,
      profitBeforePromo: profitBeforeTotal,
      profitAfterPromo,
      profitDelta: profitAfterPromo - profitBeforeTotal,
      marginAfter,
      isLoss: profitAfterPromo < 0,
      strikethroughDisplayPct,
    };
  }, [promoType, normalPrice, strikethroughPrice, hpp, packingCost, mpFeePct, discountPct, discountNominal, bundleQty, bundlePrice, sellerVoucher, freeShipSubsidy]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Simulator Diskon & Promo"
        subtitle="Uji skema diskon persen, nominal, bundling, beli 2 gratis 1, paket hemat, voucher seller, dan subsidi ongkir sebelum tayang."
      />

      {/* Alert Banner */}
      {calc.isLoss ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <strong>Peringatan Kerugian!</strong> Skema promo ini menyebabkan kerugian sebesar{' '}
            <span className="font-mono font-semibold">{formatCurrency(Math.abs(calc.profitAfterPromo), sym)}</span> per transaksi. Kurangi diskon atau voucher seller.
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <strong>Promo Masih Aman.</strong> Laba bersih setelah promo sebesar{' '}
            <span className="font-mono font-semibold">{formatCurrency(calc.profitAfterPromo, sym)}</span> (margin {formatPercent(calc.marginAfter)}).
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <StatTile label="Harga Normal" value={formatCurrency(calc.totalNormalPrice, sym)} meta={`${calc.qtySold} unit`} />
        <StatTile label="Harga Promo Akhir" value={formatCurrency(calc.netBuyerPaid, sym)} meta={promoType === 'b2g1' ? 'Bayar 2 dapat 3' : `Coret ${formatPercent(calc.strikethroughDisplayPct)}`} />
        <StatTile label="Total Potongan" value={formatCurrency(calc.totalDiscount, sym)} meta={`+ Subsidi ongkir ${formatCurrency(freeShipSubsidy, sym)}`} />
        <StatTile label="Laba Sebelum Promo" value={formatCurrency(calc.profitBeforePromo, sym)} />
        <StatTile
          label="Laba Setelah Promo"
          value={formatCurrency(calc.profitAfterPromo, sym)}
          meta={`Margin ${formatPercent(calc.marginAfter)}`}
          tone={calc.isLoss ? 'negative' : 'positive'}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7">
          <SectionCard title="Pengaturan Skema Promo">
            <div className="flex flex-wrap gap-1.5 mb-5 p-1 bg-slate-100 rounded-lg w-fit">
              {([
                { id: 'percent', label: 'Diskon %' },
                { id: 'nominal', label: 'Diskon Nominal' },
                { id: 'bundling', label: 'Bundling' },
                { id: 'b2g1', label: 'Beli 2 Gratis 1' },
                { id: 'paket', label: 'Paket Hemat' },
              ] as { id: PromoType; label: string }[]).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setPromoType(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    promoType === tab.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Harga Normal / Unit"><NumberInput value={normalPrice} onChange={setNormalPrice} prefix={sym} /></FormField>
              <FormField label="Harga Coret (Display)"><NumberInput value={strikethroughPrice} onChange={setStrikethroughPrice} prefix={sym} /></FormField>
              <FormField label="HPP / Unit"><NumberInput value={hpp} onChange={setHpp} prefix={sym} /></FormField>
              <FormField label="Biaya Packing / Unit"><NumberInput value={packingCost} onChange={setPackingCost} prefix={sym} /></FormField>
              <FormField label="Biaya Marketplace"><NumberInput value={mpFeePct} onChange={setMpFeePct} suffix="%" step={0.5} /></FormField>
              {promoType === 'percent' && (
                <FormField label="Persentase Diskon"><NumberInput value={discountPct} onChange={setDiscountPct} suffix="%" step={1} /></FormField>
              )}
              {promoType === 'nominal' && (
                <FormField label="Nominal Diskon"><NumberInput value={discountNominal} onChange={setDiscountNominal} prefix={sym} /></FormField>
              )}
              {(promoType === 'bundling' || promoType === 'paket') && (
                <>
                  <FormField label="Jumlah Unit per Paket"><NumberInput value={bundleQty} onChange={setBundleQty} min={2} suffix="unit" /></FormField>
                  <FormField label="Harga Jual Paket Promo"><NumberInput value={bundlePrice} onChange={setBundlePrice} prefix={sym} /></FormField>
                </>
              )}
              <FormField label="Voucher Seller"><NumberInput value={sellerVoucher} onChange={setSellerVoucher} prefix={sym} /></FormField>
              <FormField label="Subsidi Gratis Ongkir Seller"><NumberInput value={freeShipSubsidy} onChange={setFreeShipSubsidy} prefix={sym} /></FormField>
            </div>
          </SectionCard>
        </div>

        <div className="xl:col-span-5">
          <SectionCard title="Dampak terhadap Laba Transaksi">
            <div className="space-y-3 text-xs">
              {[
                { label: 'Total Harga Normal', val: formatCurrency(calc.totalNormalPrice, sym) },
                { label: 'Total Potongan (Diskon + Voucher)', val: `-${formatCurrency(calc.totalDiscount, sym)}` },
                { label: 'Nilai Pembayaran Pembeli', val: formatCurrency(calc.netBuyerPaid, sym), bold: true },
                { label: 'HPP + Packing Total', val: `-${formatCurrency((hpp + packingCost) * calc.qtySold, sym)}` },
                { label: 'Potongan Marketplace', val: `-${formatCurrency(calc.mpAfter, sym)}` },
                { label: 'Subsidi Ongkir Seller', val: `-${formatCurrency(freeShipSubsidy, sym)}` },
              ].map((r) => (
                <div key={r.label} className={`flex justify-between pb-2 border-b border-slate-100 ${r.bold ? 'font-semibold text-slate-900' : 'text-slate-600'}`}>
                  <span>{r.label}</span>
                  <span className="font-mono tabular-nums">{r.val}</span>
                </div>
              ))}
              <div className="flex justify-between pt-1 text-sm font-semibold">
                <span>Laba Bersih Setelah Promo</span>
                <span className={`font-mono tabular-nums ${calc.isLoss ? 'text-rose-700' : 'text-emerald-700'}`}>
                  {formatCurrency(calc.profitAfterPromo, sym)}
                </span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Selisih vs Sebelum Promo</span>
                <span className={`font-mono tabular-nums ${calc.profitDelta >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                  {calc.profitDelta >= 0 ? '+' : ''}{formatCurrency(calc.profitDelta, sym)}
                </span>
              </div>
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
