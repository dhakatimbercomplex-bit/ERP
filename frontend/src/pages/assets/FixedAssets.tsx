import React, { useEffect, useState, useCallback } from 'react';
import {
  Plus, Search, Eye, Edit2, Trash2, Building2,
  ChevronDown, TrendingDown, Tag, Calendar,
} from 'lucide-react';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';

interface DepreciationEntry {
  id: number; date: string; amount: number; bookValue: number; notes?: string;
}
interface FixedAsset {
  id:                 number;
  code:               string;
  name:               string;
  category:           string | null;
  purchaseDate:       string | null;
  purchasePrice:      number;
  currentValue:       number;
  depreciationMethod: string;
  usefulLife:         number;
  residualValue:      number;
  location:           string | null;
  isActive:           boolean;
  depreciationEntries: DepreciationEntry[];
}

const CATEGORIES         = ['Machinery', 'Vehicle', 'Furniture', 'Equipment', 'Building', 'Land', 'Computer', 'Tools', 'Other'];
const DEPRECIATION_METHODS = ['Straight Line', 'Declining Balance', 'Units of Production'];

const fmt    = (n: number) => (n ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const toDate = (d: string | null) => d ? new Date(d).toLocaleDateString('en-GB') : '—';

export default function FixedAssets() {
  const [assets,  setAssets]  = useState<FixedAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [search,  setSearch]  = useState('');
  const [catFilter, setCatFilter] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [showView, setShowView] = useState(false);
  const [editing,  setEditing]  = useState<FixedAsset | null>(null);
  const [viewing,  setViewing]  = useState<FixedAsset | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [saving,   setSaving]   = useState(false);

  // form
  const [formName,    setFormName]    = useState('');
  const [formCat,     setFormCat]     = useState('');
  const [formDate,    setFormDate]    = useState('');
  const [formPrice,   setFormPrice]   = useState<number | ''>(0);
  const [formValue,   setFormValue]   = useState<number | ''>(0);
  const [formMethod,  setFormMethod]  = useState('Straight Line');
  const [formLife,    setFormLife]    = useState<number | ''>(5);
  const [formResidual,setFormResidual]= useState<number | ''>(0);
  const [formLocation,setFormLocation]= useState('');
  const [formActive,  setFormActive]  = useState(true);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/fixed-assets');
      setAssets(res.data);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  // annual straight-line depreciation helper
  const annualDep = (price: number, residual: number, life: number) =>
    life > 0 ? (price - residual) / life : 0;

  const openCreate = () => {
    setEditing(null);
    setFormName(''); setFormCat(''); setFormDate('');
    setFormPrice(0); setFormValue(0); setFormMethod('Straight Line');
    setFormLife(5); setFormResidual(0); setFormLocation(''); setFormActive(true);
    setShowForm(true);
  };

  const openEdit = (a: FixedAsset) => {
    setEditing(a);
    setFormName(a.name); setFormCat(a.category || '');
    setFormDate(a.purchaseDate ? a.purchaseDate.split('T')[0] : '');
    setFormPrice(a.purchasePrice); setFormValue(a.currentValue);
    setFormMethod(a.depreciationMethod); setFormLife(a.usefulLife);
    setFormResidual(a.residualValue); setFormLocation(a.location || '');
    setFormActive(a.isActive);
    setShowForm(true);
  };

  const openView = (a: FixedAsset) => { setViewing(a); setShowView(true); };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: formName, category: formCat || null,
        purchaseDate: formDate || null,
        purchasePrice: Number(formPrice || 0),
        currentValue:  Number(formValue  || 0),
        depreciationMethod: formMethod,
        usefulLife:    Number(formLife    || 5),
        residualValue: Number(formResidual|| 0),
        location:      formLocation || null,
        isActive:      formActive,
      };
      if (editing) await api.put(`/fixed-assets/${editing.id}`, payload);
      else         await api.post('/fixed-assets', payload);
      setShowForm(false);
      await load();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save');
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    await api.delete(`/fixed-assets/${deleteId}`);
    setDeleteId(null);
    await load();
  };

  const filtered = assets.filter(a => {
    const matchS = !search ||
      a.code.toLowerCase().includes(search.toLowerCase()) ||
      a.name.toLowerCase().includes(search.toLowerCase());
    const matchC = !catFilter || a.category === catFilter;
    return matchS && matchC;
  });

  // summary cards
  const totalAssets    = assets.length;
  const totalCost      = assets.reduce((s, a) => s + a.purchasePrice, 0);
  const totalBookValue = assets.reduce((s, a) => s + a.currentValue, 0);
  const totalDeprec    = totalCost - totalBookValue;

  const categories = Array.from(new Set(assets.map(a => a.category).filter(Boolean)));

  // depreciation % helper
  const depPct = (a: FixedAsset) =>
    a.purchasePrice > 0
      ? Math.round(((a.purchasePrice - a.currentValue) / a.purchasePrice) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Fixed Assets</h1>
          <p className="text-sm text-gray-500 mt-1">Manage company assets and track depreciation</p>
        </div>
        <button onClick={openCreate}
          className="flex items-center gap-2 bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 transition-colors">
          <Plus size={18} /> New Asset
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Assets',    value: totalAssets,             sub: 'Registered',        color: 'blue'   },
          { label: 'Total Cost',      value: `৳ ${fmt(totalCost)}`,   sub: 'Purchase price',    color: 'purple' },
          { label: 'Book Value',      value: `৳ ${fmt(totalBookValue)}`,sub: 'Current value',   color: 'green'  },
          { label: 'Total Depr.',     value: `৳ ${fmt(totalDeprec)}`, sub: 'Accumulated',       color: 'orange' },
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
              placeholder="Search by code or name…"
              className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
          </div>
          <div className="relative">
            <select value={catFilter} onChange={e => setCatFilter(e.target.value)}
              className="appearance-none pl-3 pr-8 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
              <option value="">All Categories</option>
              {categories.map(c => <option key={c!}>{c}</option>)}
            </select>
            <ChevronDown size={14} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* Asset Cards Grid */}
      {loading ? (
        <div className="flex items-center justify-center h-48">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-red-600" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-48 text-gray-400 bg-white rounded-xl border border-gray-200">
          <Building2 size={40} className="mb-2 opacity-30" />
          <p className="text-sm">No assets found</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map(a => {
            const pct     = depPct(a);
            const annDep  = annualDep(a.purchasePrice, a.residualValue, a.usefulLife);
            return (
              <div key={a.id} className={`bg-white rounded-xl border-2 p-5 hover:shadow-md transition-all ${a.isActive ? 'border-gray-200' : 'border-gray-100 opacity-60'}`}>
                {/* top row */}
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 bg-red-100 rounded-lg flex items-center justify-center">
                      <Building2 size={18} className="text-red-600" />
                    </div>
                    <div>
                      <span className="text-xs font-mono text-gray-400">{a.code}</span>
                      <p className="font-semibold text-gray-900 text-sm leading-tight">{a.name}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button onClick={() => openView(a)}       className="p-1.5 text-gray-400 hover:text-red-600  hover:bg-red-50  rounded-lg"><Eye   size={14}/></button>
                    <button onClick={() => openEdit(a)}       className="p-1.5 text-gray-400 hover:text-green-600 hover:bg-green-50 rounded-lg"><Edit2 size={14}/></button>
                    <button onClick={() => setDeleteId(a.id)} className="p-1.5 text-gray-400 hover:text-red-600   hover:bg-red-50   rounded-lg"><Trash2 size={14}/></button>
                  </div>
                </div>

                {/* meta chips */}
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {a.category && (
                    <span className="flex items-center gap-1 px-2 py-0.5 bg-purple-50 text-purple-700 rounded text-xs">
                      <Tag size={10}/>{a.category}
                    </span>
                  )}
                  {a.purchaseDate && (
                    <span className="flex items-center gap-1 px-2 py-0.5 bg-gray-100 text-gray-600 rounded text-xs">
                      <Calendar size={10}/>{toDate(a.purchaseDate)}
                    </span>
                  )}
                  <span className={`px-2 py-0.5 rounded text-xs font-medium ${a.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                    {a.isActive ? 'Active' : 'Disposed'}
                  </span>
                </div>

                {/* value row */}
                <div className="grid grid-cols-2 gap-2 mb-3 text-sm">
                  <div className="bg-gray-50 rounded-lg p-2">
                    <p className="text-xs text-gray-400">Purchase Price</p>
                    <p className="font-semibold text-gray-800">৳ {fmt(a.purchasePrice)}</p>
                  </div>
                  <div className="bg-green-50 rounded-lg p-2">
                    <p className="text-xs text-gray-400">Book Value</p>
                    <p className="font-semibold text-green-700">৳ {fmt(a.currentValue)}</p>
                  </div>
                </div>

                {/* depreciation progress bar */}
                <div className="mb-2">
                  <div className="flex justify-between text-xs text-gray-500 mb-1">
                    <span className="flex items-center gap-1"><TrendingDown size={11}/> Depreciated</span>
                    <span>{pct}%</span>
                  </div>
                  <div className="w-full bg-gray-100 rounded-full h-1.5">
                    <div
                      className={`h-1.5 rounded-full transition-all ${pct >= 80 ? 'bg-red-500' : pct >= 50 ? 'bg-orange-400' : 'bg-red-500'}`}
                      style={{ width: `${Math.min(pct, 100)}%` }}
                    />
                  </div>
                </div>

                {/* footer */}
                <div className="flex justify-between text-xs text-gray-400 pt-2 border-t border-gray-100">
                  <span>{a.depreciationMethod}</span>
                  <span>৳ {fmt(annDep)}/yr · {a.usefulLife}yr life</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Create / Edit Modal ─────────────────────────────── */}
      <Modal isOpen={showForm} onClose={() => setShowForm(false)}
        title={editing ? `Edit Asset — ${editing.code}` : 'New Fixed Asset'} size="lg">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Asset Name *</label>
              <input required value={formName} onChange={e => setFormName(e.target.value)}
                placeholder="e.g. CNC Wood Router"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
              <select value={formCat} onChange={e => setFormCat(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                <option value="">Select category…</option>
                {CATEGORIES.map(c => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Purchase Date</label>
              <input type="date" value={formDate} onChange={e => setFormDate(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Purchase Price (৳) *</label>
              <input type="number" required min="0" step="any" value={formPrice}
                onChange={e => {
                  const v = Number(e.target.value);
                  setFormPrice(v);
                  if (!editing) setFormValue(v); // auto-fill current value on create
                }}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Current Book Value (৳)</label>
              <input type="number" min="0" step="any" value={formValue}
                onChange={e => setFormValue(Number(e.target.value))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Depreciation Method</label>
              <select value={formMethod} onChange={e => setFormMethod(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                {DEPRECIATION_METHODS.map(m => <option key={m}>{m}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Useful Life (years)
                {Number(formLife) > 0 && (
                  <span className="ml-2 text-xs font-semibold text-red-600 bg-red-50 px-1.5 py-0.5 rounded">
                    {(100 / Number(formLife)).toFixed(2)}%/yr
                  </span>
                )}
              </label>
              <input type="number" min="1" step="1" value={formLife}
                onChange={e => setFormLife(Number(e.target.value))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Residual Value (৳)</label>
              <input type="number" min="0" step="any" value={formResidual}
                onChange={e => setFormResidual(Number(e.target.value))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Location</label>
              <input value={formLocation} onChange={e => setFormLocation(e.target.value)}
                placeholder="e.g. Workshop Floor"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div className="flex items-center gap-2 pt-6">
              <input type="checkbox" id="activeChk" checked={formActive} onChange={e => setFormActive(e.target.checked)}
                className="w-4 h-4 text-red-600 rounded" />
              <label htmlFor="activeChk" className="text-sm text-gray-700">Active (in use)</label>
            </div>
          </div>

          {/* Depreciation preview */}
          {Number(formPrice) > 0 && Number(formLife) > 0 && (
            <div className="bg-red-50 border border-red-100 rounded-lg p-3 text-sm text-red-800">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <strong>Depreciation preview</strong>
                <span className="text-red-500 text-xs">({formMethod})</span>
                <span className="font-bold text-red-700 bg-red-100 px-2 py-0.5 rounded-full text-xs">
                  {(100 / Number(formLife)).toFixed(2)}% / year
                </span>
                <span>·</span>
                <span>৳ {fmt(annualDep(Number(formPrice), Number(formResidual), Number(formLife)))} / year</span>
                <span>·</span>
                <span>৳ {fmt(annualDep(Number(formPrice), Number(formResidual), Number(formLife)) / 12)} / month</span>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowForm(false)}
              className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm">Cancel</button>
            <button type="submit" disabled={saving}
              className="px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm disabled:opacity-50">
              {saving ? 'Saving…' : editing ? 'Update Asset' : 'Add Asset'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── View Modal ──────────────────────────────────────── */}
      <Modal isOpen={showView} onClose={() => setShowView(false)} title="Asset Details" size="lg">
        {viewing && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-gray-50 rounded-xl p-4 text-sm">
              {[
                { label: 'Code',         value: viewing.code },
                { label: 'Name',         value: viewing.name },
                { label: 'Category',     value: viewing.category || '—' },
                { label: 'Purchase Date',value: toDate(viewing.purchaseDate) },
                { label: 'Location',     value: viewing.location || '—' },
                { label: 'Status',       value: viewing.isActive ? 'Active' : 'Disposed' },
              ].map(f => (
                <div key={f.label}>
                  <span className="text-gray-400 block text-xs">{f.label}</span>
                  <span className="font-medium text-gray-900">{f.value}</span>
                </div>
              ))}
            </div>

            {/* Value breakdown */}
            <div className="grid grid-cols-3 gap-3 text-sm">
              <div className="bg-gray-50 rounded-xl p-3 text-center">
                <p className="text-xs text-gray-400 mb-1">Purchase Price</p>
                <p className="font-bold text-gray-800">৳ {fmt(viewing.purchasePrice)}</p>
              </div>
              <div className="bg-orange-50 rounded-xl p-3 text-center">
                <p className="text-xs text-gray-400 mb-1">Accumulated Depr.</p>
                <p className="font-bold text-orange-600">৳ {fmt(viewing.purchasePrice - viewing.currentValue)}</p>
              </div>
              <div className="bg-green-50 rounded-xl p-3 text-center">
                <p className="text-xs text-gray-400 mb-1">Book Value</p>
                <p className="font-bold text-green-700">৳ {fmt(viewing.currentValue)}</p>
              </div>
            </div>

            {/* Depreciation settings */}
            <div className="grid grid-cols-3 gap-3 text-sm">
              <div><span className="text-gray-400 block text-xs">Method</span><span className="font-medium">{viewing.depreciationMethod}</span></div>
              <div><span className="text-gray-400 block text-xs">Useful Life</span><span className="font-medium">{viewing.usefulLife} years</span></div>
              <div><span className="text-gray-400 block text-xs">Residual Value</span><span className="font-medium">৳ {fmt(viewing.residualValue)}</span></div>
            </div>

            {/* Depreciation history */}
            {viewing.depreciationEntries.length > 0 && (
              <div>
                <p className="text-sm font-semibold text-gray-700 mb-2">Depreciation History</p>
                <div className="border border-gray-200 rounded-lg overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50">
                      <tr>
                        {['Date','Amount','Book Value After','Notes'].map(h => (
                          <th key={h} className="px-4 py-2 text-left text-xs font-semibold text-gray-500">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {viewing.depreciationEntries.map(e => (
                        <tr key={e.id} className="hover:bg-gray-50">
                          <td className="px-4 py-2 text-gray-600">{toDate(e.date)}</td>
                          <td className="px-4 py-2 font-medium text-orange-600">৳ {fmt(e.amount)}</td>
                          <td className="px-4 py-2 text-green-700">৳ {fmt(e.bookValue)}</td>
                          <td className="px-4 py-2 text-gray-400 text-xs">{e.notes || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-3">
              <button onClick={() => { setShowView(false); openEdit(viewing); }}
                className="flex items-center gap-2 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm">
                <Edit2 size={14} /> Edit
              </button>
              <button onClick={() => setShowView(false)}
                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm">Close</button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={deleteId !== null}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        title="Delete Fixed Asset"
        message="This will permanently delete the asset and all its depreciation entries."
      />
    </div>
  );
}
