import React, { useEffect, useState, useCallback } from 'react';
import {
  Plus, Search, Eye, Edit2, Trash2, BookOpen,
  X, ChevronDown, CheckCircle, Clock, AlertTriangle,
  Lock, Unlock,
} from 'lucide-react';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';

interface Account {
  id: number; code: string; name: string; type: string; subType?: string; isActive: boolean;
}
interface Party { id: number; name: string; }
interface JLine {
  id?:          number;
  accountId:    number | '';
  description:  string;
  debit:        number | '';
  credit:       number | '';
  customerId?:  number | '';
  supplierId?:  number | '';
}
interface JournalEntry {
  id:          number;
  entryNumber: string;
  date:        string;
  description: string;
  reference:   string | null;
  isPosted:    boolean;
  lines:       (JLine & {
    account?:  { code: string; name: string; type: string };
    customer?: { id: number; name: string } | null;
    supplier?: { id: number; name: string } | null;
  })[];
}

const ACCOUNT_TYPES = ['Asset', 'Liability', 'Equity', 'Revenue', 'Expense'];
const typeColor: Record<string, string> = {
  Asset:     'bg-red-50 text-red-700',
  Liability: 'bg-red-50 text-red-700',
  Equity:    'bg-purple-50 text-purple-700',
  Revenue:   'bg-green-50 text-green-700',
  Expense:   'bg-orange-50 text-orange-700',
};

const fmt    = (n: number) => (n ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const toDate = (d: string) => d ? new Date(d).toLocaleDateString('en-GB') : '—';
const emptyLine = (): JLine => ({ accountId: '', description: '', debit: '', credit: '', customerId: '', supplierId: '' });

export default function JournalEntries() {
  const [entries,   setEntries]   = useState<JournalEntry[]>([]);
  const [accounts,  setAccounts]  = useState<Account[]>([]);
  const [customers, setCustomers] = useState<Party[]>([]);
  const [suppliers, setSuppliers] = useState<Party[]>([]);
  const [loading,   setLoading]   = useState(true);
  const [search,   setSearch]   = useState('');
  const [postFilter, setPostFilter] = useState('');

  const [showForm,  setShowForm]  = useState(false);
  const [showView,  setShowView]  = useState(false);
  const [showQuick, setShowQuick] = useState(false);
  const [editing,   setEditing]   = useState<JournalEntry | null>(null);
  const [viewing,   setViewing]   = useState<JournalEntry | null>(null);
  const [deleteId,  setDeleteId]  = useState<number | null>(null);
  const [saving,    setSaving]    = useState(false);

  // form
  const [formDate,   setFormDate]   = useState('');
  const [formDesc,   setFormDesc]   = useState('');
  const [formRef,    setFormRef]    = useState('');
  const [formPosted, setFormPosted] = useState(false);
  const [formLines,  setFormLines]  = useState<JLine[]>([emptyLine(), emptyLine()]);

  // Quick Adjustment form
  const [qDate,       setQDate]       = useState('');
  const [qDesc,       setQDesc]       = useState('');
  const [qCustomerId, setQCustomerId] = useState<number | ''>('');
  const [qSupplierId, setQSupplierId] = useState<number | ''>('');
  const [qAmount,     setQAmount]     = useState<number | ''>('');
  const [qType,       setQType]       = useState<'customer-to-supplier' | 'supplier-to-customer'>('customer-to-supplier');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const [eRes, aRes, cRes, sRes] = await Promise.all([
        api.get('/journal-entries'),
        api.get('/accounts'),
        api.get('/customers'),
        api.get('/suppliers'),
      ]);
      setEntries(eRes.data);
      setAccounts(aRes.data.filter((a: Account) => a.isActive && a.subType !== 'Header'));
      setCustomers(cRes.data.filter((c: any) => c.isActive).map((c: any) => ({ id: c.id, name: c.name })));
      setSuppliers(sRes.data.filter((s: any) => s.isActive).map((s: any) => ({ id: s.id, name: s.name })));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  // ── line helpers ─────────────────────────────────────────
  const updateLine = (idx: number, field: keyof JLine, val: any) => {
    setFormLines(prev => {
      const next = [...prev];
      next[idx]  = { ...next[idx], [field]: val };
      return next;
    });
  };

  const addLine    = () => setFormLines(p => [...p, emptyLine()]);
  const removeLine = (i: number) => setFormLines(p => p.filter((_, idx) => idx !== i));

  const totalDebit  = formLines.reduce((s, l) => s + Number(l.debit  || 0), 0);
  const totalCredit = formLines.reduce((s, l) => s + Number(l.credit || 0), 0);
  const diff        = Math.abs(totalDebit - totalCredit);
  const isBalanced  = diff < 0.001 && totalDebit > 0;

  // ── open helpers ─────────────────────────────────────────
  const openCreate = () => {
    setEditing(null);
    setFormDate(new Date().toISOString().split('T')[0]);
    setFormDesc(''); setFormRef(''); setFormPosted(false);
    setFormLines([emptyLine(), emptyLine()]);
    setShowForm(true);
  };

  const openEdit = (e: JournalEntry) => {
    setEditing(e);
    setFormDate(e.date.split('T')[0]);
    setFormDesc(e.description); setFormRef(e.reference || '');
    setFormPosted(e.isPosted);
    setFormLines(e.lines.map(l => ({
      id: l.id, accountId: l.accountId,
      description: l.description || '',
      debit:      l.debit,  credit:     l.credit,
      customerId: l.customer?.id ?? '',
      supplierId: l.supplier?.id ?? '',
    })));
    setShowForm(true);
  };

  const openView = (e: JournalEntry) => { setViewing(e); setShowView(true); };

  // ── save ─────────────────────────────────────────────────
  const handleSave = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!formDesc.trim()) return alert('Please enter a description.');
    if (formLines.some(l => !l.accountId)) return alert('Please select an account for all lines.');
    if (!isBalanced) return alert(`Entry is not balanced. Difference: ৳ ${fmt(diff)}`);
    setSaving(true);
    try {
      const payload = {
        date: formDate, description: formDesc, reference: formRef || null,
        isPosted: formPosted,
        lines: formLines.map(l => ({
          accountId:   l.accountId,
          description: l.description || null,
          debit:       Number(l.debit  || 0),
          credit:      Number(l.credit || 0),
          customerId:  l.customerId  || null,
          supplierId:  l.supplierId  || null,
        })),
      };
      if (editing) await api.put(`/journal-entries/${editing.id}`, payload);
      else         await api.post('/journal-entries', payload);
      setShowForm(false);
      await load();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save');
    } finally { setSaving(false); }
  };

  const handleTogglePost = async (id: number) => {
    await api.patch(`/journal-entries/${id}/toggle-post`);
    await load();
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      await api.delete(`/journal-entries/${deleteId}`);
      setDeleteId(null);
      await load();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to delete');
      setDeleteId(null);
    }
  };

  const openQuick = () => {
    setQDate(new Date().toISOString().split('T')[0]);
    setQDesc(''); setQCustomerId(''); setQSupplierId('');
    setQAmount(''); setQType('customer-to-supplier');
    setShowQuick(true);
  };

  const handleQuickSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qCustomerId) return alert('Customer select করুন।');
    if (!qSupplierId) return alert('Supplier select করুন।');
    if (!qAmount || Number(qAmount) <= 0) return alert('সঠিক পরিমাণ দিন।');

    // Find accounts by name pattern
    const arAccount = accounts.find(a => a.name.toLowerCase().includes('receivable') || a.code === '1200');
    const apAccount = accounts.find(a => a.name.toLowerCase().includes('payable') && a.type === 'Liability' || a.code === '2100');

    if (!arAccount) return alert('Accounts Receivable (1200) account পাওয়া যায়নি। Chart of Accounts এ নিশ্চিত করুন।');
    if (!apAccount) return alert('Accounts Payable (2100) account পাওয়া যায়নি। Chart of Accounts এ নিশ্চিত করুন।');

    const amt = Number(qAmount);
    // customer-to-supplier: customer owes us → we use it to pay supplier
    // Line 1: Dr Accounts Payable (reduce what we owe supplier) — Supplier tag
    // Line 2: Cr Accounts Receivable (reduce what customer owes us) — Customer tag
    const lines = qType === 'customer-to-supplier' ? [
      { accountId: apAccount.id, supplierId: qSupplierId, customerId: null, description: `Offset via customer`, debit: amt, credit: 0 },
      { accountId: arAccount.id, customerId: qCustomerId, supplierId: null, description: `Offset via supplier`, debit: 0, credit: amt },
    ] : [
      { accountId: arAccount.id, customerId: qCustomerId, supplierId: null, description: `Offset via supplier`, debit: amt, credit: 0 },
      { accountId: apAccount.id, supplierId: qSupplierId, customerId: null, description: `Offset via customer`, debit: 0, credit: amt },
    ];

    setSaving(true);
    try {
      await api.post('/journal-entries', {
        date: qDate, description: qDesc || 'Customer-Supplier Adjustment',
        reference: null, isPosted: false, lines,
      });
      setShowQuick(false);
      await load();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save');
    } finally { setSaving(false); }
  };

  // ── filtered ─────────────────────────────────────────────
  const filtered = entries.filter(e => {
    const matchS = !search ||
      e.entryNumber.toLowerCase().includes(search.toLowerCase()) ||
      e.description.toLowerCase().includes(search.toLowerCase()) ||
      (e.reference || '').toLowerCase().includes(search.toLowerCase());
    const matchP = !postFilter ||
      (postFilter === 'posted'   &&  e.isPosted) ||
      (postFilter === 'unposted' && !e.isPosted);
    return matchS && matchP;
  });

  // ── summary cards ─────────────────────────────────────────
  const totalEntries  = entries.length;
  const postedCount   = entries.filter(e => e.isPosted).length;
  const draftCount    = entries.filter(e => !e.isPosted).length;
  const totalDebits   = entries.reduce((s, e) =>
    s + e.lines.reduce((ss, l) => ss + Number(l.debit || 0), 0), 0);

  // ── grouped accounts for select ───────────────────────────
  const groupedAccounts = ACCOUNT_TYPES.reduce((g, type) => {
    g[type] = accounts.filter(a => a.type === type);
    return g;
  }, {} as Record<string, Account[]>);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Journal Entries</h1>
          <p className="text-sm text-gray-500 mt-1">Double-entry bookkeeping — debits always equal credits</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={openQuick}
            className="flex items-center gap-2 bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 transition-colors text-sm">
            ⚡ Quick Adjustment
          </button>
          <button onClick={openCreate}
            className="flex items-center gap-2 bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 transition-colors">
            <Plus size={18} /> New Entry
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Entries', value: totalEntries,          sub: 'All time',   color: 'blue'   },
          { label: 'Posted',        value: postedCount,           sub: 'Finalised',  color: 'green'  },
          { label: 'Draft',         value: draftCount,            sub: 'Pending',    color: 'orange' },
          { label: 'Total Debits',  value: `৳ ${fmt(totalDebits)}`,sub: 'All entries',color: 'purple' },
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
              placeholder="Search by entry number, description or reference…"
              className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
          </div>
          <div className="relative">
            <select value={postFilter} onChange={e => setPostFilter(e.target.value)}
              className="appearance-none pl-3 pr-8 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
              <option value="">All Entries</option>
              <option value="posted">Posted</option>
              <option value="unposted">Draft</option>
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
            <BookOpen size={40} className="mb-2 opacity-30" />
            <p className="text-sm">No journal entries found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  {['Entry #','Date','Description','Reference','Lines','Total Debit','Total Credit','Status','Actions'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map(e => {
                  const dr = e.lines.reduce((s, l) => s + Number(l.debit  || 0), 0);
                  const cr = e.lines.reduce((s, l) => s + Number(l.credit || 0), 0);
                  return (
                    <tr key={e.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3 font-medium text-red-600 whitespace-nowrap">{e.entryNumber}</td>
                      <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{toDate(e.date)}</td>
                      <td className="px-4 py-3 text-gray-900 max-w-[200px] truncate">{e.description}</td>
                      <td className="px-4 py-3 text-gray-400 text-xs">{e.reference || '—'}</td>
                      <td className="px-4 py-3 text-center text-gray-600">{e.lines.length}</td>
                      <td className="px-4 py-3 text-right font-medium text-gray-700 whitespace-nowrap">৳ {fmt(dr)}</td>
                      <td className="px-4 py-3 text-right font-medium text-gray-700 whitespace-nowrap">৳ {fmt(cr)}</td>
                      <td className="px-4 py-3">
                        {e.isPosted ? (
                          <span className="flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 rounded-full text-xs font-medium w-fit">
                            <CheckCircle size={11}/> Posted
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 px-2 py-1 bg-gray-100 text-gray-600 rounded-full text-xs font-medium w-fit">
                            <Clock size={11}/> Draft
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          <button onClick={() => openView(e)}
                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="View">
                            <Eye size={14}/>
                          </button>
                          {!e.isPosted && (
                            <button onClick={() => openEdit(e)}
                              className="p-1.5 text-gray-400 hover:text-green-600 hover:bg-green-50 rounded-lg transition-colors" title="Edit">
                              <Edit2 size={14}/>
                            </button>
                          )}
                          <button onClick={() => handleTogglePost(e.id)}
                            className={`p-1.5 rounded-lg transition-colors ${e.isPosted ? 'text-orange-500 hover:text-orange-700 hover:bg-orange-50' : 'text-green-500 hover:text-green-700 hover:bg-green-50'}`}
                            title={e.isPosted ? 'Un-post' : 'Post'}>
                            {e.isPosted ? <Unlock size={14}/> : <Lock size={14}/>}
                          </button>
                          {!e.isPosted && (
                            <button onClick={() => setDeleteId(e.id)}
                              className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Delete">
                              <Trash2 size={14}/>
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
        title={editing ? `Edit Journal Entry — ${editing.entryNumber}` : 'New Journal Entry'} size="xl">
        <form onSubmit={handleSave} className="space-y-5">

          {/* Top fields */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Date *</label>
              <input type="date" required value={formDate} onChange={e => setFormDate(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Description *</label>
              <input required value={formDesc} onChange={e => setFormDesc(e.target.value)}
                placeholder="e.g. Monthly depreciation — May 2026"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Reference</label>
              <input value={formRef} onChange={e => setFormRef(e.target.value)}
                placeholder="e.g. INV-001"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
          </div>

          {/* Lines table */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-medium text-gray-700">Journal Lines</label>
              <button type="button" onClick={addLine}
                className="flex items-center gap-1 text-sm text-red-600 hover:text-red-700">
                <Plus size={14}/> Add Line
              </button>
            </div>
            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    {['Account','Customer (optional)','Supplier (optional)','Description','Debit (৳)','Credit (৳)',''].map(h => (
                      <th key={h} className="px-3 py-2 text-left text-xs font-semibold text-gray-500 whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {formLines.map((row, idx) => (
                    <tr key={idx}>
                      <td className="px-2 py-1.5 min-w-[190px]">
                        <select value={row.accountId}
                          onChange={e => updateLine(idx, 'accountId', Number(e.target.value))}
                          className="w-full border border-gray-300 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-red-500">
                          <option value="">Select account…</option>
                          {ACCOUNT_TYPES.map(type => (
                            groupedAccounts[type]?.length > 0 && (
                              <optgroup key={type} label={`── ${type} ──`}>
                                {groupedAccounts[type].map(a => (
                                  <option key={a.id} value={a.id}>{a.code} — {a.name}</option>
                                ))}
                              </optgroup>
                            )
                          ))}
                        </select>
                      </td>
                      <td className="px-2 py-1.5 min-w-[130px]">
                        <select value={row.customerId ?? ''}
                          onChange={e => updateLine(idx, 'customerId', e.target.value ? Number(e.target.value) : '')}
                          className="w-full border border-gray-300 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-red-500">
                          <option value="">— none —</option>
                          {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                      </td>
                      <td className="px-2 py-1.5 min-w-[130px]">
                        <select value={row.supplierId ?? ''}
                          onChange={e => updateLine(idx, 'supplierId', e.target.value ? Number(e.target.value) : '')}
                          className="w-full border border-gray-300 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-red-500">
                          <option value="">— none —</option>
                          {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </select>
                      </td>
                      <td className="px-2 py-1.5 min-w-[110px]">
                        <input value={row.description} onChange={e => updateLine(idx, 'description', e.target.value)}
                          placeholder="Line note"
                          className="w-full border border-gray-300 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-red-500" />
                      </td>
                      <td className="px-2 py-1.5 w-28">
                        <input type="number" min="0" step="any" value={row.debit}
                          onChange={e => {
                            updateLine(idx, 'debit', e.target.value);
                            if (Number(e.target.value) > 0) updateLine(idx, 'credit', '');
                          }}
                          className="w-full border border-gray-300 rounded px-2 py-1 text-xs text-right focus:outline-none focus:ring-1 focus:ring-red-500" />
                      </td>
                      <td className="px-2 py-1.5 w-28">
                        <input type="number" min="0" step="any" value={row.credit}
                          onChange={e => {
                            updateLine(idx, 'credit', e.target.value);
                            if (Number(e.target.value) > 0) updateLine(idx, 'debit', '');
                          }}
                          className="w-full border border-gray-300 rounded px-2 py-1 text-xs text-right focus:outline-none focus:ring-1 focus:ring-red-500" />
                      </td>
                      <td className="px-2 py-1.5 w-8">
                        {formLines.length > 2 && (
                          <button type="button" onClick={() => removeLine(idx)} className="text-red-400 hover:text-red-600">
                            <X size={14}/>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>

                {/* Totals footer */}
                <tfoot className="border-t-2 border-gray-300">
                  <tr className="bg-gray-50">
                    <td colSpan={2} className="px-3 py-2 text-xs font-bold text-gray-700 uppercase">Totals</td>
                    <td className="px-3 py-2 text-right font-bold text-gray-900">৳ {fmt(totalDebit)}</td>
                    <td className="px-3 py-2 text-right font-bold text-gray-900">৳ {fmt(totalCredit)}</td>
                    <td />
                  </tr>
                  <tr>
                    <td colSpan={5} className="px-3 py-2">
                      {totalDebit === 0 && totalCredit === 0 ? null : isBalanced ? (
                        <span className="flex items-center gap-1.5 text-green-600 text-xs font-medium">
                          <CheckCircle size={13}/> Balanced — ready to save
                        </span>
                      ) : (
                        <span className="flex items-center gap-1.5 text-red-600 text-xs font-medium">
                          <AlertTriangle size={13}/>
                          Not balanced — difference: ৳ {fmt(diff)}
                          {totalDebit > totalCredit ? ' (need more credits)' : ' (need more debits)'}
                        </span>
                      )}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Post toggle */}
          <div className="flex items-center gap-2 bg-gray-50 rounded-lg px-4 py-3">
            <input type="checkbox" id="postChk" checked={formPosted}
              onChange={e => setFormPosted(e.target.checked)}
              className="w-4 h-4 text-green-600 rounded" />
            <label htmlFor="postChk" className="text-sm font-medium text-gray-700">
              Post this entry immediately
            </label>
            <span className="text-xs text-gray-400">(posted entries cannot be edited)</span>
          </div>

          <div className="flex justify-end gap-3 pt-1">
            <button type="button" onClick={() => setShowForm(false)}
              className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm">Cancel</button>
            <button type="submit" disabled={saving || !isBalanced}
              className="px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm disabled:opacity-50">
              {saving ? 'Saving…' : editing ? 'Update Entry' : 'Create Entry'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── View Modal ──────────────────────────────────────── */}
      <Modal isOpen={showView} onClose={() => setShowView(false)} title="Journal Entry Details" size="xl">
        {viewing && (
          <div className="space-y-5">
            {/* Header strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-gray-50 rounded-xl p-4 text-sm">
              <div>
                <span className="text-gray-400 block text-xs">Entry #</span>
                <span className="font-semibold text-red-600">{viewing.entryNumber}</span>
              </div>
              <div>
                <span className="text-gray-400 block text-xs">Date</span>
                <span className="font-medium">{toDate(viewing.date)}</span>
              </div>
              <div>
                <span className="text-gray-400 block text-xs">Reference</span>
                <span className="font-medium">{viewing.reference || '—'}</span>
              </div>
              <div>
                <span className="text-gray-400 block text-xs">Status</span>
                {viewing.isPosted ? (
                  <span className="flex items-center gap-1 px-2 py-0.5 bg-green-100 text-green-700 rounded-full text-xs font-medium w-fit">
                    <CheckCircle size={11}/> Posted
                  </span>
                ) : (
                  <span className="flex items-center gap-1 px-2 py-0.5 bg-gray-100 text-gray-600 rounded-full text-xs font-medium w-fit">
                    <Clock size={11}/> Draft
                  </span>
                )}
              </div>
            </div>

            <div className="text-sm">
              <span className="text-gray-400">Description: </span>
              <span className="font-medium text-gray-900">{viewing.description}</span>
            </div>

            {/* Lines */}
            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    {['#','Account','Party','Description','Debit (৳)','Credit (৳)'].map(h => (
                      <th key={h} className="px-4 py-2 text-left text-xs font-semibold text-gray-500">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {viewing.lines.map((l, idx) => (
                    <tr key={idx} className="hover:bg-gray-50">
                      <td className="px-4 py-2 text-gray-400">{idx + 1}</td>
                      <td className="px-4 py-2">
                        <span className="font-medium text-gray-900">{l.account?.name}</span>
                        <span className={`ml-2 px-1.5 py-0.5 rounded text-xs font-medium ${typeColor[l.account?.type || ''] || 'bg-gray-100 text-gray-600'}`}>
                          {l.account?.type}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-xs">
                        {l.customer && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-red-50 text-red-700 rounded-full font-medium">
                            👤 {l.customer.name}
                          </span>
                        )}
                        {l.supplier && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-orange-50 text-orange-700 rounded-full font-medium ml-1">
                            🏭 {l.supplier.name}
                          </span>
                        )}
                        {!l.customer && !l.supplier && <span className="text-gray-400">—</span>}
                      </td>
                      <td className="px-4 py-2 text-gray-400 text-xs">{l.description || '—'}</td>
                      <td className="px-4 py-2 text-right font-medium text-gray-900">
                        {Number(l.debit) > 0 ? `৳ ${fmt(Number(l.debit))}` : '—'}
                      </td>
                      <td className="px-4 py-2 text-right font-medium text-gray-900">
                        {Number(l.credit) > 0 ? `৳ ${fmt(Number(l.credit))}` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-gray-50 border-t-2 border-gray-300">
                  <tr>
                    <td colSpan={5} className="px-4 py-2 text-xs font-bold text-gray-700 uppercase tracking-wide">Totals</td>
                    <td className="px-4 py-2 text-right font-bold text-gray-900">
                      ৳ {fmt(viewing.lines.reduce((s, l) => s + Number(l.debit || 0), 0))}
                    </td>
                    <td className="px-4 py-2 text-right font-bold text-gray-900">
                      ৳ {fmt(viewing.lines.reduce((s, l) => s + Number(l.credit || 0), 0))}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="flex justify-between items-center">
              <button
                onClick={() => handleTogglePost(viewing.id).then(() => { setShowView(false); load(); })}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors
                  ${viewing.isPosted
                    ? 'bg-orange-50 text-orange-700 hover:bg-orange-100 border border-orange-200'
                    : 'bg-green-50 text-green-700 hover:bg-green-100 border border-green-200'
                  }`}>
                {viewing.isPosted ? <><Unlock size={14}/> Un-post Entry</> : <><Lock size={14}/> Post Entry</>}
              </button>
              <div className="flex gap-3">
                {!viewing.isPosted && (
                  <button onClick={() => { setShowView(false); openEdit(viewing); }}
                    className="flex items-center gap-2 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm">
                    <Edit2 size={14}/> Edit
                  </button>
                )}
                <button onClick={() => setShowView(false)}
                  className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm">Close</button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={deleteId !== null}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        title="Delete Journal Entry"
        message="Are you sure you want to delete this journal entry? Only draft entries can be deleted."
      />

      {/* ── Quick Adjustment Modal ──────────────────────────── */}
      <Modal isOpen={showQuick} onClose={() => setShowQuick(false)} title="⚡ Quick Adjustment" size="md">
        <form onSubmit={handleQuickSave} className="space-y-5">

          {/* Explanation */}
          <div className="bg-red-50 border border-red-100 rounded-xl p-4 text-sm text-red-800">
            <p className="font-semibold mb-1">এই ফর্মটি কীভাবে কাজ করে?</p>
            <p className="text-xs text-red-600">
              যখন একজন Customer আপনার কাছ থেকে কিছু কিনেছে এবং একজন Supplier কে আপনি টাকা দিতে হবে,
              তখন Customer এর receivable দিয়ে Supplier এর payable adjust করতে পারবেন।
              Account code জানতে হবে না — সব automatic হবে।
            </p>
          </div>

          {/* Adjustment type */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Adjustment ধরন</label>
            <div className="grid grid-cols-1 gap-2">
              <label className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${qType === 'customer-to-supplier' ? 'border-green-400 bg-green-50' : 'border-gray-200 hover:border-gray-300'}`}>
                <input type="radio" name="qType" value="customer-to-supplier"
                  checked={qType === 'customer-to-supplier'} onChange={() => setQType('customer-to-supplier')}
                  className="mt-0.5" />
                <div>
                  <p className="font-medium text-gray-800 text-sm">Customer এর বকেয়া দিয়ে Supplier পরিশোধ</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    👤 Customer আমার কাছে দেনাদার → 🏭 Supplier কে পরিশোধ হিসেবে গণ্য হবে
                  </p>
                </div>
              </label>
              <label className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${qType === 'supplier-to-customer' ? 'border-orange-400 bg-orange-50' : 'border-gray-200 hover:border-gray-300'}`}>
                <input type="radio" name="qType" value="supplier-to-customer"
                  checked={qType === 'supplier-to-customer'} onChange={() => setQType('supplier-to-customer')}
                  className="mt-0.5" />
                <div>
                  <p className="font-medium text-gray-800 text-sm">Supplier এর পাওনা Customer এর কাছ থেকে নেওয়া</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    🏭 Supplier আমার কাছে পাওনাদার → 👤 Customer এর কাছ থেকে collect করা হবে
                  </p>
                </div>
              </label>
            </div>
          </div>

          {/* Date + Description */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">তারিখ *</label>
              <input type="date" required value={qDate} onChange={e => setQDate(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">বিবরণ</label>
              <input value={qDesc} onChange={e => setQDesc(e.target.value)}
                placeholder="যেমন: Bill adjust, নেটিং..."
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
          </div>

          {/* Customer + Supplier */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">👤 Customer *</label>
              <select required value={qCustomerId} onChange={e => setQCustomerId(Number(e.target.value))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                <option value="">Customer বেছে নিন...</option>
                {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">🏭 Supplier *</label>
              <select required value={qSupplierId} onChange={e => setQSupplierId(Number(e.target.value))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                <option value="">Supplier বেছে নিন...</option>
                {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          </div>

          {/* Amount */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">পরিমাণ (৳) *</label>
            <input type="number" min="1" step="any" required value={qAmount}
              onChange={e => setQAmount(e.target.value ? Number(e.target.value) : '')}
              placeholder="0.00"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 text-right text-lg font-semibold" />
          </div>

          {/* Preview */}
          {qCustomerId && qSupplierId && qAmount && Number(qAmount) > 0 && (
            <div className="bg-gray-50 rounded-xl border border-gray-200 p-4 text-xs">
              <p className="font-semibold text-gray-600 mb-2">Journal Entry Preview:</p>
              <table className="w-full">
                <thead><tr className="text-gray-400">
                  <th className="text-left pb-1">Account</th>
                  <th className="text-left pb-1">Party</th>
                  <th className="text-right pb-1">Debit</th>
                  <th className="text-right pb-1">Credit</th>
                </tr></thead>
                <tbody className="divide-y divide-gray-100">
                  {qType === 'customer-to-supplier' ? <>
                    <tr>
                      <td className="py-1 text-red-600">Accounts Payable</td>
                      <td className="py-1">🏭 {suppliers.find(s => s.id === qSupplierId)?.name}</td>
                      <td className="py-1 text-right font-semibold">৳ {Number(qAmount).toLocaleString()}</td>
                      <td className="py-1 text-right text-gray-400">—</td>
                    </tr>
                    <tr>
                      <td className="py-1 text-red-600">Accounts Receivable</td>
                      <td className="py-1">👤 {customers.find(c => c.id === qCustomerId)?.name}</td>
                      <td className="py-1 text-right text-gray-400">—</td>
                      <td className="py-1 text-right font-semibold">৳ {Number(qAmount).toLocaleString()}</td>
                    </tr>
                  </> : <>
                    <tr>
                      <td className="py-1 text-red-600">Accounts Receivable</td>
                      <td className="py-1">👤 {customers.find(c => c.id === qCustomerId)?.name}</td>
                      <td className="py-1 text-right font-semibold">৳ {Number(qAmount).toLocaleString()}</td>
                      <td className="py-1 text-right text-gray-400">—</td>
                    </tr>
                    <tr>
                      <td className="py-1 text-red-600">Accounts Payable</td>
                      <td className="py-1">🏭 {suppliers.find(s => s.id === qSupplierId)?.name}</td>
                      <td className="py-1 text-right text-gray-400">—</td>
                      <td className="py-1 text-right font-semibold">৳ {Number(qAmount).toLocaleString()}</td>
                    </tr>
                  </>}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowQuick(false)}
              className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm">
              Cancel
            </button>
            <button type="submit" disabled={saving}
              className="px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm disabled:opacity-50 font-medium">
              {saving ? 'Saving…' : '✓ Journal Entry তৈরি করুন'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
