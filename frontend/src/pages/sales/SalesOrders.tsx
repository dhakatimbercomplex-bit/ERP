import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Plus, Search, Eye, Edit2, Trash2, ShoppingCart, X, ChevronDown, ArrowRightCircle, Truck, Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api, { API_BASE_URL } from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { openPrint, fmtDate as fmtD, itemsTable, totalsBlock, docHeader } from '../../utils/printDoc';

interface InventoryItem { id: number; name: string; code: string; unit: string; salePrice: number; }
interface Customer     { id: number; name: string; phone?: string; }

interface OrderItem {
  id?:         number;
  itemId:      number | '';
  itemName?:   string;
  description: string;
  quantity:    number | '';
  unitPrice:   number | '';
  discount:    number | '';
  total:       number;
}

interface SalesOrder {
  id:          number;
  orderNumber: string;
  date:        string;
  customerId:  number;
  customer:    { name: string; phone?: string };
  status:      string;
  subtotal:    number;
  tax:         number;
  discount:    number;
  total:       number;
  notes?:      string;
  attachmentName?: string;
  attachmentPath?: string;
  items:       (OrderItem & { item?: { name: string; unit: string } })[];
}

const STATUS_OPTIONS  = ['DRAFT', 'CONFIRMED', 'DELIVERED', 'CANCELLED'];
const STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Draft', CONFIRMED: 'Confirmed', DELIVERED: 'Delivered', CANCELLED: 'Cancelled',
};
const statusColor: Record<string, string> = {
  DRAFT:     'bg-gray-100 text-gray-700',
  CONFIRMED: 'bg-red-100 text-red-700',
  DELIVERED: 'bg-green-100 text-green-700',
  CANCELLED: 'bg-red-100 text-red-700',
};

const fmt    = (n: number) => (n ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const toDate = (d: string) => d ? new Date(d).toLocaleDateString('en-GB') : '-';
const emptyItem = (): OrderItem => ({ itemId: '', description: '', quantity: '', unitPrice: '', discount: '', total: 0 });

export default function SalesOrders() {
  const navigate = useNavigate();
  const [orders,    setOrders]    = useState<SalesOrder[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading,   setLoading]   = useState(true);
  const [search,    setSearch]    = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [showView, setShowView] = useState(false);
  const [editing,  setEditing]  = useState<SalesOrder | null>(null);
  const [viewing,  setViewing]  = useState<SalesOrder | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [saving,   setSaving]   = useState(false);

  // customer statement
  const [stmtCustomer,    setStmtCustomer]    = useState<{ id: number; name: string; phone?: string } | null>(null);
  const [stmtDeliveries,  setStmtDeliveries]  = useState<any[]>([]);
  const [stmtLoadingDN,   setStmtLoadingDN]   = useState(false);

  // inline delivery form
  const [deliveryOrder,   setDeliveryOrder]   = useState<SalesOrder | null>(null);
  const [dnDate,          setDnDate]          = useState('');
  const [dnNumber,        setDnNumber]        = useState('');
  const [dnItems,         setDnItems]         = useState<{ itemId: number; itemName: string; unit: string; description: string; quantity: number }[]>([]);
  const [dnNotes,         setDnNotes]         = useState('');
  const [dnSaving,        setDnSaving]        = useState(false);
  const [createdDnNumber, setCreatedDnNumber] = useState('');

  // convert to invoice
  const [convertTarget,    setConvertTarget]    = useState<SalesOrder | null>(null);
  const [converting,       setConverting]       = useState(false);
  const [convertedInvoice, setConvertedInvoice] = useState<string>('');

  // attachment
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const attachInputRef = useRef<HTMLInputElement>(null);

  // form fields
  const [formDate,     setFormDate]     = useState('');
  const [formCustomer, setFormCustomer] = useState<number | ''>('');
  const [formStatus,   setFormStatus]   = useState('DRAFT');
  const [formTax,      setFormTax]      = useState<number | ''>(0);
  const [formDiscount, setFormDiscount] = useState<number | ''>(0);
  const [formNotes,    setFormNotes]    = useState('');
  const [formWorkOrder, setFormWorkOrder] = useState<File | null>(null);
  const [formNumber,   setFormNumber]   = useState('');
  const [formItems,    setFormItems]    = useState<OrderItem[]>([emptyItem()]);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const [oRes, cRes, iRes] = await Promise.all([
        api.get('/sales-orders'),
        api.get('/customers'),
        api.get('/inventory'),
      ]);
      setOrders(oRes.data);
      setCustomers(cRes.data.filter((c: any) => c.isActive));
      setInventory(iRes.data.filter((i: any) => i.isActive));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  // ── line item helpers ───────────────────────────────────────
  const calcTotal = (q: number|'', p: number|'', d: number|'') =>
    Number(q||0) * Number(p||0) - Number(d||0);

  const updateItem = (idx: number, field: keyof OrderItem, val: any) => {
    setFormItems(prev => {
      const next = [...prev];
      const row  = { ...next[idx], [field]: val };
      if (field === 'itemId') {
        const inv = inventory.find(i => i.id === Number(val));
        if (inv) { row.unitPrice = inv.salePrice; row.itemName = inv.name; }
      }
      row.total = calcTotal(
        field === 'quantity'  ? val : row.quantity,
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
  const grandTotal = subtotal + Number(formTax||0) - Number(formDiscount||0);

  // ── open helpers ────────────────────────────────────────────
  const openCreate = async () => {
    setEditing(null);
    setFormDate(new Date().toISOString().split('T')[0]);
    setFormCustomer(''); setFormStatus('DRAFT');
    setFormTax(0); setFormDiscount(0); setFormNotes('');
    setFormWorkOrder(null);
    setFormItems([emptyItem()]);
    try { const r = await api.get('/sales-orders/next-number'); setFormNumber(r.data.number); }
    catch { setFormNumber(''); }
    setShowForm(true);
  };

  const openEdit = (o: SalesOrder) => {
    setEditing(o);
    setFormDate(o.date.split('T')[0]);
    setFormCustomer(o.customerId);
    setFormStatus(o.status);
    setFormTax(o.tax); setFormDiscount(o.discount); setFormNotes(o.notes || '');
    setFormWorkOrder(null);
    setFormNumber(o.orderNumber);
    setFormItems(o.items.map(it => ({
      id: it.id, itemId: it.itemId, itemName: it.item?.name,
      description: it.description || '',
      quantity: it.quantity, unitPrice: it.unitPrice,
      discount: it.discount, total: it.total,
    })));
    setShowForm(true);
  };

  const [orderDocuments, setOrderDocuments] = useState<any[]>([]);

  const openView = async (o: SalesOrder) => {
    setViewing(o);
    setOrderDocuments([]);
    setShowView(true);
    try {
      const res = await api.get('/documents', { params: { orderId: o.id } });
      setOrderDocuments(res.data);
    } catch {
      setOrderDocuments([]);
    }
  };

  const printDoc = (order: SalesOrder) => {
    const statusColors: Record<string, string> = { DRAFT: '#6b7280', CONFIRMED: '#2563eb', DELIVERED: '#16a34a', CANCELLED: '#dc2626' };
    const html = docHeader('Sales Order', order.orderNumber, [
      ['Customer', order.customer.name],
      ['Date', fmtD(order.date)],
      ['Status', STATUS_LABELS[order.status] || order.status],
    ], STATUS_LABELS[order.status] || order.status, statusColors[order.status])
      + itemsTable(order.items || [])
      + totalsBlock(order.subtotal, order.tax, order.discount, order.total);
    openPrint(html);
  };

  // ── convert to Sales Invoice ────────────────────────────────
  const doConvertToInvoice = async () => {
    if (!convertTarget) return;
    setConverting(true);
    try {
      const o = convertTarget;
      const today = new Date().toISOString().split('T')[0];
      // Due date = 30 days from today
      const dueDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

      const invoicePayload = {
        date:       today,
        dueDate:    dueDate,
        customerId: o.customerId,
        orderId:    o.id,
        status:     'SENT',
        tax:        o.tax,
        discount:   o.discount,
        notes:      o.notes || '',
        amountPaid: 0,
        items:      o.items.map(it => ({
          itemId:      it.itemId,
          description: it.description || '',
          quantity:    Number(it.quantity),
          unitPrice:   Number(it.unitPrice),
          discount:    Number(it.discount || 0),
          total:       it.total,
        })),
      };
      const invoiceRes = await api.post('/sales-invoices', invoicePayload);

      // Update order status to DELIVERED
      await api.put(`/sales-orders/${o.id}`, {
        date:       o.date.split('T')[0],
        customerId: o.customerId,
        status:     'DELIVERED',
        tax:        o.tax,
        discount:   o.discount,
        notes:      o.notes || '',
        items:      o.items.map(it => ({
          itemId:      it.itemId,
          description: it.description || '',
          quantity:    Number(it.quantity),
          unitPrice:   Number(it.unitPrice),
          discount:    Number(it.discount || 0),
          total:       it.total,
        })),
      });

      setConvertTarget(null);
      setConvertedInvoice(invoiceRes.data.invoiceNumber);
      setShowView(false);
      await load();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Conversion failed');
    } finally { setConverting(false); }
  };

  const handleAttachmentUpload = async (file: File) => {
    if (!viewing) return;
    setUploadingAttachment(true);
    try {
      const fd = new FormData();
      fd.append('attachment', file);
      const res = await api.post(`/sales-orders/${viewing.id}/attachment`, fd, {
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
    await api.delete(`/sales-orders/${viewing.id}/attachment`);
    setViewing((prev: any) => ({ ...prev, attachmentName: null, attachmentPath: null }));
    load();
  };


  // ── save ────────────────────────────────────────────────────
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCustomer) return alert('Please select a customer.');
    if (formItems.some(i => !i.itemId)) return alert('Please select an item for all rows.');
    setSaving(true);
    try {
      const payload = {
        orderNumber: formNumber || undefined,
        date:       formDate,
        customerId: formCustomer,
        status:     formStatus,
        tax:        Number(formTax||0),
        discount:   Number(formDiscount||0),
        notes:      formNotes,
        items:      formItems.map(i => ({
          itemId: i.itemId, description: i.description,
          quantity: Number(i.quantity), unitPrice: Number(i.unitPrice),
          discount: Number(i.discount||0), total: i.total,
        })),
      };

      let orderId = editing?.id;
      if (editing) {
        await api.put(`/sales-orders/${editing.id}`, payload);
      } else {
        const res = await api.post('/sales-orders', payload);
        orderId = res.data.id;
      }

      // Handle Work Order file upload if present
      if (formWorkOrder && orderId) {
        const formData = new FormData();
        formData.append('file', formWorkOrder);
        formData.append('type', 'Work Order');
        formData.append('orderId', String(orderId));
        // Using existing /documents endpoint which supports file uploads
        await api.post('/documents', formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
      }

      setShowForm(false);
      await load();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save');
    } finally { setSaving(false); }
  };

  // Open inline delivery form
  const openDeliveryForm = async (o: SalesOrder, preItems?: any[]) => {
    setDeliveryOrder(o);
    setDnDate(new Date().toISOString().split('T')[0]);
    setDnNotes(o.notes || '');
    const items = (preItems || o.items).filter((it: any) => it.itemId).map((it: any) => ({
      itemId:      Number(it.itemId),
      itemName:    it.item?.name || it.itemName || '',
      unit:        it.item?.unit || it.unit || '',
      description: it.description || '',
      quantity:    Number(it.quantity || it.remainingQty || 0),
    }));
    setDnItems(items);
    try { const r = await api.get('/delivery-notes/next-number'); setDnNumber(r.data.number); }
    catch { setDnNumber(''); }
  };

  const saveDelivery = async () => {
    if (!deliveryOrder) return;
    const filteredItems = dnItems.filter(it => it.quantity > 0);
    if (filteredItems.length === 0) return alert('কমপক্ষে একটি item এর quantity দিন।');
    if (!dnDate) return alert('তারিখ দিন।');
    setDnSaving(true);
    try {
      const dnRes = await api.post('/delivery-notes', {
        deliveryNumber:  dnNumber || undefined,
        date:            dnDate,
        customerId:      deliveryOrder.customerId,
        orderIds:        [deliveryOrder.id],
        status:          'Dispatched',
        notes:           dnNotes,
        deliveryAddress: '',
        items:           filteredItems.map(it => ({
          itemId:      it.itemId,
          quantity:    it.quantity,
          description: it.description,
        })),
      });
      const createdNum = dnRes.data?.deliveryNumber || dnNumber || 'DN';
      // Update order status to DELIVERED
      await api.put(`/sales-orders/${deliveryOrder.id}`, {
        date:       deliveryOrder.date.split('T')[0],
        customerId: deliveryOrder.customerId,
        status:     'DELIVERED',
        tax:        deliveryOrder.tax,
        discount:   deliveryOrder.discount,
        notes:      deliveryOrder.notes || '',
        items:      deliveryOrder.items.map(it => ({
          itemId: it.itemId, description: it.description || '',
          quantity: Number(it.quantity), unitPrice: Number(it.unitPrice),
          discount: Number(it.discount || 0), total: it.total,
        })),
      });
      setDeliveryOrder(null);
      setStmtCustomer(null);
      setCreatedDnNumber(createdNum);
      await load();
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || 'Delivery save failed';
      alert(msg);
    } finally { setDnSaving(false); }
  };

  // Open customer statement and load delivery notes for that customer
  const openStmt = (cust: { id: number; name: string; phone?: string }) => {
    setStmtCustomer(cust);
    setStmtDeliveries([]);
    setStmtLoadingDN(true);
    api.get('/delivery-notes')
      .then(r => setStmtDeliveries(r.data.filter((dn: any) => dn.customerId === cust.id)))
      .catch(() => {})
      .finally(() => setStmtLoadingDN(false));
  };

  // For an order, compute per-item: orderedQty, deliveredQty, remainingQty
  const getItemBreakdown = (order: SalesOrder) => {
    // Find delivery notes linked to this order (check all possible link patterns)
    const linked = stmtDeliveries.filter((dn: any) =>
      dn.linkedOrders?.some((lo: any) =>
        lo.order?.id === order.id || lo.orderId === order.id
      ) || dn.orderId === order.id
    );

    return order.items.map(it => {
      const orderedQty = Number(it.quantity);
      const itemId = Number(it.itemId);

      // Sum delivered qty from all linked delivery notes
      const deliveredQty = linked.reduce((sum: number, dn: any) => {
        const dnItem = dn.items?.find((d: any) => Number(d.itemId) === itemId);
        return sum + (dnItem ? Number(dnItem.quantity) : 0);
      }, 0);

      // If no delivery notes found at all but order is DELIVERED → assume full delivery
      const finalDelivered = (linked.length === 0 && order.status === 'DELIVERED')
        ? orderedQty
        : deliveredQty;

      return { ...it, orderedQty, deliveredQty: finalDelivered, remainingQty: Math.max(0, orderedQty - finalDelivered) };
    });
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    await api.delete(`/sales-orders/${deleteId}`);
    setDeleteId(null);
    await load();
  };

  // ── filtered ────────────────────────────────────────────────
  const filtered = orders.filter(o => {
    const matchS = !search ||
      o.orderNumber.toLowerCase().includes(search.toLowerCase()) ||
      o.customer.name.toLowerCase().includes(search.toLowerCase());
    const matchT = !statusFilter || o.status === statusFilter;
    return matchS && matchT;
  });

  // ── summary cards ───────────────────────────────────────────
  const totalOrders    = orders.length;
  const totalValue     = orders.reduce((s, o) => s + o.total, 0);
  const confirmedCount = orders.filter(o => o.status === 'CONFIRMED').length;
  const deliveredCount = orders.filter(o => o.status === 'DELIVERED').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Sales Orders</h1>
          <p className="text-sm text-gray-500 mt-1">Manage confirmed orders from customers</p>
        </div>
        <button onClick={openCreate}
          className="flex items-center gap-2 bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 transition-colors">
          <Plus size={18} /> New Order
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Orders',    value: totalOrders,          sub: 'All time',      color: 'blue'   },
          { label: 'Total Value',     value: `৳ ${fmt(totalValue)}`,sub: 'All orders',   color: 'purple' },
          { label: 'Confirmed',       value: confirmedCount,        sub: 'Pending orders',color: 'orange' },
          { label: 'Delivered',       value: deliveredCount,        sub: 'Completed',     color: 'green'  },
        ].map(c => (
          <div key={c.label} className="bg-white rounded-xl border border-gray-200 p-4">
            <p className="text-sm text-gray-500">{c.label}</p>
            <p className={`text-2xl font-bold text-${c.color}-600 mt-1`}>{c.value}</p>
            <p className="text-xs text-gray-400 mt-1">{c.sub}</p>
          </div>
        ))}
      </div>

      {/* Invoice converted banner */}
      {convertedInvoice && (
        <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-green-700 text-sm font-medium">
            <ArrowRightCircle size={18} />
            Sales Invoice <strong>{convertedInvoice}</strong> created successfully!
          </div>
          <button onClick={() => setConvertedInvoice('')} className="text-green-400 hover:text-green-600"><X size={16} /></button>
        </div>
      )}

      {/* Delivery note created banner */}
      {createdDnNumber && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-red-700 text-sm font-medium">
            <Truck size={18} />
            Delivery Note <strong>{createdDnNumber}</strong> তৈরি হয়েছে! &nbsp;
            <button onClick={() => navigate('/delivery-notes')}
              className="underline text-red-600 hover:text-red-800">Delivery Notes পেজে দেখুন →</button>
          </div>
          <button onClick={() => setCreatedDnNumber('')} className="text-red-400 hover:text-red-600"><X size={16} /></button>
        </div>
      )}


      {/* Filters */}
      <div className="bg-white rounded-xl border border-gray-200 p-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search by order number or customer…"
              className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
          </div>
          <div className="relative">
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
              className="appearance-none pl-3 pr-8 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
              <option value="">All Statuses</option>
              {STATUS_OPTIONS.map(s => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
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
            <ShoppingCart size={40} className="mb-2 opacity-30" />
            <p className="text-sm">No orders found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  {['Order #','Date','Customer','Items','Subtotal','Tax','Discount','Total','Status','Actions'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map(o => (
                  <tr key={o.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3 font-medium text-red-600 whitespace-nowrap">{o.orderNumber}</td>
                    <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{toDate(o.date)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <div>
                          <div className="font-medium text-gray-900">{o.customer.name}</div>
                          {o.customer.phone && <div className="text-xs text-gray-400">{o.customer.phone}</div>}
                        </div>
                        <button onClick={() => openStmt({ id: o.customerId, name: o.customer.name, phone: o.customer.phone })}
                          title="Customer Statement"
                          className="p-1 text-gray-300 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors">
                          <Users size={13}/>
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center text-gray-600">{o.items.length}</td>
                    <td className="px-4 py-3 text-right text-gray-600 whitespace-nowrap">৳ {fmt(o.subtotal)}</td>
                    <td className="px-4 py-3 text-right text-gray-600 whitespace-nowrap">৳ {fmt(o.tax)}</td>
                    <td className="px-4 py-3 text-right text-gray-600 whitespace-nowrap">৳ {fmt(o.discount)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-gray-900 whitespace-nowrap">৳ {fmt(o.total)}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${statusColor[o.status] || 'bg-gray-100 text-gray-700'}`}>
                        {STATUS_LABELS[o.status] || o.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <button onClick={() => openView(o)}       title="View"   className="p-1.5 text-gray-400 hover:text-red-600  hover:bg-red-50  rounded-lg transition-colors"><Eye   size={15}/></button>
                        <button onClick={() => openEdit(o)}       title="Edit"   className="p-1.5 text-gray-400 hover:text-green-600 hover:bg-green-50 rounded-lg transition-colors"><Edit2 size={15}/></button>
                        <button onClick={() => setDeleteId(o.id)} title="Delete" className="p-1.5 text-gray-400 hover:text-red-600   hover:bg-red-50   rounded-lg transition-colors"><Trash2 size={15}/></button>
                        <button onClick={() => printDoc(o)} title="Print/PDF" className="p-1.5 rounded hover:bg-gray-100 text-gray-400 hover:text-gray-600">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
                        </button>
                        {o.status !== 'DELIVERED' && o.status !== 'CANCELLED' && (<>
                          <button onClick={() => openDeliveryForm(o)} title="Create Delivery Note"
                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors">
                            <Truck size={15} />
                          </button>
                          <button onClick={() => setConvertTarget(o)} title="Convert to Sales Invoice"
                            className="p-1.5 text-gray-400 hover:text-orange-600 hover:bg-orange-50 rounded-lg transition-colors">
                            <ArrowRightCircle size={15} />
                          </button>
                        </>)}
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
      <Modal isOpen={showForm} onClose={() => setShowForm(false)}
        title={editing ? 'Edit Sales Order' : 'New Sales Order'} size="xl">
        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Order Number *</label>
              <input required value={formNumber} onChange={e => setFormNumber(e.target.value)}
                placeholder="e.g. SO-00001"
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
                {STATUS_OPTIONS.map(s => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Customer *</label>
            <select required value={formCustomer} onChange={e => setFormCustomer(Number(e.target.value))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
              <option value="">Select customer…</option>
              {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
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
                      <td className="px-2 py-1.5 min-w-[110px]">
                        <input value={row.description} onChange={e => updateItem(idx, 'description', e.target.value)}
                          placeholder="Description"
                          className="w-full border border-gray-300 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-red-500" />
                      </td>
                      <td className="px-2 py-1.5 w-20">
                        <input type="number" min="0" step="any" value={row.quantity}
                          onChange={e => updateItem(idx, 'quantity', e.target.value)}
                          className="w-full border border-gray-300 rounded px-2 py-1 text-xs text-right focus:outline-none focus:ring-1 focus:ring-red-500" />
                      </td>
                      <td className="px-2 py-1.5 w-24">
                        <input type="number" min="0" step="any" value={row.unitPrice}
                          onChange={e => updateItem(idx, 'unitPrice', e.target.value)}
                          className="w-full border border-gray-300 rounded px-2 py-1 text-xs text-right focus:outline-none focus:ring-1 focus:ring-red-500" />
                      </td>
                      <td className="px-2 py-1.5 w-20">
                        <input type="number" min="0" step="any" value={row.discount}
                          onChange={e => updateItem(idx, 'discount', e.target.value)}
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

          {/* Totals + Notes + Upload */}
          <div className="grid grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
                <textarea value={formNotes} onChange={e => setFormNotes(e.target.value)} rows={2}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
              </div>

              <div className="bg-red-50/50 p-3 rounded-lg border border-red-100">
                <label className="block text-sm font-medium text-gray-800 mb-2">ওয়ার্ক-অর্ডার (ছবি / PDF)</label>
                <div className="flex items-center gap-3">
                  <label className="flex-1 cursor-pointer">
                    <div className="flex items-center justify-center gap-2 bg-white border border-dashed border-red-300 rounded-lg py-2 px-3 hover:bg-red-50 transition-colors">
                      <Plus size={16} className="text-red-500" />
                      <span className="text-xs font-medium text-gray-600">
                        {formWorkOrder ? formWorkOrder.name : 'ফাইল যোগ করুন'}
                      </span>
                    </div>
                    <input type="file" className="hidden" accept="image/*,.pdf"
                      onChange={e => setFormWorkOrder(e.target.files?.[0] || null)} />
                  </label>
                  {formWorkOrder && (
                    <button type="button" onClick={() => setFormWorkOrder(null)}
                      className="p-2 text-red-400 hover:text-red-600">
                      <X size={16} />
                    </button>
                  )}
                </div>
              </div>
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
              {saving ? 'Saving…' : editing ? 'Update Order' : 'Create Order'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── View Modal ──────────────────────────────────────── */}
      <Modal isOpen={showView} onClose={() => setShowView(false)} title="Order Details" size="xl"
        headerExtra={viewing && <button onClick={() => printDoc(viewing)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg border border-gray-200"><svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>Print / PDF</button>}>
        {viewing && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-gray-50 rounded-lg p-4 text-sm">
              <div><span className="text-gray-500 block">Order #</span><span className="font-semibold text-red-600">{viewing.orderNumber}</span></div>
              <div><span className="text-gray-500 block">Date</span><span className="font-medium">{toDate(viewing.date)}</span></div>
              {(viewing as any).quoteRef && <div><span className="text-gray-500 block">Quote Ref</span><span className="font-medium text-purple-600">{(viewing as any).quoteRef}</span></div>}
              {(viewing as any).invoices?.length > 0 && <div><span className="text-gray-500 block">Invoice(s)</span><span className="font-medium text-green-600">{(viewing as any).invoices.map((i: any) => i.invoiceNumber).join(', ')}</span></div>}
              <div>
                <span className="text-gray-500 block">Status</span>
                <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusColor[viewing.status] || 'bg-gray-100 text-gray-700'}`}>
                  {STATUS_LABELS[viewing.status] || viewing.status}
                </span>
              </div>
            </div>

            <div className="text-sm">
              <span className="text-gray-500">Customer: </span>
              <span className="font-semibold text-gray-900">{viewing.customer.name}</span>
              {viewing.customer.phone && <span className="text-gray-400 ml-2">({viewing.customer.phone})</span>}
            </div>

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

            {/* Attachment Section */}
            <div className="border-t pt-4">
              <div className="flex items-center justify-between mb-3">
                <p className="text-sm font-semibold text-gray-700">📎 Attachment</p>
                {!viewing.attachmentPath && (
                  <button
                    onClick={() => attachInputRef.current?.click()}
                    disabled={uploadingAttachment}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50">
                    {uploadingAttachment ? 'Uploading…' : '+ ফাইল যোগ করুন'}
                  </button>
                )}
                <input ref={attachInputRef} type="file" accept="image/*,.pdf,.doc,.docx" className="hidden"
                  onChange={e => e.target.files?.[0] && handleAttachmentUpload(e.target.files[0])} />
              </div>

              {viewing.attachmentPath ? (
                <div className="relative group">
                  {viewing.attachmentPath.match(/\.(jpg|jpeg|png|gif|webp)$/i) ? (
                    <div className="relative">
                      <img
                        src={viewing.attachmentPath}
                        alt={viewing.attachmentName}
                        className="w-full max-h-72 object-contain rounded-xl border border-gray-200 cursor-zoom-in bg-gray-50"
                        onClick={() => setLightbox(viewing.attachmentPath || '')}
                      />
                      <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={() => window.open(viewing.attachmentPath, '_blank')}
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
                        <p className="text-xs text-gray-400">
                          {viewing.attachmentPath.match(/\.(doc|docx)$/i) ? 'Word Document' : 'PDF Document'}
                        </p>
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
                  <p className="text-sm text-gray-400">Click করুন বা ফাইল বেছে নিন</p>
                  <p className="text-xs text-gray-300 mt-1">JPG, PNG, PDF, DOC — max 10MB</p>
                </div>
              )}
            </div>

            {/* Work Order Documents Section */}
            <div className="border-t pt-4 mt-4">
              <div className="flex items-center justify-between mb-3">
                <p className="text-sm font-semibold text-gray-700">🖼️ ওয়ার্ক-অর্ডার (ছবি / PDF)</p>
              </div>

              {orderDocuments.length === 0 ? (
                <div className="border-2 border-dashed border-gray-200 rounded-xl p-6 text-center cursor-pointer hover:border-red-300 hover:bg-red-50 transition-colors"
                  onClick={() => { setEditing(null); setFormWorkOrder(null); setFormItems(viewing.items.map(it => ({ id: it.id, itemId: it.itemId, itemName: it.item?.name, description: it.description || '', quantity: it.quantity, unitPrice: it.unitPrice, discount: it.discount, total: it.total }))); setFormDate(viewing.date.split('T')[0]); setFormCustomer(viewing.customerId); setFormStatus(viewing.status); setFormTax(viewing.tax); setFormDiscount(viewing.discount); setFormNotes(viewing.notes || ''); setFormNumber(viewing.orderNumber); setShowForm(true); }}>
                  <p className="text-2xl mb-1">+</p>
                  <p className="text-sm text-gray-400">ওয়ার্ক-অর্ডার ফাইল যোগ করুন</p>
                  <p className="text-xs text-gray-300 mt-1">JPG, PNG, PDF — max 20MB</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {orderDocuments.map(doc => {
                    const isImage = doc.fileType.startsWith('image/');
                    const url = `${API_BASE_URL.replace(/\/api$/, '')}/uploads/documents/${doc.fileName}`;
                    return (
                      <div key={doc.id} className="relative group rounded-xl border border-gray-200 bg-gray-50 p-2 overflow-hidden">
                        {isImage ? (
                          <img src={url} alt={doc.name} className="w-full h-32 object-cover rounded-lg cursor-pointer bg-white border border-gray-100" onClick={() => window.open(url, '_blank')} />
                        ) : (
                          <div className="flex h-32 items-center justify-center rounded-lg border border-gray-200 bg-white cursor-pointer" onClick={() => window.open(`${API_BASE_URL}/documents/${doc.id}/download`, '_blank')}>
                            <span className="text-2xl">📄</span>
                          </div>
                        )}
                        <div className="absolute top-1 right-1 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button onClick={() => window.open(`${API_BASE_URL}/documents/${doc.id}/download`, '_blank')} className="px-2 py-1 bg-white text-xs text-gray-700 rounded shadow border border-gray-200 hover:bg-gray-50">Open</button>
                          <button onClick={() => { window.open(`${API_BASE_URL}/documents/${doc.id}/download`, '_blank'); }} className="px-2 py-1 bg-white text-xs text-green-600 rounded shadow border border-green-200 hover:bg-green-50">নথি ডাউনলোড</button>
                        </div>
                        <p className="text-xs text-gray-400 mt-1 text-center truncate" title={doc.name}>{doc.name}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex justify-between items-center gap-3 pt-1 flex-wrap">
              {viewing.status !== 'DELIVERED' && viewing.status !== 'CANCELLED' && (
                <div className="flex gap-2">
                  <button onClick={() => { setShowView(false); openDeliveryForm(viewing); }}
                    className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm">
                    <Truck size={15} /> Create Delivery Note
                  </button>
                  <button onClick={() => setConvertTarget(viewing)}
                    className="flex items-center gap-2 px-4 py-2 bg-orange-500 text-white rounded-lg hover:bg-orange-600 text-sm">
                    <ArrowRightCircle size={15} /> Convert to Invoice
                  </button>
                </div>
              )}
              {viewing.status === 'DELIVERED' && (
                <span className="text-sm text-green-600 font-medium flex items-center gap-1">
                  <Truck size={15} /> Delivered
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
        onConfirm={doConvertToInvoice}
        title="Convert to Sales Invoice"
        message={convertTarget ? `Convert order "${convertTarget.orderNumber}" for ${convertTarget.customer.name} into a Sales Invoice? The order status will be updated to "Delivered".` : ''}
        confirmLabel="Convert to Invoice"
        confirmColor="orange"
      />

      {/* Converting to invoice loader */}
      {converting && (
        <div className="fixed inset-0 bg-black bg-opacity-20 z-50 flex items-center justify-center">
          <div className="bg-white rounded-xl p-6 flex items-center gap-3 shadow-xl">
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-orange-500" />
            <span className="text-gray-700 font-medium">Converting to Sales Invoice…</span>
          </div>
        </div>
      )}


      {/* ── Inline Delivery Form Modal ──────────────────────── */}
      {deliveryOrder && (
        <Modal isOpen={!!deliveryOrder} onClose={() => setDeliveryOrder(null)}
          title={`Delivery Note তৈরি — ${deliveryOrder.orderNumber}`} size="lg">
          <div className="space-y-4">
            {/* Customer + Order info */}
            <div className="bg-red-50 rounded-lg px-4 py-3 text-sm">
              <span className="text-red-600 font-semibold">{deliveryOrder.customer.name}</span>
              <span className="text-red-400 mx-2">·</span>
              <span className="text-red-500">{deliveryOrder.orderNumber}</span>
              <span className="text-red-400 mx-2">·</span>
              <span className="text-red-500">৳ {fmt(deliveryOrder.total)}</span>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Delivery Number</label>
                <input value={dnNumber} onChange={e => setDnNumber(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 font-mono" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">তারিখ *</label>
                <input type="date" value={dnDate} onChange={e => setDnDate(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
              </div>
            </div>

            {/* Items */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Items ও Quantity</label>
              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-3 py-2 text-left text-xs text-gray-500 font-semibold">Product</th>
                      <th className="px-3 py-2 text-center text-xs text-gray-500 font-semibold w-28">Quantity</th>
                      <th className="px-3 py-2 text-left text-xs text-gray-500 font-semibold">Description</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {dnItems.map((it, i) => (
                      <tr key={i}>
                        <td className="px-3 py-2 font-medium text-gray-800">
                          {it.itemName} <span className="text-xs text-gray-400">{it.unit}</span>
                        </td>
                        <td className="px-3 py-2">
                          <input type="number" min="0" step="1" value={it.quantity}
                            onChange={e => setDnItems(prev => prev.map((r, idx) => idx === i ? { ...r, quantity: Number(e.target.value) } : r))}
                            className="w-full text-center border border-gray-300 rounded px-2 py-1 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-red-500" />
                        </td>
                        <td className="px-3 py-2">
                          <input value={it.description} placeholder="বিবরণ..."
                            onChange={e => setDnItems(prev => prev.map((r, idx) => idx === i ? { ...r, description: e.target.value } : r))}
                            className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
              <input value={dnNotes} onChange={e => setDnNotes(e.target.value)} placeholder="বিশেষ নির্দেশনা..."
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>

            <div className="flex gap-3 justify-end pt-2 border-t border-gray-100">
              <button type="button" onClick={() => setDeliveryOrder(null)}
                className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
              <button onClick={saveDelivery} disabled={dnSaving}
                className="flex items-center gap-2 px-5 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 font-medium">
                <Truck size={15}/> {dnSaving ? 'সেভ হচ্ছে...' : 'Delivery Save করুন'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* ── Delete Confirm ──────────────────────────────────── */}
      <ConfirmDialog
        isOpen={deleteId !== null}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        title="Delete Sales Order"
        message="Are you sure you want to delete this order? This action cannot be undone."
      />

      {/* ── Customer Statement Modal ─────────────────────────── */}
      {stmtCustomer && (() => {
        const custOrders = orders.filter(o => o.customerId === stmtCustomer.id);
        const totalOrdered   = custOrders.reduce((s, o) => s + o.total, 0);
        const deliveredOrders = custOrders.filter(o => o.status === 'DELIVERED');
        const pendingOrders   = custOrders.filter(o => o.status !== 'DELIVERED' && o.status !== 'CANCELLED');
        const deliveredValue  = deliveredOrders.reduce((s, o) => s + o.total, 0);
        const pendingValue    = pendingOrders.reduce((s, o) => s + o.total, 0);
        return (
          <Modal isOpen={!!stmtCustomer} onClose={() => setStmtCustomer(null)} title="" size="xl">
            <div className="-mx-6 -mt-6">
              {/* Header */}
              <div className="bg-gradient-to-r from-indigo-600 to-red-600 px-6 py-5 mb-5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center">
                    <Users size={20} className="text-white"/>
                  </div>
                  <div>
                    <p className="text-indigo-100 text-xs uppercase tracking-wider">Customer Order Statement</p>
                    <p className="text-white text-xl font-bold">{stmtCustomer.name}</p>
                    {stmtCustomer.phone && <p className="text-indigo-200 text-sm">{stmtCustomer.phone}</p>}
                  </div>
                </div>
              </div>

              <div className="px-6">
                {/* KPI Cards */}
                <div className="grid grid-cols-4 gap-3 mb-5">
                  {[
                    { label: 'মোট Order',     value: custOrders.length,       color: 'text-red-600',   bg: 'bg-red-50' },
                    { label: 'মোট মূল্য',     value: `৳${fmt(totalOrdered)}`, color: 'text-purple-600', bg: 'bg-purple-50' },
                    { label: 'Delivered',      value: deliveredOrders.length,  color: 'text-green-600',  bg: 'bg-green-50' },
                    { label: 'বাকি (Pending)', value: pendingOrders.length,    color: 'text-orange-600', bg: 'bg-orange-50' },
                  ].map(k => (
                    <div key={k.label} className={`${k.bg} rounded-xl px-4 py-3`}>
                      <p className="text-xs text-gray-500 mb-0.5">{k.label}</p>
                      <p className={`text-lg font-bold ${k.color}`}>{k.value}</p>
                    </div>
                  ))}
                </div>

                {/* Orders Table */}
                {stmtLoadingDN ? (
                  <div className="flex items-center justify-center py-8 text-gray-400 text-sm gap-2">
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-indigo-500"/>
                    লোড হচ্ছে…
                  </div>
                ) : custOrders.length === 0 ? (
                  <div className="text-center py-8 text-gray-400">কোনো order নেই</div>
                ) : (
                  <div className="space-y-3">
                    {custOrders.map(o => {
                      const breakdown = getItemBreakdown(o);
                      const hasRemaining = breakdown.some(b => b.remainingQty > 0);
                      const remainingItems = breakdown.filter(b => b.remainingQty > 0);
                      return (
                        <div key={o.id} className="border border-gray-100 rounded-xl overflow-hidden">
                          {/* Order header row */}
                          <div className="flex items-center justify-between px-4 py-2.5 bg-gray-50 border-b border-gray-100">
                            <div className="flex items-center gap-3">
                              <span className="font-semibold text-red-600 text-sm">{o.orderNumber}</span>
                              <span className="text-xs text-gray-400">{toDate(o.date)}</span>
                              <span className="font-semibold text-gray-700 text-sm">৳ {fmt(o.total)}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusColor[o.status] || 'bg-gray-100 text-gray-700'}`}>
                                {STATUS_LABELS[o.status] || o.status}
                              </span>
                              <button onClick={() => { setStmtCustomer(null); openView(o); }}
                                title="View" className="p-1 rounded hover:bg-red-50 text-gray-400 hover:text-red-600">
                                <Eye size={13}/>
                              </button>
                            </div>
                          </div>
                          {/* Item breakdown */}
                          <div className="divide-y divide-gray-50">
                            {breakdown.map((it, i) => (
                              <div key={i} className={`flex items-center justify-between px-4 py-2.5 text-xs ${it.remainingQty > 0 ? 'bg-orange-50/40' : 'bg-green-50/30'}`}>
                                <div className="flex items-center gap-2 flex-1">
                                  {it.remainingQty > 0
                                    ? <span className="text-orange-500">⏳</span>
                                    : <span className="text-green-500">✅</span>
                                  }
                                  <span className="text-gray-700 font-medium">{it.item?.name || `Item ${i+1}`}</span>
                                </div>
                                <div className="flex items-center gap-5">
                                  <div className="text-right">
                                    <p className="text-gray-400 text-[10px]">Order</p>
                                    <p className="font-semibold text-gray-600">{it.orderedQty} {it.item?.unit || ''}</p>
                                  </div>
                                  <div className="text-right">
                                    <p className="text-gray-400 text-[10px]">Delivered</p>
                                    <p className="font-semibold text-green-600">{it.deliveredQty} {it.item?.unit || ''}</p>
                                  </div>
                                  <div className="text-right w-16">
                                    <p className="text-gray-400 text-[10px]">বাকি</p>
                                    <p className={`font-bold ${it.remainingQty > 0 ? 'text-orange-600' : 'text-gray-300'}`}>
                                      {it.remainingQty} {it.item?.unit || ''}
                                    </p>
                                  </div>
                                  <div className="w-24 text-right">
                                    {it.remainingQty > 0 ? (
                                      <button
                                        onClick={() => {
                                          setStmtCustomer(null);
                                          openDeliveryForm(o, [{ ...it, quantity: it.remainingQty }]);
                                        }}
                                        className="flex items-center gap-1 px-2 py-1 text-[11px] bg-orange-600 text-white rounded-lg hover:bg-orange-700 whitespace-nowrap">
                                        <Truck size={11}/> Deliver করুন
                                      </button>
                                    ) : (
                                      <span className="text-[11px] text-green-600 font-medium">Complete ✅</span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                          {/* Deliver ALL remaining button (if multiple items pending) */}
                          {hasRemaining && remainingItems.length > 1 && (
                            <div className="px-4 py-2.5 bg-orange-50 border-t border-orange-100 flex items-center justify-between">
                              <p className="text-xs text-orange-700 font-medium">
                                ⏳ {remainingItems.length}টি product বাকি — একসাথে deliver করুন
                              </p>
                              <button
                                onClick={() => {
                                  setStmtCustomer(null);
                                  openDeliveryForm(o, remainingItems.map(it => ({ ...it, quantity: it.remainingQty })));
                                }}
                                className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-orange-600 text-white rounded-lg hover:bg-orange-700">
                                <Truck size={12}/> সব বাকি Deliver করুন
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Summary Footer */}
                <div className="mt-4 grid grid-cols-2 gap-3 mb-2">
                  <div className="bg-green-50 rounded-xl px-4 py-3">
                    <p className="text-xs text-green-600 font-medium">✅ Delivered মূল্য</p>
                    <p className="text-lg font-bold text-green-700">৳ {fmt(deliveredValue)}</p>
                    <p className="text-xs text-green-500">{deliveredOrders.length}টি order সম্পন্ন</p>
                  </div>
                  <div className="bg-orange-50 rounded-xl px-4 py-3">
                    <p className="text-xs text-orange-600 font-medium">⏳ বাকি Delivery মূল্য</p>
                    <p className="text-lg font-bold text-orange-700">৳ {fmt(pendingValue)}</p>
                    <p className="text-xs text-orange-500">{pendingOrders.length}টি order বাকি</p>
                  </div>
                </div>
              </div>
            </div>
          </Modal>
        );
      })()}
    </div>
  );
}
