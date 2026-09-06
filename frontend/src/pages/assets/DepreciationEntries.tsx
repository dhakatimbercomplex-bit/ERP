import React, { useEffect, useState, useCallback } from 'react';
import {
  Plus, Search, Edit2, Trash2, TrendingDown,
  ChevronDown, Calculator, AlertTriangle,
} from 'lucide-react';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';

interface FixedAsset {
  id: number; code: string; name: string; category: string | null;
  purchasePrice: number; currentValue: number; residualValue: number; usefulLife: number;
  depreciationMethod: string;
}
interface DepreciationEntry {
  id:        number;
  assetId:   number;
  asset:     { code: string; name: string; category: string | null };
  date:      string;
  amount:    number;
  bookValue: number;
  notes?:    string | null;
  createdAt: string;
}

const fmt    = (n: number) => (n ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const toDate = (d: string) => d ? new Date(d).toLocaleDateString('en-GB') : '—';

export default function DepreciationEntries() {
  const [entries,  setEntries]  = useState<DepreciationEntry[]>([]);
  const [assets,   setAssets]   = useState<FixedAsset[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [search,   setSearch]   = useState('');
  const [assetFilter, setAssetFilter] = useState<number | ''>('');

  const [showForm, setShowForm] = useState(false);
  const [editing,  setEditing]  = useState<DepreciationEntry | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [saving,   setSaving]   = useState(false);

  // form
  const [formAsset,  setFormAsset]  = useState<number | ''>('');
  const [formDate,   setFormDate]   = useState('');
  const [formAmount, setFormAmount] = useState<number | ''>('');
  const [formNotes,  setFormNotes]  = useState('');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const [eRes, aRes] = await Promise.all([
        api.get('/depreciation'),
        api.get('/fixed-assets'),
      ]);
      setEntries(eRes.data);
      setAssets(aRes.data.filter((a: any) => a.isActive));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  // selected asset details for helpers
  const selectedAsset = assets.find(a => a.id === Number(formAsset));
  const annualDep = selectedAsset
    ? (selectedAsset.purchasePrice - selectedAsset.residualValue) / selectedAsset.usefulLife
    : 0;
  const monthlyDep = annualDep / 12;

  const openCreate = () => {
    setEditing(null);
    setFormAsset(''); setFormDate(new Date().toISOString().split('T')[0]);
    setFormAmount(''); setFormNotes('');
    setShowForm(true);
  };

  const openEdit = (e: DepreciationEntry) => {
    setEditing(e);
    setFormAsset(e.assetId);
    setFormDate(e.date.split('T')[0]);
    setFormAmount(e.amount);
    setFormNotes(e.notes || '');
    setShowForm(true);
  };

  const handleSave = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!formAsset)  return alert('Please select an asset.');
    if (!formAmount || Number(formAmount) <= 0)
      return alert('Please enter a valid depreciation amount.');
    setSaving(true);
    try {
      const payload = {
        assetId: formAsset,
        date:    formDate,
        amount:  Number(formAmount),
        notes:   formNotes || null,
      };
      if (editing) await api.put(`/depreciation/${editing.id}`, payload);
      else         await api.post('/depreciation', payload);
      setShowForm(false);
      await load();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save');
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    await api.delete(`/depreciation/${deleteId}`);
    setDeleteId(null);
    await load();
  };

  // filtered
  const filtered = entries.filter(e => {
    const matchS = !search ||
      e.asset.name.toLowerCase().includes(search.toLowerCase()) ||
      e.asset.code.toLowerCase().includes(search.toLowerCase());
    const matchA = !assetFilter || e.assetId === Number(assetFilter);
    return matchS && matchA;
  });

  // summary
  const totalEntries = entries.length;
  const totalDeprec  = entries.reduce((s, e) => s + e.amount, 0);
  const thisYear     = entries.filter(e => new Date(e.date).getFullYear() === new Date().getFullYear())
    .reduce((s, e) => s + e.amount, 0);
  const thisMonth    = entries.filter(e => {
    const d = new Date(e.date); const n = new Date();
    return d.getMonth() === n.getMonth() && d.getFullYear() === n.getFullYear();
  }).reduce((s, e) => s + e.amount, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Depreciation Entries</h1>
          <p className="text-sm text-gray-500 mt-1">Record periodic depreciation for fixed assets</p>
        </div>
        <button onClick={openCreate}
          className="flex items-center gap-2 bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 transition-colors">
          <Plus size={18} /> Record Depreciation
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Entries',    value: totalEntries,              sub: 'All time',     color: 'blue'   },
          { label: 'This Month',       value: `৳ ${fmt(thisMonth)}`,     sub: 'Depreciation', color: 'orange' },
          { label: 'This Year',        value: `৳ ${fmt(thisYear)}`,      sub: 'Depreciation', color: 'purple' },
          { label: 'Total Recorded',   value: `৳ ${fmt(totalDeprec)}`,   sub: 'All time',     color: 'red'    },
        ].map(c => (
          <div key={c.label} className="bg-white rounded-xl border border-gray-200 p-4">
            <p className="text-sm text-gray-500">{c.label}</p>
            <p className={`text-xl font-bold text-${c.color}-600 mt-1`}>{c.value}</p>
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
              placeholder="Search by asset name or code…"
              className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
          </div>
          <div className="relative">
            <select value={assetFilter}
              onChange={e => setAssetFilter(e.target.value ? Number(e.target.value) : '')}
              className="appearance-none pl-3 pr-8 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
              <option value="">All Assets</option>
              {assets.map(a => <option key={a.id} value={a.id}>{a.code} — {a.name}</option>)}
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
            <TrendingDown size={40} className="mb-2 opacity-30" />
            <p className="text-sm">No depreciation entries found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  {['Date','Asset Code','Asset Name','Category','Depr. Amount','Book Value After','Notes','Actions'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map(e => (
                  <tr key={e.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{toDate(e.date)}</td>
                    <td className="px-4 py-3 font-mono text-xs text-red-600">{e.asset.code}</td>
                    <td className="px-4 py-3 font-medium text-gray-900">{e.asset.name}</td>
                    <td className="px-4 py-3">
                      {e.asset.category ? (
                        <span className="px-2 py-0.5 bg-purple-50 text-purple-700 rounded text-xs">{e.asset.category}</span>
                      ) : <span className="text-gray-400">—</span>}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-orange-600 whitespace-nowrap">
                      ৳ {fmt(e.amount)}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-green-700 whitespace-nowrap">
                      ৳ {fmt(e.bookValue)}
                    </td>
                    <td className="px-4 py-3 text-gray-400 text-xs max-w-[140px] truncate">{e.notes || '—'}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <button onClick={() => openEdit(e)}       className="p-1.5 text-gray-400 hover:text-green-600 hover:bg-green-50 rounded-lg transition-colors"><Edit2 size={15}/></button>
                        <button onClick={() => setDeleteId(e.id)} className="p-1.5 text-gray-400 hover:text-red-600   hover:bg-red-50   rounded-lg transition-colors"><Trash2 size={15}/></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-orange-50 border-t border-gray-200">
                <tr>
                  <td colSpan={4} className="px-4 py-2 text-xs font-semibold text-orange-700">Total (filtered)</td>
                  <td className="px-4 py-2 text-right font-bold text-orange-700 whitespace-nowrap">
                    ৳ {fmt(filtered.reduce((s, e) => s + e.amount, 0))}
                  </td>
                  <td colSpan={3} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* ── Create / Edit Modal ─────────────────────────────── */}
      <Modal isOpen={showForm} onClose={() => setShowForm(false)}
        title={editing ? 'Edit Depreciation Entry' : 'Record Depreciation'} size="md">
        <form onSubmit={handleSave} className="space-y-4">

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Asset *</label>
            <select required value={formAsset}
              onChange={e => setFormAsset(e.target.value ? Number(e.target.value) : '')}
              disabled={!!editing}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 disabled:bg-gray-50">
              <option value="">Select asset…</option>
              {assets.map(a => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.name} (Book: ৳ {fmt(a.currentValue)})
                </option>
              ))}
            </select>
          </div>

          {/* Asset info + calculator */}
          {selectedAsset && (
            <div className="bg-red-50 border border-red-100 rounded-lg p-3 space-y-2 text-sm">
              <div className="flex justify-between text-red-800">
                <span>Purchase Price</span>
                <span className="font-medium">৳ {fmt(selectedAsset.purchasePrice)}</span>
              </div>
              <div className="flex justify-between text-red-800">
                <span>Current Book Value</span>
                <span className="font-semibold">৳ {fmt(selectedAsset.currentValue)}</span>
              </div>
              <div className="flex justify-between text-red-800">
                <span>Residual Value</span>
                <span>৳ {fmt(selectedAsset.residualValue)}</span>
              </div>
              <div className="border-t border-red-200 pt-2">
                <p className="text-red-600 font-semibold mb-1 flex items-center gap-1">
                  <Calculator size={13} /> {selectedAsset.depreciationMethod} schedule
                </p>
                <div className="flex gap-3 text-red-700">
                  <button type="button"
                    onClick={() => setFormAmount(parseFloat(annualDep.toFixed(2)))}
                    className="flex-1 py-1 bg-red-100 hover:bg-red-200 rounded text-xs font-medium transition-colors">
                    Annual: ৳ {fmt(annualDep)}
                  </button>
                  <button type="button"
                    onClick={() => setFormAmount(parseFloat(monthlyDep.toFixed(2)))}
                    className="flex-1 py-1 bg-red-100 hover:bg-red-200 rounded text-xs font-medium transition-colors">
                    Monthly: ৳ {fmt(monthlyDep)}
                  </button>
                </div>
              </div>
            </div>
          )}

          {selectedAsset && Number(formAmount) > 0 &&
            Number(formAmount) > selectedAsset.currentValue - selectedAsset.residualValue && (
            <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-sm text-amber-800">
              <AlertTriangle size={15} className="shrink-0 mt-0.5" />
              Amount exceeds remaining depreciable value (৳ {fmt(selectedAsset.currentValue - selectedAsset.residualValue)}).
              Book value will be capped at residual value.
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Date *</label>
              <input type="date" required value={formDate} onChange={e => setFormDate(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Depreciation Amount (৳) *</label>
              <input type="number" required min="0.01" step="any" value={formAmount}
                onChange={e => setFormAmount(e.target.value === '' ? '' : Number(e.target.value))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
          </div>

          {/* Preview new book value */}
          {selectedAsset && Number(formAmount) > 0 && (
            <div className="flex justify-between items-center bg-green-50 border border-green-100 rounded-lg px-4 py-2 text-sm">
              <span className="text-gray-600">New Book Value after entry</span>
              <span className="font-bold text-green-700">
                ৳ {fmt(Math.max(selectedAsset.currentValue - Number(formAmount), selectedAsset.residualValue))}
              </span>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
            <textarea value={formNotes} onChange={e => setFormNotes(e.target.value)} rows={2}
              placeholder="e.g. Monthly depreciation — May 2026"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowForm(false)}
              className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm">Cancel</button>
            <button type="submit" disabled={saving}
              className="px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm disabled:opacity-50">
              {saving ? 'Saving…' : editing ? 'Update Entry' : 'Record Entry'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={deleteId !== null}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        title="Delete Depreciation Entry"
        message="This will delete the entry and restore the asset's book value by the depreciated amount."
      />
    </div>
  );
}
