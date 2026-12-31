import { AppState, BusinessSettings, CashflowEntry, Employee, Product, SaleTransaction, ScenarioData } from '../types';
import { daysAgoISO } from '../utils/format';
import { DEFAULT_EXCHANGE_RATES } from '../utils/tax';

export const DEFAULT_SETTINGS: BusinessSettings = {
  businessName: 'Nusantara Commerce Group',
  storeName: 'KaryaLokal Official',
  ownerName: 'Andi Pratama',
  logoDataUrl: '',
  currencySymbol: 'Rp',
  currencyCode: 'IDR',
  exchangeRates: { ...DEFAULT_EXCHANGE_RATES },
  defaultProfitTargetPct: 20,
  openingCashBalance: 45000000,
  monthlyOperationalFixed: 6500000,
  monthlyPayrollFixed: 13800000,
  tax: {
    enablePpn: false,
    ppnRatePct: 11,
    ppnMode: 'exclusive',
    enablePphFinalUmkm: true,
    pphFinalRatePct: 0.5,
    umkmEntityType: 'corporate',
    annualRevenueYtd: 0,
    enableNetProfitTax: false,
    netProfitTaxRatePct: 22,
    applyUmkmFacility50: true,
  },
  shopeeFees: {
    storeStatus: 'Star / Star+',
    category: 'Fashion & Aksesoris',
    adminFeePct: 6.5,
    freeShippingPct: 4.0,
    promoProgramPct: 2.0,
    transactionFeePct: 1.5,
    affiliatePct: 5.0,
    sellerVoucherFixed: 2000,
    adsFeePct: 8.0,
    otherFeeFixed: 1000,
  },
  tiktokFees: {
    storeStatus: 'Regular / Mall',
    category: 'Fashion & Kecantikan',
    platformCommissionPct: 5.5,
    serviceFeePct: 3.0,
    promoProgramPct: 2.0,
    affiliateCreatorPct: 10.0,
    extraCommissionPct: 1.0,
    sellerVoucherFixed: 2500,
    adsFeePct: 9.0,
    otherFeeFixed: 1250,
  },
};

export const SAMPLE_PRODUCTS: Product[] = [
  {
    id: 'prod_1',
    sku: 'KL-TS-001',
    name: 'Kemeja Linen Oversize Pria',
    category: 'Fashion Pria',
    hpp: 68000,
    sellingPrice: 149000,
    initialStock: 120,
    stockIn: 80,
    stockOut: 142,
    minStock: 35,
    supplier: 'Konveksi Bandung Jaya',
    packingCost: 3500,
    marketplace: 'shopee',
    isSample: true,
  },
  {
    id: 'prod_2',
    sku: 'KL-SK-002',
    name: 'Serum Niacinamide 10% 30ml',
    category: 'Skincare',
    hpp: 34000,
    sellingPrice: 99000,
    initialStock: 200,
    stockIn: 150,
    stockOut: 295,
    minStock: 60,
    supplier: 'PT Estetika Lab Indo',
    packingCost: 4200,
    marketplace: 'tiktok',
    isSample: true,
  },
  {
    id: 'prod_3',
    sku: 'KL-BG-003',
    name: 'Tas Tote Kanvas Minimalis',
    category: 'Aksesoris',
    hpp: 42000,
    sellingPrice: 105000,
    initialStock: 100,
    stockIn: 40,
    stockOut: 118,
    minStock: 30,
    supplier: 'Workshop Jogja Craft',
    packingCost: 3000,
    marketplace: 'shopee',
    isSample: true,
  },
  {
    id: 'prod_4',
    sku: 'KL-HM-004',
    name: 'Tumbler Vacuum Stainless 600ml',
    category: 'Rumah Tangga',
    hpp: 51000,
    sellingPrice: 129000,
    initialStock: 90,
    stockIn: 60,
    stockOut: 94,
    minStock: 25,
    supplier: 'CV Prima Importir',
    packingCost: 4500,
    marketplace: 'tiktok',
    isSample: true,
  },
  {
    id: 'prod_5',
    sku: 'KL-FS-005',
    name: 'Pashmina Silk Premium',
    category: 'Fashion Muslim',
    hpp: 29000,
    sellingPrice: 69000,
    initialStock: 180,
    stockIn: 100,
    stockOut: 245,
    minStock: 40,
    supplier: 'Grosir Hijab Solo',
    packingCost: 2500,
    marketplace: 'tiktok',
    isSample: true,
  },
  {
    id: 'prod_6',
    sku: 'KL-EL-006',
    name: 'Lampu Meja LED Minimalis',
    category: 'Dekorasi Rumah',
    hpp: 75000,
    sellingPrice: 129000,
    initialStock: 60,
    stockIn: 20,
    stockOut: 69,
    minStock: 15,
    supplier: 'CV Cahaya Nusantara',
    packingCost: 6000,
    marketplace: 'shopee',
    isSample: true,
  },
];

function buildSampleSales(): SaleTransaction[] {
  const rows: SaleTransaction[] = [];
  // Deterministic pseudo-random helper for consistent realistic sample data
  let seed = 42;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let d = 29; d >= 0; d--) {
    const date = daysAgoISO(d);
    const entriesPerDay = d % 3 === 0 ? 3 : 2;
    for (let i = 0; i < entriesPerDay; i++) {
      const pIdx = Math.floor(rand() * SAMPLE_PRODUCTS.length);
      const p = SAMPLE_PRODUCTS[pIdx];
      const mp: 'shopee' | 'tiktok' = (i + d) % 2 === 0 ? 'shopee' : 'tiktok';
      const qty = Math.max(2, Math.floor(rand() * 11) + (p.id === 'prod_2' ? 4 : 1));
      const gross = qty * p.sellingPrice;
      const sellerDiscount = Math.round(gross * (rand() > 0.65 ? 0.04 : 0.02));
      const netGross = gross - sellerDiscount;
      const mpFeeRate = mp === 'shopee' ? 0.14 : 0.115;
      const marketplaceFee = Math.round(netGross * mpFeeRate + qty * 1000);
      const affiliateRate = mp === 'tiktok' ? 0.08 : 0.03;
      const affiliateFee = Math.round(netGross * affiliateRate);
      const adRate = p.id === 'prod_6' ? 0.16 : 0.07 + rand() * 0.03;
      const adCost = Math.round(netGross * adRate);
      const operationalCost = Math.round(qty * 2500);
      const refundAmount = rand() > 0.88 ? p.sellingPrice : 0;

      rows.push({
        id: `sale_${d}_${i}`,
        date,
        productId: p.id,
        productName: p.name,
        marketplace: mp,
        qty,
        unitPrice: p.sellingPrice,
        hppPerUnit: p.hpp,
        packingPerUnit: p.packingCost,
        marketplaceFee,
        adCost,
        affiliateFee,
        sellerDiscount,
        operationalCost,
        refundAmount,
        isSample: true,
      });
    }
  }
  return rows;
}

export const SAMPLE_SALES: SaleTransaction[] = buildSampleSales();

export const SAMPLE_CASHFLOWS: CashflowEntry[] = [
  { id: 'cf_1', date: daysAgoISO(28), type: 'in', category: 'Penjualan Shopee', description: 'Pencairan saldo Shopee minggu ke-1', amount: 18500000, marketplace: 'shopee', isSample: true },
  { id: 'cf_2', date: daysAgoISO(26), type: 'out', category: 'Pembelian Stok', description: 'Restock Kemeja Linen & Pashmina', amount: 14200000, isSample: true },
  { id: 'cf_3', date: daysAgoISO(24), type: 'in', category: 'Penjualan TikTok Shop', description: 'Settlement TikTok Shop batch 1', amount: 21400000, marketplace: 'tiktok', isSample: true },
  { id: 'cf_4', date: daysAgoISO(20), type: 'out', category: 'Biaya Iklan', description: 'Top up Shopee Ads & TikTok Ads', amount: 6800000, isSample: true },
  { id: 'cf_5', date: daysAgoISO(17), type: 'in', category: 'Penjualan Shopee', description: 'Pencairan saldo Shopee minggu ke-2', amount: 19800000, marketplace: 'shopee', isSample: true },
  { id: 'cf_6', date: daysAgoISO(14), type: 'out', category: 'Gaji', description: 'Gaji & komisi tim packing dan admin', amount: 13800000, isSample: true },
  { id: 'cf_7', date: daysAgoISO(12), type: 'in', category: 'Penjualan TikTok Shop', description: 'Settlement TikTok Shop batch 2', amount: 24600000, marketplace: 'tiktok', isSample: true },
  { id: 'cf_8', date: daysAgoISO(10), type: 'out', category: 'Biaya Operasional', description: 'Sewa gudang, listrik, internet, lakban', amount: 4850000, isSample: true },
  { id: 'cf_9', date: daysAgoISO(7), type: 'out', category: 'Pembayaran Supplier', description: 'Pelunasan PO Serum Niacinamide', amount: 11500000, isSample: true },
  { id: 'cf_10', date: daysAgoISO(5), type: 'in', category: 'Penjualan Langsung', description: 'Pembelian grosir reseller WhatsApp', amount: 6400000, marketplace: 'langsung', isSample: true },
  { id: 'cf_11', date: daysAgoISO(3), type: 'out', category: 'Biaya Iklan', description: 'Top up Meta Ads & GMV Max TikTok', amount: 5200000, isSample: true },
  { id: 'cf_12', date: daysAgoISO(1), type: 'in', category: 'Penjualan Shopee', description: 'Pencairan saldo Shopee terbaru', amount: 16900000, marketplace: 'shopee', isSample: true },
];

export const SAMPLE_EMPLOYEES: Employee[] = [
  {
    id: 'emp_1',
    name: 'Rina Wulandari',
    role: 'Admin Marketplace & CS',
    baseSalary: 4200000,
    salesCommission: 850000,
    targetBonus: 500000,
    bpjsCost: 260000,
    allowance: 400000,
    attributedRevenue: 52000000,
    attributedGrossProfit: 22400000,
    isSample: true,
  },
  {
    id: 'emp_2',
    name: 'Budi Santoso',
    role: 'Host Live TikTok Shop',
    baseSalary: 4000000,
    salesCommission: 1450000,
    targetBonus: 750000,
    bpjsCost: 240000,
    allowance: 350000,
    attributedRevenue: 68500000,
    attributedGrossProfit: 28900000,
    isSample: true,
  },
  {
    id: 'emp_3',
    name: 'Dika Saputra',
    role: 'Staf Packing & Gudang',
    baseSalary: 3200000,
    salesCommission: 0,
    targetBonus: 300000,
    bpjsCost: 200000,
    allowance: 300000,
    attributedRevenue: 35000000,
    attributedGrossProfit: 14200000,
    isSample: true,
  },
];

export const SAMPLE_SCENARIOS: ScenarioData[] = [
  {
    id: 'A',
    name: 'Konservatif (Saat Ini)',
    sellingPrice: 129000,
    hpp: 51000,
    adminPct: 12.5,
    affiliatePct: 5,
    adBudget: 6000000,
    conversionRate: 2.2,
    orders: 450,
    operationalCost: 5500000,
  },
  {
    id: 'B',
    name: 'Optimasi Harga & CR',
    sellingPrice: 139000,
    hpp: 49000,
    adminPct: 12.5,
    affiliatePct: 6,
    adBudget: 8500000,
    conversionRate: 2.9,
    orders: 620,
    operationalCost: 6200000,
  },
  {
    id: 'C',
    name: 'Ekspansi Agresif',
    sellingPrice: 125000,
    hpp: 46000,
    adminPct: 13,
    affiliatePct: 10,
    adBudget: 15000000,
    conversionRate: 3.4,
    orders: 980,
    operationalCost: 8500000,
  },
];

export function createInitialState(): AppState {
  return {
    settings: DEFAULT_SETTINGS,
    products: SAMPLE_PRODUCTS,
    sales: SAMPLE_SALES,
    cashflows: SAMPLE_CASHFLOWS,
    employees: SAMPLE_EMPLOYEES,
    scenarios: SAMPLE_SCENARIOS,
  };
}

export function createEmptyState(): AppState {
  return {
    settings: DEFAULT_SETTINGS,
    products: [],
    sales: [],
    cashflows: [],
    employees: [],
    scenarios: SAMPLE_SCENARIOS,
  };
}
