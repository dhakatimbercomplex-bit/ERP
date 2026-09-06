import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Search, Eye, Edit2, Trash2, FileText, X, ChevronDown, ArrowRightCircle } from 'lucide-react';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { openPrint, fmtDate as fmtD, itemsTable, totalsBlock, docHeader } from '../../utils/printDoc';

interface InventoryItem { id: number; name: string; code: string; unit: string; salePrice: number; }
interface Customer { id: number; name: string; phone?: string; }
interface QuoteItem {
  id?: number;
  itemId: number | '';
  itemName?: string;
  description: string;
  quantity: number | '';
  unitPrice: number | '';
  discount: number | '';
  total: number;
}
interface SalesQuote {
  id: number;
  quoteNumber: string;
  date: string;
  expiryDate?: string;
  customerId: number;
  customer: { name: string; phone?: string };
  status: string;
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  notes?: string;
  items: (QuoteItem & { item?: { name: string; unit: string } })[];
}

const STATUS_OPTIONS = ['Draft', 'Sent', 'Accepted', 'Rejected', 'Expired'];

const statusColor: Record<string, string> = {
  Draft:    'bg-gray-100 text-gray-700',
  Sent:     'bg-red-100 text-red-700',
  Accepted: 'bg-green-100 text-green-700',
  Rejected: 'bg-red-100 text-red-700',
  Expired:  'bg-orange-100 text-orange-700',
};

const fmt = (n: number) => n?.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const toDate = (d: string) => d ? new Date(d).toLocaleDateString('en-GB') : '-';

const emptyItem = (): QuoteItem => ({
  itemId: '', description: '', quantity: '', unitPrice: '', discount: '', total: 0,
});

export default function SalesQuotes() {
  const [quotes, setQuotes]       = useState<SalesQuote[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading, setLoading]     = useState(true);
  const [search, setSearch]       = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // modals
  const [showForm, setShowForm]         = useState(false);
  const [showView, setShowView]         = useState(false);
  const [editing, setEditing]           = useState<SalesQuote | null>(null);
  const [viewing, setViewing]           = useState<SalesQuote | null>(null);
  const [deleteId, setDeleteId]         = useState<number | null>(null);
  const [saving, setSaving]             = useState(false);

  // convert
  const [convertTarget, setConvertTarget] = useState<SalesQuote | null>(null);
  const [converting, setConverting]       = useState(false);
  const [convertedOrder, setConvertedOrder] = useState<string>('');

  // form state
  const [formDate, setFormDate]           = useState('');
  const [formExpiry, setFormExpiry]       = useState('');
  const [formCustomer, setFormCustomer]   = useState<number | ''>('');
  const [formStatus, setFormStatus]       = useState('Draft');
  const [formTax, setFormTax]             = useState<number | ''>(0);
  const [formDiscount, setFormDiscount]   = useState<number | ''>(0);
  const [formNotes, setFormNotes]         = useState('');
  const [formNumber, setFormNumber]       = useState('');
  const [formItems, setFormItems]         = useState<QuoteItem[]>([emptyItem()]);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const [qRes, cRes, iRes] = await Promise.all([
        api.get('/sales-quotes'),
        api.get('/customers'),
        api.get('/inventory'),
      ]);
      setQuotes(qRes.data);
      setCustomers(cRes.data.filter((c: any) => c.isActive));
      setInventory(iRes.data.filter((i: any) => i.isActive));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  // ─── line item helpers ───────────────────────────────────────
  const calcItemTotal = (q: number | '', p: number | '', d: number | '') => {
    const qty  = Number(q || 0);
    const price = Number(p || 0);
    const disc  = Number(d || 0);
    return qty * price - disc;
  };

  const updateItem = (idx: number, field: keyof QuoteItem, val: any) => {
    setFormItems(prev => {
      const next = [...prev];
      const row  = { ...next[idx], [field]: val };
      if (field === 'itemId') {
        const inv = inventory.find(i => i.id === Number(val));
        if (inv) { row.unitPrice = inv.salePrice; row.itemName = inv.name; }
      }
      row.total = calcItemTotal(
        field === 'quantity' ? val : row.quantity,
        field === 'unitPrice' ? val : row.unitPrice,
        field === 'discount'  ? val : row.discount,
      );
      next[idx] = row;
      return next;
    });
  };

  const addItem    = () => setFormItems(p => [...p, emptyItem()]);
  const removeItem = (i: number) => setFormItems(p => p.filter((_, idx) => idx !== i));

  const subtotal   = formItems.reduce((s, r) => s + r.total, 0);
  const grandTotal = subtotal + Number(formTax || 0) - Number(formDiscount || 0);

  // ─── open form ───────────────────────────────────────────────
  const openCreate = async () => {
    setEditing(null);
    setFormDate(new Date().toISOString().split('T')[0]);
    setFormExpiry('');
    setFormCustomer('');
    setFormStatus('Draft');
    setFormTax(0);
    setFormDiscount(0);
    setFormNotes('');
    setFormItems([emptyItem()]);
    try { const r = await api.get('/sales-quotes/next-number'); setFormNumber(r.data.number); }
    catch { setFormNumber(''); }
    setShowForm(true);
  };

  const openEdit = (q: SalesQuote) => {
    setEditing(q);
    setFormDate(q.date.split('T')[0]);
    setFormExpiry(q.expiryDate ? q.expiryDate.split('T')[0] : '');
    setFormCustomer(q.customerId);
    setFormStatus(q.status);
    setFormTax(q.tax);
    setFormDiscount(q.discount);
    setFormNotes(q.notes || '');
    setFormNumber(q.quoteNumber);
    setFormItems(q.items.map(it => ({
      id:          it.id,
      itemId:      it.itemId,
      itemName:    it.item?.name,
      description: it.description || '',
      quantity:    it.quantity,
      unitPrice:   it.unitPrice,
      discount:    it.discount,
      total:       it.total,
    })));
    setShowForm(true);
  };

  const openView = (q: SalesQuote) => { setViewing(q); setShowView(true); };

  const printDoc = (quote: SalesQuote) => {
    const statusColors: Record<string, string> = { Draft: '#6b7280', Sent: '#2563eb', Accepted: '#16a34a', Rejected: '#dc2626', Expired: '#d97706' };
    const html = docHeader('Sales Quote', quote.quoteNumber, [
      ['Customer', quote.customer.name],
      ['Date', fmtD(quote.date)],
      ['Expiry Date', quote.expiryDate ? fmtD(quote.expiryDate) : '-'],
      ['Status', quote.status],
    ], quote.status, statusColors[quote.status])
      + itemsTable(quote.items || [])
      + totalsBlock(quote.subtotal, quote.tax, quote.discount, quote.total);
    openPrint(html);
  };

  // ─── convert to Sales Order ──────────────────────────────────
  const doConvertToOrder = async () => {
    if (!convertTarget) return;
    setConverting(true);
    try {
      const q = convertTarget;
      const orderPayload = {
        date:       new Date().toISOString().split('T')[0],
        customerId: q.customerId,
        status:     'CONFIRMED',
        quoteRef:   q.quoteNumber,
        tax:        q.tax,
        discount:   q.discount,
        notes:      q.notes || '',
        items:      q.items.map(it => ({
          itemId:      it.itemId,
          description: it.description || '',
          quantity:    Number(it.quantity),
          unitPrice:   Number(it.unitPrice),
          discount:    Number(it.discount || 0),
          total:       it.total,
        })),
      };
      const orderRes = await api.post('/sales-orders', orderPayload);

      // Update quote status to Accepted
      await api.put(`/sales-quotes/${q.id}`, {
        date:       q.date.split('T')[0],
        expiryDate: q.expiryDate ? q.expiryDate.split('T')[0] : null,
        customerId: q.customerId,
        status:     'Accepted',
        tax:        q.tax,
        discount:   q.discount,
        notes:      q.notes || '',
        items:      q.items.map(it => ({
          itemId:      it.itemId,
          description: it.description || '',
          quantity:    Number(it.quantity),
          unitPrice:   Number(it.unitPrice),
          discount:    Number(it.discount || 0),
          total:       it.total,
        })),
      });

      setConvertTarget(null);
      setConvertedOrder(orderRes.data.orderNumber);
      setShowView(false);
      await load();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Conversion failed');
    } finally { setConverting(false); }
  };

  // ─── save ────────────────────────────────────────────────────
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCustomer) return alert('Please select a customer.');
    if (formItems.some(i => !i.itemId)) return alert('Please select an item for all rows.');
    setSaving(true);
    try {
      const payload = {
        quoteNumber: formNumber || undefined,
        date:       formDate,
        expiryDate: formExpiry || null,
        customerId: formCustomer,
        status:     formStatus,
        tax:        Number(formTax || 0),
        discount:   Number(formDiscount || 0),
        notes:      formNotes,
        items:      formItems.map(i => ({
          itemId:      i.itemId,
          description: i.description,
          quantity:    Number(i.quantity),
          unitPrice:   Number(i.unitPrice),
          discount:    Number(i.discount || 0),
          total:       i.total,
        })),
      };
      if (editing) { await api.put(`/sales-quotes/${editing.id}`, payload); }
      else         { await api.post('/sales-quotes', payload); }
      setShowForm(false);
      await load();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save');
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    await api.delete(`/sales-quotes/${deleteId}`);
    setDeleteId(null);
    await load();
  };

  // ─── filtered list ───────────────────────────────────────────
  const filtered = quotes.filter(q => {
    const matchSearch = !search ||
      q.quoteNumber.toLowerCase().includes(search.toLowerCase()) ||
      q.customer.name.toLowerCase().includes(search.toLowerCase());
    const matchStatus = !statusFilter || q.status === statusFilter;
    return matchSearch && matchStatus;
  });

  // ─── summary cards ───────────────────────────────────────────
  const totalQuotes    = quotes.length;
  const totalValue     = quotes.reduce((s, q) => s + q.total, 0);
  const acceptedCount  = quotes.filter(q => q.status === 'Accepted').length;
  const pendingCount   = quotes.filter(q => q.status === 'Draft' || q.status === 'Sent').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Sales Quotes</h1>
          <p className="text-sm text-gray-500 mt-1">Manage quotations sent to customers</p>
        </div>
        <button
          onClick={openCreate}
          className="flex items-center gap-2 bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 transition-colors"
        >
          <Plus size={18} /> New Quote
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Quotes',    value: totalQuotes,                       sub: 'All time',   color: 'blue'   },
          { label: 'Total Value',     value: `৳ ${fmt(totalValue)}`,            sub: 'All quotes', color: 'purple' },
          { label: 'Accepted',        value: acceptedCount,                     sub: 'Quotes',     color: 'green'  },
          { label: 'Open (Draft/Sent)', value: pendingCount,                    sub: 'Quotes',     color: 'orange' },
        ].map(c => (
          <div key={c.label} className="bg-white rounded-xl border border-gray-200 p-4">
            <p className="text-sm text-gray-500">{c.label}</p>
            <p className={`text-2xl font-bold text-${c.color}-600 mt-1`}>{c.value}</p>
            <p className="text-xs text-gray-400 mt-1">{c.sub}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-gray-200 p-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search by quote number or customer…"
              className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
            />
          </div>
          <div className="relative">
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              className="appearance-none pl-3 pr-8 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
            >
              <option value="">All Statuses</option>
              {STATUS_OPTIONS.map(s => <option key={s}>{s}</option>)}
            </select>
            <ChevronDown size={14} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* Converted success banner */}
      {convertedOrder && (
        <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-green-700 text-sm font-medium">
            <ArrowRightCircle size={18} />
            Sales Order <strong>{convertedOrder}</strong> created successfully! Go to <strong>Sales Orders</strong> page to view it.
          </div>
          <button onClick={() => setConvertedOrder('')} className="text-green-400 hover:text-green-600">
            <X size={16} />
          </button>
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-48">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-red-600" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-gray-400">
            <FileText size={40} className="mb-2 opacity-30" />
            <p className="text-sm">No quotes found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  {['Quote #','Date','Expiry','Customer','Items','Subtotal','Tax','Discount','Total','Status','Actions'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map(q => (
                  <tr key={q.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3 font-medium text-red-600 whitespace-nowrap">{q.quoteNumber}</td>
                    <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{toDate(q.date)}</td>
                    <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{q.expiryDate ? toDate(q.expiryDate) : '-'}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-gray-900">{q.customer.name}</div>
                      {q.customer.phone && <div className="text-xs text-gray-400">{q.customer.phone}</div>}
                    </td>
                    <td className="px-4 py-3 text-center text-gray-600">{q.items.length}</td>
                    <td className="px-4 py-3 text-right text-gray-600 whitespace-nowrap">৳ {fmt(q.subtotal)}</td>
                    <td className="px-4 py-3 text-right text-gray-600 whitespace-nowrap">৳ {fmt(q.tax)}</td>
                    <td className="px-4 py-3 text-right text-gray-600 whitespace-nowrap">৳ {fmt(q.discount)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-gray-900 whitespace-nowrap">৳ {fmt(q.total)}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${statusColor[q.status] || 'bg-gray-100 text-gray-700'}`}>
                        {q.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <button onClick={() => openView(q)}  title="View" className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"><Eye  size={15}/></button>
                        <button onClick={() => openEdit(q)}  title="Edit" className="p-1.5 text-gray-400 hover:text-green-600 hover:bg-green-50 rounded-lg transition-colors"><Edit2 size={15}/></button>
                        <button onClick={() => setDeleteId(q.id)} title="Delete" className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"><Trash2 size={15}/></button>
                        <button onClick={() => printDoc(q)} title="Print/PDF" className="p-1.5 rounded hover:bg-gray-100 text-gray-400 hover:text-gray-600">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
                        </button>
                        {q.status !== 'Accepted' && q.status !== 'Rejected' && (
                          <button
                            onClick={() => setConvertTarget(q)}
                            title="Convert to Sales Order"
                            className="p-1.5 text-gray-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition-colors"
                          >
                            <ArrowRightCircle size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Create / Edit Modal ─────────────────────────────── */}
      <Modal isOpen={showForm} onClose={() => setShowForm(false)} title={editing ? 'Edit Sales Quote' : 'New Sales Quote'} size="xl">
        <form onSubmit={handleSave} className="space-y-5">
          {/* top fields */}
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Quote Number *</label>
              <input required value={formNumber} onChange={e => setFormNumber(e.target.value)}
                placeholder="e.g. SQ-00001"
                className="w-full border border-red-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 font-mono" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Date *</label>
              <input type="date" required value={formDate} onChange={e => setFormDate(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Expiry Date</label>
              <input type="date" value={formExpiry} onChange={e => setFormExpiry(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Customer *</label>
              <select required value={formCustomer} onChange={e => setFormCustomer(Number(e.target.value))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                <option value="">Select customer…</option>
                {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
              <select value={formStatus} onChange={e => setFormStatus(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                {STATUS_OPTIONS.map(s => <option key={s}>{s}</option>)}
              </select>
            </div>
          </div>

          {/* Line Items */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-medium text-gray-700">Line Items</label>
              <button type="button" onClick={addItem}
                className="flex items-center gap-1 text-sm text-red-600 hover:text-red-700">
                <Plus size={14} /> Add Row
              </button>
            </div>
            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    {['Item','Description','Qty','Unit Price','Discount','Total',''].map(h => (
                      <th key={h} className="px-3 py-2 text-left text-xs font-semibold text-gray-500">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {formItems.map((row, idx) => (
                    <tr key={idx}>
                      <td className="px-2 py-1.5 min-w-[140px]">
                        <select value={row.itemId} onChange={e => updateItem(idx, 'itemId', Number(e.target.value))}
                          className="w-full border border-gray-300 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-red-500">
                          <option value="">Select…</option>
                          {inventory.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
                        </select>
                      </td>
                      <td className="px-2 py-1.5 min-w-[120px]">
                        <input value={row.description} onChange={e => updateItem(idx, 'description', e.target.value)}
                          placeholder="Description"
                          className="w-full border border-gray-300 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-red-500" />
                      </td>
                      <td className="px-2 py-1.5 w-20">
                        <input type="number" min="0" step="any" value={row.quantity} onChange={e => updateItem(idx, 'quantity', e.target.value)}
                          className="w-full border border-gray-300 rounded px-2 py-1 text-xs text-right focus:outline-none focus:ring-1 focus:ring-red-500" />
                      </td>
                      <td className="px-2 py-1.5 w-24">
                        <input type="number" min="0" step="any" value={row.unitPrice} onChange={e => updateItem(idx, 'unitPrice', e.target.value)}
                          className="w-full border border-gray-300 rounded px-2 py-1 text-xs text-right focus:outline-none focus:ring-1 focus:ring-red-500" />
                      </td>
                      <td className="px-2 py-1.5 w-20">
                        <input type="number" min="0" step="any" value={row.discount} onChange={e => updateItem(idx, 'discount', e.target.value)}
                          className="w-full border border-gray-300 rounded px-2 py-1 text-xs text-right focus:outline-none focus:ring-1 focus:ring-red-500" />
                      </td>
                      <td className="px-2 py-1.5 w-24 text-right font-medium text-gray-800 pr-3">
                        {fmt(row.total)}
                      </td>
                      <td className="px-2 py-1.5 w-8">
                        {formItems.length > 1 && (
                          <button type="button" onClick={() => removeItem(idx)} className="text-red-400 hover:text-red-600">
                            <X size={14} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Totals + Notes */}
          <div className="grid grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
              <textarea value={formNotes} onChange={e => setFormNotes(e.target.value)} rows={3}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div className="bg-gray-50 rounded-lg p-4 space-y-2 text-sm">
              <div className="flex justify-between text-gray-600">
                <span>Subtotal</span><span className="font-medium">৳ {fmt(subtotal)}</span>
              </div>
              <div className="flex items-center justify-between text-gray-600 gap-2">
                <span>Tax (৳)</span>
                <input type="number" min="0" step="any" value={formTax}
                  onChange={e => setFormTax(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-24 border border-gray-300 rounded px-2 py-1 text-xs text-right focus:outline-none focus:ring-1 focus:ring-red-500" />
              </div>
              <div className="flex items-center justify-between text-gray-600 gap-2">
                <span>Discount (৳)</span>
                <input type="number" min="0" step="any" value={formDiscount}
                  onChange={e => setFormDiscount(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-24 border border-gray-300 rounded px-2 py-1 text-xs text-right focus:outline-none focus:ring-1 focus:ring-red-500" />
              </div>
              <div className="flex justify-between text-base font-bold text-gray-900 border-t border-gray-200 pt-2 mt-2">
                <span>Grand Total</span><span>৳ {fmt(grandTotal)}</span>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowForm(false)}
              className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm">
              Cancel
            </button>
            <button type="submit" disabled={saving}
              className="px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm disabled:opacity-50">
              {saving ? 'Saving…' : editing ? 'Update Quote' : 'Create Quote'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── View Modal ──────────────────────────────────────── */}
      <Modal isOpen={showView} onClose={() => setShowView(false)} title="Quote Details" size="xl"
        headerExtra={viewing && <button onClick={() => printDoc(viewing)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg border border-gray-200"><svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>Print / PDF</button>}>
        {viewing && (
          <div className="space-y-5">
            {/* header info */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-gray-50 rounded-lg p-4 text-sm">
              <div><span className="text-gray-500 block">Quote #</span><span className="font-semibold text-red-600">{viewing.quoteNumber}</span></div>
              <div><span className="text-gray-500 block">Date</span><span className="font-medium">{toDate(viewing.date)}</span></div>
              <div><span className="text-gray-500 block">Expiry</span><span className="font-medium">{viewing.expiryDate ? toDate(viewing.expiryDate) : '-'}</span></div>
              <div>
                <span className="text-gray-500 block">Status</span>
                <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusColor[viewing.status] || 'bg-gray-100 text-gray-700'}`}>{viewing.status}</span>
              </div>
            </div>

            <div className="text-sm">
              <span className="text-gray-500">Customer: </span>
              <span className="font-semibold text-gray-900">{viewing.customer.name}</span>
              {viewing.customer.phone && <span className="text-gray-400 ml-2">({viewing.customer.phone})</span>}
            </div>

            {/* items table */}
            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    {['#','Item','Description','Qty','Unit Price','Discount','Total'].map(h => (
                      <th key={h} className="px-4 py-2 text-left text-xs font-semibold text-gray-500">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {viewing.items.map((it, idx) => (
                    <tr key={idx} className="hover:bg-gray-50">
                      <td className="px-4 py-2 text-gray-400">{idx + 1}</td>
                      <td className="px-4 py-2 font-medium text-gray-900">{it.item?.name}</td>
                      <td className="px-4 py-2 text-gray-500">{it.description || '-'}</td>
                      <td className="px-4 py-2 text-gray-700">{it.quantity} {it.item?.unit}</td>
                      <td className="px-4 py-2 text-right text-gray-700">৳ {fmt(it.unitPrice as number)}</td>
                      <td className="px-4 py-2 text-right text-gray-500">৳ {fmt(it.discount as number)}</td>
                      <td className="px-4 py-2 text-right font-semibold text-gray-900">৳ {fmt(it.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* totals */}
            <div className="flex justify-end">
              <div className="w-60 space-y-1 text-sm">
                <div className="flex justify-between text-gray-600"><span>Subtotal</span><span>৳ {fmt(viewing.subtotal)}</span></div>
                <div className="flex justify-between text-gray-600"><span>Tax</span><span>৳ {fmt(viewing.tax)}</span></div>
                <div className="flex justify-between text-gray-600"><span>Discount</span><span>৳ {fmt(viewing.discount)}</span></div>
                <div className="flex justify-between font-bold text-gray-900 text-base border-t border-gray-200 pt-2">
                  <span>Total</span><span>৳ {fmt(viewing.total)}</span>
                </div>
              </div>
            </div>

            {viewing.notes && (
              <div className="bg-yellow-50 border border-yellow-100 rounded-lg p-3 text-sm text-gray-700">
                <strong>Notes:</strong> {viewing.notes}
              </div>
            )}

            <div className="flex justify-between items-center gap-3 pt-1">
              {/* Convert button */}
              {viewing.status !== 'Accepted' && viewing.status !== 'Rejected' && (
                <button
                  onClick={() => { setConvertTarget(viewing); }}
                  className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 text-sm"
                >
                  <ArrowRightCircle size={15} /> Convert to Sales Order
                </button>
              )}
              {viewing.status === 'Accepted' && (
                <span className="text-sm text-green-600 font-medium flex items-center gap-1">
                  <ArrowRightCircle size={15} /> Already converted to Order
                </span>
              )}
              <div className="flex gap-3 ml-auto">
                <button onClick={() => { setShowView(false); openEdit(viewing); }}
                  className="flex items-center gap-2 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm">
                  <Edit2 size={14} /> Edit
                </button>
                <button onClick={() => setShowView(false)}
                  className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm">
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* ── Convert Confirm ─────────────────────────────────── */}
      <ConfirmDialog
        isOpen={convertTarget !== null}
        onClose={() => setConvertTarget(null)}
        onConfirm={doConvertToOrder}
        title="Convert to Sales Order"
        message={convertTarget ? `Convert quote "${convertTarget.quoteNumber}" for ${convertTarget.customer.name} into a Sales Order? The quote status will be updated to "Accepted".` : ''}
        confirmLabel="Convert to Order"
        confirmColor="purple"
      />

      {/* Converting loader overlay */}
      {converting && (
        <div className="fixed inset-0 bg-black bg-opacity-20 z-50 flex items-center justify-center">
          <div className="bg-white rounded-xl p-6 flex items-center gap-3 shadow-xl">
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-purple-600" />
            <span className="text-gray-700 font-medium">Converting to Sales Order…</span>
          </div>
        </div>
      )}

      {/* ── Delete Confirm ──────────────────────────────────── */}
      <ConfirmDialog
        isOpen={deleteId !== null}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        title="Delete Sales Quote"
        message="Are you sure you want to delete this quote? This action cannot be undone."
      />
    </div>
  );
}
