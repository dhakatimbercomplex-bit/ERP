import React, { useEffect, useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import api from '../../api/axios';

const fmt = (n: number) => '৳' + Number(n || 0).toLocaleString('en-BD', { minimumFractionDigits: 2 });
const toDate = (d: string | Date | null | undefined) => d ? new Date(d).toLocaleDateString('en-GB') : '—';

interface Repayment {
  id: number; date: string; amount: number; principal: number; interest: number;
  description?: string | null; bankAccount?: { name: string } | null;
  payslipId?: number | null;
}
interface Loan {
  id: number; loanNumber: string; type: string; partyName: string;
  employeeId: number | null; employee?: { id: number; name: string; code: string } | null;
  principalAmount: number; interestRate: number; weeklyDeduction?: number;
  startDate: string; dueDate: string | null;
  status: string; repayments: Repayment[];
  totalRepaid?: number; outstanding?: number;
  bankAccount?: { name: string };
}

const isSalaryDeduction = (r: Repayment) =>
  r.description === 'Auto weekly deduction' ||
  r.description === 'সাপ্তাহিক লোন কর্তন' ||
  !!r.payslipId;

const WeeklyPayments: React.FC = () => {
  const [loans,      setLoans]      = useState<Loan[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [error,      setError]      = useState('');
  const [showAll,    setShowAll]    = useState(false);

  const load = () => {
    setLoading(true);
    setError('');
    api.get('/loans')
      .then(r => setLoans(r.data || []))
      .catch((err) => setError('API error: ' + (err?.response?.data?.message || err?.message || 'unknown')))
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  // Salary deductions = repayments created via weekly-deduction / payslip flow
  const deductions = useMemo(() => {
    const out: (Repayment & { employeeName: string; loanNumber: string })[] = [];
    loans.forEach(l => (l.repayments || []).forEach(rp => {
      if (isSalaryDeduction(rp)) {
        out.push({ ...rp, employeeName: l.employee?.name || l.partyName || '', loanNumber: l.loanNumber });
      }
    }));
    return out.sort((a, b) => b.date.localeCompare(a.date));
  }, [loans]);

  // Per-employee weekly deduction rate (active loans)
  const employeeRates = useMemo(() => {
    const map = new Map<number, { name: string; code: string; rate: number; outstanding: number }>();
    loans.forEach(l => {
      if (!l.employee?.id || Number(l.weeklyDeduction || 0) <= 0) return;
      const e = map.get(l.employee.id) || { name: l.employee.name, code: l.employee.code, rate: 0, outstanding: 0 };
      e.rate += Number(l.weeklyDeduction || 0);
      e.outstanding += Number(l.outstanding || 0);
      map.set(l.employee.id, e);
    });
    return Array.from(map.entries()).map(([id, v]) => ({ id, ...v }));
  }, [loans]);

  const totalRate        = employeeRates.reduce((s, e) => s + e.rate, 0);
  const totalDeducted   = deductions.reduce((s, r) => s + Number(r.amount || 0), 0);
  const totalThisMonth  = deductions
    .filter(r => new Date(r.date).getMonth() === new Date().getMonth() && new Date(r.date).getFullYear() === new Date().getFullYear())
    .reduce((s, r) => s + Number(r.amount || 0), 0);

  const handleProcessWeekly = async (employeeId?: number) => {
    try {
      const r = await api.post('/loans/process-weekly-deductions', employeeId ? { employeeId } : {});
      const amt = (r.data.results || []).reduce((s: number, x: any) => s + Number(x.amount || 0), 0);
      alert(`${r.data.processed} loan-এর weekly deduction হয়ে গেছে — মোট ৳${amt.toLocaleString('en-BD', { minimumFractionDigits: 2 })}`);
      load();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Weekly Payments</h1>
          <p className="text-sm text-gray-500 mt-0.5">বেতন থেকে সাপ্তাহিক কর্তন (Salary Deductions)</p>
        </div>
        <button onClick={() => handleProcessWeekly()}
          className="flex items-center gap-2 px-4 py-2 bg-amber-600 text-white text-sm font-medium rounded-lg hover:bg-amber-700 transition-colors">
          <RotateCcw className="w-4 h-4" /> সব কর্মীর কর্তন করুন
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-blue-100 p-4">
          <p className="text-xs font-semibold text-blue-600 uppercase">সাপ্তাহিক মোট কর্তন হার</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{fmt(totalRate)}</p>
          <p className="text-xs text-gray-400 mt-1">প্রতি সপ্তাহে (সক্রিয় লোন)</p>
        </div>
        <div className="bg-white rounded-xl border border-green-100 p-4">
          <p className="text-xs font-semibold text-green-600 uppercase">মোট কর্তন (সর্বমোট)</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{fmt(totalDeducted)}</p>
          <p className="text-xs text-gray-400 mt-1">{deductions.length} টি transaction</p>
        </div>
        <div className="bg-white rounded-xl border border-amber-100 p-4">
          <p className="text-xs font-semibold text-amber-600 uppercase">এই মাসে কর্তন</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{fmt(totalThisMonth)}</p>
          <p className="text-xs text-gray-400 mt-1">চলতি মাস</p>
        </div>
        <div className="bg-white rounded-xl border border-red-100 p-4">
          <p className="text-xs font-semibold text-red-600 uppercase">কর্তন-যোগ্য কর্মী</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{employeeRates.length}</p>
          <p className="text-xs text-gray-400 mt-1">সক্রিয় লোন আছে</p>
        </div>
      </div>

      {/* Per-employee weekly deduction rate */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100">
          <h2 className="text-base font-bold text-gray-900">কর্মী অনুযায়ী সাপ্তাহিক কর্তন হার</h2>
          <p className="text-xs text-gray-400 mt-0.5">বেতন থেকে প্রতি সপ্তাহে কত টাকা কাটা হবে</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="text-left  px-4 py-3 font-semibold text-gray-600">কর্মী</th>
                <th className="text-right px-4 py-3 font-semibold text-gray-600">প্রতি সপ্তাহে কর্তন</th>
                <th className="text-right px-4 py-3 font-semibold text-gray-600">মোট বাকি</th>
                <th className="text-center px-4 py-3 font-semibold text-gray-600">কার্যক্রম</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr><td colSpan={4} className="px-4 py-8 text-center text-gray-400">লোড হচ্ছে...</td></tr>
              ) : employeeRates.length === 0 ? (
                <tr><td colSpan={4} className="px-4 py-10 text-center text-gray-400">
                  {error ? <span className="text-red-500">{error}</span> : 'কোনো সক্রিয় লোন নেই'}
                </td></tr>
              ) : employeeRates.map(e => (
                <tr key={e.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="font-medium text-gray-900">{e.name}</div>
                    <div className="text-xs text-gray-400">{e.code}</div>
                  </td>
                  <td className="px-4 py-3 text-right text-blue-600 font-medium">{fmt(e.rate)}</td>
                  <td className="px-4 py-3 text-right text-red-600">{fmt(e.outstanding)}</td>
                  <td className="px-4 py-3 text-center">
                    <button onClick={() => handleProcessWeekly(e.id)}
                      className="px-3 py-1 bg-blue-600 text-white text-xs rounded hover:bg-blue-700 transition-colors">
                      কর্তন করুন
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            {employeeRates.length > 0 && (
              <tfoot className="bg-gray-50 border-t border-gray-200">
                <tr>
                  <td className="px-4 py-3 font-bold text-gray-900 text-xs">মোট</td>
                  <td className="px-4 py-3 text-right font-bold text-blue-700">{fmt(totalRate)}</td>
                  <td className="px-4 py-3 text-right font-bold text-red-600">{fmt(employeeRates.reduce((s, e) => s + e.outstanding, 0))}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Salary deduction transactions */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-base font-bold text-gray-900">বেতন কর্তনের লেনদেন (Salary Deductions)</h2>
            <p className="text-xs text-gray-400 mt-0.5">{deductions.length} টি transaction</p>
          </div>
          <button
            onClick={() => setShowAll(s => !s)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium ${showAll ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}>
            {showAll ? 'শেষ ৫০টি দেখান' : 'সব দেখান'}
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="text-left  px-4 py-3 font-semibold text-gray-600">কর্মী</th>
                <th className="text-left  px-4 py-3 font-semibold text-gray-600">তারিখ</th>
                <th className="text-right px-4 py-3 font-semibold text-gray-600">মোট</th>
                <th className="text-right px-4 py-3 font-semibold text-gray-600">মূল</th>
                <th className="text-left  px-4 py-3 font-semibold text-gray-600">ব্যাংক</th>
                <th className="text-left  px-4 py-3 font-semibold text-gray-600">বিবরণ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {deductions.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-gray-400">কোনো কর্তন লেনদেন নেই</td></tr>
              ) : (showAll ? deductions : deductions.slice(0, 50)).map((r, i) => (
                <tr key={r.id + '-' + i} className="hover:bg-gray-50">
                  <td className="px-4 py-2.5 font-medium text-gray-900">{r.employeeName}</td>
                  <td className="px-4 py-2.5 text-gray-600">{toDate(r.date)}</td>
                  <td className="px-4 py-2.5 text-right font-bold text-green-600">{fmt(r.amount)}</td>
                  <td className="px-4 py-2.5 text-right text-gray-700">{fmt(r.principal)}</td>
                  <td className="px-4 py-2.5 text-xs text-gray-500">{(r as any).bankAccount?.name || '—'}</td>
                  <td className="px-4 py-2.5 text-xs text-gray-400">{r.description || r.loanNumber || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default WeeklyPayments;
