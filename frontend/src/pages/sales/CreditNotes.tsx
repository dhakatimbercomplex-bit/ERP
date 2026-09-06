import React, { useEffect, useState, useCallback } from 'react';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { openPrint, fmtMoney, fmtDate as fmtD, itemsTable, totalsBlock, docHeader } from '../../utils/printDoc';

interface NoteItem { itemId: string; description: string; quantity: string; unitPrice: string; discount: string; total: number; }
interface InventoryItem { id: number; name: string; code: string; salePrice: number; unit: string; }
interface Customer { id: number; name: string; }
interface SalesInvoice { id: number; invoiceNumber: string; }

const STATUS_COLORS: Record<string, string> = {
  Draft: 'bg-gray-100 text-gray-600',
  Approved: 'bg-green-100 text-green-700',
  Cancelled: 'bg-red-100 text-red-500',
};

const today = new Date().toISOString().split('T')[0];
const emptyItem = (): NoteItem => ({ itemId: '', description: '', quantity: '1', unitPrice: '0', discount: '0', total: 0 });
const emptyForm = () => ({ date: today, customerId: '', invoiceId: '', reason: '', tax: '0', discount: '0', notes: '', status: 'Draft' });

const CreditNotes: React.FC = () => {
  const [notes, setNotes] = useState<any[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [salesInvoices, setSalesInvoices] = useState<SalesInvoice[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [viewModal, setViewModal] = useState(false);
  const [viewing, setViewing] = useState<any>(null);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>(emptyForm());
  const [lineItems, setLineItems] = useState<NoteItem[]>([emptyItem()]);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');

  const load = useCallback(() => {
    Promise.all([
      api.get('/credit-notes'),
      api.get('/customers'),
      api.get('/sales-invoices'),
      api.get('/inventory'),
    ]).then(([cn, cust, inv, items]) => {
      setNotes(cn.data);
      setCustomers(cust.data);
      setSalesInvoices(inv.data);
      setInventoryItems(items.data);
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const calcItemTotal = (item: NoteItem) => {
    const qty = Number(item.quantity) || 0;
    const price = Number(item.unitPrice) || 0;
    const disc = Number(item.discount) || 0;
    return (qty * price) - disc;
  };

  const updateLineItem = (index: number, field: keyof NoteItem, value: string) => {
    setLineItems(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      if (field === 'itemId') {
        const found = inventoryItems.find(i => i.id === Number(value));
        if (found) updated[index].unitPrice = String(found.salePrice);
      }
      updated[index].total = calcItemTotal({ ...updated[index], [field]: value });
      return updated;
    });
  };

  const subtotal = lineItems.reduce((s, i) => s + (i.total || 0), 0);
  const taxAmt = Number(form.tax) || 0;
  const discAmt = Number(form.discount) || 0;
  const grandTotal = subtotal + taxAmt - discAmt;

  const openCreate = () => { setEditing(null); setForm(emptyForm()); setLineItems([emptyItem()]); setModal(true); };

  const openEdit = (note: any) => {
    setEditing(note);
    setForm({
      date: note.date.split('T')[0],
      customerId: String(note.customerId),
      invoiceId: note.invoiceId ? String(note.invoiceId) : '',
      reason: note.reason || '',
      tax: String(note.tax),
      discount: String(note.discount),
      notes: note.notes || '',
      status: note.status,
    });
    setLineItems(note.items.map((i: any) => ({
      itemId: String(i.itemId),
      description: i.description || '',
      quantity: String(i.quantity),
      unitPrice: String(i.unitPrice),
      discount: String(i.discount),
      total: i.total,
    })));
    setModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lineItems.some(i => !i.itemId)) { alert('Please select item for all rows'); return; }
    setSaving(true);
    try {
      const payload = {
        ...form,
        invoiceId: form.invoiceId || null,
        items: lineItems.map(i => ({ ...i, total: calcItemTotal(i) })),
      };
      if (editing) await api.put(`/credit-notes/${editing.id}`, payload);
      else await api.post('/credit-notes', payload);
      setModal(false);
      load();
    } catch (err: any) { alert(err.response?.data?.message || 'Error saving credit note'); }
    finally { setSaving(false); }
  };

  const fmt = (n: number) => '৳' + Number(n).toLocaleString('en-BD', { minimumFractionDigits: 2 });
  const fmtDate = (d: string) => new Date(d).toLocaleDateString('en-BD');

  const printDoc = (note: any) => {
    const statusColors: Record<string, string> = { Draft: '#6b7280', Approved: '#16a34a', Cancelled: '#dc2626' };
    const html = docHeader('Credit Note', note.creditNumber, [
      ['Customer', note.customer?.name || ''],
      ['Date', fmtD(note.date)],
      ['Invoice Ref', note.invoice?.invoiceNumber || '-'],
      ['Status', note.status],
      ['Reason', note.reason || '-'],
    ], note.status, statusColors[note.status])
      + itemsTable(note.items || [])
      + totalsBlock(note.subtotal, note.tax, note.discount, note.total);
    openPrint(html);
  };

  const filtered = notes.filter(n =>
    n.creditNumber.includes(search) ||
    n.customer?.name?.toLowerCase().includes(search.toLowerCase()) ||
    (n.reason || '').toLowerCase().includes(search.toLowerCase())
  );

  if (loading) return <div className="flex justify-center items-center h-64"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-red-600"></div></div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Credit Notes</h1>
        <button onClick={openCreate} className="flex items-center gap-2 bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 text-sm font-medium">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
          New Credit Note
        </button>
      </div>

      <div className="mb-4">
        <input placeholder="Search by credit note # or customer..." value={search} onChange={e => setSearch(e.target.value)}
          className="w-full max-w-sm px-4 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[
          { label: 'Total Credit', value: notes.reduce((s, n) => s + n.total, 0), color: 'text-green-600' },
          { label: 'Draft', value: notes.filter(n => n.status === 'Draft').length, color: 'text-gray-600', isCount: true },
          { label: 'Approved', value: notes.filter(n => n.status === 'Approved').length, color: 'text-green-600', isCount: true },
          { label: 'Total Notes', value: notes.length, color: 'text-red-600', isCount: true },
        ].map(card => (
          <div key={card.label} className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
            <p className="text-xs text-gray-500">{card.label}</p>
            <p className={`text-xl font-bold ${card.color}`}>{card.isCount ? card.value : fmt(card.value as number)}</p>
          </div>
        ))}
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              {['Credit #', 'Date', 'Customer', 'Invoice Ref', 'Reason', 'Items', 'Total', 'Status', 'Actions'].map(h =>
                <th key={h} className="text-left px-4 py-3 font-semibold text-gray-600 whitespace-nowrap">{h}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {filtered.length === 0 ? (
              <tr><td colSpan={9} className="text-center py-12 text-gray-400">No credit notes found.</td></tr>
            ) : filtered.map(note => (
              <tr key={note.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-medium text-green-600">{note.creditNumber}</td>
                <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{fmtDate(note.date)}</td>
                <td className="px-4 py-3 text-gray-800 font-medium">{note.customer?.name}</td>
                <td className="px-4 py-3 text-gray-500">{note.invoice?.invoiceNumber || '-'}</td>
                <td className="px-4 py-3 text-gray-500 max-w-xs truncate">{note.reason || '-'}</td>
                <td className="px-4 py-3 text-gray-500">{note.items?.length || 0} items</td>
                <td className="px-4 py-3 font-semibold text-gray-800">{fmt(note.total)}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS_COLORS[note.status] || 'bg-gray-100 text-gray-600'}`}>
                    {note.status}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-1">
                    <button onClick={() => { setViewing(note); setViewModal(true); }} className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                    </button>
                    <button onClick={() => openEdit(note)} className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                    </button>
                    <button onClick={() => setDeleteId(note.id)} className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                    </button>
                    <button onClick={() => printDoc(note)} className="p-1.5 rounded hover:bg-green-50 text-gray-400 hover:text-green-600" title="Print/PDF">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Create/Edit Modal */}
      <Modal isOpen={modal} onClose={() => setModal(false)} title={editing ? `Edit Credit Note - ${editing.creditNumber}` : 'New Credit Note'} size="xl">
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Date *</label>
              <input type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Customer *</label>
              <select value={form.customerId} onChange={e => setForm({ ...form, customerId: e.target.value })} required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                <option value="">Select customer...</option>
                {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Invoice Ref (optional)</label>
              <select value={form.invoiceId} onChange={e => setForm({ ...form, invoiceId: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                <option value="">None</option>
                {salesInvoices.map(inv => <option key={inv.id} value={inv.id}>{inv.invoiceNumber}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
              <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                {['Draft', 'Approved', 'Cancelled'].map(s => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div className="lg:col-span-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">Reason for Return</label>
              <input value={form.reason} onChange={e => setForm({ ...form, reason: e.target.value })} placeholder="e.g. Defective goods, wrong item..."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
          </div>

          {/* Line Items */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-semibold text-gray-700">Returned Items</label>
              <button type="button" onClick={() => setLineItems(p => [...p, emptyItem()])}
                className="flex items-center gap-1 text-xs text-red-600 hover:text-red-700 font-medium">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                Add Row
              </button>
            </div>
            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    {['Item *', 'Description', 'Qty *', 'Unit Price', 'Discount', 'Total', ''].map(h =>
                      <th key={h} className="text-left px-3 py-2 text-xs font-semibold text-gray-600">{h}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {lineItems.map((item, idx) => (
                    <tr key={idx}>
                      <td className="px-2 py-2">
                        <select value={item.itemId} onChange={e => updateLineItem(idx, 'itemId', e.target.value)}
                          className="w-40 px-2 py-1.5 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-red-500">
                          <option value="">Select...</option>
                          {inventoryItems.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
                        </select>
                      </td>
                      <td className="px-2 py-2">
                        <input value={item.description} onChange={e => updateLineItem(idx, 'description', e.target.value)} placeholder="Optional"
                          className="w-28 px-2 py-1.5 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-red-500" />
                      </td>
                      <td className="px-2 py-2">
                        <input type="number" min="0" step="0.01" value={item.quantity} onChange={e => updateLineItem(idx, 'quantity', e.target.value)}
                          className="w-16 px-2 py-1.5 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-red-500 text-right" />
                      </td>
                      <td className="px-2 py-2">
                        <input type="number" min="0" step="0.01" value={item.unitPrice} onChange={e => updateLineItem(idx, 'unitPrice', e.target.value)}
                          className="w-24 px-2 py-1.5 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-red-500 text-right" />
                      </td>
                      <td className="px-2 py-2">
                        <input type="number" min="0" step="0.01" value={item.discount} onChange={e => updateLineItem(idx, 'discount', e.target.value)}
                          className="w-20 px-2 py-1.5 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-red-500 text-right" />
                      </td>
                      <td className="px-2 py-2 text-right font-semibold text-gray-700 whitespace-nowrap">
                        ৳{calcItemTotal(item).toLocaleString('en-BD', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-2 py-2">
                        {lineItems.length > 1 && (
                          <button type="button" onClick={() => setLineItems(p => p.filter((_, i) => i !== idx))} className="text-red-400 hover:text-red-600">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Totals */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
              <textarea value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} rows={3}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-sm"><span className="text-gray-500">Subtotal</span><span className="font-medium">৳{subtotal.toLocaleString('en-BD', { minimumFractionDigits: 2 })}</span></div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-500">Tax (৳)</span>
                <input type="number" min="0" step="0.01" value={form.tax} onChange={e => setForm({ ...form, tax: e.target.value })}
                  className="w-28 px-2 py-1 border border-gray-300 rounded text-xs text-right focus:outline-none focus:ring-1 focus:ring-red-500" />
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-500">Discount (৳)</span>
                <input type="number" min="0" step="0.01" value={form.discount} onChange={e => setForm({ ...form, discount: e.target.value })}
                  className="w-28 px-2 py-1 border border-gray-300 rounded text-xs text-right focus:outline-none focus:ring-1 focus:ring-red-500" />
              </div>
              <div className="flex justify-between text-base font-bold border-t border-gray-200 pt-2"><span>Credit Total</span><span className="text-green-600">৳{grandTotal.toLocaleString('en-BD', { minimumFractionDigits: 2 })}</span></div>
            </div>
          </div>

          <div className="flex gap-3 justify-end pt-2 border-t border-gray-100">
            <button type="button" onClick={() => setModal(false)} className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 font-medium">
              {saving ? 'Saving...' : editing ? 'Update Credit Note' : 'Create Credit Note'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Modal */}
      <Modal isOpen={viewModal} onClose={() => setViewModal(false)} title={`Credit Note - ${viewing?.creditNumber}`} size="lg"
        headerExtra={viewing && <button onClick={() => printDoc(viewing)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg border border-gray-200"><svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>Print / PDF</button>}>
        {viewing && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div><span className="text-gray-500">Customer:</span><span className="font-medium ml-2">{viewing.customer?.name}</span></div>
              <div><span className="text-gray-500">Date:</span><span className="ml-2">{fmtDate(viewing.date)}</span></div>
              <div><span className="text-gray-500">Invoice Ref:</span><span className="ml-2">{viewing.invoice?.invoiceNumber || '-'}</span></div>
              <div><span className="text-gray-500">Status:</span>
                <span className={`ml-2 px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS_COLORS[viewing.status] || 'bg-gray-100 text-gray-600'}`}>{viewing.status}</span>
              </div>
              {viewing.reason && <div className="col-span-2"><span className="text-gray-500">Reason:</span><span className="ml-2">{viewing.reason}</span></div>}
            </div>
            <table className="w-full text-sm border border-gray-100 rounded-lg overflow-hidden">
              <thead className="bg-gray-50">
                <tr>{['Item', 'Qty', 'Unit Price', 'Discount', 'Total'].map(h => <th key={h} className="text-left px-3 py-2 font-semibold text-gray-600">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {viewing.items?.map((item: any, i: number) => (
                  <tr key={i}>
                    <td className="px-3 py-2">{item.item?.name}</td>
                    <td className="px-3 py-2">{item.quantity} {item.item?.unit}</td>
                    <td className="px-3 py-2">{fmt(item.unitPrice)}</td>
                    <td className="px-3 py-2">{fmt(item.discount)}</td>
                    <td className="px-3 py-2 font-semibold">{fmt(item.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="border-t border-gray-100 pt-3 space-y-1 text-sm">
              <div className="flex justify-between"><span className="text-gray-500">Subtotal</span><span>{fmt(viewing.subtotal)}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Tax</span><span>{fmt(viewing.tax)}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Discount</span><span>-{fmt(viewing.discount)}</span></div>
              <div className="flex justify-between font-bold text-base border-t pt-2"><span>Credit Total</span><span className="text-green-600">{fmt(viewing.total)}</span></div>
            </div>
            {viewing.notes && <p className="text-sm text-gray-500 border-t pt-3"><span className="font-medium">Notes:</span> {viewing.notes}</p>}
          </div>
        )}
      </Modal>

      <ConfirmDialog isOpen={deleteId !== null} onClose={() => setDeleteId(null)}
        onConfirm={() => deleteId && api.delete(`/credit-notes/${deleteId}`).then(() => { setDeleteId(null); load(); })}
        title="Delete Credit Note" message="This will reverse inventory stock changes. Are you sure?" />
    </div>
  );
};

export default CreditNotes;
