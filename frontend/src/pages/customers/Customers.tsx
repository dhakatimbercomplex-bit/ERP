import React, { useEffect, useState } from 'react';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';

const empty = { name: '', email: '', phone: '', address: '', creditLimit: 0, openingBalance: 0 };

const STATUS_COLORS: Record<string, string> = {
  PAID: 'bg-green-100 text-green-700',
  PARTIAL: 'bg-yellow-100 text-yellow-700',
  SENT: 'bg-red-100 text-red-600',
  DRAFT: 'bg-gray-100 text-gray-600',
  OVERDUE: 'bg-red-100 text-red-600',
  CANCELLED: 'bg-red-100 text-red-400',
  Approved: 'bg-green-100 text-green-700',
  Draft: 'bg-gray-100 text-gray-600',
};

const Customers: React.FC = () => {
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>(empty);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');

  // Ledger state
  const [ledgerModal, setLedgerModal] = useState(false);
  const [ledger, setLedger] = useState<any>(null);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'invoices' | 'receipts' | 'creditNotes' | 'journalLines'>('invoices');

  const load = () => { api.get('/customers').then(r => setCustomers(r.data)).catch(() => {}).finally(() => setLoading(false)); };
  useEffect(load, []);

  const openEdit = (c: any) => { setEditing(c); setForm({ name: c.name, email: c.email || '', phone: c.phone || '', address: c.address || '', creditLimit: c.creditLimit, openingBalance: c.openingBalance }); setModal(true); };

  const openLedger = async (c: any) => {
    setLedgerModal(true);
    setLedger(null);
    setLedgerLoading(true);
    setActiveTab('invoices');
    try {
      const res = await api.get(`/customers/${c.id}/ledger`);
      setLedger(res.data);
    } catch { setLedger(null); }
    finally { setLedgerLoading(false); }
  };

  const printLedger = () => {
    if (!ledger) return;
    const c = ledger.customer;
    const s = ledger.summary;
    const rows = (arr: any[], cols: string[]) => arr.length === 0
      ? `<tr><td colspan="${cols.length}" style="text-align:center;color:#999;padding:12px">No records found</td></tr>`
      : arr.map(row => `<tr>${cols.map(k => `<td style="padding:6px 10px;border-bottom:1px solid #eee">${row[k] ?? '-'}</td>`).join('')}</tr>`).join('');

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Customer Ledger - ${c.name}</title>
    <style>body{font-family:Arial,sans-serif;font-size:12px;color:#333;margin:20px}
    h2{margin:0 0 4px}p{margin:2px 0 12px;color:#666}
    table{width:100%;border-collapse:collapse;margin-bottom:16px}
    th{background:#f3f4f6;padding:7px 10px;text-align:left;font-size:11px;border-bottom:2px solid #ddd}
    td{padding:6px 10px;border-bottom:1px solid #eee;font-size:12px}
    .cards{display:flex;gap:12px;margin-bottom:16px}
    .card{flex:1;border:1px solid #ddd;border-radius:6px;padding:10px}
    .card-label{font-size:10px;color:#666;margin-bottom:4px}
    .card-value{font-size:16px;font-weight:bold}
    .formula{background:#f9f9f9;border:1px solid #eee;border-radius:6px;padding:10px;font-size:12px}
    tfoot td{font-weight:bold;background:#f9f9f9}
    @media print{button{display:none}}</style></head>
    <body>
    <h2>Customer Ledger Statement</h2>
    <p>${c.name} (${c.code}) | Phone: ${c.phone || '-'} | Email: ${c.email || '-'}</p>
    <div class="cards">
      <div class="card"><div class="card-label">Total Invoiced</div><div class="card-value" style="color:#dc2626">${fmt(s.totalInvoiced)}</div></div>
      <div class="card"><div class="card-label">Total Received</div><div class="card-value" style="color:#16a34a">${fmt(s.totalReceived)}</div></div>
      <div class="card"><div class="card-label">Credit Notes</div><div class="card-value" style="color:#7c3aed">${fmt(s.totalCreditNotes)}</div></div>
      <div class="card"><div class="card-label">Outstanding</div><div class="card-value" style="color:${s.outstanding > 0 ? '#dc2626' : '#16a34a'}">${fmt(s.outstanding)}</div></div>
    </div>
    <h3 style="margin:0 0 6px">Sales Invoices</h3>
    <table><thead><tr><th>Invoice #</th><th>Date</th><th>Total</th><th>Paid</th><th>Due</th><th>Status</th></tr></thead><tbody>
    ${ledger.invoices.map((i: any) => `<tr>
      <td>${i.invoiceNumber}</td><td>${fmtDate(i.date)}</td>
      <td>${fmt(i.total)}</td><td style="color:#16a34a">${fmt(i.amountPaid)}</td>
      <td style="color:#dc2626">${fmt(i.total - i.amountPaid)}</td><td>${i.status}</td>
    </tr>`).join('') || `<tr><td colspan="6" style="text-align:center;color:#999">No invoices</td></tr>`}
    </tbody><tfoot><tr><td colspan="2">Total</td><td>${fmt(s.totalInvoiced)}</td><td style="color:#16a34a">${fmt(ledger.invoices.reduce((x: number, i: any) => x + i.amountPaid, 0))}</td><td style="color:#dc2626">${fmt(ledger.invoices.reduce((x: number, i: any) => x + (i.total - i.amountPaid), 0))}</td><td></td></tr></tfoot></table>
    <h3 style="margin:0 0 6px">Receipts</h3>
    <table><thead><tr><th>Receipt #</th><th>Date</th><th>Description</th><th>Reference</th><th>Amount</th></tr></thead><tbody>
    ${ledger.receipts.map((r: any) => `<tr><td>${r.receiptNumber}</td><td>${fmtDate(r.date)}</td><td>${r.description || '-'}</td><td>${r.reference || '-'}</td><td style="color:#16a34a">${fmt(r.amount)}</td></tr>`).join('') || `<tr><td colspan="5" style="text-align:center;color:#999">No receipts</td></tr>`}
    </tbody></table>
    <h3 style="margin:0 0 6px">Credit Notes</h3>
    <table><thead><tr><th>Credit #</th><th>Date</th><th>Reason</th><th>Status</th><th>Amount</th></tr></thead><tbody>
    ${ledger.creditNotes.map((n: any) => `<tr><td>${n.creditNumber}</td><td>${fmtDate(n.date)}</td><td>${n.reason || '-'}</td><td>${n.status}</td><td style="color:#7c3aed">${fmt(n.total)}</td></tr>`).join('') || `<tr><td colspan="5" style="text-align:center;color:#999">No credit notes</td></tr>`}
    </tbody></table>
    <div class="formula">
      Opening: <strong>${fmt(c.openingBalance)}</strong>
      &nbsp;+&nbsp; Invoiced: <strong style="color:#dc2626">${fmt(s.totalInvoiced)}</strong>
      &nbsp;−&nbsp; Received: <strong style="color:#16a34a">${fmt(s.totalReceived)}</strong>
      &nbsp;−&nbsp; Credit Notes: <strong style="color:#7c3aed">${fmt(s.totalCreditNotes)}</strong>
      &nbsp;=&nbsp; <strong style="color:${s.outstanding > 0 ? '#dc2626' : '#16a34a'};font-size:14px">Outstanding: ${fmt(s.outstanding)}</strong>
    </div>
    <script>window.onload=()=>window.print()</script></body></html>`;
    const w = window.open('', '_blank');
    if (w) { w.document.write(html); w.document.close(); }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true);
    try {
      if (editing) await api.put(`/customers/${editing.id}`, form);
      else await api.post('/customers', form);
      setModal(false); load();
    } catch (err: any) { alert(err.response?.data?.message || 'Error'); }
    finally { setSaving(false); }
  };

  const filtered = customers
    .filter(c => c.name.toLowerCase().includes(search.toLowerCase()) || c.phone?.includes(search) || c.code?.includes(search))
    .sort((a, b) => (b.outstanding ?? b.openingBalance ?? 0) - (a.outstanding ?? a.openingBalance ?? 0));
  const fmt = (n: number) => '৳' + Number(n).toLocaleString('en-BD', { minimumFractionDigits: 2 });
  const fmtDate = (d: string) => new Date(d).toLocaleDateString('en-BD');

  if (loading) return <div className="flex justify-center items-center h-64"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-red-600"></div></div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Customers</h1>
        <button onClick={() => { setEditing(null); setForm(empty); setModal(true); }} className="flex items-center gap-2 bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 text-sm font-medium">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4"/></svg>
          New Customer
        </button>
      </div>
      <div className="mb-4">
        <input placeholder="Search by name, phone or code..." value={search} onChange={e => setSearch(e.target.value)} className="w-full max-w-sm px-4 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
      </div>
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>{['#', 'Code', 'Name', 'Phone', 'Email', 'Opening Bal.', 'Outstanding', 'Status', 'Actions'].map(h => <th key={h} className="text-left px-4 py-3 font-semibold text-gray-600">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {filtered.length === 0 ? <tr><td colSpan={9} className="text-center py-10 text-gray-400">No customers found</td></tr>
            : filtered.map((c, idx) => (
              <tr key={c.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 text-gray-400 text-sm">{idx + 1}</td>
                <td className="px-4 py-3 font-medium text-gray-500">{c.code}</td>
                <td className="px-4 py-3 font-medium text-red-600 cursor-pointer hover:underline" onClick={() => openLedger(c)}>{c.name}</td>
                <td className="px-4 py-3 text-gray-600">{c.phone || '-'}</td>
                <td className="px-4 py-3 text-gray-600">{c.email || '-'}</td>
                <td className="px-4 py-3 text-gray-600">{fmt(c.openingBalance)}</td>
                <td className="px-4 py-3 font-semibold">
                  {(() => {
                    const bal = c.outstanding ?? c.openingBalance ?? 0;
                    if (bal > 0) return (
                      <div>
                        <span className="text-red-600">{fmt(bal)}</span>
                        <div className="text-xs text-red-400">বাকি আছে</div>
                      </div>
                    );
                    if (bal < 0) return (
                      <div>
                        <span className="text-emerald-600 font-bold">{fmt(bal)}</span>
                        <div className="text-xs text-emerald-500 font-medium">✅ Advance Credit</div>
                      </div>
                    );
                    return <span className="text-gray-400">০</span>;
                  })()}
                </td>
                <td className="px-4 py-3"><span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${c.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>{c.isActive ? 'Active' : 'Inactive'}</span></td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1">
                    <button onClick={() => openLedger(c)} title="লেনদেনের ইতিহাস"
                      className="p-1.5 rounded hover:bg-indigo-50 text-gray-400 hover:text-indigo-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
                    </button>
                    <button onClick={() => openEdit(c)} className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600" title="Edit">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                    </button>
                    <button onClick={() => setDeleteId(c.id)} className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600" title="Delete">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
          {filtered.length > 0 && (
            <tfoot className="bg-red-50 border-t-2 border-red-200">
              <tr>
                <td colSpan={5} className="px-4 py-3 font-bold text-gray-700 text-sm">
                  মোট ({filtered.length}টি Customer)
                </td>
                <td className="px-4 py-3 font-bold text-gray-700 text-sm">
                  {fmt(filtered.reduce((s, c) => s + (c.openingBalance || 0), 0))}
                </td>
                <td className="px-4 py-3 font-bold text-red-600 text-sm">
                  {fmt(filtered.reduce((s, c) => s + (c.outstanding ?? c.openingBalance ?? 0), 0))}
                </td>
                <td colSpan={2}></td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Create/Edit Modal */}
      <Modal isOpen={modal} onClose={() => setModal(false)} title={editing ? 'Edit Customer' : 'New Customer'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2"><label className="block text-sm font-medium text-gray-700 mb-1">Name *</label>
              <input value={form.name} onChange={e => setForm({...form, name: e.target.value})} required className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" /></div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
              <input value={form.phone} onChange={e => setForm({...form, phone: e.target.value})} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" /></div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
              <input type="email" value={form.email} onChange={e => setForm({...form, email: e.target.value})} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" /></div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Credit Limit</label>
              <input type="number" step="0.01" value={form.creditLimit} onChange={e => setForm({...form, creditLimit: e.target.value})} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" /></div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Opening Balance</label>
              <input type="number" step="0.01" value={form.openingBalance} onChange={e => setForm({...form, openingBalance: e.target.value})} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" /></div>
            <div className="col-span-2"><label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
              <input value={form.address} onChange={e => setForm({...form, address: e.target.value})} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" /></div>
          </div>
          <div className="flex gap-3 justify-end pt-2">
            <button type="button" onClick={() => setModal(false)} className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50">{saving ? 'Saving...' : 'Save'}</button>
          </div>
        </form>
      </Modal>

      {/* Ledger Modal — A4 Statement Style */}
      <Modal isOpen={ledgerModal} onClose={() => setLedgerModal(false)}
        title={ledger ? `Account Statement — ${ledger.customer.name}` : 'Account Statement'}
        size="xl"
        headerExtra={ledger ? (
          <button onClick={printLedger} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg border border-gray-200">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
            Print / PDF
          </button>
        ) : undefined}>
        {ledgerLoading ? (
          <div className="flex justify-center items-center h-40"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-red-600"></div></div>
        ) : ledger ? (() => {
          const c   = ledger.customer;
          const s   = ledger.summary;

          // Build chronological transaction list
          const txns: any[] = [
            ...ledger.invoices.map((i: any) => ({ date: i.date, type: 'invoice', ref: i.invoiceNumber, narration: `Sales Invoice`, debit: i.total, credit: 0, status: i.status })),
            ...ledger.receipts.map((r: any) => ({ date: r.date, type: 'receipt', ref: r.receiptNumber, narration: r.description || 'Payment Received', debit: 0, credit: r.amount })),
            ...(ledger.creditNotes || []).filter((cn: any) => cn.status === 'Approved').map((cn: any) => ({ date: cn.date, type: 'credit', ref: cn.creditNumber, narration: cn.reason || 'Credit Note', debit: 0, credit: cn.total })),
            ...(ledger.journalLines || []).map((l: any) => ({ date: l.journal.date, type: 'journal', ref: l.journal.entryNumber, narration: l.description || l.journal.description || 'Journal Entry', debit: l.debit, credit: l.credit })),
          ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

          // Running balance
          let balance = c.openingBalance;
          const rows = txns.map(t => { balance += t.debit - t.credit; return { ...t, balance }; });

          const typeStyle: Record<string, { color: string; bg: string; label: string }> = {
            invoice: { color: 'text-red-700',   bg: 'bg-red-50',   label: 'Invoice' },
            receipt: { color: 'text-green-700',  bg: 'bg-green-50',  label: 'Receipt' },
            credit:  { color: 'text-purple-700', bg: 'bg-purple-50', label: 'Credit Note' },
            journal: { color: 'text-orange-700', bg: 'bg-orange-50', label: 'Journal' },
          };

          return (
            <div className="space-y-0">
              {/* A4 Paper */}
              <div className="bg-white border border-gray-200 rounded-xl shadow-md mx-auto overflow-hidden" style={{ maxWidth: 780 }}>

                {/* Statement Header */}
                <div className="bg-gradient-to-r from-red-700 to-red-500 px-8 py-6 text-white">
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="text-xs font-semibold uppercase tracking-widest text-red-200 mb-1">Account Statement</div>
                      <div className="text-2xl font-bold">{c.name}</div>
                      <div className="text-red-200 text-sm mt-1">{c.code}{c.phone ? ` · ${c.phone}` : ''}{c.address ? ` · ${c.address}` : ''}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-red-200 mb-1">Printed on</div>
                      <div className="text-sm font-semibold">{new Date().toLocaleDateString('en-GB', { day:'2-digit', month:'short', year:'numeric' })}</div>
                    </div>
                  </div>
                </div>

                {/* 4 KPI Cards */}
                <div className="grid grid-cols-4 border-b border-gray-100">
                  {[
                    { label: 'মোট বিল',     value: s.totalInvoiced,  color: 'text-red-700',   border: 'border-red-200',   bg: 'bg-red-50'   },
                    { label: 'মোট পরিশোধ',  value: s.totalReceived,  color: 'text-green-700',  border: 'border-green-200',  bg: 'bg-green-50'  },
                    { label: 'Credit Notes', value: s.totalCreditNotes, color: 'text-purple-700', border: 'border-purple-200', bg: 'bg-purple-50' },
                    { label: s.outstanding > 0 ? 'বকেয়া' : 'Advance Credit',
                      value: Math.abs(s.outstanding),
                      color: s.outstanding > 0 ? 'text-red-700' : 'text-emerald-700',
                      border: s.outstanding > 0 ? 'border-red-200' : 'border-emerald-200',
                      bg: s.outstanding > 0 ? 'bg-red-50' : 'bg-emerald-50' },
                  ].map((kpi, i) => (
                    <div key={i} className={`${kpi.bg} ${kpi.border} border-r last:border-r-0 px-5 py-4`}>
                      <div className="text-xs text-gray-500 font-medium mb-1">{kpi.label}</div>
                      <div className={`text-lg font-bold ${kpi.color}`}>{fmt(kpi.value)}</div>
                    </div>
                  ))}
                </div>

                {/* Transaction Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-gray-50 border-b-2 border-gray-200">
                        <th className="text-left px-5 py-3 text-xs font-bold text-gray-500 uppercase tracking-wide">তারিখ</th>
                        <th className="text-left px-3 py-3 text-xs font-bold text-gray-500 uppercase tracking-wide">Ref #</th>
                        <th className="text-left px-3 py-3 text-xs font-bold text-gray-500 uppercase tracking-wide">ধরন</th>
                        <th className="text-left px-3 py-3 text-xs font-bold text-gray-500 uppercase tracking-wide">বিবরণ</th>
                        <th className="text-right px-3 py-3 text-xs font-bold text-red-600 uppercase tracking-wide">Debit (বিল)</th>
                        <th className="text-right px-3 py-3 text-xs font-bold text-green-600 uppercase tracking-wide">Credit (জমা)</th>
                        <th className="text-right px-5 py-3 text-xs font-bold text-gray-600 uppercase tracking-wide">Balance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {/* Opening row */}
                      <tr className="bg-amber-50 border-b border-amber-100">
                        <td className="px-5 py-2.5 text-xs text-amber-700 font-semibold" colSpan={6}>Opening Balance</td>
                        <td className="px-5 py-2.5 text-right font-bold text-amber-700">{fmt(c.openingBalance)}</td>
                      </tr>
                      {rows.length === 0 ? (
                        <tr><td colSpan={7} className="text-center py-10 text-gray-400">কোনো লেনদেন নেই</td></tr>
                      ) : rows.map((row: any, i: number) => {
                        const ts = typeStyle[row.type] || typeStyle.journal;
                        return (
                          <tr key={i} className="border-b border-gray-50 hover:bg-gray-50 transition-colors">
                            <td className="px-5 py-3 text-gray-600 text-xs whitespace-nowrap">{fmtDate(row.date)}</td>
                            <td className="px-3 py-3">
                              <span className={`text-xs font-semibold ${ts.color}`}>{row.ref}</span>
                            </td>
                            <td className="px-3 py-3">
                              <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${ts.bg} ${ts.color}`}>{ts.label}</span>
                            </td>
                            <td className="px-3 py-3 text-gray-600 text-xs max-w-[160px] truncate">{row.narration}</td>
                            <td className="px-3 py-3 text-right">
                              {row.debit > 0 ? <span className="font-semibold text-red-700">{fmt(row.debit)}</span> : <span className="text-gray-300">—</span>}
                            </td>
                            <td className="px-3 py-3 text-right">
                              {row.credit > 0 ? <span className="font-semibold text-green-700">{fmt(row.credit)}</span> : <span className="text-gray-300">—</span>}
                            </td>
                            <td className={`px-5 py-3 text-right font-bold ${row.balance > 0 ? 'text-red-600' : row.balance < 0 ? 'text-emerald-600' : 'text-gray-400'}`}>
                              {fmt(Math.abs(row.balance))}
                              {row.balance < 0 && <span className="text-xs font-normal ml-1">(Cr)</span>}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    {/* Final balance footer */}
                    <tfoot>
                      <tr className="bg-gray-800 text-white">
                        <td colSpan={4} className="px-5 py-4 font-bold text-sm">মোট / Closing Balance</td>
                        <td className="px-3 py-4 text-right font-bold text-red-300">{fmt(s.totalInvoiced + c.openingBalance)}</td>
                        <td className="px-3 py-4 text-right font-bold text-green-300">{fmt(s.totalReceived + s.totalCreditNotes)}</td>
                        <td className={`px-5 py-4 text-right font-bold text-lg ${s.outstanding > 0 ? 'text-red-300' : 'text-emerald-300'}`}>
                          {s.outstanding > 0 ? fmt(s.outstanding) : `${fmt(Math.abs(s.outstanding))} (Cr)`}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Footer strip */}
                <div className="bg-gray-50 border-t border-gray-100 px-8 py-4 flex justify-between items-center">
                  <div className="text-xs text-gray-400">
                    Opening <strong className="text-gray-600">{fmt(c.openingBalance)}</strong>
                    {' '}+ Invoiced <strong className="text-red-600">{fmt(s.totalInvoiced)}</strong>
                    {' '}− Received <strong className="text-green-600">{fmt(s.totalReceived)}</strong>
                    {' '}− Credit Notes <strong className="text-purple-600">{fmt(s.totalCreditNotes)}</strong>
                  </div>
                  <div className={`text-sm font-bold px-4 py-1.5 rounded-full ${s.outstanding > 0 ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'}`}>
                    {s.outstanding > 0 ? `বকেয়া: ${fmt(s.outstanding)}` : `Advance: ${fmt(Math.abs(s.outstanding))}`}
                  </div>
                </div>
              </div>
            </div>
          );
        })() : (
          <div className="text-center py-10 text-gray-400">Failed to load ledger data.</div>
        )}
      </Modal>

      <ConfirmDialog isOpen={deleteId !== null} onClose={() => setDeleteId(null)} onConfirm={() => deleteId && api.delete(`/customers/${deleteId}`).then(load)} title="Delete Customer" message="Are you sure?" />
    </div>
  );
};

export default Customers;
