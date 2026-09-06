import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Search, Eye, Edit2, Trash2, ArrowRightLeft, X, ArrowRight } from 'lucide-react';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';

interface InventoryItem { id: number; name: string; code: string; unit: string; currentStock: number; }

interface TItem {
  id?:      number;
  itemId:   number | '';
  itemName?: string;
  unit?:    string;
  quantity: number | '';
}

interface InventoryTransfer {
  id:             number;
  transferNumber: string;
  date:           string;
  fromLocation:   string;
  toLocation:     string;
  notes?:         string | null;
  items:          (TItem & { item?: { name: string; unit: string; code: string } })[];
}

const toDate   = (d: string) => d ? new Date(d).toLocaleDateString('en-GB') : '-';
const emptyRow = (): TItem  => ({ itemId: '', quantity: '' });

// Suggested locations for quick select
const LOCATIONS = ['Main Warehouse', 'Workshop', 'Showroom', 'Store Room', 'Site A', 'Site B'];

export default function InventoryTransfers() {
  const [transfers, setTransfers] = useState<InventoryTransfer[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading,   setLoading]   = useState(true);
  const [search,    setSearch]    = useState('');

  const [showForm, setShowForm] = useState(false);
  const [showView, setShowView] = useState(false);
  const [editing,  setEditing]  = useState<InventoryTransfer | null>(null);
  const [viewing,  setViewing]  = useState<InventoryTransfer | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [saving,   setSaving]   = useState(false);

  // form
  const [formDate,  setFormDate]  = useState('');
  const [formFrom,  setFormFrom]  = useState('');
  const [formTo,    setFormTo]    = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formItems, setFormItems] = useState<TItem[]>([emptyRow()]);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const [tRes, iRes] = await Promise.all([
        api.get('/inventory-transfers'),
        api.get('/inventory'),
      ]);
      setTransfers(tRes.data);
      setInventory(iRes.data.filter((i: any) => i.isActive));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  // ── item helpers ────────────────────────────────────────────
  const updateItem = (idx: number, field: keyof TItem, val: any) => {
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

  const addItem    = () => setFormItems(p => [...p, emptyRow()]);
  const removeItem = (i: number) => setFormItems(p => p.filter((_, idx) => idx !== i));

  const totalQty = formItems.reduce((s, r) => s + Number(r.quantity || 0), 0);

  // ── open helpers ────────────────────────────────────────────
  const openCreate = () => {
    setEditing(null);
    setFormDate(new Date().toISOString().split('T')[0]);
    setFormFrom(''); setFormTo(''); setFormNotes('');
    setFormItems([emptyRow()]);
    setShowForm(true);
  };

  const openEdit = (t: InventoryTransfer) => {
    setEditing(t);
    setFormDate(t.date.split('T')[0]);
    setFormFrom(t.fromLocation);
    setFormTo(t.toLocation);
    setFormNotes(t.notes || '');
    setFormItems(t.items.map(it => ({
      id:       it.id,
      itemId:   it.itemId,
      itemName: it.item?.name,
      unit:     it.item?.unit,
      quantity: it.quantity,
    })));
    setShowForm(true);
  };

  const openView = (t: InventoryTransfer) => { setViewing(t); setShowView(true); };

  // ── save ────────────────────────────────────────────────────
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formFrom.trim()) return alert('Please enter the "From" location.');
    if (!formTo.trim())   return alert('Please enter the "To" location.');
    if (formFrom.trim().toLowerCase() === formTo.trim().toLowerCase())
      return alert('"From" and "To" locations cannot be the same.');
    if (formItems.some(i => !i.itemId))
      return alert('Please select an item for all rows.');
    if (formItems.some(i => !i.quantity || Number(i.quantity) <= 0))
      return alert('Please enter a valid quantity for all rows.');

    // duplicate item check
    const ids = formItems.map(i => i.itemId);
    if (new Set(ids).size !== ids.length)
      return alert('Duplicate items found. Please merge them into one row.');

    setSaving(true);
    try {
      const payload = {
        date:         formDate,
        fromLocation: formFrom.trim(),
        toLocation:   formTo.trim(),
        notes:        formNotes || null,
        items:        formItems.map(i => ({
          itemId:   i.itemId,
          quantity: Number(i.quantity),
        })),
      };
      if (editing) await api.put(`/inventory-transfers/${editing.id}`, payload);
      else         await api.post('/inventory-transfers', payload);
      setShowForm(false);
      await load();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save');
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    await api.delete(`/inventory-transfers/${deleteId}`);
    setDeleteId(null);
    await load();
  };

  // ── filtered ────────────────────────────────────────────────
  const filtered = transfers.filter(t =>
    !search ||
    t.transferNumber.toLowerCase().includes(search.toLowerCase()) ||
    t.fromLocation.toLowerCase().includes(search.toLowerCase()) ||
    t.toLocation.toLowerCase().includes(search.toLowerCase())
  );

  // ── summary cards ───────────────────────────────────────────
  const totalTransfers = transfers.length;
  const totalItemsMoved = transfers.reduce(
    (s, t) => s + t.items.reduce((ss, i) => ss + Number(i.quantity), 0), 0
  );
  const uniqueLocations = new Set([
    ...transfers.map(t => t.fromLocation),
    ...transfers.map(t => t.toLocation),
  ]).size;
  const thisMonth = transfers.filter(t => {
    const d = new Date(t.date);
    const now = new Date();
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  }).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Inventory Transfers</h1>
          <p className="text-sm text-gray-500 mt-1">Move stock between locations and warehouses</p>
        </div>
        <button onClick={openCreate}
          className="flex items-center gap-2 bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 transition-colors">
          <Plus size={18} /> New Transfer
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Transfers',  value: totalTransfers,                       sub: 'All time',         color: 'blue'   },
          { label: 'This Month',       value: thisMonth,                             sub: 'Transfers',        color: 'purple' },
          { label: 'Total Qty Moved',  value: totalItemsMoved.toLocaleString(),      sub: 'Units transferred', color: 'orange' },
          { label: 'Locations',        value: uniqueLocations,                       sub: 'Unique locations', color: 'green'  },
        ].map(c => (
          <div key={c.label} className="bg-white rounded-xl border border-gray-200 p-4">
            <p className="text-sm text-gray-500">{c.label}</p>
            <p className={`text-2xl font-bold text-${c.color}-600 mt-1`}>{c.value}</p>
            <p className="text-xs text-gray-400 mt-1">{c.sub}</p>
          </div>
        ))}
      </div>

      {/* Search */}
      <div className="bg-white rounded-xl border border-gray-200 p-4">
        <div className="relative max-w-sm">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search by transfer # or location…"
            className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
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
            <ArrowRightLeft size={40} className="mb-2 opacity-30" />
            <p className="text-sm">No transfers found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  {['Transfer #','Date','From','','To','Items','Total Qty','Notes','Actions'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map(t => {
                  const qty = t.items.reduce((s, i) => s + Number(i.quantity), 0);
                  return (
                    <tr key={t.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3 font-medium text-red-600 whitespace-nowrap">{t.transferNumber}</td>
                      <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{toDate(t.date)}</td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-1 bg-orange-50 text-orange-700 rounded-lg text-xs font-medium">{t.fromLocation}</span>
                      </td>
                      <td className="px-2 py-3 text-gray-300">
                        <ArrowRight size={16} />
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-1 bg-green-50 text-green-700 rounded-lg text-xs font-medium">{t.toLocation}</span>
                      </td>
                      <td className="px-4 py-3 text-center text-gray-600">{t.items.length}</td>
                      <td className="px-4 py-3 text-center font-semibold text-gray-900">{qty.toLocaleString()}</td>
                      <td className="px-4 py-3 text-gray-400 max-w-[140px] truncate text-xs">{t.notes || '-'}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <button onClick={() => openView(t)}       className="p-1.5 text-gray-400 hover:text-red-600  hover:bg-red-50  rounded-lg transition-colors"><Eye   size={15}/></button>
                          <button onClick={() => openEdit(t)}       className="p-1.5 text-gray-400 hover:text-green-600 hover:bg-green-50 rounded-lg transition-colors"><Edit2 size={15}/></button>
                          <button onClick={() => setDeleteId(t.id)} className="p-1.5 text-gray-400 hover:text-red-600   hover:bg-red-50   rounded-lg transition-colors"><Trash2 size={15}/></button>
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
        title={editing ? 'Edit Inventory Transfer' : 'New Inventory Transfer'} size="xl">
        <form onSubmit={handleSave} className="space-y-5">

          {/* Date */}
          <div className="w-48">
            <label className="block text-sm font-medium text-gray-700 mb-1">Date *</label>
            <input type="date" required value={formDate} onChange={e => setFormDate(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
          </div>

          {/* From → To */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">From Location *</label>
              <input list="locations-from" value={formFrom} onChange={e => setFormFrom(e.target.value)}
                placeholder="e.g. Main Warehouse"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
              <datalist id="locations-from">
                {LOCATIONS.map(l => <option key={l} value={l} />)}
              </datalist>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">To Location *</label>
              <input list="locations-to" value={formTo} onChange={e => setFormTo(e.target.value)}
                placeholder="e.g. Workshop"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
              <datalist id="locations-to">
                {LOCATIONS.map(l => <option key={l} value={l} />)}
              </datalist>
            </div>
          </div>

          {/* Location preview badge */}
          {formFrom && formTo && (
            <div className="flex items-center gap-3 bg-red-50 border border-red-100 rounded-lg px-4 py-2 text-sm">
              <span className="px-2 py-0.5 bg-orange-100 text-orange-700 rounded font-medium">{formFrom}</span>
              <ArrowRight size={16} className="text-red-400" />
              <span className="px-2 py-0.5 bg-green-100 text-green-700 rounded font-medium">{formTo}</span>
            </div>
          )}

          {/* Line Items */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-medium text-gray-700">Items to Transfer</label>
              <button type="button" onClick={addItem}
                className="flex items-center gap-1 text-sm text-red-600 hover:text-red-700">
                <Plus size={14} /> Add Row
              </button>
            </div>
            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    {['Item','Code','Current Stock','Quantity to Move','Unit',''].map(h => (
                      <th key={h} className="px-3 py-2 text-left text-xs font-semibold text-gray-500">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {formItems.map((row, idx) => {
                    const inv = row.itemId ? inventory.find(i => i.id === Number(row.itemId)) : null;
                    return (
                      <tr key={idx}>
                        <td className="px-2 py-1.5 min-w-[160px]">
                          <select value={row.itemId} onChange={e => updateItem(idx, 'itemId', Number(e.target.value))}
                            className="w-full border border-gray-300 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-red-500">
                            <option value="">Select item…</option>
                            {inventory.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
                          </select>
                        </td>
                        <td className="px-2 py-1.5 w-20 text-xs text-gray-500">{inv?.code || '—'}</td>
                        <td className="px-2 py-1.5 w-28">
                          {inv ? (
                            <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                              inv.currentStock <= 0
                                ? 'bg-red-100 text-red-600'
                                : inv.currentStock < 10
                                ? 'bg-yellow-100 text-yellow-700'
                                : 'bg-green-100 text-green-700'
                            }`}>
                              {inv.currentStock} {inv.unit}
                            </span>
                          ) : <span className="text-gray-300 text-xs">—</span>}
                        </td>
                        <td className="px-2 py-1.5 w-28">
                          <input type="number" min="0.01" step="any" value={row.quantity}
                            onChange={e => updateItem(idx, 'quantity', e.target.value)}
                            className="w-full border border-gray-300 rounded px-2 py-1 text-xs text-right focus:outline-none focus:ring-1 focus:ring-red-500" />
                        </td>
                        <td className="px-2 py-1.5 w-14 text-xs text-gray-500">{row.unit || inv?.unit || '—'}</td>
                        <td className="px-2 py-1.5 w-8">
                          {formItems.length > 1 && (
                            <button type="button" onClick={() => removeItem(idx)} className="text-red-400 hover:text-red-600">
                              <X size={14} />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                {formItems.length > 1 && (
                  <tfoot className="bg-gray-50 border-t border-gray-200">
                    <tr>
                      <td colSpan={3} className="px-3 py-2 text-xs font-semibold text-gray-500">Total Qty</td>
                      <td className="px-3 py-2 text-right font-bold text-gray-900 pr-4">{totalQty}</td>
                      <td colSpan={2} />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
            <textarea value={formNotes} onChange={e => setFormNotes(e.target.value)} rows={2}
              placeholder="Reason for transfer, reference, etc."
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowForm(false)}
              className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm">
              Cancel
            </button>
            <button type="submit" disabled={saving}
              className="px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm disabled:opacity-50">
              {saving ? 'Saving…' : editing ? 'Update Transfer' : 'Create Transfer'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── View Modal ──────────────────────────────────────── */}
      <Modal isOpen={showView} onClose={() => setShowView(false)} title="Transfer Details" size="lg">
        {viewing && (
          <div className="space-y-5">
            {/* Header strip */}
            <div className="grid grid-cols-2 gap-4 bg-gray-50 rounded-lg p-4 text-sm">
              <div>
                <span className="text-gray-500 block">Transfer #</span>
                <span className="font-semibold text-red-600">{viewing.transferNumber}</span>
              </div>
              <div>
                <span className="text-gray-500 block">Date</span>
                <span className="font-medium">{toDate(viewing.date)}</span>
              </div>
            </div>

            {/* Route */}
            <div className="flex items-center gap-4 bg-red-50 border border-red-100 rounded-xl px-5 py-4">
              <div className="text-center flex-1">
                <p className="text-xs text-gray-500 mb-1">From</p>
                <span className="px-3 py-1.5 bg-orange-100 text-orange-700 rounded-lg text-sm font-semibold">
                  {viewing.fromLocation}
                </span>
              </div>
              <ArrowRight size={22} className="text-red-400 shrink-0" />
              <div className="text-center flex-1">
                <p className="text-xs text-gray-500 mb-1">To</p>
                <span className="px-3 py-1.5 bg-green-100 text-green-700 rounded-lg text-sm font-semibold">
                  {viewing.toLocation}
                </span>
              </div>
            </div>

            {/* Items */}
            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    {['#','Item','Code','Quantity','Unit'].map(h => (
                      <th key={h} className="px-4 py-2 text-left text-xs font-semibold text-gray-500">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {viewing.items.map((it, idx) => (
                    <tr key={idx} className="hover:bg-gray-50">
                      <td className="px-4 py-2 text-gray-400">{idx + 1}</td>
                      <td className="px-4 py-2 font-medium text-gray-900">{it.item?.name}</td>
                      <td className="px-4 py-2 text-gray-400 text-xs font-mono">{it.item?.code}</td>
                      <td className="px-4 py-2 font-bold text-gray-900">{Number(it.quantity).toLocaleString()}</td>
                      <td className="px-4 py-2 text-gray-500">{it.item?.unit}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-gray-50 border-t border-gray-200">
                  <tr>
                    <td colSpan={3} className="px-4 py-2 text-xs font-semibold text-gray-500">Total</td>
                    <td className="px-4 py-2 font-bold text-gray-900">
                      {viewing.items.reduce((s, i) => s + Number(i.quantity), 0).toLocaleString()}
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
        title="Delete Inventory Transfer"
        message="Are you sure you want to delete this transfer record? This action cannot be undone."
      />
    </div>
  );
}
