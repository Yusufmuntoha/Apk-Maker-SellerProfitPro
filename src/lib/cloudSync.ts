import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AppState,
  BusinessSettings,
  CashflowEntry,
  Employee,
  Marketplace,
  Product,
  SaleTransaction,
  ScenarioData,
} from '../types';
import { DEFAULT_SETTINGS } from '../data/seed';
import { db, handleFirestoreError, OperationType } from './firebase';

const VALID_MARKETPLACES: Marketplace[] = ['shopee', 'tiktok', 'lainnya', 'langsung'];

function sanitizeId(raw: string, fallbackPrefix: string): string {
  const cleaned = (raw || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  return cleaned || `${fallbackPrefix}_${Date.now()}`;
}

function clampStr(raw: string | undefined | null, maxLen: number): string {
  return String(raw ?? '').slice(0, maxLen);
}

function safeDateStr(raw: string | undefined | null): string {
  if (raw && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(raw)) return raw;
  return new Date().toISOString().slice(0, 10);
}

function safeMp(raw: string | undefined | null): Marketplace {
  return VALID_MARKETPLACES.includes(raw as Marketplace) ? (raw as Marketplace) : 'shopee';
}

function safeNumNonNeg(raw: number | undefined | null): number {
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function safeNumAny(raw: number | undefined | null): number {
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

export async function syncUserProfile(user: User): Promise<void> {
  const uid = user.uid;
  const userRef = doc(db, 'users', uid);
  const privRef = doc(db, 'users', uid, 'private', 'profile');

  try {
    const existing = await getDoc(userRef);
    const displayName = clampStr(user.displayName || 'Seller', 120);
    const photoURL = clampStr(user.photoURL || '', 500);
    if (existing.exists()) {
      await updateDoc(userRef, {
        displayName,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(userRef, {
        uid,
        displayName,
        photoURL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }

  if (user.email) {
    try {
      const existingPriv = await getDoc(privRef);
      const email = clampStr(user.email, 254);
      if (existingPriv.exists()) {
        await updateDoc(privRef, {
          email,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(privRef, {
          ownerId: uid,
          email,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}/private/profile`);
    }
  }
}

export async function saveWorkspaceToCloud(uid: string, state: AppState): Promise<void> {
  // 1. Save settings & scenarios (no base64 logo stored in Firestore)
  const settingsRef = doc(db, 'users', uid, 'workspace', 'main');
  const s = state.settings;
  const settingsPayload = {
    ownerId: uid,
    businessName: clampStr(s.businessName, 120),
    storeName: clampStr(s.storeName, 120),
    ownerName: clampStr(s.ownerName, 120),
    currencyCode: s.currencyCode,
    currencySymbol: clampStr(s.currencySymbol, 8),
    defaultProfitTargetPct: Math.max(-100, Math.min(1000, safeNumAny(s.defaultProfitTargetPct))),
    openingCashBalance: safeNumAny(s.openingCashBalance),
    monthlyOperationalFixed: safeNumAny(s.monthlyOperationalFixed),
    monthlyPayrollFixed: safeNumAny(s.monthlyPayrollFixed),
    exchangeRates: { ...s.exchangeRates },
    tax: { ...s.tax },
    shopeeFees: { ...s.shopeeFees },
    tiktokFees: { ...s.tiktokFees },
    scenarios: state.scenarios.slice(0, 10),
  };

  try {
    const existingSettings = await getDoc(settingsRef);
    if (existingSettings.exists()) {
      await updateDoc(settingsRef, {
        ...settingsPayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(settingsRef, {
        ...settingsPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/workspace/main`);
  }

  // Helper to upsert list collections respecting createdAt immutability and quota batching
  const syncCollection = async (
    subName: string,
    items: { id: string; data: Record<string, unknown> }[]
  ) => {
    const colPath = `users/${uid}/${subName}`;
    try {
      const existingSnap = await getDocs(
        query(collection(db, colPath), where('ownerId', '==', uid), limit(250))
      );
      const existingMap = new Map(existingSnap.docs.map((d) => [d.id, d.data()]));

      const activeIds = new Set<string>();
      const ops: (() => void)[] = [];
      let batch = writeBatch(db);
      let count = 0;

      const flush = async () => {
        if (count > 0) {
          await batch.commit();
          batch = writeBatch(db);
          count = 0;
        }
      };

      for (const item of items.slice(0, 200)) {
        const docId = sanitizeId(item.id, subName.slice(0, 4));
        activeIds.add(docId);
        const ref = doc(db, colPath, docId);
        const prev = existingMap.get(docId);
        if (prev) {
          batch.update(ref, {
            ...item.data,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(ref, {
            ...item.data,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        count += 1;
        if (count >= 350) await flush();
      }

      // Delete removed docs so cloud stays in sync
      for (const existingDoc of existingSnap.docs) {
        if (!activeIds.has(existingDoc.id)) {
          batch.delete(existingDoc.ref);
          count += 1;
          if (count >= 350) await flush();
        }
      }

      void ops;
      await flush();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, colPath);
    }
  };

  await syncCollection(
    'products',
    state.products.map((p) => ({
      id: p.id,
      data: {
        ownerId: uid,
        sku: clampStr(p.sku || 'SKU', 64),
        name: clampStr(p.name || 'Produk', 160),
        category: clampStr(p.category, 80),
        hpp: safeNumNonNeg(p.hpp),
        sellingPrice: safeNumNonNeg(p.sellingPrice),
        initialStock: safeNumNonNeg(p.initialStock),
        stockIn: safeNumNonNeg(p.stockIn),
        stockOut: safeNumNonNeg(p.stockOut),
        minStock: safeNumNonNeg(p.minStock),
        supplier: clampStr(p.supplier, 120),
        packingCost: safeNumNonNeg(p.packingCost),
        marketplace: safeMp(p.marketplace),
      },
    }))
  );

  await syncCollection(
    'sales',
    state.sales.map((r) => ({
      id: r.id,
      data: {
        ownerId: uid,
        date: safeDateStr(r.date),
        productId: clampStr(r.productId, 128),
        productName: clampStr(r.productName || 'Produk', 160),
        marketplace: safeMp(r.marketplace),
        qty: safeNumNonNeg(r.qty),
        unitPrice: safeNumNonNeg(r.unitPrice),
        hppPerUnit: safeNumNonNeg(r.hppPerUnit),
        packingPerUnit: safeNumNonNeg(r.packingPerUnit),
        marketplaceFee: safeNumNonNeg(r.marketplaceFee),
        adCost: safeNumNonNeg(r.adCost),
        affiliateFee: safeNumNonNeg(r.affiliateFee),
        sellerDiscount: safeNumNonNeg(r.sellerDiscount),
        operationalCost: safeNumNonNeg(r.operationalCost),
        refundAmount: safeNumNonNeg(r.refundAmount),
      },
    }))
  );

  await syncCollection(
    'cashflows',
    state.cashflows.map((c) => ({
      id: c.id,
      data: {
        ownerId: uid,
        date: safeDateStr(c.date),
        type: c.type === 'out' ? 'out' : 'in',
        category: clampStr(c.category || 'Umum', 80),
        description: clampStr(c.description, 240),
        amount: safeNumNonNeg(c.amount),
        marketplace: c.marketplace && VALID_MARKETPLACES.includes(c.marketplace) ? c.marketplace : '',
      },
    }))
  );

  await syncCollection(
    'employees',
    state.employees.map((e) => ({
      id: e.id,
      data: {
        ownerId: uid,
        name: clampStr(e.name || 'Karyawan', 120),
        role: clampStr(e.role, 100),
        baseSalary: safeNumNonNeg(e.baseSalary),
        salesCommission: safeNumNonNeg(e.salesCommission),
        targetBonus: safeNumNonNeg(e.targetBonus),
        bpjsCost: safeNumNonNeg(e.bpjsCost),
        allowance: safeNumNonNeg(e.allowance),
        attributedRevenue: safeNumNonNeg(e.attributedRevenue),
        attributedGrossProfit: safeNumAny(e.attributedGrossProfit),
      },
    }))
  );
}

export async function loadWorkspaceFromCloud(
  uid: string,
  localLogoDataUrl: string
): Promise<AppState | null> {
  const settingsRef = doc(db, 'users', uid, 'workspace', 'main');
  let settingsSnap;
  try {
    settingsSnap = await getDoc(settingsRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}/workspace/main`);
  }

  if (!settingsSnap.exists()) return null;

  const raw = settingsSnap.data();
  const settings: BusinessSettings = {
    ...DEFAULT_SETTINGS,
    businessName: String(raw.businessName ?? DEFAULT_SETTINGS.businessName),
    storeName: String(raw.storeName ?? DEFAULT_SETTINGS.storeName),
    ownerName: String(raw.ownerName ?? DEFAULT_SETTINGS.ownerName),
    logoDataUrl: localLogoDataUrl || '',
    currencyCode: raw.currencyCode ?? DEFAULT_SETTINGS.currencyCode,
    currencySymbol: String(raw.currencySymbol ?? DEFAULT_SETTINGS.currencySymbol),
    defaultProfitTargetPct: safeNumAny(raw.defaultProfitTargetPct),
    openingCashBalance: safeNumAny(raw.openingCashBalance),
    monthlyOperationalFixed: safeNumAny(raw.monthlyOperationalFixed),
    monthlyPayrollFixed: safeNumAny(raw.monthlyPayrollFixed),
    exchangeRates: { ...DEFAULT_SETTINGS.exchangeRates, ...(raw.exchangeRates ?? {}) },
    tax: { ...DEFAULT_SETTINGS.tax, ...(raw.tax ?? {}) },
    shopeeFees: { ...DEFAULT_SETTINGS.shopeeFees, ...(raw.shopeeFees ?? {}) },
    tiktokFees: { ...DEFAULT_SETTINGS.tiktokFees, ...(raw.tiktokFees ?? {}) },
  };

  const scenarios: ScenarioData[] =
    Array.isArray(raw.scenarios) && raw.scenarios.length === 3 ? raw.scenarios : [];

  const fetchList = async (subName: string) => {
    const colPath = `users/${uid}/${subName}`;
    try {
      const snap = await getDocs(
        query(collection(db, colPath), where('ownerId', '==', uid), limit(250))
      );
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
  };

  const [prodRows, saleRows, cfRows, empRows] = await Promise.all([
    fetchList('products'),
    fetchList('sales'),
    fetchList('cashflows'),
    fetchList('employees'),
  ]);

  const products: Product[] = prodRows.map((p: Record<string, unknown>) => ({
    id: String(p.id),
    sku: String(p.sku ?? ''),
    name: String(p.name ?? ''),
    category: String(p.category ?? ''),
    hpp: safeNumNonNeg(p.hpp as number),
    sellingPrice: safeNumNonNeg(p.sellingPrice as number),
    initialStock: safeNumNonNeg(p.initialStock as number),
    stockIn: safeNumNonNeg(p.stockIn as number),
    stockOut: safeNumNonNeg(p.stockOut as number),
    minStock: safeNumNonNeg(p.minStock as number),
    supplier: String(p.supplier ?? ''),
    packingCost: safeNumNonNeg(p.packingCost as number),
    marketplace: safeMp(p.marketplace as string),
  }));

  const sales: SaleTransaction[] = saleRows.map((r: Record<string, unknown>) => ({
    id: String(r.id),
    date: safeDateStr(r.date as string),
    productId: String(r.productId ?? ''),
    productName: String(r.productName ?? ''),
    marketplace: safeMp(r.marketplace as string),
    qty: safeNumNonNeg(r.qty as number),
    unitPrice: safeNumNonNeg(r.unitPrice as number),
    hppPerUnit: safeNumNonNeg(r.hppPerUnit as number),
    packingPerUnit: safeNumNonNeg(r.packingPerUnit as number),
    marketplaceFee: safeNumNonNeg(r.marketplaceFee as number),
    adCost: safeNumNonNeg(r.adCost as number),
    affiliateFee: safeNumNonNeg(r.affiliateFee as number),
    sellerDiscount: safeNumNonNeg(r.sellerDiscount as number),
    operationalCost: safeNumNonNeg(r.operationalCost as number),
    refundAmount: safeNumNonNeg(r.refundAmount as number),
  }));

  const cashflows: CashflowEntry[] = cfRows.map((c: Record<string, unknown>) => ({
    id: String(c.id),
    date: safeDateStr(c.date as string),
    type: c.type === 'out' ? 'out' : 'in',
    category: String(c.category ?? ''),
    description: String(c.description ?? ''),
    amount: safeNumNonNeg(c.amount as number),
    marketplace: c.marketplace ? safeMp(c.marketplace as string) : undefined,
  }));

  const employees: Employee[] = empRows.map((e: Record<string, unknown>) => ({
    id: String(e.id),
    name: String(e.name ?? ''),
    role: String(e.role ?? ''),
    baseSalary: safeNumNonNeg(e.baseSalary as number),
    salesCommission: safeNumNonNeg(e.salesCommission as number),
    targetBonus: safeNumNonNeg(e.targetBonus as number),
    bpjsCost: safeNumNonNeg(e.bpjsCost as number),
    allowance: safeNumNonNeg(e.allowance as number),
    attributedRevenue: safeNumNonNeg(e.attributedRevenue as number),
    attributedGrossProfit: safeNumAny(e.attributedGrossProfit as number),
  }));

  return {
    settings,
    products,
    sales,
    cashflows,
    employees,
    scenarios,
  };
}
