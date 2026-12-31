import React, { useEffect, useState } from 'react';
import { Plus, Trash2, TrendingUp, TrendingDown, AlertTriangle, RotateCcw, X } from 'lucide-react';
import api from '../../api/axios';

const fmt = (n: number) => '৳' + Number(n || 0).toLocaleString('en-BD', { minimumFractionDigits: 2 });
const toDate = (d: string | null | undefined) => d ? new Date(d).toLocaleDateString('en-GB') : '—';

const statusColor: Record<string, string> = {
  Active:  'bg-red-100 text-red-700',
  Partial: 'bg-yellow-100 text-yellow-700',
  Paid:    'bg-green-100 text-green-700',
};

interface Employee { id: number; name: string; code: string; }
interface BankAccount { id: number; name: string; }
interface Repayment { id: number; date: string; amount: number; principal: number; interest: number; description?: string; bankAccount?: { name: string } | null; }
interface Loan {
  id: number; loanNumber: string; type: string; partyName: string; partyType: string;
  employeeId: number | null; employee?: { id: number; name: string; code: string } | null;
  principalAmount: number; interestRate: number; weeklyDeduction?: number;
  startDate: string; dueDate: string | null;
  bankAccountId: number; bankAccount?: { name: string };
  description: string | null; status: string;
  repayments: Repayment[];
  totalRepaid?: number; outstanding?: number;
}

const emptyForm = {
  employeeId: '', amount: '', rate: '', start: new Date().toISOString().split('T')[0],
  due: '', bankId: '', weekly: '', desc: '',
};

const EmployeeLoans: React.FC = () => {
  const [loans,        setLoans]        = useState<Loan[]>([]);
  const [employees,    setEmployees]    = useState<Employee[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [loading,      setLoading]      = useState(true);

  // form
  const [showForm,     setShowForm]     = useState(false);
  const [editing,      setEditing]      = useState<Loan | null>(null);
  const [form,         setForm]         = useState<any>(emptyForm);
  const [saving,       setSaving]       = useState(false);

  // repayment
  const [repayLoan,    setRepayLoan]    = useState<Loan | null>(null);
  const [repayForm,    setRepayForm]    = useState({ date: new Date().toISOString().split('T')[0], amount: '', principal: '', interest: '', bankId: '', desc: '' });
  const [repaySaving,  setRepaySaving]  = useState(false);

  // delete
  const [deleteId,     setDeleteId]     = useState<number | null>(null);

  // view
  const [viewLoan,     setViewLoan]     = useState<Loan | null>(null);

  // ── load ──────────────────────────────────────────────────────
  const load = () => {
    setLoading(true);
    api.get('/loans')
      .then(r => {
        const all: Loan[] = r.data || [];
        setLoans(all.filter(l => l.employeeId));
      })
      .catch(() => setLoans([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    api.get('/employees').then(r => setEmployees((r.data || []).filter((e: any) => e.isActive))).catch(() => {});
    api.get('/bank-accounts').then(r => setBankAccounts(r.data || [])).catch(() => {});
  }, []);

  // ── summaries ──────────────────────────────────────────────────
  const totalGiven      = loans.reduce((s, l) => s + l.principalAmount, 0);
  const totalRepaid     = loans.reduce((s, l) => s + (l.totalRepaid || 0), 0);
  const totalOutstanding= loans.reduce((s, l) => s + (l.outstanding || 0), 0);
  const totalWeekly     = loans.filter(l => l.status !== 'Paid').reduce((s, l) => s + Number(l.weeklyDeduction || 0), 0);

  // ── helpers ────────────────────────────────────────────────────
  const openCreate = () => {
    setEditing(null);
    setForm({ ...emptyForm, bankId: bankAccounts[0]?.id?.toString() || '' });
    setShowForm(true);
  };

  const openEdit = (l: Loan) => {
    setEditing(l);
    setForm({
      employeeId: l.employeeId?.toString() || '',
      amount:     l.principalAmount.toString(),
      rate:       l.interestRate.toString(),
      start:      l.startDate?.split('T')[0] || '',
      due:        l.dueDate?.split('T')[0] || '',
      bankId:     l.bankAccountId?.toString() || '',
      weekly:     (l.weeklyDeduction ?? 0).toString(),
      desc:       l.description || '',
    });
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        type: 'given',
        partyName:      employees.find(em => em.id === Number(form.employeeId))?.name || '',
        partyType:      'Person',
        employeeId:     Number(form.employeeId) || null,
        principalAmount:Number(form.amount || 0),
        interestRate:   Number(form.rate || 0),
        weeklyDeduction:Number(form.weekly || 0),
        startDate:      form.start,
        dueDate:        form.due || null,
        bankAccountId:  Number(form.bankId),
        description:    form.desc || null,
        isOpeningBalance: false,
      };
      if (editing) await api.put(`/loans/${editing.id}`, payload);
      else         await api.post('/loans', payload);
      setShowForm(false);
      load();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Error');
    } finally { setSaving(false); }
  };

  // ── repayment ─────────────────────────────────────────────────
  const openRepay = (l: Loan) => {
    setRepayLoan(l);
    setRepayForm({
      date: new Date().toISOString().split('T')[0],
      amount: '', principal: '', interest: '0',
      bankId: l.bankAccountId?.toString() || bankAccounts[0]?.id?.toString() || '',
      desc: '',
    });
  };

  const handleRepay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repayLoan) return;
    setRepaySaving(true);
    try {
      const amt  = Number(repayForm.amount || 0);
      const prin = Number(repayForm.principal || amt);
      await api.post(`/loans/${repayLoan.id}/repayments`, {
        date:      repayForm.date,
        amount:    amt,
        principal: prin,
        interest:  Number(repayForm.interest || 0),
        bankAccountId: Number(repayForm.bankId),
        description:   repayForm.desc || undefined,
      });
      setRepayLoan(null);
      load();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Error');
    } finally { setRepaySaving(false); }
  };

  // ── delete ────────────────────────────────────────────────────
  const handleDelete = async () => {
    if (deleteId === null) return;
    try {
      await api.delete(`/loans/${deleteId}`);
      setDeleteId(null);
      load();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Delete failed');
      setDeleteId(null);
    }
  };

  // ── process weekly now ─────────────────────────────────────────
  const handleWeeklyNow = async () => {
    try {
      const r = await api.post('/loans/process-weekly-deductions');
      alert(`${r.data.processed} loan-এর weekly deduction হয়ে গেছে`);
      load();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Employee Loans</h1>
          <p className="text-sm text-gray-500 mt-0.5">কর্মীর লোন / অগ্রিম ব্যবস্থাপনা ও সাপ্তাহিক কর্তন</p>
        </div>
        <div className="flex gap-2">
          <button onClick={handleWeeklyNow}
            className="flex items-center gap-2 px-4 py-2 bg-amber-600 text-white text-sm font-medium rounded-lg hover:bg-amber-700 transition-colors">
            <RotateCcw className="w-4 h-4" /> Weekly Deduction এখনই
          </button>
          <button onClick={openCreate}
            className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white text-sm font-medium rounded-lg hover:bg-red-700 transition-colors">
            <Plus className="w-4 h-4" /> নতুন লোন
          </button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-red-100 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-red-600 uppercase">মোট লোন</div>
          <p className="text-xl font-bold text-gray-900 mt-2">{fmt(totalGiven)}</p>
          <p className="text-xs text-gray-400 mt-1">{loans.length} টি লোন</p>
        </div>
        <div className="bg-white rounded-xl border border-green-100 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-green-600 uppercase">মোট পরিশোধিত</div>
          <p className="text-xl font-bold text-gray-900 mt-2">{fmt(totalRepaid)}</p>
        </div>
        <div className="bg-white rounded-xl border border-amber-100 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-600 uppercase">মোট বাকি</div>
          <p className="text-xl font-bold text-gray-900 mt-2">{fmt(totalOutstanding)}</p>
        </div>
        <div className="bg-white rounded-xl border border-blue-100 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 uppercase">সাপ্তাহিক মোট কর্তন</div>
          <p className="text-xl font-bold text-gray-900 mt-2">{fmt(totalWeekly)}</p>
          <p className="text-xs text-gray-400 mt-1">প্রতি সপ্তাহে</p>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left  px-4 py-3 font-semibold text-gray-600">কর্মী</th>
                <th className="text-left  px-4 py-3 font-semibold text-gray-600">লোন নং</th>
                <th className="text-left  px-4 py-3 font-semibold text-gray-600">তারিখ</th>
                <th className="text-right px-4 py-3 font-semibold text-gray-600">মূল</th>
                <th className="text-right px-4 py-3 font-semibold text-gray-600">পরিশোধিত</th>
                <th className="text-right px-4 py-3 font-semibold text-gray-600">বাকি</th>
                <th className="text-right px-4 py-3 font-semibold text-gray-600">সাপ্তাহিক</th>
                <th className="text-center px-4 py-3 font-semibold text-gray-600">স্ট্যাটাস</th>
                <th className="text-center px-4 py-3 font-semibold text-gray-600">কার্যক্রম</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr><td colSpan={9} className="px-4 py-10 text-center text-gray-400">লোড হচ্ছে...</td></tr>
              ) : loans.length === 0 ? (
                <tr><td colSpan={9} className="px-4 py-12 text-center text-gray-400">কোনো কর্মী লোন নেই</td></tr>
              ) : loans.map(l => (
                <tr key={l.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="font-medium text-gray-900">{l.employee?.name || l.partyName}</div>
                    <div className="text-xs text-gray-400">{l.employee?.code}</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-gray-500">{l.loanNumber}</td>
                  <td className="px-4 py-3 text-gray-600">{toDate(l.startDate)}</td>
                  <td className="px-4 py-3 text-right font-medium text-gray-900">{fmt(l.principalAmount)}</td>
                  <td className="px-4 py-3 text-right text-green-600">{fmt(l.totalRepaid || 0)}</td>
                  <td className="px-4 py-3 text-right text-red-600 font-medium">{fmt(l.outstanding || 0)}</td>
                  <td className="px-4 py-3 text-right text-blue-600">{fmt(l.weeklyDeduction || 0)}</td>
                  <td className="px-4 py-3 text-center">
                    <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${statusColor[l.status] || 'bg-gray-100 text-gray-600'}`}>
                      {l.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex items-center gap-2 justify-center">
                      <button onClick={() => openRepay(l)}
                        className="text-xs text-blue-600 hover:text-blue-800 font-medium" title="পরিশোধ করুন">
                        Repay
                      </button>
                      <button onClick={() => openEdit(l)}
                        className="text-xs text-gray-500 hover:text-blue-600 font-medium" title="এডিট">
                        Edit
                      </button>
                      <button onClick={() => setViewLoan(l)}
                        className="text-xs text-gray-500 hover:text-blue-600 font-medium" title="দেখুন">
                        View
                      </button>
                      <button onClick={() => setDeleteId(l.id)}
                        className="text-gray-300 hover:text-red-600 transition-colors">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Create / Edit Modal ── */}
      {showForm && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl p-6 w-full max-w-lg shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-900">{editing ? 'লোন এডিট করুন' : 'নতুন কর্মী লোন'}</h3>
              <button onClick={() => setShowForm(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">কর্মী *</label>
                <select value={form.employeeId} required
                  onChange={e => setForm({ ...form, employeeId: e.target.value })}
                  className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:bg-white focus:ring-2 focus:ring-red-500 outline-none">
                  <option value="">— কর্মী বাছাই করুন —</option>
                  {employees.map(e => <option key={e.id} value={e.id}>{e.name} ({e.code})</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">অ্যামাউন্ট (৳) *</label>
                  <input type="number" step="0.01" min="0" value={form.amount} required
                    onChange={e => setForm({ ...form, amount: e.target.value })}
                    className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:bg-white focus:ring-2 focus:ring-red-500 outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">সুদের হার (%)</label>
                  <input type="number" step="0.01" min="0" value={form.rate}
                    onChange={e => setForm({ ...form, rate: e.target.value })}
                    className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:bg-white focus:ring-2 focus:ring-red-500 outline-none" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">সাপ্তাহিক কর্তন (৳)</label>
                <input type="number" step="0.01" min="0" value={form.weekly}
                  onChange={e => setForm({ ...form, weekly: e.target.value })}
                  className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:bg-white focus:ring-2 focus:ring-red-500 outline-none" />
                <p className="text-xs text-gray-400 mt-1">প্রতি সপ্তাহে এত টাকা বেতন থেকে কাটা হবে। শূন্য থাকলে auto-deduction হবে না।</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">শুরুর তারিখ *</label>
                  <input type="date" value={form.start} required
                    onChange={e => setForm({ ...form, start: e.target.value })}
                    className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:bg-white focus:ring-2 focus:ring-red-500 outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">শেষ তারিখ (ঐচ্ছিক)</label>
                  <input type="date" value={form.due}
                    onChange={e => setForm({ ...form, due: e.target.value })}
                    className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:bg-white focus:ring-2 focus:ring-red-500 outline-none" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">ব্যাংক / ক্যাশ অ্যাকাউন্ট *</label>
                <select value={form.bankId} required
                  onChange={e => setForm({ ...form, bankId: e.target.value })}
                  className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:bg-white focus:ring-2 focus:ring-red-500 outline-none">
                  <option value="">— বাছাই করুন —</option>
                  {bankAccounts.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">বিবরণ</label>
                <input value={form.desc}
                  onChange={e => setForm({ ...form, desc: e.target.value })}
                  placeholder="কোনো নোট..."
                  className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:bg-white focus:ring-2 focus:ring-red-500 outline-none" />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                <button type="button" onClick={() => setShowForm(false)}
                  className="px-4 py-2 bg-gray-100 text-gray-900 rounded-lg text-sm font-semibold hover:bg-gray-200">বাতিল</button>
                <button type="submit" disabled={saving}
                  className="px-5 py-2 bg-red-600 text-white rounded-lg text-sm font-semibold hover:bg-red-700 disabled:opacity-50">
                  {saving ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Repay Modal ── */}
      {repayLoan && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl p-6 w-full max-w-md shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-900">পরিশোধ করুন — {repayLoan.loanNumber}</h3>
              <button onClick={() => setRepayLoan(null)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="bg-gray-50 rounded-lg p-3 mb-4 text-sm">
              <div className="flex justify-between mb-1"><span className="text-gray-500">বাকি</span><span className="font-bold text-red-600">{fmt(repayLoan.outstanding || 0)}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">কর্মী</span><span className="font-medium">{repayLoan.employee?.name || repayLoan.partyName}</span></div>
            </div>
            <form onSubmit={handleRepay} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">তারিখ *</label>
                  <input type="date" value={repayForm.date}
                    onChange={e => setRepayForm({ ...repayForm, date: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:bg-white focus:ring-2 focus:ring-green-500 outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">মোট অ্যামাউন্ট *</label>
                  <input type="number" step="0.01" min="0" value={repayForm.amount} required
                    onChange={e => setRepayForm({ ...repayForm, amount: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:bg-white focus:ring-2 focus:ring-green-500 outline-none" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">সুদ (৳)</label>
                <input type="number" step="0.01" min="0" value={repayForm.interest}
                  onChange={e => setRepayForm({ ...repayForm, interest: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:bg-white focus:ring-2 focus:ring-green-500 outline-none" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">অ্যাকাউন্ট</label>
                <select value={repayForm.bankId}
                  onChange={e => setRepayForm({ ...repayForm, bankId: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:bg-white focus:ring-2 focus:ring-green-500 outline-none">
                  {bankAccounts.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">বিবরণ</label>
                <input value={repayForm.desc}
                  onChange={e => setRepayForm({ ...repayForm, desc: e.target.value })}
                  placeholder="ঐচ্ছিক..."
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:bg-white focus:ring-2 focus:ring-green-500 outline-none" />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                <button type="button" onClick={() => setRepayLoan(null)}
                  className="px-4 py-2 bg-gray-100 text-gray-900 rounded-lg text-sm font-semibold">বাতিল</button>
                <button type="submit" disabled={repaySaving}
                  className="px-5 py-2 bg-green-600 text-white rounded-lg text-sm font-semibold hover:bg-green-700 disabled:opacity-50">
                  {repaySaving ? 'সংরক্ষণ হচ্ছে…' : 'পরিশোধ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── View Modal ── */}
      {viewLoan && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl p-6 w-full max-w-2xl shadow-xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-900">{viewLoan.loanNumber}</h3>
              <button onClick={() => setViewLoan(null)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4 text-sm">
              <div className="bg-gray-50 rounded-lg p-3"><p className="text-xs text-gray-400">কর্মী</p><p className="font-medium">{viewLoan.employee?.name || viewLoan.partyName}</p></div>
              <div className="bg-gray-50 rounded-lg p-3"><p className="text-xs text-gray-400">মূল</p><p className="font-bold">{fmt(viewLoan.principalAmount)}</p></div>
              <div className="bg-gray-50 rounded-lg p-3"><p className="text-xs text-gray-400">সুদ হার</p><p className="font-medium">{viewLoan.interestRate}%</p></div>
              <div className="bg-gray-50 rounded-lg p-3"><p className="text-xs text-gray-400">পরিশোধিত</p><p className="font-bold text-green-600">{fmt(viewLoan.totalRepaid || 0)}</p></div>
              <div className="bg-gray-50 rounded-lg p-3"><p className="text-xs text-gray-400">বাকি</p><p className="font-bold text-red-600">{fmt(viewLoan.outstanding || 0)}</p></div>
              <div className="bg-gray-50 rounded-lg p-3"><p className="text-xs text-gray-400">সাপ্তাহিক</p><p className="font-bold text-blue-600">{fmt(viewLoan.weeklyDeduction || 0)}</p></div>
            </div>
            <h4 className="text-sm font-semibold text-gray-700 mb-2">পরিশোধ ইতিহাস</h4>
            {viewLoan.repayments.length === 0 ? (
              <p className="text-sm text-gray-400">কোনো পরিশোধ নেই</p>
            ) : (
              <table className="w-full text-xs">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="text-left  px-3 py-2 font-semibold text-gray-600">তারিখ</th>
                    <th className="text-right px-3 py-2 font-semibold text-gray-600">মোট</th>
                    <th className="text-right px-3 py-2 font-semibold text-gray-600">মূল</th>
                    <th className="text-right px-3 py-2 font-semibold text-gray-600">সুদ</th>
                    <th className="text-left  px-3 py-2 font-semibold text-gray-600">অ্যাকাউন্ট</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {viewLoan.repayments.map(r => (
                    <tr key={r.id}>
                      <td className="px-3 py-2 text-gray-600">{toDate(r.date)}</td>
                      <td className="px-3 py-2 text-right font-medium">{fmt(r.amount)}</td>
                      <td className="px-3 py-2 text-right text-green-600">{fmt(r.principal)}</td>
                      <td className="px-3 py-2 text-right text-amber-600">{fmt(r.interest)}</td>
                      <td className="px-3 py-2 text-gray-500">{r.bankAccount?.name || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Delete confirm */}
      {deleteId !== null && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl p-6 w-full max-w-sm shadow-xl text-center">
            <Trash2 className="w-10 h-10 text-red-400 mx-auto mb-3" />
            <h3 className="text-lg font-bold text-gray-900 mb-2">লোন মুছে ফেলবেন?</h3>
            <p className="text-sm text-gray-500 mb-6">মুছে ফেললে ব্যাংক ব্যালেন্স ফিরিয়ে যাবে। Repayment থাকলে মুছবে না।</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteId(null)}
                className="flex-1 px-4 py-2 bg-gray-100 text-gray-900 rounded-lg text-sm font-semibold hover:bg-gray-200">বাতিল</button>
              <button onClick={handleDelete}
                className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-semibold hover:bg-red-700">মুছে ফেলুন</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default EmployeeLoans;
