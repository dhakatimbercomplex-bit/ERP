import React, { useEffect, useMemo, useState } from 'react';
import api from '../../api/axios';

const fmt = (n: number) => '৳' + Number(n || 0).toLocaleString('en-BD', { minimumFractionDigits: 2 });
const today = () => new Date().toISOString().split('T')[0];
const fmtDate = (d: string) => d ? new Date(d).toLocaleDateString('en-GB') : '-';

const STATUS_STYLES: Record<string, { bg: string; text: string; dot: string }> = {
  Pending:     { bg: 'bg-amber-50',     text: 'text-amber-700',     dot: 'bg-amber-500' },
  Paid:        { bg: 'bg-emerald-50',   text: 'text-emerald-700',   dot: 'bg-emerald-500' },
  Dishonoured: { bg: 'bg-rose-50',      text: 'text-rose-700',      dot: 'bg-rose-500' },
  Cancelled:   { bg: 'bg-gray-100',     text: 'text-gray-500',     dot: 'bg-gray-400' },
};

type StatusKey = 'All' | 'Pending' | 'Paid' | 'Dishonoured' | 'Cancelled';

const STATUS_TABS: { key: StatusKey; label: string; sub: string }[] = [
  { key: 'All',         label: 'All',         sub: 'সব' },
  { key: 'Pending',     label: 'Pending',     sub: 'বকেয়া' },
  { key: 'Paid',        label: 'Paid',        sub: 'পেইড' },
  { key: 'Dishonoured', label: 'Dishonoured', sub: 'বাতিল/স্টপ' },
  { key: 'Cancelled',   label: 'Cancelled',   sub: 'ক্যান্সেল' },
];

const CHEQUE_TYPES = [
  { value: 'Payment', label: 'পেমেন্ট (প্রদান)' },
  { value: 'Receipt', label: 'রিসিপ্ট (গৃহীত)' },
];

const STATUSES = Object.keys(STATUS_STYLES);

const ChequeManagement: React.FC = () => {
  const [cheques, setCheques] = useState<any[]>([]);
  const [statusTab, setStatusTab] = useState<StatusKey>('All');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');

  const [form, setForm] = useState<any>({
    chequeNumber: '',
    chequeDate: today(),
    amount: '',
    payee: '',
    chequeType: 'Payment',
    status: 'Pending',
    bankAccountName: '',
    bankName: '',
    reference: '',
    notes: '',
    dueDate: '',
  });

  const load = () => {
    setLoading(true);
    api.get('/cheques')
      .then((r) => setCheques(r.data || []))
      .catch(() => setCheques([]))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const filtered = useMemo(() => {
    let list = statusTab === 'All' ? cheques : cheques.filter((c: any) => c.status === statusTab);
    if (search) {
      const q = search.toLowerCase();
      list = list.filter((c: any) =>
        String(c.chequeNumber || '').toLowerCase().includes(q) ||
        String(c.payee || '').toLowerCase().includes(q) ||
        String(c.bankName || '').toLowerCase().includes(q) ||
        String(c.bankAccountName || '').toLowerCase().includes(q) ||
        String(c.reference || '').toLowerCase().includes(q) ||
        String(c.notes || '').toLowerCase().includes(q) ||
        String(c.amount).includes(q)
      );
    }
    return list;
  }, [cheques, statusTab, search]);

  const stats = useMemo(() => {
    const sum = (s: string) => cheques.filter((c: any) => c.status === s).reduce((a, c) => a + Number(c.amount || 0), 0);
    return {
      pending:    { count: cheques.filter((c: any) => c.status === 'Pending').length,     total: sum('Pending') },
      paid:       { count: cheques.filter((c: any) => c.status === 'Paid').length,        total: sum('Paid') },
      dishonoured:{ count: cheques.filter((c: any) => c.status === 'Dishonoured').length, total: sum('Dishonoured') },
      cancelled:  { count: cheques.filter((c: any) => c.status === 'Cancelled').length,   total: sum('Cancelled') },
    };
  }, [cheques]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.chequeNumber || !form.chequeDate || !form.payee || Number(form.amount) <= 0) {
      alert('শ্বনক, তারিখ, প্রাপক/প্রদানকারী এবং অ্যামাউন্ট বাধ্যতামূলক');
      return;
    }
    setSaving(true);
    try {
      await api.post('/cheques', {
        ...form,
        amount: Number(form.amount),
        dueDate: form.dueDate || null,
      });
      setForm((f: any) => ({
        ...f,
        chequeNumber: '', amount: '', payee: '', reference: '', notes: '', dueDate: '',
        status: 'Pending',
      }));
      load();
    } catch (err: any) {
      alert('সেভ করতে সমস্যা হয়েছে: ' + (err?.response?.data?.message || err?.response?.data?.error || err.message));
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (id: number, status: string) => {
    try {
      await api.put(`/cheques/${id}`, { status });
      setCheques((prev) => prev.map((c: any) => (c.id === id ? { ...c, status } : c)));
    } catch (err: any) {
      alert('স্ট্যাটাস পরিবর্তন করা যায়নি: ' + (err?.message || ''));
    }
  };

  const removeCheque = async (id: number) => {
    if (!window.confirm('এই চেক এন্ট্রিটি মুছে ফেলতে চান?')) return;
    try {
      await api.delete(`/cheques/${id}`);
      setCheques((prev) => prev.filter((c: any) => c.id !== id));
    } catch (err: any) {
      alert('মুছে ফেলা যায়নি: ' + (err?.message || ''));
    }
  };

  const cardCls = 'bg-white rounded-2xl p-5 border shadow-sm relative overflow-hidden';

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
        <div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-100 text-indigo-800 mb-2">
            ব্যাংকিং / চেক
          </span>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">চেক ম্যানেজমেন্ট (Cheque Register)</h1>
          <p className="text-sm text-gray-500 mt-0.5">প্রদান ও গৃহীত চেকের সম্পূর্ণ হিসাব, স্ট্যাটাস ট্র্যাকিং এবং বকেয়া রিমাইন্ডার।</p>
        </div>
        <button onClick={() => window.print()}
          className="px-4 py-2 border border-gray-200 text-gray-700 text-sm font-medium rounded-xl hover:bg-gray-50 transition print:hidden">
          প্রিন্ট
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={cardCls}>
          <div className="absolute right-4 top-4 w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center text-amber-600">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
          </div>
          <p className="text-xs font-semibold text-amber-600 uppercase tracking-wider">পেন্ডিং চেক</p>
          <p className="text-2xl font-bold text-gray-900 mt-2">{fmt(stats.pending.total)}</p>
          <p className="text-xs text-gray-400 mt-1">{stats.pending.count} টি বকেয়া — জমা পাবার অপেক্ষায়</p>
        </div>
        <div className={cardCls}>
          <div className="absolute right-4 top-4 w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
          </div>
          <p className="text-xs font-semibold text-emerald-600 uppercase tracking-wider">পেইড চেক</p>
          <p className="text-2xl font-bold text-gray-900 mt-2">{fmt(stats.paid.total)}</p>
          <p className="text-xs text-gray-400 mt-1">{stats.paid.count} টি সফলভাবে সেটল হয়েছি</p>
        </div>
        <div className={cardCls}>
          <div className="absolute right-4 top-4 w-10 h-10 rounded-xl bg-rose-50 flex items-center justify-center text-rose-600">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" /></svg>
          </div>
          <p className="text-xs font-semibold text-rose-600 uppercase tracking-wider">ডিশনর (স্টপ) চেক</p>
          <p className="text-2xl font-bold text-gray-900 mt-2">{fmt(stats.dishonoured.total)}</p>
          <p className="text-xs text-gray-400 mt-1">{stats.dishonoured.count} টি জমা পায়নি — অনুসরণ দরকার</p>
        </div>
        <div className="rounded-2xl p-5 border shadow-sm relative overflow-hidden bg-gradient-to-br from-indigo-600 to-violet-700 text-white border-transparent">
          <div className="absolute right-4 top-4 w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-white">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M3 14h18M5 6h14M5 18h14" /></svg>
          </div>
          <p className="text-xs font-medium text-white/80 uppercase tracking-wider">মোট চেক এন্ট্রি</p>
          <p className="text-2xl font-bold mt-2">{cheques.length} টি</p>
          <p className="text-xs text-white/70 mt-1">সম্পূষ্ট রেজিস্টার</p>
        </div>
      </div>

      {/* Main Grid: Form (Left) & Table (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Entry Form */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-gray-100 bg-gray-50">
            <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-indigo-100 text-indigo-700">নতুন চেক এন্ট্রি</span>
          </div>
          <form onSubmit={submit} className="p-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">চেক নম্বর *</label>
                <input value={form.chequeNumber} onChange={e => setForm({ ...form, chequeNumber: e.target.value })}
                  placeholder="যেমন: 123456"
                  className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-mono focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none transition"
                  required />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">চেক তারিখ *</label>
                <input type="date" value={form.chequeDate} onChange={e => setForm({ ...form, chequeDate: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none transition"
                  required />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">চেকের ধরন</label>
              <div className="grid grid-cols-2 gap-2">
                {CHEQUE_TYPES.map((t) => (
                  <button key={t.value} type="button"
                    onClick={() => setForm({ ...form, chequeType: t.value })}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold border transition ${
                      form.chequeType === t.value
                        ? t.value === 'Payment' ? 'bg-blue-50 border-blue-300 text-blue-700' : 'bg-emerald-50 border-emerald-300 text-emerald-700'
                        : 'bg-gray-50 border-gray-200 text-gray-500 hover:bg-gray-100'
                    }`}>
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">
                {form.chequeType === 'Payment' ? 'প্রাপক / কাউকে (Payee) *' : 'প্রদানকারী / কাহ্ন থেকে (Payer) *'}
              </label>
              <input value={form.payee} onChange={e => setForm({ ...form, payee: e.target.value })}
                placeholder="নাম বা প্রতিষ্ঠানের নাম"
                className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none transition"
                required />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">অ্যামাউন্ট (৳) *</label>
              <div className="relative">
                <span className="absolute left-3.5 top-2.5 text-gray-400 font-semibold">৳</span>
                <input type="number" min="0" step="0.01" value={form.amount}
                  onChange={e => setForm({ ...form, amount: e.target.value })}
                  placeholder="0.00"
                  className="w-full pl-8 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold text-gray-900 focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none transition"
                  required />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">ব্যাংক</label>
                <input value={form.bankName} onChange={e => setForm({ ...form, bankName: e.target.value })}
                  placeholder="যেমন: সোনালী"
                  className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none transition" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">অ্যাকাউন্ট / শাখা</label>
                <input value={form.bankAccountName} onChange={e => setForm({ ...form, bankAccountName: e.target.value })}
                  placeholder="শাখা বা অ্যাকাউন্ট"
                  className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none transition" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">স্ট্যাটাস</label>
              <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none transition">
                {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">রেফারেন্স</label>
                <input value={form.reference} onChange={e => setForm({ ...form, reference: e.target.value })}
                  placeholder="বিল/ইনভয়েস নং"
                  className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none transition" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">ডুই ডেট (ঐচ্ছিক)</label>
                <input type="date" value={form.dueDate} onChange={e => setForm({ ...form, dueDate: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none transition" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">নোট</label>
              <input value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })}
                placeholder="সংক্ষিপ্ত নোট..."
                className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none transition" />
            </div>

            <button type="submit" disabled={saving}
              className="w-full py-3 rounded-xl text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 transition shadow-md shadow-indigo-200 disabled:opacity-50">
              {saving ? 'সংরক্ষণ হচ্ছে…' : '+ চেক এন্ট্রি সংরক্ষণ'}
            </button>
          </form>
        </div>

        {/* Cheque Register Table */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden flex flex-col">
          <div className="p-5 border-b border-gray-100 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
              {STATUS_TABS.map((t) => (
                <button key={t.key} onClick={() => setStatusTab(t.key)}
                  className={`py-2 px-1 rounded-xl text-xs font-semibold transition-all flex flex-col items-center justify-center gap-0.5 ${
                    statusTab === t.key ? 'bg-indigo-50 text-indigo-700 shadow-sm border border-indigo-200' : 'text-gray-500 hover:text-gray-800 hover:bg-gray-50 border border-transparent'
                  }`}>
                  <span>{t.label}</span>
                  <span className="text-[10px] opacity-70">{t.sub}</span>
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3">
              <div className="relative flex-1">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                </span>
                <input value={search} onChange={e => setSearch(e.target.value)}
                  placeholder="চেক নম্বর, প্রাপক, ব্যাংক, রেফারেন্স খুঁজুন..."
                  className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none" />
              </div>
              <p className="text-xs text-gray-400 whitespace-nowrap">মোট {filtered.length} টি</p>
            </div>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-sm">
              <thead className="bg-gray-50/70 border-b border-gray-100 text-xs text-gray-500 uppercase tracking-wider">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">চেক নং</th>
                  <th className="text-left px-4 py-3 font-semibold">তারিখ</th>
                  <th className="text-left px-4 py-3 font-semibold">প্রাপক / প্রদানকারী</th>
                  <th className="text-left px-4 py-3 font-semibold">ব্যাংক</th>
                  <th className="text-right px-4 py-3 font-semibold">অ্যামাউন্ট</th>
                  <th className="text-center px-4 py-3 font-semibold">স্ট্যাটাস</th>
                  <th className="text-center px-4 py-3 font-semibold">কার্যক্রম</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 text-gray-700">
                {loading ? (
                  <tr><td colSpan={7} className="px-4 py-16 text-center text-gray-400">লোড হচ্ছে...</td></tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-20 text-center">
                      <div className="flex flex-col items-center justify-center gap-3">
                        <div className="w-14 h-14 rounded-2xl flex items-center justify-center bg-indigo-50 text-indigo-600">
                          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M3 14h18M5 6h14a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2z" /></svg>
                        </div>
                        <p className="text-sm font-medium text-gray-600">কোনো চেক এন্ট্রি নেই</p>
                        <p className="text-xs text-gray-400">বাঁ পাশের ফর্ম থেকে নতুন চেক যোগ করুন</p>
                      </div>
                    </td>
                  </tr>
                ) : filtered.map((c: any) => {
                  const s = STATUS_STYLES[c.status] || STATUS_STYLES.Pending;
                  return (
                    <tr key={c.id} className="hover:bg-gray-50/80 transition-colors">
                      <td className="px-4 py-3.5 font-mono text-xs font-bold text-gray-900">{c.chequeNumber}</td>
                      <td className="px-4 py-3.5 text-xs text-gray-600">{fmtDate(c.chequeDate)}</td>
                      <td className="px-4 py-3.5">
                        <span className="font-medium text-gray-900 text-xs">{c.payee || '—'}</span>
                        <span className={`block text-[10px] font-semibold ${c.chequeType === 'Receipt' ? 'text-emerald-600' : 'text-blue-600'}`}>
                          {c.chequeType === 'Receipt' ? 'রিসিপ্ট' : 'পেমেন্ট'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-gray-600">
                        {c.bankName || c.bankAccountName ? (
                          <div>{c.bankName || '—'}{c.bankAccountName && <span className="block text-[10px] text-gray-400">{c.bankAccountName}</span>}</div>
                        ) : '—'}
                      </td>
                      <td className={`px-4 py-3.5 text-right font-bold ${c.chequeType === 'Receipt' ? 'text-emerald-600' : 'text-gray-900'}`}>
                        {c.chequeType === 'Receipt' ? '+' : '−'} {fmt(c.amount)}
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <select value={c.status} onChange={e => changeStatus(c.id, e.target.value)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border-0 outline-none cursor-pointer ${s.bg} ${s.text}`}
                          style={{ appearance: 'none' }}>
                          {STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
                        </select>
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <button onClick={() => removeCheque(c.id)} title="মুছে ফেলুন"
                          className="p-1.5 rounded-lg hover:bg-rose-50 text-gray-400 hover:text-rose-600 transition">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ChequeManagement;
