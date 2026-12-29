import React, { useEffect, useState } from 'react';
import api from '../../api/axios';

const MONTHS = [
  { value: 1, label: 'জানুয়ারি' }, { value: 2, label: 'ফেব্রুয়ারি' }, { value: 3, label: 'মার্চ' },
  { value: 4, label: 'এপ্রিল' }, { value: 5, label: 'মে' }, { value: 6, label: 'জুন' },
  { value: 7, label: 'জুলাই' }, { value: 8, label: 'আগস্ট' }, { value: 9, label: 'সেপ্টেম্বর' },
  { value: 10, label: 'অক্টোবর' }, { value: 11, label: 'নভেম্বর' }, { value: 12, label: 'ডিসেম্বর' },
];
const getMonthName = (m: number) => MONTHS.find(x => x.value === m)?.label || String(m);
const fmt = (n: number) => '৳' + Number(n || 0).toLocaleString('en-BD', { minimumFractionDigits: 2 });
const fmtDate = (d: string) => d ? new Date(d).toLocaleDateString('bn-BD') : '—';

interface Employee {
  id: number;
  name: string;
  code: string;
  basicSalary: number;
  houseRent: number;
  medicalAllowance: number;
  transportAllowance: number;
  dailyMealCost: number;
  overtimeRatePerHour: number;
}

interface Payslip {
  id: number;
  payslipNumber: string;
  month: number;
  year: number;
  basicSalary: number;
  houseRent: number;
  medicalAllowance: number;
  transportAllowance: number;
  overtimeHours: number;
  overtimeRatePerHour?: number;
  eidBonus: number;
  allowances: number;
  dailyMealCost: number;
  deductions: number;
  loanDeduction: number;
  grossSalary: number;
  totalDeductions: number;
  netSalary: number;
  status: string;
  paidDate?: string;
  notes?: string;
  weeklyLoanDeduction?: number;
  mealDeduction?: number;
  absentDeduction?: number;
}

interface AttendanceSummary {
  workingDays: number;
  presentDays: number;
  absentDays: number;
  halfDays: number;
  lateDays: number;
  leaveDays: number;
  holidayDays: number;
  totalOvertimeHours: number;
  totalRecords: number;
}

interface Props {
  employeeId: number;
  onBack: () => void;
}

const EmployeeSalaryDetail: React.FC<Props> = ({ employeeId, onBack }) => {
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [payslips, setPayslips] = useState<Payslip[]>([]);
  const [summary, setSummary] = useState<AttendanceSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const now = new Date();
  const curMonth = now.getMonth() + 1;
  const curYear = now.getFullYear();
  const daysInMonth = new Date(curYear, curMonth, 0).getDate();

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const [empRes, slipRes, sumRes] = await Promise.all([
          api.get('/employees'),
          api.get('/payslips', { params: { employeeId, fromMonth: 1, fromYear: curYear - 1, toMonth: 12, toYear: curYear + 1 } }),
          api.get('/payslips/attendance-summary', { params: { employeeId, month: curMonth, year: curYear } }),
        ]);
        if (cancelled) return;
        const emp = (empRes.data || []).find((e: any) => e.id === employeeId);
        setEmployee(emp || null);
        let slips = slipRes.data || [];
        slips = [...slips].sort((a, b) => b.year - a.year || b.month - a.month);
        setPayslips(slips);
        setSummary(sumRes.data || null);
      } catch (err) {
        console.error('Error loading employee salary detail:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [employeeId]);

  // ---- Current month live estimate based on attendance ----
  const currentEstimate = React.useMemo(() => {
    if (!employee || !summary) return null;
    const totalFixed =
      employee.basicSalary + employee.houseRent + employee.medicalAllowance + employee.transportAllowance;
    const perDayRate = totalFixed / daysInMonth;
    const earnedSalary = perDayRate * summary.presentDays;
    const otRate = employee.overtimeRatePerHour > 0
      ? employee.overtimeRatePerHour
      : employee.basicSalary / daysInMonth / 8;
    const overtimeAmount = otRate * summary.totalOvertimeHours;
    const mealDeduction = (summary.presentDays + summary.halfDays) * (employee.dailyMealCost || 0);
    const absDeduction = summary.absentDays * perDayRate;
    const gross = earnedSalary + overtimeAmount;
    const net = Math.max(0, gross - mealDeduction - absDeduction);
    return { totalFixed, perDayRate, earnedSalary, otRate, overtimeAmount, mealDeduction, absDeduction, gross, net };
  }, [employee, summary, daysInMonth]);

  const totalGross = payslips.reduce((s, p) => s + (p.grossSalary || 0), 0);
  const totalDed = payslips.reduce((s, p) => s + (p.totalDeductions || 0), 0);
  const totalNet = payslips.reduce((s, p) => s + (p.netSalary || 0), 0);
  const paidSlips = payslips.filter(p => p.status === 'Paid');
  const paidTotal = paidSlips.reduce((s, p) => s + (p.netSalary || 0), 0);

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-red-600" />
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-3">
          <button onClick={onBack}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-600 hover:bg-gray-50 flex items-center gap-2">
            ← ফিরে যান
          </button>
          <div>
            <h1 className="text-2xl font-bold text-gray-800">
              {employee?.name || `কর্মচারী #${employeeId}`}
              {employee?.code ? <span className="text-sm font-normal text-gray-500 ml-2">({employee.code})</span> : null}
            </h1>
            <p className="text-sm text-gray-500">সম্পূর্ণ বেতন বিস্তারিতি ও বর্তমান মাসের এইমাত্র হিসাব</p>
          </div>
        </div>
      </div>

      {/* Current Month Live Estimate */}
      <div className="bg-white rounded-xl border border-indigo-100 shadow-sm p-6 mb-6">
        <div className="flex items-center gap-2 mb-4">
          <span className="inline-flex w-2.5 h-2.5 bg-green-500 rounded-full animate-pulse" />
          <h2 className="text-lg font-bold text-gray-800">বর্তমান মাসের হিসাব (এইমাত্র, উপস্থিতি অনুযায়ী)</h2>
          <span className="text-xs text-gray-400 ml-2">{getMonthName(curMonth)} {curYear}</span>
        </div>

        {!summary ? (
          <p className="text-gray-500 text-sm">এই মাসের উপস্থিতি ডেটা নেই।</p>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            {[
              { label: 'উপস্থিত', value: `${summary.presentDays} দিন`, cls: 'text-green-600 bg-green-50 border-green-100' },
              { label: 'অনুপস্থিত', value: `${summary.absentDays} দিন`, cls: 'text-red-600 bg-red-50 border-red-100' },
              { label: 'ওভারটাইম', value: `${summary.totalOvertimeHours} ঘণ্টা`, cls: 'text-indigo-600 bg-indigo-50 border-indigo-100' },
              { label: 'দেরিতে', value: `${summary.lateDays} দিন`, cls: 'text-yellow-600 bg-yellow-50 border-yellow-100' },
            ].map(c => (
              <div key={c.label} className={`rounded-lg border p-3 ${c.cls}`}>
                <p className="text-xs font-semibold opacity-70">{c.label}</p>
                <p className="text-xl font-bold mt-1">{c.value}</p>
              </div>
            ))}
          </div>
        )}

        {currentEstimate && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2 text-sm">
              <p className="font-semibold text-gray-700 border-b border-gray-100 pb-2">উপার্জিত অংশ (Add)</p>
              <div className="flex justify-between"><span className="text-gray-500">নির্ধারিত বেতন (মাসে)</span><span>{fmt(currentEstimate.totalFixed)}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">প্রতিদিনের হার ({daysInMonth} দিনে)</span><span>{fmt(currentEstimate.perDayRate)}</span></div>
              <div className="flex justify-between text-green-600 font-medium"><span>উপস্থিতি ({summary!.presentDays} দিন) অনুযায়ী</span><span>+{fmt(currentEstimate.earnedSalary)}</span></div>
              <div className="flex justify-between text-indigo-600 font-medium"><span>ওভারটাইম ({summary!.totalOvertimeHours} ঘণ্টা × {fmt(currentEstimate.otRate)})</span><span>+{fmt(currentEstimate.overtimeAmount)}</span></div>
            </div>
            <div className="space-y-2 text-sm">
              <p className="font-semibold text-gray-700 border-b border-gray-100 pb-2">কর্তন অংশ (Subtract)</p>
              <div className="flex justify-between text-red-500"><span>খাবার/মিল কর্তন ({(summary!.presentDays + summary!.halfDays)} দিন)</span><span>−{fmt(currentEstimate.mealDeduction)}</span></div>
              <div className="flex justify-between text-red-500"><span>অনুপস্থিতি ({summary!.absentDays} দিন)</span><span>−{fmt(currentEstimate.absDeduction)}</span></div>
            </div>
            <div className="md:col-span-2 flex items-center justify-between bg-indigo-600 text-white p-5 rounded-xl">
              <div>
                <p className="text-indigo-200 text-xs">সম্ভাব্য নেট পেইডেবল (এইমাত্র)</p>
                <p className="text-3xl font-extrabold">{fmt(currentEstimate.net)}</p>
              </div>
              <div className="text-right text-xs text-indigo-200 space-y-0.5">
                <p>Gross: {fmt(currentEstimate.gross)}</p>
                <p>মোট কর্তন: {fmt(currentEstimate.mealDeduction + currentEstimate.absDeduction)}</p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[
          { label: 'মোট Gross', value: totalGross, color: 'text-gray-800' },
          { label: 'মোট কর্তন', value: totalDed, color: 'text-red-600' },
          { label: 'মোট Net', value: totalNet, color: 'text-green-600' },
          { label: 'পরিশোধিত', value: paidTotal, color: 'text-indigo-600' },
        ].map(c => (
          <div key={c.label} className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
            <p className="text-xs text-gray-500">{c.label}</p>
            <p className={`text-lg font-bold mt-1 ${c.color}`}>{fmt(c.value)}</p>
          </div>
        ))}
      </div>

      {/* Full Breakdown Table */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-x-auto">
        <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
          <h3 className="text-sm font-bold text-gray-700">সবগুলো পে-স্লিপের বিস্তারিত ({payslips.length}টি)</h3>
        </div>
        {payslips.length === 0 ? (
          <p className="text-center py-12 text-gray-400 text-sm">এই কর্মীর কোনো পে-স্লিপ রেকর্ড নেই।</p>
        ) : (
          <table className="w-full text-xs">
            <thead className="bg-gray-50 border-b">
              <tr>
                {['মাস/বছর', 'মূল বেতন', 'বাড়ি ভাড়া', 'মেডিক্যাল', 'যাতায়াত', 'ওভারটাইম', 'ঈদ/বোনাস', 'ভাতা', 'খাবার কর্তন', 'অনুপস্থিতি', 'লোন', 'সাপ্তাহিক', 'Gross', 'মোট কর্তন', 'Net', 'Status', 'পরিশোধের তারিখ'].map(h => (
                  <th key={h} className="text-left px-2 py-2.5 font-semibold text-gray-500 whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {payslips.map(p => (
                <tr key={p.id} className="hover:bg-gray-50 align-top">
                  <td className="px-2 py-2.5 font-semibold text-gray-800 whitespace-nowrap">
                    {getMonthName(p.month)} {p.year}
                    <div className="text-[10px] text-gray-400 font-normal">স্লিপ: {p.payslipNumber}</div>
                  </td>
                  <td className="px-2 py-2.5">{fmt(p.basicSalary)}</td>
                  <td className="px-2 py-2.5">{fmt(p.houseRent)}</td>
                  <td className="px-2 py-2.5">{fmt(p.medicalAllowance)}</td>
                  <td className="px-2 py-2.5">{fmt(p.transportAllowance)}</td>
                  <td className="px-2 py-2.5 text-indigo-600">{p.overtimeHours ? `${p.overtimeHours} ঘণ্টা` : '—'}</td>
                  <td className="px-2 py-2.5">{fmt(p.eidBonus)}</td>
                  <td className="px-2 py-2.5">{fmt(p.allowances)}</td>
                  <td className="px-2 py-2.5 text-red-500">{fmt(p.mealDeduction || 0)}</td>
                  <td className="px-2 py-2.5 text-red-500">{fmt(p.absentDeduction || 0)}</td>
                  <td className="px-2 py-2.5 text-red-500">{fmt(p.loanDeduction)}</td>
                  <td className="px-2 py-2.5 text-orange-500">{fmt(p.weeklyLoanDeduction || 0)}</td>
                  <td className="px-2 py-2.5 font-medium text-green-600">{fmt(p.grossSalary)}</td>
                  <td className="px-2 py-2.5 text-red-600">{fmt(p.totalDeductions)}</td>
                  <td className="px-2 py-2.5 font-bold text-gray-900">{fmt(p.netSalary)}</td>
                  <td className="px-2 py-2.5">
                    <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${p.status === 'Paid' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                      {p.status === 'Paid' ? 'পরিশোধিত' : 'Draft'}
                    </span>
                  </td>
                  <td className="px-2 py-2.5 whitespace-nowrap">{fmtDate(p.paidDate || '')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default EmployeeSalaryDetail;
