export interface StoreCategoryProfile {
  id: string;
  label: string;
  keywords: string[];
  benchmarks: {
    netMarginPct: number; // Target ideal margin bersih (%)
    adminFeePct: number; // Batas ideal potongan admin+layanan (%)
    adsRatioPct: number; // Batas ideal rasio biaya iklan (%)
    roasMin: number; // ROAS ideal minimum (x)
    refundRatePct: number; // Batas ideal retur/refund (%)
    conversionRatePct: number; // Target konversi (%)
  };
  peakSeason: string;
  categoryCharacteristics: string;
  categoryTipsGood: string[];
  categoryTipsImprove: string[];
}

export interface CategoryDetectionResult {
  profile: StoreCategoryProfile;
  confidencePct: number; // 0..99
  confidenceLabel: 'Tinggi' | 'Sedang' | 'Estimasi Umum';
  matchedKeywords: string[];
  isManualOverride: boolean;
}

export const STORE_CATEGORIES: StoreCategoryProfile[] = [
  {
    id: 'pertanian',
    label: 'Pertanian, Benih & Perkebunan',
    keywords: [
      'tani',
      'pertanian',
      'agro',
      'agribisnis',
      'benih',
      'bibit',
      'pupuk',
      'pestisida',
      'herbisida',
      'fungisida',
      'insektisida',
      'hidroponik',
      'hydroponik',
      'sekam',
      'media tanam',
      'tanam',
      'tanaman',
      'kebun',
      'perkebunan',
      'organik',
      'npk',
      'urea',
      'poc',
      'zpt',
      'sawit',
      'padi',
      'jagung',
      'cabai',
      'sayur',
      'hortikultura',
      'sprayer',
      'alsintan',
      'traktor',
      'witwitan',
      'pohon',
      'bunga',
      'farm',
      'greenhouse',
      'irigas',
      'mulsa',
      'polybag',
      'nutrisi tanaman',
    ],
    benchmarks: {
      netMarginPct: 14,
      adminFeePct: 10.5,
      adsRatioPct: 7.5,
      roasMin: 6.0,
      refundRatePct: 1.5,
      conversionRatePct: 3.2,
    },
    peakSeason: 'Awal musim hujan (Okt–Des) & musim tanam kedua (Mar–Mei)',
    categoryCharacteristics:
      'Repeat order tinggi dari petani & penghobi kebun, sensitif terhadap berat ongkir, keaslian produk, serta keamanan packing (anti-bocor/anti-lembap).',
    categoryTipsGood: [
      'Buat paket bundling siap tanam (benih + pupuk + panduan dosis) untuk menaikkan nilai pesanan per checkout.',
      'Pertahankan video bukti hasil panen atau testimoni nyata petani agar kepercayaan pembeli terus tumbuh.',
      'Stok ulang produk musiman 3–4 minggu sebelum puncak musim tanam tiba.',
    ],
    categoryTipsImprove: [
      'Pastikan packing pupuk cair/bubuk menggunakan segel ganda dan plastik tebal agar tidak bocor saat pengiriman.',
      'Cantumkan takaran pemakaian, masa kedaluwarsa, dan foto asli label kemasan untuk menekan komplain & retur.',
      'Manfaatkan fitur kargo/hemat ongkir dan edukasi produk lewat video pendek untuk meningkatkan konversi.',
    ],
  },
  {
    id: 'fashion',
    label: 'Fashion & Pakaian',
    keywords: [
      'fashion',
      'baju',
      'kaos',
      'kemeja',
      'gamis',
      'hijab',
      'jilbab',
      'kerudung',
      'celana',
      'jaket',
      'jacket',
      'hoodie',
      'sweater',
      'dress',
      'rok',
      'daster',
      'boutique',
      'butik',
      'apparel',
      'outfit',
      'wear',
      'batik',
      'outer',
      'pakaian',
      'muslim',
      'mukena',
      'sarung',
      'koko',
      'konveksi',
      'distro',
      'clothing',
      'cloth',
    ],
    benchmarks: {
      netMarginPct: 18,
      adminFeePct: 12.5,
      adsRatioPct: 11,
      roasMin: 4.5,
      refundRatePct: 3.5,
      conversionRatePct: 3.0,
    },
    peakSeason: 'Ramadan/Lebaran (1–2 bulan sebelum Idul Fitri), 11.11 & 12.12',
    categoryCharacteristics:
      'Persaingan visual tinggi, risiko retur ukuran/warna lebih besar dibanding kategori lain, namun margin produk bermerk & koleksi eksklusif cukup menarik.',
    categoryTipsGood: [
      'Kunci stok warna & ukuran paling laris sebelum puncak Ramadan dan tanggal kembar.',
      'Pertahankan live streaming rutin & katalog video try-on agar konversi tetap tinggi.',
      'Kembangkan seri produk turunan atau warna baru dari SKU pemenang.',
    ],
    categoryTipsImprove: [
      'Tambahkan tabel ukuran (size chart) jelas dalam cm beserta tinggi/berat badan model untuk memangkas retur salah ukuran.',
      'Kurangi ketergantungan pada perang harga—bedakan produk lewat kualitas bahan, foto estetik, dan paket bundling.',
      'Cek SKU varian lambat terjual agar modal tidak mengendap di gudang.',
    ],
  },
  {
    id: 'beauty',
    label: 'Kecantikan & Skincare',
    keywords: [
      'skin',
      'skincare',
      'serum',
      'cream',
      'krim',
      'kosmetik',
      'cosmetic',
      'beauty',
      'glow',
      'makeup',
      'lip',
      'lipstick',
      'sunscreen',
      'toner',
      'cleanser',
      'parfum',
      'perfume',
      'bodycare',
      'lotion',
      'masker wajah',
      'facial',
      'perawatan',
      'shampoo',
      'haircare',
      'bpom',
    ],
    benchmarks: {
      netMarginPct: 22,
      adminFeePct: 13,
      adsRatioPct: 13,
      roasMin: 4.2,
      refundRatePct: 1.8,
      conversionRatePct: 3.8,
    },
    peakSeason: 'Tanggal gajian (25–30), 9.9, 11.11, 12.12 & menjelang Lebaran',
    categoryCharacteristics:
      'Margin kotor tinggi namun biaya iklan & affiliate kreator biasanya paling besar; kepercayaan (BPOM, ulasan jujur) adalah faktor penentu utama.',
    categoryTipsGood: [
      'Maksimalkan program repeat order & paket skincare lengkap (day + night) agar nilai checkout naik.',
      'Pertahankan seleksi kreator affiliate yang memiliki audiens tepat sasaran dengan ROAS sehat.',
      'Jaga kontrol nomor BPOM dan tanggal kedaluwarsa di setiap batch pengiriman.',
    ],
    categoryTipsImprove: [
      'Batasi sampel gratis hanya untuk kreator yang memiliki riwayat konversi nyata.',
      'Tampilkan foto tekstur asli, nomor BPOM, dan panduan jenis kulit untuk menekan komplain & meningkatkan konversi.',
      'Pantau batas komisi affiliate agar tidak memakan seluruh margin bersih.',
    ],
  },
  {
    id: 'food',
    label: 'Makanan, Minuman & Kuliner',
    keywords: [
      'food',
      'snack',
      'kuliner',
      'keripik',
      'kopi',
      'coffee',
      'teh',
      'tea',
      'kue',
      'cake',
      'roti',
      'bakery',
      'frozen',
      'sambal',
      'madu',
      'bumbu',
      'rempah',
      'minuman',
      'coklat',
      'cemilan',
      'camilan',
      'goreng',
      'minyak',
      'beras',
      'sembako',
      'oleh-oleh',
      'makan',
      'minum',
      'warung',
    ],
    benchmarks: {
      netMarginPct: 14,
      adminFeePct: 10.5,
      adsRatioPct: 8,
      roasMin: 5.5,
      refundRatePct: 1.5,
      conversionRatePct: 4.2,
    },
    peakSeason: 'Ramadan/Hampers Lebaran, Natal/Tahun Baru & promo tanggal gajian',
    categoryCharacteristics:
      'Repeat order sangat kuat dan konversi cepat, namun perlu pengawasan ketat pada masa simpan (expired), rasa konsisten, dan kemasan anti-remuk/bocor.',
    categoryTipsGood: [
      'Sediakan ukuran ekonomis/hemat dan hampers musiman untuk mendongkrak omzet rata-rata per pembeli.',
      'Pertahankan kecepatan kirim hari yang sama agar produk selalu diterima segar.',
      'Kumpulkan ulasan foto/video dari pembeli untuk mempercepat keputusan checkout pelanggan baru.',
    ],
    categoryTipsImprove: [
      'Perkuat packing (bubble wrap + dus luar + stiker fragile) untuk menekan retur barang hancur atau bocor.',
      'Pantau perputaran stok dengan sistem FEFO (barang kedaluwarsa lebih cepat dikirim lebih dulu).',
      'Uji bundling beli 2/3 lebih hemat agar biaya packing & admin tetap efisien.',
    ],
  },
  {
    id: 'electronics',
    label: 'Elektronik, Gadget & Aksesoris HP',
    keywords: [
      'elektronik',
      'electronic',
      'gadget',
      'hp',
      'phone',
      'smartphone',
      'casing',
      'case',
      'charger',
      'kabel',
      'cable',
      'audio',
      'headset',
      'earphone',
      'tws',
      'laptop',
      'komputer',
      'pc',
      'tech',
      'led',
      'lampu',
      'kamera',
      'camera',
      'speaker',
      'powerbank',
      'keyboard',
      'mouse',
      'cctv',
    ],
    benchmarks: {
      netMarginPct: 9,
      adminFeePct: 9.5,
      adsRatioPct: 7,
      roasMin: 6.5,
      refundRatePct: 2.0,
      conversionRatePct: 2.6,
    },
    peakSeason: '11.11, 12.12, THR Lebaran & awal tahun ajaran baru',
    categoryCharacteristics:
      'Margin persentase cenderung lebih tipis tetapi nilai per transaksi tinggi; sangat sensitif terhadap klaim garansi, barang cacat, dan perang harga.',
    categoryTipsGood: [
      'Pertahankan dokumentasi QC & video unboxing wajib untuk melindungi toko dari klaim retur tidak valid.',
      'Padukan penjualan produk utama dengan aksesoris pelengkap bermargin lebih tinggi (upsell/bundling).',
      'Jaga respons cepat chat teknis agar pembeli yakin sebelum checkout.',
    ],
    categoryTipsImprove: [
      'Perketat uji fungsi (QC) sebelum barang dipacking agar tingkat retur barang rusak turun drastis.',
      'Karena margin tipis, hitung ketat batas ROAS minimum iklan agar iklan tidak membuat rugi per transaksi.',
      'Tonjolkan jaminan garansi resmi/toko dan penjelasan kompatibilitas model secara akurat.',
    ],
  },
  {
    id: 'home',
    label: 'Rumah Tangga & Dapur',
    keywords: [
      'home',
      'rumah',
      'dapur',
      'kitchen',
      'living',
      'dekor',
      'decor',
      'dekorasi',
      'perabot',
      'furniture',
      'sapu',
      'pel',
      'panci',
      'wajan',
      'gelas',
      'piring',
      'rak',
      'organizer',
      'sprei',
      'bantal',
      'handuk',
      'gorden',
      'karpet',
      'household',
      'wadah',
      'toples',
    ],
    benchmarks: {
      netMarginPct: 16,
      adminFeePct: 11.5,
      adsRatioPct: 9.5,
      roasMin: 5.0,
      refundRatePct: 2.2,
      conversionRatePct: 3.1,
    },
    peakSeason: 'Menjelang Lebaran, pindahan/akhir tahun & kampanye 11.11/12.12',
    categoryCharacteristics:
      'Nilai keranjang belanja bisa tinggi bila ditata sebagai set ruang/dapur; perhitungan volume dimensi paket dan packing aman sangat penting.',
    categoryTipsGood: [
      'Susun katalog per tema ruangan atau paket set dapur agar pembeli mudah belanja beberapa item sekaligus.',
      'Pertahankan video demo fungsi produk yang singkat dan langsung menyelesaikan masalah rumah tangga.',
    ],
    categoryTipsImprove: [
      'Periksa kesesuaian berat volumetrik paket agar tidak terkena selisih ongkir yang memakan laba.',
      'Tambahkan pelindung sudut/busa untuk produk pecah belah atau logam tipis agar retur turun.',
    ],
  },
  {
    id: 'automotive',
    label: 'Otomotif & Sparepart',
    keywords: [
      'motor',
      'mobil',
      'oto',
      'otomotif',
      'auto',
      'sparepart',
      'part',
      'helm',
      'helmet',
      'oli',
      'oil',
      'ban',
      'velg',
      'knalpot',
      'variasi',
      'garage',
      'bengkel',
      'racing',
      'aki',
      'rem',
      'shock',
      'karburator',
      'busi',
    ],
    benchmarks: {
      netMarginPct: 15,
      adminFeePct: 11,
      adsRatioPct: 8,
      roasMin: 5.8,
      refundRatePct: 1.8,
      conversionRatePct: 2.8,
    },
    peakSeason: 'Pra-mudik Lebaran, liburan akhir tahun & musim hujan',
    categoryCharacteristics:
      'Pembeli biasanya sudah tahu seri/tipe kendaraan yang dicari; akurasi kecocokan tipe dan keaslian sparepart menentukan tingkat retur.',
    categoryTipsGood: [
      'Kelompokkan judul dan varian berdasarkan tipe/tahun motor atau mobil agar mudah ditemukan lewat pencarian.',
      'Pertahankan reputasi barang asli/bergaransi untuk membangun pelanggan mekanik/bengkel tetap.',
    ],
    categoryTipsImprove: [
      'Cantumkan daftar kompatibilitas tipe kendaraan secara lengkap agar pembeli tidak salah pesan lalu retur.',
      'Tambahkan foto perbandingan detail/ukuran fisik untuk meyakinkan pembeli sebelum checkout.',
    ],
  },
  {
    id: 'mom_baby',
    label: 'Ibu, Bayi & Anak',
    keywords: [
      'baby',
      'bayi',
      'kids',
      'anak',
      'mom',
      'ibu',
      'bunda',
      'balita',
      'popok',
      'diaper',
      'stroller',
      'mainan',
      'toy',
      'toys',
      'edukasi',
      'mpasi',
      'susu',
      'perlengkapan bayi',
      'bedong',
      'gendongan',
      'botol susu',
    ],
    benchmarks: {
      netMarginPct: 15,
      adminFeePct: 11.5,
      adsRatioPct: 9.5,
      roasMin: 5.0,
      refundRatePct: 1.8,
      conversionRatePct: 3.6,
    },
    peakSeason: 'Tanggal gajian, back-to-school, Lebaran & promo tanggal kembar',
    categoryCharacteristics:
      'Loyalitas pembeli sangat tinggi bila merasa aman dengan kualitas & higienitas produk; keamanan bahan dan kemasan bersih menjadi prioritas.',
    categoryTipsGood: [
      'Buat program bundling kebutuhan bulanan atau hadiah kado bayi untuk meningkatkan AOV.',
      'Pertahankan kecepatan kirim & komunikasi ramah yang disukai orang tua muda.',
    ],
    categoryTipsImprove: [
      'Tampilkan informasi keamanan bahan (SNI, BPA Free, aman untuk bayi) di foto produk pertama/kedua.',
      'Pastikan masa kedaluwarsa & segel produk higienis diperiksa ketat sebelum pengiriman.',
    ],
  },
  {
    id: 'health',
    label: 'Kesehatan & Herbal',
    keywords: [
      'sehat',
      'kesehatan',
      'health',
      'herbal',
      'obat',
      'vitamin',
      'suplemen',
      'supplement',
      'jamu',
      'medis',
      'alkes',
      'apotek',
      'farma',
      'pharmacy',
      'terapi',
      'therapy',
      'propolis',
      'habbatussauda',
      'kapsul',
      'kurma',
      'jahe',
    ],
    benchmarks: {
      netMarginPct: 21,
      adminFeePct: 12,
      adsRatioPct: 12,
      roasMin: 4.5,
      refundRatePct: 1.4,
      conversionRatePct: 3.5,
    },
    peakSeason: 'Peralihan musim/musim hujan, Ramadan & kampanye kesehatan rutin',
    categoryCharacteristics:
      'Margin tinggi dan repeat order kuat, namun wajib mematuhi aturan klaim produk (BPOM/izin edar) dan menjaga keaslian segel kemasan.',
    categoryTipsGood: [
      'Dorong pembelian paket konsumsi 1 bulan untuk menaikkan nilai transaksi dan repeat order.',
      'Pertahankan edukasi manfaat yang jujur & tidak berlebihan sesuai izin edar.',
    ],
    categoryTipsImprove: [
      'Hindari klaim penyembuhan berlebihan agar toko aman dari pembatasan atau penalti platform.',
      'Cantumkan nomor izin edar, aturan pakai, dan tanggal kedaluwarsa secara transparan di deskripsi.',
    ],
  },
  {
    id: 'shoes_bags',
    label: 'Sepatu, Tas & Aksesoris',
    keywords: [
      'sepatu',
      'shoes',
      'shoe',
      'sandal',
      'sendal',
      'tas',
      'bag',
      'bags',
      'dompet',
      'wallet',
      'jam tangan',
      'watch',
      'kacamata',
      'topi',
      'ikat pinggang',
      'sabuk',
      'sneaker',
      'sneakers',
      'ransel',
      'slingbag',
      'tote',
    ],
    benchmarks: {
      netMarginPct: 18,
      adminFeePct: 12,
      adsRatioPct: 10.5,
      roasMin: 4.7,
      refundRatePct: 3.0,
      conversionRatePct: 2.9,
    },
    peakSeason: 'Lebaran, masuk sekolah/kuliah (Jun–Jul), 11.11 & 12.12',
    categoryCharacteristics:
      'Tampilan fisik dan kerapian packing kotak/dus sangat memengaruhi rating bintang 5 serta risiko retur tukar ukuran.',
    categoryTipsGood: [
      'Pertahankan foto close-up jahitan/material dan video pemakaian asli agar pembeli percaya kualitasnya.',
      'Tawarkan aksesoris pelengkap (kaus kaki, tali, pelindung tas) sebagai add-on deal.',
    ],
    categoryTipsImprove: [
      'Sertakan panduan panjang kaki dalam cm (insole) untuk menekan retur tukar nomor sepatu.',
      'Gunakan pelindung kotak/dus luar agar kemasan tidak penyok selama di ekspedisi.',
    ],
  },
  {
    id: 'sport_hobby',
    label: 'Hobi, Olahraga & Outdoor',
    keywords: [
      'sport',
      'sports',
      'olahraga',
      'gym',
      'fitness',
      'outdoor',
      'camping',
      'tenda',
      'gunung',
      'pancing',
      'mancing',
      'fishing',
      'sepeda',
      'bike',
      'raket',
      'jersey',
      'hobi',
      'hobby',
      'aquarium',
      'akuarium',
      'ikan',
      'pet',
      'peliharaan',
      'kucing',
      'anjing',
      'umpan',
    ],
    benchmarks: {
      netMarginPct: 17,
      adminFeePct: 11.5,
      adsRatioPct: 9.0,
      roasMin: 5.2,
      refundRatePct: 2.0,
      conversionRatePct: 3.1,
    },
    peakSeason: 'Liburan panjang sekolah, akhir pekan/event komunitas & tanggal kembar',
    categoryCharacteristics:
      'Komunitas pembeli sangat aktif dan loyal; konten demo lapangan dan rekomendasi ukuran/spesifikasi mendorong konversi kuat.',
    categoryTipsGood: [
      'Bangun konten komunitas (tutorial, tips pakai di lapangan) untuk menjaga trafik organik tetap murah.',
      'Tawarkan paket pemula lengkap agar pembeli baru tidak bingung memilih item.',
    ],
    categoryTipsImprove: [
      'Jelaskan spesifikasi teknis dengan jujur (berat, dimensi, kapasitas) agar ekspektasi pembeli tepat.',
      'Periksa biaya iklan pada produk harga kecil—gabungkan menjadi paket agar margin cukup.',
    ],
  },
  {
    id: 'stationery',
    label: 'ATK, Buku & Percetakan',
    keywords: [
      'buku',
      'book',
      'books',
      'atk',
      'stationery',
      'pulpen',
      'pena',
      'kertas',
      'map',
      'kantor',
      'office',
      'sekolah',
      'edukasi',
      'print',
      'printing',
      'percetakan',
      'stiker',
      'sticker',
      'undangan',
      'pustaka',
      'modul',
    ],
    benchmarks: {
      netMarginPct: 16,
      adminFeePct: 11,
      adsRatioPct: 8,
      roasMin: 5.5,
      refundRatePct: 1.5,
      conversionRatePct: 3.8,
    },
    peakSeason: 'Awal tahun ajaran baru (Jun–Jul), awal semester & kebutuhan kantor akhir tahun',
    categoryCharacteristics:
      'Sering dibeli dalam jumlah banyak/grosir dengan harga satuan kecil; minimum order & paket set sangat menentukan profitabilitas.',
    categoryTipsGood: [
      'Dorong harga grosir bertingkat dan paket set sekolah/kantor agar biaya packing & admin tetap menguntungkan.',
      'Pertahankan packing anti-basah & pelindung sudut agar buku/kertas sampai mulus.',
    ],
    categoryTipsImprove: [
      'Hindari menjual satuan dengan harga terlalu murah tanpa syarat minimum belanja karena tergerus biaya admin tetap.',
      'Pastikan estimasi pre-order untuk produk cetak custom realistis agar tidak telat kirim.',
    ],
  },
];

export const GENERAL_CATEGORY: StoreCategoryProfile = {
  id: 'umum',
  label: 'Umum / Multi-Kategori',
  keywords: [],
  benchmarks: {
    netMarginPct: 15,
    adminFeePct: 12,
    adsRatioPct: 10,
    roasMin: 5.0,
    refundRatePct: 2.0,
    conversionRatePct: 3.5,
  },
  peakSeason: 'Ramadan/Lebaran, tanggal gajian (25–30), 9.9, 11.11 & 12.12',
  categoryCharacteristics:
    'Toko lintas kategori atau belum terdeteksi kata kunci spesifik—menggunakan standar kesehatan rata-rata marketplace Indonesia.',
  categoryTipsGood: [
    'Pertahankan konsistensi layanan, stok produk unggulan, dan evaluasi margin tiap bulan.',
    'Mulai kelompokkan etalase ke kategori utama agar pembeli lebih mudah mengenali spesialisasi toko Anda.',
  ],
  categoryTipsImprove: [
    'Tentukan 3–5 produk unggulan utama sebagai penarik trafik, lalu fokuskan perbaikan foto dan deskripsi di produk tersebut.',
    'Tambahkan kata kunci produk utama pada kolom Kata Kunci agar sistem dapat mendeteksi kategori toko lebih akurat.',
  ],
};

export const ALL_CATEGORY_OPTIONS: StoreCategoryProfile[] = [
  ...STORE_CATEGORIES,
  GENERAL_CATEGORY,
];

export function detectStoreCategory(
  texts: string[],
  manualCategoryId?: string
): CategoryDetectionResult {
  if (manualCategoryId && manualCategoryId !== 'auto') {
    const picked =
      ALL_CATEGORY_OPTIONS.find((c) => c.id === manualCategoryId) || GENERAL_CATEGORY;
    return {
      profile: picked,
      confidencePct: 100,
      confidenceLabel: 'Tinggi',
      matchedKeywords: [],
      isManualOverride: true,
    };
  }

  const combined = texts
    .join(' ')
    .toLowerCase()
    .replace(/[_\-.@/]+/g, ' ');

  if (!combined.trim()) {
    return {
      profile: GENERAL_CATEGORY,
      confidencePct: 40,
      confidenceLabel: 'Estimasi Umum',
      matchedKeywords: [],
      isManualOverride: false,
    };
  }

  let bestProfile: StoreCategoryProfile = GENERAL_CATEGORY;
  let bestScore = 0;
  let bestMatches: string[] = [];

  for (const cat of STORE_CATEGORIES) {
    let score = 0;
    const matches: string[] = [];
    for (const kw of cat.keywords) {
      if (combined.includes(kw)) {
        // Multi-word or longer keyword carries higher precision weight
        score += kw.includes(' ') ? 3 : kw.length >= 6 ? 2 : 1;
        matches.push(kw);
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestProfile = cat;
      bestMatches = matches.slice(0, 6);
    }
  }

  if (bestScore === 0) {
    return {
      profile: GENERAL_CATEGORY,
      confidencePct: 45,
      confidenceLabel: 'Estimasi Umum',
      matchedKeywords: [],
      isManualOverride: false,
    };
  }

  const confidencePct = Math.min(98, Math.max(58, 52 + bestScore * 11));
  const confidenceLabel = confidencePct >= 78 ? 'Tinggi' : 'Sedang';

  return {
    profile: bestProfile,
    confidencePct,
    confidenceLabel,
    matchedKeywords: bestMatches,
    isManualOverride: false,
  };
}

export function deriveStoreLevel(
  overallScore: number,
  rating?: number,
  chatPct?: number,
  refundPct?: number,
  cancellationPct?: number,
  latePct?: number
): {
  level: string;
  penaltyRisk: 'Rendah' | 'Sedang' | 'Tinggi';
  penaltyScore: number; // 0 (aman) .. 100 (sangat berisiko)
  competitiveness: 'Unggul di Kategori' | 'Setara Rata-rata' | 'Tertinggal';
} {
  const opsRisk =
    (refundPct ?? 0) * 9 + (cancellationPct ?? 0) * 11 + (latePct ?? 0) * 10;
  const ratingRisk = rating !== undefined ? Math.max(0, (4.7 - rating) * 35) : 0;
  const chatRisk = chatPct !== undefined ? Math.max(0, (80 - chatPct) * 1.1) : 0;
  const penaltyScore = Math.max(0, Math.min(100, Math.round(opsRisk + ratingRisk + chatRisk)));

  const penaltyRisk: 'Rendah' | 'Sedang' | 'Tinggi' =
    penaltyScore >= 45 ? 'Tinggi' : penaltyScore >= 20 ? 'Sedang' : 'Rendah';

  let level = 'Reguler Sehat';
  if (overallScore >= 85 && penaltyRisk === 'Rendah') {
    level = 'Kandidat Star+ / Mall';
  } else if (overallScore >= 75 && penaltyRisk === 'Rendah') {
    level = 'Kandidat Star Seller';
  } else if (overallScore >= 65) {
    level = 'Toko Berkembang';
  } else if (penaltyRisk === 'Tinggi' || overallScore < 50) {
    level = 'Waspada Penalti / Evaluasi';
  } else {
    level = 'Reguler Perlu Optimasi';
  }

  const competitiveness: 'Unggul di Kategori' | 'Setara Rata-rata' | 'Tertinggal' =
    overallScore >= 78 ? 'Unggul di Kategori' : overallScore >= 58 ? 'Setara Rata-rata' : 'Tertinggal';

  return { level, penaltyRisk, penaltyScore, competitiveness };
}
