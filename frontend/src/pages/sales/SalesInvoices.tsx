import React, { useEffect, useState, useCallback } from 'react';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { openPrint, fmtMoney, fmtDate as fmtD, itemsTable, totalsBlock } from '../../utils/printDoc';

interface InvoiceItem { itemId: string; description: string; quantity: string; unitPrice: string; discount: string; total: number; }
interface InventoryItem { id: number; name: string; code: string; salePrice: number; unit: string; }
interface Customer { id: number; name: string; openingBalance: number; }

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
const emptyForm = () => ({ invoiceNumber: '', date: today, dueDate: '', customerId: '', tax: '0', discount: '0', notes: '', status: 'DRAFT', amountPaid: '0' });

const SalesInvoices: React.FC = () => {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [viewModal, setViewModal] = useState(false);
  const [viewing, setViewing] = useState<any>(null);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>(emptyForm());
  const [lineItems, setLineItems] = useState<InvoiceItem[]>([emptyItem()]);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [paymentTarget, setPaymentTarget] = useState<any>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentSaving, setPaymentSaving] = useState(false);

  const load = useCallback(() => {
    Promise.all([api.get('/sales-invoices'), api.get('/customers'), api.get('/inventory')])
      .then(([inv, cust, items]) => {
        setInvoices(inv.data);
        setCustomers(cust.data);
        setInventoryItems(items.data.filter((i: any) => i.itemType === 'Product'));
      }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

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

  const openCreate = async () => {
    setEditing(null);
    const f = emptyForm();
    try { const r = await api.get('/sales-invoices/next-number'); f.invoiceNumber = r.data.number; } catch {}
    setForm(f);
    setLineItems([emptyItem()]);
    setModal(true);
  };

  const openEdit = (inv: any) => {
    setEditing(inv);
    setForm({
      invoiceNumber: inv.invoiceNumber,
      date: inv.date.split('T')[0],
      dueDate: inv.dueDate ? inv.dueDate.split('T')[0] : '',
      customerId: String(inv.customerId),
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
      const payload = {
        ...form,
        items: lineItems.map(i => ({ ...i, total: calcItemTotal(i) })),
      };
      if (editing) await api.put(`/sales-invoices/${editing.id}`, payload);
      else await api.post('/sales-invoices', payload);
      setModal(false);
      load();
    } catch (err: any) { alert(err.response?.data?.message || 'Error saving invoice'); }
    finally { setSaving(false); }
  };

  const openPayment = (inv: any) => {
    setPaymentTarget(inv);
    setPaymentAmount('');
  };

  const handleReceivePayment = async () => {
    if (!paymentTarget) return;
    const amt = Number(paymentAmount);
    if (!amt || amt <= 0) { alert('Valid amount দিন'); return; }
    setPaymentSaving(true);
    try {
      const newPaid = (paymentTarget.amountPaid || 0) + amt;
      const newStatus = newPaid >= paymentTarget.total ? 'PAID' : 'PARTIAL';
      await api.put(`/sales-invoices/${paymentTarget.id}`, {
        date: paymentTarget.date.split('T')[0],
        dueDate: paymentTarget.dueDate ? paymentTarget.dueDate.split('T')[0] : '',
        customerId: paymentTarget.customerId,
        tax: paymentTarget.tax,
        discount: paymentTarget.discount,
        notes: paymentTarget.notes || '',
        status: newStatus,
        amountPaid: newPaid,
        items: paymentTarget.items.map((i: any) => ({
          itemId: i.itemId, description: i.description || '',
          quantity: i.quantity, unitPrice: i.unitPrice,
          discount: i.discount, total: i.total,
        })),
      });
      setPaymentTarget(null);
      setPaymentAmount('');
      // refresh viewing if open
      if (viewing?.id === paymentTarget.id) {
        setViewing((prev: any) => prev ? { ...prev, amountPaid: newPaid, status: newStatus } : prev);
      }
      load();
    } catch (err: any) { alert(err.response?.data?.message || 'Error saving payment'); }
    finally { setPaymentSaving(false); }
  };

  const fmt = (n: number) => '৳' + Number(n).toLocaleString('en-BD', { minimumFractionDigits: 2 });
  const fmtDate = (d: string) => new Date(d).toLocaleDateString('en-BD');

  const printInvoice = async (inv: any) => {
    let company = { name: 'DHAKA TIMBER COMPLEX', address: '', phone: '' };
    try { const r = await api.get('/settings'); company = { name: r.data.name || 'DHAKA TIMBER COMPLEX', address: r.data.address || '', phone: r.data.phone || '' }; } catch {}
    const statusColors: Record<string,string> = { PAID:'#16a34a', PARTIAL:'#d97706', SENT:'#2563eb', DRAFT:'#6b7280', OVERDUE:'#dc2626', CANCELLED:'#dc2626' };
    const sc = statusColors[inv.status] || '#374151';
    const html = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:24px;padding-bottom:16px;border-bottom:3px solid #dc2626">
        <div>
          <div style="font-size:22px;font-weight:bold;color:#dc2626">${company.name}</div>
          ${company.address ? `<div style="font-size:11px;color:#6b7280;margin-top:3px">${company.address}</div>` : ''}
          ${company.phone ? `<div style="font-size:11px;color:#6b7280">Phone: ${company.phone}</div>` : ''}
        </div>
        <div style="text-align:right">
          <div style="font-size:26px;font-weight:bold;color:#374151;letter-spacing:3px">INVOICE</div>
          <div style="font-size:15px;font-weight:bold;color:#dc2626">${inv.invoiceNumber}</div>
          <div style="display:inline-block;margin-top:4px;padding:2px 10px;border-radius:20px;font-size:11px;font-weight:700;border:1px solid ${sc};color:${sc}">${inv.status}</div>
        </div>
      </div>
      <div style="display:flex;justify-content:space-between;margin-bottom:20px">
        <div>
          <div style="font-size:10px;color:#6b7280;font-weight:700;text-transform:uppercase;letter-spacing:1px;margin-bottom:5px">Bill To</div>
          <div style="font-size:14px;font-weight:bold;color:#111">${inv.customer?.name || '-'}</div>
          ${inv.customer?.address ? `<div style="font-size:11px;color:#6b7280;margin-top:3px">${inv.customer.address}</div>` : ''}
          ${inv.customer?.phone ? `<div style="font-size:11px;color:#6b7280">Phone: ${inv.customer.phone}</div>` : ''}
          ${inv.customer?.email ? `<div style="font-size:11px;color:#6b7280">${inv.customer.email}</div>` : ''}
        </div>
        <div style="text-align:right;font-size:12px">
          <div style="color:#6b7280">Invoice Date: <strong style="color:#111">${fmtD(inv.date)}</strong></div>
          <div style="color:#6b7280;margin-top:4px">Due Date: <strong style="color:#111">${inv.dueDate ? fmtD(inv.dueDate) : '-'}</strong></div>
        </div>
      </div>
    `
    + itemsTable(inv.items || [])
    + totalsBlock(inv.subtotal, inv.tax, inv.discount, inv.total, 'Grand Total',
        `<div class="paid-row"><span>Amount Paid</span><span>${fmtMoney(inv.amountPaid)}</span></div>`)
    + `<div class="due-row" style="width:300px;margin-left:auto"><span>Balance Due</span><span>${fmtMoney(inv.total - inv.amountPaid)}</span></div>`
    + (inv.notes ? `<div class="notes"><strong>Notes:</strong> ${inv.notes}</div>` : '')
    + `<div class="footer">Thank you for your business! — ${company.name}</div>`;
    openPrint(html);
  };

  const filtered = invoices.filter(inv =>
    inv.invoiceNumber.includes(search) ||
    inv.customer?.name?.toLowerCase().includes(search.toLowerCase())
  );

  if (loading) return <div className="flex justify-center items-center h-64"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-red-600"></div></div>;

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Sales Invoices</h1>
        <button onClick={openCreate} className="flex items-center gap-2 bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 text-sm font-medium">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
          New Invoice
        </button>
      </div>

      {/* Search */}
      <div className="mb-4">
        <input placeholder="Search by invoice # or customer..." value={search} onChange={e => setSearch(e.target.value)}
          className="w-full max-w-sm px-4 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
      </div>

      {/* Summary Cards */}
      {(() => {
        const invoiceOutstanding = invoices.filter(i => i.status !== 'PAID' && i.status !== 'CANCELLED').reduce((s, i) => s + (i.total - i.amountPaid), 0);
        const openingBalanceTotal = customers.reduce((s, c) => s + (c.openingBalance || 0), 0);
        const totalReceivable = invoiceOutstanding + openingBalanceTotal;
        return (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-3">
              {[
                { label: 'Total Sales', value: invoices.reduce((s, i) => s + i.total, 0), color: 'text-red-600' },
                { label: 'Paid', value: invoices.reduce((s, i) => s + i.amountPaid, 0), color: 'text-green-600' },
                { label: 'Invoice Outstanding', value: invoiceOutstanding, color: 'text-orange-600' },
                { label: 'Invoices', value: invoices.length, color: 'text-gray-800', isCount: true },
              ].map(card => (
                <div key={card.label} className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
                  <p className="text-xs text-gray-500">{card.label}</p>
                  <p className={`text-xl font-bold ${card.color}`}>{(card as any).isCount ? card.value : fmt(card.value as number)}</p>
                </div>
              ))}
            </div>
            {/* Receivable breakdown */}
            <div className="bg-purple-50 border border-purple-200 rounded-xl px-5 py-3 mb-4 flex flex-wrap items-center gap-x-8 gap-y-2">
              <div>
                <p className="text-xs text-purple-400 font-medium">Invoice Outstanding</p>
                <p className="text-base font-bold text-purple-700">{fmt(invoiceOutstanding)}</p>
              </div>
              <div className="text-purple-300 text-xl font-light">+</div>
              <div>
                <p className="text-xs text-purple-400 font-medium">Customer Opening Balance</p>
                <p className="text-base font-bold text-purple-700">{fmt(openingBalanceTotal)}</p>
              </div>
              <div className="text-purple-300 text-xl font-light">=</div>
              <div className="ml-auto">
                <p className="text-xs text-purple-500 font-semibold uppercase tracking-wide">মোট প্রাপ্য (Total Receivable)</p>
                <p className="text-2xl font-bold text-purple-700">{fmt(totalReceivable)}</p>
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
              {['Invoice #', 'Date', 'Due Date', 'Customer', 'Items', 'Total', 'Paid', 'Due', 'Status', 'Actions'].map(h =>
                <th key={h} className="text-left px-4 py-3 font-semibold text-gray-600 whitespace-nowrap">{h}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {filtered.length === 0 ? (
              <tr><td colSpan={10} className="text-center py-12 text-gray-400">No invoices found. Create your first invoice!</td></tr>
            ) : filtered.map(inv => (
              <tr key={inv.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-medium text-red-600">{inv.invoiceNumber}</td>
                <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{fmtDate(inv.date)}</td>
                <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{inv.dueDate ? fmtDate(inv.dueDate) : '-'}</td>
                <td className="px-4 py-3 text-gray-800 font-medium">{inv.customer?.name}</td>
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
                    <button onClick={() => { setViewing(inv); setViewModal(true); }} className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600" title="View">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                    </button>
                    <button onClick={() => printInvoice(inv)} className="p-1.5 rounded hover:bg-green-50 text-gray-400 hover:text-green-600" title="Print/PDF">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
                    </button>
                    {inv.status !== 'PAID' && inv.status !== 'CANCELLED' && (
                      <button onClick={() => openPayment(inv)} className="p-1.5 rounded hover:bg-emerald-50 text-gray-400 hover:text-emerald-600" title="Receive Payment">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                      </button>
                    )}
                    <button onClick={() => openEdit(inv)} className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                    </button>
                    <button onClick={() => setDeleteId(inv.id)} className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Create / Edit Modal */}
      <Modal isOpen={modal} onClose={() => setModal(false)} title={editing ? `Edit Invoice - ${editing.invoiceNumber}` : 'New Sales Invoice'} size="xl">
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Header Fields */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Invoice Number *</label>
              <input required value={form.invoiceNumber} onChange={e => setForm({ ...form, invoiceNumber: e.target.value })}
                placeholder="e.g. SI-00001"
                className="w-full px-3 py-2 border border-red-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 font-mono" />
            </div>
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
              <label className="block text-sm font-medium text-gray-700 mb-1">Customer *</label>
              <select value={form.customerId} onChange={e => setForm({ ...form, customerId: e.target.value })} required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                <option value="">Select customer...</option>
                {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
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
                          <button type="button" onClick={() => setLineItems(p => p.filter((_, i) => i !== idx))}
                            className="text-red-400 hover:text-red-600">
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

          {/* Totals & Footer */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
              <textarea value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} rows={3}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Subtotal</span>
                <span className="font-medium">৳{subtotal.toLocaleString('en-BD', { minimumFractionDigits: 2 })}</span>
              </div>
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
              <div className="flex justify-between text-base font-bold border-t border-gray-200 pt-2">
                <span>Grand Total</span>
                <span className="text-red-600">৳{grandTotal.toLocaleString('en-BD', { minimumFractionDigits: 2 })}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-500">Amount Paid (৳)</span>
                <input type="number" min="0" step="0.01" value={form.amountPaid} onChange={e => setForm({ ...form, amountPaid: e.target.value })}
                  className="w-28 px-2 py-1 border border-gray-300 rounded text-xs text-right focus:outline-none focus:ring-1 focus:ring-red-500" />
              </div>
              <div className="flex justify-between text-sm font-semibold text-red-600">
                <span>Balance Due</span>
                <span>৳{Math.max(0, grandTotal - (Number(form.amountPaid) || 0)).toLocaleString('en-BD', { minimumFractionDigits: 2 })}</span>
              </div>
            </div>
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
        headerExtra={viewing && (
          <div className="flex gap-2">
            {viewing?.status !== 'PAID' && viewing?.status !== 'CANCELLED' && (
              <button onClick={() => openPayment(viewing)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg border border-emerald-200">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                Payment নিন
              </button>
            )}
            <button onClick={() => { setViewModal(false); openEdit(viewing); }} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-red-50 hover:bg-red-100 text-red-700 rounded-lg border border-red-200">
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
              Edit
            </button>
            <button onClick={() => printInvoice(viewing)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg border border-gray-200">
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
              Print / PDF
            </button>
          </div>
        )}>
        {viewing && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div><span className="text-gray-500">Customer:</span> <span className="font-medium ml-2">{viewing.customer?.name}</span></div>
              <div><span className="text-gray-500">Date:</span> <span className="ml-2">{fmtDate(viewing.date)}</span></div>
              <div><span className="text-gray-500">Due Date:</span> <span className="ml-2">{viewing.dueDate ? fmtDate(viewing.dueDate) : '-'}</span></div>
              <div><span className="text-gray-500">Status:</span>
                <span className={`ml-2 px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS_COLORS[viewing.status]}`}>{viewing.status}</span>
              </div>
              {viewing.order?.orderNumber && (
                <div><span className="text-gray-500">Order Ref:</span> <span className="font-medium text-red-600 ml-2">{viewing.order.orderNumber}</span></div>
              )}
              {viewing.order?.quoteRef && (
                <div><span className="text-gray-500">Quote Ref:</span> <span className="font-medium text-purple-600 ml-2">{viewing.order.quoteRef}</span></div>
              )}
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
              <div className="flex justify-between text-green-600"><span>Amount Paid</span><span>{fmt(viewing.amountPaid)}</span></div>
              <div className="flex justify-between font-semibold text-red-600"><span>Balance Due</span><span>{fmt(viewing.total - viewing.amountPaid)}</span></div>
            </div>
            {viewing.notes && <p className="text-sm text-gray-500 border-t pt-3"><span className="font-medium">Notes:</span> {viewing.notes}</p>}
          </div>
        )}
      </Modal>

      <ConfirmDialog isOpen={deleteId !== null} onClose={() => setDeleteId(null)}
        onConfirm={() => deleteId && api.delete(`/sales-invoices/${deleteId}`).then(load)}
        title="Delete Invoice" message="This will restore inventory stock. Are you sure?" />

      {/* Receive Payment Modal */}
      <Modal isOpen={!!paymentTarget} onClose={() => setPaymentTarget(null)} title="Payment গ্রহণ করুন" size="sm">
        {paymentTarget && (
          <div className="space-y-4">
            <div className="bg-gray-50 rounded-lg p-3 text-sm space-y-1">
              <div className="flex justify-between"><span className="text-gray-500">Invoice</span><span className="font-medium">{paymentTarget.invoiceNumber}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Customer</span><span className="font-medium">{paymentTarget.customer?.name}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">মোট বিল</span><span className="font-semibold text-gray-800">{fmt(paymentTarget.total)}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">আগে নেওয়া</span><span className="font-medium text-green-600">{fmt(paymentTarget.amountPaid)}</span></div>
              <div className="flex justify-between border-t pt-1 mt-1"><span className="font-semibold text-red-600">বাকি আছে</span><span className="font-bold text-red-600">{fmt(paymentTarget.total - paymentTarget.amountPaid)}</span></div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">এখন কত টাকা পেলেন? *</label>
              <input
                type="number" min="0.01" step="0.01"
                value={paymentAmount}
                onChange={e => setPaymentAmount(e.target.value)}
                placeholder={`সর্বোচ্চ ${fmt(paymentTarget.total - paymentTarget.amountPaid)}`}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 text-right font-semibold"
                autoFocus
              />
            </div>
            {paymentAmount && Number(paymentAmount) > 0 && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-sm">
                <div className="flex justify-between text-emerald-700">
                  <span>নতুন বাকি থাকবে</span>
                  <span className="font-bold">{fmt(Math.max(0, paymentTarget.total - paymentTarget.amountPaid - Number(paymentAmount)))}</span>
                </div>
                <div className="flex justify-between text-emerald-700 mt-1">
                  <span>Status হবে</span>
                  <span className="font-bold">{(paymentTarget.amountPaid + Number(paymentAmount)) >= paymentTarget.total ? '✅ PAID' : '🟡 PARTIAL'}</span>
                </div>
              </div>
            )}
            <div className="flex gap-3 justify-end pt-1 border-t border-gray-100">
              <button onClick={() => setPaymentTarget(null)} className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
              <button onClick={handleReceivePayment} disabled={paymentSaving || !paymentAmount || Number(paymentAmount) <= 0}
                className="px-5 py-2 text-sm bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 font-medium">
                {paymentSaving ? 'সেভ হচ্ছে...' : 'Payment নিন ✓'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default SalesInvoices;
