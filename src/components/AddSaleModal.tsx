import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { Marketplace } from '../types';
import { formatCurrency, todayISO } from '../utils/format';
import { FormField, NumberInput, SelectInput, TextInput } from './ui/Primitives';

export function AddSaleModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { state, addSale, notify } = useAppStore();
  const sym = state.settings.currencySymbol;
  const firstProd = state.products[0];

  const [date, setDate] = useState(todayISO());
  const [productId, setProductId] = useState(firstProd?.id || '');
  const [customProductName, setCustomProductName] = useState('');
  const [marketplace, setMarketplace] = useState<Marketplace>('shopee');
  const [qty, setQty] = useState(5);
  const [unitPrice, setUnitPrice] = useState(firstProd?.sellingPrice || 100000);
  const [hppPerUnit, setHppPerUnit] = useState(firstProd?.hpp || 50000);
  const [packingPerUnit, setPackingPerUnit] = useState(firstProd?.packingCost || 3500);
  const [sellerDiscount, setSellerDiscount] = useState(0);
  const [adCost, setAdCost] = useState(35000);
  const [operationalCost, setOperationalCost] = useState(12500);
  const [refundAmount, setRefundAmount] = useState(0);
  const [autoCalcFees, setAutoCalcFees] = useState(true);
  const [manualMpFee, setManualMpFee] = useState(0);
  const [manualAffiliateFee, setManualAffiliateFee] = useState(0);
  const [syncStock, setSyncStock] = useState(true);
  const [syncCashflow, setSyncCashflow] = useState(true);

  const selectedProduct = state.products.find((p) => p.id === productId);

  const handleProductChange = (id: string) => {
    setProductId(id);
    const p = state.products.find((item) => item.id === id);
    if (p) {
      setUnitPrice(p.sellingPrice);
      setHppPerUnit(p.hpp);
      setPackingPerUnit(p.packingCost);
      setMarketplace(p.marketplace);
    }
  };

  const calculated = useMemo(() => {
    const gross = qty * unitPrice;
    const netGross = Math.max(0, gross - sellerDiscount);
    let mpFee = manualMpFee;
    let affFee = manualAffiliateFee;

    if (autoCalcFees) {
      if (marketplace === 'shopee') {
        const s = state.settings.shopeeFees;
        const pct = (s.adminFeePct + s.freeShippingPct + s.promoProgramPct + s.transactionFeePct) / 100;
        mpFee = Math.round(netGross * pct + qty * s.otherFeeFixed);
        affFee = Math.round(netGross * (s.affiliatePct / 100));
      } else if (marketplace === 'tiktok') {
        const t = state.settings.tiktokFees;
        const pct = (t.platformCommissionPct + t.serviceFeePct + t.promoProgramPct + t.extraCommissionPct) / 100;
        mpFee = Math.round(netGross * pct + qty * t.otherFeeFixed);
        affFee = Math.round(netGross * (t.affiliateCreatorPct / 100));
      } else {
        mpFee = 0;
        affFee = 0;
      }
    }

    const totalHpp = qty * hppPerUnit;
    const totalPacking = qty * packingPerUnit;
    const netRevenue = Math.max(0, netGross - refundAmount);
    const netProfit = netRevenue - totalHpp - totalPacking - mpFee - affFee - adCost - operationalCost;

    return { gross, netGross, mpFee, affFee, totalHpp, totalPacking, netRevenue, netProfit };
  }, [
    qty,
    unitPrice,
    sellerDiscount,
    autoCalcFees,
    manualMpFee,
    manualAffiliateFee,
    marketplace,
    state.settings.shopeeFees,
    state.settings.tiktokFees,
    hppPerUnit,
    packingPerUnit,
    refundAmount,
    adCost,
    operationalCost,
  ]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const productName = selectedProduct?.name || customProductName.trim();
    if (!productName) {
      notify('Nama produk wajib diisi.', 'error');
      return;
    }
    if (qty <= 0 || unitPrice <= 0) {
      notify('Jumlah dan harga jual harus lebih dari 0.', 'error');
      return;
    }

    addSale(
      {
        date,
        productId: selectedProduct?.id || 'custom',
        productName,
        marketplace,
        qty,
        unitPrice,
        hppPerUnit,
        packingPerUnit,
        marketplaceFee: calculated.mpFee,
        adCost,
        affiliateFee: calculated.affFee,
        sellerDiscount,
        operationalCost,
        refundAmount,
      },
      syncStock && Boolean(selectedProduct),
      syncCashflow
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto no-print">
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl my-8 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Catat Transaksi Penjualan</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Transaksi otomatis memperbarui dashboard, grafik, laporan, dan ranking produk.
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Tanggal Transaksi">
              <TextInput type="date" value={date} onChange={setDate} />
            </FormField>
            <FormField label="Marketplace">
              <SelectInput
                value={marketplace}
                onChange={(v) => setMarketplace(v as Marketplace)}
                options={[
                  { value: 'shopee', label: 'Shopee' },
                  { value: 'tiktok', label: 'TikTok Shop' },
                  { value: 'lainnya', label: 'Marketplace Lain' },
                  { value: 'langsung', label: 'Penjualan Langsung' },
                ]}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Pilih Produk">
              <SelectInput
                value={productId}
                onChange={handleProductChange}
                options={[
                  ...state.products.map((p) => ({
                    value: p.id,
                    label: `${p.sku} · ${p.name}`,
                  })),
                  { value: '', label: '+ Produk Manual Baru' },
                ]}
              />
            </FormField>
            {!selectedProduct ? (
              <FormField label="Nama Produk Manual">
                <TextInput
                  value={customProductName}
                  onChange={setCustomProductName}
                  placeholder="Contoh: Kaos Polos Cotton Combed"
                />
              </FormField>
            ) : (
              <FormField label="Jumlah Terjual (Unit)">
                <NumberInput value={qty} onChange={setQty} min={1} suffix="unit" />
              </FormField>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {!selectedProduct && (
              <FormField label="Jumlah Terjual (Unit)">
                <NumberInput value={qty} onChange={setQty} min={1} suffix="unit" />
              </FormField>
            )}
            <FormField label="Harga Jual / Unit">
              <NumberInput value={unitPrice} onChange={setUnitPrice} prefix={sym} />
            </FormField>
            <FormField label="HPP / Unit">
              <NumberInput value={hppPerUnit} onChange={setHppPerUnit} prefix={sym} />
            </FormField>
            <FormField label="Biaya Packing / Unit">
              <NumberInput value={packingPerUnit} onChange={setPackingPerUnit} prefix={sym} />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Diskon Seller Total">
              <NumberInput value={sellerDiscount} onChange={setSellerDiscount} prefix={sym} />
            </FormField>
            <FormField label="Biaya Iklan Total">
              <NumberInput value={adCost} onChange={setAdCost} prefix={sym} />
            </FormField>
            <FormField label="Operasional & Refund">
              <NumberInput value={operationalCost} onChange={setOperationalCost} prefix={sym} />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <FormField label="Refund / Retur">
              <NumberInput value={refundAmount} onChange={setRefundAmount} prefix={sym} />
            </FormField>
            <div className="pt-4">
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoCalcFees}
                  onChange={(e) => setAutoCalcFees(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Hitung otomatis biaya marketplace & affiliate dari Pengaturan
              </label>
            </div>
          </div>

          {!autoCalcFees && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Biaya Marketplace (Manual)">
                <NumberInput value={manualMpFee} onChange={setManualMpFee} prefix={sym} />
              </FormField>
              <FormField label="Komisi Affiliate (Manual)">
                <NumberInput value={manualAffiliateFee} onChange={setManualAffiliateFee} prefix={sym} />
              </FormField>
            </div>
          )}

          <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <div className="text-slate-500">Omzet Kotor</div>
              <div className="font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                {formatCurrency(calculated.gross, sym)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Biaya MP</div>
              <div className="font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                {formatCurrency(calculated.mpFee, sym)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Affiliate</div>
              <div className="font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                {formatCurrency(calculated.affFee, sym)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Estimasi Laba Bersih</div>
              <div
                className={`font-mono font-semibold mt-0.5 tabular-nums ${
                  calculated.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {formatCurrency(calculated.netProfit, sym)}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
            {selectedProduct && (
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncStock}
                  onChange={(e) => setSyncStock(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Kurangi stok produk otomatis
              </label>
            )}
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={syncCashflow}
                onChange={(e) => setSyncCashflow(e.target.checked)}
                className="rounded border-slate-300"
              />
              Tambahkan ke pencatatan kas masuk (Cashflow)
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
            >
              Simpan Transaksi
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
