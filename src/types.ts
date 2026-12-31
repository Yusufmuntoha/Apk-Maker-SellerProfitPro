export type Marketplace = 'shopee' | 'tiktok' | 'lainnya' | 'langsung';
export type FilterMarketplace = 'all' | 'shopee' | 'tiktok' | 'lainnya' | 'langsung';

export type CurrencyCode = 'IDR' | 'USD' | 'SGD' | 'MYR' | 'EUR' | 'CNY' | 'JPY';

export interface TaxSettings {
  enablePpn: boolean;
  ppnRatePct: number; // Default 11% (PPN Indonesia)
  ppnMode: 'exclusive' | 'inclusive'; // Exclude from price or extract from gross
  enablePphFinalUmkm: boolean;
  pphFinalRatePct: number; // Default 0.5% (PP 55/2022)
  umkmEntityType: 'individual' | 'corporate'; // Orang Pribadi (bebas Rp 500jt/thn) vs Badan
  annualRevenueYtd: number; // Omzet kumulatif tahun berjalan (IDR)
  enableNetProfitTax: boolean;
  netProfitTaxRatePct: number; // Default 22% PPh Badan atau tarif efektif
  applyUmkmFacility50: boolean; // Fasilitas Pasal 31E (diskon 50% tarif -> 11%)
}

export type ModuleId =
  | 'dashboard'
  | 'market-trend'
  | 'store-diagnosis'
  | 'pricing'
  | 'marketplace'
  | 'pnl'
  | 'tax'
  | 'ads'
  | 'affiliate'
  | 'target'
  | 'bep'
  | 'inventory'
  | 'cashflow'
  | 'promo'
  | 'payroll'
  | 'ranking'
  | 'reports'
  | 'scenario'
  | 'guide'
  | 'settings';

export interface ShopeeFeeProfile {
  storeStatus: string;
  category: string;
  adminFeePct: number;
  freeShippingPct: number;
  promoProgramPct: number;
  transactionFeePct: number;
  affiliatePct: number;
  sellerVoucherFixed: number;
  adsFeePct: number;
  otherFeeFixed: number;
}

export interface TikTokFeeProfile {
  storeStatus: string;
  category: string;
  platformCommissionPct: number;
  serviceFeePct: number;
  promoProgramPct: number;
  affiliateCreatorPct: number;
  extraCommissionPct: number;
  sellerVoucherFixed: number;
  adsFeePct: number;
  otherFeeFixed: number;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  hpp: number;
  sellingPrice: number;
  initialStock: number;
  stockIn: number;
  stockOut: number;
  minStock: number;
  supplier: string;
  packingCost: number;
  marketplace: Marketplace;
  isSample?: boolean;
}

export interface SaleTransaction {
  id: string;
  date: string; // YYYY-MM-DD
  productId: string;
  productName: string;
  marketplace: Marketplace;
  qty: number;
  unitPrice: number;
  hppPerUnit: number;
  packingPerUnit: number;
  marketplaceFee: number;
  adCost: number;
  affiliateFee: number;
  sellerDiscount: number;
  operationalCost: number;
  refundAmount: number;
  isSample?: boolean;
}

export interface CashflowEntry {
  id: string;
  date: string; // YYYY-MM-DD
  type: 'in' | 'out';
  category: string;
  description: string;
  amount: number;
  marketplace?: Marketplace;
  isSample?: boolean;
}

export interface Employee {
  id: string;
  name: string;
  role: string;
  baseSalary: number;
  salesCommission: number;
  targetBonus: number;
  bpjsCost: number;
  allowance: number;
  attributedRevenue: number;
  attributedGrossProfit: number;
  isSample?: boolean;
}

export interface ScenarioData {
  id: 'A' | 'B' | 'C';
  name: string;
  sellingPrice: number;
  hpp: number;
  adminPct: number;
  affiliatePct: number;
  adBudget: number;
  conversionRate: number;
  orders: number;
  operationalCost: number;
}

export interface BusinessSettings {
  businessName: string;
  storeName: string;
  ownerName: string;
  logoDataUrl: string;
  currencySymbol: string;
  currencyCode: CurrencyCode;
  exchangeRates: Record<CurrencyCode, number>; // Nilai 1 unit mata uang asing dalam IDR
  defaultProfitTargetPct: number;
  openingCashBalance: number;
  monthlyOperationalFixed: number;
  monthlyPayrollFixed: number;
  tax: TaxSettings;
  shopeeFees: ShopeeFeeProfile;
  tiktokFees: TikTokFeeProfile;
}

export interface AppState {
  settings: BusinessSettings;
  products: Product[];
  sales: SaleTransaction[];
  cashflows: CashflowEntry[];
  employees: Employee[];
  scenarios: ScenarioData[];
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  message: string;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
}
