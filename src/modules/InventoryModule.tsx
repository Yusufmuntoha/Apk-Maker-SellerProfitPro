import React, { useMemo, useState } from 'react';
import { AlertTriangle, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { Marketplace, Product } from '../types';
import { availableStock, formatCurrency, formatNumber, marketplaceLabel } from '../utils/format';
import { EmptyState, FormField, NumberInput, PageHeader, SectionCard, SelectInput, StatTile, TextInput } from '../components/ui/Primitives';

const EMPTY_FORM: Omit<Product, 'id'> = {
  sku: '',
  name: '',
  category: '',
  hpp: 50000,
  sellingPrice: 125000,
  initialStock: 100,
  stockIn: 0,
  stockOut: 0,
  minStock: 20,
  supplier: '',
  packingCost: 3500,
  marketplace: 'shopee',
};

export function InventoryModule() {
  const { state, addProduct, updateProduct, deleteProduct, confirm, notify } = useAppStore();
  const sym = state.settings.currencySymbol;

  const [query, setQuery] = useState('');
  const [mpFilter, setMpFilter] = useState<'all' | Marketplace>('all');
  const [onlyLow, setOnlyLow] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<Product, 'id'>>(EMPTY_FORM);

  const enriched = useMemo(() => {
    return state.products.map((p) => {
      const avail = availableStock(p);
      const isLow = avail <= p.minStock;
      const inventoryValue = avail * p.hpp;
      const potentialRevenue = avail * p.sellingPrice;
      return { ...p, avail, isLow, inventoryValue, potentialRevenue };
    });
  }, [state.products]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enriched.filter((p) => {
      if (mpFilter !== 'all' && p.marketplace !== mpFilter) return false;
      if (onlyLow && !p.isLow) return false;
      if (!q) return true;
      return (
        p.sku.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.supplier.toLowerCase().includes(q)
      );
    });
  }, [enriched, query, mpFilter, onlyLow]);

  const summary = useMemo(() => {
    const totalSku = enriched.length;
    const totalUnits = enriched.reduce((sum, p) => sum + p.avail, 0);
    const totalValue = enriched.reduce((sum, p) => sum + p.inventoryValue, 0);
    const lowStockCount = enriched.filter((p) => p.isLow).length;
    return { totalSku, totalUnits, totalValue, lowStockCount };
  }, [enriched]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditingId(p.id);
    setForm({
      sku: p.sku,
      name: p.name,
      category: p.category,
      hpp: p.hpp,
      sellingPrice: p.sellingPrice,
      initialStock: p.initialStock,
      stockIn: p.stockIn,
      stockOut: p.stockOut,
      minStock: p.minStock,
      supplier: p.supplier,
      packingCost: p.packingCost,
      marketplace: p.marketplace,
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.sku.trim() || !form.name.trim()) {
      notify('Kode SKU dan Nama Produk wajib diisi.', 'error');
      return;
    }
    if (editingId) {
      updateProduct({ ...form, id: editingId });
    } else {
      addProduct(form);
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Manajemen Produk & Inventory"
        subtitle="Database SKU lengkap dengan perhitungan stok tersedia, nilai persediaan, dan peringatan stok menipis."
        actions={
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tambah Produk
          </button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatTile label="Total SKU Aktif" value={`${summary.totalSku} SKU`} />
        <StatTile label="Total Stok Tersedia" value={`${formatNumber(summary.totalUnits)} unit`} />
        <StatTile label="Nilai Persediaan (HPP)" value={formatCurrency(summary.totalValue, sym)} />
        <StatTile
          label="Notifikasi Stok Menipis"
          value={`${summary.lowStockCount} SKU`}
          meta={summary.lowStockCount > 0 ? 'Perlu segera restock' : 'Semua stok aman'}
          tone={summary.lowStockCount > 0 ? 'warning' : 'positive'}
        />
      </div>

      {summary.lowStockCount > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              Terdapat <strong>{summary.lowStockCount} produk</strong> berada di bawah atau sama dengan batas minimum stok.
            </span>
          </div>
          <button
            onClick={() => setOnlyLow(!onlyLow)}
            className="text-amber-900 font-semibold underline cursor-pointer self-start sm:self-auto"
          >
            {onlyLow ? 'Tampilkan Semua' : 'Filter Stok Menipis'}
          </button>
        </div>
      )}

      <SectionCard
        title="Daftar Produk & Stok"
        right={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari SKU, nama, supplier..."
                className="rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 outline-none focus:border-slate-900"
              />
            </div>
            <select
              value={mpFilter}
              onChange={(e) => setMpFilter(e.target.value as 'all' | Marketplace)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            >
              <option value="all">Semua Marketplace</option>
              <option value="shopee">Shopee</option>
              <option value="tiktok">TikTok Shop</option>
              <option value="lainnya">Marketplace Lain</option>
              <option value="langsung">Langsung</option>
            </select>
          </div>
        }
      >
        {filtered.length === 0 ? (
          <EmptyState
            title="Tidak ada produk ditemukan"
            description="Tambahkan produk baru atau ubah kata kunci pencarian Anda."
            actionLabel="Tambah Produk"
            onAction={openCreate}
          />
        ) : (
          <div className="overflow-x-auto -mx-5 px-5">
            <table className="w-full text-xs text-left border-collapse min-w-[980px]">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-medium">
                  <th className="py-2.5 pr-3">SKU</th>
                  <th className="py-2.5 pr-3">Nama Produk</th>
                  <th className="py-2.5 pr-3">Kategori</th>
                  <th className="py-2.5 pr-3">Channel</th>
                  <th className="py-2.5 pr-3 text-right">HPP</th>
                  <th className="py-2.5 pr-3 text-right">Harga Jual</th>
                  <th className="py-2.5 pr-3 text-right">Awal</th>
                  <th className="py-2.5 pr-3 text-right">Masuk</th>
                  <th className="py-2.5 pr-3 text-right">Keluar</th>
                  <th className="py-2.5 pr-3 text-right">Tersedia</th>
                  <th className="py-2.5 pr-3 text-right">Nilai Stok</th>
                  <th className="py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => (
                  <tr key={p.id} className={p.isLow ? 'bg-amber-50/40 hover:bg-amber-50/80' : 'hover:bg-slate-50'}>
                    <td className="py-2.5 pr-3 font-mono text-slate-600 whitespace-nowrap">{p.sku}</td>
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-slate-900">{p.name}</div>
                      <div className="text-[11px] text-slate-400">{p.supplier || '-'}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600">{p.category}</td>
                    <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">{marketplaceLabel(p.marketplace)}</td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatCurrency(p.hpp, sym)}</td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatCurrency(p.sellingPrice, sym)}</td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-500">{p.initialStock}</td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-emerald-700">+{p.stockIn}</td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-600">-{p.stockOut}</td>
                    <td className={`py-2.5 pr-3 text-right font-mono font-semibold tabular-nums ${p.isLow ? 'text-amber-700' : 'text-slate-900'}`}>
                      {p.avail} {p.isLow ? '(!)' : ''}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatCurrency(p.inventoryValue, sym)}</td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <button
                        onClick={() => openEdit(p)}
                        className="text-slate-400 hover:text-slate-900 p-1 cursor-pointer"
                        aria-label="Edit produk"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() =>
                          confirm({
                            title: 'Hapus Produk?',
                            message: `Produk "${p.name}" (${p.sku}) akan dihapus dari database inventory.`,
                            confirmLabel: 'Hapus',
                            danger: true,
                            onConfirm: () => deleteProduct(p.id),
                          })
                        }
                        className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                        aria-label="Hapus produk"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {/* Product Form Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto no-print">
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl my-8 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                {editingId ? 'Edit Data Produk' : 'Tambah Produk Baru'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField label="Kode SKU"><TextInput value={form.sku} onChange={(v) => setForm({ ...form, sku: v })} placeholder="KL-001" /></FormField>
                <FormField label="Nama Produk"><TextInput value={form.name} onChange={(v) => setForm({ ...form, name: v })} placeholder="Nama produk" /></FormField>
                <FormField label="Kategori"><TextInput value={form.category} onChange={(v) => setForm({ ...form, category: v })} placeholder="Fashion / Skincare" /></FormField>
                <FormField label="Supplier"><TextInput value={form.supplier} onChange={(v) => setForm({ ...form, supplier: v })} placeholder="Nama supplier" /></FormField>
                <FormField label="HPP / Unit"><NumberInput value={form.hpp} onChange={(v) => setForm({ ...form, hpp: v })} prefix={sym} /></FormField>
                <FormField label="Harga Jual / Unit"><NumberInput value={form.sellingPrice} onChange={(v) => setForm({ ...form, sellingPrice: v })} prefix={sym} /></FormField>
                <FormField label="Biaya Packing / Unit"><NumberInput value={form.packingCost} onChange={(v) => setForm({ ...form, packingCost: v })} prefix={sym} /></FormField>
                <FormField label="Marketplace Utama">
                  <SelectInput
                    value={form.marketplace}
                    onChange={(v) => setForm({ ...form, marketplace: v as Marketplace })}
                    options={[
                      { value: 'shopee', label: 'Shopee' },
                      { value: 'tiktok', label: 'TikTok Shop' },
                      { value: 'lainnya', label: 'Marketplace Lain' },
                      { value: 'langsung', label: 'Penjualan Langsung' },
                    ]}
                  />
                </FormField>
                <FormField label="Stok Awal"><NumberInput value={form.initialStock} onChange={(v) => setForm({ ...form, initialStock: v })} /></FormField>
                <FormField label="Stok Masuk"><NumberInput value={form.stockIn} onChange={(v) => setForm({ ...form, stockIn: v })} /></FormField>
                <FormField label="Stok Keluar"><NumberInput value={form.stockOut} onChange={(v) => setForm({ ...form, stockOut: v })} /></FormField>
                <FormField label="Minimum Stok (Alert)"><NumberInput value={form.minStock} onChange={(v) => setForm({ ...form, minStock: v })} /></FormField>
              </div>
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                  Batal
                </button>
                <button type="submit" className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer">
                  Simpan Produk
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
