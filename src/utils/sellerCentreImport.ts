import * as XLSX from 'xlsx';

export type DetectedImportPlatform = 'shopee' | 'tiktok' | 'unknown';

export interface SellerCentreImportSummary {
  fileName: string;
  platform: DetectedImportPlatform;
  totalRows: number;
  uniqueOrderCount: number;
  dateSpanDays: number;
  dateRangeText: string;
  monthlyRevenueIdr: number;
  rawRevenueIdr: number;
  monthlyOrders: number;
  cancellationRatePct: number;
  refundRatePct: number;
  lateShipmentPct: number | null;
  adminFeePct: number | null;
  productSampleKeywords: string;
  fieldsFound: string[];
  fieldsMissing: string[];
}

function normKey(raw: unknown): string {
  return String(raw ?? '')
    .toLowerCase()
    .replace(/\uFEFF/g, '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseMoneyCell(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const s = String(val ?? '').trim();
  if (!s || s === '-' || s.toLowerCase() === 'nan') return 0;
  // Remove currency letters and spaces
  let cleaned = s.replace(/[^\d.,-]/g, '');
  if (!cleaned) return 0;

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  if (hasComma && hasDot) {
    // Check which appears last as decimal separator
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasDot && !hasComma) {
    // Indonesian thousands like 125.000 vs decimal 125.5
    const parts = cleaned.split('.');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      cleaned = cleaned.replace(/\./g, '');
    }
  } else if (hasComma && !hasDot) {
    const parts = cleaned.split(',');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      cleaned = cleaned.replace(/,/g, '');
    } else {
      cleaned = cleaned.replace(',', '.');
    }
  }

  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function parseDateCell(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (val instanceof Date) return Number.isFinite(val.getTime()) ? val.getTime() : null;
  if (typeof val === 'number') {
    // Excel serial date
    if (val > 25000 && val < 80000) {
      const utc = (val - 25569) * 86_400_000;
      return Number.isFinite(utc) ? utc : null;
    }
    return null;
  }
  const s = String(val).trim();
  if (!s || s === '-') return null;

  // Match DD/MM/YYYY or DD-MM-YYYY optionally with HH:mm(:ss)
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (dmy) {
    const d = parseInt(dmy[1], 10);
    const m = parseInt(dmy[2], 10) - 1;
    const yRaw = parseInt(dmy[3], 10);
    const y = yRaw < 100 ? 2000 + yRaw : yRaw;
    const hh = parseInt(dmy[4] || '0', 10);
    const mm = parseInt(dmy[5] || '0', 10);
    const ss = parseInt(dmy[6] || '0', 10);
    const dt = new Date(y, m, d, hh, mm, ss);
    if (Number.isFinite(dt.getTime())) return dt.getTime();
  }

  const parsed = Date.parse(s);
  return Number.isFinite(parsed) ? parsed : null;
}

function findColumn(headers: string[], candidates: string[]): number {
  const normalized = headers.map(normKey);
  // Exact match pass
  for (const cand of candidates) {
    const c = cand.toLowerCase();
    const idx = normalized.findIndex((h) => h === c);
    if (idx !== -1) return idx;
  }
  // Substring match pass
  for (const cand of candidates) {
    const c = cand.toLowerCase();
    const idx = normalized.findIndex((h) => h.includes(c));
    if (idx !== -1) return idx;
  }
  return -1;
}

function formatShortDate(ms: number): string {
  const d = new Date(ms);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

export async function parseSellerCentreFile(file: File): Promise<SellerCentreImportSummary> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('File tidak memiliki lembar data (sheet).');
  }
  const sheet = workbook.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw: true,
    defval: '',
  });

  if (matrix.length < 2) {
    throw new Error('File kosong atau hanya berisi header tanpa baris transaksi.');
  }

  // Locate header row within the first 10 rows (Shopee/TikTok sometimes put title rows on top)
  const headerKeywords = [
    'order id',
    'no. pesanan',
    'nomor pesanan',
    'status pesanan',
    'order status',
    'nama produk',
    'product name',
    'total pembayaran',
    'order amount',
    'sku subtotal',
  ];

  let headerIdx = 0;
  let bestScore = -1;
  for (let i = 0; i < Math.min(10, matrix.length); i++) {
    const row = matrix[i];
    if (!Array.isArray(row)) continue;
    const cells = row.map(normKey);
    const hits = headerKeywords.filter((kw) => cells.some((c) => c.includes(kw))).length;
    if (hits > bestScore) {
      bestScore = hits;
      headerIdx = i;
    }
  }

  if (bestScore <= 0) {
    throw new Error(
      'Format kolom tidak dikenali. Pastikan file berasal dari Export Pesanan Shopee atau TikTok Shop Seller Centre (format .xlsx / .csv).'
    );
  }

  const headers = (matrix[headerIdx] as unknown[]).map((h) => String(h ?? ''));
  const dataRows = matrix
    .slice(headerIdx + 1)
    .filter((r) => Array.isArray(r) && r.some((c) => String(c ?? '').trim() !== ''));

  if (dataRows.length === 0) {
    throw new Error('Tidak ditemukan baris data transaksi di bawah header.');
  }

  const normHeaders = headers.map(normKey).join(' | ');
  const isShopee =
    normHeaders.includes('no. pesanan') ||
    normHeaders.includes('status pesanan') ||
    normHeaders.includes('voucher ditanggung penjual') ||
    normHeaders.includes('waktu pesanan dibuat');
  const isTikTok =
    normHeaders.includes('order substatus') ||
    normHeaders.includes('sku subtotal after discount') ||
    normHeaders.includes('order refund amount') ||
    normHeaders.includes('rts time');
  const platform: DetectedImportPlatform = isShopee
    ? 'shopee'
    : isTikTok
    ? 'tiktok'
    : 'unknown';

  // Map common columns for both Shopee & TikTok (ID + EN)
  const colOrderId = findColumn(headers, ['no. pesanan', 'nomor pesanan', 'order id']);
  const colStatus = findColumn(headers, ['status pesanan', 'order status', 'status']);
  const colSubStatus = findColumn(headers, [
    'status pembatalan/ pengembalian',
    'status pembatalan',
    'cancel reason',
    'order substatus',
    'return/refund',
  ]);
  const colCreated = findColumn(headers, [
    'waktu pesanan dibuat',
    'created time',
    'order creation date',
    'waktu pembayaran dilakukan',
    'paid time',
    'tanggal',
  ]);
  const colShipBy = findColumn(headers, [
    'batas pengiriman',
    'ship by date',
    'shipping due date',
    'waktu batas kirim',
  ]);
  const colShipped = findColumn(headers, [
    'tanggal pengiriman diatur',
    'waktu pengiriman',
    'shipped time',
    'rts time',
    'ship time',
  ]);
  const colProduct = findColumn(headers, ['nama produk', 'product name', 'item name']);
  const colAmount = findColumn(headers, [
    'total harga produk',
    'sku subtotal after discount',
    'subtotal',
    'deal price',
    'total pembayaran',
    'order amount',
    'total amount',
    'harga setelah diskon',
  ]);
  const colRefund = findColumn(headers, [
    'order refund amount',
    'jumlah pengembalian',
    'refund amount',
    'nominal refund',
  ]);
  const colAdminFee = findColumn(headers, [
    'biaya administrasi',
    'biaya komisi',
    'commission fee',
    'admin fee',
    'service fee',
    'biaya layanan',
  ]);
  const colSellerDiscount = findColumn(headers, [
    'voucher ditanggung penjual',
    'sku seller discount',
    'seller voucher',
    'diskon penjual',
  ]);

  const seenOrders = new Set<string>();
  const cancelledOrders = new Set<string>();
  const refundedOrders = new Set<string>();
  const shippedOrders = new Set<string>();
  const lateOrders = new Set<string>();

  let totalRevenue = 0;
  let totalRefundAmount = 0;
  let totalFees = 0;
  const timestamps: number[] = [];
  const productCounts = new Map<string, number>();

  for (let i = 0; i < dataRows.length; i++) {
    const row = dataRows[i] as unknown[];
    const orderId =
      colOrderId !== -1 && String(row[colOrderId] ?? '').trim()
        ? String(row[colOrderId]).trim()
        : `row_${i}`;
    seenOrders.add(orderId);

    const statusStr = `${colStatus !== -1 ? row[colStatus] : ''} ${
      colSubStatus !== -1 ? row[colSubStatus] : ''
    }`.toLowerCase();

    const isCancelled =
      statusStr.includes('batal') || statusStr.includes('cancel') || statusStr.includes('unpaid');
    const refundVal = colRefund !== -1 ? parseMoneyCell(row[colRefund]) : 0;
    const isRefunded =
      statusStr.includes('pengembalian') ||
      statusStr.includes('refund') ||
      statusStr.includes('return') ||
      refundVal > 0;

    if (isCancelled) cancelledOrders.add(orderId);
    if (isRefunded) refundedOrders.add(orderId);

    const amountVal = colAmount !== -1 ? Math.max(0, parseMoneyCell(row[colAmount])) : 0;
    if (!isCancelled) {
      totalRevenue += amountVal;
    }
    totalRefundAmount += Math.max(0, refundVal);

    if (colAdminFee !== -1) {
      totalFees += Math.abs(parseMoneyCell(row[colAdminFee]));
    }
    if (colSellerDiscount !== -1) {
      totalFees += Math.abs(parseMoneyCell(row[colSellerDiscount]));
    }

    if (colCreated !== -1) {
      const ts = parseDateCell(row[colCreated]);
      if (ts !== null) timestamps.push(ts);
    }

    if (colShipBy !== -1 && colShipped !== -1) {
      const due = parseDateCell(row[colShipBy]);
      const sent = parseDateCell(row[colShipped]);
      if (due !== null && sent !== null) {
        shippedOrders.add(orderId);
        if (sent > due) lateOrders.add(orderId);
      }
    }

    if (colProduct !== -1) {
      const pName = String(row[colProduct] ?? '').trim();
      if (pName && pName !== '-') {
        const shortName = pName.split(/[,|/-]/)[0].trim().slice(0, 48);
        if (shortName.length >= 3) {
          productCounts.set(shortName, (productCounts.get(shortName) || 0) + 1);
        }
      }
    }
  }

  const uniqueOrderCount = Math.max(1, seenOrders.size);
  let dateSpanDays = 30;
  let dateRangeText = 'Tidak terdeteksi (asumsi 30 hari)';
  if (timestamps.length >= 2) {
    const minTs = Math.min(...timestamps);
    const maxTs = Math.max(...timestamps);
    dateSpanDays = Math.max(1, Math.round((maxTs - minTs) / 86_400_000) + 1);
    dateRangeText = `${formatShortDate(minTs)} – ${formatShortDate(maxTs)} (${dateSpanDays} hari)`;
  } else if (timestamps.length === 1) {
    dateSpanDays = 1;
    dateRangeText = formatShortDate(timestamps[0]);
  }

  // Normalize to 30-day run rate if span is between 3 and 365 days; otherwise keep raw total if < 3 days
  const normFactor = dateSpanDays >= 3 ? 30 / dateSpanDays : 1;
  const monthlyRevenueIdr = Math.round(totalRevenue * normFactor);
  const monthlyOrders = Math.round(uniqueOrderCount * normFactor);

  const cancellationRatePct = Number(((cancelledOrders.size / uniqueOrderCount) * 100).toFixed(2));
  const refundRatePct = Number(
    (
      Math.max(
        (refundedOrders.size / uniqueOrderCount) * 100,
        totalRevenue > 0 ? (totalRefundAmount / totalRevenue) * 100 : 0
      )
    ).toFixed(2)
  );
  const lateShipmentPct =
    shippedOrders.size > 0
      ? Number(((lateOrders.size / shippedOrders.size) * 100).toFixed(2))
      : null;
  const adminFeePct =
    totalRevenue > 0 && totalFees > 0
      ? Number(Math.min(60, (totalFees / totalRevenue) * 100).toFixed(2))
      : null;

  // Top product names for automatic category detection
  const topProducts = [...productCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name]) => name);

  const fieldsFound: string[] = ['Jumlah Order', 'Tingkat Pembatalan', 'Tingkat Retur/Refund'];
  if (colAmount !== -1) fieldsFound.unshift('Omzet Bulanan');
  if (topProducts.length > 0) fieldsFound.push('Nama Produk (deteksi kategori)');
  if (adminFeePct !== null) fieldsFound.push('Potongan Admin/Voucher');
  if (lateShipmentPct !== null) fieldsFound.push('Keterlambatan Kirim');

  const fieldsMissing: string[] = [
    'Margin Laba Bersih (%) / HPP',
    'Rasio Biaya Iklan & ROAS',
    'Rating Toko & Performa Chat',
    'Konversi Penjualan (%)',
  ];
  if (adminFeePct === null) fieldsMissing.push('Total Potongan Admin (%)');
  if (lateShipmentPct === null) fieldsMissing.push('Keterlambatan Kirim (%)');

  return {
    fileName: file.name,
    platform,
    totalRows: dataRows.length,
    uniqueOrderCount,
    dateSpanDays,
    dateRangeText,
    monthlyRevenueIdr,
    rawRevenueIdr: Math.round(totalRevenue),
    monthlyOrders,
    cancellationRatePct,
    refundRatePct,
    lateShipmentPct,
    adminFeePct,
    productSampleKeywords: topProducts.join(', '),
    fieldsFound,
    fieldsMissing,
  };
}

export function downloadSellerCentreTemplate(): void {
  const headers = [
    'No. Pesanan',
    'Status Pesanan',
    'Waktu Pesanan Dibuat',
    'Batas Pengiriman',
    'Tanggal Pengiriman Diatur',
    'Nama Produk',
    'Total Harga Produk',
    'Biaya Administrasi',
    'Voucher Ditanggung Penjual',
    'Jumlah Pengembalian',
  ];
  const sampleRows = [
    [
      'SP001',
      'Selesai',
      '01/12/2026 09:30',
      '02/12/2026 23:59',
      '01/12/2026 16:00',
      'Benih Cabai Rawit Unggul 10gr',
      85000,
      8500,
      2000,
      0,
    ],
    [
      'SP002',
      'Selesai',
      '03/12/2026 11:20',
      '04/12/2026 23:59',
      '04/12/2026 10:15',
      'Pupuk NPK Organik Cair 1L',
      120000,
      12000,
      0,
      0,
    ],
    [
      'SP003',
      'Dibatalkan',
      '05/12/2026 14:00',
      '',
      '',
      'Pestisida Nabati Botol 500ml',
      65000,
      0,
      0,
      0,
    ],
  ];

  const ws = XLSX.utils.aoa_to_sheet([headers, ...sampleRows]);
  ws['!cols'] = headers.map((h) => ({ wch: Math.max(h.length + 4, 16) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template Seller Centre');
  XLSX.writeFile(wb, 'template_import_seller_centre.xlsx');
}
