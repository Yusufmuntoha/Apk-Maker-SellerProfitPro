import React, { useMemo, useState } from 'react';
import { ChartConfiguration } from 'chart.js';
import { Plus, Trash2 } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { formatCompactCurrency, formatCurrency, formatDateID, todayISO } from '../utils/format';
import { ChartCanvas } from '../components/ui/ChartCanvas';
import { EmptyState, FormField, NumberInput, PageHeader, SectionCard, SelectInput, StatTile, TextInput } from '../components/ui/Primitives';

const IN_CATEGORIES = ['Penjualan Shopee', 'Penjualan TikTok Shop', 'Penjualan Marketplace Lain', 'Penjualan Langsung'];
const OUT_CATEGORIES = ['Pembelian Stok', 'Biaya Iklan', 'Biaya Operasional', 'Gaji', 'Pembayaran Supplier', 'Pengeluaran Lainnya'];

export function CashflowModule() {
  const { state, updateSettings, addCashflow, deleteCashflow, confirm, notify } = useAppStore();
  const sym = state.settings.currencySymbol;

  const [type, setType] = useState<'in' | 'out'>('in');
  const [date, setDate] = useState(todayISO());
  const [category, setCategory] = useState(IN_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState(0);

  const summary = useMemo(() => {
    const opening = state.settings.openingCashBalance;
    const totalIn = state.cashflows.filter((c) => c.type === 'in').reduce((s, c) => s + c.amount, 0);
    const totalOut = state.cashflows.filter((c) => c.type === 'out').reduce((s, c) => s + c.amount, 0);
    const ending = opening + totalIn - totalOut;
    const netCash = totalIn - totalOut;

    // Laba bersih akuntansi dari transaksi penjualan untuk membedakan kas vs laba
    const accountingProfit = state.sales.reduce((sum, s) => {
      const netRev = Math.max(0, s.qty * s.unitPrice - s.sellerDiscount - s.refundAmount);
      const exp = s.qty * s.hppPerUnit + s.qty * s.packingPerUnit + s.marketplaceFee + s.adCost + s.affiliateFee + s.operationalCost;
      return sum + (netRev - exp);
    }, 0);

    const avgDailyNet = netCash / 30;
    const projection30 = ending + avgDailyNet * 30;

    return { opening, totalIn, totalOut, ending, netCash, accountingProfit, projection30, avgDailyNet };
  }, [state.cashflows, state.settings.openingCashBalance, state.sales]);

  const cashflowChart: ChartConfiguration<'line'> = useMemo(() => {
    const sorted = [...state.cashflows].sort((a, b) => (a.date > b.date ? 1 : -1));
    let running = state.settings.openingCashBalance;
    const labels: string[] = ['Awal'];
    const balances: number[] = [running];

    for (const c of sorted) {
      running += c.type === 'in' ? c.amount : -c.amount;
      labels.push(c.date.slice(5));
      balances.push(running);
    }

    // Add 30-day projection point
    labels.push('+15 hr', '+30 hr');
    balances.push(Math.round(summary.ending + summary.avgDailyNet * 15), Math.round(summary.projection30));

    return {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Saldo Kas (Aktual & Proyeksi)',
            data: balances,
            borderColor: '#0f172a',
            backgroundColor: 'rgba(15, 23, 42, 0.08)',
            borderWidth: 2,
            fill: true,
            tension: 0.25,
            pointRadius: 3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: { label: (ctx) => `Saldo Kas: ${formatCurrency(Number(ctx.parsed.y), sym)}` },
          },
        },
        scales: {
          x: { grid: { display: false }, ticks: { font: { size: 11 } } },
          y: {
            grid: { color: '#f1f5f9' },
            ticks: { font: { size: 11 }, callback: (v) => formatCompactCurrency(Number(v), sym) },
          },
        },
      },
    };
  }, [state.cashflows, state.settings.openingCashBalance, summary, sym]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (amount <= 0) {
      notify('Nominal kas harus lebih dari 0.', 'error');
      return;
    }
    addCashflow({
      date,
      type,
      category,
      description: description.trim() || category,
      amount,
    });
    setDescription('');
    setAmount(0);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Simulator Cashflow (Arus Kas)"
        subtitle="Pantau uang tunai masuk & keluar yang benar-benar diterima. Membedakan saldo kas riil dengan laba akuntansi."
      />

      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4">
        <StatTile label="Saldo Awal Kas" value={formatCurrency(summary.opening, sym)} />
        <StatTile label="Total Kas Masuk" value={formatCurrency(summary.totalIn, sym)} tone="positive" />
        <StatTile label="Total Kas Keluar" value={formatCurrency(summary.totalOut, sym)} tone="negative" />
        <StatTile label="Saldo Akhir Kas" value={formatCurrency(summary.ending, sym)} tone={summary.ending >= 0 ? 'positive' : 'negative'} />
        <StatTile label="Proyeksi Kas +30 Hari" value={formatCurrency(summary.projection30, sym)} meta="Berdasarkan rata-rata arus kas" />
      </div>

      {/* Difference Explanation Banner */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div>
          <div className="text-slate-500">Arus Kas Bersih (Uang Tunai Riil)</div>
          <div className={`mt-1 text-base font-mono font-semibold tabular-nums ${summary.netCash >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
            {formatCurrency(summary.netCash, sym)}
          </div>
        </div>
        <div>
          <div className="text-slate-500">Laba Bersih Akuntansi (Dari Penjualan)</div>
          <div className={`mt-1 text-base font-mono font-semibold tabular-nums ${summary.accountingProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
            {formatCurrency(summary.accountingProfit, sym)}
          </div>
        </div>
        <div className="text-slate-600 leading-relaxed">
          Selisih <span className="font-mono font-semibold text-slate-900">{formatCurrency(summary.netCash - summary.accountingProfit, sym)}</span> terjadi karena jeda pencairan marketplace, pembelian stok di muka (restock), dan pembayaran gaji/operasional tunai.
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Form Catat Kas */}
        <div className="xl:col-span-5 space-y-4">
          <SectionCard title="Pengaturan Saldo Awal">
            <FormField label="Saldo Awal Rekening / Kas Toko">
              <NumberInput
                value={state.settings.openingCashBalance}
                onChange={(v) => updateSettings({ openingCashBalance: v })}
                prefix={sym}
              />
            </FormField>
          </SectionCard>

          <SectionCard title="Catat Arus Kas Baru">
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setType('in');
                    setCategory(IN_CATEGORIES[0]);
                  }}
                  className={`py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    type === 'in' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Kas Masuk
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setType('out');
                    setCategory(OUT_CATEGORIES[0]);
                  }}
                  className={`py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    type === 'out' ? 'bg-white text-rose-700 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Kas Keluar
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormField label="Tanggal"><TextInput type="date" value={date} onChange={setDate} /></FormField>
                <FormField label="Nominal"><NumberInput value={amount} onChange={setAmount} prefix={sym} /></FormField>
              </div>
              <FormField label="Kategori">
                <SelectInput
                  value={category}
                  onChange={setCategory}
                  options={(type === 'in' ? IN_CATEGORIES : OUT_CATEGORIES).map((c) => ({ value: c, label: c }))}
                />
              </FormField>
              <FormField label="Keterangan">
                <TextInput value={description} onChange={setDescription} placeholder="Contoh: Pencairan Shopee minggu ini" />
              </FormField>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Simpan Catatan Kas
              </button>
            </form>
          </SectionCard>
        </div>

        {/* Chart */}
        <div className="xl:col-span-7">
          <SectionCard title="Grafik Saldo Kas & Proyeksi 30 Hari">
            <ChartCanvas config={cashflowChart} height={310} />
          </SectionCard>
        </div>
      </div>

      {/* Ledger Table */}
      <SectionCard title="Riwayat Arus Kas">
        {state.cashflows.length === 0 ? (
          <EmptyState title="Belum ada catatan arus kas" description="Gunakan formulir di atas untuk mencatat kas masuk dan keluar pertama Anda." />
        ) : (
          <div className="overflow-x-auto -mx-5 px-5">
            <table className="w-full text-xs text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-medium">
                  <th className="py-2.5 pr-3">Tanggal</th>
                  <th className="py-2.5 pr-3">Jenis</th>
                  <th className="py-2.5 pr-3">Kategori</th>
                  <th className="py-2.5 pr-3">Keterangan</th>
                  <th className="py-2.5 pr-3 text-right">Nominal</th>
                  <th className="py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...state.cashflows].sort((a, b) => (a.date < b.date ? 1 : -1)).map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">{formatDateID(c.date)}</td>
                    <td className={`py-2.5 pr-3 font-medium ${c.type === 'in' ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {c.type === 'in' ? 'Kas Masuk' : 'Kas Keluar'}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-700">{c.category}</td>
                    <td className="py-2.5 pr-3 text-slate-600">{c.description}</td>
                    <td className={`py-2.5 pr-3 text-right font-mono font-semibold tabular-nums ${c.type === 'in' ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {c.type === 'in' ? '+' : '-'}{formatCurrency(c.amount, sym)}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        onClick={() =>
                          confirm({
                            title: 'Hapus Catatan Kas?',
                            message: `Catatan "${c.description}" sebesar ${formatCurrency(c.amount, sym)} akan dihapus.`,
                            confirmLabel: 'Hapus',
                            danger: true,
                            onConfirm: () => deleteCashflow(c.id),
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
    </div>
  );
}
