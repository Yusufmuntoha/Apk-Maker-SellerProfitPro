import { CurrencyCode, TaxSettings } from '../types';

export interface CurrencyMeta {
  code: CurrencyCode;
  symbol: string;
  label: string;
  decimals: number;
  locale: string;
}

export const CURRENCY_LIST: CurrencyMeta[] = [
  { code: 'IDR', symbol: 'Rp', label: 'IDR — Rupiah Indonesia', decimals: 0, locale: 'id-ID' },
  { code: 'USD', symbol: '$', label: 'USD — US Dollar', decimals: 2, locale: 'en-US' },
  { code: 'SGD', symbol: 'S$', label: 'SGD — Singapore Dollar', decimals: 2, locale: 'en-SG' },
  { code: 'MYR', symbol: 'RM', label: 'MYR — Malaysian Ringgit', decimals: 2, locale: 'ms-MY' },
  { code: 'EUR', symbol: '€', label: 'EUR — Euro', decimals: 2, locale: 'de-DE' },
  { code: 'CNY', symbol: '¥', label: 'CNY — Chinese Yuan', decimals: 2, locale: 'zh-CN' },
  { code: 'JPY', symbol: 'JP¥', label: 'JPY — Japanese Yen', decimals: 0, locale: 'ja-JP' },
];

export const DEFAULT_EXCHANGE_RATES: Record<CurrencyCode, number> = {
  IDR: 1,
  USD: 16200,
  SGD: 12050,
  MYR: 3650,
  EUR: 17500,
  CNY: 2230,
  JPY: 105,
};

export function getCurrencyMeta(code: CurrencyCode): CurrencyMeta {
  return CURRENCY_LIST.find((c) => c.code === code) || CURRENCY_LIST[0];
}

export function convertFromIDR(amountIDR: number, code: CurrencyCode, rates: Record<CurrencyCode, number>): number {
  const rate = rates[code] && rates[code] > 0 ? rates[code] : DEFAULT_EXCHANGE_RATES[code] || 1;
  return amountIDR / rate;
}

export function formatMoneyWithCurrency(
  amountIDR: number,
  code: CurrencyCode,
  rates: Record<CurrencyCode, number>
): string {
  const meta = getCurrencyMeta(code);
  const converted = convertFromIDR(Number.isFinite(amountIDR) ? amountIDR : 0, code, rates);
  const abs = Math.abs(converted);
  const formatted = abs.toLocaleString(meta.locale, {
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals,
  });
  return converted < 0 ? `-${meta.symbol} ${formatted}` : `${meta.symbol} ${formatted}`;
}

export const UMKM_ANNUAL_THRESHOLD_IDR = 500_000_000; // Rp 500 juta bebas PPh Final untuk UMKM Orang Pribadi (PP 55/2022)
export const UMKM_MAX_OMZET_IDR = 4_800_000_000; // Batas omzet UMKM Rp 4,8 miliar/tahun

export interface TaxCalculationResult {
  grossRevenue: number;
  netRevenueBeforeTax: number;
  dpp: number; // Dasar Pengenaan Pajak PPN
  ppnAmount: number;
  grossWithPpn: number;
  pphFinalTaxableBase: number;
  pphFinalExemptApplied: number;
  pphFinalAmount: number;
  netProfitBeforeTax: number;
  netProfitTaxRateEffective: number;
  netProfitTaxAmount: number;
  totalTaxBurden: number;
  netProfitAfterTax: number;
  effectiveTaxOnRevenuePct: number;
  effectiveTaxOnProfitPct: number;
  exceedsUmkmLimit: boolean;
}

export function calculateIndonesianTaxes(params: {
  grossRevenue: number;
  netRevenue: number;
  netProfitBeforeTax: number;
  tax: TaxSettings;
  periodMultiplier?: number; // 1 = bulanan, 12 = tahunan
}): TaxCalculationResult {
  const { grossRevenue, netRevenue, netProfitBeforeTax, tax } = params;
  const safeGross = Math.max(0, grossRevenue);
  const safeNetRev = Math.max(0, netRevenue);

  // 1. PPN (default 11%)
  let dpp = safeNetRev;
  let ppnAmount = 0;
  let grossWithPpn = safeNetRev;
  if (tax.enablePpn && tax.ppnRatePct > 0) {
    const r = tax.ppnRatePct / 100;
    if (tax.ppnMode === 'inclusive') {
      dpp = safeNetRev / (1 + r);
      ppnAmount = safeNetRev - dpp;
      grossWithPpn = safeNetRev;
    } else {
      dpp = safeNetRev;
      ppnAmount = dpp * r;
      grossWithPpn = dpp + ppnAmount;
    }
  }

  // 2. PPh Final UMKM 0.5% (PP 55/2022) atas omzet bruto
  let pphFinalTaxableBase = 0;
  let pphFinalExemptApplied = 0;
  let pphFinalAmount = 0;
  const exceedsUmkmLimit = tax.annualRevenueYtd + safeGross > UMKM_MAX_OMZET_IDR;

  if (tax.enablePphFinalUmkm && tax.pphFinalRatePct > 0) {
    if (tax.umkmEntityType === 'individual') {
      const remainingExempt = Math.max(0, UMKM_ANNUAL_THRESHOLD_IDR - Math.max(0, tax.annualRevenueYtd));
      pphFinalExemptApplied = Math.min(safeGross, remainingExempt);
      pphFinalTaxableBase = Math.max(0, safeGross - pphFinalExemptApplied);
    } else {
      pphFinalTaxableBase = safeGross;
    }
    pphFinalAmount = pphFinalTaxableBase * (tax.pphFinalRatePct / 100);
  }

  // 3. Pajak Penghasilan atas Laba Bersih (PPh Badan / Pasal 17)
  let netProfitTaxRateEffective = 0;
  let netProfitTaxAmount = 0;
  if (tax.enableNetProfitTax && tax.netProfitTaxRatePct > 0 && netProfitBeforeTax > 0) {
    netProfitTaxRateEffective = tax.applyUmkmFacility50
      ? tax.netProfitTaxRatePct * 0.5
      : tax.netProfitTaxRatePct;
    netProfitTaxAmount = netProfitBeforeTax * (netProfitTaxRateEffective / 100);
  }

  // Catatan: PPN keluaran yang dipungut dari pembeli bukan beban langsung jika exclusive,
  // namun bila inclusive (harga sudah termasuk PPN), PPN mengurangi pendapatan bersih seller.
  const ppnReducingProfit = tax.enablePpn && tax.ppnMode === 'inclusive' ? ppnAmount : 0;
  const totalTaxBurden = ppnReducingProfit + pphFinalAmount + netProfitTaxAmount;
  const netProfitAfterTax = netProfitBeforeTax - totalTaxBurden;

  const effectiveTaxOnRevenuePct = safeGross > 0 ? (totalTaxBurden / safeGross) * 100 : 0;
  const effectiveTaxOnProfitPct = netProfitBeforeTax > 0 ? (totalTaxBurden / netProfitBeforeTax) * 100 : 0;

  return {
    grossRevenue: safeGross,
    netRevenueBeforeTax: safeNetRev,
    dpp,
    ppnAmount,
    grossWithPpn,
    pphFinalTaxableBase,
    pphFinalExemptApplied,
    pphFinalAmount,
    netProfitBeforeTax,
    netProfitTaxRateEffective,
    netProfitTaxAmount,
    totalTaxBurden,
    netProfitAfterTax,
    effectiveTaxOnRevenuePct,
    effectiveTaxOnProfitPct,
    exceedsUmkmLimit,
  };
}
