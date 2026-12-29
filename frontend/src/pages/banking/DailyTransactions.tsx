import React, { useEffect, useState, useMemo } from 'react';
import api from '../../api/axios';

const fmt = (n: number) => '৳' + Number(n || 0).toLocaleString('en-BD', { minimumFractionDigits: 2 });
const today = () => new Date().toISOString().split('T')[0];
const fmtDate = (d: string) => d ? new Date(d).toLocaleDateString('en-GB') : '-';

const EXPENSE_CATEGORIES = [
  'নাস্তা / খাবার', 'যাতায়াত ভাড়া', 'বাড়ি ভাড়া', 'বিদ্যুৎ বিল', 'পানি বিল',
  'গ্যাস বিল', 'ইন্টারনেট বিল', 'মোবাইল বিল', 'হার্ডওয়্যার',
  'লেকার ও পলিস মালামাল', 'কাঠ / কাঁচামাল', 'মেশিনারি রিপেয়ার',
  'অফিস সাপ্লাই', 'বিজ্ঞাপন / মার্কেটিং', 'আইনি / পেশাদার',
  'ব্যাংক চার্জ', 'বিমা', 'অন্যান্য',
];

type TabKey = 'income' | 'payment' | 'expense';

const TABS: { key: TabKey; label: string; sub: string; color: string; bg: string; icon: React.ReactNode }[] = [
  { key: 'income',  label: 'Income',    sub: 'ক্যাশ ইন', color: 'text-emerald-600', bg: 'bg-emerald-50',
    icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3M9 16l-4-4m0 0l4-4" /></svg> },
  { key: 'payment', label: 'Payment',   sub: 'ক্যাশ আউট', color: 'text-blue-600', bg: 'bg-blue-50',
    icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 8l-4 4 4 4m0-8l4 4m-4-4l4 4m10 0l-4-4m4 4l-4 4m4-4H7" /></svg> },
  { key: 'expense', label: 'Expense',   sub: 'খরচ', color: 'text-rose-600', bg: 'bg-rose-50',
    icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg> },
];

const DailyTransactions: React.FC = () => {
  const [date, setDate]            = useState(today());
  const [activeTab, setActiveTab]  = useState<TabKey>('income');
  const [bankAccounts, setBankAccounts] = useState<any[]>([]);
  const [customers,    setCustomers]    = useState<any[]>([]);
  const [suppliers,    setSuppliers]    = useState<any[]>([]);
  const [invoices,     setInvoices]     = useState<any[]>([]);

  const [receipts,   setReceipts]   = useState<any[]>([]);
  const [payments,   setPayments]   = useState<any[]>([]);
  const [expenses,   setExpenses]   = useState<any[]>([]);

  const [loading, setLoading] = useState(false);
  const [saving,  setSaving]  = useState(false);

  // Form state (per tab)
  const [form, setForm] = useState<any>({
    date, bankAccountId: '', customerId: '', salesInvoiceId: '',
    supplierId: '', purchaseInvoiceId: '', category: '',
    amount: '', description: '', reference: '', paidTo: '',
  });

  // Load reference data
  useEffect(() => {
    Promise.all([
      api.get('/bank-accounts'),
      api.get('/customers'),
      api.get('/suppliers'),
      api.get('/sales-invoices'),
    ]).then(([b, c, s, inv]) => {
      setBankAccounts(b.data || []);
      setCustomers(c.data || []);
      setSuppliers(s.data || []);
      setInvoices(inv.data || []);
    }).catch(() => {});
  }, []);

  // Load day's transactions whenever date or tab changes
  useEffect(() => {
    setLoading(true);
    // Reset form to the newly selected date
    setForm((f: any) => ({ ...f, date }));

    const jobs: Promise<any>[] = [];
    jobs.push(api.get('/receipts', { params: { date } }).then(r => setReceipts(r.data || [])).catch(() => setReceipts([])));
    jobs.push(api.get('/payments', { params: { date } }).then(r => setPayments(r.data || [])).catch(() => setPayments([])));
    jobs.push(api.get('/expenses', { params: { date } }).then(r => setExpenses(r.data || [])).catch(() => setExpenses([])));
    Promise.all(jobs).finally(() => setLoading(false));
  }, [date]);

  // Customer filter for sales-invoice dropdown
  const customerInvoices = useMemo(
    () => invoices.filter((i: any) => i.customerId === Number(form.customerId) && i.status !== 'CANCELLED'),
    [invoices, form.customerId]
  );

  const totals = useMemo(() => {
    const sum = (arr: any[], key: 'amount') =>
      (arr || []).reduce((s: number, r: any) => s + Number(r?.[key] || 0), 0);
    return {
      income:  sum(receipts, 'amount'),
      payment: sum(payments, 'amount'),
      expense: sum(expenses, 'amount'),
    };
  }, [receipts, payments, expenses]);

  const net = totals.income - totals.payment - totals.expense;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      let payload: any = { ...form, amount: Number(form.amount || 0) };
      if (activeTab === 'income') {
        payload = {
          date: form.date, bankAccountId: form.bankAccountId,
          customerId: form.customerId || undefined,
          salesInvoiceId: form.salesInvoiceId || undefined,
          amount: Number(form.amount || 0),
          description: form.description, reference: form.reference,
        };
        await api.post('/receipts', payload);
      } else if (activeTab === 'payment') {
        payload = {
          date: form.date, bankAccountId: form.bankAccountId,
          supplierId: form.supplierId || undefined,
          purchaseInvoiceId: form.purchaseInvoiceId || undefined,
          amount: Number(form.amount || 0),
          description: form.description, reference: form.reference,
        };
        await api.post('/payments', payload);
      } else {
        payload = {
          date: form.date, bankAccountId: form.bankAccountId,
          category: form.category, paidTo: form.paidTo,
          amount: Number(form.amount || 0),
          description: form.description, reference: form.reference,
        };
        await api.post('/expenses', payload);
      }

      // reset amount + description + reference, keep bank/account
      setForm((f: any) => ({ ...f, amount: '', description: '', reference: '', customerId: '', salesInvoiceId: '', supplierId: '', purchaseInvoiceId: '', category: '', paidTo: '' }));

      // reload day's data
      setLoading(true);
      const jobs = [
        api.get('/receipts', { params: { date } }).then(r => setReceipts(r.data || [])).catch(() => {}),
        api.get('/payments', { params: { date } }).then(r => setPayments(r.data || [])).catch(() => {}),
        api.get('/expenses', { params: { date } }).then(r => setExpenses(r.data || [])).catch(() => {}),
      ];
      await Promise.all(jobs);
      setLoading(false);
    } catch (err: any) {
      alert('Save failed: ' + (err?.response?.data?.message || err.message));
    } finally {
      setSaving(false);
    }
  };

  const activeList = activeTab === 'income' ? receipts : activeTab === 'payment' ? payments : expenses;
  const activeTabMeta = TABS.find(t => t.key === activeTab)!;

  const renderRow = (r: any) => {
    if (activeTab === 'income') {
      return (
        <tr key={`r${r.id}`} className="hover:bg-emerald-50/40">
          <td className="px-4 py-3 font-mono text-xs text-gray-500">{r.receiptNumber}</td>
          <td className="px-4 py-3 text-gray-800">{r.customer?.name || '—'}</td>
          <td className="px-4 py-3 text-gray-600">{r.salesInvoice?.invoiceNumber || '—'}</td>
          <td className="px-4 py-3 text-gray-600">{r.bankAccount?.name}</td>
          <td className="px-4 py-3 text-right font-semibold text-emerald-700">+ {fmt(r.amount)}</td>
          <td className="px-4 py-3 text-gray-500">{r.description || '—'}</td>
          <td className="px-4 py-3 text-gray-400 text-xs">{fmtDate(r.date)}</td>
        </tr>
      );
    }
    if (activeTab === 'payment') {
      return (
        <tr key={`p${r.id}`} className="hover:bg-blue-50/40">
          <td className="px-4 py-3 font-mono text-xs text-gray-500">{r.paymentNumber}</td>
          <td className="px-4 py-3 text-gray-800">{r.supplier?.name || r.employee?.name || '—'}</td>
          <td className="px-4 py-3 text-gray-600">{r.purchaseInvoice?.invoiceNumber || '—'}</td>
          <td className="px-4 py-3 text-gray-600">{r.bankAccount?.name}</td>
          <td className="px-4 py-3 text-right font-semibold text-blue-700">− {fmt(r.amount)}</td>
          <td className="px-4 py-3 text-gray-500">{r.description || '—'}</td>
          <td className="px-4 py-3 text-gray-400 text-xs">{fmtDate(r.date)}</td>
        </tr>
      );
    }
    return (
      <tr key={`e${r.id}`} className="hover:bg-rose-50/40">
        <td className="px-4 py-3 font-mono text-xs text-gray-500">{r.expenseNumber}</td>
        <td className="px-4 py-3 text-gray-800">{r.category}</td>
        <td className="px-4 py-3 text-gray-600">{r.paidTo || '—'}</td>
        <td className="px-4 py-3 text-gray-600">{r.bankAccount?.name}</td>
        <td className="px-4 py-3 text-right font-semibold text-rose-700">− {fmt(r.amount)}</td>
        <td className="px-4 py-3 text-gray-500">{r.description || '—'}</td>
        <td className="px-4 py-3 text-gray-400 text-xs">{fmtDate(r.date)}</td>
      </tr>
    );
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">দৈনিক লেনদেন</h1>
          <p className="text-sm text-gray-500 mt-1">প্রতিদিনের সব Income · Payment · Expense এক জায়গায়</p>
        </div>
        <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-lg px-3 py-2 shadow-sm">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)}
            className="border-0 focus:ring-0 text-sm bg-transparent" />
          <button onClick={() => setDate(today())}
            className="text-xs font-medium px-3 py-1 bg-gray-100 rounded hover:bg-gray-200 text-gray-600">আজ</button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-xl border border-emerald-200 shadow-sm p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-emerald-700 uppercase tracking-wide">Income</span>
            <span className="text-emerald-500">{TABS[0].icon}</span>
          </div>
          <p className="text-2xl font-bold text-emerald-700">+ {fmt(totals.income)}</p>
          <p className="text-xs text-gray-400 mt-1">{receipts.length} টি এন্ট্রি</p>
        </div>
        <div className="bg-white rounded-xl border border-blue-200 shadow-sm p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-blue-700 uppercase tracking-wide">Payment</span>
            <span className="text-blue-500">{TABS[1].icon}</span>
          </div>
          <p className="text-2xl font-bold text-blue-700">− {fmt(totals.payment)}</p>
          <p className="text-xs text-gray-400 mt-1">{payments.length} টি এন্ট্রি</p>
        </div>
        <div className="bg-white rounded-xl border border-rose-200 shadow-sm p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-rose-700 uppercase tracking-wide">Expense</span>
            <span className="text-rose-500">{TABS[2].icon}</span>
          </div>
          <p className="text-2xl font-bold text-rose-700">− {fmt(totals.expense)}</p>
          <p className="text-xs text-gray-400 mt-1">{expenses.length} টি এন্ট্রি</p>
        </div>
        <div className={`rounded-xl border shadow-sm p-4 ${net >= 0 ? 'bg-gradient-to-br from-green-50 to-emerald-50 border-green-200' : 'bg-gradient-to-br from-rose-50 to-red-50 border-rose-200'}`}>
          <div className="flex items-center justify-between mb-2">
            <span className={`text-xs font-semibold uppercase tracking-wide ${net >= 0 ? 'text-green-700' : 'text-rose-700'}`}>দৈনিক নেট</span>
            <span className={net >= 0 ? 'text-green-500' : 'text-rose-500'}>
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={net >= 0 ? 'M5 13l4 4L19 7' : 'M6 18L18 6M6 6l12 12'} />
              </svg>
            </span>
          </div>
          <p className={`text-2xl font-bold ${net >= 0 ? 'text-green-700' : 'text-rose-700'}`}>
            {net >= 0 ? '+' : ''}{fmt(net)}
          </p>
          <p className="text-xs text-gray-500 mt-1">আয় − ক্যাশ আউট</p>
        </div>
      </div>

      {/* Tabs + Entry form */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Tabs + form */}
        <div className="lg:col-span-1 bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="flex border-b border-gray-100">
            {TABS.map(t => (
              <button key={t.key} onClick={() => setActiveTab(t.key)}
                className={`flex-1 py-3 text-xs font-semibold uppercase tracking-wide transition-colors border-b-2 ${
                  activeTab === t.key
                    ? 'border-current text-gray-900'
                    : 'border-transparent text-gray-400 hover:text-gray-600'
                }`}
              >
                <div className="flex flex-col items-center gap-1">
                  <span className={activeTab === t.key ? t.color : ''}>{t.icon}</span>
                  <span>{t.label}</span>
                  <span className="text-[10px] font-normal text-gray-400">{t.sub}</span>
                </div>
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="p-4 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1 uppercase tracking-wide">তারিখ</label>
              <input type="date" value={form.date}
                onChange={e => { setForm({ ...form, date: e.target.value }); setDate(e.target.value); }}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-gray-900 outline-none" />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1 uppercase tracking-wide">আকাশ / ব্যাংক</label>
              <select value={form.bankAccountId} onChange={e => setForm({ ...form, bankAccountId: e.target.value })}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-gray-900 outline-none bg-white">
                <option value="">— বাছাই করুন —</option>
                {bankAccounts.map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>

            {activeTab === 'income' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1 uppercase tracking-wide">কাস্টমার (ঐচ্ছিক)</label>
                  <select value={form.customerId} onChange={e => setForm({ ...form, customerId: e.target.value, salesInvoiceId: '' })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-gray-900 outline-none bg-white">
                    <option value="">— যেকোনো কাস্টমার —</option>
                    {customers.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                {form.customerId && (
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1 uppercase tracking-wide">সেলস ইনভয়েস (ঐচ্ছিক)</label>
                    <select value={form.salesInvoiceId} onChange={e => setForm({ ...form, salesInvoiceId: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-gray-900 outline-none bg-white">
                      <option value="">— সরাসরি ইনকাম —</option>
                      {customerInvoices.map((i: any) => (
                        <option key={i.id} value={i.id}>{i.invoiceNumber} — {fmt(i.total)}</option>
                      ))}
                    </select>
                  </div>
                )}
              </>
            )}

            {activeTab === 'payment' && (
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1 uppercase tracking-wide">সাপ্লায়ার (ঐচ্ছিক)</label>
                <select value={form.supplierId} onChange={e => setForm({ ...form, supplierId: e.target.value, purchaseInvoiceId: '' })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-gray-900 outline-none bg-white">
                  <option value="">— যেকোনো সাপ্লায়ার —</option>
                  {suppliers.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
            )}

            {activeTab === 'expense' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1 uppercase tracking-wide">ক্যাটাগরি</label>
                  <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-gray-900 outline-none bg-white">
                    <option value="">— বাছাই করুন —</option>
                    {EXPENSE_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1 uppercase tracking-wide">কেকে দেওয়া (ঐচ্ছিক)</label>
                  <input value={form.paidTo} onChange={e => setForm({ ...form, paidTo: e.target.value })}
                    placeholder="যেমন: ক্যালার, যানবাহন"
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-gray-900 outline-none" />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1 uppercase tracking-wide">আমাউন্ট (৳)</label>
              <input type="number" min="0" step="0.01" value={form.amount}
                onChange={e => setForm({ ...form, amount: e.target.value })}
                placeholder="0.00"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-gray-900 outline-none"
                required />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1 uppercase tracking-wide">বিবরণ (ঐচ্ছিক)</label>
              <input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })}
                placeholder="সংক্ষেপে লিখুন..."
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-gray-900 outline-none" />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1 uppercase tracking-wide">রেফারেন্স / নোট (ঐচ্ছিক)</label>
              <input value={form.reference} onChange={e => setForm({ ...form, reference: e.target.value })}
                placeholder="চেক # / TRN # / নোট"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-gray-900 outline-none" />
            </div>

            <button type="submit" disabled={saving}
              className={`w-full py-2.5 rounded-lg text-sm font-semibold text-white transition-colors disabled:opacity-50 ${
                activeTab === 'income' ? 'bg-emerald-600 hover:bg-emerald-700'
                : activeTab === 'payment' ? 'bg-blue-600 hover:bg-blue-700'
                : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              {saving ? 'সেভ হচ্ছে…' : 'সেভ করুন'}
            </button>
          </form>
        </div>

        {/* Right: day's entries */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
            <div>
              <h2 className="text-sm font-semibold text-gray-800">{activeTabMeta.label} এন্ট্রি</h2>
              <p className="text-xs text-gray-400">{fmtDate(date)} এর {activeList.length} টি এন্ট্রি</p>
            </div>
            <div className="text-xs text-gray-500">
              সর্বমোট: <strong className={activeTabMeta.color}>
                {activeTab === 'income' ? fmt(totals.income) : fmt(activeTab === 'payment' ? totals.payment : totals.expense)}
              </strong>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  {activeTab === 'income' && (
                    <>
                      <th className="text-left px-4 py-2.5 font-semibold text-gray-500">Receipt #</th>
                      <th className="text-left px-4 py-2.5 font-semibold text-gray-500">Customer</th>
                      <th className="text-left px-4 py-2.5 font-semibold text-gray-500">Invoice</th>
                    </>
                  )}
                  {activeTab === 'payment' && (
                    <>
                      <th className="text-left px-4 py-2.5 font-semibold text-gray-500">Payment #</th>
                      <th className="text-left px-4 py-2.5 font-semibold text-gray-500">Supplier / Emp</th>
                      <th className="text-left px-4 py-2.5 font-semibold text-gray-500">Invoice</th>
                    </>
                  )}
                  {activeTab === 'expense' && (
                    <>
                      <th className="text-left px-4 py-2.5 font-semibold text-gray-500">Expense #</th>
                      <th className="text-left px-4 py-2.5 font-semibold text-gray-500">Category</th>
                      <th className="text-left px-4 py-2.5 font-semibold text-gray-500">Paid To</th>
                    </>
                  )}
                  <th className="text-left px-4 py-2.5 font-semibold text-gray-500">Account</th>
                  <th className="text-right px-4 py-2.5 font-semibold text-gray-500">Amount</th>
                  <th className="text-left px-4 py-2.5 font-semibold text-gray-500">Description</th>
                  <th className="text-left px-4 py-2.5 font-semibold text-gray-500">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {loading ? (
                  <tr><td colSpan={7} className="px-4 py-10 text-center text-gray-400">Loading…</td></tr>
                ) : activeList.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center">
                      <div className="flex flex-col items-center gap-2">
                        <div className={`w-12 h-12 rounded-full flex items-center justify-center ${activeTabMeta.bg} ${activeTabMeta.color}`}>
                          {activeTabMeta.icon}
                        </div>
                        <p className="text-sm text-gray-500">এই দিনে কোনো {activeTabMeta.label} এন্ট্রি নেই</p>
                        <p className="text-xs text-gray-400">উপরের ফর্ম থেকে নতুন এন্ট্রি যোগ করুন</p>
                      </div>
                    </td>
                  </tr>
                ) : activeList.map(renderRow)}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DailyTransactions;
