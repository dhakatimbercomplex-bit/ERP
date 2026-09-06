import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Plus, Search, Eye, Edit2, Trash2, Truck, X, ChevronDown, MapPin, Package, FileText } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { openPrint, fmtMoney, fmtDate as fmtD, itemsTable, totalsBlock, docHeader } from '../../utils/printDoc';

interface InventoryItem { id: number; name: string; code: string; unit: string; }
interface Customer      { id: number; name: string; phone?: string; }
interface SalesOrderItem { itemId: number; item: { id: number; name: string; unit: string; code: string }; quantity: number; description?: string; }
interface SalesOrder    { id: number; orderNumber: string; customerId: number; status: string; items: SalesOrderItem[]; }

interface PendingItem {
  itemId: number; itemName: string; unit: string; code: string;
  invoicedQty: number; deliveredQty: number; pendingQty: number;
}

interface DNItem {
  id?:         number;
  itemId:      number | '';
  itemName?:   string;
  unit?:       string;
  description: string;
  quantity:    number | '';
}

interface DeliveryNote {
  id:              number;
  deliveryNumber:  string;
  date:            string;
  customerId:      number;
  customer:        { name: string; phone?: string };
  orderId?:        number | null;
  order?:          { orderNumber: string } | null;
  linkedOrders?:   { order: { id: number; orderNumber: string } }[];
  deliveryAddress: string | null;
  status:          string;
  notes?:          string | null;
  items:           (DNItem & { item?: { name: string; unit: string } })[];
}

const STATUS_OPTIONS = ['Draft', 'Dispatched', 'Delivered', 'Cancelled'];
const statusColor: Record<string, string> = {
  Draft:      'bg-gray-100 text-gray-700',
  Dispatched: 'bg-red-100 text-red-700',
  Delivered:  'bg-green-100 text-green-700',
  Cancelled:  'bg-red-100 text-red-700',
};

const toDate  = (d: string) => d ? new Date(d).toLocaleDateString('en-GB') : '-';
const emptyDN = (): DNItem => ({ itemId: '', description: '', quantity: '' });

export default function DeliveryNotes() {
  const location = useLocation();
  const [notes,     setNotes]     = useState<DeliveryNote[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading,   setLoading]   = useState(true);
  const [search,    setSearch]    = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [showView, setShowView] = useState(false);
  const [editing,  setEditing]  = useState<DeliveryNote | null>(null);
  const [viewing,  setViewing]  = useState<DeliveryNote | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [saving,   setSaving]   = useState(false);

  // invoice from delivery
  const [invoiceTarget,    setInvoiceTarget]    = useState<DeliveryNote | null>(null);
  const [creatingInvoice,  setCreatingInvoice]  = useState(false);
  const [createdInvoiceNo, setCreatedInvoiceNo] = useState<string>('');

  // form state
  const [formDate,      setFormDate]      = useState('');
  const [formCustomer,  setFormCustomer]  = useState<number | ''>('');
  const [formAddress,   setFormAddress]   = useState('');
  const [formStatus,    setFormStatus]    = useState('Draft');
  const [formNotes,     setFormNotes]     = useState('');
  const [formNumber,    setFormNumber]    = useState('');
  const [formItems,     setFormItems]     = useState<DNItem[]>([emptyDN()]);
  const [selectedOrders, setSelectedOrders] = useState<number[]>([]); // linked order IDs

  // Sales orders for selected customer
  const [customerSalesOrders, setCustomerSalesOrders] = useState<SalesOrder[]>([]);
  const [pendingList,   setPendingList]   = useState<PendingItem[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const prevCustomerRef = useRef<number | ''>('');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const [nRes, cRes, iRes] = await Promise.all([
        api.get('/delivery-notes'),
        api.get('/customers'),
        api.get('/inventory'),
      ]);
      setNotes(nRes.data);
      setCustomers(cRes.data.filter((c: any) => c.isActive));
      setInventory(iRes.data.filter((i: any) => i.isActive));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Auto-open create form if navigated from Sales Orders with a fromOrder
  useEffect(() => {
    const fromOrder = (location.state as any)?.fromOrder;
    if (!fromOrder || loading) return;
    // Clear the navigation state so it doesn't re-trigger
    window.history.replaceState({}, '');
    const openFromOrder = async () => {
      setEditing(null);
      setFormDate(new Date().toISOString().split('T')[0]);
      setFormCustomer(fromOrder.customerId);
      setFormAddress('');
      setFormStatus('Dispatched');
      setFormNotes(fromOrder.notes || '');
      setSelectedOrders([fromOrder.id]);
      setCustomerSalesOrders([]);
      setPendingList([]);
      prevCustomerRef.current = fromOrder.customerId;
      // Pre-fill items from the order — user can edit quantities
      setFormItems(
        fromOrder.items
          .filter((it: any) => it.itemId)
          .map((it: any) => ({
            itemId:      Number(it.itemId),
            itemName:    it.item?.name || it.itemName || '',
            unit:        it.item?.unit || '',
            description: it.description || '',
            quantity:    Number(it.quantity),
          }))
      );
      try { const r = await api.get('/delivery-notes/next-number'); setFormNumber(r.data.number); }
      catch { setFormNumber(''); }
      setShowForm(true);
    };
    openFromOrder();
  }, [location.state, loading]);

  // Fetch customer's sales orders + pending items when customer changes
  useEffect(() => {
    if (prevCustomerRef.current === formCustomer) return;
    prevCustomerRef.current = formCustomer;
    if (!formCustomer || !showForm) {
      setCustomerSalesOrders([]); setPendingList([]); return;
    }
    setOrdersLoading(true);
    Promise.all([
      api.get(`/delivery-notes/orders/${formCustomer}`),
      api.get(`/delivery-notes/pending/${formCustomer}`),
    ]).then(([ordRes, pendRes]) => {
      setCustomerSalesOrders(ordRes.data);
      setPendingList(pendRes.data);
      // Auto-populate items from pending if not editing
      if (!editing && pendRes.data.length > 0) {
        setFormItems(pendRes.data.map((p: PendingItem) => ({
          itemId: p.itemId, itemName: p.itemName, unit: p.unit,
          description: '', quantity: p.pendingQty,
        })));
      }
    }).catch(() => {})
      .finally(() => setOrdersLoading(false));
  }, [formCustomer, showForm, editing]);

  // When an order chip is toggled → merge/remove its items from the form
  const toggleOrder = (order: SalesOrder) => {
    const isSelected = selectedOrders.includes(order.id);
    if (isSelected) {
      // Deselect: remove items that came only from this order
      setSelectedOrders(prev => prev.filter(id => id !== order.id));
      const orderItemIds = new Set(order.items.map(i => i.item.id));
      // Keep items that exist in OTHER selected orders or were manually added
      const remainingOrderIds = selectedOrders.filter(id => id !== order.id);
      const keptItemIds = new Set<number>();
      customerSalesOrders
        .filter(o => remainingOrderIds.includes(o.id))
        .forEach(o => o.items.forEach(i => keptItemIds.add(i.item.id)));
      setFormItems(prev => {
        const filtered = prev.filter(r => r.itemId === '' || !orderItemIds.has(Number(r.itemId)) || keptItemIds.has(Number(r.itemId)));
        return filtered.length > 0 ? filtered : [emptyDN()];
      });
    } else {
      // Select: merge this order's items into form (add new items, update qty for existing)
      setSelectedOrders(prev => [...prev, order.id]);
      setFormItems(prev => {
        const next = [...prev.filter(r => r.itemId !== '')];
        for (const oi of order.items) {
          const existing = next.findIndex(r => Number(r.itemId) === oi.item.id);
          if (existing >= 0) {
            // Add to existing quantity
            next[existing] = { ...next[existing], quantity: Number(next[existing].quantity || 0) + oi.quantity };
          } else {
            next.push({
              itemId: oi.item.id, itemName: oi.item.name, unit: oi.item.unit,
              description: oi.description || '', quantity: oi.quantity,
            });
          }
        }
        return next.length > 0 ? next : [emptyDN()];
      });
    }
  };

  // ── item helpers ────────────────────────────────────────────
  const updateItem = (idx: number, field: keyof DNItem, val: any) => {
    setFormItems(prev => {
      const next = [...prev];
      const row  = { ...next[idx], [field]: val };
      if (field === 'itemId') {
        const inv = inventory.find(i => i.id === Number(val));
        if (inv) { row.itemName = inv.name; row.unit = inv.unit; }
      }
      next[idx] = row;
      return next;
    });
  };
  const addItem    = () => setFormItems(p => [...p, emptyDN()]);
  const removeItem = (i: number) => setFormItems(p => p.filter((_, idx) => idx !== i));

  // ── open helpers ────────────────────────────────────────────
  const openCreate = async () => {
    setEditing(null);
    setFormDate(new Date().toISOString().split('T')[0]);
    setFormCustomer(''); setFormAddress(''); setFormStatus('Draft'); setFormNotes('');
    setFormItems([emptyDN()]); setSelectedOrders([]);
    setCustomerSalesOrders([]); setPendingList([]);
    prevCustomerRef.current = '';
    try { const r = await api.get('/delivery-notes/next-number'); setFormNumber(r.data.number); }
    catch { setFormNumber(''); }
    setShowForm(true);
  };

  const openEdit = (n: DeliveryNote) => {
    setEditing(n);
    setFormNumber(n.deliveryNumber);
    setFormDate(n.date.split('T')[0]);
    setFormCustomer(n.customerId);
    setFormAddress(n.deliveryAddress || '');
    setFormStatus(n.status);
    setFormNotes(n.notes || '');
    setFormItems(n.items.map(it => ({
      id: it.id, itemId: it.itemId, itemName: it.item?.name,
      unit: it.item?.unit, description: it.description || '', quantity: it.quantity,
    })));
    const linkedIds = n.linkedOrders?.map(lo => lo.order.id) || (n.orderId ? [n.orderId] : []);
    setSelectedOrders(linkedIds);
    setCustomerSalesOrders([]); setPendingList([]);
    prevCustomerRef.current = n.customerId;
    setShowForm(true);
    // Load orders for edit too
    setOrdersLoading(true);
    api.get(`/delivery-notes/orders/${n.customerId}`)
      .then(r => setCustomerSalesOrders(r.data))
      .catch(() => {})
      .finally(() => setOrdersLoading(false));
  };

  const openView = (n: DeliveryNote) => { setViewing(n); setShowView(true); };

  const printDoc = (note: DeliveryNote) => {
    const statusColors: Record<string, string> = { Draft: '#6b7280', Dispatched: '#2563eb', Delivered: '#16a34a', Cancelled: '#dc2626' };
    const linkedOrderNums = note.linkedOrders?.map(lo => lo.order.orderNumber).join(', ') || note.order?.orderNumber || '-';
    const metaRows: [string, string][] = [
      ['Customer', note.customer.name],
      ['Date', fmtD(note.date)],
      ['Linked Orders', linkedOrderNums],
      ['Status', note.status],
      ['Delivery Address', note.deliveryAddress || '-'],
    ];
    const mappedItems = (note.items || []).map(it => ({
      item: { name: it.item?.name || '', unit: it.item?.unit || '' },
      description: it.description || '', quantity: it.quantity, unitPrice: 0, discount: 0, total: 0,
    }));
    const html = docHeader('Delivery Note', note.deliveryNumber, metaRows, note.status, statusColors[note.status])
      + itemsTable(mappedItems);
    openPrint(html);
  };

  // ── save ────────────────────────────────────────────────────
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCustomer) return alert('Please select a customer.');
    if (formItems.some(i => !i.itemId)) return alert('Please select an item for all rows.');
    if (formItems.some(i => !i.quantity || Number(i.quantity) <= 0))
      return alert('Please enter a valid quantity for all rows.');
    setSaving(true);
    try {
      const payload = {
        deliveryNumber:  formNumber || undefined,
        date:            formDate,
        customerId:      formCustomer,
        orderIds:        selectedOrders,
        deliveryAddress: formAddress || null,
        status:          formStatus,
        notes:           formNotes || null,
        items:           formItems.map(i => ({
          itemId: i.itemId, description: i.description, quantity: Number(i.quantity),
        })),
      };
      if (editing) await api.put(`/delivery-notes/${editing.id}`, payload);
      else         await api.post('/delivery-notes', payload);
      setShowForm(false);
      await load();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save');
    } finally { setSaving(false); }
  };

  const doCreateInvoice = async () => {
    if (!invoiceTarget) return;
    setCreatingInvoice(true);
    try {
      const res = await api.post(`/delivery-notes/${invoiceTarget.id}/invoice`);
      setInvoiceTarget(null);
      setCreatedInvoiceNo(res.data.invoiceNumber);
      setShowView(false);
      await load();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Invoice তৈরি করা যায়নি');
    } finally { setCreatingInvoice(false); }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    await api.delete(`/delivery-notes/${deleteId}`);
    setDeleteId(null);
    await load();
  };

  // ── filtered ────────────────────────────────────────────────
  const filtered = notes.filter(n => {
    const matchS = !search ||
      n.deliveryNumber.toLowerCase().includes(search.toLowerCase()) ||
      n.customer.name.toLowerCase().includes(search.toLowerCase());
    const matchT = !statusFilter || n.status === statusFilter;
    return matchS && matchT;
  });

  const totalNotes      = notes.length;
  const dispatchedCount = notes.filter(n => n.status === 'Dispatched').length;
  const deliveredCount  = notes.filter(n => n.status === 'Delivered').length;
  const draftCount      = notes.filter(n => n.status === 'Draft').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Delivery Notes</h1>
          <p className="text-sm text-gray-500 mt-1">Track goods dispatched and delivered to customers</p>
        </div>
        <button onClick={openCreate}
          className="flex items-center gap-2 bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 transition-colors">
          <Plus size={18} /> New Delivery Note
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Notes',  value: totalNotes,      sub: 'All time',   color: 'blue'   },
          { label: 'Draft',        value: draftCount,      sub: 'Pending',    color: 'gray'   },
          { label: 'Dispatched',   value: dispatchedCount, sub: 'In transit', color: 'orange' },
          { label: 'Delivered',    value: deliveredCount,  sub: 'Completed',  color: 'green'  },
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
            <input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search by delivery number or customer…"
              className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
          </div>
          <div className="relative">
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
              className="appearance-none pl-3 pr-8 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
              <option value="">All Statuses</option>
              {STATUS_OPTIONS.map(s => <option key={s}>{s}</option>)}
            </select>
            <ChevronDown size={14} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-48">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-red-600" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-gray-400">
            <Truck size={40} className="mb-2 opacity-30" />
            <p className="text-sm">No delivery notes found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  {['DN #','Date','Customer','Linked Orders','Items','Delivery Address','Status','Actions'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map(n => {
                  const orders = n.linkedOrders?.map(lo => lo.order.orderNumber) || (n.order ? [n.order.orderNumber] : []);
                  return (
                    <tr key={n.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3 font-medium text-red-600 whitespace-nowrap">{n.deliveryNumber}</td>
                      <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{toDate(n.date)}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-gray-900">{n.customer.name}</div>
                        {n.customer.phone && <div className="text-xs text-gray-400">{n.customer.phone}</div>}
                      </td>
                      <td className="px-4 py-3">
                        {orders.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {orders.map(on => (
                              <span key={on} className="px-2 py-0.5 bg-red-50 text-red-600 rounded text-xs font-medium">{on}</span>
                            ))}
                          </div>
                        ) : <span className="text-gray-400">—</span>}
                      </td>
                      <td className="px-4 py-3 text-center text-gray-600">{n.items.length}</td>
                      <td className="px-4 py-3 text-gray-500 max-w-[160px] truncate">
                        {n.deliveryAddress ? (
                          <span className="flex items-center gap-1">
                            <MapPin size={12} className="shrink-0 text-gray-400" />{n.deliveryAddress}
                          </span>
                        ) : '-'}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${statusColor[n.status] || 'bg-gray-100 text-gray-700'}`}>
                          {n.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <button onClick={() => openView(n)}       className="p-1.5 text-gray-400 hover:text-red-600  hover:bg-red-50  rounded-lg transition-colors"><Eye   size={15}/></button>
                          <button onClick={() => openEdit(n)}       className="p-1.5 text-gray-400 hover:text-green-600 hover:bg-green-50 rounded-lg transition-colors"><Edit2 size={15}/></button>
                          <button onClick={() => setDeleteId(n.id)} className="p-1.5 text-gray-400 hover:text-red-600   hover:bg-red-50   rounded-lg transition-colors"><Trash2 size={15}/></button>
                          <button onClick={() => printDoc(n)} className="p-1.5 rounded hover:bg-gray-100 text-gray-400 hover:text-gray-600" title="Print/PDF">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
                          </button>
                          {n.status !== 'Cancelled' && (
                            <button onClick={() => setInvoiceTarget(n)} title="Create Invoice"
                              className="p-1.5 text-gray-400 hover:text-orange-600 hover:bg-orange-50 rounded-lg transition-colors">
                              <FileText size={15}/>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Create / Edit Modal ─────────────────────────────── */}
      <Modal isOpen={showForm} onClose={() => setShowForm(false)}
        title={editing ? 'Edit Delivery Note' : 'New Delivery Note'} size="xl">
        <form onSubmit={handleSave} className="space-y-5">

          {/* Row 1: Challan No + Date + Status */}
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Challan No *</label>
              <input required value={formNumber} onChange={e => setFormNumber(e.target.value)}
                placeholder="e.g. DN-00001"
                className="w-full border border-red-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 font-mono" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Date *</label>
              <input type="date" required value={formDate} onChange={e => setFormDate(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
              <select value={formStatus} onChange={e => setFormStatus(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                {STATUS_OPTIONS.map(s => <option key={s}>{s}</option>)}
              </select>
            </div>
          </div>

          {/* Customer */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Customer *</label>
            <select required value={formCustomer}
              onChange={e => {
                setFormCustomer(Number(e.target.value));
                setSelectedOrders([]);
                setFormItems([emptyDN()]);
              }}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
              <option value="">Select customer…</option>
              {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>

          {/* Sales Orders multi-select (chips) */}
          {formCustomer !== '' && (
            <div className="rounded-xl border border-red-100 bg-red-50 p-4">
              <div className="flex items-center gap-2 mb-3">
                <Package size={15} className="text-red-600" />
                <span className="text-sm font-semibold text-red-800">Sales Orders</span>
                {ordersLoading && (
                  <div className="w-3 h-3 border-2 border-red-400 border-t-transparent rounded-full animate-spin ml-1" />
                )}
                {selectedOrders.length > 0 && (
                  <span className="ml-auto text-xs text-red-600 bg-red-100 px-2 py-0.5 rounded-full">
                    {selectedOrders.length} selected
                  </span>
                )}
              </div>

              {!ordersLoading && customerSalesOrders.length === 0 ? (
                <p className="text-xs text-red-400">এই customer এর কোনো Sales Order নেই।</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {customerSalesOrders.map(order => {
                    const sel = selectedOrders.includes(order.id);
                    return (
                      <button key={order.id} type="button" onClick={() => toggleOrder(order)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                          sel
                            ? 'bg-red-600 text-white border-red-600 shadow-sm'
                            : 'bg-white text-red-700 border-red-200 hover:border-red-400'
                        }`}>
                        {sel && <span>✓</span>}
                        {order.orderNumber}
                        <span className={`text-[10px] ${sel ? 'text-red-200' : 'text-red-400'}`}>
                          ({order.items.length} items)
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {selectedOrders.length > 0 && (
                <p className="text-xs text-red-500 mt-2">
                  ✓ নির্বাচিত order গুলোর items নিচে যোগ হয়েছে। quantity পরিবর্তন করতে পারবেন।
                </p>
              )}
            </div>
          )}

          {/* Delivery Address */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Delivery Address <span className="text-gray-400 font-normal">(optional)</span>
            </label>
            <input value={formAddress} onChange={e => setFormAddress(e.target.value)}
              placeholder="Street, City, Area…"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
          </div>

          {/* Line Items */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-gray-700">Items to Deliver</label>
                {ordersLoading && (
                  <span className="flex items-center gap-1 text-xs text-red-500">
                    <div className="w-3 h-3 border-2 border-red-400 border-t-transparent rounded-full animate-spin" />
                    লোড হচ্ছে...
                  </span>
                )}
              </div>
              <button type="button" onClick={addItem}
                className="flex items-center gap-1 text-sm text-red-600 hover:text-red-700">
                <Plus size={14} /> Add Row
              </button>
            </div>
            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    {['Item','Description','Quantity','Unit',''].map(h => (
                      <th key={h} className="px-3 py-2 text-left text-xs font-semibold text-gray-500">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {formItems.map((row, idx) => (
                    <tr key={idx}>
                      <td className="px-2 py-1.5 min-w-[160px]">
                        <select value={row.itemId} onChange={e => updateItem(idx, 'itemId', Number(e.target.value))}
                          className="w-full border border-gray-300 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-red-500">
                          <option value="">Select item…</option>
                          {inventory.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
                        </select>
                      </td>
                      <td className="px-2 py-1.5 min-w-[130px]">
                        <input value={row.description} onChange={e => updateItem(idx, 'description', e.target.value)}
                          placeholder="Description"
                          className="w-full border border-gray-300 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-red-500" />
                      </td>
                      <td className="px-2 py-1.5 w-24">
                        <input type="number" min="0.01" step="any" value={row.quantity}
                          onChange={e => updateItem(idx, 'quantity', e.target.value)}
                          className="w-full border border-gray-300 rounded px-2 py-1 text-xs text-right focus:outline-none focus:ring-1 focus:ring-red-500" />
                      </td>
                      <td className="px-2 py-1.5 w-16 text-xs text-gray-500">
                        {row.unit || (row.itemId ? inventory.find(i => i.id === Number(row.itemId))?.unit : '') || '—'}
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

          {/* Notes */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
            <textarea value={formNotes} onChange={e => setFormNotes(e.target.value)} rows={2}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowForm(false)}
              className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm">
              Cancel
            </button>
            <button type="submit" disabled={saving}
              className="px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm disabled:opacity-50">
              {saving ? 'Saving…' : editing ? 'Update Note' : 'Create Note'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── View Modal ──────────────────────────────────────── */}
      <Modal isOpen={showView} onClose={() => setShowView(false)} title="Delivery Note Details" size="lg"
        headerExtra={viewing && <button onClick={() => printDoc(viewing)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg border border-gray-200"><svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>Print / PDF</button>}>
        {viewing && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-gray-50 rounded-lg p-4 text-sm">
              <div><span className="text-gray-500 block">DN #</span><span className="font-semibold text-red-600">{viewing.deliveryNumber}</span></div>
              <div><span className="text-gray-500 block">Date</span><span className="font-medium">{toDate(viewing.date)}</span></div>
              <div>
                <span className="text-gray-500 block">Status</span>
                <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusColor[viewing.status] || 'bg-gray-100 text-gray-700'}`}>
                  {viewing.status}
                </span>
              </div>
              <div>
                <span className="text-gray-500 block">Linked Orders</span>
                <div className="flex flex-wrap gap-1 mt-0.5">
                  {(viewing.linkedOrders?.map(lo => lo.order.orderNumber) || (viewing.order ? [viewing.order.orderNumber] : [])).map(on => (
                    <span key={on} className="px-2 py-0.5 bg-red-50 text-red-600 rounded text-xs font-medium">{on}</span>
                  ))}
                  {!viewing.linkedOrders?.length && !viewing.order && <span className="text-gray-400">—</span>}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-gray-500 block mb-0.5">Customer</span>
                <span className="font-semibold text-gray-900">{viewing.customer.name}</span>
                {viewing.customer.phone && <span className="text-gray-400 ml-2">({viewing.customer.phone})</span>}
              </div>
              {viewing.deliveryAddress && (
                <div>
                  <span className="text-gray-500 block mb-0.5">Delivery Address</span>
                  <span className="flex items-start gap-1 text-gray-700">
                    <MapPin size={14} className="shrink-0 mt-0.5 text-gray-400" />{viewing.deliveryAddress}
                  </span>
                </div>
              )}
            </div>

            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    {['#','Item','Description','Quantity','Unit'].map(h => (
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
                      <td className="px-4 py-2 font-semibold text-gray-800">{it.quantity}</td>
                      <td className="px-4 py-2 text-gray-500">{it.item?.unit}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-gray-50 border-t border-gray-200">
                  <tr>
                    <td colSpan={3} className="px-4 py-2 text-xs text-gray-500 font-medium">Total Items</td>
                    <td className="px-4 py-2 font-bold text-gray-900">
                      {viewing.items.reduce((s, i) => s + Number(i.quantity), 0)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>

            {viewing.notes && (
              <div className="bg-yellow-50 border border-yellow-100 rounded-lg p-3 text-sm text-gray-700">
                <strong>Notes:</strong> {viewing.notes}
              </div>
            )}

            <div className="flex justify-between items-center gap-3 flex-wrap">
              {viewing.status !== 'Cancelled' && (
                <button onClick={() => setInvoiceTarget(viewing)}
                  className="flex items-center gap-2 px-4 py-2 bg-orange-500 text-white rounded-lg hover:bg-orange-600 text-sm font-medium">
                  <FileText size={15}/> Create Invoice
                </button>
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

      {/* Invoice created banner */}
      {createdInvoiceNo && (
        <div className="fixed bottom-6 right-6 z-50 bg-orange-50 border border-orange-200 rounded-xl px-5 py-3 flex items-center gap-3 shadow-lg">
          <FileText size={18} className="text-orange-600"/>
          <span className="text-orange-800 text-sm font-medium">
            Invoice <strong>{createdInvoiceNo}</strong> তৈরি হয়েছে! Sales Invoices পেজে দেখুন।
          </span>
          <button onClick={() => setCreatedInvoiceNo('')} className="text-orange-400 hover:text-orange-600 ml-2"><X size={14}/></button>
        </div>
      )}

      {/* ── Invoice Confirm ──────────────────────────────────── */}
      <ConfirmDialog
        isOpen={invoiceTarget !== null}
        onClose={() => setInvoiceTarget(null)}
        onConfirm={doCreateInvoice}
        title="Create Invoice from Delivery"
        message={invoiceTarget ? `"${invoiceTarget.deliveryNumber}" (${invoiceTarget.customer.name}) — এই delivery-র পরিমাণ অনুযায়ী Sales Invoice তৈরি করবেন? Delivery status "Delivered" হয়ে যাবে।` : ''}
        confirmLabel="Create Invoice"
        confirmColor="orange"
      />

      {/* Creating invoice loader */}
      {creatingInvoice && (
        <div className="fixed inset-0 bg-black bg-opacity-20 z-50 flex items-center justify-center">
          <div className="bg-white rounded-xl p-6 flex items-center gap-3 shadow-xl">
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-orange-500"/>
            <span className="text-gray-700 font-medium">Invoice তৈরি হচ্ছে…</span>
          </div>
        </div>
      )}

      {/* ── Delete Confirm ──────────────────────────────────── */}
      <ConfirmDialog
        isOpen={deleteId !== null}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        title="Delete Delivery Note"
        message="Are you sure you want to delete this delivery note? This action cannot be undone."
      />
    </div>
  );
}
