import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../api/axios';

interface DesigGroup { designation: string; count: number; totalSalary: number; }
interface Summary {
  totalCustomers: number;
  totalSuppliers: number;
  totalInventoryItems: number;
  totalEmployees: number;
  totalSales: number;
  totalReceivable: number;
  totalPurchases: number;
  totalPayable: number;
  totalCash: number;
  bankAccounts: { id: number; name: string; currentBalance: number; type: string }[];
  loanGivenOutstanding: number;
  loanReceivedOutstanding: number;
  totalDueSalary: number;
  employeeByDesignation: DesigGroup[];
  totalMonthlySalary: number;
  totalExpenseAmount: number;
  totalPaidSalary: number;
}

const fmt = (n: number) => '৳' + (n ?? 0).toLocaleString('en-BD', { minimumFractionDigits: 2 });
const today = new Date().toLocaleDateString('en-BD', { year: 'numeric', month: 'long', day: 'numeric' });

const Dashboard: React.FC = () => {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const navigate = useNavigate();

  const load = () => {
    setLoading(true); setError(false);
    api.get('/dashboard/summary')
      .then(res => setSummary(res.data))
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const netWorth = useMemo(() => {
    if (!summary) return { totalAssets: 0, totalLiabilities: 0, netWorth: 0 };
    const totalAssets = summary.totalCash + summary.totalReceivable + summary.loanGivenOutstanding;
    const totalLiabilities = summary.totalPayable + summary.loanReceivedOutstanding + summary.totalDueSalary;
    return { totalAssets, totalLiabilities, netWorth: totalAssets - totalLiabilities };
  }, [summary]);
  const netWorthValue = netWorth.netWorth;

  const grossProfit = useMemo(
    () => summary ? summary.totalSales - summary.totalPurchases : 0,
    [summary?.totalSales, summary?.totalPurchases]
  );
  const netProfit = useMemo(
    () => grossProfit - ((summary?.totalPaidSalary ?? 0) + (summary?.totalExpenseAmount ?? 0)),
    [grossProfit, summary?.totalPaidSalary, summary?.totalExpenseAmount]
  );
  const { totalAssets, totalLiabilities } = netWorth;

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-red-600" />
    </div>
  );

  if (error || !summary) return (
    <div className="flex flex-col items-center justify-center h-64 gap-4">
      <p className="text-gray-500 text-sm">Dashboard লোড হয়নি।</p>
      <button onClick={load} className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm">আবার চেষ্টা করুন</button>
    </div>
  );

  return (
    <div className="space-y-5">

      {/* ── Page Header ─────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">আর্থিক সারসংক্ষেপ</h1>
          <p className="text-sm text-gray-400 mt-0.5">{today} তারিখ পর্যন্ত</p>
        </div>
        <button onClick={load} className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-gray-500 border border-gray-200 rounded-lg hover:bg-gray-50">
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
          Refresh
        </button>
      </div>

      {/* ── Net Worth Banner ─────────────────────────────────── */}
      <div className={`rounded-2xl p-5 flex items-center justify-between ${netWorthValue >= 0 ? 'bg-gradient-to-r from-red-600 to-red-700' : 'bg-gradient-to-r from-red-600 to-red-700'}`}>
        <div>
          <p className="text-red-100 text-sm font-medium">নিট সম্পদ (Net Worth)</p>
          <p className="text-white text-3xl font-bold mt-1">{fmt(netWorthValue)}</p>
          <p className="text-red-200 text-xs mt-1">মোট সম্পদ − মোট দায় = {fmt(totalAssets)} − {fmt(totalLiabilities)}</p>
        </div>
        <div className="text-right hidden sm:block">
          <div className="bg-white/20 rounded-xl px-4 py-2 text-white text-sm">
            <p className="text-red-100 text-xs">মোট সম্পদ</p>
            <p className="font-bold">{fmt(totalAssets)}</p>
          </div>
        </div>
      </div>

      {/* ── Balance Sheet ────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

        {/* LEFT: ASSETS */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="bg-red-600 px-5 py-3 flex items-center justify-between">
            <h2 className="text-white font-bold text-sm uppercase tracking-wider">সম্পদ (Assets)</h2>
            <span className="text-red-100 text-xs font-medium">{fmt(totalAssets)}</span>
          </div>

          {/* Cash & Bank */}
          <div className="px-5 pt-4 pb-2">
            <div
              onClick={() => navigate('/bank-accounts')}
              className="flex items-center justify-between cursor-pointer hover:bg-red-50 rounded-lg px-2 py-1.5 -mx-2 transition-colors group">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 bg-red-100 rounded-lg flex items-center justify-center">
                  <svg className="w-4 h-4 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z"/></svg>
                </div>
                <span className="text-sm font-semibold text-gray-700 group-hover:text-red-600">নগদ ও ব্যাংক</span>
              </div>
              <span className="text-sm font-bold text-red-600">{fmt(summary.totalCash)}</span>
            </div>
            {/* Bank sub-rows */}
            <div className="ml-9 mt-1 space-y-0.5">
              {summary.bankAccounts.map(acc => (
                <div key={acc.id}
                  onClick={() => navigate(`/bank-accounts/${acc.id}`)}
                  className="flex items-center justify-between text-xs py-1 px-2 rounded hover:bg-gray-50 cursor-pointer group">
                  <div className="flex items-center gap-1.5">
                    <span className={`w-4 h-4 rounded text-[9px] font-bold flex items-center justify-center ${acc.type === 'Cash' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>
                      {acc.type === 'Cash' ? 'C' : 'B'}
                    </span>
                    <span className="text-gray-500 group-hover:text-gray-700 truncate max-w-[160px]">{acc.name}</span>
                  </div>
                  <span className={`font-semibold ${acc.currentBalance >= 0 ? 'text-gray-700' : 'text-red-500'}`}>
                    {fmt(acc.currentBalance)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-gray-50 mx-5" />

          {/* Accounts Receivable */}
          <div
            onClick={() => navigate('/sales-invoices')}
            className="flex items-center justify-between cursor-pointer hover:bg-purple-50 rounded-lg px-3 py-3 mx-2 transition-colors group">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 bg-purple-100 rounded-lg flex items-center justify-center">
                <svg className="w-4 h-4 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/></svg>
              </div>
              <div>
                <span className="text-sm font-semibold text-gray-700 group-hover:text-purple-600">প্রাপ্য (Receivable)</span>
                <p className="text-xs text-gray-400">Customer পাওনা + Opening Balance</p>
              </div>
            </div>
            <span className="text-sm font-bold text-purple-600">{fmt(summary.totalReceivable)}</span>
          </div>

          <div className="border-t border-gray-50 mx-5" />

          {/* Loan Given */}
          <div
            onClick={() => navigate('/loans')}
            className="flex items-center justify-between cursor-pointer hover:bg-emerald-50 rounded-lg px-3 py-3 mx-2 transition-colors group">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 bg-emerald-100 rounded-lg flex items-center justify-center">
                <svg className="w-4 h-4 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"/></svg>
              </div>
              <div>
                <span className="text-sm font-semibold text-gray-700 group-hover:text-emerald-600">ঋণ প্রদান (বাকি)</span>
                <p className="text-xs text-gray-400">অন্যদের দেওয়া ঋণ — আমাদের পাওনা</p>
              </div>
            </div>
            <span className="text-sm font-bold text-emerald-600">{fmt(summary.loanGivenOutstanding ?? 0)}</span>
          </div>

          {/* Total Assets Footer */}
          <div className="bg-red-50 border-t border-red-100 px-5 py-3 flex justify-between items-center mt-2">
            <span className="text-sm font-bold text-red-700">মোট সম্পদ</span>
            <span className="text-base font-bold text-red-700">{fmt(totalAssets)}</span>
          </div>
        </div>

        {/* RIGHT: LIABILITIES */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="bg-red-500 px-5 py-3 flex items-center justify-between">
            <h2 className="text-white font-bold text-sm uppercase tracking-wider">দায় (Liabilities)</h2>
            <span className="text-red-100 text-xs font-medium">{fmt(totalLiabilities)}</span>
          </div>

          {/* Accounts Payable */}
          <div
            onClick={() => navigate('/purchase-invoices')}
            className="flex items-center justify-between cursor-pointer hover:bg-red-50 rounded-lg px-3 py-3 mx-2 mt-2 transition-colors group">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 bg-red-100 rounded-lg flex items-center justify-center">
                <svg className="w-4 h-4 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2z"/></svg>
              </div>
              <div>
                <span className="text-sm font-semibold text-gray-700 group-hover:text-red-600">প্রদেয় (Payable)</span>
                <p className="text-xs text-gray-400">Supplier দেনা + Opening Balance</p>
              </div>
            </div>
            <span className="text-sm font-bold text-red-500">{fmt(summary.totalPayable)}</span>
          </div>

          <div className="border-t border-gray-50 mx-5" />

          {/* Loan Received */}
          <div
            onClick={() => navigate('/loans')}
            className="flex items-center justify-between cursor-pointer hover:bg-rose-50 rounded-lg px-3 py-3 mx-2 transition-colors group">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 bg-rose-100 rounded-lg flex items-center justify-center">
                <svg className="w-4 h-4 text-rose-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 13l-5 5m0 0l-5-5m5 5V6"/></svg>
              </div>
              <div>
                <span className="text-sm font-semibold text-gray-700 group-hover:text-rose-600">ঋণ গ্রহণ (বাকি)</span>
                <p className="text-xs text-gray-400">নেওয়া ঋণ — পরিশোধযোগ্য</p>
              </div>
            </div>
            <span className="text-sm font-bold text-rose-500">{fmt(summary.loanReceivedOutstanding ?? 0)}</span>
          </div>

          <div className="border-t border-gray-50 mx-5" />

          {/* Due Salary */}
          <div
            onClick={() => navigate('/payslips')}
            className="flex items-center justify-between cursor-pointer hover:bg-amber-50 rounded-lg px-3 py-3 mx-2 transition-colors group">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 bg-amber-100 rounded-lg flex items-center justify-center">
                <svg className="w-4 h-4 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
              </div>
              <div>
                <span className="text-sm font-semibold text-gray-700 group-hover:text-amber-600">বকেয়া বেতন</span>
                <p className="text-xs text-gray-400">অপরিশোধিত Payslip</p>
              </div>
            </div>
            <span className="text-sm font-bold text-amber-600">{fmt(summary.totalDueSalary ?? 0)}</span>
          </div>

          {/* Total Liabilities Footer */}
          <div className="bg-red-50 border-t border-red-100 px-5 py-3 flex justify-between items-center mt-2">
            <span className="text-sm font-bold text-red-600">মোট দায়</span>
            <span className="text-base font-bold text-red-600">{fmt(totalLiabilities)}</span>
          </div>

          {/* Net Worth */}
          <div className={`px-5 py-3 flex justify-between items-center border-t-2 ${netWorthValue >= 0 ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
            <div>
              <span className={`text-sm font-bold ${netWorthValue >= 0 ? 'text-green-700' : 'text-red-700'}`}>নিট সম্পদ (Net Worth)</span>
              <p className="text-xs text-gray-400">সম্পদ − দায়</p>
            </div>
            <span className={`text-base font-bold ${netWorthValue >= 0 ? 'text-green-700' : 'text-red-700'}`}>{fmt(netWorthValue)}</span>
          </div>
        </div>
      </div>

      {/* ── Income Summary ───────────────────────────────────── */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="bg-gray-700 px-5 py-3 flex items-center justify-between">
          <h2 className="text-white font-bold text-sm uppercase tracking-wider">আয়-ব্যয় সারসংক্ষেপ (Trading Account)</h2>
          <span className={`text-xs font-semibold px-3 py-1 rounded-full ${netProfit >= 0 ? 'bg-green-500 text-white' : 'bg-red-500 text-white'}`}>
            {netProfit >= 0 ? 'মুনাফায় আছে' : 'লোকসানে আছে'}
          </span>
        </div>

        {/* Row 1: Sales & Purchases */}
        <div className="grid grid-cols-2 divide-x divide-gray-100 border-b border-gray-100">
          <div onClick={() => navigate('/sales-invoices')}
            className="px-5 py-4 cursor-pointer hover:bg-green-50 transition-colors group">
            <p className="text-xs text-gray-400 mb-1">মোট বিক্রয় <span className="text-gray-300">(Cancelled বাদে)</span></p>
            <p className="text-xl font-bold text-green-600">{fmt(summary.totalSales)}</p>
            <p className="text-xs text-gray-300 mt-1 group-hover:text-green-400">Sales Invoices →</p>
          </div>
          <div onClick={() => navigate('/purchase-invoices')}
            className="px-5 py-4 cursor-pointer hover:bg-orange-50 transition-colors group">
            <p className="text-xs text-gray-400 mb-1">মোট ক্রয় <span className="text-gray-300">(Cancelled বাদে)</span></p>
            <p className="text-xl font-bold text-orange-600">{fmt(summary.totalPurchases)}</p>
            <p className="text-xs text-gray-300 mt-1 group-hover:text-orange-400">Purchase Invoices →</p>
          </div>
        </div>

        {/* Gross Profit row */}
        <div className={`px-5 py-3 flex items-center justify-between border-b border-gray-100 ${grossProfit >= 0 ? 'bg-teal-50' : 'bg-red-50'}`}>
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-500 font-medium">মোট বিক্রয় − মোট ক্রয় =</span>
            <span className={`text-sm font-bold ${grossProfit >= 0 ? 'text-teal-700' : 'text-red-600'}`}>
              {grossProfit >= 0 ? 'Gross Profit' : 'Gross Loss'}
            </span>
          </div>
          <span className={`text-base font-bold ${grossProfit >= 0 ? 'text-teal-700' : 'text-red-600'}`}>{fmt(Math.abs(grossProfit))}</span>
        </div>

        {/* Row 2: Expenses */}
        <div className="grid grid-cols-2 divide-x divide-gray-100 border-b border-gray-100">
          <div onClick={() => navigate('/payslips')}
            className="px-5 py-4 cursor-pointer hover:bg-amber-50 transition-colors group">
            <p className="text-xs text-gray-400 mb-1">পরিশোধিত বেতন</p>
            <p className="text-xl font-bold text-amber-600">{fmt(summary.totalPaidSalary ?? 0)}</p>
            <p className="text-xs text-gray-300 mt-1 group-hover:text-amber-400">Payslips →</p>
          </div>
          <div onClick={() => navigate('/expenses')}
            className="px-5 py-4 cursor-pointer hover:bg-rose-50 transition-colors group">
            <p className="text-xs text-gray-400 mb-1">অন্যান্য খরচ</p>
            <p className="text-xl font-bold text-rose-600">{fmt(summary.totalExpenseAmount ?? 0)}</p>
            <p className="text-xs text-gray-300 mt-1 group-hover:text-rose-400">Expenses →</p>
          </div>
        </div>

        {/* Net Profit row */}
        <div className={`px-5 py-3 flex items-center justify-between ${netProfit >= 0 ? 'bg-green-50' : 'bg-red-50'}`}>
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-500 font-medium">Gross Profit − বেতন − খরচ =</span>
            <span className={`text-sm font-bold ${netProfit >= 0 ? 'text-green-700' : 'text-red-600'}`}>
              {netProfit >= 0 ? 'Net Profit' : 'Net Loss'}
            </span>
          </div>
          <span className={`text-lg font-bold ${netProfit >= 0 ? 'text-green-700' : 'text-red-600'}`}>{fmt(Math.abs(netProfit))}</span>
        </div>
      </div>

      {/* ── Bottom: Business Stats ───────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Customers',      value: summary.totalCustomers,      sub: 'সক্রিয় গ্রাহক',     color: 'border-red-200 bg-red-50',   textColor: 'text-red-700',   path: '/customers'  },
          { label: 'Suppliers',      value: summary.totalSuppliers,      sub: 'সক্রিয় সরবরাহকারী', color: 'border-orange-200 bg-orange-50', textColor: 'text-orange-700', path: '/suppliers'  },
          { label: 'Inventory',      value: summary.totalInventoryItems, sub: 'পণ্য আইটেম',         color: 'border-purple-200 bg-purple-50', textColor: 'text-purple-700', path: '/inventory'  },
          { label: 'Employees',      value: summary.totalEmployees,      sub: 'সক্রিয় কর্মচারী',   color: 'border-green-200 bg-green-50',  textColor: 'text-green-700',  path: '/employees'  },
        ].map(s => (
          <div key={s.label} onClick={() => navigate(s.path)}
            className={`rounded-xl p-4 border-2 ${s.color} cursor-pointer hover:shadow-sm transition-all`}>
            <p className={`text-3xl font-bold ${s.textColor}`}>{s.value}</p>
            <p className={`text-sm font-semibold mt-1 ${s.textColor}`}>{s.label}</p>
            <p className="text-xs text-gray-400 mt-0.5">{s.sub}</p>
          </div>
        ))}
      </div>

      {/* ── Employee Positions ───────────────────────────────── */}
      {summary.employeeByDesignation && summary.employeeByDesignation.length > 0 && (() => {
        const COLORS = [
          { bg: 'bg-violet-500', light: 'bg-violet-50', text: 'text-violet-700', bar: 'bg-violet-400', badge: 'bg-violet-100 text-violet-700' },
          { bg: 'bg-red-500',   light: 'bg-red-50',   text: 'text-red-700',   bar: 'bg-red-400',   badge: 'bg-red-100 text-red-700'   },
          { bg: 'bg-cyan-500',   light: 'bg-cyan-50',   text: 'text-cyan-700',   bar: 'bg-cyan-400',   badge: 'bg-cyan-100 text-cyan-700'   },
          { bg: 'bg-teal-500',   light: 'bg-teal-50',   text: 'text-teal-700',   bar: 'bg-teal-400',   badge: 'bg-teal-100 text-teal-700'   },
          { bg: 'bg-emerald-500',light: 'bg-emerald-50',text: 'text-emerald-700',bar: 'bg-emerald-400',badge: 'bg-emerald-100 text-emerald-700'},
          { bg: 'bg-amber-500',  light: 'bg-amber-50',  text: 'text-amber-700',  bar: 'bg-amber-400',  badge: 'bg-amber-100 text-amber-700'  },
          { bg: 'bg-orange-500', light: 'bg-orange-50', text: 'text-orange-700', bar: 'bg-orange-400', badge: 'bg-orange-100 text-orange-700' },
          { bg: 'bg-rose-500',   light: 'bg-rose-50',   text: 'text-rose-700',   bar: 'bg-rose-400',   badge: 'bg-rose-100 text-rose-700'   },
          { bg: 'bg-pink-500',   light: 'bg-pink-50',   text: 'text-pink-700',   bar: 'bg-pink-400',   badge: 'bg-pink-100 text-pink-700'   },
          { bg: 'bg-indigo-500', light: 'bg-indigo-50', text: 'text-indigo-700', bar: 'bg-indigo-400', badge: 'bg-indigo-100 text-indigo-700' },
          { bg: 'bg-slate-500',  light: 'bg-slate-50',  text: 'text-slate-700',  bar: 'bg-slate-400',  badge: 'bg-slate-100 text-slate-700'  },
          { bg: 'bg-gray-500',   light: 'bg-gray-50',   text: 'text-gray-700',   bar: 'bg-gray-400',   badge: 'bg-gray-100 text-gray-700'   },
        ];
        return (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            {/* Header */}
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h2 className="text-gray-800 font-bold text-base">পদ বিভাজন</h2>
                <p className="text-gray-400 text-xs mt-0.5">ব্যবসার কর্মীবল বর্তমান অবস্থান</p>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <p className="text-2xl font-bold text-gray-800">{summary.totalEmployees}<span className="text-sm font-normal text-gray-400 ml-1">জন</span></p>
                  <p className="text-xs text-gray-400">মাসিক বেতন: <span className="font-semibold text-gray-600">{fmt(summary.totalMonthlySalary)}</span></p>
                </div>
                <button onClick={() => navigate('/employees')} className="px-3 py-1.5 bg-indigo-600 text-white text-xs rounded-lg hover:bg-indigo-700 transition-colors">
                  সব দেখুন →
                </button>
              </div>
            </div>

            {/* Cards grid */}
            <div className="p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
              {summary.employeeByDesignation.map((d, i) => {
                const c = COLORS[i % COLORS.length];
                const pct = summary.totalEmployees > 0 ? (d.count / summary.totalEmployees) * 100 : 0;
                return (
                  <div key={d.designation}
                    onClick={() => navigate(`/employees?designation=${encodeURIComponent(d.designation)}`)}
                    className={`rounded-xl p-3.5 ${c.light} border border-white cursor-pointer hover:shadow-md transition-all hover:-translate-y-0.5`}>
                    {/* Top: icon + count */}
                    <div className="flex items-center justify-between mb-2">
                      <div className={`w-8 h-8 rounded-lg ${c.bg} flex items-center justify-center`}>
                        <span className="text-white text-xs font-bold">{d.designation.charAt(0).toUpperCase()}</span>
                      </div>
                      <span className={`text-2xl font-bold ${c.text}`}>{d.count}</span>
                    </div>
                    {/* Designation name */}
                    <p className={`text-xs font-semibold ${c.text} leading-tight mb-2`}>{d.designation}</p>
                    {/* Progress bar */}
                    <div className="w-full h-1.5 bg-white/70 rounded-full overflow-hidden mb-2">
                      <div className={`h-full ${c.bar} rounded-full`} style={{ width: `${pct}%` }} />
                    </div>
                    {/* Salary */}
                    <p className="text-[10px] text-gray-500 font-medium">{fmt(d.totalSalary)}</p>
                    <p className="text-[10px] text-gray-400">গড়: {fmt(d.count > 0 ? d.totalSalary / d.count : 0)}</p>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

    </div>
  );
};

export default Dashboard;
