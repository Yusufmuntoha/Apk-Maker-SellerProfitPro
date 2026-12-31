import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { Employee } from '../types';
import { formatCurrency, formatPercent, safeDiv } from '../utils/format';
import { EmptyState, FormField, NumberInput, PageHeader, SectionCard, StatTile, TextInput } from '../components/ui/Primitives';

const EMPTY_EMP: Omit<Employee, 'id'> = {
  name: '',
  role: '',
  baseSalary: 3500000,
  salesCommission: 0,
  targetBonus: 0,
  bpjsCost: 220000,
  allowance: 300000,
  attributedRevenue: 0,
  attributedGrossProfit: 0,
};

export function PayrollModule() {
  const { state, addEmployee, updateEmployee, deleteEmployee, confirm, notify } = useAppStore();
  const sym = state.settings.currencySymbol;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<Employee, 'id'>>(EMPTY_EMP);

  const enriched = useMemo(() => {
    return state.employees.map((e) => {
      const totalCost = e.baseSalary + e.salesCommission + e.targetBonus + e.bpjsCost + e.allowance;
      const netContribution = e.attributedGrossProfit - totalCost;
      const roi = safeDiv(netContribution, totalCost) * 100;
      return { ...e, totalCost, netContribution, roi };
    });
  }, [state.employees]);

  const totals = useMemo(() => {
    const totalPayroll = enriched.reduce((s, e) => s + e.totalCost, 0);
    const totalAttrProfit = enriched.reduce((s, e) => s + e.attributedGrossProfit, 0);
    const totalNetContribution = enriched.reduce((s, e) => s + e.netContribution, 0);
    return { totalPayroll, totalAttrProfit, totalNetContribution, count: enriched.length };
  }, [enriched]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_EMP);
    setModalOpen(true);
  };

  const openEdit = (e: Employee) => {
    setEditingId(e.id);
    setForm({
      name: e.name,
      role: e.role,
      baseSalary: e.baseSalary,
      salesCommission: e.salesCommission,
      targetBonus: e.targetBonus,
      bpjsCost: e.bpjsCost,
      allowance: e.allowance,
      attributedRevenue: e.attributedRevenue,
      attributedGrossProfit: e.attributedGrossProfit,
    });
    setModalOpen(true);
  };

  const handleSave = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!form.name.trim()) {
      notify('Nama karyawan wajib diisi.', 'error');
      return;
    }
    if (editingId) updateEmployee({ ...form, id: editingId });
    else addEmployee(form);
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Simulator Gaji & Karyawan"
        subtitle="Hitung gaji pokok, komisi penjualan, bonus target, BPJS, tunjangan, dan kontribusi laba bersih setiap anggota tim."
        actions={
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tambah Karyawan
          </button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatTile label="Jumlah Karyawan" value={`${totals.count} orang`} />
        <StatTile label="Total Biaya Tenaga Kerja" value={formatCurrency(totals.totalPayroll, sym)} meta="Per bulan" />
        <StatTile label="Kontribusi Laba Kotor" value={formatCurrency(totals.totalAttrProfit, sym)} />
        <StatTile
          label="Kontribusi Bersih Tim"
          value={formatCurrency(totals.totalNetContribution, sym)}
          meta="Laba kotor - biaya tenaga kerja"
          tone={totals.totalNetContribution >= 0 ? 'positive' : 'negative'}
        />
      </div>

      <SectionCard title="Daftar Biaya & Kontribusi Karyawan">
        {enriched.length === 0 ? (
          <EmptyState
            title="Belum ada data karyawan"
            description="Tambahkan admin, host live, atau staf gudang untuk menghitung total beban gaji dan kontribusinya."
            actionLabel="Tambah Karyawan"
            onAction={openCreate}
          />
        ) : (
          <div className="overflow-x-auto -mx-5 px-5">
            <table className="w-full text-xs text-left border-collapse min-w-[920px]">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-medium">
                  <th className="py-2.5 pr-3">Nama & Jabatan</th>
                  <th className="py-2.5 pr-3 text-right">Gaji Pokok</th>
                  <th className="py-2.5 pr-3 text-right">Komisi</th>
                  <th className="py-2.5 pr-3 text-right">Bonus</th>
                  <th className="py-2.5 pr-3 text-right">BPJS</th>
                  <th className="py-2.5 pr-3 text-right">Tunjangan</th>
                  <th className="py-2.5 pr-3 text-right">Total Biaya</th>
                  <th className="py-2.5 pr-3 text-right">Kontribusi Bersih</th>
                  <th className="py-2.5 pr-3 text-right">ROI</th>
                  <th className="py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {enriched.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-slate-900">{e.name}</div>
                      <div className="text-[11px] text-slate-500">{e.role || '-'}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatCurrency(e.baseSalary, sym)}</td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatCurrency(e.salesCommission, sym)}</td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatCurrency(e.targetBonus, sym)}</td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatCurrency(e.bpjsCost, sym)}</td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatCurrency(e.allowance, sym)}</td>
                    <td className="py-2.5 pr-3 text-right font-mono font-semibold tabular-nums text-slate-900">{formatCurrency(e.totalCost, sym)}</td>
                    <td className={`py-2.5 pr-3 text-right font-mono font-semibold tabular-nums ${e.netContribution >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {formatCurrency(e.netContribution, sym)}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatPercent(e.roi)}</td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <button onClick={() => openEdit(e)} className="text-slate-400 hover:text-slate-900 p-1 cursor-pointer"><Pencil className="w-3.5 h-3.5" /></button>
                      <button
                        onClick={() =>
                          confirm({
                            title: 'Hapus Karyawan?',
                            message: `Data karyawan "${e.name}" akan dihapus.`,
                            confirmLabel: 'Hapus',
                            danger: true,
                            onConfirm: () => deleteEmployee(e.id),
                          })
                        }
                        className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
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

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto no-print">
          <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-xl my-8 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                {editingId ? 'Edit Data Karyawan' : 'Tambah Karyawan Baru'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField label="Nama Karyawan"><TextInput value={form.name} onChange={(v) => setForm({ ...form, name: v })} /></FormField>
                <FormField label="Jabatan"><TextInput value={form.role} onChange={(v) => setForm({ ...form, role: v })} placeholder="Host Live / Admin / Packing" /></FormField>
                <FormField label="Gaji Pokok"><NumberInput value={form.baseSalary} onChange={(v) => setForm({ ...form, baseSalary: v })} prefix={sym} /></FormField>
                <FormField label="Komisi Penjualan"><NumberInput value={form.salesCommission} onChange={(v) => setForm({ ...form, salesCommission: v })} prefix={sym} /></FormField>
                <FormField label="Bonus Target"><NumberInput value={form.targetBonus} onChange={(v) => setForm({ ...form, targetBonus: v })} prefix={sym} /></FormField>
                <FormField label="Biaya BPJS"><NumberInput value={form.bpjsCost} onChange={(v) => setForm({ ...form, bpjsCost: v })} prefix={sym} /></FormField>
                <FormField label="Tunjangan"><NumberInput value={form.allowance} onChange={(v) => setForm({ ...form, allowance: v })} prefix={sym} /></FormField>
                <FormField label="Omzet Dihasilkan"><NumberInput value={form.attributedRevenue} onChange={(v) => setForm({ ...form, attributedRevenue: v })} prefix={sym} /></FormField>
                <div className="sm:col-span-2">
                  <FormField label="Laba Kotor yang Dikontribusikan">
                    <NumberInput value={form.attributedGrossProfit} onChange={(v) => setForm({ ...form, attributedGrossProfit: v })} prefix={sym} />
                  </FormField>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 cursor-pointer">Batal</button>
                <button type="submit" className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer">Simpan</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
