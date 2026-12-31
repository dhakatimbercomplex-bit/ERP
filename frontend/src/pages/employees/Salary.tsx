import React, { useEffect, useMemo, useState } from 'react';
import api from '../../api/axios';

const MONTHS = [
  { value: 1, label: 'জানুয়ারি' }, { value: 2, label: 'ফেব্রুয়ারি' }, { value: 3, label: 'মার্চ' },
  { value: 4, label: 'এপ্রিল' }, { value: 5, label: 'মে' }, { value: 6, label: 'জুন' },
  { value: 7, label: 'জুলাই' }, { value: 8, label: 'আগস্ট' }, { value: 9, label: 'সেপ্টেম্বর' },
  { value: 10, label: 'অক্টোবর' }, { value: 11, label: 'নভেম্বর' }, { value: 12, label: 'ডিসেম্বর' },
];
const MONTH_SHORT: Record<number, string> = {
  1: 'JAN', 2: 'FEB', 3: 'MAR', 4: 'APR', 5: 'MAY', 6: 'JUN',
  7: 'JUL', 8: 'AUG', 9: 'SEP', 10: 'OCT', 11: 'NOV', 12: 'DEC',
};

const fmtN = (n: number) => Math.max(0, Number(n || 0)).toLocaleString('en-BD', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const getDaysInMonth = (m: number, y: number) => new Date(y, m, 0).getDate();

interface Employee {
  id: number; name: string; code: string;
  basicSalary: number; houseRent: number; medicalAllowance: number; transportAllowance: number;
  dailyMealCost: number;
}
interface Loan {
  id: number; employeeId: number | null; principalAmount: number;
  outstanding?: number; totalRepaid?: number; status: string;
}
interface SheetRow {
  employeeId: number;
  name: string;
  code: string;
  basicSalary: number;
  workingDays: number;
  presentDays: number;
  salary: number;
  advanced: number;
  loanDue: number;
  weekly: number[];
}

const WEEKS = 4;
const STORAGE_KEY = 'salary_weekly_sheet_v1';

export default function Salary() {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [rows, setRows] = useState<SheetRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const sheetKey = `${year}-${month}`;

  const loadSheet = async () => {
    setLoading(true);
    setMessage('');
    try {
      const [empRes, loanRes] = await Promise.all([
        api.get('/employees'),
        api.get('/loans'),
      ]);
      const employees: Employee[] = (empRes.data || []).filter((e: Employee) => (e as any).isActive !== false);
      const loans: Loan[] = (loanRes.data || []).filter((l: Loan) => l.employeeId);

      // Saved weekly entries for this month
      let saved: Record<string, number[]> = {};
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        const all = raw ? JSON.parse(raw) : {};
        saved = all[sheetKey] || {};
      } catch { saved = {}; }

      const daysInMonth = getDaysInMonth(month, year);

      const result: SheetRow[] = [];
      for (const emp of employees) {
        let presentDays = 0;
        let workingDays = 0;
        try {
          const att = await api.get('/payslips/attendance-summary', {
            params: { employeeId: emp.id, month, year },
          });
          presentDays = Number(att.data?.presentDays || 0);
          workingDays = Number(att.data?.workingDays || presentDays);
        } catch { /* no attendance */ }

        const totalMonthly = emp.basicSalary + emp.houseRent + emp.medicalAllowance + emp.transportAllowance;
        const perDay = daysInMonth > 0 ? totalMonthly / daysInMonth : 0;
        const salary = Math.round(perDay * presentDays);

        const empLoans = loans.filter(l => l.employeeId === emp.id);
        const advanced = empLoans.reduce((s, l) => s + Number(l.principalAmount || 0), 0);
        const loanDue = empLoans.reduce((s, l) => s + Number(l.outstanding || 0), 0);

        const prev = saved[String(emp.id)];
        const weekly = Array.from({ length: WEEKS }, (_, i) => Number(prev?.[i] || 0));

        result.push({
          employeeId: emp.id, name: emp.name, code: emp.code,
          basicSalary: emp.basicSalary, workingDays, presentDays,
          salary, advanced, loanDue, weekly,
        });
      }
      setRows(result);
    } catch (err: any) {
      setMessage(err?.response?.data?.message || 'লোড ব্যর্থ হয়েছে');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadSheet(); /* eslint-disable-next-line */ }, [month, year]);

  const persist = (next: SheetRow[]) => {
    const weeklyMap: Record<string, number[]> = {};
    next.forEach(r => { weeklyMap[String(r.employeeId)] = r.weekly; });
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const all = raw ? JSON.parse(raw) : {};
      all[sheetKey] = weeklyMap;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
    } catch { /* ignore */ }
  };

  const setWeek = (employeeId: number, idx: number, value: string) => {
    const val = Number(value) || 0;
    setRows(prev => {
      const next = prev.map(r => r.employeeId === employeeId
        ? { ...r, weekly: r.weekly.map((w, i) => (i === idx ? val : w)) }
        : r);
      persist(next);
      return next;
    });
  };

  const totals = useMemo(() => {
    let salary = 0, weekly = 0, advanced = 0, loanDue = 0, total = 0;
    rows.forEach(r => {
      salary += r.salary;
      weekly += r.weekly.reduce((s, w) => s + w, 0);
      advanced += r.advanced;
      loanDue += r.loanDue;
      total += r.salary - r.weekly.reduce((s, w) => s + w, 0);
    });
    return { salary, weekly, advanced, loanDue, total };
  }, [rows]);

  const handleApplyDeductions = async () => {
    setSaving(true);
    setMessage('');
    try {
      for (const r of rows) {
        const w = r.weekly.reduce((s, x) => s + x, 0);
        if (w > 0) {
          await api.post('/payslips/apply-loan-deductions', { employeeId: r.employeeId, amount: w });
        }
      }
      setMessage('সাপ্তাহিক কর্তন লোনে প্রয়োগ হয়েছে।');
      await loadSheet();
    } catch (err: any) {
      setMessage(err?.response?.data?.message || 'কর্তন প্রয়োগ ব্যর্থ হয়েছে');
    } finally { setSaving(false); }
  };

  const cellCls = 'border border-gray-300 px-2 py-1.5 text-sm';

  return (
    <div className="p-2">
      {/* Top bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="text-xl font-bold text-gray-800">Salary Sheet</h1>
          <p className="text-xs text-gray-500">উপস্থিতি অনুযায়ী বেতন, সাপ্তাহিক কর্তন ও প্রদেয় হিসাব</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={month} onChange={e => setMonth(Number(e.target.value))}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
            {MONTHS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
          <select value={year} onChange={e => setYear(Number(e.target.value))}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
            {Array.from({ length: 5 }, (_, i) => now.getFullYear() - i).map(y => <option key={y} value={y}>{y}</option>)}
          </select>
          <button onClick={loadSheet} disabled={loading}
            className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-lg text-sm font-medium disabled:opacity-50">
            {loading ? 'লোড হচ্ছে...' : 'রিফ্রেশ'}
          </button>
          <button onClick={handleApplyDeductions} disabled={saving}
            className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-medium disabled:opacity-50">
            {saving ? 'প্রয়োগ হচ্ছে...' : 'Weekly কর্তন প্রয়োগ'}
          </button>
        </div>
      </div>

      {message && <div className="mb-4 px-4 py-2 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 text-sm">{message}</div>}

      {/* Excel-like table */}
      <div className="overflow-x-auto bg-white">
        <table className="w-full border-collapse" style={{ minWidth: 1100 }}>
          <thead>
            <tr>
              <td colSpan={4} className="border border-gray-300 px-3 py-2 text-sm font-bold bg-orange-50">31</td>
              <td colSpan={7} className="border border-gray-300 px-3 py-2 text-center text-base font-bold bg-orange-100">
                Office+Manager Salary - {MONTH_SHORT[month]}
              </td>
            </tr>
            <tr className="bg-lime-100">
              <th className={`${cellCls} text-left w-12`}>SL.</th>
              <th className={`${cellCls} text-left`}>Name</th>
              <th className={`${cellCls} text-right`}>Basic Salary</th>
              <th className={`${cellCls} text-center whitespace-nowrap`}>{MONTH_SHORT[month]}<br />Working days</th>
              <th className={`${cellCls} text-right`}>Salary</th>
              <th className={`${cellCls} text-center`} colSpan={WEEKS}>weekly Payment</th>
              <th className={`${cellCls} text-right`}>Advanced Payment</th>
              <th className={`${cellCls} text-right`}>Loan</th>
              <th className={`${cellCls} text-right`}>Loan Due</th>
              <th className={`${cellCls} text-right`}>Total</th>
              <th className={`${cellCls} text-center`}>Signature</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={15} className="border border-gray-300 px-4 py-10 text-center text-gray-400">লোড হচ্ছে...</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={15} className="border border-gray-300 px-4 py-10 text-center text-gray-400">কোনো কর্মী নেই</td></tr>
            ) : rows.map((r, idx) => {
              const weeklySum = r.weekly.reduce((s, w) => s + w, 0);
              const total = r.salary - weeklySum;
              return (
                <tr key={r.employeeId} className="hover:bg-gray-50">
                  <td className={`${cellCls} text-gray-600`}>{idx + 1}</td>
                  <td className={`${cellCls} font-medium text-gray-900 whitespace-nowrap`}>{r.name}</td>
                  <td className={`${cellCls} text-right text-gray-900`}>{fmtN(r.basicSalary)}</td>
                  <td className={`${cellCls} text-center text-gray-700`}>{r.workingDays}</td>
                  <td className={`${cellCls} text-right text-green-700 font-medium`}>{fmtN(r.salary)}</td>
                  {r.weekly.map((w, wi) => (
                    <td key={wi} className="border border-gray-300 p-0">
                      <input
                        type="number" min="0" step="1" value={w || ''}
                        onChange={e => setWeek(r.employeeId, wi, e.target.value)}
                        placeholder="0"
                        className="w-full px-2 py-1.5 text-sm text-right outline-none focus:bg-blue-50 bg-transparent"
                      />
                    </td>
                  ))}
                  <td className={`${cellCls} text-right text-blue-700`}>{fmtN(r.advanced)}</td>
                  <td className={`${cellCls} text-right text-gray-700`}>{fmtN(r.advanced)}</td>
                  <td className={`${cellCls} text-right text-red-600 font-medium`}>{fmtN(r.loanDue)}</td>
                  <td className={`${cellCls} text-right font-bold text-gray-900`}>{fmtN(total)}</td>
                  <td className={`${cellCls}`}></td>
                </tr>
              );
            })}
          </tbody>
          {rows.length > 0 && (
            <tfoot className="bg-lime-50 font-bold text-sm">
              <tr>
                <td className="border border-gray-300 px-2 py-2" colSpan={2}>মোট</td>
                <td className="border border-gray-300 px-2 py-2 text-right">{fmtN(rows.reduce((s, r) => s + r.basicSalary, 0))}</td>
                <td className="border border-gray-300 px-2 py-2"></td>
                <td className="border border-gray-300 px-2 py-2 text-right text-green-700">{fmtN(totals.salary)}</td>
                <td className="border border-gray-300 px-2 py-2 text-right text-orange-600" colSpan={WEEKS}>{fmtN(totals.weekly)}</td>
                <td className="border border-gray-300 px-2 py-2 text-right text-blue-700">{fmtN(totals.advanced)}</td>
                <td className="border border-gray-300 px-2 py-2"></td>
                <td className="border border-gray-300 px-2 py-2 text-right text-red-600">{fmtN(totals.loanDue)}</td>
                <td className="border border-gray-300 px-2 py-2 text-right text-gray-900">{fmtN(totals.total)}</td>
                <td className="border border-gray-300 px-2 py-2"></td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <div className="mt-3 text-xs text-gray-500">
        weekly Payment ঘরে টাকা লিখলে সাথে সাথে <strong>Total</strong> আপডেট হবে (Total = Salary − weekly Payment মোট)। Weekly কর্তন প্রয়োগ করলে কর্মীর সক্রিয় লোনের Loan Due কমবে।
      </div>
    </div>
  );
}
