import React, { useEffect, useState } from 'react';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';

const empty = { name: '', email: '', phone: '', address: '', openingBalance: 0 };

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

const Suppliers: React.FC = () => {
  const [suppliers, setSuppliers] = useState<any[]>([]);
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
  const [activeTab, setActiveTab] = useState<'invoices' | 'payments' | 'debitNotes' | 'journalLines'>('invoices');

  const load = () => { api.get('/suppliers').then(r => setSuppliers(r.data)).catch(() => {}).finally(() => setLoading(false)); };
  useEffect(load, []);

  const openEdit = (s: any) => { setEditing(s); setForm({ name: s.name, email: s.email || '', phone: s.phone || '', address: s.address || '', openingBalance: s.openingBalance }); setModal(true); };

  const openLedger = async (s: any) => {
    setLedgerModal(true);
    setLedger(null);
    setLedgerLoading(true);
    setActiveTab('invoices');
    try {
      const res = await api.get(`/suppliers/${s.id}/ledger`);
      setLedger(res.data);
    } catch { setLedger(null); }
    finally { setLedgerLoading(false); }
  };

  const printLedger = () => {
    if (!ledger) return;
    const sp = ledger.supplier;
    const s = ledger.summary;
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Supplier Ledger - ${sp.name}</title>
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
    <h2>Supplier Ledger Statement</h2>
    <p>${sp.name} (${sp.code}) | Phone: ${sp.phone || '-'} | Email: ${sp.email || '-'}</p>
    <div class="cards">
      <div class="card"><div class="card-label">Total Purchased</div><div class="card-value" style="color:#dc2626">${fmt(s.totalPurchased)}</div></div>
      <div class="card"><div class="card-label">Total Paid</div><div class="card-value" style="color:#16a34a">${fmt(s.totalPaid)}</div></div>
      <div class="card"><div class="card-label">Debit Notes</div><div class="card-value" style="color:#ea580c">${fmt(s.totalDebitNotes)}</div></div>
      <div class="card"><div class="card-label">Outstanding</div><div class="card-value" style="color:${s.outstanding > 0 ? '#dc2626' : '#16a34a'}">${fmt(s.outstanding)}</div></div>
    </div>
    <h3 style="margin:0 0 6px">Purchase Invoices</h3>
    <table><thead><tr><th>Invoice #</th><th>Date</th><th>Due Date</th><th>Total</th><th>Paid</th><th>Due</th><th>Status</th></tr></thead><tbody>
    ${ledger.invoices.map((i: any) => `<tr>
      <td>${i.invoiceNumber}</td><td>${fmtDate(i.date)}</td><td>${i.dueDate ? fmtDate(i.dueDate) : '-'}</td>
      <td>${fmt(i.total)}</td><td style="color:#16a34a">${fmt(i.amountPaid)}</td>
      <td style="color:#dc2626">${fmt(i.total - i.amountPaid)}</td><td>${i.status}</td>
    </tr>`).join('') || `<tr><td colspan="7" style="text-align:center;color:#999">No invoices</td></tr>`}
    </tbody><tfoot><tr><td colspan="3">Total</td><td>${fmt(s.totalPurchased)}</td><td style="color:#16a34a">${fmt(ledger.invoices.reduce((x: number, i: any) => x + i.amountPaid, 0))}</td><td style="color:#dc2626">${fmt(ledger.invoices.reduce((x: number, i: any) => x + (i.total - i.amountPaid), 0))}</td><td></td></tr></tfoot></table>
    <h3 style="margin:0 0 6px">Payments</h3>
    <table><thead><tr><th>Payment #</th><th>Date</th><th>Description</th><th>Reference</th><th>Amount</th></tr></thead><tbody>
    ${ledger.payments.map((p: any) => `<tr><td>${p.paymentNumber}</td><td>${fmtDate(p.date)}</td><td>${p.description || '-'}</td><td>${p.reference || '-'}</td><td style="color:#16a34a">${fmt(p.amount)}</td></tr>`).join('') || `<tr><td colspan="5" style="text-align:center;color:#999">No payments</td></tr>`}
    </tbody></table>
    <h3 style="margin:0 0 6px">Debit Notes</h3>
    <table><thead><tr><th>Debit #</th><th>Date</th><th>Reason</th><th>Status</th><th>Amount</th></tr></thead><tbody>
    ${ledger.debitNotes.map((n: any) => `<tr><td>${n.debitNumber}</td><td>${fmtDate(n.date)}</td><td>${n.reason || '-'}</td><td>${n.status}</td><td style="color:#ea580c">${fmt(n.total)}</td></tr>`).join('') || `<tr><td colspan="5" style="text-align:center;color:#999">No debit notes</td></tr>`}
    </tbody></table>
    <div class="formula">
      Opening: <strong>${fmt(sp.openingBalance)}</strong>
      &nbsp;+&nbsp; Purchased: <strong style="color:#dc2626">${fmt(s.totalPurchased)}</strong>
      &nbsp;−&nbsp; Paid: <strong style="color:#16a34a">${fmt(s.totalPaid)}</strong>
      &nbsp;−&nbsp; Debit Notes: <strong style="color:#ea580c">${fmt(s.totalDebitNotes)}</strong>
      &nbsp;=&nbsp; <strong style="color:${s.outstanding > 0 ? '#dc2626' : '#16a34a'};font-size:14px">Outstanding: ${fmt(s.outstanding)}</strong>
    </div>
    <script>window.onload=()=>window.print()</script></body></html>`;
    const w = window.open('', '_blank');
    if (w) { w.document.write(html); w.document.close(); }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true);
    try {
      if (editing) await api.put(`/suppliers/${editing.id}`, form);
      else await api.post('/suppliers', form);
      setModal(false); load();
    } catch (err: any) { alert(err.response?.data?.message || 'Error'); }
    finally { setSaving(false); }
  };

  const q = search.toLowerCase().trim();
  const filtered = suppliers
    .filter(s =>
      !q ||
      (s.name  || '').toLowerCase().includes(q) ||
      (s.phone || '').toLowerCase().includes(q) ||
      (s.code  || '').toLowerCase().includes(q) ||
      (s.email || '').toLowerCase().includes(q)
    )
    .sort((a, b) => (b.outstanding ?? b.openingBalance ?? 0) - (a.outstanding ?? a.openingBalance ?? 0));
  const fmt = (n: number) => '৳' + Number(n).toLocaleString('en-BD', { minimumFractionDigits: 2 });
  const fmtDate = (d: string) => new Date(d).toLocaleDateString('en-BD');

  if (loading) return <div className="flex justify-center items-center h-64"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-red-600"></div></div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Suppliers</h1>
        <button onClick={() => { setEditing(null); setForm(empty); setModal(true); }} className="flex items-center gap-2 bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 text-sm font-medium">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4"/></svg>
          New Supplier
        </button>
      </div>
      <div className="mb-4 flex items-center gap-3">
        <div className="relative w-full max-w-sm">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z"/>
          </svg>
          <input
            placeholder="নাম, কোড, ফোন বা Email দিয়ে খুঁজুন…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-8 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg>
            </button>
          )}
        </div>
        {search && (
          <span className="text-sm text-gray-500 whitespace-nowrap">
            {filtered.length} জন পাওয়া গেছে
          </span>
        )}
      </div>
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>{['#', 'Code', 'Name', 'Phone', 'Email', 'Opening Bal.', 'Outstanding', 'Status', 'Actions'].map(h => <th key={h} className="text-left px-4 py-3 font-semibold text-gray-600">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {filtered.length === 0 ? <tr><td colSpan={9} className="text-center py-10 text-gray-400">No suppliers found</td></tr>
            : filtered.map((s, idx) => (
              <tr key={s.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 text-gray-400 text-xs">{idx + 1}</td>
                <td className="px-4 py-3 font-medium text-gray-500">{s.code}</td>
                <td className="px-4 py-3 font-medium text-red-600 cursor-pointer hover:underline" onClick={() => openLedger(s)}>{s.name}</td>
                <td className="px-4 py-3 text-gray-600">{s.phone || '-'}</td>
                <td className="px-4 py-3 text-gray-600">{s.email || '-'}</td>
                <td className="px-4 py-3 text-gray-600">{fmt(s.openingBalance)}</td>
                <td className="px-4 py-3 font-semibold">
                  {(() => {
                    const bal = s.outstanding ?? s.openingBalance ?? 0;
                    if (bal > 0) return (
                      <div><span className="text-red-600">{fmt(bal)}</span><div className="text-xs text-red-400">বাকি দিতে হবে</div></div>
                    );
                    if (bal < 0) return (
                      <div><span className="text-emerald-600 font-bold">{fmt(bal)}</span><div className="text-xs text-emerald-500 font-medium">✅ Advance Credit</div></div>
                    );
                    return <span className="text-gray-400">০</span>;
                  })()}
                </td>
                <td className="px-4 py-3"><span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${s.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>{s.isActive ? 'Active' : 'Inactive'}</span></td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1">
                    <button onClick={() => openLedger(s)} title="লেনদেনের ইতিহাস"
                      className="p-1.5 rounded hover:bg-indigo-50 text-gray-400 hover:text-indigo-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
                    </button>
                    <button onClick={() => openEdit(s)} className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600" title="Edit">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                    </button>
                    <button onClick={() => setDeleteId(s.id)} className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600" title="Delete">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="bg-red-50 border-t-2 border-red-200">
            <tr>
              <td colSpan={5} className="px-4 py-3 font-bold text-red-800 text-sm">মোট ({filtered.length}টি Supplier)</td>
              <td className="px-4 py-3 font-bold text-red-700">{fmt(filtered.reduce((s, c) => s + (c.openingBalance || 0), 0))}</td>
              <td className="px-4 py-3 font-bold text-red-600">{fmt(filtered.reduce((s, c) => s + (c.outstanding ?? c.openingBalance ?? 0), 0))}</td>
              <td colSpan={2}></td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Create/Edit Modal */}
      <Modal isOpen={modal} onClose={() => setModal(false)} title={editing ? 'Edit Supplier' : 'New Supplier'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2"><label className="block text-sm font-medium text-gray-700 mb-1">Name *</label>
              <input value={form.name} onChange={e => setForm({...form, name: e.target.value})} required className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" /></div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
              <input value={form.phone} onChange={e => setForm({...form, phone: e.target.value})} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" /></div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
              <input type="email" value={form.email} onChange={e => setForm({...form, email: e.target.value})} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" /></div>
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

      {/* Ledger Modal */}
      <Modal isOpen={ledgerModal} onClose={() => setLedgerModal(false)} title={ledger ? `Supplier Ledger — ${ledger.supplier.name} (${ledger.supplier.code})` : 'Supplier Ledger'} size="xl" headerExtra={ledger ? <button onClick={printLedger} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg border border-gray-200"><svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>Print / PDF</button> : undefined}>
        {ledgerLoading ? (
          <div className="flex justify-center items-center h-40"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-red-600"></div></div>
        ) : ledger ? (
          <div className="space-y-5">
            {/* Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-red-50 rounded-xl p-4 border border-red-100">
                <p className="text-xs text-red-500 font-medium">Total Purchased</p>
                <p className="text-lg font-bold text-red-700 mt-1">{fmt(ledger.summary.totalPurchased)}</p>
                <p className="text-xs text-red-400 mt-0.5">{ledger.invoices.length} invoices</p>
              </div>
              <div className="bg-green-50 rounded-xl p-4 border border-green-100">
                <p className="text-xs text-green-500 font-medium">Total Paid</p>
                <p className="text-lg font-bold text-green-700 mt-1">{fmt(ledger.summary.totalPaid)}</p>
                <p className="text-xs text-green-400 mt-0.5">{ledger.payments.length} payments</p>
              </div>
              <div className="bg-orange-50 rounded-xl p-4 border border-orange-100">
                <p className="text-xs text-orange-500 font-medium">Debit Notes</p>
                <p className="text-lg font-bold text-orange-700 mt-1">{fmt(ledger.summary.totalDebitNotes)}</p>
                <p className="text-xs text-orange-400 mt-0.5">{ledger.debitNotes.length} notes</p>
              </div>
              <div className={`rounded-xl p-4 border ${ledger.summary.outstanding > 0 ? 'bg-red-50 border-red-100' : 'bg-green-50 border-green-100'}`}>
                <p className={`text-xs font-medium ${ledger.summary.outstanding > 0 ? 'text-red-500' : 'text-green-500'}`}>Outstanding</p>
                <p className={`text-lg font-bold mt-1 ${ledger.summary.outstanding > 0 ? 'text-red-700' : 'text-green-700'}`}>{fmt(ledger.summary.outstanding)}</p>
                <p className={`text-xs mt-0.5 ${ledger.summary.outstanding > 0 ? 'text-red-400' : 'text-green-400'}`}>{ledger.summary.outstanding > 0 ? 'Amount due' : 'No dues'}</p>
              </div>
            </div>

            {/* Tabs */}
            <div className="border-b border-gray-200">
              <div className="flex gap-0">
                {([
                  { key: 'invoices', label: `Purchase Invoices (${ledger.invoices.length})` },
                  { key: 'payments', label: `Payments (${ledger.payments.length})` },
                  { key: 'debitNotes', label: `Debit Notes (${ledger.debitNotes.length})` },
                  { key: 'journalLines', label: `Journal Entries (${(ledger.journalLines || []).length})` },
                ] as const).map(tab => (
                  <button key={tab.key} onClick={() => setActiveTab(tab.key)}
                    className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${activeTab === tab.key ? 'border-red-600 text-red-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Tab Content */}
            <div className="overflow-x-auto max-h-72 overflow-y-auto">
              {activeTab === 'invoices' && (
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 sticky top-0">
                    <tr>{['Invoice #', 'Date', 'Due Date', 'Total', 'Paid', 'Due', 'Status'].map(h => <th key={h} className="text-left px-3 py-2 font-semibold text-gray-600 text-xs">{h}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {ledger.invoices.length === 0 ? <tr><td colSpan={7} className="text-center py-8 text-gray-400 text-sm">No invoices found</td></tr>
                    : ledger.invoices.map((inv: any) => (
                      <tr key={inv.id} className="hover:bg-gray-50">
                        <td className="px-3 py-2 font-medium text-red-600">{inv.invoiceNumber}</td>
                        <td className="px-3 py-2 text-gray-600">{fmtDate(inv.date)}</td>
                        <td className="px-3 py-2 text-gray-600">{inv.dueDate ? fmtDate(inv.dueDate) : '-'}</td>
                        <td className="px-3 py-2 font-semibold text-gray-800">{fmt(inv.total)}</td>
                        <td className="px-3 py-2 text-green-600">{fmt(inv.amountPaid)}</td>
                        <td className="px-3 py-2 font-semibold text-red-600">{fmt(inv.total - inv.amountPaid)}</td>
                        <td className="px-3 py-2"><span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS_COLORS[inv.status] || 'bg-gray-100 text-gray-600'}`}>{inv.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                  {ledger.invoices.length > 0 && (
                    <tfoot className="bg-gray-50 border-t border-gray-200">
                      <tr>
                        <td colSpan={3} className="px-3 py-2 text-sm font-semibold text-gray-600">Total</td>
                        <td className="px-3 py-2 font-bold text-gray-800">{fmt(ledger.summary.totalPurchased)}</td>
                        <td className="px-3 py-2 font-bold text-green-600">{fmt(ledger.invoices.reduce((s: number, i: any) => s + i.amountPaid, 0))}</td>
                        <td className="px-3 py-2 font-bold text-red-600">{fmt(ledger.invoices.reduce((s: number, i: any) => s + (i.total - i.amountPaid), 0))}</td>
                        <td></td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              )}

              {activeTab === 'payments' && (
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 sticky top-0">
                    <tr>{['Payment #', 'Date', 'Description', 'Reference', 'Amount'].map(h => <th key={h} className="text-left px-3 py-2 font-semibold text-gray-600 text-xs">{h}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {ledger.payments.length === 0 ? <tr><td colSpan={5} className="text-center py-8 text-gray-400 text-sm">No payments found</td></tr>
                    : ledger.payments.map((p: any) => (
                      <tr key={p.id} className="hover:bg-gray-50">
                        <td className="px-3 py-2 font-medium text-green-600">{p.paymentNumber}</td>
                        <td className="px-3 py-2 text-gray-600">{fmtDate(p.date)}</td>
                        <td className="px-3 py-2 text-gray-500">{p.description || '-'}</td>
                        <td className="px-3 py-2 text-gray-500">{p.reference || '-'}</td>
                        <td className="px-3 py-2 font-semibold text-green-700">{fmt(p.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                  {ledger.payments.length > 0 && (
                    <tfoot className="bg-gray-50 border-t border-gray-200">
                      <tr><td colSpan={4} className="px-3 py-2 text-sm font-semibold text-gray-600">Total Paid</td>
                        <td className="px-3 py-2 font-bold text-green-700">{fmt(ledger.summary.totalPaid)}</td></tr>
                    </tfoot>
                  )}
                </table>
              )}

              {activeTab === 'debitNotes' && (
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 sticky top-0">
                    <tr>{['Debit #', 'Date', 'Reason', 'Status', 'Amount'].map(h => <th key={h} className="text-left px-3 py-2 font-semibold text-gray-600 text-xs">{h}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {ledger.debitNotes.length === 0 ? <tr><td colSpan={5} className="text-center py-8 text-gray-400 text-sm">No debit notes found</td></tr>
                    : ledger.debitNotes.map((dn: any) => (
                      <tr key={dn.id} className="hover:bg-gray-50">
                        <td className="px-3 py-2 font-medium text-orange-600">{dn.debitNumber}</td>
                        <td className="px-3 py-2 text-gray-600">{fmtDate(dn.date)}</td>
                        <td className="px-3 py-2 text-gray-500 max-w-xs truncate">{dn.reason || '-'}</td>
                        <td className="px-3 py-2"><span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS_COLORS[dn.status] || 'bg-gray-100 text-gray-600'}`}>{dn.status}</span></td>
                        <td className="px-3 py-2 font-semibold text-orange-700">{fmt(dn.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                  {ledger.debitNotes.length > 0 && (
                    <tfoot className="bg-gray-50 border-t border-gray-200">
                      <tr><td colSpan={4} className="px-3 py-2 text-sm font-semibold text-gray-600">Total (Approved)</td>
                        <td className="px-3 py-2 font-bold text-orange-700">{fmt(ledger.summary.totalDebitNotes)}</td></tr>
                    </tfoot>
                  )}
                </table>
              )}

              {activeTab === 'journalLines' && (() => {
                const jLines = ledger.journalLines || [];
                const totalDebit  = jLines.reduce((s: number, l: any) => s + l.debit,  0);
                const totalCredit = jLines.reduce((s: number, l: any) => s + l.credit, 0);
                const netEffect   = totalCredit - totalDebit; // AP: credit increases, debit decreases
                return (
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 sticky top-0">
                      <tr>{['Entry #', 'Date', 'Account', 'Description', 'Debit (৳)', 'Credit (৳)', 'Effect'].map(h => <th key={h} className="text-left px-3 py-2 font-semibold text-gray-600 text-xs">{h}</th>)}</tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {jLines.length === 0 ? <tr><td colSpan={7} className="text-center py-8 text-gray-400 text-sm">No journal entries found</td></tr>
                      : jLines.map((l: any) => {
                        const effect = l.credit - l.debit; // AP: credit=increase, debit=decrease
                        return (
                          <tr key={l.id} className="hover:bg-gray-50">
                            <td className="px-3 py-2 font-medium text-orange-600">{l.journal.entryNumber}</td>
                            <td className="px-3 py-2 text-gray-600">{fmtDate(l.journal.date)}</td>
                            <td className="px-3 py-2 text-gray-500 text-xs">{l.account.code} — {l.account.name}</td>
                            <td className="px-3 py-2 text-gray-500 max-w-xs truncate">{l.description || l.journal.description || '-'}</td>
                            <td className="px-3 py-2 font-semibold text-green-600">{l.debit > 0 ? fmt(l.debit) : '-'}</td>
                            <td className="px-3 py-2 font-semibold text-red-500">{l.credit > 0 ? fmt(l.credit) : '-'}</td>
                            <td className="px-3 py-2">
                              <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${effect > 0 ? 'bg-red-100 text-red-700' : effect < 0 ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                                {effect > 0 ? `+${fmt(effect)}` : effect < 0 ? fmt(effect) : '—'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    {jLines.length > 0 && (
                      <tfoot className="bg-gray-50 border-t border-gray-200">
                        <tr>
                          <td colSpan={4} className="px-3 py-2 text-sm font-semibold text-gray-600">Net Journal Effect on Outstanding</td>
                          <td className="px-3 py-2 font-bold text-green-600">{fmt(totalDebit)}</td>
                          <td className="px-3 py-2 font-bold text-red-500">{fmt(totalCredit)}</td>
                          <td className="px-3 py-2 font-bold">
                            <span className={netEffect > 0 ? 'text-red-700' : 'text-green-700'}>
                              {netEffect >= 0 ? `+${fmt(netEffect)}` : fmt(netEffect)}
                            </span>
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                );
              })()}
            </div>

            {/* Balance Summary */}
            <div className="bg-gray-50 rounded-lg p-3 border border-gray-200 text-sm">
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-gray-600">
                <span>Opening: <strong>{fmt(ledger.supplier.openingBalance)}</strong></span>
                <span className="text-red-600">+ Purchased: <strong>{fmt(ledger.summary.totalPurchased)}</strong></span>
                <span className="text-green-600">− Paid: <strong>{fmt(ledger.summary.totalPaid)}</strong></span>
                <span className="text-orange-600">− Debit Notes: <strong>{fmt(ledger.summary.totalDebitNotes)}</strong></span>
                {ledger.summary.journalNet !== 0 && (
                  <span className={ledger.summary.journalNet > 0 ? 'text-red-500' : 'text-green-500'}>
                    {ledger.summary.journalNet > 0 ? '+' : '−'} Journal: <strong>{fmt(Math.abs(ledger.summary.journalNet))}</strong>
                  </span>
                )}
                <span className={`font-bold text-base ${ledger.summary.outstanding > 0 ? 'text-red-600' : 'text-green-600'}`}>
                  = Outstanding: {fmt(ledger.summary.outstanding)}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="text-center py-10 text-gray-400">Failed to load ledger data.</div>
        )}
      </Modal>

      <ConfirmDialog isOpen={deleteId !== null} onClose={() => setDeleteId(null)} onConfirm={() => deleteId && api.delete(`/suppliers/${deleteId}`).then(load)} title="Delete Supplier" message="Are you sure?" />
    </div>
  );
};

export default Suppliers;
