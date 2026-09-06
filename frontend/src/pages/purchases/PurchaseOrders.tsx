import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { openPrint, fmtMoney, fmtDate as fmtD, itemsTable, totalsBlock, docHeader } from '../../utils/printDoc';

interface OrderItem { itemId: string; description: string; quantity: string; unitPrice: string; discount: string; total: number; }
interface InventoryItem { id: number; name: string; code: string; costPrice: number; unit: string; }
interface Supplier { id: number; name: string; }

const STATUS_COLORS: Record<string, string> = {
  DRAFT: 'bg-gray-100 text-gray-600',
  CONFIRMED: 'bg-red-100 text-red-700',
  DELIVERED: 'bg-green-100 text-green-700',
  CANCELLED: 'bg-red-100 text-red-500',
};

const today = new Date().toISOString().split('T')[0];
const emptyItem = (): OrderItem => ({ itemId: '', description: '', quantity: '1', unitPrice: '0', discount: '0', total: 0 });
const emptyForm = () => ({ date: today, expectedDate: '', supplierId: '', tax: '0', discount: '0', notes: '', status: 'DRAFT' });

const PurchaseOrders: React.FC = () => {
  const navigate = useNavigate();
  const [orders, setOrders] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [viewModal, setViewModal] = useState(false);
  const [viewing, setViewing] = useState<any>(null);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>(emptyForm());
  const [lineItems, setLineItems] = useState<OrderItem[]>([emptyItem()]);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');

  // Convert to Purchase Invoice
  const [convertTarget,    setConvertTarget]    = useState<any>(null);
  const [converting,       setConverting]       = useState(false);
  const [convertedInvNo,   setConvertedInvNo]   = useState('');

  const load = useCallback(() => {
    Promise.all([api.get('/purchase-orders'), api.get('/suppliers'), api.get('/inventory')])
      .then(([ord, sup, items]) => {
        setOrders(ord.data);
        setSuppliers(sup.data);
        setInventoryItems(items.data);
      }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const calcItemTotal = (item: OrderItem) => {
    const qty = Number(item.quantity) || 0;
    const price = Number(item.unitPrice) || 0;
    const disc = Number(item.discount) || 0;
    return (qty * price) - disc;
  };

  const updateLineItem = (index: number, field: keyof OrderItem, value: string) => {
    setLineItems(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      if (field === 'itemId') {
        const found = inventoryItems.find(i => i.id === Number(value));
        if (found) updated[index].unitPrice = String(found.costPrice);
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

  const openEdit = (ord: any) => {
    setEditing(ord);
    setForm({
      date: ord.date.split('T')[0],
      expectedDate: ord.expectedDate ? ord.expectedDate.split('T')[0] : '',
      supplierId: String(ord.supplierId),
      tax: String(ord.tax),
      discount: String(ord.discount),
      notes: ord.notes || '',
      status: ord.status,
    });
    setLineItems(ord.items.map((i: any) => ({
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
      const payload = { ...form, items: lineItems.map(i => ({ ...i, total: calcItemTotal(i) })) };
      if (editing) await api.put(`/purchase-orders/${editing.id}`, payload);
      else await api.post('/purchase-orders', payload);
      setModal(false);
      load();
    } catch (err: any) { alert(err.response?.data?.message || 'Error saving purchase order'); }
    finally { setSaving(false); }
  };

  const fmt = (n: number) => '৳' + Number(n).toLocaleString('en-BD', { minimumFractionDigits: 2 });
  const fmtDate = (d: string) => new Date(d).toLocaleDateString('en-BD');

  const printDoc = (order: any) => {
    const statusColors: Record<string, string> = { DRAFT: '#6b7280', CONFIRMED: '#2563eb', DELIVERED: '#16a34a', CANCELLED: '#dc2626' };
    const html = docHeader('Purchase Order', order.orderNumber, [
      ['Supplier', order.supplier?.name || ''],
      ['Date', fmtD(order.date)],
      ['Expected Delivery', order.expectedDate ? fmtD(order.expectedDate) : '-'],
      ['Status', order.status],
    ], order.status, statusColors[order.status])
      + itemsTable(order.items || [])
      + totalsBlock(order.subtotal, order.tax, order.discount, order.total);
    openPrint(html);
  };

  // Convert Purchase Order → Purchase Invoice
  const doConvertToInvoice = async () => {
    if (!convertTarget) return;
    setConverting(true);
    try {
      const o = convertTarget;
      const today2 = new Date().toISOString().split('T')[0];
      const dueDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      const payload = {
        date:       today2,
        dueDate:    dueDate,
        supplierId: o.supplierId,
        status:     'DRAFT',
        tax:        o.tax,
        discount:   o.discount,
        notes:      o.notes || '',
        items:      o.items.map((it: any) => ({
          itemId:      it.itemId,
          description: it.description || '',
          quantity:    Number(it.quantity),
          unitPrice:   Number(it.unitPrice),
          discount:    Number(it.discount || 0),
          total:       Number(it.total),
        })),
      };
      const res = await api.post('/purchase-invoices', payload);
      // Mark order as DELIVERED
      await api.put(`/purchase-orders/${o.id}`, {
        date:        o.date.split('T')[0],
        supplierId:  o.supplierId,
        status:      'DELIVERED',
        tax:         o.tax,
        discount:    o.discount,
        notes:       o.notes || '',
        items:       o.items.map((it: any) => ({
          itemId:      it.itemId,
          description: it.description || '',
          quantity:    Number(it.quantity),
          unitPrice:   Number(it.unitPrice),
          discount:    Number(it.discount || 0),
          total:       Number(it.total),
        })),
      });
      setConvertTarget(null);
      setViewModal(false);
      setConvertedInvNo(res.data.invoiceNumber);
      load();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Invoice তৈরি করা যায়নি');
    } finally { setConverting(false); }
  };

  const filtered = orders.filter(ord =>
    ord.orderNumber.includes(search) ||
    ord.supplier?.name?.toLowerCase().includes(search.toLowerCase())
  );

  if (loading) return <div className="flex justify-center items-center h-64"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-red-600"></div></div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Purchase Orders</h1>
        <button onClick={openCreate} className="flex items-center gap-2 bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 text-sm font-medium">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
          New Order
        </button>
      </div>

      {/* Invoice created banner */}
      {convertedInvNo && (
        <div className="mb-4 bg-orange-50 border border-orange-200 rounded-xl px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-orange-700 text-sm font-medium">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
            Purchase Invoice <strong>{convertedInvNo}</strong> তৈরি হয়েছে! &nbsp;
            <button onClick={() => navigate('/purchase-invoices')} className="underline hover:text-orange-900">
              Purchase Invoices পেজে দেখুন →
            </button>
          </div>
          <button onClick={() => setConvertedInvNo('')} className="text-orange-400 hover:text-orange-600">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </div>
      )}

      <div className="mb-4">
        <input placeholder="Search by order # or supplier..." value={search} onChange={e => setSearch(e.target.value)}
          className="w-full max-w-sm px-4 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[
          { label: 'Total Orders', value: orders.reduce((s, o) => s + o.total, 0), color: 'text-red-600' },
          { label: 'Draft', value: orders.filter(o => o.status === 'DRAFT').length, color: 'text-gray-600', isCount: true },
          { label: 'Confirmed', value: orders.filter(o => o.status === 'CONFIRMED').length, color: 'text-red-600', isCount: true },
          { label: 'Delivered', value: orders.filter(o => o.status === 'DELIVERED').length, color: 'text-green-600', isCount: true },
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
              {['Order #', 'Date', 'Expected Date', 'Supplier', 'Items', 'Total', 'Status', 'Actions'].map(h =>
                <th key={h} className="text-left px-4 py-3 font-semibold text-gray-600 whitespace-nowrap">{h}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {filtered.length === 0 ? (
              <tr><td colSpan={8} className="text-center py-12 text-gray-400">No purchase orders found.</td></tr>
            ) : filtered.map(ord => (
              <tr key={ord.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-medium text-red-600">{ord.orderNumber}</td>
                <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{fmtDate(ord.date)}</td>
                <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{ord.expectedDate ? fmtDate(ord.expectedDate) : '-'}</td>
                <td className="px-4 py-3 text-gray-800 font-medium">{ord.supplier?.name}</td>
                <td className="px-4 py-3 text-gray-500">{ord.items?.length || 0} items</td>
                <td className="px-4 py-3 font-semibold text-gray-800">{fmt(ord.total)}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS_COLORS[ord.status] || 'bg-gray-100 text-gray-600'}`}>
                    {ord.status}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-1">
                    <button onClick={() => { setViewing(ord); setViewModal(true); }} className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                    </button>
                    <button onClick={() => openEdit(ord)} className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                    </button>
                    <button onClick={() => setDeleteId(ord.id)} className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                    </button>
                    <button onClick={() => printDoc(ord)} className="p-1.5 rounded hover:bg-green-50 text-gray-400 hover:text-green-600" title="Print/PDF">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
                    </button>
                    {ord.status !== 'DELIVERED' && ord.status !== 'CANCELLED' && (
                      <button onClick={() => setConvertTarget(ord)} title="Purchase Invoice তৈরি করুন"
                        className="p-1.5 rounded hover:bg-orange-50 text-gray-400 hover:text-orange-600">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"/></svg>
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Create/Edit Modal */}
      <Modal isOpen={modal} onClose={() => setModal(false)} title={editing ? `Edit Order - ${editing.orderNumber}` : 'New Purchase Order'} size="xl">
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Date *</label>
              <input type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Expected Date</label>
              <input type="date" value={form.expectedDate} onChange={e => setForm({ ...form, expectedDate: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Supplier *</label>
              <select value={form.supplierId} onChange={e => setForm({ ...form, supplierId: e.target.value })} required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                <option value="">Select supplier...</option>
                {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
              <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                {['DRAFT', 'CONFIRMED', 'DELIVERED', 'CANCELLED'].map(s => <option key={s}>{s}</option>)}
              </select>
            </div>
          </div>

          {/* Line Items */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-semibold text-gray-700">Items</label>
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
              <div className="flex justify-between text-base font-bold border-t border-gray-200 pt-2"><span>Grand Total</span><span className="text-red-600">৳{grandTotal.toLocaleString('en-BD', { minimumFractionDigits: 2 })}</span></div>
            </div>
          </div>

          <div className="flex gap-3 justify-end pt-2 border-t border-gray-100">
            <button type="button" onClick={() => setModal(false)} className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 font-medium">
              {saving ? 'Saving...' : editing ? 'Update Order' : 'Create Order'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Modal */}
      <Modal isOpen={viewModal} onClose={() => setViewModal(false)} title={`Purchase Order - ${viewing?.orderNumber}`} size="lg"
        headerExtra={viewing && <button onClick={() => printDoc(viewing)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg border border-gray-200"><svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>Print / PDF</button>}>
        {viewing && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div><span className="text-gray-500">Supplier:</span><span className="font-medium ml-2">{viewing.supplier?.name}</span></div>
              <div><span className="text-gray-500">Date:</span><span className="ml-2">{fmtDate(viewing.date)}</span></div>
              <div><span className="text-gray-500">Expected Date:</span><span className="ml-2">{viewing.expectedDate ? fmtDate(viewing.expectedDate) : '-'}</span></div>
              <div><span className="text-gray-500">Status:</span>
                <span className={`ml-2 px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS_COLORS[viewing.status]}`}>{viewing.status}</span>
              </div>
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
              <div className="flex justify-between font-bold text-base border-t pt-2"><span>Total</span><span className="text-red-600">{fmt(viewing.total)}</span></div>
            </div>
            {viewing.notes && <p className="text-sm text-gray-500 border-t pt-3"><span className="font-medium">Notes:</span> {viewing.notes}</p>}
            <div className="flex justify-between items-center gap-3 flex-wrap border-t pt-3 mt-2">
              {viewing.status !== 'DELIVERED' && viewing.status !== 'CANCELLED' && (
                <button onClick={() => setConvertTarget(viewing)}
                  className="flex items-center gap-2 px-4 py-2 bg-orange-500 text-white rounded-lg hover:bg-orange-600 text-sm font-medium">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"/></svg>
                  Purchase Invoice তৈরি করুন
                </button>
              )}
              <div className="flex gap-2 ml-auto">
                <button onClick={() => { setViewModal(false); openEdit(viewing); }}
                  className="flex items-center gap-1.5 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm">
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                  Edit
                </button>
                <button onClick={() => setViewModal(false)} className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm">Close</button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog isOpen={deleteId !== null} onClose={() => setDeleteId(null)}
        onConfirm={() => deleteId && api.delete(`/purchase-orders/${deleteId}`).then(() => { setDeleteId(null); load(); })}
        title="Delete Purchase Order" message="Are you sure you want to delete this purchase order?" />

      {/* Convert to Purchase Invoice confirm */}
      <ConfirmDialog
        isOpen={convertTarget !== null}
        onClose={() => setConvertTarget(null)}
        onConfirm={doConvertToInvoice}
        title="Purchase Invoice তৈরি করুন"
        message={convertTarget
          ? `"${convertTarget.orderNumber}" (${convertTarget.supplier?.name}) — এই order থেকে Purchase Invoice তৈরি করবেন? Order-এর status "DELIVERED" হয়ে যাবে।`
          : ''}
        confirmLabel="Invoice তৈরি করুন"
        confirmColor="orange"
      />

      {/* Converting overlay */}
      {converting && (
        <div className="fixed inset-0 bg-black bg-opacity-20 z-50 flex items-center justify-center">
          <div className="bg-white rounded-xl p-6 flex items-center gap-3 shadow-xl">
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-orange-500" />
            <span className="text-gray-700 font-medium">Purchase Invoice তৈরি হচ্ছে…</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default PurchaseOrders;
