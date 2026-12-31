import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BarChart3,
  BookOpen,
  Calculator,
  CheckCircle2,
  ChevronDown,
  Circle,
  FileBarChart2,
  GitCompareArrows,
  Handshake,
  HelpCircle,
  LayoutDashboard,
  LineChart,
  Megaphone,
  Package,
  Printer,
  Receipt,
  RotateCcw,
  Scale,
  Search,
  Settings,
  Store,
  Tag,
  Target,
  Trophy,
  Users,
  Wallet,
} from 'lucide-react';
import { ModuleId } from '../types';
import { PageHeader, SectionCard } from '../components/ui/Primitives';

interface GuideModuleProps {
  onNavigate: (moduleId: ModuleId) => void;
  onOpenAddSale: () => void;
}

interface QuickStep {
  id: string;
  title: string;
  summary: string;
  actionLabel: string;
  target: ModuleId | 'add-sale';
  tip: string;
}

interface ModuleGuide {
  id: ModuleId;
  group: 'Ringkasan' | 'Kalkulator & Simulator' | 'Operasional & Data' | 'Laporan & Sistem';
  name: string;
  icon: React.ComponentType<{ className?: string }>;
  purpose: string;
  inputs: string[];
  outcome: string;
}

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const CHECKLIST_STORAGE_KEY = 'sellerprofit_guide_checklist_v1';

const QUICK_STEPS: QuickStep[] = [
  {
    id: 'step-profile',
    title: '1. Atur Profil Toko, Mode Mata Sehat & Pajak',
    summary:
      'Buka menu Pengaturan, pilih mode warna layar (Terang, Nyaman/Mata Sehat, atau Gelap), lalu isi nama toko, nama bisnis, mata uang utama, dan profil pajak usaha Anda.',
    actionLabel: 'Buka Pengaturan',
    target: 'settings',
    tip: 'Aktifkan Mode Nyaman (Mata Sehat) jika sering menganalisis angka dalam waktu lama.',
  },
  {
    id: 'step-sample',
    title: '2. Pelajari atau Hapus Data Contoh',
    summary:
      'Saat pertama kali dibuka, aplikasi sudah berisi data contoh agar Anda bisa melihat cara kerja grafik dan rumus. Jika sudah siap memakai data asli toko, hapus data contoh lewat menu Pengaturan → Data & Backup.',
    actionLabel: 'Atur Data Contoh',
    target: 'settings',
    tip: 'Tenang, data contoh bisa dipulihkan kembali kapan saja jika Anda ingin latihan lagi.',
  },
  {
    id: 'step-inventory',
    title: '3. Input Daftar Produk, HPP & Stok Awal',
    summary:
      'Masukkan semua SKU produk Anda lengkap dengan HPP (modal beli/produksi), biaya packing, harga jual saat ini, stok awal, stok minimum, serta platform jualan (Shopee, TikTok, Lainnya, atau Langsung).',
    actionLabel: 'Buka Produk & Inventory',
    target: 'inventory',
    tip: 'HPP yang jujur dan lengkap (termasuk kardus, bubble wrap, lakban) adalah kunci akurasi laba.',
  },
  {
    id: 'step-pricing',
    title: '4. Hitung Harga Jual Aman & Cek Potongan Marketplace',
    summary:
      'Gunakan Kalkulator Harga Jual dan Biaya Marketplace untuk memastikan harga jual Anda sudah menutup potongan admin, gratis ongkir, promo, komisi affiliate, voucher penjual, dan biaya iklan.',
    actionLabel: 'Buka Kalkulator Harga',
    target: 'pricing',
    tip: 'Jangan tentukan harga hanya dari harga pesaing; selalu cek sisa bersih per pcs terlebih dulu.',
  },
  {
    id: 'step-sale',
    title: '5. Catat Transaksi Penjualan Harian',
    summary:
      'Klik tombol hitam "Catat Penjualan" di pojok kanan atas setiap kali ada penjualan (atau rekap harian per platform). Pilih produk, isi jumlah terjual, potongan admin, iklan, diskon penjual, dan refund bila ada.',
    actionLabel: 'Catat Penjualan Sekarang',
    target: 'add-sale',
    tip: 'Data penjualan ini otomatis mengisi Dashboard, Profit & Loss, Ranking Produk, Laporan, dan Prediksi Tren.',
  },
  {
    id: 'step-analyze',
    title: '6. Pantau Dashboard & Analisa Tren Shopee vs TikTok',
    summary:
      'Lihat ringkasan omzet dan laba bersih di Dashboard Utama, lalu buka Analisa Market & Tren untuk mengetahui apakah bisnis Anda tetap menguntungkan dalam 3, 6, hingga 12 bulan ke depan.',
    actionLabel: 'Buka Analisa Market',
    target: 'market-trend',
    tip: 'Coba ubah skenario Pesimis, Realistis, dan Optimis agar Anda siap menghadapi kenaikan biaya admin.',
  },
  {
    id: 'step-report',
    title: '7. Export Laporan Keuangan & Simpan Backup JSON',
    summary:
      'Secara berkala (mingguan/bulanan), unduh laporan ke CSV/Excel atau cetak PDF dari menu Laporan Keuangan. Simpan juga file Backup JSON di Pengaturan ke laptop atau Google Drive Anda.',
    actionLabel: 'Buka Laporan Keuangan',
    target: 'reports',
    tip: 'Backup rutin menjaga seluruh data toko aman meskipun Anda berganti HP atau menghapus cache browser.',
  },
];

const MODULE_GUIDES: ModuleGuide[] = [
  {
    id: 'dashboard',
    group: 'Ringkasan',
    name: 'Dashboard Utama',
    icon: LayoutDashboard,
    purpose: 'Pusat pantau kesehatan bisnis secara cepat dalam satu layar.',
    inputs: [
      'Filter marketplace (Semua, Shopee, TikTok, Lainnya, Langsung).',
      'Otomatis membaca data dari transaksi penjualan, stok produk, dan arus kas.',
    ],
    outcome:
      'Menampilkan omzet, laba kotor, laba bersih, margin, biaya iklan, refund, serta grafik tren penjualan agar Anda langsung tahu kondisi toko hari ini.',
  },
  {
    id: 'market-trend',
    group: 'Ringkasan',
    name: 'Analisa Market & Tren',
    icon: LineChart,
    purpose:
      'Menganalisa naik-turun performa historis dan memproyeksikan keuntungan masa depan di Shopee dan TikTok Shop.',
    inputs: [
      'Pilih jangka waktu proyeksi: 3, 6, atau 12 bulan.',
      'Pilih skenario: Pesimis, Realistis, Optimis, atau atur manual.',
      'Atur inflasi HPP, pertumbuhan order, perubahan harga, serta kenaikan biaya admin & iklan per bulan.',
      'Aktifkan/matikan faktor musiman Indonesia (Ramadan, 11.11, 12.12).',
    ],
    outcome:
      'Menampilkan grafik historis (garis utuh) vs prediksi (garis putus-putus) lengkap dengan garis batas impas (0), uji ketahanan kenaikan biaya admin/iklan, struktur biaya, rekomendasi penyesuaian harga, serta export CSV/Excel.',
  },
  {
    id: 'store-diagnosis',
    group: 'Ringkasan',
    name: 'Diagnosa Kesehatan Toko',
    icon: Activity,
    purpose:
      'Menganalisa skor kesehatan toko (0–100 / Grade A–D) berdasarkan nama atau username toko, lengkap dengan rekomendasi perbaikan atau cara mempertahankan performa.',
    inputs: [
      'Nama toko / username toko dan platform (Shopee, TikTok Shop, atau gabungan).',
      'Pilih Otomatis dari Data Aplikasi atau Input Statistik Seller Centre untuk audit toko mana saja.',
    ],
    outcome:
      'Menampilkan grafik radar & batang 6 pilar kesehatan, rekomendasi perbaikan prioritas untuk metrik yang jelek, strategi mempertahankan untuk metrik yang bagus, riwayat skor dari waktu ke waktu, serta export CSV/Excel/PDF.',
  },
  {
    id: 'pricing',
    group: 'Kalkulator & Simulator',
    name: 'Kalkulator Harga Jual',
    icon: Calculator,
    purpose: 'Menentukan harga jual ideal agar target keuntungan tercapai tanpa tebak-tebakan.',
    inputs: [
      'HPP produk, biaya packing, biaya operasional per pcs, dan target profit (%).',
      'Estimasi potongan admin marketplace, affiliate, iklan, dan voucher penjual.',
      'Pengaturan pajak (opsional sesuai Pengaturan default).',
    ],
    outcome:
      'Menghasilkan harga jual minimum (impas), harga jual rekomendasi sesuai target laba, harga coret promosi, serta rincian potongan per pcs.',
  },
  {
    id: 'marketplace',
    group: 'Kalkulator & Simulator',
    name: 'Biaya Marketplace',
    icon: Store,
    purpose: 'Membandingkan seluruh potongan biaya Shopee vs TikTok Shop secara detail.',
    inputs: [
      'Harga jual produk dan HPP.',
      'Persentase biaya admin, gratis ongkir, program promo, biaya transaksi/layanan, komisi affiliate, voucher penjual, dan biaya iklan.',
    ],
    outcome:
      'Menunjukkan perbandingan langsung laba bersih dan margin antara berjualan di Shopee dan TikTok Shop sehingga Anda bisa memilih channel paling menguntungkan.',
  },
  {
    id: 'pnl',
    group: 'Kalkulator & Simulator',
    name: 'Profit & Loss',
    icon: BarChart3,
    purpose: 'Menyusun laporan laba rugi menyeluruh dari omzet sampai laba bersih setelah pajak.',
    inputs: [
      'Otomatis mengambil data penjualan yang dicatat serta biaya operasional/gaji bulanan.',
      'Bisa disaring berdasarkan platform marketplace.',
    ],
    outcome:
      'Rincian lengkap: Penjualan Kotor → Refund/Diskon → HPP & Packing → Laba Kotor → Biaya Admin, Iklan & Affiliate → Biaya Operasional → Estimasi Pajak → Laba Bersih Akhir.',
  },
  {
    id: 'tax',
    group: 'Kalkulator & Simulator',
    name: 'Kalkulator Pajak',
    icon: Receipt,
    purpose: 'Menghitung estimasi kewajiban pajak usaha e-commerce di Indonesia.',
    inputs: [
      'PPN 11% (eksklusif atau inklusif dari harga jual).',
      'PPh Final UMKM 0,5% (Orang Pribadi bebas omzet Rp 500 jt/tahun atau Badan).',
      'PPh Badan / tarif efektif dengan opsi fasilitas Pasal 31E (diskon 50%).',
    ],
    outcome:
      'Membantu Anda menyisihkan dana pajak sejak awal agar uang kas toko tidak terpakai dan terhindar dari kaget saat bayar pajak.',
  },
  {
    id: 'ads',
    group: 'Kalkulator & Simulator',
    name: 'Simulator Iklan',
    icon: Megaphone,
    purpose: 'Menguji apakah budget iklan Anda menghasilkan untung atau justru menggerus modal.',
    inputs: [
      'Budget iklan, CPC (biaya per klik), tingkat konversi (CR%), harga jual, HPP, dan potongan marketplace.',
    ],
    outcome:
      'Menghitung jumlah klik, estimasi order, omzet, ROAS aktual, ROAS minimum (impas), serta laba bersih setelah iklan.',
  },
  {
    id: 'affiliate',
    group: 'Kalkulator & Simulator',
    name: 'Kalkulator Affiliate',
    icon: Handshake,
    purpose: 'Menentukan persentase komisi kreator/affiliate yang tetap aman bagi margin toko.',
    inputs: [
      'Harga jual, HPP, biaya packing, potongan platform, dan komisi affiliate (%).',
      'Estimasi jumlah order dari kreator dan biaya sampel produk gratis (jika ada).',
    ],
    outcome:
      'Menampilkan batas komisi affiliate maksimum agar tidak rugi serta estimasi laba bersih dari kerja sama kreator.',
  },
  {
    id: 'target',
    group: 'Kalkulator & Simulator',
    name: 'Target Penjualan',
    icon: Target,
    purpose: 'Memecah target profit bulanan menjadi angka harian yang realistis.',
    inputs: [
      'Target laba bersih per bulan, laba bersih rata-rata per pcs, dan jumlah hari jualan.',
      'Tingkat konversi dan rata-rata nilai pesanan (AOV).',
    ],
    outcome:
      'Menunjukkan berapa pcs, berapa order, berapa omzet, dan berapa pengunjung toko yang harus dikejar setiap hari/minggu/bulan.',
  },
  {
    id: 'bep',
    group: 'Kalkulator & Simulator',
    name: 'Kalkulator BEP',
    icon: Scale,
    purpose: 'Mengetahui titik impas (balik modal) bisnis Anda.',
    inputs: [
      'Biaya tetap bulanan (sewa, listrik, internet, gaji tetap, langganan tools).',
      'Harga jual per unit dan biaya variabel per unit (HPP, packing, admin, iklan).',
    ],
    outcome:
      'Menghasilkan jumlah unit minimum (BEP Unit) dan omzet minimum (BEP Rupiah) yang wajib terjual per bulan agar usaha tidak rugi.',
  },
  {
    id: 'promo',
    group: 'Kalkulator & Simulator',
    name: 'Diskon & Promo',
    icon: Tag,
    purpose: 'Mensimulasikan efek flash sale, diskon coret, voucher, atau promo bundling.',
    inputs: [
      'Harga normal, HPP, persentase/nominal diskon, voucher tambahan, dan perkiraan kenaikan jumlah order.',
    ],
    outcome:
      'Membandingkan keuntungan sebelum dan sesudah promo sehingga Anda tahu berapa kenaikan order minimum yang wajib terjadi agar promo tetap cuan.',
  },
  {
    id: 'payroll',
    group: 'Kalkulator & Simulator',
    name: 'Gaji & Karyawan',
    icon: Users,
    purpose: 'Mencatat beban tim sekaligus mengukur produktivitas masing-masing karyawan.',
    inputs: [
      'Nama, posisi (CS, Admin Live, Packing, dll.), gaji pokok, komisi penjualan, bonus target, BPJS, dan tunjangan.',
      'Omzet atau laba kotor yang dihasilkan oleh karyawan tersebut (opsional).',
    ],
    outcome:
      'Menghitung total biaya SDM bulanan, rasio gaji terhadap omzet, dan ROI tiap karyawan untuk bahan evaluasi tim.',
  },
  {
    id: 'inventory',
    group: 'Operasional & Data',
    name: 'Produk & Inventory',
    icon: Package,
    purpose: 'Mengelola katalog produk, HPP, stok keluar-masuk, dan peringatan stok menipis.',
    inputs: [
      'SKU, nama produk, kategori, supplier, HPP, biaya packing, harga jual, stok awal, stok masuk/keluar, dan batas stok minimum.',
    ],
    outcome:
      'Menghitung sisa stok otomatis, nilai aset barang di gudang, potensi laba dari stok tersedia, dan peringatan jika stok di bawah batas minimum.',
  },
  {
    id: 'cashflow',
    group: 'Operasional & Data',
    name: 'Simulator Cashflow',
    icon: Wallet,
    purpose: 'Memantau keluar-masuk uang tunai agar bisnis tidak kekurangan modal putaran.',
    inputs: [
      'Saldo kas awal dan setiap transaksi kas masuk (pencairan marketplace, modal) maupun kas keluar (belanja stok, iklan, operasional, gaji).',
    ],
    outcome:
      'Grafik saldo kas berjalan, status arus kas bersih (surplus/defisit), dan peringatan bila arus kas menipis.',
  },
  {
    id: 'ranking',
    group: 'Operasional & Data',
    name: 'Produk Menguntungkan',
    icon: Trophy,
    purpose: 'Mengurutkan produk dari yang paling menghasilkan cuan sampai yang perlu dievaluasi.',
    inputs: [
      'Otomatis dihitung dari riwayat transaksi penjualan per produk.',
    ],
    outcome:
      'Membantu Anda memutuskan produk mana yang layak diprioritaskan stok/iklannya dan produk mana yang perlu naik harga atau dihentikan.',
  },
  {
    id: 'scenario',
    group: 'Operasional & Data',
    name: 'Skenario What-If',
    icon: GitCompareArrows,
    purpose: 'Membandingkan 3 strategi bisnis (Skenario A, B, dan C) secara berdampingan.',
    inputs: [
      'Ubah harga jual, HPP, biaya admin, affiliate, budget iklan, konversi, jumlah order, dan biaya operasional di masing-masing skenario.',
    ],
    outcome:
      'Langsung terlihat skenario mana yang menghasilkan laba bersih paling tinggi sebelum Anda menerapkan perubahan di toko nyata.',
  },
  {
    id: 'reports',
    group: 'Laporan & Sistem',
    name: 'Laporan Keuangan',
    icon: FileBarChart2,
    purpose: 'Mengekspor dan mencetak laporan profesional untuk arsip bisnis atau mitra.',
    inputs: [
      'Pilih periode laporan dan filter platform marketplace.',
    ],
    outcome:
      'Unduh data dalam format CSV, Excel (.xlsx), atau cetak/simpan menjadi file PDF rapi lengkap dengan ringkasan laba rugi dan transaksi.',
  },
  {
    id: 'settings',
    group: 'Laporan & Sistem',
    name: 'Pengaturan',
    icon: Settings,
    purpose: 'Mengatur identitas toko, tampilan mata sehat, mata uang, pajak, akun cloud, lisensi, dan backup data.',
    inputs: [
      'Pilihan tema warna layar, logo toko (maks. 1 MB), nama bisnis/toko, kurs mata uang, dan parameter pajak default.',
      'Login Google untuk sinkronisasi cloud & panel aktivasi lisensi/owner.',
    ],
    outcome:
      'Semua preferensi langsung diterapkan ke seluruh 19 modul aplikasi. Data juga bisa di-backup atau di-restore lewat file JSON.',
  },
];

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-sample',
    question: 'Kenapa angka di Dashboard sudah terisi padahal saya belum input transaksi?',
    answer:
      'Saat pertama kali dibuka, aplikasi menampilkan data contoh agar Anda mudah memahami cara kerja grafik dan perhitungan. Jika ingin mulai mencatat data asli toko Anda, buka menu Pengaturan → gulir ke bagian Data & Backup → klik Hapus Data Contoh. Anda juga bisa memulihkannya kapan saja untuk latihan.',
  },
  {
    id: 'faq-theme',
    question: 'Bagaimana cara mengganti warna layar agar mata tidak cepat lelah?',
    answer:
      'Di bagian kanan atas layar (ikon Matahari / Mata / Bulan) atau di menu Pengaturan → Tampilan & Kesehatan Mata, tersedia 3 pilihan: Mode Terang (ruangan terang), Mode Nyaman / Mata Sehat (nuansa kertas hangat rendah cahaya biru), dan Mode Gelap (malam hari). Pilihan Anda tersimpan otomatis. Jika dibuka lewat browser dalam WhatsApp dan warnanya berubah gelap, buka link menggunakan Chrome/Safari agar mode warna tampil sesuai pengaturan.',
  },
  {
    id: 'faq-sync',
    question: 'Di mana data saya disimpan? Apakah hilang jika ganti HP?',
    answer:
      'Secara default data tersimpan aman di perangkat/browser yang Anda pakai (LocalStorage). Untuk keamanan ekstra dan pindah perangkat, Anda punya dua cara: (1) Login dengan akun Google lalu gunakan fitur Simpan/Ambil Cloud di menu Pengaturan, atau (2) Unduh file Backup JSON secara rutin dan simpan di Google Drive/laptop lalu Restore di perangkat baru.',
  },
  {
    id: 'faq-trial',
    question: 'Bagaimana cara kerja Masa Trial 3 Jam & Aktivasi Lisensi Permanen Rp 79.000?',
    answer:
      'Setiap pengguna baru mendapatkan akses penuh gratis selama 3 jam untuk mencoba seluruh fitur. Setelah masa trial selesai, Anda dapat membeli lisensi permanen sekali bayar Rp 79.000 (tanpa biaya bulanan) melalui transfer ke Bank Mandiri 1380017707568 a.n. Yusuf Muntoha, lalu ajukan persetujuan/konfirmasi ke WhatsApp 0881 6516 240 atau masukkan kode aktivasi satu kali pakai dari owner.',
  },
  {
    id: 'faq-trend',
    question: 'Kenapa grafik Analisa Market & Tren sudah menampilkan prediksi padahal belum ada penjualan di TikTok/Shopee?',
    answer:
      'Jika salah satu platform belum memiliki riwayat transaksi di menu Catat Penjualan, sistem otomatis menggunakan rata-rata harga/HPP produk dan profil biaya marketplace Anda sebagai estimasi awal agar Anda tetap bisa melakukan simulasi. Semakin rajin Anda mencatat transaksi asli, semakin akurat proyeksi trennya.',
  },
  {
    id: 'faq-export',
    question: 'Bagaimana cara menyimpan laporan ke Excel atau PDF?',
    answer:
      'Buka menu Laporan Keuangan, pilih periode/platform, lalu klik tombol Export CSV, Export Excel, atau Cetak / Simpan PDF. Pada jendela cetak browser, pilih tujuan "Save as PDF" (Simpan sebagai PDF) untuk menyimpan laporan ke HP atau laptop. Modul Analisa Market & Tren juga dilengkapi tombol export CSV & Excel sendiri.',
  },
  {
    id: 'faq-shortcut',
    question: 'Bagaimana cara agar link aplikasi ini mudah dibuka lagi atau disimpan?',
    answer:
      'Di Chrome/Safari HP, ketuk menu titik tiga atau ikon Bagikan lalu pilih "Tambahkan ke Layar Utama" agar tampil seperti aplikasi biasa. Di laptop, tekan Ctrl+D (atau Cmd+D) untuk menyimpan bookmark. Untuk menyimpan salinan ke Google Drive, Anda bisa menyimpan halaman PDF/shortcut link atau upload file Backup JSON hasil unduhan dari menu Pengaturan ke Google Drive.',
  },
  {
    id: 'faq-currency',
    question: 'Apakah aplikasi mendukung mata uang selain Rupiah?',
    answer:
      'Ya. Anda dapat mengganti mata uang tampilan (IDR, USD, SGD, MYR, EUR, CNY, JPY) lewat pilihan mata uang di bilah atas atau menyesuaikan nilai kursnya di menu Pengaturan.',
  },
];

const GROUPS: Array<'Semua' | ModuleGuide['group']> = [
  'Semua',
  'Ringkasan',
  'Kalkulator & Simulator',
  'Operasional & Data',
  'Laporan & Sistem',
];

export function GuideModule({ onNavigate, onOpenAddSale }: GuideModuleProps) {
  const [search, setSearch] = useState('');
  const [activeGroup, setActiveGroup] = useState<'Semua' | ModuleGuide['group']>('Semua');
  const [checkedIds, setCheckedIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(CHECKLIST_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore storage read failures
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(checkedIds));
    } catch {
      // Ignore storage write failures
    }
  }, [checkedIds]);

  const toggleCheck = (id: string) => {
    setCheckedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const resetChecklist = () => setCheckedIds([]);

  const query = search.trim().toLowerCase();

  const filteredModules = useMemo(() => {
    return MODULE_GUIDES.filter((item) => {
      if (activeGroup !== 'Semua' && item.group !== activeGroup) return false;
      if (!query) return true;
      const haystack = [item.name, item.group, item.purpose, item.outcome, ...item.inputs]
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [activeGroup, query]);

  const filteredFaqs = useMemo(() => {
    if (!query) return FAQ_ITEMS;
    return FAQ_ITEMS.filter((f) =>
      `${f.question} ${f.answer}`.toLowerCase().includes(query)
    );
  }, [query]);

  const progressPct = Math.round((checkedIds.length / QUICK_STEPS.length) * 100);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Panduan Penggunaan Lengkap"
        subtitle="Petunjuk langkah demi langkah agar Anda bisa langsung mempraktekkan seluruh fitur SELLERPROFIT PRO tanpa kebingungan."
        actions={
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer no-print"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak / Simpan PDF</span>
          </button>
        }
      />

      {/* Quick Search & Progress Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 no-print">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 flex items-center gap-3">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari panduan fitur, misal: harga jual, iklan, pajak, Shopee, TikTok, backup, trial..."
            className="w-full bg-transparent text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer shrink-0"
            >
              Hapus
            </button>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-center">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-semibold text-slate-900">Progres Praktek Pemula</span>
            <span className="font-mono font-semibold tabular-nums text-emerald-700">
              {checkedIds.length}/{QUICK_STEPS.length} selesai ({progressPct}%)
            </span>
          </div>
          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* 7-Step Beginner Checklist */}
      <SectionCard
        title="Alur Praktek Cepat (7 Langkah Pertama)"
        subtitle="Ikuti urutan ini saat baru pertama kali menggunakan aplikasi. Centang langkah yang sudah selesai—progres Anda tersimpan otomatis di perangkat ini."
        right={
          checkedIds.length > 0 ? (
            <button
              type="button"
              onClick={resetChecklist}
              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 cursor-pointer no-print"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Centang
            </button>
          ) : undefined
        }
      >
        <div className="divide-y divide-slate-100">
          {QUICK_STEPS.map((step) => {
            const done = checkedIds.includes(step.id);
            return (
              <div
                key={step.id}
                className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-start gap-3"
              >
                <button
                  type="button"
                  onClick={() => toggleCheck(step.id)}
                  className="flex items-start gap-3 text-left flex-1 cursor-pointer group"
                >
                  {done ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <Circle className="w-5 h-5 text-slate-300 group-hover:text-emerald-500 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div
                      className={`text-sm font-semibold ${
                        done ? 'text-slate-400 line-through' : 'text-slate-900'
                      }`}
                    >
                      {step.title}
                    </div>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{step.summary}</p>
                    <p className="text-[11px] text-emerald-700 mt-1 leading-relaxed">
                      <span className="font-semibold">Tips:</span> {step.tip}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    step.target === 'add-sale' ? onOpenAddSale() : onNavigate(step.target)
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-900 hover:text-white hover:border-slate-900 transition-colors cursor-pointer whitespace-nowrap shrink-0 sm:mt-0.5 no-print"
                >
                  <span>{step.actionLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </SectionCard>

      {/* Worked Example Case Study */}
      <SectionCard
        title="Contoh Praktek Nyata (Studi Kasus 1 Produk)"
        subtitle="Simulasi sederhana menjual 1 pcs Kaos Polos Premium di Shopee agar Anda mengerti alur angka dari awal hingga laba bersih."
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
              Tahap 1 · Modal Dasar
            </div>
            <div className="text-sm font-semibold text-slate-900">Hitung Total Modal/pcs</div>
            <ul className="text-xs text-slate-600 space-y-1 font-mono tabular-nums">
              <li>HPP Kaos: Rp 45.000</li>
              <li>Packing (plastik+label): Rp 3.000</li>
              <li className="pt-1 border-t border-slate-200 font-semibold text-slate-900">
                Total Modal: Rp 48.000
              </li>
            </ul>
            <p className="text-[11px] text-slate-500">
              Input angka ini di menu <span className="font-medium text-slate-700">Produk & Inventory</span>.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
              Tahap 2 · Harga & Biaya
            </div>
            <div className="text-sm font-semibold text-slate-900">Uji Potongan Shopee</div>
            <ul className="text-xs text-slate-600 space-y-1 font-mono tabular-nums">
              <li>Harga Jual: Rp 89.000</li>
              <li>Admin+Gratis Ongkir (~12%): -Rp 10.680</li>
              <li>Iklan & Affiliate (~8%): -Rp 7.120</li>
              <li className="pt-1 border-t border-slate-200 font-semibold text-emerald-700">
                Bersih/pcs: ±Rp 23.200 (26%)
              </li>
            </ul>
            <p className="text-[11px] text-slate-500">
              Cek dulu di <span className="font-medium text-slate-700">Kalkulator Harga Jual</span> &{' '}
              <span className="font-medium text-slate-700">Biaya Marketplace</span>.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
              Tahap 3 · Target Bulanan
            </div>
            <div className="text-sm font-semibold text-slate-900">Cari Jumlah Order Wajib</div>
            <ul className="text-xs text-slate-600 space-y-1 font-mono tabular-nums">
              <li>Biaya Tetap/bln: Rp 3.000.000</li>
              <li>Laba Bersih/pcs: Rp 23.200</li>
              <li className="pt-1 border-t border-slate-200 font-semibold text-slate-900">
                BEP: 130 pcs/bln (±5 pcs/hari)
              </li>
            </ul>
            <p className="text-[11px] text-slate-500">
              Uji langsung di <span className="font-medium text-slate-700">Kalkulator BEP</span> &{' '}
              <span className="font-medium text-slate-700">Target Penjualan</span>.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
              Tahap 4 · Evaluasi Depan
            </div>
            <div className="text-sm font-semibold text-slate-900">Cek Ketahanan Bisnis</div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Setelah mencatat penjualan rutin, buka{' '}
              <span className="font-medium text-slate-900">Analisa Market & Tren</span> untuk
              melihat apakah margin 26% masih aman bila biaya admin/iklan naik 6–12 bulan ke depan.
            </p>
            <p className="text-[11px] text-slate-500">
              Simpan laporan bulanan dari menu <span className="font-medium text-slate-700">Laporan Keuangan</span>.
            </p>
          </div>
        </div>
      </SectionCard>

      {/* Complete 19 Modules Guide */}
      <SectionCard
        title="Panduan Lengkap 19 Modul"
        subtitle="Penjelasan fungsi, data yang perlu diisi, dan hasil dari setiap menu aplikasi. Klik tombol Buka Modul untuk langsung praktek."
      >
        <div className="flex flex-wrap items-center gap-1.5 pb-4 mb-4 border-b border-slate-100 no-print">
          {GROUPS.map((grp) => {
            const active = activeGroup === grp;
            return (
              <button
                key={grp}
                type="button"
                onClick={() => setActiveGroup(grp)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                }`}
              >
                {grp}
              </button>
            );
          })}
        </div>

        {filteredModules.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            <BookOpen className="w-6 h-6 mx-auto mb-2 text-slate-300" />
            Tidak ada panduan modul yang cocok dengan pencarian &ldquo;{search}&rdquo;.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredModules.map((mod) => {
              const Icon = mod.icon;
              return (
                <div
                  key={mod.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col justify-between gap-3 hover:border-slate-300 transition-colors"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200/70 flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4 text-emerald-700" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {mod.name}
                          </div>
                          <div className="text-[11px] text-slate-500">{mod.group}</div>
                        </div>
                      </div>
                    </div>

                    <p className="text-xs text-slate-700 leading-relaxed">{mod.purpose}</p>

                    <div>
                      <div className="text-[11px] font-semibold text-slate-900 mb-1">
                        Yang perlu diisi / dilakukan:
                      </div>
                      <ul className="list-disc pl-4 space-y-0.5 text-xs text-slate-600 leading-relaxed">
                        {mod.inputs.map((inp, idx) => (
                          <li key={idx}>{inp}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-lg bg-slate-50 border border-slate-100 p-2.5 text-xs text-slate-600 leading-relaxed">
                      <span className="font-semibold text-slate-900">Hasil: </span>
                      {mod.outcome}
                    </div>
                  </div>

                  <div className="pt-1 flex justify-end no-print">
                    <button
                      type="button"
                      onClick={() => onNavigate(mod.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                    >
                      <span>Buka Modul</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      {/* FAQ Section */}
      <SectionCard
        title="Pertanyaan yang Sering Ditanyakan (FAQ)"
        subtitle="Jawaban cepat untuk kendala umum saat menggunakan aplikasi sehari-hari."
      >
        {filteredFaqs.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500">
            <HelpCircle className="w-6 h-6 mx-auto mb-2 text-slate-300" />
            Tidak ada pertanyaan yang cocok dengan pencarian &ldquo;{search}&rdquo;.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredFaqs.map((faq) => (
              <details key={faq.id} className="group py-3.5 first:pt-0 last:pb-0">
                <summary className="flex items-center justify-between gap-3 cursor-pointer list-none text-sm font-semibold text-slate-900 hover:text-emerald-700">
                  <span>{faq.question}</span>
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0 transition-transform group-open:rotate-180" />
                </summary>
                <p className="mt-2 text-xs text-slate-600 leading-relaxed pr-6">{faq.answer}</p>
              </details>
            ))}
          </div>
        )}
      </SectionCard>

      {/* Help & Support Footer Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-slate-900">
            Butuh bantuan aktivasi lisensi atau pertanyaan lanjutan?
          </div>
          <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
            Hubungi WhatsApp resmi di{' '}
            <span className="font-mono font-semibold text-slate-900">0881 6516 240</span> (Yusuf
            Muntoha · Witwitan Official Grup).
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 no-print">
          <a
            href="https://wa.me/628816516240?text=Halo%20Admin%20SELLERPROFIT%20PRO%2C%20saya%20butuh%20bantuan%20menggunakan%20aplikasi."
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700 transition-colors"
          >
            Chat WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}
