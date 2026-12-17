/**
 * Export Generator Utility for Module 15: Analysis & Reporting Management
 * Standardized generation of CSV, Excel-compatible workbooks, JSON payloads, and printable PDF/HTML reports.
 */

function escapeHTML(val) {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatCellValue(val) {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? '' : val.toISOString().replace('T', ' ').slice(0, 19);
  }
  if (typeof val === 'object') {
    try {
      return JSON.stringify(val);
    } catch {
      return String(val);
    }
  }
  return String(val);
}

/**
 * Escapes a cell value for CSV output in accordance with RFC-4180.
 */
function escapeCSVCell(val) {
  if (val === null || val === undefined) return '';
  let str = formatCellValue(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    str = `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates standard UTF-8 encoded CSV string with BOM for universal Excel compatibility.
 */
export function generateCSV(columns, rows) {
  const safeColumns = Array.isArray(columns) ? columns : [];
  const safeRows = Array.isArray(rows) ? rows : [];
  const headerLine = safeColumns.map(c => escapeCSVCell(c.label || c.key)).join(',');
  const dataLines = safeRows.map(row => {
    return safeColumns.map(c => escapeCSVCell(row?.[c.key])).join(',');
  });

  const BOM = '\uFEFF';
  return BOM + [headerLine, ...dataLines].join('\r\n');
}

/**
 * Generates formatted JSON payload containing report metadata, summary KPIs, and rows.
 */
export function generateJSON(title, columns, rows, summaryStats = null, meta = null) {
  const safeColumns = Array.isArray(columns) ? columns : [];
  const safeRows = Array.isArray(rows) ? rows : [];
  const payload = {
    title,
    generatedAt: new Date().toISOString(),
    meta: meta || {},
    summary: summaryStats || {},
    columns: safeColumns.map(c => ({ key: c.key, label: c.label || c.key })),
    rowCount: safeRows.length,
    data: safeRows
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Generates an HTML Table workbook formatted for Microsoft Excel (.xls).
 */
export function generateExcelHTML(title, columns, rows, summaryStats = null, meta = null) {
  const safeColumns = Array.isArray(columns) ? columns : [];
  const safeRows = Array.isArray(rows) ? rows : [];
  const metaItems = meta && typeof meta === 'object'
    ? Object.entries(meta)
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => `<strong>${escapeHTML(k)}:</strong> ${escapeHTML(formatCellValue(v))}`)
        .join(' &nbsp;|&nbsp; ')
    : '';

  let statsHTML = '';
  if (summaryStats && typeof summaryStats === 'object' && Object.keys(summaryStats).length > 0) {
    statsHTML = `
      <table style="margin-bottom: 20px; border-collapse: collapse; font-family: Arial, sans-serif;">
        <tr style="background-color: #f1f5f9; font-weight: bold;">
          <th colspan="2" style="border: 1px solid #cbd5e1; padding: 8px; text-align: left;">Report Summary & Key Performance Indicators</th>
        </tr>
        ${Object.entries(summaryStats).map(([k, v]) => `
          <tr>
            <td style="border: 1px solid #cbd5e1; padding: 6px 12px; font-weight: 600; color: #475569;">${escapeHTML(k)}</td>
            <td style="border: 1px solid #cbd5e1; padding: 6px 12px; color: #0f172a;">${escapeHTML(formatCellValue(v))}</td>
          </tr>
        `).join('')}
      </table>
    `;
  }

  const tableHeader = safeColumns.map(c => `
    <th style="background-color: #1e293b; color: #ffffff; padding: 10px 14px; border: 1px solid #334155; font-weight: bold; text-align: left;">
      ${escapeHTML(c.label || c.key)}
    </th>
  `).join('');

  const tableRows = safeRows.length > 0
    ? safeRows.map((row, idx) => {
        const bg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
        const cells = safeColumns.map(c => {
          const display = formatCellValue(row?.[c.key]);
          return `<td style="border: 1px solid #e2e8f0; padding: 8px 12px; font-size: 13px; color: #1e293b;">${escapeHTML(display)}</td>`;
        }).join('');
        return `<tr style="background-color: ${bg};">${cells}</tr>`;
      }).join('')
    : `<tr><td colspan="${Math.max(safeColumns.length, 1)}" style="border: 1px solid #e2e8f0; padding: 14px; text-align: center; color: #64748b;">No records matched the selected filters.</td></tr>`;

  return `
    <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
    <head>
      <meta charset="utf-8" />
      <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; }
        table { border-collapse: collapse; width: 100%; }
        h2 { color: #0f172a; font-family: 'Segoe UI', sans-serif; margin-bottom: 4px; }
        .meta { color: #64748b; font-size: 12px; margin-bottom: 12px; }
      </style>
    </head>
    <body>
      <h2>${escapeHTML(title)}</h2>
      <div class="meta">Generated: ${escapeHTML(new Date().toLocaleString())} | Business Park Issue Tracking Management System | Records: ${safeRows.length}</div>
      ${metaItems ? `<div class="meta">${metaItems}</div>` : ''}
      ${statsHTML}
      <table>
        <thead>
          <tr>${tableHeader}</tr>
        </thead>
        <tbody>
          ${tableRows}
        </tbody>
      </table>
    </body>
    </html>
  `;
}

/**
 * Generates a print-ready / PDF-compatible HTML document with clean corporate layout and KPI cards.
 */
export function generatePrintableReportHTML(title, columns, rows, summaryStats = null, meta = null) {
  const safeColumns = Array.isArray(columns) ? columns : [];
  const safeRows = Array.isArray(rows) ? rows : [];

  const metaItems = meta && typeof meta === 'object'
    ? Object.entries(meta)
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => `<span class="chip"><strong>${escapeHTML(k)}:</strong> ${escapeHTML(formatCellValue(v))}</span>`)
        .join('')
    : '';

  const statsCards = summaryStats && typeof summaryStats === 'object' && Object.keys(summaryStats).length > 0
    ? `
      <div class="kpi-grid">
        ${Object.entries(summaryStats).map(([k, v]) => `
          <div class="kpi-card">
            <div class="kpi-label">${escapeHTML(k)}</div>
            <div class="kpi-value">${escapeHTML(formatCellValue(v))}</div>
          </div>
        `).join('')}
      </div>
    `
    : '';

  const tableHeader = safeColumns.map(c => `<th>${escapeHTML(c.label || c.key)}</th>`).join('');
  const tableRows = safeRows.length > 0
    ? safeRows.map(row => {
        const cells = safeColumns.map(c => `<td>${escapeHTML(formatCellValue(row?.[c.key]))}</td>`).join('');
        return `<tr>${cells}</tr>`;
      }).join('')
    : `<tr><td colspan="${Math.max(safeColumns.length, 1)}" class="empty">No records matched the selected filters and access scope.</td></tr>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHTML(title)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif; color: #0f172a; margin: 24px; background: #ffffff; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 14px; margin-bottom: 16px; }
    h1 { font-size: 20px; margin: 0 0 6px; color: #0f172a; }
    .subtitle { font-size: 12px; color: #475569; }
    .actions { display: flex; gap: 8px; }
    .btn { padding: 8px 14px; font-size: 12px; font-weight: 600; border-radius: 6px; border: 1px solid #cbd5e1; background: #f8fafc; color: #0f172a; cursor: pointer; }
    .btn-primary { background: #1e3a8a; border-color: #1e3a8a; color: #ffffff; }
    .meta-bar { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
    .chip { font-size: 11px; background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 999px; padding: 4px 10px; color: #334155; }
    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin-bottom: 18px; }
    .kpi-card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; background: #f8fafc; }
    .kpi-label { font-size: 11px; font-weight: 600; text-transform: uppercase; color: #64748b; }
    .kpi-value { font-size: 17px; font-weight: 700; color: #0f172a; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th { background: #1e293b; color: #ffffff; text-align: left; padding: 8px 10px; border: 1px solid #334155; font-weight: 600; }
    td { padding: 7px 10px; border: 1px solid #e2e8f0; color: #1e293b; vertical-align: top; }
    tbody tr:nth-child(even) { background: #f8fafc; }
    .empty { text-align: center; padding: 24px; color: #64748b; }
    @media print {
      body { margin: 10mm; }
      .actions { display: none; }
      th { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>${escapeHTML(title)}</h1>
      <div class="subtitle">Generated: ${escapeHTML(new Date().toLocaleString())} &middot; Business Park Issue &amp; Service Tracking BI &middot; Total Rows: ${safeRows.length}</div>
    </div>
    <div class="actions">
      <button class="btn btn-primary" onclick="window.print()">Print / Save as PDF</button>
    </div>
  </div>
  ${metaItems ? `<div class="meta-bar">${metaItems}</div>` : ''}
  ${statsCards}
  <table>
    <thead><tr>${tableHeader}</tr></thead>
    <tbody>${tableRows}</tbody>
  </table>
</body>
</html>`;
}

export default {
  generateCSV,
  generateJSON,
  generateExcelHTML,
  generatePrintableReportHTML
};
