import React, { useEffect, useState, useCallback } from 'react';
import {
  Plus, Search, Eye, Edit2, Trash2, Factory,
  X, ChevronDown, ArrowDown, ArrowUp, AlertTriangle,
} from 'lucide-react';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';

interface InventoryItem {
  id: number; name: string; code: string; unit: string;
  currentStock: number; costPrice: number; itemType?: string;
}

interface POLine {
  id?:       number;
  itemId:    number | '';
  itemName?: string;
  unit?:     string;
  quantity:  number | string;
  unitCost:  number | string;
}

interface Customer { id: number; name: string; }
interface ProductionOrder {
  id:             number;
  orderNumber:    string;
  date:           string;
  completionDate: string | null;
  status:         string;
  notes?:         string | null;
  customerId?:    number | null;
  customer?:      Customer | null;
  customerNote?:  string | null;
  inputs:  (POLine & { item?: { name: string; unit: string; code: string } })[];
  outputs: (POLine & { item?: { name: string; unit: string; code: string } })[];
}

const STATUS_OPTIONS = ['Draft', 'In Progress', 'Completed', 'Cancelled'];
const statusColor: Record<string, string> = {
  'Draft':       'bg-gray-100 text-gray-700',
  'In Progress': 'bg-red-100 text-red-700',
  'Completed':   'bg-green-100 text-green-700',
  'Cancelled':   'bg-red-100 text-red-700',
};

const fmt    = (n: number) => (n ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const toDate = (d: string | null) => d ? new Date(d).toLocaleDateString('en-GB') : '—';
const emptyLine = (): POLine => ({ itemId: '', quantity: '', unitCost: '' });

// ── LineTable as standalone component (outside parent to avoid remount bug) ──
interface LineTableProps {
  side:      'inputs' | 'outputs';
  lines:     POLine[];
  inventory: InventoryItem[];
  onChange:  (idx: number, field: keyof POLine, val: any) => void;
  onAdd:     () => void;
  onRemove:  (idx: number) => void;
}

const LineTable: React.FC<LineTableProps> = ({ side, lines, inventory, onChange, onAdd, onRemove }) => {
  const isInput   = side === 'inputs';
  const accentBg  = isInput ? 'bg-orange-50' : 'bg-green-50';
  const accentTxt = isInput ? 'text-orange-700' : 'text-green-700';
  const label     = isInput ? '🪵 কাঁচামাল (Raw Materials / Inputs)' : '🚪 তৈরি পণ্য (Finished Goods / Outputs)';
  const icon      = isInput ? <ArrowDown size={14} /> : <ArrowUp size={14} />;
  const total     = lines.reduce((s, r) => s + Number(r.quantity || 0) * Number(r.unitCost || 0), 0);

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <div className={`flex items-center gap-1.5 px-3 py-1 ${accentBg} ${accentTxt} rounded-lg text-sm font-semibold`}>
          {icon} {label}
        </div>
        <button type="button" onClick={onAdd}
          className="flex items-center gap-1 text-sm text-red-600 hover:text-red-700">
          <Plus size={14} /> Add Row
        </button>
      </div>
      <div className="border border-gray-200 rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50">
            <tr>
              {['Item', 'Qty', 'Unit Cost (৳)', 'Total (৳)', 'Unit', ''].map(h => (
                <th key={h} className="px-3 py-2 text-left text-xs font-semibold text-gray-500">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {lines.map((row, idx) => {
              const inv      = row.itemId ? inventory.find(i => i.id === Number(row.itemId)) : null;
              const rowTotal = Number(row.quantity || 0) * Number(row.unitCost || 0);
              return (
                <tr key={idx}>
                  <td className="px-2 py-1.5 min-w-[160px]">
                    <select
                      value={row.itemId}
                      onChange={e => onChange(idx, 'itemId', Number(e.target.value))}
                      className="w-full border border-gray-300 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-red-500"
                    >
                      <option value="">Select item…</option>
                      {inventory.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
                    </select>
                  </td>
                  <td className="px-2 py-1.5 w-24">
                    <input
                      type="number" min="0" step="any"
                      value={row.quantity}
                      onChange={e => onChange(idx, 'quantity', e.target.value)}
                      className="w-full border border-gray-300 rounded px-2 py-1 text-xs text-right focus:outline-none focus:ring-1 focus:ring-red-500"
                    />
                  </td>
                  <td className="px-2 py-1.5 w-28">
                    <input
                      type="number" min="0" step="any"
                      value={row.unitCost}
                      onChange={e => onChange(idx, 'unitCost', e.target.value)}
                      className="w-full border border-gray-300 rounded px-2 py-1 text-xs text-right focus:outline-none focus:ring-1 focus:ring-red-500"
                    />
                  </td>
                  <td className="px-2 py-1.5 w-24 text-right text-xs font-medium text-gray-700 pr-3">
                    {fmt(rowTotal)}
                  </td>
                  <td className="px-2 py-1.5 w-14 text-xs text-gray-500">
                    {row.unit || inv?.unit || '—'}
                  </td>
                  <td className="px-2 py-1.5 w-8">
                    {lines.length > 1 && (
                      <button type="button" onClick={() => onRemove(idx)}
                        className="text-red-400 hover:text-red-600">
                        <X size={14} />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="bg-gray-50 border-t border-gray-200">
            <tr>
              <td className="px-3 py-2 text-xs font-semibold text-gray-500">Total Cost</td>
              <td colSpan={2} />
              <td className="px-3 py-2 text-right font-bold text-gray-900 pr-4">৳ {fmt(total)}</td>
              <td colSpan={2} />
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
};

// ── Main Page ────────────────────────────────────────────────────────────────
export default function ProductionOrders() {
  const [orders,       setOrders]       = useState<ProductionOrder[]>([]);
  const [inventory,    setInventory]    = useState<InventoryItem[]>([]);
  const [stockItems,   setStockItems]   = useState<InventoryItem[]>([]);
  const [productItems, setProductItems] = useState<InventoryItem[]>([]);
  const [customers,    setCustomers]    = useState<Customer[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [search,    setSearch]    = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [showView, setShowView] = useState(false);
  const [editing,  setEditing]  = useState<ProductionOrder | null>(null);
  const [viewing,  setViewing]  = useState<ProductionOrder | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [saving,   setSaving]   = useState(false);

  // Quick-create new finished good
  const [showQuickCreate, setShowQuickCreate] = useState(false);
  const [qcName,          setQcName]          = useState('');
  const [qcUnit,          setQcUnit]          = useState('Pcs');
  const [qcSaving,        setQcSaving]        = useState(false);

  // form
  const [formDate,         setFormDate]         = useState('');
  const [formCompletion,   setFormCompletion]   = useState('');
  const [formStatus,       setFormStatus]       = useState('Draft');
  const [formNotes,        setFormNotes]        = useState('');
  const [formCustomerId,   setFormCustomerId]   = useState<number | ''>('');
  const [formCustomerNote, setFormCustomerNote] = useState('');
  const [formInputs,       setFormInputs]       = useState<POLine[]>([emptyLine()]);
  const [formOutputs,      setFormOutputs]      = useState<POLine[]>([emptyLine()]);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const [oRes, iRes, cRes] = await Promise.all([
        api.get('/production-orders'),
        api.get('/inventory'),
        api.get('/customers'),
      ]);
      setOrders(oRes.data);
      const active: InventoryItem[] = iRes.data.filter((i: any) => i.isActive);
      setInventory(active);
      setStockItems(active.filter(i => (i.itemType || 'Stock') === 'Stock'));
      setProductItems(active.filter(i => i.itemType === 'Product'));
      setCustomers(cRes.data.filter((c: any) => c.isActive));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  // ── line helpers ────────────────────────────────────────────
  const updateLine = useCallback((
    side: 'inputs' | 'outputs',
    idx: number,
    field: keyof POLine,
    val: any,
  ) => {
    const setter = side === 'inputs' ? setFormInputs : setFormOutputs;
    setter(prev => {
      const next = [...prev];
      const row  = { ...next[idx], [field]: val };
      if (field === 'itemId') {
        const inv = inventory.find(i => i.id === Number(val));
        if (inv) {
          row.itemName = inv.name;
          row.unit     = inv.unit;
          row.unitCost = inv.costPrice;  // auto-fill cost price
        }
      }
      next[idx] = row;
      return next;
    });
  }, [inventory]);

  const updateInput  = useCallback((idx: number, field: keyof POLine, val: any) => updateLine('inputs',  idx, field, val), [updateLine]);
  const updateOutput = useCallback((idx: number, field: keyof POLine, val: any) => updateLine('outputs', idx, field, val), [updateLine]);

  const addInputLine    = useCallback(() => setFormInputs(p  => [...p, emptyLine()]), []);
  const addOutputLine   = useCallback(() => setFormOutputs(p => [...p, emptyLine()]), []);
  const removeInputLine  = useCallback((i: number) => setFormInputs(p  => p.filter((_, idx) => idx !== i)), []);
  const removeOutputLine = useCallback((i: number) => setFormOutputs(p => p.filter((_, idx) => idx !== i)), []);

  const inputCost  = formInputs.reduce((s, r)  => s + Number(r.quantity || 0) * Number(r.unitCost || 0), 0);
  const outputCost = formOutputs.reduce((s, r) => s + Number(r.quantity || 0) * Number(r.unitCost || 0), 0);

  // Per-row: output[i].unitCost = input[i].totalCost / output[i].qty
  const inputRowCosts = formInputs.map(r => Number(r.quantity || 0) * Number(r.unitCost || 0));
  const outputRowQtys = formOutputs.map(r => Number(r.quantity || 0));
  const inputRowCostsKey = inputRowCosts.join(',');
  const outputRowQtysKey = outputRowQtys.join(',');

  useEffect(() => {
    if (!showForm) return;
    setFormOutputs(prev => prev.map((r, i) => {
      const rowInputCost = inputRowCosts[i] ?? 0;
      const rowOutputQty = Number(r.quantity || 0);
      if (rowInputCost <= 0 || rowOutputQty <= 0) return r;
      return { ...r, unitCost: parseFloat((rowInputCost / rowOutputQty).toFixed(2)) };
    }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inputRowCostsKey, outputRowQtysKey, showForm]);

  // ── open helpers ────────────────────────────────────────────
  const openCreate = () => {
    setEditing(null);
    setFormDate(new Date().toISOString().split('T')[0]);
    setFormCompletion(''); setFormStatus('Draft'); setFormNotes('');
    setFormCustomerId(''); setFormCustomerNote('');
    setFormInputs([emptyLine()]); setFormOutputs([emptyLine()]);
    setShowForm(true);
  };

  const openEdit = (o: ProductionOrder) => {
    setEditing(o);
    setFormDate(o.date.split('T')[0]);
    setFormCompletion(o.completionDate ? o.completionDate.split('T')[0] : '');
    setFormStatus(o.status);
    setFormNotes(o.notes || '');
    setFormCustomerId(o.customerId || '');
    setFormCustomerNote(o.customerNote || '');
    setFormInputs(o.inputs.map(l => ({
      id: l.id, itemId: l.itemId, itemName: l.item?.name,
      unit: l.item?.unit, quantity: l.quantity, unitCost: l.unitCost,
    })));
    setFormOutputs(o.outputs.map(l => ({
      id: l.id, itemId: l.itemId, itemName: l.item?.name,
      unit: l.item?.unit, quantity: l.quantity, unitCost: l.unitCost,
    })));
    setShowForm(true);
  };

  const openView = (o: ProductionOrder) => { setViewing(o); setShowView(true); };

  // ── save ────────────────────────────────────────────────────
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formInputs.some(i => !i.itemId))
      return alert('Please select an item for all Input rows.');
    if (formOutputs.some(i => !i.itemId))
      return alert('Please select an item for all Output rows.');
    if (formInputs.some(i => !i.quantity || Number(i.quantity) <= 0))
      return alert('Please enter a valid quantity for all inputs.');
    if (formOutputs.some(i => !i.quantity || Number(i.quantity) <= 0))
      return alert('Please enter a valid quantity for all outputs.');
    setSaving(true);
    try {
      const payload = {
        date:           formDate,
        completionDate: formCompletion || null,
        status:         formStatus,
        notes:          formNotes || null,
        customerId:     formCustomerId || null,
        customerNote:   formCustomerNote || null,
        inputs:  formInputs.map(i => ({
          itemId: i.itemId, quantity: Number(i.quantity), unitCost: Number(i.unitCost || 0),
        })),
        outputs: formOutputs.map(o => ({
          itemId: o.itemId, quantity: Number(o.quantity), unitCost: Number(o.unitCost || 0),
        })),
      };
      if (editing) await api.put(`/production-orders/${editing.id}`, payload);
      else         await api.post('/production-orders', payload);
      setShowForm(false);
      await load();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save');
    } finally { setSaving(false); }
  };

  const handleQuickCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qcName.trim()) return;
    setQcSaving(true);
    try {
      // Generate code
      const maxCode = productItems.reduce((max, i) => {
        const num = parseInt(i.code?.replace(/\D/g, '') || '0');
        return num > max ? num : max;
      }, 15);
      const code = `PROD-${String(maxCode + 1).padStart(3, '0')}`;
      const res = await api.post('/inventory', {
        code, name: qcName.trim(), unit: qcUnit,
        category: 'Other', itemType: 'Product',
        costPrice: 0, salePrice: 0, openingStock: 0, minStockLevel: 0,
      });
      const newItem: InventoryItem = res.data;
      setProductItems(prev => [...prev, newItem]);
      setInventory(prev => [...prev, newItem]);
      // Auto-add to outputs
      const emptyIdx = formOutputs.findIndex(r => !r.itemId);
      if (emptyIdx >= 0) {
        updateOutput(emptyIdx, 'itemId', newItem.id);
      } else {
        setFormOutputs(prev => [...prev, { itemId: newItem.id, itemName: newItem.name, unit: newItem.unit, quantity: '', unitCost: '' }]);
      }
      setQcName(''); setShowQuickCreate(false);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to create item');
    } finally { setQcSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    await api.delete(`/production-orders/${deleteId}`);
    setDeleteId(null);
    await load();
  };

  // ── filtered ────────────────────────────────────────────────
  const filtered = orders.filter(o => {
    const matchS = !search || o.orderNumber.toLowerCase().includes(search.toLowerCase());
    const matchT = !statusFilter || o.status === statusFilter;
    return matchS && matchT;
  });

  // ── summary cards ───────────────────────────────────────────
  const totalOrders     = orders.length;
  const inProgressCount = orders.filter(o => o.status === 'In Progress').length;
  const completedCount  = orders.filter(o => o.status === 'Completed').length;
  const draftCount      = orders.filter(o => o.status === 'Draft').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Production Orders</h1>
          <p className="text-sm text-gray-500 mt-1">Convert raw materials into finished goods</p>
        </div>
        <button onClick={openCreate}
          className="flex items-center gap-2 bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 transition-colors">
          <Plus size={18} /> New Order
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Orders',  value: totalOrders,     sub: 'All time',    color: 'blue'   },
          { label: 'Draft',         value: draftCount,      sub: 'Not started', color: 'gray'   },
          { label: 'In Progress',   value: inProgressCount, sub: 'Active',      color: 'orange' },
          { label: 'Completed',     value: completedCount,  sub: 'Finished',    color: 'green'  },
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
          <div className="relative flex-1 max-w-sm">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search by order number…"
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
            <Factory size={40} className="mb-2 opacity-30" />
            <p className="text-sm">No production orders found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  {['Order #','Date','Customer','Inputs','Outputs','Input Cost','Status','Actions'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map(o => {
                  const inputCostTotal = o.inputs.reduce((s, i) => s + Number(i.quantity) * Number(i.unitCost), 0);
                  return (
                    <tr key={o.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3 font-medium text-red-600 whitespace-nowrap">{o.orderNumber}</td>
                      <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{toDate(o.date)}</td>
                      <td className="px-4 py-3">
                        {o.customer ? (
                          <div>
                            <p className="text-sm font-medium text-red-700">{o.customer.name}</p>
                            {o.customerNote && <p className="text-xs text-gray-400 truncate max-w-[140px]">{o.customerNote}</p>}
                          </div>
                        ) : <span className="text-gray-300 text-xs">—</span>}
                      </td>
                      <td className="px-4 py-3">
                        <span className="flex items-center gap-1 text-orange-600">
                          <ArrowDown size={12} />
                          <span className="font-medium">{o.inputs.length}</span>
                          <span className="text-gray-400 text-xs">items</span>
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="flex items-center gap-1 text-green-600">
                          <ArrowUp size={12} />
                          <span className="font-medium">{o.outputs.length}</span>
                          <span className="text-gray-400 text-xs">items</span>
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-gray-700 whitespace-nowrap">
                        ৳ {fmt(inputCostTotal)}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${statusColor[o.status] || 'bg-gray-100 text-gray-700'}`}>
                          {o.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <button onClick={() => openView(o)}       className="p-1.5 text-gray-400 hover:text-red-600  hover:bg-red-50  rounded-lg transition-colors"><Eye   size={15}/></button>
                          <button onClick={() => openEdit(o)}       className="p-1.5 text-gray-400 hover:text-green-600 hover:bg-green-50 rounded-lg transition-colors"><Edit2 size={15}/></button>
                          <button onClick={() => setDeleteId(o.id)} className="p-1.5 text-gray-400 hover:text-red-600   hover:bg-red-50   rounded-lg transition-colors"><Trash2 size={15}/></button>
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
        title={editing ? 'Edit Production Order' : 'New Production Order'} size="xl">
        <form onSubmit={handleSave} className="space-y-5">

          {/* Top row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Date *</label>
              <input type="date" required value={formDate} onChange={e => setFormDate(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Completion Date</label>
              <input type="date" value={formCompletion} onChange={e => setFormCompletion(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
              <select value={formStatus} onChange={e => setFormStatus(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                {STATUS_OPTIONS.map(s => <option key={s}>{s}</option>)}
              </select>
            </div>
          </div>

          {/* Customer row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-red-50 border border-red-100 rounded-lg p-3">
            <div>
              <label className="block text-sm font-medium text-red-700 mb-1">🧑‍💼 Customer (কার জন্য তৈরি?)</label>
              <select value={formCustomerId} onChange={e => setFormCustomerId(e.target.value ? Number(e.target.value) : '')}
                className="w-full border border-red-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 bg-white">
                <option value="">— Customer select করুন (optional) —</option>
                {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-red-700 mb-1">📝 Customer Note</label>
              <input value={formCustomerNote} onChange={e => setFormCustomerNote(e.target.value)}
                placeholder="যেমন: 3টি door frame, 2টি shutter order"
                className="w-full border border-red-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 bg-white" />
            </div>
          </div>

          {/* Stock impact notice */}
          {formStatus === 'Completed' && (
            <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-sm text-amber-800">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <span>
                Setting status to <strong>Completed</strong> will <strong>deduct inputs</strong> from inventory
                and <strong>add outputs</strong> to inventory.
              </span>
            </div>
          )}

          {/* Inputs — show only Stock items (কাঁচামাল / wood) */}
          <LineTable
            side="inputs"
            lines={formInputs}
            inventory={stockItems.length > 0 ? stockItems : inventory}
            onChange={updateInput}
            onAdd={addInputLine}
            onRemove={removeInputLine}
          />

          {/* Outputs — show only Product items (তৈরি পণ্য / doors) */}
          <LineTable
            side="outputs"
            lines={formOutputs}
            inventory={productItems.length > 0 ? productItems : inventory}
            onChange={updateOutput}
            onAdd={addOutputLine}
            onRemove={removeOutputLine}
          />

          {/* Quick-create new finished good */}
          {!showQuickCreate ? (
            <button type="button" onClick={() => setShowQuickCreate(true)}
              className="flex items-center gap-1.5 text-xs text-green-700 border border-green-300 bg-green-50 hover:bg-green-100 px-3 py-1.5 rounded-lg transition-colors">
              <Plus size={13} /> নতুন পণ্য তৈরি করুন (Custom Finished Good)
            </button>
          ) : (
            <div className="bg-green-50 border border-green-200 rounded-lg p-3">
              <p className="text-xs font-semibold text-green-700 mb-2">নতুন Finished Good যোগ করুন</p>
              <form onSubmit={handleQuickCreate} className="flex items-end gap-2">
                <div className="flex-1">
                  <label className="block text-xs text-gray-500 mb-1">পণ্যের নাম *</label>
                  <input autoFocus value={qcName} onChange={e => setQcName(e.target.value)}
                    placeholder="যেমন: Ctg Teak Cat Door"
                    className="w-full border border-gray-300 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-green-500" />
                </div>
                <div className="w-24">
                  <label className="block text-xs text-gray-500 mb-1">Unit</label>
                  <input value={qcUnit} onChange={e => setQcUnit(e.target.value)}
                    className="w-full border border-gray-300 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-green-500" />
                </div>
                <button type="submit" disabled={qcSaving || !qcName.trim()}
                  className="px-3 py-1.5 bg-green-600 text-white text-xs rounded hover:bg-green-700 disabled:opacity-50">
                  {qcSaving ? '...' : 'যোগ করুন'}
                </button>
                <button type="button" onClick={() => { setShowQuickCreate(false); setQcName(''); }}
                  className="px-3 py-1.5 border border-gray-300 text-gray-600 text-xs rounded hover:bg-gray-50">
                  বাতিল
                </button>
              </form>
            </div>
          )}

          {/* Cost summary */}
          <div className="grid grid-cols-3 gap-4 bg-gray-50 rounded-lg p-4 text-sm">
            <div className="text-center">
              <p className="text-gray-500 text-xs">Total Input Cost</p>
              <p className="font-bold text-orange-600 text-lg mt-0.5">৳ {fmt(inputCost)}</p>
            </div>
            <div className="text-center border-x border-gray-200">
              <p className="text-gray-500 text-xs">Total Output Value</p>
              <p className="font-bold text-green-600 text-lg mt-0.5">৳ {fmt(outputCost)}</p>
            </div>
            <div className="text-center">
              <p className="text-gray-500 text-xs">Difference</p>
              <p className={`font-bold text-lg mt-0.5 ${outputCost - inputCost >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                ৳ {fmt(outputCost - inputCost)}
              </p>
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
              {saving ? 'Saving…' : editing ? 'Update Order' : 'Create Order'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── View Modal ──────────────────────────────────────── */}
      <Modal isOpen={showView} onClose={() => setShowView(false)} title="Production Order Details" size="xl">
        {viewing && (
          <div className="space-y-5">
            {/* Header strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-gray-50 rounded-lg p-4 text-sm">
              <div>
                <span className="text-gray-500 block">Order #</span>
                <span className="font-semibold text-red-600">{viewing.orderNumber}</span>
              </div>
              <div>
                <span className="text-gray-500 block">Date</span>
                <span className="font-medium">{toDate(viewing.date)}</span>
              </div>
              <div>
                <span className="text-gray-500 block">Completion</span>
                <span className="font-medium">{toDate(viewing.completionDate)}</span>
              </div>
              <div>
                <span className="text-gray-500 block">Status</span>
                <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusColor[viewing.status] || 'bg-gray-100 text-gray-700'}`}>
                  {viewing.status}
                </span>
              </div>
            </div>
            {/* Customer info */}
            {viewing.customer && (
              <div className="flex items-center gap-3 bg-red-50 border border-red-100 rounded-lg px-4 py-3">
                <div className="w-8 h-8 rounded-full bg-red-200 flex items-center justify-center text-red-700 font-bold text-sm flex-shrink-0">
                  {viewing.customer.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <p className="text-sm font-semibold text-red-700">{viewing.customer.name}</p>
                  {viewing.customerNote && <p className="text-xs text-gray-500">{viewing.customerNote}</p>}
                </div>
              </div>
            )}

            {/* Inputs */}
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className="flex items-center gap-1 px-3 py-1 bg-orange-50 text-orange-700 rounded-lg text-sm font-semibold">
                  <ArrowDown size={13} /> 🪵 কাঁচামাল (Raw Materials / Inputs)
                </span>
              </div>
              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      {['#','Item','Code','Qty','Unit','Unit Cost','Total'].map(h => (
                        <th key={h} className="px-4 py-2 text-left text-xs font-semibold text-gray-500">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {viewing.inputs.map((it, idx) => (
                      <tr key={idx} className="hover:bg-gray-50">
                        <td className="px-4 py-2 text-gray-400">{idx + 1}</td>
                        <td className="px-4 py-2 font-medium text-gray-900">{it.item?.name}</td>
                        <td className="px-4 py-2 text-xs text-gray-400 font-mono">{it.item?.code}</td>
                        <td className="px-4 py-2 font-semibold text-orange-600">{it.quantity}</td>
                        <td className="px-4 py-2 text-gray-500">{it.item?.unit}</td>
                        <td className="px-4 py-2 text-right text-gray-600">৳ {fmt(it.unitCost as number)}</td>
                        <td className="px-4 py-2 text-right font-semibold text-gray-900">
                          ৳ {fmt(Number(it.quantity) * Number(it.unitCost))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-orange-50 border-t border-gray-200">
                    <tr>
                      <td colSpan={6} className="px-4 py-2 text-xs font-semibold text-orange-700">Total Input Cost</td>
                      <td className="px-4 py-2 text-right font-bold text-orange-700">
                        ৳ {fmt(viewing.inputs.reduce((s, i) => s + Number(i.quantity) * Number(i.unitCost), 0))}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Outputs */}
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className="flex items-center gap-1 px-3 py-1 bg-green-50 text-green-700 rounded-lg text-sm font-semibold">
                  <ArrowUp size={13} /> 🚪 তৈরি পণ্য (Finished Goods / Outputs)
                </span>
              </div>
              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      {['#','Item','Code','Qty','Unit','Unit Cost','Total'].map(h => (
                        <th key={h} className="px-4 py-2 text-left text-xs font-semibold text-gray-500">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {viewing.outputs.map((it, idx) => (
                      <tr key={idx} className="hover:bg-gray-50">
                        <td className="px-4 py-2 text-gray-400">{idx + 1}</td>
                        <td className="px-4 py-2 font-medium text-gray-900">{it.item?.name}</td>
                        <td className="px-4 py-2 text-xs text-gray-400 font-mono">{it.item?.code}</td>
                        <td className="px-4 py-2 font-semibold text-green-600">{it.quantity}</td>
                        <td className="px-4 py-2 text-gray-500">{it.item?.unit}</td>
                        <td className="px-4 py-2 text-right text-gray-600">৳ {fmt(it.unitCost as number)}</td>
                        <td className="px-4 py-2 text-right font-semibold text-gray-900">
                          ৳ {fmt(Number(it.quantity) * Number(it.unitCost))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-green-50 border-t border-gray-200">
                    <tr>
                      <td colSpan={6} className="px-4 py-2 text-xs font-semibold text-green-700">Total Output Value</td>
                      <td className="px-4 py-2 text-right font-bold text-green-700">
                        ৳ {fmt(viewing.outputs.reduce((s, i) => s + Number(i.quantity) * Number(i.unitCost), 0))}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Cost Summary */}
            <div className="grid grid-cols-3 gap-4 bg-gray-50 rounded-lg p-4 text-sm">
              <div className="text-center">
                <p className="text-gray-500 text-xs">Total Input Cost</p>
                <p className="font-bold text-orange-600 text-lg mt-0.5">
                  ৳ {fmt(viewing.inputs.reduce((s, i) => s + Number(i.quantity) * Number(i.unitCost), 0))}
                </p>
              </div>
              <div className="text-center border-x border-gray-200">
                <p className="text-gray-500 text-xs">Total Output Value</p>
                <p className="font-bold text-green-600 text-lg mt-0.5">
                  ৳ {fmt(viewing.outputs.reduce((s, i) => s + Number(i.quantity) * Number(i.unitCost), 0))}
                </p>
              </div>
              <div className="text-center">
                <p className="text-gray-500 text-xs">Difference</p>
                {(() => {
                  const diff = viewing.outputs.reduce((s, i) => s + Number(i.quantity) * Number(i.unitCost), 0)
                             - viewing.inputs.reduce((s, i) => s + Number(i.quantity) * Number(i.unitCost), 0);
                  return <p className={`font-bold text-lg mt-0.5 ${diff >= 0 ? 'text-green-600' : 'text-red-600'}`}>৳ {fmt(diff)}</p>;
                })()}
              </div>
            </div>

            {viewing.notes && (
              <div className="bg-yellow-50 border border-yellow-100 rounded-lg p-3 text-sm text-gray-700">
                <strong>Notes:</strong> {viewing.notes}
              </div>
            )}

            <div className="flex justify-end gap-3">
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
        )}
      </Modal>

      {/* ── Delete Confirm ──────────────────────────────────── */}
      <ConfirmDialog
        isOpen={deleteId !== null}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        title="Delete Production Order"
        message="Are you sure you want to delete this production order? If it was completed, inventory will be reversed."
      />
    </div>
  );
}
