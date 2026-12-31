import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  AppState,
  BusinessSettings,
  CashflowEntry,
  ConfirmOptions,
  CurrencyCode,
  Employee,
  Product,
  SaleTransaction,
  ScenarioData,
  ToastMessage,
} from '../types';
import { createEmptyState, createInitialState } from '../data/seed';
import { generateId } from '../utils/format';
import { convertFromIDR, formatMoneyWithCurrency, getCurrencyMeta } from '../utils/tax';

const STORAGE_KEY = 'sellerprofit_pro_state_v1';

interface AppContextValue {
  state: AppState;
  toasts: ToastMessage[];
  confirmState: ConfirmOptions | null;
  notify: (message: string, type?: ToastMessage['type']) => void;
  dismissToast: (id: string) => void;
  confirm: (options: ConfirmOptions) => void;
  closeConfirm: () => void;
  updateSettings: (partial: Partial<BusinessSettings>) => void;
  addProduct: (product: Omit<Product, 'id'>) => void;
  updateProduct: (product: Product) => void;
  deleteProduct: (id: string) => void;
  addSale: (sale: Omit<SaleTransaction, 'id'>, alsoUpdateStock?: boolean, alsoAddCashflow?: boolean) => void;
  deleteSale: (id: string) => void;
  addCashflow: (entry: Omit<CashflowEntry, 'id'>) => void;
  deleteCashflow: (id: string) => void;
  addEmployee: (emp: Omit<Employee, 'id'>) => void;
  updateEmployee: (emp: Employee) => void;
  deleteEmployee: (id: string) => void;
  updateScenarios: (scenarios: ScenarioData[]) => void;
  setCurrency: (code: CurrencyCode) => void;
  formatMoney: (amountIDR: number) => string;
  convertAmount: (amountIDR: number) => number;
  importFullState: (next: AppState) => void;
  removeSampleData: () => void;
  restoreSampleData: () => void;
  resetAllData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function loadPersistedState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<AppState>;
    const base = createInitialState();
    return {
      settings: {
        ...base.settings,
        ...(parsed.settings ?? {}),
        exchangeRates: { ...base.settings.exchangeRates, ...(parsed.settings?.exchangeRates ?? {}) },
        tax: { ...base.settings.tax, ...(parsed.settings?.tax ?? {}) },
        shopeeFees: { ...base.settings.shopeeFees, ...(parsed.settings?.shopeeFees ?? {}) },
        tiktokFees: { ...base.settings.tiktokFees, ...(parsed.settings?.tiktokFees ?? {}) },
      },
      products: Array.isArray(parsed.products) ? parsed.products : base.products,
      sales: Array.isArray(parsed.sales) ? parsed.sales : base.sales,
      cashflows: Array.isArray(parsed.cashflows) ? parsed.cashflows : base.cashflows,
      employees: Array.isArray(parsed.employees) ? parsed.employees : base.employees,
      scenarios: Array.isArray(parsed.scenarios) && parsed.scenarios.length === 3 ? parsed.scenarios : base.scenarios,
    };
  } catch {
    return createInitialState();
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(() => loadPersistedState());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmOptions | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage quota exceeded or restricted environment
    }
  }, [state]);

  const notify = useCallback((message: string, type: ToastMessage['type'] = 'success') => {
    const id = generateId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const confirm = useCallback((options: ConfirmOptions) => {
    setConfirmState(options);
  }, []);

  const closeConfirm = useCallback(() => {
    setConfirmState(null);
  }, []);

  const updateSettings = useCallback((partial: Partial<BusinessSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...partial },
    }));
  }, []);

  const addProduct = useCallback((product: Omit<Product, 'id'>) => {
    const next: Product = { ...product, id: generateId('prod'), isSample: false };
    setState((prev) => ({ ...prev, products: [next, ...prev.products] }));
    notify('Produk berhasil ditambahkan ke database.');
  }, [notify]);

  const updateProduct = useCallback((product: Product) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => (p.id === product.id ? { ...product, isSample: false } : p)),
    }));
    notify('Perubahan data produk berhasil disimpan.');
  }, [notify]);

  const deleteProduct = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== id),
    }));
    notify('Produk berhasil dihapus.', 'info');
  }, [notify]);

  const addSale = useCallback(
    (sale: Omit<SaleTransaction, 'id'>, alsoUpdateStock = true, alsoAddCashflow = false) => {
      const next: SaleTransaction = { ...sale, id: generateId('sale'), isSample: false };
      setState((prev) => {
        const products = alsoUpdateStock
          ? prev.products.map((p) =>
              p.id === sale.productId ? { ...p, stockOut: p.stockOut + sale.qty } : p
            )
          : prev.products;

        let cashflows = prev.cashflows;
        if (alsoAddCashflow) {
          const netSettlement =
            sale.qty * sale.unitPrice -
            sale.sellerDiscount -
            sale.marketplaceFee -
            sale.affiliateFee -
            sale.refundAmount;
          const labelMap: Record<string, string> = {
            shopee: 'Penjualan Shopee',
            tiktok: 'Penjualan TikTok Shop',
            lainnya: 'Penjualan Marketplace Lain',
            langsung: 'Penjualan Langsung',
          };
          cashflows = [
            {
              id: generateId('cf'),
              date: sale.date,
              type: 'in',
              category: labelMap[sale.marketplace] || 'Penjualan',
              description: `Settlement ${sale.productName} (${sale.qty} unit)`,
              amount: Math.max(0, Math.round(netSettlement)),
              marketplace: sale.marketplace,
              isSample: false,
            },
            ...prev.cashflows,
          ];
        }

        return {
          ...prev,
          sales: [next, ...prev.sales],
          products,
          cashflows,
        };
      });
      notify('Transaksi penjualan berhasil dicatat.');
    },
    [notify]
  );

  const deleteSale = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      sales: prev.sales.filter((s) => s.id !== id),
    }));
    notify('Transaksi penjualan berhasil dihapus.', 'info');
  }, [notify]);

  const addCashflow = useCallback((entry: Omit<CashflowEntry, 'id'>) => {
    const next: CashflowEntry = { ...entry, id: generateId('cf'), isSample: false };
    setState((prev) => ({
      ...prev,
      cashflows: [next, ...prev.cashflows],
    }));
    notify('Catatan arus kas berhasil disimpan.');
  }, [notify]);

  const deleteCashflow = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      cashflows: prev.cashflows.filter((c) => c.id !== id),
    }));
    notify('Catatan arus kas berhasil dihapus.', 'info');
  }, [notify]);

  const addEmployee = useCallback((emp: Omit<Employee, 'id'>) => {
    const next: Employee = { ...emp, id: generateId('emp'), isSample: false };
    setState((prev) => ({
      ...prev,
      employees: [...prev.employees, next],
    }));
    notify('Data karyawan berhasil ditambahkan.');
  }, [notify]);

  const updateEmployee = useCallback((emp: Employee) => {
    setState((prev) => ({
      ...prev,
      employees: prev.employees.map((e) => (e.id === emp.id ? { ...emp, isSample: false } : e)),
    }));
    notify('Data karyawan berhasil diperbarui.');
  }, [notify]);

  const deleteEmployee = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      employees: prev.employees.filter((e) => e.id !== id),
    }));
    notify('Data karyawan berhasil dihapus.', 'info');
  }, [notify]);

  const updateScenarios = useCallback((scenarios: ScenarioData[]) => {
    setState((prev) => ({ ...prev, scenarios }));
  }, []);

  const setCurrency = useCallback(
    (code: CurrencyCode) => {
      const meta = getCurrencyMeta(code);
      setState((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          currencyCode: code,
          currencySymbol: meta.symbol,
        },
      }));
      notify(`Mata uang diubah ke ${meta.code} (${meta.symbol}).`, 'info');
    },
    [notify]
  );

  const formatMoney = useCallback(
    (amountIDR: number) =>
      formatMoneyWithCurrency(amountIDR, state.settings.currencyCode, state.settings.exchangeRates),
    [state.settings.currencyCode, state.settings.exchangeRates]
  );

  const convertAmount = useCallback(
    (amountIDR: number) =>
      convertFromIDR(amountIDR, state.settings.currencyCode, state.settings.exchangeRates),
    [state.settings.currencyCode, state.settings.exchangeRates]
  );

  const importFullState = useCallback((next: AppState) => {
    setState(next);
    notify('Backup data berhasil dipulihkan.');
  }, [notify]);

  const removeSampleData = useCallback(() => {
    setState((prev) => ({
      ...prev,
      products: prev.products.filter((p) => !p.isSample),
      sales: prev.sales.filter((s) => !s.isSample),
      cashflows: prev.cashflows.filter((c) => !c.isSample),
      employees: prev.employees.filter((e) => !e.isSample),
    }));
    notify('Seluruh data contoh berhasil dihapus.', 'info');
  }, [notify]);

  const restoreSampleData = useCallback(() => {
    setState(createInitialState());
    notify('Data contoh berhasil dimuat kembali.');
  }, [notify]);

  const resetAllData = useCallback(() => {
    setState(createEmptyState());
    notify('Seluruh data transaksi telah direset.', 'warning');
  }, [notify]);

  return (
    <AppContext.Provider
      value={{
        state,
        toasts,
        confirmState,
        notify,
        dismissToast,
        confirm,
        closeConfirm,
        updateSettings,
        addProduct,
        updateProduct,
        deleteProduct,
        addSale,
        deleteSale,
        addCashflow,
        deleteCashflow,
        addEmployee,
        updateEmployee,
        deleteEmployee,
        updateScenarios,
        setCurrency,
        formatMoney,
        convertAmount,
        importFullState,
        removeSampleData,
        restoreSampleData,
        resetAllData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppStore(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppStore harus digunakan di dalam AppProvider');
  }
  return ctx;
}
