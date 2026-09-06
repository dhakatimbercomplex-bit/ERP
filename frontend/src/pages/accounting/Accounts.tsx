import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Search, Edit2, Trash2, ChevronDown } from 'lucide-react';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';

interface Account {
  id: number; code: string; name: string;
  type: string; subType?: string; isActive: boolean; description?: string;
}

const TYPES    = ['Asset', 'Liability', 'Equity', 'Revenue', 'Expense'];
const typeColor: Record<string, string> = {
  Asset:     'bg-red-100 text-red-700',
  Liability: 'bg-red-100 text-red-700',
  Equity:    'bg-purple-100 text-purple-700',
  Revenue:   'bg-green-100 text-green-700',
  Expense:   'bg-orange-100 text-orange-700',
};

const emptyForm = () => ({ code: '', name: '', type: 'Asset', subType: '', description: '', isActive: true });

export default function Accounts() {
  const [accounts,    setAccounts]    = useState<Account[]>([]);
  const [loading,     setLoading]     = useState(true);
  const [search,      setSearch]      = useState('');
  const [typeFilter,  setTypeFilter]  = useState('');
  const [showForm,    setShowForm]    = useState(false);
  const [editing,     setEditing]     = useState<Account | null>(null);
  const [form,        setForm]        = useState<any>(emptyForm());
  const [deleteId,    setDeleteId]    = useState<number | null>(null);
  const [saving,      setSaving]      = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/accounts');
      setAccounts(res.data);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = accounts.filter(a => {
    const q = search.toLowerCase();
    const matchS = !q || a.code.toLowerCase().includes(q) || a.name.toLowerCase().includes(q);
    const matchT = !typeFilter || a.type === typeFilter;
    return matchS && matchT;
  });

  // Group by type
  const grouped = TYPES.reduce((g, t) => {
    g[t] = filtered.filter(a => a.type === t);
    return g;
  }, {} as Record<string, Account[]>);

  const openCreate = () => { setEditing(null); setForm(emptyForm()); setShowForm(true); };
  const openEdit   = (a: Account) => {
    setEditing(a);
    setForm({ code: a.code, name: a.name, type: a.type, subType: a.subType || '', description: a.description || '', isActive: a.isActive });
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true);
    try {
      if (editing) await api.put(`/accounts/${editing.id}`, form);
      else         await api.post('/accounts', form);
      setShowForm(false); await load();
    } catch (err: any) { alert(err.response?.data?.message || 'Error'); }
    finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try { await api.delete(`/accounts/${deleteId}`); setDeleteId(null); await load(); }
    catch (err: any) { alert(err.response?.data?.message || 'Cannot delete'); setDeleteId(null); }
  };

  const totalByType = (type: string) => accounts.filter(a => a.type === type && a.subType !== 'Header').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Chart of Accounts</h1>
          <p className="text-sm text-gray-500 mt-1">সব হিসাবের তালিকা — Journal Entry-তে ব্যবহার হয়</p>
        </div>
        <button onClick={openCreate}
          className="flex items-center gap-2 bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 text-sm">
          <Plus size={16}/> নতুন Account
        </button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {TYPES.map(t => (
          <div key={t} className="bg-white rounded-xl border border-gray-200 p-3 text-center">
            <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${typeColor[t]}`}>{t}</span>
            <p className="text-xl font-bold text-gray-800 mt-2">{totalByType(t)}</p>
            <p className="text-xs text-gray-400">accounts</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Code বা নাম খুঁজুন…"
            className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
        </div>
        <div className="relative">
          <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}
            className="appearance-none pl-3 pr-8 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
            <option value="">সব ধরন</option>
            {TYPES.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
          <ChevronDown size={13} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
        </div>
      </div>

      {/* Grouped Table */}
      {loading ? (
        <div className="flex justify-center items-center h-40">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-red-600"/>
        </div>
      ) : (
        <div className="space-y-4">
          {TYPES.map(type => {
            const items = grouped[type];
            if (items.length === 0) return null;
            return (
              <div key={type} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                <div className={`px-4 py-2.5 flex items-center justify-between border-b border-gray-100`}>
                  <span className={`px-3 py-1 rounded-full text-xs font-bold ${typeColor[type]}`}>{type}</span>
                  <span className="text-xs text-gray-400">{items.length}টি</span>
                </div>
                <table className="w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      {['Code', 'নাম', 'Sub Type', 'Status', ''].map(h => (
                        <th key={h} className="px-4 py-2 text-left text-xs font-semibold text-gray-500">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {items.map(a => (
                      <tr key={a.id} className={`hover:bg-gray-50 transition-colors ${a.subType === 'Header' ? 'bg-gray-50 font-semibold' : ''}`}>
                        <td className="px-4 py-2.5 font-mono text-xs text-red-600">{a.code}</td>
                        <td className="px-4 py-2.5 text-gray-900">{a.name}</td>
                        <td className="px-4 py-2.5 text-gray-500 text-xs">{a.subType || '—'}</td>
                        <td className="px-4 py-2.5">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${a.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                            {a.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex gap-1">
                            <button onClick={() => openEdit(a)}
                              className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors">
                              <Edit2 size={13}/>
                            </button>
                            <button onClick={() => setDeleteId(a.id)}
                              className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors">
                              <Trash2 size={13}/>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })}
          {filtered.length === 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-12 text-center text-gray-400 text-sm">
              কোনো account পাওয়া যায়নি
            </div>
          )}
        </div>
      )}

      {/* Form Modal */}
      <Modal isOpen={showForm} onClose={() => setShowForm(false)}
        title={editing ? `Edit — ${editing.code}` : 'নতুন Account'} size="md">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Code *</label>
              <input required value={form.code} onChange={e => setForm({...form, code: e.target.value})}
                placeholder="যেমন: 1010"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">ধরন *</label>
              <select required value={form.type} onChange={e => setForm({...form, type: e.target.value})}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                {TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">নাম *</label>
            <input required value={form.name} onChange={e => setForm({...form, name: e.target.value})}
              placeholder="Account এর নাম"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Sub Type</label>
              <input value={form.subType} onChange={e => setForm({...form, subType: e.target.value})}
                placeholder="যেমন: Cash, Loan"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
              <select value={form.isActive} onChange={e => setForm({...form, isActive: e.target.value === 'true'})}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">বিবরণ</label>
            <input value={form.description} onChange={e => setForm({...form, description: e.target.value})}
              placeholder="ঐচ্ছিক"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
          </div>
          <div className="flex justify-end gap-3 pt-1">
            <button type="button" onClick={() => setShowForm(false)}
              className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={saving}
              className="px-5 py-2 bg-red-600 text-white rounded-lg text-sm hover:bg-red-700 disabled:opacity-50">
              {saving ? 'Saving…' : editing ? 'Update' : 'Create'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog isOpen={deleteId !== null} onClose={() => setDeleteId(null)} onConfirm={handleDelete}
        title="Account মুছুন" message="এই account মুছে ফেলবেন? Journal entry-তে ব্যবহার হলে মুছা যাবে না।" />
    </div>
  );
}
