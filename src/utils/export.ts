import * as XLSX from 'xlsx';
import { CurrencyCode } from '../types';
import { formatMoneyWithCurrency, getCurrencyMeta } from './tax';
import { formatDateID, todayISO } from './format';

export interface PrintableReportSection {
  heading: string;
  headers: string[];
  rows: (string | number)[][];
  moneyCols?: number[];
  boldRows?: number[];
}

export interface PrintableReportPayload {
  title: string;
  subtitle: string;
  storeName: string;
  businessName: string;
  ownerName: string;
  logoDataUrl?: string;
  currencyCode: CurrencyCode;
  exchangeRates: Record<CurrencyCode, number>;
  periodLabel?: string;
  kpis?: { label: string; value: string; note?: string }[];
  sections: PrintableReportSection[];
  footnote?: string;
}

function escapeHtml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function exportFormattedExcelWorkbook(
  filename: string,
  meta: { title: string; storeName: string; periodLabel?: string; currencyCode: CurrencyCode; exchangeRate: number },
  sheets: { sheetName: string; headers: string[]; rows: (string | number)[][] }[]
): void {
  const wb = XLSX.utils.book_new();

  for (const sheet of sheets) {
    const headerMeta = [
      [meta.title],
      [`Toko: ${meta.storeName}`, `Periode: ${meta.periodLabel || formatDateID(todayISO())}`, `Mata Uang: ${meta.currencyCode}`],
      [`Kurs: 1 ${meta.currencyCode} = Rp ${meta.exchangeRate.toLocaleString('id-ID')}`],
      [],
      sheet.headers,
      ...sheet.rows,
    ];
    const ws = XLSX.utils.aoa_to_sheet(headerMeta);
    const colWidths = sheet.headers.map((h, i) => {
      const maxLen = Math.max(h.length, ...sheet.rows.map((r) => String(r[i] ?? '').length));
      return { wch: Math.min(Math.max(maxLen + 3, 14), 42) };
    });
    ws['!cols'] = colWidths;
    XLSX.utils.book_append_sheet(wb, ws, sheet.sheetName.slice(0, 31));
  }

  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function exportFormattedCSV(
  filename: string,
  headers: string[],
  rows: (string | number)[][],
  metaLines: string[] = []
): void {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const preamble = metaLines.map((line) => escape(line));
  const csvParts = [
    ...preamble,
    ...(preamble.length > 0 ? [''] : []),
    headers.map(escape).join(','),
    ...rows.map((r) => r.map(escape).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + csvParts.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Generates a dedicated executive print document inside a hidden iframe
 * and triggers browser Print / Save as PDF without using window.open().
 */
export function printFormattedPDF(payload: PrintableReportPayload): void {
  const meta = getCurrencyMeta(payload.currencyCode);
  const rate = payload.exchangeRates[payload.currencyCode] || 1;
  const generatedAt = new Date().toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const kpiHtml =
    payload.kpis && payload.kpis.length > 0
      ? `<div class="kpi-grid">${payload.kpis
          .map(
            (k) => `<div class="kpi-card">
              <div class="kpi-label">${escapeHtml(k.label)}</div>
              <div class="kpi-value">${escapeHtml(k.value)}</div>
              ${k.note ? `<div class="kpi-note">${escapeHtml(k.note)}</div>` : ''}
            </div>`
          )
          .join('')}</div>`
      : '';

  const sectionsHtml = payload.sections
    .map((sec) => {
      const thead = `<tr>${sec.headers
        .map((h, i) => {
          const isRight = sec.moneyCols?.includes(i) || (i === sec.headers.length - 1 && sec.headers.length > 2);
          return `<th class="${isRight ? 'num' : ''}">${escapeHtml(h)}</th>`;
        })
        .join('')}</tr>`;

      const tbody = sec.rows
        .map((row, rIdx) => {
          const isBold = sec.boldRows?.includes(rIdx);
          return `<tr class="${isBold ? 'bold-row' : ''}">${row
            .map((cell, cIdx) => {
              const isMoney = sec.moneyCols?.includes(cIdx) && typeof cell === 'number';
              const isNum = typeof cell === 'number' || (cIdx === sec.headers.length - 1 && sec.headers.length > 2);
              const val = isMoney
                ? formatMoneyWithCurrency(cell as number, payload.currencyCode, payload.exchangeRates)
                : String(cell ?? '');
              const neg = typeof cell === 'number' && cell < 0;
              return `<td class="${isMoney || isNum ? 'num' : ''} ${neg ? 'neg' : ''}">${escapeHtml(val)}</td>`;
            })
            .join('')}</tr>`;
        })
        .join('');

      return `<section class="report-section">
        <h2>${escapeHtml(sec.heading)}</h2>
        <table>
          <thead>${thead}</thead>
          <tbody>${tbody}</tbody>
        </table>
      </section>`;
    })
    .join('');

  const logoHtml = payload.logoDataUrl
    ? `<img src="${payload.logoDataUrl}" alt="Logo" class="logo" />`
    : `<div class="logo-fallback">${escapeHtml((payload.storeName || 'SP').slice(0, 2).toUpperCase())}</div>`;

  const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(payload.title)} — ${escapeHtml(payload.storeName)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      color: #0f172a;
      margin: 0;
      padding: 28px 32px;
      background: #ffffff;
      font-size: 11px;
      line-height: 1.45;
    }
    .doc-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 14px;
      margin-bottom: 18px;
    }
    .brand { display: flex; gap: 12px; align-items: center; }
    .logo { width: 44px; height: 44px; object-fit: cover; border-radius: 8px; border: 1px solid #cbd5e1; }
    .logo-fallback {
      width: 44px; height: 44px; border-radius: 8px; background: #0f172a; color: #fff;
      display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 14px;
    }
    .store-name { font-size: 15px; font-weight: 700; color: #0f172a; }
    .biz-name { font-size: 11px; color: #475569; }
    .doc-meta { text-align: right; font-size: 10px; color: #475569; }
    .doc-meta strong { display: block; font-size: 13px; color: #0f172a; margin-bottom: 2px; }
    .subtitle { margin: 0 0 16px; color: #475569; font-size: 11px; }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 10px;
      margin-bottom: 18px;
    }
    .kpi-card {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 10px 12px;
      background: #f8fafc;
    }
    .kpi-label { font-size: 9.5px; color: #64748b; margin-bottom: 4px; }
    .kpi-value { font-size: 12.5px; font-weight: 700; font-family: ui-monospace, Menlo, monospace; color: #0f172a; }
    .kpi-note { font-size: 9px; color: #64748b; margin-top: 2px; }
    .report-section { margin-bottom: 18px; break-inside: avoid; }
    h2 {
      font-size: 12px;
      font-weight: 700;
      margin: 0 0 8px;
      color: #0f172a;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 4px;
    }
    table { width: 100%; border-collapse: collapse; }
    th {
      text-align: left;
      font-weight: 600;
      color: #334155;
      background: #f1f5f9;
      padding: 6px 8px;
      border-bottom: 1px solid #cbd5e1;
      font-size: 10px;
    }
    td {
      padding: 6px 8px;
      border-bottom: 1px solid #e2e8f0;
      font-size: 10px;
      vertical-align: top;
    }
    .num { text-align: right; font-family: ui-monospace, Menlo, monospace; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .bold-row td { font-weight: 700; background: #f8fafc; color: #0f172a; border-top: 1px solid #cbd5e1; }
    .neg { color: #be123c; }
    .footnote {
      margin-top: 18px;
      padding: 10px 12px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      font-size: 9.5px;
      color: #475569;
    }
    .signatures {
      display: flex;
      justify-content: space-between;
      margin-top: 34px;
      font-size: 10px;
      color: #334155;
      break-inside: avoid;
    }
    .sig-box { width: 200px; text-align: center; }
    .sig-line { margin-top: 44px; border-top: 1px solid #334155; padding-top: 4px; font-weight: 600; }
    .doc-footer {
      margin-top: 24px;
      padding-top: 8px;
      border-top: 1px solid #e2e8f0;
      display: flex;
      justify-content: space-between;
      font-size: 9px;
      color: #94a3b8;
    }
    @page { size: A4; margin: 12mm; }
  </style>
</head>
<body>
  <div class="doc-header">
    <div class="brand">
      ${logoHtml}
      <div>
        <div class="store-name">${escapeHtml(payload.storeName)}</div>
        <div class="biz-name">${escapeHtml(payload.businessName)}</div>
      </div>
    </div>
    <div class="doc-meta">
      <strong>${escapeHtml(payload.title)}</strong>
      <div>${payload.periodLabel ? `Periode: ${escapeHtml(payload.periodLabel)}` : `Tanggal: ${escapeHtml(formatDateID(todayISO()))}`}</div>
      <div>Mata Uang: ${escapeHtml(meta.code)} (${meta.code === 'IDR' ? 'Basis IDR' : `1 ${meta.code} = Rp ${rate.toLocaleString('id-ID')}`})</div>
      <div>Dicetak: ${escapeHtml(generatedAt)}</div>
    </div>
  </div>

  <p class="subtitle">${escapeHtml(payload.subtitle)}</p>
  ${kpiHtml}
  ${sectionsHtml}
  ${payload.footnote ? `<div class="footnote">${escapeHtml(payload.footnote)}</div>` : ''}

  <div class="signatures">
    <div class="sig-box">
      <div>Disiapkan Oleh</div>
      <div class="sig-line">Admin Keuangan</div>
    </div>
    <div class="sig-box">
      <div>Disetujui Oleh</div>
      <div class="sig-line">${escapeHtml(payload.ownerName || 'Pemilik Usaha')}</div>
    </div>
  </div>

  <div class="doc-footer">
    <span>SELLERPROFIT PRO — Aplikasi ini dibuat oleh Witwitan Official Grup</span>
    <span>© ${new Date().getFullYear()} Witwitan Official Grup · Hak cipta dilindungi</span>
  </div>
</body>
</html>`;

  const existing = document.getElementById('sellerprofit-print-iframe');
  if (existing) existing.remove();

  const iframe = document.createElement('iframe');
  iframe.id = 'sellerprofit-print-iframe';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) return;
  doc.open();
  doc.write(html);
  doc.close();

  window.setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
  }, 250);
}
