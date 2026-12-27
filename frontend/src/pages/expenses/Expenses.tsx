import React, { useEffect, useState, useRef } from 'react';
import api, { API_BASE_URL } from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';

const DEFAULT_CATEGORIES = [
  'নাস্তা / খাবার',
  'যাতায়াত ভাড়া',
  'বাড়ি ভাড়া',
  'বিদ্যুৎ বিল',
  'পানি বিল',
  'গ্যাস বিল',
  'ইন্টারনেট বিল',
  'মোবাইল বিল',
  'হার্ডওয়্যার',
  'লেকার ও পলিস মালামাল',
  'কাঠ / কাঁচামাল',
  'মেশিনারি রিপেয়ার',
  'অফিস সাপ্লাই',
  'বিজ্ঞাপন / মার্কেটিং',
  'আইনি / পেশাদার',
  'ব্যাংক চার্জ',
  'বিমা',
  'অন্যান্য',
];

const STORAGE_KEY = 'expense_categories';

const MERGED_CAT  = 'লেকার ও পলিস মালামাল';
const OLD_CATS    = ['পলিস মালামাল', 'লেকার মালামাল'];
const OLD_INET    = 'ইন্টারনেট / ফোন';

const loadCategories = (): string[] => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return DEFAULT_CATEGORIES;
    let cats: string[] = JSON.parse(saved);
    let changed = false;

    // Merge old lacquer/polish categories into combined one
    if (cats.some(c => OLD_CATS.includes(c))) {
      cats = cats.filter(c => !OLD_CATS.includes(c));
      if (!cats.includes(MERGED_CAT)) {
        const insertAt = cats.findIndex(c => c === 'হার্ডওয়্যার');
        cats.splice(insertAt + 1, 0, MERGED_CAT);
      }
      changed = true;
    }

    // Split old 'ইন্টারনেট / ফোন' into two separate categories
    if (cats.includes(OLD_INET)) {
      const idx = cats.indexOf(OLD_INET);
      cats.splice(idx, 1, 'ইন্টারনেট বিল', 'মোবাইল বিল');
      changed = true;
    }

    if (changed) saveCategories(cats);
    return cats;
  } catch { return DEFAULT_CATEGORIES; }
};

const saveCategories = (cats: string[]) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cats));
};

const today = new Date().toISOString().split('T')[0];
const empty = { date: today, category: '', description: '', amount: '', bankAccountId: '', paidTo: '', reference: '' };

const fmt     = (n: number) => '৳' + Number(n).toLocaleString('en-BD', { minimumFractionDigits: 2 });
const fmtDate = (d: string) => new Date(d).toLocaleDateString('en-BD');

const Expenses: React.FC = () => {
  const [expenses,     setExpenses]     = useState<any[]>([]);
  const [bankAccounts, setBankAccounts] = useState<any[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [modal,        setModal]        = useState(false);
  const [editing,      setEditing]      = useState<any>(null);
  const [form,         setForm]         = useState<any>(empty);
  const [deleteId,     setDeleteId]     = useState<number | null>(null);
  const [saving,       setSaving]       = useState(false);
  const [filterCat,    setFilterCat]    = useState('');
  const [filterFrom,   setFilterFrom]   = useState('');
  const [filterTo,     setFilterTo]     = useState('');
  const [search,       setSearch]       = useState('');
  const [viewModal,    setViewModal]    = useState(false);
  const [viewing,      setViewing]      = useState<any>(null);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const attachInputRef = useRef<HTMLInputElement>(null);

  // ── Category Management ─────────────────────────────────────
  const [categories,   setCategories]   = useState<string[]>(loadCategories);
  const [catModal,     setCatModal]     = useState(false);
  const [newCatName,   setNewCatName]   = useState('');
  const [deleteCat,    setDeleteCat]    = useState<string | null>(null);
  const [editCat,      setEditCat]      = useState<string | null>(null);
  const [editCatName,  setEditCatName]  = useState('');

  const addCategory = () => {
    const name = newCatName.trim();
    if (!name || categories.includes(name)) return;
    const updated = [...categories, name];
    setCategories(updated);
    saveCategories(updated);
    setNewCatName('');
  };

  const startEditCat = (cat: string) => { setEditCat(cat); setEditCatName(cat); };

  const saveEditCat = () => {
    const newName = editCatName.trim();
    if (!newName || !editCat) return;
    if (newName === editCat) { setEditCat(null); return; }
    if (categories.includes(newName)) return;
    const updated = categories.map(c => c === editCat ? newName : c);
    setCategories(updated);
    saveCategories(updated);
    // Also update the filter if it was set to the old name
    if (filterCat === editCat) setFilterCat(newName);
    setEditCat(null);
  };

  const removeCategory = (cat: string) => {
    const updated = categories.filter(c => c !== cat);
    setCategories(updated);
    saveCategories(updated);
    setDeleteCat(null);
  };

  const resetToDefault = () => {
    setCategories(DEFAULT_CATEGORIES);
    saveCategories(DEFAULT_CATEGORIES);
  };

  // Load bank accounts + run one-time category migration on mount
  useEffect(() => {
    api.get('/bank-accounts')
      .then(r => setBankAccounts(r.data || []))
      .catch(() => {});
    // Silently merge old DB categories into combined name
    api.patch('/expenses/migrate-categories').catch(() => {});
  }, []);

  const load = () => {
    setLoading(true);
    api.get('/expenses')
      .then(r => setExpenses(r.data || []))
      .catch(() => setExpenses([]))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...empty, bankAccountId: bankAccounts[0]?.id || '' });
    setModal(true);
  };

  const openEdit = (e: any) => {
    setEditing(e);
    setForm({
      date:          e.date.split('T')[0],
      category:      e.category,
      description:   e.description || '',
      amount:        e.amount,
      bankAccountId: e.bankAccountId,
      paidTo:        e.paidTo || '',
      reference:     e.reference || '',
    });
    setModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true);
    try {
      if (editing) await api.put(`/expenses/${editing.id}`, form);
      else         await api.post('/expenses', form);
      setModal(false); load();
    } catch (err: any) { alert(err.response?.data?.message || 'Error'); }
    finally { setSaving(false); }
  };

  const openView = (e: any) => { setViewing(e); setViewModal(true); };

  const handleAttachmentUpload = async (file: File) => {
    if (!viewing) return;
    setUploadingAttachment(true);
    try {
      const fd = new FormData();
      fd.append('attachment', file);
      const res = await api.post(`/expenses/${viewing.id}/attachment`, fd, {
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
    await api.delete(`/expenses/${viewing.id}/attachment`);
    setViewing((prev: any) => ({ ...prev, attachmentName: null, attachmentPath: null }));
    load();
  };

  // Filtered
  const filtered = expenses.filter(e => {
    const matchCat    = !filterCat  || e.category === filterCat;
    const matchFrom   = !filterFrom || e.date.split('T')[0] >= filterFrom;
    const matchTo     = !filterTo   || e.date.split('T')[0] <= filterTo;
    const matchSearch = !search || e.category.includes(search) || (e.paidTo||'').toLowerCase().includes(search.toLowerCase()) || (e.description||'').toLowerCase().includes(search.toLowerCase()) || e.expenseNumber.includes(search);
    return matchCat && matchFrom && matchTo && matchSearch;
  });

  // Summary cards
  const totalThisMonth = expenses.filter(e => {
    const d = new Date(e.date);
    const now = new Date();
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  }).reduce((s, e) => s + e.amount, 0);

  const totalAll = expenses.reduce((s, e) => s + e.amount, 0);

  // Category totals
  const catTotals: Record<string, number> = {};
  expenses.forEach(e => { catTotals[e.category] = (catTotals[e.category] || 0) + e.amount; });
  const topCat = Object.entries(catTotals).sort((a, b) => b[1] - a[1]).slice(0, 3);

  if (loading) return (
    <div className="flex justify-center items-center h-64">
      <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-orange-500" />
    </div>
  );

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Expenses</h1>
        <div className="flex gap-2">
          <button onClick={() => setCatModal(true)}
            className="flex items-center gap-2 bg-gray-100 text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-200 text-sm font-medium border border-gray-200">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A2 2 0 013 12V7a2 2 0 012-2z" />
            </svg>
            Categories ({categories.length})
          </button>
          <button onClick={openCreate}
            className="flex items-center gap-2 bg-orange-500 text-white px-4 py-2 rounded-lg hover:bg-orange-600 text-sm font-medium">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            New Expense
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
          <div className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium mb-2 bg-orange-50 text-orange-700">This Month</div>
          <p className="text-2xl font-bold text-gray-800">{fmt(totalThisMonth)}</p>
          <p className="text-xs text-gray-400 mt-0.5">Current month expenses</p>
        </div>
        <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
          <div className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium mb-2 bg-red-50 text-red-700">Total</div>
          <p className="text-2xl font-bold text-gray-800">{fmt(totalAll)}</p>
          <p className="text-xs text-gray-400 mt-0.5">All time expenses</p>
        </div>
        <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
          <div className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium mb-2 bg-red-50 text-red-700">Total Entries</div>
          <p className="text-2xl font-bold text-gray-800">{expenses.length}</p>
          <p className="text-xs text-gray-400 mt-0.5">Expense records</p>
        </div>
        <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
          <div className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium mb-2 bg-purple-50 text-purple-700">Top Categories</div>
          {topCat.length === 0 ? <p className="text-sm text-gray-400">No data</p> : (
            <div className="space-y-1 mt-1">
              {topCat.map(([cat, total]) => (
                <div key={cat} className="flex justify-between text-xs">
                  <span className="text-gray-600 truncate max-w-[110px]">{cat}</span>
                  <span className="font-semibold text-gray-800">{fmt(total)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-4">
        <input placeholder="Search..." value={search} onChange={e => setSearch(e.target.value)}
          className="flex-1 min-w-[180px] max-w-xs px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-400" />
        <select value={filterCat} onChange={e => setFilterCat(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-400">
          <option value="">All Categories</option>
          {categories.map(c => <option key={c}>{c}</option>)}
        </select>
        <input type="date" value={filterFrom} onChange={e => setFilterFrom(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-400" />
        <input type="date" value={filterTo} onChange={e => setFilterTo(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-400" />
        {(filterCat || filterFrom || filterTo || search) && (
          <button onClick={() => { setFilterCat(''); setFilterFrom(''); setFilterTo(''); setSearch(''); }}
            className="px-3 py-2 text-sm text-gray-500 border border-gray-300 rounded-lg hover:bg-gray-50">
            Clear
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              {['Expense #','Date','Category','Paid To','Bank Account','Description','Amount','Actions'].map(h => (
                <th key={h} className="text-left px-4 py-3 font-semibold text-gray-600 whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {filtered.length === 0 ? (
              <tr><td colSpan={8} className="text-center py-12 text-gray-400">No expenses found.</td></tr>
            ) : filtered.map(exp => (
              <tr key={exp.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-medium text-orange-600">{exp.expenseNumber}</td>
                <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{fmtDate(exp.date)}</td>
                <td className="px-4 py-3">
                  <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-orange-50 text-orange-700">
                    {exp.category}
                  </span>
                </td>
                <td className="px-4 py-3 text-gray-600">{exp.paidTo || '-'}</td>
                <td className="px-4 py-3 text-gray-600">{exp.bankAccount?.name || '-'}</td>
                <td className="px-4 py-3 text-gray-500 max-w-[200px] truncate">{exp.description || '-'}</td>
                <td className="px-4 py-3 font-semibold text-red-600">{fmt(exp.amount)}</td>
                <td className="px-4 py-3">
                  <div className="flex gap-1">
                    <button onClick={() => openView(exp)} title="View"
                      className="p-1.5 rounded hover:bg-gray-100 text-gray-400 hover:text-gray-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      </svg>
                    </button>
                    <button onClick={() => openEdit(exp)} title="Edit"
                      className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </button>
                    <button onClick={() => setDeleteId(exp.id)} title="Delete"
                      className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
          {filtered.length > 0 && (
            <tfoot className="bg-orange-50 border-t border-gray-100">
              <tr>
                <td colSpan={6} className="px-4 py-2 text-sm font-semibold text-orange-700">Total</td>
                <td className="px-4 py-2 font-bold text-red-600">{fmt(filtered.reduce((s,e) => s + e.amount, 0))}</td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Modal */}
      <Modal isOpen={modal} onClose={() => setModal(false)} title={editing ? 'Edit Expense' : 'New Expense'} size="lg">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Date *</label>
              <input type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-400" />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Bank / Cash Account *</label>
              <select value={form.bankAccountId} onChange={e => setForm({ ...form, bankAccountId: e.target.value })} required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-400">
                <option value="">Select...</option>
                {bankAccounts.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>

            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Category *</label>
              <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-400">
                <option value="">Select category...</option>
                {categories.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Amount (৳) *</label>
              <input type="number" step="0.01" min="0" value={form.amount}
                onChange={e => setForm({ ...form, amount: e.target.value })} required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-400" />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Paid To (কাকে দেওয়া হয়েছে)</label>
              <input value={form.paidTo} onChange={e => setForm({ ...form, paidTo: e.target.value })}
                placeholder="e.g. দোকানের নাম, ব্যক্তির নাম"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-400" />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Reference</label>
              <input value={form.reference} onChange={e => setForm({ ...form, reference: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-400" />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
              <input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })}
                placeholder="বিস্তারিত (optional)"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-400" />
            </div>

          </div>
          <div className="flex gap-3 justify-end pt-2">
            <button type="button" onClick={() => setModal(false)}
              className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={saving}
              className="px-4 py-2 text-sm bg-orange-500 text-white rounded-lg hover:bg-orange-600 disabled:opacity-50">
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── Category Management Modal ──────────────────────── */}
      <Modal isOpen={catModal} onClose={() => setCatModal(false)} title="Manage Categories" size="md">
        <div className="space-y-4">
          {/* Add new */}
          <div className="flex gap-2">
            <input
              value={newCatName}
              onChange={e => setNewCatName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && addCategory()}
              placeholder="নতুন category-র নাম লিখুন..."
              className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
            />
            <button onClick={addCategory} disabled={!newCatName.trim()}
              className="px-4 py-2 bg-orange-500 text-white text-sm rounded-lg hover:bg-orange-600 disabled:opacity-40">
              Add
            </button>
          </div>

          {/* Category list */}
          <div className="border border-gray-200 rounded-xl overflow-hidden max-h-80 overflow-y-auto">
            {categories.map((cat, idx) => (
              <div key={cat} className={`flex items-center gap-2 px-3 py-2 text-sm ${idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'} hover:bg-orange-50`}>
                {editCat === cat ? (
                  <>
                    <input
                      autoFocus
                      value={editCatName}
                      onChange={e => setEditCatName(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') saveEditCat(); if (e.key === 'Escape') setEditCat(null); }}
                      className="flex-1 px-2 py-1 border border-orange-400 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
                    />
                    <button onClick={saveEditCat}
                      className="px-2 py-1 bg-orange-500 text-white text-xs rounded-lg hover:bg-orange-600 flex-shrink-0">
                      Save
                    </button>
                    <button onClick={() => setEditCat(null)}
                      className="px-2 py-1 bg-gray-200 text-gray-600 text-xs rounded-lg hover:bg-gray-300 flex-shrink-0">
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <span className="flex-1 text-gray-700">{cat}</span>
                    {/* Edit */}
                    <button onClick={() => startEditCat(cat)} title="Edit"
                      className="p-1 rounded hover:bg-red-100 text-gray-400 hover:text-red-600 flex-shrink-0">
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </button>
                    {/* Delete */}
                    <button onClick={() => setDeleteCat(cat)} title="Delete"
                      className="p-1 rounded hover:bg-red-100 text-gray-400 hover:text-red-600 flex-shrink-0">
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>

          <div className="flex justify-between items-center pt-1">
            <button onClick={resetToDefault}
              className="text-xs text-gray-400 hover:text-gray-600 underline">
              Reset to defaults
            </button>
            <span className="text-xs text-gray-400">{categories.length} categories</span>
          </div>
        </div>
      </Modal>

      {/* Category delete confirm */}
      <ConfirmDialog
        isOpen={deleteCat !== null} onClose={() => setDeleteCat(null)}
        onConfirm={() => deleteCat && removeCategory(deleteCat)}
        title="Delete Category" message={`"${deleteCat}" category টি delete করবেন?`}
      />

      <ConfirmDialog
        isOpen={deleteId !== null} onClose={() => setDeleteId(null)}
        onConfirm={() => deleteId && api.delete(`/expenses/${deleteId}`).then(load)}
        title="Delete Expense" message="Are you sure you want to delete this expense?"
      />

      {/* ── View Modal ────────────────────────────────────────── */}
      <Modal isOpen={viewModal} onClose={() => setViewModal(false)} title={`Expense — ${viewing?.expenseNumber || ''}`} size="lg">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-white p-3 rounded-lg border border-gray-100">
              <p className="text-xs text-gray-400 mb-1">Expense #</p>
              <p className="font-semibold text-gray-800">{viewing?.expenseNumber}</p>
            </div>
            <div className="bg-white p-3 rounded-lg border border-gray-100">
              <p className="text-xs text-gray-400 mb-1">Date</p>
              <p className="font-semibold text-gray-800">{viewing?.date ? fmtDate(viewing.date) : '-'}</p>
            </div>
            <div className="bg-white p-3 rounded-lg border border-gray-100">
              <p className="text-xs text-gray-400 mb-1">Category</p>
              <p className="font-semibold text-gray-800">{viewing?.category || '-'}</p>
            </div>
            <div className="bg-white p-3 rounded-lg border border-gray-100">
              <p className="text-xs text-gray-400 mb-1">Bank Account</p>
              <p className="font-semibold text-gray-800">{viewing?.bankAccount?.name || '-'}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-white p-3 rounded-lg border border-gray-100">
              <p className="text-xs text-gray-400 mb-1">Paid To</p>
              <p className="font-semibold text-gray-800">{viewing?.paidTo || '-'}</p>
            </div>
            <div className="bg-white p-3 rounded-lg border border-gray-100">
              <p className="text-xs text-gray-400 mb-1">Amount</p>
              <p className="font-bold text-red-600">{fmt(Number(viewing?.amount || 0))}</p>
            </div>
          </div>
          {viewing?.description && (
            <div className="bg-white p-3 rounded-lg border border-gray-100">
              <p className="text-xs text-gray-400 mb-1">Description</p>
              <p className="text-sm text-gray-700">{viewing.description}</p>
            </div>
          )}
          {viewing?.reference && (
            <div className="bg-white p-3 rounded-lg border border-gray-100">
              <p className="text-xs text-gray-400 mb-1">Reference</p>
              <p className="text-sm text-gray-700">{viewing.reference}</p>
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
                      onClick={() => setLightbox(viewing.attachmentPath)}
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
                      <p className="text-xs text-gray-400">Document</p>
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
                <p className="text-sm text-gray-500">কোনো ফাইল নেই। দინ ক্লিক করে আপলোড করুন।</p>
              </div>
            )}
          </div>
        </div>
      </Modal>

      {/* Lightbox */}
      {lightbox && (
        <Modal isOpen={!!lightbox} onClose={() => setLightbox(null)} title="Attachment Preview" size="xl">
          <div className="flex justify-center items-center h-full bg-black/90 p-4">
            <img src={lightbox} alt="preview" className="max-w-full max-h-full object-contain" />
          </div>
        </Modal>
      )}

    </div>
  );
};

export default Expenses;
