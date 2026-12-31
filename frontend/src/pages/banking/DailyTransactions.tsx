import React, { useEffect, useState, useMemo } from 'react';
import api from '../../api/axios';

const fmt = (n: number) => '৳' + Number(n || 0).toLocaleString('en-BD', { minimumFractionDigits: 2 });
const today = () => new Date().toISOString().split('T')[0];
const fmtDate = (d: string) => d ? new Date(d).toLocaleDateString('en-GB') : '-';

const STORAGE_KEY = 'expense_categories';
const STORAGE_KEY_PAID_TOS = 'paid_tos';

const DEFAULT_EXPENSE_CATEGORIES = [
  'নাস্তা / খাবার', 'যাতায়াত ভাড়া', 'বাড়ি ভাড়া', 'বিদ্যুৎ বিল', 'পানি বিল',
  'গ্যাস বিল', 'ইন্টারনেট বিল', 'মোবাইল বিল', 'হার্ডওয়্যার',
  'লেকার ও পলিস মালামাল', 'কাঠ / কাঁচামাল', 'মেশিনারি রিপেয়ার',
  'অফিস সাপ্লাই', 'বিজ্ঞাপন / মার্কেটিং', 'আইনি / পেশাদার',
  'ব্যাংক চার্জ', 'বিমা', 'অন্যান্য',
];

const loadExpenseCategories = (): string[] => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return DEFAULT_EXPENSE_CATEGORIES;
    const cats: string[] = JSON.parse(saved);
    return Array.isArray(cats) && cats.length > 0 ? cats : DEFAULT_EXPENSE_CATEGORIES;
  } catch { return DEFAULT_EXPENSE_CATEGORIES; }
};

const loadPaidTos = (): string[] => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_PAID_TOS);
    if (!saved) return [];
    const pts: string[] = JSON.parse(saved);
    return Array.isArray(pts) ? pts : [];
  } catch { return []; }
};

type TabKey = 'income' | 'payment' | 'expense';

const TABS: { key: TabKey; label: string; sub: string; color: string; bg: string; border: string; icon: React.ReactNode }[] = [
  { key: 'income',  label: 'Income',    sub: 'ক্যাশ ইন / আয়', color: 'text-emerald-700', bg: 'bg-emerald-50/80', border: 'border-emerald-200',
    icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg> },
  { key: 'payment', label: 'Payment',   sub: 'ক্যাশ আউট / প্রদান', color: 'text-blue-700', bg: 'bg-blue-50/80', border: 'border-blue-200',
    icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" /></svg> },
  { key: 'expense', label: 'Expense',   sub: 'দৈনিক খরচ', color: 'text-rose-700', bg: 'bg-rose-50/80', border: 'border-rose-200',
    icon: <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg> },
];

const DailyTransactions: React.FC = () => {
  const [view, setView]            = useState<'entry' | 'summary'>('entry');
  const [date, setDate]            = useState(today());
  const [activeTab, setActiveTab]  = useState<TabKey>('income');
  const [bankAccounts, setBankAccounts] = useState<any[]>([]);
  const [customers,    setCustomers]    = useState<any[]>([]);
  const [suppliers,    setSuppliers]    = useState<any[]>([]);
  const [invoices,     setInvoices]     = useState<any[]>([]);

  const [receipts,   setReceipts]   = useState<any[]>([]);
  const [payments,   setPayments]   = useState<any[]>([]);
  const [expenses,   setExpenses]   = useState<any[]>([]);

  // Summary view: full data + date range
  const [allReceipts,  setAllReceipts]  = useState<any[]>([]);
  const [allPayments,  setAllPayments]  = useState<any[]>([]);
  const [allExpenses,  setAllExpenses]  = useState<any[]>([]);
  const [fromDate, setFromDate] = useState(today());
  const [toDate,   setToDate]   = useState(today());

  const [loading, setLoading] = useState(false);
  const [saving,  setSaving]  = useState(false);
  const [search,  setSearch]  = useState('');

  // Expense category management (shared with Expenses page via localStorage)
  const [categories, setCategories] = useState<string[]>(loadExpenseCategories);
  const [catModal, setCatModal]     = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [editCat, setEditCat]       = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState('');

  // Category transaction view
  const [catViewModal, setCatViewModal] = useState(false);
  const [catViewName, setCatViewName]   = useState('');

  // Customer transaction view (Income)
  const [custViewModal, setCustViewModal] = useState(false);
  const [custViewName, setCustViewName]   = useState('');

  // Supplier transaction view (Payment)
  const [supViewModal, setSupViewModal] = useState(false);
  const [supViewName, setSupViewName]   = useState('');

  // PaidTo management
  const [paidTos, setPaidTos] = useState<string[]>(loadPaidTos);
  const [paidToModal, setPaidToModal]     = useState(false);
  const [newPaidToName, setNewPaidToName] = useState('');
  const [editPaidTo, setEditPaidTo]       = useState<string | null>(null);
  const [editPaidToName, setEditPaidToName] = useState('');

  const persistCategories = (cats: string[]) => {
    setCategories(cats);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cats));
  };

  const persistPaidTos = (pts: string[]) => {
    setPaidTos(pts);
    localStorage.setItem(STORAGE_KEY_PAID_TOS, JSON.stringify(pts));
  };

  const addCategory = () => {
    const name = newCatName.trim();
    if (!name || categories.includes(name)) return;
    persistCategories([...categories, name]);
    setNewCatName('');
  };

  const startEditCat = (cat: string) => { setEditCat(cat); setEditCatName(cat); };

  const saveEditCat = () => {
    const name = editCatName.trim();
    if (!name || !editCat) return;
    if (name === editCat) { setEditCat(null); return; }
    if (categories.includes(name)) return;
    persistCategories(categories.map(c => c === editCat ? name : c));
    setForm((f: any) => ({ ...f, category: f.category === editCat ? name : f.category }));
    setEditCat(null);
  };

  const removeCategory = (cat: string) => {
    if (!window.confirm(`"${cat}" ক্যাটাগরি মুছে ফেলতে চান?`)) return;
    persistCategories(categories.filter(c => c !== cat));
    setForm((f: any) => ({ ...f, category: f.category === cat ? '' : f.category }));
  };

  const addPaidTo = () => {
    const name = newPaidToName.trim();
    if (!name || paidTos.includes(name)) return;
    persistPaidTos([...paidTos, name]);
    setNewPaidToName('');
  };

  const startEditPaidTo = (pt: string) => { setEditPaidTo(pt); setEditPaidToName(pt); };

  const saveEditPaidTo = () => {
    const name = editPaidToName.trim();
    if (!name || !editPaidTo) return;
    if (name === editPaidTo) { setEditPaidTo(null); return; }
    if (paidTos.includes(name)) return;
    persistPaidTos(paidTos.map(pt => pt === editPaidTo ? name : pt));
    setForm((f: any) => ({ ...f, paidTo: f.paidTo === editPaidTo ? name : f.paidTo }));
    setEditPaidTo(null);
  };

  const removePaidTo = (pt: string) => {
    if (!window.confirm(`"${pt}" প্রাপক মুছে ফেলতে চান?`)) return;
    persistPaidTos(paidTos.filter(p => p !== pt));
    setForm((f: any) => ({ ...f, paidTo: f.paidTo === pt ? '' : f.paidTo }));
  };

  const [form, setForm] = useState<any>({
    date, bankAccountId: '', customerId: '', salesInvoiceId: '',
    supplierId: '', purchaseInvoiceId: '', category: '',
    amount: '', description: '', reference: '', paidTo: '',
    customerName: '', supplierName: '',
    paidByCheque: false, chequeBank: '', chequeDate: '',
  });

  // Editing an existing entry (id + which list it belongs to)
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingKind, setEditingKind] = useState<TabKey | null>(null);

  const openEdit = (kind: TabKey, r: any) => {
    setActiveTab(kind);
    setView('entry');
    setEditingId(r.id);
    setEditingKind(kind);
    const base = {
      bankAccountId: r.bankAccountId || '',
      amount: String(r.amount ?? ''),
      description: r.description || '',
      reference: r.reference || '',
      paidByCheque: Boolean(r.paidByCheque),
      chequeBank: r.chequeBank || '',
      chequeDate: r.chequeDate ? new Date(r.chequeDate).toISOString().split('T')[0] : '',
      customerName: '', supplierName: '',
    };
    if (kind === 'income') {
      setForm({
        ...base, date: r.date?.split('T')[0] || date,
        customerId: r.customer?.id ? String(r.customer.id) : '',
        salesInvoiceId: r.salesInvoiceId ? String(r.salesInvoiceId) : '',
        category: '', supplierId: '', purchaseInvoiceId: '', paidTo: '',
      });
    } else if (kind === 'payment') {
      setForm({
        ...base, date: r.date?.split('T')[0] || date,
        supplierId: r.supplier?.id ? String(r.supplier.id) : '',
        purchaseInvoiceId: r.purchaseInvoiceId ? String(r.purchaseInvoiceId) : '',
        customerId: '', salesInvoiceId: '', category: '', paidTo: '',
      });
    } else {
      setForm({
        ...base, date: r.date?.split('T')[0] || date,
        category: r.category || '', paidTo: r.paidTo || '',
        customerId: '', salesInvoiceId: '', supplierId: '', purchaseInvoiceId: '',
      });
    }
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditingKind(null);
    setForm((f: any) => ({
      ...f, amount: '', description: '', reference: '',
      customerId: '', salesInvoiceId: '', supplierId: '',
      purchaseInvoiceId: '', category: '', paidTo: '',
      customerName: '', supplierName: '',
      paidByCheque: false, chequeBank: '', chequeDate: ''
    }));
  };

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
      if (b.data?.length > 0) {
        setForm((f: any) => ({ ...f, bankAccountId: b.data[0].id }));
      }
    }).catch(() => {});
  }, []);

  // Load day's transactions
  useEffect(() => {
    setLoading(true);
    setForm((f: any) => ({ ...f, date }));

    const jobs = [
      api.get('/receipts', { params: { date } }).then(r => setReceipts(r.data || [])).catch(() => setReceipts([])),
      api.get('/payments', { params: { date } }).then(r => setPayments(r.data || [])).catch(() => setPayments([])),
      api.get('/expenses', { params: { date } }).then(r => setExpenses(r.data || [])).catch(() => setExpenses([])),
    ];
    Promise.all(jobs).finally(() => setLoading(false));
  }, [date]);

  // Load full data for the summary (date-range) view
  useEffect(() => {
    if (view !== 'summary') return;
    setLoading(true);
    Promise.all([
      api.get('/receipts').then(r => setAllReceipts(r.data || [])).catch(() => setAllReceipts([])),
      api.get('/payments').then(r => setAllPayments(r.data || [])).catch(() => setAllPayments([])),
      api.get('/expenses').then(r => setAllExpenses(r.data || [])).catch(() => setAllExpenses([])),
    ]).finally(() => setLoading(false));
  }, [view]);

  const customerInvoices = useMemo(
    () => invoices.filter((i: any) => i.customerId === Number(form.customerId) && i.status !== 'CANCELLED'),
    [invoices, form.customerId]
  );

  // Group all entries by date within the selected range, for the summary view
  const summaryDays = useMemo(() => {
    const dayKey = (d: any): string | null => {
      if (!d) return null;
      const dt = new Date(d);
      if (isNaN(dt.getTime())) return null;
      return dt.toISOString().split('T')[0];
    };
    const map = new Map<string, { income: number; payment: number; expense: number; counts: [number, number, number] }>();
    const add = (list: any[], kind: 0 | 1 | 2) => {
      (list || []).forEach((r: any) => {
        const key = dayKey(r.date);
        if (!key) return;
        if (key < fromDate || key > toDate) return;
        if (!map.has(key)) map.set(key, { income: 0, payment: 0, expense: 0, counts: [0, 0, 0] });
        const e = map.get(key)!;
        const amt = Number(r.amount || 0);
        if (kind === 0) { e.income += amt; e.counts[0] += 1; }
        if (kind === 1) { e.payment += amt; e.counts[1] += 1; }
        if (kind === 2) { e.expense += amt; e.counts[2] += 1; }
      });
    };
    add(allReceipts, 0);
    add(allPayments, 1);
    add(allExpenses, 2);
    return Array.from(map.entries())
      .map(([ds, e]) => ({ date: ds, ...e, net: e.income - e.payment - e.expense }))
      .sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [allReceipts, allPayments, allExpenses, fromDate, toDate]);

  const summaryTotals = useMemo(() => {
    return summaryDays.reduce((acc, d) => ({
      income:  acc.income  + d.income,
      payment: acc.payment + d.payment,
      expense: acc.expense + d.expense,
      entries: acc.entries + d.counts[0] + d.counts[1] + d.counts[2],
      days:    acc.days + 1,
    }), { income: 0, payment: 0, expense: 0, entries: 0, days: 0 });
  }, [summaryDays]);

  const totals = useMemo(() => {
    const sum = (arr: any[]) => (arr || []).reduce((s: number, r: any) => s + Number(r?.amount || 0), 0);
    return {
      income:  sum(receipts),
      payment: sum(payments),
      expense: sum(expenses),
    };
  }, [receipts, payments, expenses]);

  const net = totals.income - totals.payment - totals.expense;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.amount || Number(form.amount) <= 0) {
      alert('সঠিক অ্যামাউন্ট দিন');
      return;
    }
    setSaving(true);
    try {
      let customerId = form.customerId || undefined;
      let supplierId = form.supplierId || undefined;

      // Resolve typed customer name → existing or new customer
      if (activeTab === 'income' && !customerId && form.customerName?.trim()) {
        const existing = customers.find((c: any) => c.name?.trim().toLowerCase() === form.customerName.trim().toLowerCase());
        if (existing) {
          customerId = existing.id;
        } else {
          const created = await api.post('/customers', { name: form.customerName.trim() });
          customerId = created.data?.id;
          setCustomers((prev) => [...prev, created.data]);
        }
      }

      // Resolve typed supplier name → existing or new supplier
      if (activeTab === 'payment' && !supplierId && form.supplierName?.trim()) {
        const existing = suppliers.find((s: any) => s.name?.trim().toLowerCase() === form.supplierName.trim().toLowerCase());
        if (existing) {
          supplierId = existing.id;
        } else {
          const created = await api.post('/suppliers', { name: form.supplierName.trim() });
          supplierId = created.data?.id;
          setSuppliers((prev) => [...prev, created.data]);
        }
      }

      const chequePayload = {
        paidByCheque: Boolean(form.paidByCheque),
        chequeBank:   form.paidByCheque ? form.chequeBank : undefined,
        chequeDate:   form.paidByCheque ? form.chequeDate : undefined,
      };

      const endpoint = activeTab === 'income' ? '/receipts' : activeTab === 'payment' ? '/payments' : '/expenses';

      const payload =
        activeTab === 'income'
          ? { date: form.date, bankAccountId: form.bankAccountId,
              customerId, salesInvoiceId: form.salesInvoiceId || undefined,
              amount: Number(form.amount), description: form.description, reference: form.reference,
              ...chequePayload }
          : activeTab === 'payment'
          ? { date: form.date, bankAccountId: form.bankAccountId,
              supplierId, purchaseInvoiceId: form.purchaseInvoiceId || undefined,
              amount: Number(form.amount), description: form.description, reference: form.reference,
              ...chequePayload }
          : { date: form.date, bankAccountId: form.bankAccountId,
              category: (form.category?.trim() || 'অন্যান্য'), paidTo: form.paidTo,
              amount: Number(form.amount), description: form.description, reference: form.reference };

      if (activeTab === 'expense') {
        const catName = form.category?.trim() || 'অন্যান্য';
        if (!categories.includes(catName)) persistCategories([...categories, catName]);
      }

      if (editingId) {
        await api.put(`${endpoint}/${editingId}`, payload);
      } else {
        await api.post(endpoint, payload);
      }

      // Reset editing state
      setEditingId(null);
      setEditingKind(null);

      // Reset form fields except date & bank account
      setForm((f: any) => ({
        ...f, amount: '', description: '', reference: '',
        customerId: '', salesInvoiceId: '', supplierId: '',
        purchaseInvoiceId: '', category: '', paidTo: '',
        customerName: '', supplierName: '',
        paidByCheque: false, chequeBank: '', chequeDate: ''
      }));

      // Reload data
      const [r, p, ex] = await Promise.all([
        api.get('/receipts', { params: { date } }),
        api.get('/payments', { params: { date } }),
        api.get('/expenses', { params: { date } }),
      ]);
      setReceipts(r.data || []);
      setPayments(p.data || []);
      setExpenses(ex.data || []);
    } catch (err: any) {
      alert('সেভ করতে সমস্যা হয়েছে: ' + (err?.response?.data?.message || err.message));
    } finally {
      setSaving(false);
    }
  };

  const removeItem = async (type: TabKey, id: number) => {
    if (!window.confirm('এই এন্ট্রিটি মুছে ফেলতে চান?')) return;
    try {
      const endpoint = type === 'income' ? '/receipts' : type === 'payment' ? '/payments' : '/expenses';
      await api.delete(`${endpoint}/${id}`);
      if (type === 'income') setReceipts(receipts.filter(x => x.id !== id));
      if (type === 'payment') setPayments(payments.filter(x => x.id !== id));
      if (type === 'expense') setExpenses(expenses.filter(x => x.id !== id));
    } catch (err: any) {
      alert('মুছে ফেলা যায়নি');
    }
  };

  // Edit transaction modal state
  const [editModal, setEditModal] = useState(false);
  const [editItem, setEditItem] = useState<{ type: TabKey; id: number; data: any } | null>(null);
  const [editForm, setEditForm] = useState<any>({});

  const openEditItem = (type: TabKey, item: any) => {
    setEditItem({ type, id: item.id, data: item });
    setEditForm({
      date: item.date,
      bankAccountId: item.bankAccountId || '',
      amount: String(item.amount || ''),
      description: item.description || '',
      reference: item.reference || '',
      customerId: item.customerId || '',
      salesInvoiceId: item.salesInvoiceId || '',
      supplierId: item.supplierId || '',
      purchaseInvoiceId: item.purchaseInvoiceId || '',
      category: item.category || '',
      paidTo: item.paidTo || '',
      paidByCheque: Boolean(item.paidByCheque),
      chequeBank: item.chequeBank || '',
      chequeDate: item.chequeDate || '',
      customerName: item.customer?.name || '',
      supplierName: item.supplier?.name || '',
    });
    setEditModal(true);
  };

  const updateItem = async () => {
    if (!editItem) return;
    if (!editForm.amount || Number(editForm.amount) <= 0) {
      alert('সঠিক অ্যামাউন্ট দিন');
      return;
    }
    setSaving(true);
    try {
      const endpoint = editItem.type === 'income' ? '/receipts'
        : editItem.type === 'payment' ? '/payments' : '/expenses';

      if (editItem.type === 'income') {
        await api.put(`${endpoint}/${editItem.id}`, {
          date: editForm.date, bankAccountId: editForm.bankAccountId,
          customerId: editForm.customerId || undefined,
          salesInvoiceId: editForm.salesInvoiceId || undefined,
          amount: Number(editForm.amount),
          description: editForm.description, reference: editForm.reference,
          paidByCheque: Boolean(editForm.paidByCheque),
          chequeBank: editForm.paidByCheque ? editForm.chequeBank : undefined,
          chequeDate: editForm.paidByCheque ? editForm.chequeDate : undefined,
        });
      } else if (editItem.type === 'payment') {
        await api.put(`${endpoint}/${editItem.id}`, {
          date: editForm.date, bankAccountId: editForm.bankAccountId,
          supplierId: editForm.supplierId || undefined,
          purchaseInvoiceId: editForm.purchaseInvoiceId || undefined,
          amount: Number(editForm.amount),
          description: editForm.description, reference: editForm.reference,
          paidByCheque: Boolean(editForm.paidByCheque),
          chequeBank: editForm.paidByCheque ? editForm.chequeBank : undefined,
          chequeDate: editForm.paidByCheque ? editForm.chequeDate : undefined,
        });
      } else {
        await api.put(`${endpoint}/${editItem.id}`, {
          date: editForm.date, bankAccountId: editForm.bankAccountId,
          category: editForm.category || 'অন্যান্য', paidTo: editForm.paidTo,
          amount: Number(editForm.amount),
          description: editForm.description, reference: editForm.reference,
        });
      }

      // Reload current date's lists
      const [r, p, ex] = await Promise.all([
        api.get('/receipts', { params: { date } }),
        api.get('/payments', { params: { date } }),
        api.get('/expenses', { params: { date } }),
      ]);
      setReceipts(r.data || []);
      setPayments(p.data || []);
      setExpenses(ex.data || []);
      setEditModal(false);
    } catch (err: any) {
      alert('আপডেট করতে সমস্যা হয়েছে: ' + (err?.response?.data?.message || err.message));
    } finally {
      setSaving(false);
    }
  };

  const activeList = useMemo(() => {
    const list = activeTab === 'income' ? receipts : activeTab === 'payment' ? payments : expenses;
    if (!search) return list;
    const q = search.toLowerCase();
    return list.filter((item: any) =>
      item.description?.toLowerCase().includes(q) ||
      item.customer?.name?.toLowerCase().includes(q) ||
      item.supplier?.name?.toLowerCase().includes(q) ||
      item.category?.toLowerCase().includes(q) ||
      item.reference?.toLowerCase().includes(q) ||
      String(item.amount).includes(q)
    );
  }, [activeTab, receipts, payments, expenses, search]);

  const activeTabMeta = TABS.find(t => t.key === activeTab)!;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
        <div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800 mb-2">
            লাইভ ক্যাশ বুক
          </span>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">দৈনিক লেনদেন (Daily Transactions)</h1>
          <p className="text-sm text-gray-500 mt-0.5">এক নজরে আজকের সমস্ত ক্যাশ ইন, ক্যাশ আউট এবং খরচের হিসাব ও এন্ট্রি।</p>
        </div>
        <div className="flex items-center gap-3">
          {/* View toggle */}
          <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl border border-gray-200">
            <button onClick={() => setView('entry')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${view === 'entry' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
              এন্ট্রি
            </button>
            <button onClick={() => setView('summary')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${view === 'summary' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
              তারিখ Summary
            </button>
          </div>

          {view === 'entry' ? (
            <>
              <div className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-xl px-4 py-2">
                <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v14a2 2 0 002 2z" /></svg>
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)}
                  className="border-0 focus:ring-0 text-sm bg-transparent font-medium text-gray-800 outline-none cursor-pointer" />
              </div>
              <button onClick={() => setDate(today())}
                className="px-4 py-2 bg-gray-900 text-white text-sm font-medium rounded-xl hover:bg-gray-800 transition shadow-sm">
                আজ
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-xl px-4 py-2">
              <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)}
                className="border-0 focus:ring-0 text-sm bg-transparent font-medium text-gray-800 outline-none cursor-pointer" />
              <span className="text-gray-400 text-xs">থেকে</span>
              <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)}
                className="border-0 focus:ring-0 text-sm bg-transparent font-medium text-gray-800 outline-none cursor-pointer" />
            </div>
          )}

          <button onClick={() => window.print()}
            className="px-4 py-2 border border-gray-200 text-gray-700 text-sm font-medium rounded-xl hover:bg-gray-50 transition print:hidden">
            প্রিন্ট
          </button>
        </div>
      </div>

      {/* ====== DATE SUMMARY VIEW ====== */}
      {view === 'summary' && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl p-5 border border-emerald-100 shadow-sm">
              <p className="text-xs font-semibold text-emerald-600 uppercase tracking-wider">মোট আয়</p>
              <p className="text-xl font-bold text-gray-900 mt-2">+ {fmt(summaryTotals.income)}</p>
            </div>
            <div className="bg-white rounded-2xl p-5 border border-blue-100 shadow-sm">
              <p className="text-xs font-semibold text-blue-600 uppercase tracking-wider">মোট পেমেন্ট</p>
              <p className="text-xl font-bold text-gray-900 mt-2">− {fmt(summaryTotals.payment)}</p>
            </div>
            <div className="bg-white rounded-2xl p-5 border border-rose-100 shadow-sm">
              <p className="text-xs font-semibold text-rose-600 uppercase tracking-wider">মোট খরচ</p>
              <p className="text-xl font-bold text-gray-900 mt-2">− {fmt(summaryTotals.expense)}</p>
            </div>
            <div className={`rounded-2xl p-5 border shadow-sm ${summaryTotals.income - summaryTotals.payment - summaryTotals.expense >= 0 ? 'bg-gradient-to-br from-emerald-600 to-teal-700 text-white border-transparent' : 'bg-gradient-to-br from-rose-600 to-red-700 text-white border-transparent'}`}>
              <p className={`text-xs font-medium uppercase tracking-wider ${summaryTotals.income - summaryTotals.payment - summaryTotals.expense >= 0 ? 'text-white/80' : 'text-white/80'}`}>নিট ব্যালেন্স</p>
              <p className="text-xl font-bold mt-2">{summaryTotals.income - summaryTotals.payment - summaryTotals.expense >= 0 ? '+' : ''}{fmt(summaryTotals.income - summaryTotals.payment - summaryTotals.expense)}</p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-gray-900">তারিখ অনুযায়ী Summary</h2>
                <p className="text-xs text-gray-400 mt-0.5">{fmtDate(fromDate)} – {fmtDate(toDate)} · মোট {summaryTotals.days} দিন, {summaryTotals.entries} টি এন্ট্রি</p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50/70 border-b border-gray-100 text-xs text-gray-500 uppercase tracking-wider">
                  <tr>
                    <th className="text-left px-4 py-3 font-semibold">তারিখ</th>
                    <th className="text-right px-4 py-3 font-semibold">আয়</th>
                    <th className="text-right px-4 py-3 font-semibold">পেমেন্ট</th>
                    <th className="text-right px-4 py-3 font-semibold">খরচ</th>
                    <th className="text-right px-4 py-3 font-semibold">নিট</th>
                    <th className="text-center px-4 py-3 font-semibold">এন্ট্রি</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50 text-gray-700">
                  {loading ? (
                    <tr><td colSpan={6} className="px-4 py-12 text-center text-gray-400">লোড হচ্ছে...</td></tr>
                  ) : summaryDays.length === 0 ? (
                    <tr><td colSpan={6} className="px-4 py-16 text-center text-gray-400">এই রেঞ্জে কোনো লেনদেন নেই</td></tr>
                  ) : summaryDays.map((d) => (
                    <tr key={d.date} className="hover:bg-gray-50/80 transition-colors">
                      <td className="px-4 py-3 font-medium text-gray-900 text-xs">{fmtDate(d.date)}</td>
                      <td className="px-4 py-3 text-right font-semibold text-emerald-600">+ {fmt(d.income)}</td>
                      <td className="px-4 py-3 text-right font-semibold text-blue-600">− {fmt(d.payment)}</td>
                      <td className="px-4 py-3 text-right font-semibold text-rose-600">− {fmt(d.expense)}</td>
                      <td className={`px-4 py-3 text-right font-bold ${d.net >= 0 ? 'text-gray-900' : 'text-rose-600'}`}>{d.net >= 0 ? '+' : ''}{fmt(d.net)}</td>
                      <td className="px-4 py-3 text-center text-xs text-gray-500">{d.counts[0] + d.counts[1] + d.counts[2]} টি</td>
                    </tr>
                  ))}
                </tbody>
                {!loading && summaryDays.length > 0 && (
                  <tfoot>
                    <tr className="bg-gray-50/70 border-t border-gray-200">
                      <td className="px-4 py-3 font-bold text-gray-900 text-xs">মোট ({summaryTotals.days} দিন)</td>
                      <td className="px-4 py-3 text-right font-bold text-emerald-700">+ {fmt(summaryTotals.income)}</td>
                      <td className="px-4 py-3 text-right font-bold text-blue-700">− {fmt(summaryTotals.payment)}</td>
                      <td className="px-4 py-3 text-right font-bold text-rose-700">− {fmt(summaryTotals.expense)}</td>
                      <td className={`px-4 py-3 text-right font-bold ${summaryTotals.income - summaryTotals.payment - summaryTotals.expense >= 0 ? 'text-gray-900' : 'text-rose-700'}`}>
                        {summaryTotals.income - summaryTotals.payment - summaryTotals.expense >= 0 ? '+' : ''}
                        {fmt(summaryTotals.income - summaryTotals.payment - summaryTotals.expense)}
                      </td>
                      <td className="px-4 py-3 text-center font-bold text-gray-700 text-xs">{summaryTotals.entries} টি</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </>
      )}

      {/* Summary Stat Cards (entry view only) */}
      {view === 'entry' && (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-emerald-100 shadow-sm relative overflow-hidden">
          <div className="absolute right-4 top-4 w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600">
            {TABS[0].icon}
          </div>
          <p className="text-xs font-semibold text-emerald-600 uppercase tracking-wider">মোট আয় (Income)</p>
          <p className="text-2xl font-bold text-gray-900 mt-2">+ {fmt(totals.income)}</p>
          <p className="text-xs text-gray-400 mt-1">{receipts.length} টি লেনদেন</p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-blue-100 shadow-sm relative overflow-hidden">
          <div className="absolute right-4 top-4 w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600">
            {TABS[1].icon}
          </div>
          <p className="text-xs font-semibold text-blue-600 uppercase tracking-wider">মোট পেমেন্ট (Payment)</p>
          <p className="text-2xl font-bold text-gray-900 mt-2">− {fmt(totals.payment)}</p>
          <p className="text-xs text-gray-400 mt-1">{payments.length} টি লেনদেন</p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-rose-100 shadow-sm relative overflow-hidden">
          <div className="absolute right-4 top-4 w-10 h-10 rounded-xl bg-rose-50 flex items-center justify-center text-rose-600">
            {TABS[2].icon}
          </div>
          <p className="text-xs font-semibold text-rose-600 uppercase tracking-wider">মোট খরচ (Expense)</p>
          <p className="text-2xl font-bold text-gray-900 mt-2">− {fmt(totals.expense)}</p>
          <p className="text-xs text-gray-400 mt-1">{expenses.length} টি লেনদেন</p>
        </div>

        <div className={`rounded-2xl p-5 border shadow-sm relative overflow-hidden ${net >= 0 ? 'bg-gradient-to-br from-emerald-600 to-teal-700 text-white border-transparent' : 'bg-gradient-to-br from-rose-600 to-red-700 text-white border-transparent'}`}>
          <div className="absolute right-4 top-4 w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-white">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
          </div>
          <p className="text-xs font-medium text-white/80 uppercase tracking-wider">দৈনিক নিট ব্যালেন্স</p>
          <p className="text-2xl font-bold mt-2">{net >= 0 ? '+' : ''}{fmt(net)}</p>
          <p className="text-xs text-white/70 mt-1">আয় − (পেমেন্ট + খরচ)</p>
        </div>
      </div>
      )}

      {/* Main Grid: Form (Left) & Table (Right) */}
      {view === 'entry' && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Entry Form Card */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden flex flex-col">
          {/* Tabs header */}
          <div className="grid grid-cols-3 bg-gray-50 p-1.5 border-b border-gray-100 gap-1">
            {TABS.map(t => (
              <button key={t.key} onClick={() => setActiveTab(t.key)}
                className={`py-2 px-1 rounded-xl text-xs font-semibold transition-all flex flex-col items-center justify-center gap-1 ${
                  activeTab === t.key
                    ? 'bg-white text-gray-900 shadow-sm border border-gray-200/60'
                    : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                <span className={activeTab === t.key ? t.color : 'text-gray-400'}>{t.icon}</span>
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="p-5 space-y-4 flex-1 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className={`text-xs font-bold px-2.5 py-1 rounded-lg ${activeTabMeta.bg} ${activeTabMeta.color}`}>
                  {activeTabMeta.sub} এন্ট্রি ফর্ম
                </span>
                <span className="text-xs text-gray-400">{fmtDate(date)}</span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">ব্যাংক / ক্যাশ অ্যাকাউন্ট *</label>
                <select value={form.bankAccountId} onChange={e => setForm({ ...form, bankAccountId: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-red-500 outline-none transition"
                  required>
                  <option value="">— অ্যাকাউন্ট বাছাই করুন —</option>
                  {bankAccounts.map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
                <p className="text-[11px] text-gray-400 mt-1 leading-snug">
                  কাস্টমার ক্যাশ দিলে "Cash in Hand" বেছে নিন, ব্যাংক ট্রান্সফার দিলে সেই ব্যাংক অ্যাকাউন্টটি সিলেক্ট করুন — টাকা সেই অ্যাকাউন্টেই যাবে।
                </p>
              </div>

              {activeTab === 'income' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">কাস্টমারের নাম লিখুন</label>
                    <input value={form.customerName}
                      onChange={e => setForm({ ...form, customerName: e.target.value, customerId: '' })}
                      onBlur={(e) => {
                        const q = e.target.value.trim().toLowerCase();
                        if (q) {
                          const match = customers.find((c: any) => c.name?.trim().toLowerCase() === q);
                          if (match) setForm((f: any) => ({ ...f, customerId: match.id }));
                        }
                      }}
                      placeholder="নাম লিখুন (নতুন কাস্টমার হলে auto-create হবে)"
                      className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-red-500 outline-none transition" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">অথবা কাস্টমার বাছাই করুন</label>
                    <select value={form.customerId} onChange={e => setForm({ ...form, customerId: e.target.value, salesInvoiceId: '' })}
                      className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-red-500 outline-none transition">
                      <option value="">— যেকোনো কাস্টমার —</option>
                      {customers.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">অর্ডার নম্বর (Order No) — ঐচ্ছিক</label>
                    <input value={form.reference} onChange={e => setForm({ ...form, reference: e.target.value })}
                      placeholder="যেমন: ORD-1234"
                      className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-mono focus:bg-white focus:ring-2 focus:ring-red-500 outline-none transition" />
                  </div>
                  {form.customerId && customerInvoices.length > 0 && (
                    <div>
                      <label className="block text-xs font-semibold text-gray-600 mb-1">ইনভয়েস (ঐচ্ছিক)</label>
                      <select value={form.salesInvoiceId} onChange={e => setForm({ ...form, salesInvoiceId: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-red-500 outline-none transition">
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
                <>
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">সাপ্লায়ারের নাম লিখুন</label>
                    <input value={form.supplierName}
                      onChange={e => setForm({ ...form, supplierName: e.target.value, supplierId: '' })}
                      onBlur={(e) => {
                        const q = e.target.value.trim().toLowerCase();
                        if (q) {
                          const match = suppliers.find((s: any) => s.name?.trim().toLowerCase() === q);
                          if (match) setForm((f: any) => ({ ...f, supplierId: match.id }));
                        }
                      }}
                      placeholder="নাম লিখুন (নতুন সাপ্লায়ার হলে auto-create হবে)"
                      className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-red-500 outline-none transition" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">অথবা সাপ্লায়ার বাছাই করুন</label>
                    <select value={form.supplierId} onChange={e => setForm({ ...form, supplierId: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-red-500 outline-none transition">
                      <option value="">— যেকোনো সাপ্লায়ার —</option>
                      {suppliers.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </div>
                </>
              )}

              {activeTab === 'expense' && (
                <>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-gray-600">খরচের খাত (Category) *</label>
                      <button type="button" onClick={() => setCatModal(true)}
                        className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 flex items-center gap-1">
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                        ক্যাটাগরি তালিকা
                      </button>
                    </div>
                    <input list="expense-cat-list" value={form.category}
                      onChange={e => setForm({ ...form, category: e.target.value })}
                      placeholder="— ক্যাটাগরি বাছাই বা লিখুন —"
                      className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-red-500 outline-none transition" />
                    <datalist id="expense-cat-list">
                      {categories.map(c => <option key={c} value={c} />)}
                    </datalist>
                    {form.category && !categories.includes(form.category) && (
                      <p className="text-[11px] text-emerald-600 mt-1">নতুন ক্যাটাগরি সেভ হবে</p>
                    )}
                  </div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-gray-600">প্রাপক / কাকে দেওয়া হলো</label>
                    <button type="button" onClick={() => setPaidToModal(true)}
                      className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 flex items-center gap-1">
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                      তালিকা
                    </button>
                  </div>
                  <div>
                    <input list="paidTo-list" value={form.paidTo} onChange={e => setForm({ ...form, paidTo: e.target.value })}
                      placeholder="নাম বা প্রতিষ্ঠানের বিবরণ"
                      className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-red-500 outline-none transition" />
                    <datalist id="paidTo-list">
                      {paidTos.map(pt => <option key={pt} value={pt} />)}
                    </datalist>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">অ্যামাউন্ট (৳) *</label>
                <div className="relative">
                  <span className="absolute left-3.5 top-2.5 text-gray-400 font-semibold">৳</span>
                  <input type="number" min="0" step="0.01" value={form.amount}
                    onChange={e => setForm({ ...form, amount: e.target.value })}
                    placeholder="0.00"
                    className="w-full pl-8 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold text-gray-900 focus:bg-white focus:ring-2 focus:ring-red-500 outline-none transition"
                    required />
                </div>
                {/* Quick Amount Buttons */}
                <div className="flex gap-1.5 mt-2">
                  {[500, 1000, 5000, 10000].map(amt => (
                    <button key={amt} type="button"
                      onClick={() => setForm({ ...form, amount: String(Number(form.amount || 0) + amt) })}
                      className="flex-1 py-1 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-medium rounded-lg transition">
                      +{amt}
                    </button>
                  ))}
                  <button type="button" onClick={() => setForm({ ...form, amount: '' })}
                    className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-medium rounded-lg transition">
                    C
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">বিবরণ / নোট</label>
                <input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })}
                  placeholder="সংক্ষিপ্ত বিবরণ..."
                  className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-red-500 outline-none transition" />
              </div>

              {(activeTab === 'income' || activeTab === 'payment') && (
                <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3 space-y-2.5">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input type="checkbox" checked={Boolean(form.paidByCheque)}
                      onChange={e => setForm({ ...form, paidByCheque: e.target.checked })}
                      className="w-4 h-4 rounded accent-indigo-600" />
                    <span className="text-xs font-semibold text-indigo-800">চেক দিয়েছে / দেওয়া হলো</span>
                  </label>
                  {form.paidByCheque && (
                    <>
                      <div>
                        <label className="block text-[11px] font-semibold text-gray-600 mb-1">কোন ব্যাংকের চেক</label>
                        <input value={form.chequeBank}
                          onChange={e => setForm({ ...form, chequeBank: e.target.value })}
                          placeholder="যেমন: ডাচ ব্যাংক, সোনালী, ইয়াহু..."
                          className="w-full px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition" />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-gray-600 mb-1">চেকের তারিখ</label>
                        <input type="date" value={form.chequeDate}
                          onChange={e => setForm({ ...form, chequeDate: e.target.value })}
                          className="w-full px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition" />
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            <button type="submit" disabled={saving}
              className={`w-full py-3 rounded-xl text-sm font-bold text-white transition shadow-md disabled:opacity-50 mt-4 ${
                activeTab === 'income' ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-200'
                : activeTab === 'payment' ? 'bg-blue-600 hover:bg-blue-700 shadow-blue-200'
                : 'bg-rose-600 hover:bg-rose-700 shadow-rose-200'
              }`}
            >
              {saving ? 'সংরক্ষণ হচ্ছে…' : `+ সংরক্ষণ করুন (${activeTabMeta.label})`}
            </button>
          </form>
        </div>

        {/* Transactions Table (Right) */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden flex flex-col">
          <div className="p-5 border-b border-gray-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-gray-900">{activeTabMeta.label} তালিকা</h2>
              <p className="text-xs text-gray-400 mt-0.5">{fmtDate(date)} তারিখে মোট {activeList.length} টি এন্ট্রি</p>
            </div>
            <div className="flex items-center gap-3 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-64">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                </span>
                <input value={search} onChange={e => setSearch(e.target.value)}
                  placeholder="এন্ট্রি খুঁজুন..."
                  className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-red-500 outline-none" />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-sm">
              <thead className="bg-gray-50/70 border-b border-gray-100 text-xs text-gray-500 uppercase tracking-wider">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">আইডি / নং</th>
                  <th className="text-left px-4 py-3 font-semibold">
                    {activeTab === 'income' ? 'কাস্টমার' : activeTab === 'payment' ? 'সাপ্লায়ার' : 'খাত / প্রাপক'}
                  </th>
                  <th className="text-left px-4 py-3 font-semibold">অ্যাকাউন্ট</th>
                  <th className="text-right px-4 py-3 font-semibold">অ্যামাউন্ট</th>
                  <th className="text-left px-4 py-3 font-semibold">বিবরণ</th>
                  <th className="text-center px-4 py-3 font-semibold">কার্যক্রম</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 text-gray-700">
                {loading ? (
                  <tr><td colSpan={6} className="px-4 py-16 text-center text-gray-400">লোড হচ্ছে...</td></tr>
                ) : activeList.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-20 text-center">
                      <div className="flex flex-col items-center justify-center gap-3">
                        <div className={`w-14 h-14 rounded-2xl flex items-center justify-center ${activeTabMeta.bg} ${activeTabMeta.color}`}>
                          {activeTabMeta.icon}
                        </div>
                        <p className="text-sm font-medium text-gray-600">এই দিনে কোনো {activeTabMeta.label} এন্ট্রি নেই</p>
                        <p className="text-xs text-gray-400">বাঁ পাশের ফর্ম থেকে নতুন এন্ট্রি যোগ করুন</p>
                      </div>
                    </td>
                  </tr>
                ) : activeList.map((r: any) => (
                  <tr key={r.id} className="hover:bg-gray-50/80 transition-colors">
                    <td className="px-4 py-3.5 font-mono text-xs font-semibold text-gray-500">
                      {r.receiptNumber || r.paymentNumber || r.expenseNumber || `#${r.id}`}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-gray-900">
                      {activeTab === 'income' ? (
                        <button onClick={() => { setCustViewName(r.customer?.name || '— সাধারণ কাস্টমার'); setCustViewModal(true); }} className="text-indigo-600 hover:underline">
                          {r.customer?.name || '— সাধারণ কাস্টমার'}
                        </button>
                      ) : activeTab === 'payment' ? (
                        <button onClick={() => { setSupViewName(r.supplier?.name || r.employee?.name || '— সাপ্লায়ার'); setSupViewModal(true); }} className="text-indigo-600 hover:underline">
                          {r.supplier?.name || r.employee?.name || '— সাপ্লায়ার'}
                        </button>
                      ) : (<div><span className="font-bold">{r.category}</span>{r.paidTo && <span className="block text-xs text-gray-400">প্রাপক: {r.paidTo}</span>}</div>)}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-gray-600">{r.bankAccount?.name || '—'}</td>
                    <td className={`px-4 py-3.5 text-right font-bold ${
                      activeTab === 'income' ? 'text-emerald-600' : 'text-gray-900'
                    }`}>
                      {activeTab === 'income' ? '+' : '−'} {fmt(r.amount)}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-gray-500 max-w-xs truncate">{r.description || '—'}</td>
                    <td className="px-4 py-3.5 text-center">
                      <div className="flex gap-2 justify-center">
                        <button onClick={() => openEditItem(activeTab, r)} className="text-gray-400 hover:text-blue-600 transition" title="এডিট">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                        </button>
                        <button onClick={() => removeItem(activeTab, r.id)} className="text-gray-400 hover:text-red-600 transition" title="মুছে ফেলুন">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      )}
      {/* Category Management Modal */}
      {catModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-xl">
            <h3 className="text-lg font-bold text-gray-900 mb-4">খরচের খাত ব্যবস্থাপনা</h3>
            <div className="flex gap-2 mb-4">
              <input value={newCatName} onChange={e => setNewCatName(e.target.value)}
                placeholder="নতুন ক্যাটাগরি"
                className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" />
              <button onClick={addCategory} className="px-3 py-2 bg-rose-600 text-white rounded-lg text-sm font-semibold">+</button>
            </div>
            <div className="max-h-60 overflow-y-auto space-y-2">
              {categories.map(c => (
                <div key={c} className="flex items-center gap-2 px-3 py-2 bg-gray-50 rounded-lg">
                  {editCat === c ? (
                    <input value={editCatName} onChange={e => setEditCatName(e.target.value)}
                      className="flex-1 px-2 py-1 rounded border border-gray-200 text-sm" />
                  ) : (
                    <span className="flex-1 text-sm">{c}</span>
                  )}
                  {editCat === c ? (
                    <button onClick={saveEditCat} className="text-emerald-600 text-xs font-semibold">Save</button>
                  ) : (
                    <>
                      <button onClick={() => { setCatViewName(c); setCatViewModal(true); }} className="text-indigo-600 text-xs font-semibold">View</button>
                      <button onClick={() => startEditCat(c)} className="text-blue-600 text-xs font-semibold">Edit</button>
                    </>
                  )}
                  <button onClick={() => removeCategory(c)} className="text-rose-500 text-xs font-semibold">Delete</button>
                </div>
              ))}
            </div>
            <button onClick={() => setCatModal(false)} className="w-full mt-6 py-2 bg-gray-100 rounded-lg text-sm font-semibold">বন্ধ করুন</button>
          </div>
        </div>
      )}

      {/* Customer Transaction View Modal */}
      {custViewModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-2xl shadow-xl max-h-[85vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-gray-900 mb-4">{custViewName} — সমস্ত ইনকাম</h3>
            {(() => {
              const items = receipts.filter(r => (r.customer?.name || '— সাধারণ কাস্টমার') === custViewName);
              const total = items.reduce((s, r) => s + Number(r.amount || 0), 0);
              return (
                <>
                  <div className="mb-4 flex items-center justify-between">
                    <span className="text-sm text-gray-500">মোট {items.length} টি এন্ট্রি</span>
                    <span className="text-base font-bold text-emerald-600">মোট: ৳{Number(total).toLocaleString('en-BD', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 border-b border-gray-100 text-xs text-gray-500 uppercase">
                        <tr><th className="text-left px-3 py-2">তারিখ</th><th className="text-left px-3 py-2">অ্যাকাউন্ট</th><th className="text-left px-3 py-2">বিবরণ</th><th className="text-right px-3 py-2">অ্যামাউন্ট</th></tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50">
                        {items.length === 0 ? <tr><td colSpan={4} className="text-center py-8 text-gray-400">কোনো লেনদেন নেই</td></tr>
                          : items.map((r: any) => (
                            <tr key={r.id} className="hover:bg-gray-50">
                              <td className="px-3 py-2 text-gray-600">{fmtDate(r.date)}</td>
                              <td className="px-3 py-2 text-gray-900">{r.bankAccount?.name || '—'}</td>
                              <td className="px-3 py-2 text-gray-500 max-w-xs truncate">{r.description || '—'}</td>
                              <td className="px-3 py-2 text-right font-bold text-emerald-600">{fmt(r.amount)}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </>
              );
            })()}
            <button onClick={() => setCustViewModal(false)} className="w-full mt-6 py-2 bg-gray-100 rounded-lg text-sm font-semibold">বন্ধ করুন</button>
          </div>
        </div>
      )}

      {/* Supplier Transaction View Modal */}
      {supViewModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-2xl shadow-xl max-h-[85vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-gray-900 mb-4">{supViewName} — সমস্ত পেমেন্ট</h3>
            {(() => {
              const items = payments.filter(p => (p.supplier?.name || p.employee?.name || '— সাপ্লায়ার') === supViewName);
              const total = items.reduce((s, p) => s + Number(p.amount || 0), 0);
              return (
                <>
                  <div className="mb-4 flex items-center justify-between">
                    <span className="text-sm text-gray-500">মোট {items.length} টি এন্ট্রি</span>
                    <span className="text-base font-bold text-blue-600">মোট: ৳{Number(total).toLocaleString('en-BD', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 border-b border-gray-100 text-xs text-gray-500 uppercase">
                        <tr><th className="text-left px-3 py-2">তারিখ</th><th className="text-left px-3 py-2">অ্যাকাউন্ট</th><th className="text-left px-3 py-2">বিবরণ</th><th className="text-right px-3 py-2">অ্যামাউন্ট</th></tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50">
                        {items.length === 0 ? <tr><td colSpan={4} className="text-center py-8 text-gray-400">কোনো লেনদেন নেই</td></tr>
                          : items.map((p: any) => (
                            <tr key={p.id} className="hover:bg-gray-50">
                              <td className="px-3 py-2 text-gray-600">{fmtDate(p.date)}</td>
                              <td className="px-3 py-2 text-gray-900">{p.bankAccount?.name || '—'}</td>
                              <td className="px-3 py-2 text-gray-500 max-w-xs truncate">{p.description || '—'}</td>
                              <td className="px-3 py-2 text-right font-bold text-blue-600">{fmt(p.amount)}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </>
              );
            })()}
            <button onClick={() => setSupViewModal(false)} className="w-full mt-6 py-2 bg-gray-100 rounded-lg text-sm font-semibold">বন্ধ করুন</button>
          </div>
        </div>
      )}

      {/* Category Transaction View Modal */}
      {catViewModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-2xl shadow-xl max-h-[85vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-gray-900 mb-4">{catViewName} — সমস্ত লেনদেন</h3>
            {(() => {
              const items = expenses.filter(e => e.category === catViewName);
              const total = items.reduce((s, e) => s + Number(e.amount || 0), 0);
              return (
                <>
                  <div className="mb-4 flex items-center justify-between">
                    <span className="text-sm text-gray-500">মোট {items.length} টি এন্ট্রি</span>
                    <span className="text-base font-bold text-red-600">মোট: ৳{Number(total).toLocaleString('en-BD', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 border-b border-gray-100 text-xs text-gray-500 uppercase">
                        <tr>
                          <th className="text-left px-3 py-2">তারিখ</th>
                          <th className="text-left px-3 py-2">প্রাপক</th>
                          <th className="text-left px-3 py-2">বিবরণ</th>
                          <th className="text-right px-3 py-2">অ্যামাউন্ট</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50">
                        {items.length === 0 ? (
                          <tr><td colSpan={4} className="text-center py-8 text-gray-400">কোনো লেনদেন নেই</td></tr>
                        ) : items.map((e: any) => (
                          <tr key={e.id} className="hover:bg-gray-50">
                            <td className="px-3 py-2 text-gray-600">{fmtDate(e.date)}</td>
                            <td className="px-3 py-2 text-gray-900 font-medium">{e.paidTo || '—'}</td>
                            <td className="px-3 py-2 text-gray-500 max-w-xs truncate">{e.description || '—'}</td>
                            <td className="px-3 py-2 text-right font-bold text-red-600">{fmt(e.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              );
            })()}
            <button onClick={() => setCatViewModal(false)} className="w-full mt-6 py-2 bg-gray-100 rounded-lg text-sm font-semibold">বন্ধ করুন</button>
          </div>
        </div>
      )}

      {/* PaidTo Management Modal */}
      {paidToModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-xl">
            <h3 className="text-lg font-bold text-gray-900 mb-4">প্রাপক / কাকে দেওয়া হলো ব্যবস্থাপনা</h3>
            <div className="flex gap-2 mb-4">
              <input value={newPaidToName} onChange={e => setNewPaidToName(e.target.value)}
                placeholder="নতুন প্রাপকের নাম"
                className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" />
              <button onClick={addPaidTo} className="px-3 py-2 bg-rose-600 text-white rounded-lg text-sm font-semibold">+</button>
            </div>
            <div className="max-h-60 overflow-y-auto space-y-2">
              {paidTos.map(pt => (
                <div key={pt} className="flex items-center gap-2 px-3 py-2 bg-gray-50 rounded-lg">
                  {editPaidTo === pt ? (
                    <input value={editPaidToName} onChange={e => setEditPaidToName(e.target.value)}
                      className="flex-1 px-2 py-1 rounded border border-gray-200 text-sm" />
                  ) : (
                    <span className="flex-1 text-sm">{pt}</span>
                  )}
                  {editPaidTo === pt ? (
                    <button onClick={saveEditPaidTo} className="text-emerald-600 text-xs font-semibold">Save</button>
                  ) : (
                    <button onClick={() => startEditPaidTo(pt)} className="text-blue-600 text-xs font-semibold">Edit</button>
                  )}
                  <button onClick={() => removePaidTo(pt)} className="text-rose-500 text-xs font-semibold">Delete</button>
                </div>
              ))}
            </div>
            <button onClick={() => setPaidToModal(false)} className="w-full mt-6 py-2 bg-gray-100 rounded-lg text-sm font-semibold">বন্ধ করুন</button>
          </div>
        </div>
      )}

      {/* Edit Transaction Modal */}
      {editModal && editItem && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-gray-900 mb-4">এন্ট্রি এডিট করুন</h3>
            <form onSubmit={updateItem} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">তারিখ</label>
                <input type="date" value={editForm.date} onChange={e => setEditForm({ ...editForm, date: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-red-500 outline-none" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">ব্যাংক / ক্যাশ অ্যাকাউন্ট</label>
                <select value={editForm.bankAccountId} onChange={e => setEditForm({ ...editForm, bankAccountId: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-red-500 outline-none">
                  <option value="">— বাছাই করুন —</option>
                  {bankAccounts.map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </div>

              {editItem.type === 'income' && (
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">কাস্টমার</label>
                  <select value={editForm.customerId} onChange={e => setEditForm({ ...editForm, customerId: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-red-500 outline-none">
                    <option value="">— বেছে নিন —</option>
                    {customers.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
              )}

              {editItem.type === 'payment' && (
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">সাপ্লায়ার</label>
                  <select value={editForm.supplierId} onChange={e => setEditForm({ ...editForm, supplierId: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-red-500 outline-none">
                    <option value="">— বেছে নিন —</option>
                    {suppliers.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
              )}

              {editItem.type === 'expense' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">খরচের খাত</label>
                    <select value={editForm.category} onChange={e => setEditForm({ ...editForm, category: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-red-500 outline-none">
                      <option value="">— বেছে নিন —</option>
                      {categories.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">প্রাপক / কাকে দেওয়া হলো</label>
                    <input value={editForm.paidTo} onChange={e => setEditForm({ ...editForm, paidTo: e.target.value })}
                      placeholder="নাম বা প্রতিষ্ঠানের বিবরণ"
                      className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-red-500 outline-none" />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">অ্যামাউন্ট (৳)</label>
                <input type="number" min="0" step="0.01" value={editForm.amount}
                  onChange={e => setEditForm({ ...editForm, amount: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-red-500 outline-none" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">বিবরণ / নোট</label>
                <input value={editForm.description} onChange={e => setEditForm({ ...editForm, description: e.target.value })}
                  placeholder="সংক্ষিপ্ত বিবরণ..."
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-red-500 outline-none" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">রেফারেন্স</label>
                <input value={editForm.reference} onChange={e => setEditForm({ ...editForm, reference: e.target.value })}
                  placeholder="রেফারেন্স নম্বর"
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-red-500 outline-none" />
              </div>

              <div className="flex gap-2 justify-end pt-2 border-t border-gray-100">
                <button type="button" onClick={() => setEditModal(false)}
                  className="px-4 py-2 bg-gray-100 text-gray-900 rounded-lg text-sm font-semibold hover:bg-gray-200 transition">বাতিল</button>
                <button type="submit" disabled={saving}
                  className="px-6 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 transition disabled:opacity-50">সংরক্ষণ করুন</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default DailyTransactions;
