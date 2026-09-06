export const PRINT_STYLE = `
  body{font-family:Arial,sans-serif;font-size:12px;color:#111;margin:0;padding:20px}
  .header{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:20px;padding-bottom:14px;border-bottom:2px solid #dc2626}
  .company{font-size:20px;font-weight:bold;color:#dc2626;margin-bottom:2px}
  .doc-title{font-size:15px;font-weight:bold;color:#374151;margin-bottom:2px}
  .doc-number{font-size:18px;font-weight:bold;color:#dc2626}
  .meta{display:grid;grid-template-columns:1fr 1fr;gap:6px 20px;margin-bottom:16px;font-size:12px}
  .meta-label{color:#6b7280;font-size:11px}
  .meta-value{font-weight:600;color:#111}
  table{width:100%;border-collapse:collapse;margin:14px 0;font-size:12px}
  th{background:#fef2f2;padding:7px 10px;text-align:left;font-size:11px;border-bottom:2px solid #fecaca;font-weight:700;color:#b91c1c}
  th.right,td.right{text-align:right}
  td{padding:6px 10px;border-bottom:1px solid #e5e7eb}
  tr:last-child td{border-bottom:none}
  .totals{width:300px;margin-left:auto;margin-top:6px}
  .totals-row{display:flex;justify-content:space-between;padding:4px 0;font-size:12px;border-bottom:1px solid #f3f4f6}
  .totals-final{display:flex;justify-content:space-between;padding:8px 0 4px;font-size:14px;font-weight:bold;border-top:2px solid #dc2626;color:#dc2626}
  .paid-row{display:flex;justify-content:space-between;padding:4px 0;font-size:12px;color:#16a34a;font-weight:600}
  .due-row{display:flex;justify-content:space-between;padding:4px 0;font-size:13px;font-weight:bold;color:#dc2626}
  .badge{display:inline-block;padding:2px 10px;border-radius:20px;font-size:11px;font-weight:700;border:1px solid currentColor}
  .notes{margin-top:14px;padding:10px;background:#f9fafb;border-radius:6px;font-size:11px;color:#374151;border:1px solid #e5e7eb}
  .footer{margin-top:24px;padding-top:10px;border-top:1px solid #e5e7eb;font-size:10px;color:#9ca3af;text-align:center}
  @media print{
    body{margin:0;padding:14px}
    .no-print{display:none}
    @page{margin:10mm}
  }
`;

export function openPrint(html: string) {
  const w = window.open('', '_blank');
  if (!w) return;
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${PRINT_STYLE}</style></head><body>${html}<script>window.onload=()=>{window.print()}<\/script></body></html>`);
  w.document.close();
}

export const fmtMoney = (n: number) => '৳' + Number(n || 0).toLocaleString('en-BD', { minimumFractionDigits: 2 });
export const fmtDate = (d: string) => d ? new Date(d).toLocaleDateString('en-GB') : '-';

export function itemsTable(items: any[], extraCols?: string) {
  return `
  <table>
    <thead><tr>
      <th>#</th><th>Item</th><th>Description</th>
      <th class="right">Qty</th><th class="right">Unit Price</th>
      <th class="right">Discount</th><th class="right">Total</th>
      ${extraCols || ''}
    </tr></thead>
    <tbody>
      ${items.map((it, i) => `<tr>
        <td>${i + 1}</td>
        <td><strong>${it.item?.name || it.itemName || '-'}</strong>${it.item?.unit ? ` <span style="color:#6b7280;font-size:10px">(${it.item.unit})</span>` : ''}</td>
        <td style="color:#6b7280">${it.description || '-'}</td>
        <td class="right">${Number(it.quantity || 0).toLocaleString()}</td>
        <td class="right">${fmtMoney(it.unitPrice)}</td>
        <td class="right">${fmtMoney(it.discount)}</td>
        <td class="right"><strong>${fmtMoney(it.total)}</strong></td>
      </tr>`).join('')}
    </tbody>
  </table>`;
}

export function totalsBlock(subtotal: number, tax: number, discount: number, total: number, label = 'Grand Total', extra = '') {
  return `
  <div class="totals">
    <div class="totals-row"><span>Subtotal</span><span>${fmtMoney(subtotal)}</span></div>
    <div class="totals-row"><span>Tax</span><span>${fmtMoney(tax)}</span></div>
    <div class="totals-row"><span>Discount</span><span>- ${fmtMoney(discount)}</span></div>
    ${extra}
    <div class="totals-final"><span>${label}</span><span>${fmtMoney(total)}</span></div>
  </div>`;
}

export function docHeader(docType: string, docNumber: string, metaRows: [string, string][], badgeText?: string, badgeColor?: string) {
  return `
  <div class="header">
    <div>
      <div class="company">DHAKA TIMBER COMPLEX</div>
      <div class="doc-title">${docType}</div>
      <div class="doc-number">${docNumber}</div>
    </div>
    <div style="text-align:right">
      ${badgeText ? `<div class="badge" style="color:${badgeColor || '#374151'};border-color:${badgeColor || '#d1d5db'};margin-bottom:8px">${badgeText}</div>` : ''}
      <div style="font-size:11px;color:#6b7280">Printed: ${new Date().toLocaleDateString('en-GB')}</div>
    </div>
  </div>
  <div class="meta">${metaRows.map(([l, v]) => `<div><div class="meta-label">${l}</div><div class="meta-value">${v}</div></div>`).join('')}</div>`;
}
