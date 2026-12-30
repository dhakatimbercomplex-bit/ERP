import React, { useEffect, useState, useMemo } from 'react';
import api from '../../api/axios';

const fmt = (n: number) => '৳' + Number(n || 0).toLocaleString('en-BD', { minimumFractionDigits: 2 });
const today = () => new Date().toISOString().split('T')[0];
const fmtDate = (d: string) => d ? new Date(d).toLocaleDateString('en-BD') : '-';

export default function DailySummary() {
  const [fromDate, setFromDate] = useState(today());
  const [toDate, setToDate] = useState(today());
  const [loading, setLoading] = useState(false);

  const [receipts, setReceipts] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.get('/receipts').then(r => setReceipts(r.data || [])).catch(() => setReceipts([])),
      api.get('/payments').then(r => setPayments(r.data || [])).catch(() => setPayments([])),
      api.get('/expenses').then(r => setExpenses(r.data || [])).catch(() => setExpenses([])),
    ]).finally(() => setLoading(false));
  }, []);

  const dayKey = (d: any): string | null => {
    if (!d) return null;
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return null;
    return dt.toISOString().split('T')[0];
  };

  const summaryDays = useMemo(() => {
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
    add(receipts, 0);
    add(payments, 1);
    add(expenses, 2);
    return Array.from(map.entries())
      .map(([ds, e]) => ({ date: ds, ...e, net: e.income - e.payment - e.expense }))
      .sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [receipts, payments, expenses, fromDate, toDate]);

  const totals = useMemo(() => ({
    income:  summaryDays.reduce((s, d) => s + d.income, 0),
    payment: summaryDays.reduce((s, d) => s + d.payment, 0),
    expense: summaryDays.reduce((s, d) => s + d.expense, 0),
    entries: summaryDays.reduce((s, d) => s + d.counts[0] + d.counts[1] + d.counts[2], 0),
  }), [summaryDays]);

  const net = totals.income - totals.payment - totals.expense;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">দৈনিক সারসংক্ষেপ (Daily Summary)</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            মোট নগদ ঢুকন, বের computers ও নিট ব্যালেন্স — তারিখ অনুযায়ী
          </p>
        </div>
        <button
          onClick={() => { setFromDate(today()); setToDate(today()); }}
          className="px-4 py-2 bg-gray-900 text-white text-sm font-medium rounded-xl hover:bg-gray-800 transition shadow-sm"
        >
          আজ
        </button>
      </div>

      {/* Date range */}
      <div className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-xl px-4 py-3">
        <label className="text-xs text-gray-500 font-medium">থেকে</label>
        <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)}
          className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none" />
        <span className="text-xs text-gray-400">পরে</span>
        <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)}
          className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none" />
      </div>

      {/* Total cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-emerald-100 shadow-sm">
          <p className="text-xs font-semibold text-emerald-600 uppercase tracking-wider">মোট নগদ ঢুকন</p>
          <p className="text-2xl font-bold text-gray-900 mt-2">+ {fmt(totals.income)}</p>
          <p className="text-xs text-gray-400 mt-1">{summaryDays.filter(d => d.income > 0).length} দিন · {summaryDays.reduce((s, d) => s + d.counts[0], 0)} টি এন্ট্রি</p>
        </div>
        <div className="bg-white rounded-2xl p-5 border border-blue-100 shadow-sm">
          <p className="text-xs font-semibold text-blue-600 uppercase tracking-wider">মোট পেমেন্ট</p>
          <p className="text-2xl font-bold text-gray-900 mt-2">− {fmt(totals.payment)}</p>
          <p className="text-xs text-gray-400 mt-1">{summaryDays.reduce((s, d) => s + d.counts[1], 0)} টি এন্ট্রি</p>
        </div>
        <div className="bg-white rounded-2xl p-5 border border-rose-100 shadow-sm">
          <p className="text-xs font-semibold text-rose-600 uppercase tracking-wider">মোট খরচ</p>
          <p className="text-2xl font-bold text-gray-900 mt-2">− {fmt(totals.expense)}</p>
          <p className="text-xs text-gray-400 mt-1">{summaryDays.reduce((s, d) => s + d.counts[2], 0)} টি এন্ট্রি</p>
        </div>
        <div className={`rounded-2xl p-5 border shadow-sm ${net >= 0 ? 'bg-gradient-to-br from-emerald-600 to-teal-700 text-white border-transparent' : 'bg-gradient-to-br from-rose-600 to-red-700 text-white border-transparent'}`}>
          <p className={`text-xs font-medium uppercase tracking-wider text-white/80`}>নিট ব্যালেন্স (নগদ বর্তমান)</p>
          <p className="text-2xl font-bold mt-2">{net >= 0 ? '+' : ''}{fmt(net)}</p>
          <p className="text-xs text-white/70 mt-1">নগদ ঢুকন − পেমেন্ট − খরচ</p>
        </div>
      </div>

      {/* Per-day table */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-gray-900">তারিখ অনুযায়ী লেনদেন</h2>
            <p className="text-xs text-gray-400 mt-0.5">{fmtDate(fromDate)} – {fmtDate(toDate)} · মোট {totals.entries} টি এন্ট্রি</p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50/70 border-b border-gray-100 text-xs text-gray-500 uppercase tracking-wider">
              <tr>
                <th className="text-left px-4 py-3 font-semibold">তারিখ</th>
                <th className="text-right px-4 py-3 font-semibold">নগদ ঢুকন</th>
                <th className="text-right px-4 py-3 font-semibold">পেমেন্ট বের</th>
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
                  <td className="px-4 py-3 text-right font-semibold text-emerald-600">{d.income > 0 ? '+ ' : ''}{fmt(d.income)}</td>
                  <td className="px-4 py-3 text-right font-semibold text-blue-600">{d.payment > 0 ? '− ' : ''}{fmt(d.payment)}</td>
                  <td className="px-4 py-3 text-right font-semibold text-rose-600">{d.expense > 0 ? '− ' : ''}{fmt(d.expense)}</td>
                  <td className={`px-4 py-3 text-right font-bold ${d.net >= 0 ? 'text-gray-900' : 'text-rose-600'}`}>{d.net >= 0 ? '+' : ''}{fmt(d.net)}</td>
                  <td className="px-4 py-3 text-center text-xs text-gray-500">{d.counts[0] + d.counts[1] + d.counts[2]} টি</td>
                </tr>
              ))}
            </tbody>
            {!loading && summaryDays.length > 0 && (
              <tfoot>
                <tr className="bg-gray-50/70 border-t border-gray-200">
                  <td className="px-4 py-3 font-bold text-gray-900 text-xs">মোট ({summaryDays.length} দিন)</td>
                  <td className="px-4 py-3 text-right font-bold text-emerald-700">+ {fmt(totals.income)}</td>
                  <td className="px-4 py-3 text-right font-bold text-blue-700">− {fmt(totals.payment)}</td>
                  <td className="px-4 py-3 text-right font-bold text-rose-700">− {fmt(totals.expense)}</td>
                  <td className={`px-4 py-3 text-right font-bold ${net >= 0 ? 'text-gray-900' : 'text-rose-700'}`}>{net >= 0 ? '+' : ''}{fmt(net)}</td>
                  <td className="px-4 py-3 text-center font-bold text-gray-700 text-xs">{totals.entries} টি</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      <div className="text-xs text-gray-400 mt-2">
        নগদ ঢুকন = রসিদ (Receipts), পেমেন্ট বের = পেমেন্ট (Payments), নেট = ঢুকন − পেমেন্ট বের − খরচ
      </div>
    </div>
  );
}
