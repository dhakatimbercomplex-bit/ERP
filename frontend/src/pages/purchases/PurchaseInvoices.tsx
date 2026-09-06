import React, { useEffect, useState, useCallback, useRef } from 'react';
import api, { API_BASE_URL } from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { openPrint, fmtMoney, fmtDate as fmtD, itemsTable, totalsBlock, docHeader } from '../../utils/printDoc';

interface InvoiceItem { itemId: string; description: string; quantity: string; unitPrice: string; discount: string; total: number; }
interface InventoryItem { id: number; name: string; code: string; costPrice: number; unit: string; }
interface Supplier { id: number; name: string; openingBalance: number; }

const STATUS_COLORS: Record<string, string> = {
  DRAFT: 'bg-gray-100 text-gray-600',
  SENT: 'bg-red-100 text-red-700',
  PAID: 'bg-green-100 text-green-700',
  PARTIAL: 'bg-yellow-100 text-yellow-700',
  OVERDUE: 'bg-red-100 text-red-700',
  CANCELLED: 'bg-red-100 text-red-500',
};

const today = new Date().toISOString().split('T')[0];
const emptyItem = (): InvoiceItem => ({ itemId: '', description: '', quantity: '1', unitPrice: '0', discount: '0', total: 0 });
const emptyForm = () => ({ date: today, dueDate: '', supplierId: '', supplierInvoiceNumber: '', tax: '0', discount: '0', notes: '', status: 'DRAFT', amountPaid: '0' });

const PurchaseInvoices: React.FC = () => {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [viewModal, setViewModal] = useState(false);
  const [viewing, setViewing] = useState<any>(null);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const attachInputRef = useRef<HTMLInputElement>(null);
  const formAttachRef = useRef<HTMLInputElement>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingPreview, setPendingPreview] = useState<string | null>(null);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>(emptyForm());
  const [lineItems, setLineItems] = useState<InvoiceItem[]>([emptyItem()]);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');

  const load = useCallback(() => {
    Promise.all([api.get('/purchase-invoices'), api.get('/suppliers'), api.get('/inventory')])
      .then(([inv, sup, items]) => {
        setInvoices(inv.data);
        setSuppliers(sup.data);
        setInventoryItems(items.data.filter((i: any) => i.itemType !== 'Product'));
      }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleAttachmentUpload = async (file: File) => {
    if (!viewing) return;
    setUploadingAttachment(true);
    try {
      const fd = new FormData();
      fd.append('attachment', file);
      const res = await api.post(`/purchase-invoices/${viewing.id}/attachment`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setViewing((prev: any) => ({ ...prev, attachmentName: res.data.attachmentName, attachmentPath: res.data.attachmentPath }));
      load();
    } catch (e: any) {
      alert(e.response?.data?.message || 'Upload failed');
    } finally { setUploadingAttachment(false); }
  };

  const handleAttachmentDelete = async () => {
    if (!viewing || !window.confirm('Attachment মুছে ফেলবেন?')) return;
    await api.delete(`/purchase-invoices/${viewing.id}/attachment`);
    setViewing((prev: any) => ({ ...prev, attachmentName: null, attachmentPath: null }));
    load();
  };

  const calcItemTotal = (item: InvoiceItem) => {
    const qty = Number(item.quantity) || 0;
    const price = Number(item.unitPrice) || 0;
    const disc = Number(item.discount) || 0;
    return (qty * price) - disc;
  };

  const updateLineItem = (index: number, field: keyof InvoiceItem, value: string) => {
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

  const openCreate = () => { setEditing(null); setForm(emptyForm()); setLineItems([emptyItem()]); setPendingFile(null); setPendingPreview(null); setModal(true); };

  const openEdit = (inv: any) => {
    setPendingFile(null); setPendingPreview(null);
    setEditing(inv);
    setForm({
      date: inv.date.split('T')[0],
      dueDate: inv.dueDate ? inv.dueDate.split('T')[0] : '',
      supplierId: String(inv.supplierId),
      supplierInvoiceNumber: inv.supplierInvoiceNumber || '',
      tax: String(inv.tax),
      discount: String(inv.discount),
      notes: inv.notes || '',
      status: inv.status,
      amountPaid: String(inv.amountPaid),
    });
    setLineItems(inv.items.map((i: any) => ({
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
      if (editing) {
        await api.put(`/purchase-invoices/${editing.id}`, payload);
        setModal(false);
        load();
      } else {
        const res = await api.post('/purchase-invoices', payload);
        // Upload pending attachment if any
        if (pendingFile) {
          const fd = new FormData();
          fd.append('attachment', pendingFile);
          await api.post(`/purchase-invoices/${res.data.id}/attachment`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
        }
        setModal(false);
        setPendingFile(null); setPendingPreview(null);
        const full = await api.get(`/purchase-invoices/${res.data.id}`);
        setViewing(full.data);
        setViewModal(true);
        load();
      }
    } catch (err: any) { alert(err.response?.data?.message || 'Error saving invoice'); }
    finally { setSaving(false); }
  };

  const fmt = (n: number) => '৳' + Number(n).toLocaleString('en-BD', { minimumFractionDigits: 2 });
  const fmtDate = (d: string) => new Date(d).toLocaleDateString('en-BD');

  const printDoc = (inv: any) => {
    const statusColors: Record<string, string> = { PAID: '#16a34a', PARTIAL: '#d97706', SENT: '#2563eb', DRAFT: '#6b7280' };
    const html = docHeader('Purchase Invoice', inv.invoiceNumber, [
      ['Supplier', inv.supplier?.name || ''],
      ['Date', fmtD(inv.date)],
      ['Due Date', inv.dueDate ? fmtD(inv.dueDate) : '-'],
      ['Supplier Ref', inv.supplierInvoiceNumber || '-'],
    ], inv.status, statusColors[inv.status])
      + itemsTable(inv.items || [])
      + totalsBlock(inv.subtotal, inv.tax, inv.discount, inv.total, undefined,
          `<div style="display:flex;justify-content:space-between;font-size:13px;color:#16a34a;margin-top:4px"><span>Amount Paid</span><span>${fmtMoney(inv.amountPaid)}</span></div>` +
          `<div style="display:flex;justify-content:space-between;font-size:13px;color:#dc2626;font-weight:600;margin-top:4px"><span>Balance Due</span><span>${fmtMoney(inv.total - inv.amountPaid)}</span></div>`
        );
    openPrint(html);
  };

  const filtered = invoices.filter(inv =>
    inv.invoiceNumber.includes(search) ||
    inv.supplier?.name?.toLowerCase().includes(search.toLowerCase()) ||
    (inv.supplierInvoiceNumber || '').includes(search)
  );

  if (loading) return <div className="flex justify-center items-center h-64"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-red-600"></div></div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Purchase Invoices</h1>
        <button onClick={openCreate} className="flex items-center gap-2 bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 text-sm font-medium">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
          New Invoice
        </button>
      </div>

      <div className="mb-4">
        <input placeholder="Search by invoice # or supplier..." value={search} onChange={e => setSearch(e.target.value)}
          className="w-full max-w-sm px-4 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
      </div>

      {/* Summary Cards */}
      {(() => {
        const invoiceOutstanding = invoices.filter(i => i.status !== 'PAID' && i.status !== 'CANCELLED').reduce((s, i) => s + (i.total - i.amountPaid), 0);
        const openingBalanceTotal = suppliers.reduce((s, sup) => s + (sup.openingBalance || 0), 0);
        const totalPayable = invoiceOutstanding + openingBalanceTotal;
        return (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-3">
              {[
                { label: 'Total Purchases', value: invoices.reduce((s, i) => s + i.total, 0), color: 'text-orange-600' },
                { label: 'Paid', value: invoices.reduce((s, i) => s + i.amountPaid, 0), color: 'text-green-600' },
                { label: 'Invoice Outstanding', value: invoiceOutstanding, color: 'text-red-600' },
                { label: 'Invoices', value: invoices.length, color: 'text-gray-800', isCount: true },
              ].map(card => (
                <div key={card.label} className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
                  <p className="text-xs text-gray-500">{card.label}</p>
                  <p className={`text-xl font-bold ${card.color}`}>{(card as any).isCount ? card.value : fmt(card.value as number)}</p>
                </div>
              ))}
            </div>
            {/* Payable breakdown */}
            <div className="bg-red-50 border border-red-200 rounded-xl px-5 py-3 mb-4 flex flex-wrap items-center gap-x-8 gap-y-2">
              <div>
                <p className="text-xs text-red-400 font-medium">Invoice Outstanding</p>
                <p className="text-base font-bold text-red-700">{fmt(invoiceOutstanding)}</p>
              </div>
              <div className="text-red-300 text-xl font-light">+</div>
              <div>
                <p className="text-xs text-red-400 font-medium">Supplier Opening Balance</p>
                <p className="text-base font-bold text-red-700">{fmt(openingBalanceTotal)}</p>
              </div>
              <div className="text-red-300 text-xl font-light">=</div>
              <div className="ml-auto">
                <p className="text-xs text-red-500 font-semibold uppercase tracking-wide">মোট প্রদেয় (Total Payable)</p>
                <p className="text-2xl font-bold text-red-700">{fmt(totalPayable)}</p>
              </div>
            </div>
          </>
        );
      })()}

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              {['Invoice #', 'Supplier Ref', 'Date', 'Due Date', 'Supplier', 'Items', 'Total', 'Paid', 'Due', 'Status', 'Actions'].map(h =>
                <th key={h} className="text-left px-4 py-3 font-semibold text-gray-600 whitespace-nowrap">{h}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {filtered.length === 0 ? (
              <tr><td colSpan={11} className="text-center py-12 text-gray-400">No purchase invoices found.</td></tr>
            ) : filtered.map(inv => (
              <tr key={inv.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-medium text-red-600">{inv.invoiceNumber}</td>
                <td className="px-4 py-3 text-gray-500">{inv.supplierInvoiceNumber || '-'}</td>
                <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{fmtDate(inv.date)}</td>
                <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{inv.dueDate ? fmtDate(inv.dueDate) : '-'}</td>
                <td className="px-4 py-3 text-gray-800 font-medium">{inv.supplier?.name}</td>
                <td className="px-4 py-3 text-gray-500">{inv.items?.length || 0} items</td>
                <td className="px-4 py-3 font-semibold text-gray-800">{fmt(inv.total)}</td>
                <td className="px-4 py-3 text-green-600">{fmt(inv.amountPaid)}</td>
                <td className="px-4 py-3 text-red-600 font-medium">{fmt(inv.total - inv.amountPaid)}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS_COLORS[inv.status] || 'bg-gray-100 text-gray-600'}`}>
                    {inv.status}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-1">
                    <button onClick={() => { setViewing(inv); setViewModal(true); }} className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                    </button>
                    <button onClick={() => openEdit(inv)} className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                    </button>
                    <button onClick={() => setDeleteId(inv.id)} className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                    </button>
                    <button onClick={() => printDoc(inv)} className="p-1.5 rounded hover:bg-green-50 text-gray-400 hover:text-green-600" title="Print/PDF">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
                    </button>
                    <button
                      title={inv.attachmentPath ? 'Attachment আছে' : 'Image Attach করুন'}
                      onClick={async () => {
                        const full = await api.get(`/purchase-invoices/${inv.id}`);
                        setViewing(full.data);
                        setViewModal(true);
                        setTimeout(() => attachInputRef.current?.click(), 400);
                      }}
                      className={`p-1.5 rounded hover:bg-orange-50 ${inv.attachmentPath ? 'text-orange-500' : 'text-gray-400 hover:text-orange-500'}`}>
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" /></svg>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Create/Edit Modal */}
      <Modal isOpen={modal} onClose={() => setModal(false)} title={editing ? `Edit Invoice - ${editing.invoiceNumber}` : 'New Purchase Invoice'} size="xl">
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Date *</label>
              <input type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Due Date</label>
              <input type="date" value={form.dueDate} onChange={e => setForm({ ...form, dueDate: e.target.value })}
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
              <label className="block text-sm font-medium text-gray-700 mb-1">Supplier Invoice #</label>
              <input value={form.supplierInvoiceNumber} onChange={e => setForm({ ...form, supplierInvoiceNumber: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
              <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                {['DRAFT', 'SENT', 'PAID', 'PARTIAL', 'OVERDUE', 'CANCELLED'].map(s => <option key={s}>{s}</option>)}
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
              <div className="flex justify-between text-base font-bold border-t border-gray-200 pt-2"><span>Grand Total</span><span className="text-orange-600">৳{grandTotal.toLocaleString('en-BD', { minimumFractionDigits: 2 })}</span></div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-500">Amount Paid (৳)</span>
                <input type="number" min="0" step="0.01" value={form.amountPaid} onChange={e => setForm({ ...form, amountPaid: e.target.value })}
                  className="w-28 px-2 py-1 border border-gray-300 rounded text-xs text-right focus:outline-none focus:ring-1 focus:ring-red-500" />
              </div>
              <div className="flex justify-between text-sm font-semibold text-red-600"><span>Balance Due</span><span>৳{Math.max(0, grandTotal - (Number(form.amountPaid) || 0)).toLocaleString('en-BD', { minimumFractionDigits: 2 })}</span></div>
            </div>
          </div>

          {/* Attachment in form */}
          <div className="border border-dashed border-gray-200 rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-medium text-gray-700 flex items-center gap-1.5">
                <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" /></svg>
                Invoice Image / Attachment <span className="text-xs text-gray-400 font-normal">(optional)</span>
              </p>
              {pendingFile && (
                <button type="button" onClick={() => { setPendingFile(null); setPendingPreview(null); }}
                  className="text-xs text-red-500 hover:text-red-700">✕ Remove</button>
              )}
            </div>
            <input ref={formAttachRef} type="file" accept="image/*,application/pdf" className="hidden"
              onChange={e => {
                const f = e.target.files?.[0];
                if (!f) return;
                setPendingFile(f);
                if (f.type.startsWith('image/')) {
                  const reader = new FileReader();
                  reader.onload = ev => setPendingPreview(ev.target?.result as string);
                  reader.readAsDataURL(f);
                } else {
                  setPendingPreview(null);
                }
              }} />
            {pendingFile ? (
              <div className="relative">
                {pendingPreview ? (
                  <img src={pendingPreview} alt="preview" className="w-full max-h-40 object-contain rounded-lg border border-gray-200 bg-gray-50" />
                ) : (
                  <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                    <span className="text-2xl">📄</span>
                    <div><p className="text-sm font-medium text-gray-700">{pendingFile.name}</p><p className="text-xs text-gray-400">PDF</p></div>
                  </div>
                )}
                <p className="text-xs text-gray-400 mt-1 text-center">{pendingFile.name}</p>
              </div>
            ) : (
              <div onClick={() => formAttachRef.current?.click()}
                className="cursor-pointer flex items-center justify-center gap-3 py-4 rounded-lg hover:bg-gray-50 transition-colors">
                <svg className="w-6 h-6 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                <span className="text-sm text-gray-400">Click করুন বা image drag করুন — JPG, PNG, PDF</span>
              </div>
            )}
          </div>

          <div className="flex gap-3 justify-end pt-2 border-t border-gray-100">
            <button type="button" onClick={() => setModal(false)} className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 font-medium">
              {saving ? 'Saving...' : editing ? 'Update Invoice' : 'Create Invoice'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Modal */}
      <Modal isOpen={viewModal} onClose={() => setViewModal(false)} title={`Invoice - ${viewing?.invoiceNumber}`} size="lg"
        headerExtra={viewing && <button onClick={() => printDoc(viewing)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg border border-gray-200"><svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>Print / PDF</button>}>
        {viewing && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div><span className="text-gray-500">Supplier:</span><span className="font-medium ml-2">{viewing.supplier?.name}</span></div>
              <div><span className="text-gray-500">Date:</span><span className="ml-2">{fmtDate(viewing.date)}</span></div>
              <div><span className="text-gray-500">Supplier Ref:</span><span className="ml-2">{viewing.supplierInvoiceNumber || '-'}</span></div>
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
              <div className="flex justify-between font-bold text-base border-t pt-2"><span>Total</span><span className="text-orange-600">{fmt(viewing.total)}</span></div>
              <div className="flex justify-between text-green-600"><span>Amount Paid</span><span>{fmt(viewing.amountPaid)}</span></div>
              <div className="flex justify-between font-semibold text-red-600"><span>Balance Due</span><span>{fmt(viewing.total - viewing.amountPaid)}</span></div>
            </div>
            {viewing.notes && <p className="text-sm text-gray-500 border-t pt-3"><span className="font-medium">Notes:</span> {viewing.notes}</p>}

            {/* Attachment Section */}
            <div className="border-t pt-4">
              <div className="flex items-center justify-between mb-3">
                <p className="text-sm font-semibold text-gray-700">📎 Invoice Image / Attachment</p>
                {!viewing.attachmentPath && (
                  <button
                    onClick={() => attachInputRef.current?.click()}
                    disabled={uploadingAttachment}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50">
                    {uploadingAttachment ? 'Uploading…' : '+ Image যোগ করুন'}
                  </button>
                )}
                <input ref={attachInputRef} type="file" accept="image/*,application/pdf" className="hidden"
                  onChange={e => e.target.files?.[0] && handleAttachmentUpload(e.target.files[0])} />
              </div>

              {viewing.attachmentPath ? (
                <div className="relative group">
                  {viewing.attachmentPath.match(/\.(jpg|jpeg|png|gif|webp)$/i) ? (
                    <div className="relative">
                      <img
                        src={`${API_BASE_URL}${viewing.attachmentPath}`}
                        alt={viewing.attachmentName}
                        className="w-full max-h-72 object-contain rounded-xl border border-gray-200 cursor-zoom-in bg-gray-50"
                        onClick={() => setLightbox(`${API_BASE_URL}${viewing.attachmentPath}`)}
                      />
                      <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={() => window.open(`${API_BASE_URL}${viewing.attachmentPath}`, '_blank')}
                          className="px-2 py-1 bg-white text-xs text-gray-700 rounded-lg shadow border border-gray-200 hover:bg-gray-50">
                          🔍 বড় দেখুন
                        </button>
                        <button
                          onClick={() => attachInputRef.current?.click()}
                          className="px-2 py-1 bg-white text-xs text-red-600 rounded-lg shadow border border-gray-200 hover:bg-red-50">
                          🔄 Change
                        </button>
                        <button
                          onClick={handleAttachmentDelete}
                          className="px-2 py-1 bg-white text-xs text-red-500 rounded-lg shadow border border-gray-200 hover:bg-red-50">
                          🗑 Delete
                        </button>
                      </div>
                      <p className="text-xs text-gray-400 mt-1 text-center">{viewing.attachmentName}</p>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl border border-gray-200">
                      <span className="text-2xl">📄</span>
                      <div className="flex-1">
                        <p className="text-sm font-medium text-gray-800">{viewing.attachmentName}</p>
                        <p className="text-xs text-gray-400">PDF Document</p>
                      </div>
                      <div className="flex gap-1">
                        <button onClick={() => window.open(`${API_BASE_URL}${viewing.attachmentPath}`, '_blank')}
                          className="px-2 py-1 text-xs text-red-600 border border-red-200 rounded-lg hover:bg-red-50">Open</button>
                        <button onClick={handleAttachmentDelete}
                          className="px-2 py-1 text-xs text-red-500 border border-red-200 rounded-lg hover:bg-red-50">Delete</button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div
                  onClick={() => attachInputRef.current?.click()}
                  className="border-2 border-dashed border-gray-200 rounded-xl p-6 text-center cursor-pointer hover:border-red-300 hover:bg-red-50 transition-colors">
                  <p className="text-2xl mb-1">🖼️</p>
                  <p className="text-sm text-gray-400">Click করুন বা image drag করুন</p>
                  <p className="text-xs text-gray-300 mt-1">JPG, PNG, PDF — max 10MB</p>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Lightbox */}
      {lightbox && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[100] p-4"
          onClick={() => setLightbox(null)}>
          <img src={lightbox} alt="Invoice" className="max-w-full max-h-full object-contain rounded-xl shadow-2xl" />
          <button className="absolute top-4 right-4 text-white text-2xl hover:text-gray-300" onClick={() => setLightbox(null)}>✕</button>
        </div>
      )}

      <ConfirmDialog isOpen={deleteId !== null} onClose={() => setDeleteId(null)}
        onConfirm={() => deleteId && api.delete(`/purchase-invoices/${deleteId}`).then(load)}
        title="Delete Invoice" message="This will reverse inventory stock. Are you sure?" />
    </div>
  );
};

export default PurchaseInvoices;
