import React, { useEffect, useState, useCallback } from 'react';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import EmployeeSalaryDetail from './EmployeeSalaryDetail';

const MONTHS = [
  { value: 1, label: 'জানুয়ারি' }, { value: 2, label: 'ফেব্রুয়ারি' }, { value: 3, label: 'মার্চ' },
  { value: 4, label: 'এপ্রিল' }, { value: 5, label: 'মে' }, { value: 6, label: 'জুন' },
  { value: 7, label: 'জুলাই' }, { value: 8, label: 'আগস্ট' }, { value: 9, label: 'সেপ্টেম্বর' },
  { value: 10, label: 'অক্টোবর' }, { value: 11, label: 'নভেম্বর' }, { value: 12, label: 'ডিসেম্বর' },
];

const fmt = (n: number) => '৳' + Number(n || 0).toLocaleString('en-BD', { minimumFractionDigits: 2 });
const fmtDate = (d: string) => d ? new Date(d).toLocaleDateString('bn-BD') : '—';
const getMonthName = (m: number) => MONTHS.find(mo => mo.value === m)?.label || String(m);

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

interface Payment {
  id: number;
  paymentNumber: string;
  date: string;
  amount: number;
  description: string;
  employeeId?: number;
  payslipId?: number;
}

interface Payslip {
  id: number;
  payslipNumber: string;
  employeeId: number;
  month: number;
  year: number;
  basicSalary: number;
  houseRent: number;
  medicalAllowance: number;
  transportAllowance: number;
  overtimeHours: number;
  eidBonus: number;
  allowances: number;
  dailyMealCost: number;
  deductions: number;
  loanDeduction: number;
  loanId?: number;
  workingDays?: number;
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

interface SalaryRecord {
  employeeId: number;
  employeeName: string;
  month: number;
  year: number;
  monthLabel: string;
  basicSalary: number;
  houseRent: number;
  medicalAllowance: number;
  transportAllowance: number;
  grossSalary: number;
  totalDeductions: number;
  netSalary: number;
  amount?: number;
  loanDeduction: number;
  weeklyLoanDeduction?: number;
  mealDeduction?: number;
  absentDeduction?: number;
  workingDays?: number;
  paidDate: string;
  status: string;
  overtimeHours: number;
  presentDays: number;
  absentDays: number;
}

// ---------- Calculator icons ----------
function CalculatorIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" className={className}><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 7h6m-6 4h6m-6 4h6m-6 4h6M5 3h14a1 1 0 011 1v16a1 1 0 01-1 1H5a1 1 0 01-1-1V4a1 1 0 011-1zm4 6h.01M9 13h.01M9 17h.01" /></svg>;
}
function CalendarIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" className={className}><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>;
}
function UserGroupIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" className={className}><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2a4 4 0 014 4V20M7 20H3v-2a3 3 0 015.356-1.857M7 20v-2a4 4 0 00-4-4V20m12-9a3 3 0 11-6 0 3 3 0 016 0zm-6 5.5a4 4 0 01-4-4m8 4a4 4 0 004-4" /></svg>;
}
function TakaIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" className={className}><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>;
}
function ClockIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" className={className}><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>;
}
function CheckIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" className={className}><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>;
}
function XIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" className={className}><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14l2-2m0 0l2-2m-2 2l-2-2m4 0l-4-4m0 4l4-4m-4 0h.01M18 12a6 6 0 11-12 0 6 6 0 0112 0z" /></svg>;
}
function WarningIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" className={className}><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" /></svg>;
}
function InfoIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" className={className}><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M12 12a9 9 0 100 18 9 9 0 000-18z" /></svg>;
}

export default function Salary() {
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth() + 1;

  // ---- Calculator state ----
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');
  const [selectedMonth, setSelectedMonth] = useState<number>(currentMonth);
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [loading, setLoading] = useState<boolean>(false);
  const [summary, setSummary] = useState<AttendanceSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  // ---- History state ----
  const [records, setRecords] = useState<SalaryRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [loanBalances, setLoanBalances] = useState<Map<number, number>>(new Map());
  const [detailEmployeeId, setDetailEmployeeId] = useState<number | null>(null);
  const [filterEmployee, setFilterEmployee] = useState<number | null>(null);
  const [filterFromMonth, setFilterFromMonth] = useState(1);
  const [filterFromYear, setFilterFromYear] = useState(2025);
  const [filterToMonth, setFilterToMonth] = useState(12);
  const [filterToYear, setFilterToYear] = useState(2026);

  useEffect(() => { fetchEmployees(); }, []);

  const fetchEmployees = async () => {
    try {
      const response = await api.get('/employees');
      const list: Employee[] = response.data || [];
      setEmployees(list);
      if (list.length > 0) setSelectedEmployeeId(String(list[0].id));
    } catch (err) {
      console.error('Error fetching employees:', err);
      setError('কর্মচারীদের তালিকা আনতে সমস্যা হয়েছে।');
    }
  };

  const calculatePreview = async () => {
    if (!selectedEmployeeId) return;
    setLoading(true);
    setError(null);
    try {
      const response = await api.get('/payslips/attendance-summary', {
        params: { employeeId: selectedEmployeeId, month: selectedMonth, year: selectedYear }
      });
      setSummary(response.data);
    } catch (err) {
      console.error('Error fetching summary:', err);
      setError('অ্যাটেন্ডেন্স সামারি আনতে সমস্যা হয়েছে।');
      setSummary(null);
    } finally {
      setLoading(false);
    }
  };

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const empRes = await api.get('/employees');
      const empList: Employee[] = empRes.data || [];
      setEmployees(empList);

      const params: any = { fromMonth: filterFromMonth, fromYear: filterFromYear, toMonth: filterToMonth, toYear: filterToYear };
      if (filterEmployee) params.employeeId = filterEmployee;

      const payslipRes = await api.get('/payslips', { params });
      const payslips = payslipRes.data || [];

      const paymentRes = await api.get('/payments');
      const payments = paymentRes.data || [];

      const salaryRecords: SalaryRecord[] = [];
      const paymentByEmployeeMonth: Map<string, SalaryRecord[]> = new Map();

      payments.forEach((p: Payment) => {
        if (p.employeeId && p.date) {
          const month = new Date(p.date).getMonth() + 1;
          const year = new Date(p.date).getFullYear();
          const key = `${p.employeeId}-${year}-${month}`;
          if (!paymentByEmployeeMonth.has(key)) paymentByEmployeeMonth.set(key, []);
          paymentByEmployeeMonth.get(key)!.push({
            employeeId: p.employeeId,
            employeeName: '',
            month,
            year,
            monthLabel: getMonthName(month),
            basicSalary: 0, houseRent: 0, medicalAllowance: 0, transportAllowance: 0,
            grossSalary: 0, totalDeductions: 0, netSalary: 0,
            amount: p.amount, loanDeduction: 0, weeklyLoanDeduction: 0, mealDeduction: 0, absentDeduction: 0,
            paidDate: p.date, status: 'Paid',
            overtimeHours: 0,
            presentDays: 0,
            absentDays: 0,
          });
        }
      });

      paymentByEmployeeMonth.forEach((list) => {
        list.forEach((rec) => {
          const emp = empList.find((e: any) => e.id === rec.employeeId);
          if (emp) rec.employeeName = emp.name;
        });
      });

      payslips.forEach((p: Payslip) => {
        const employee = empList.find((e: any) => e.id === p.employeeId);
        if (!employee) return;
        const monthName = getMonthName(p.month);
        const key = `${p.employeeId}-${p.year}-${p.month}`;
        const matchingPayments = paymentByEmployeeMonth.get(key) || [];
        const matchingPayment = matchingPayments.length > 0 ? matchingPayments[0] : null;

        salaryRecords.push({
          employeeId: p.employeeId,
          employeeName: employee.name,
          month: p.month,
          year: p.year,
          monthLabel: monthName,
          basicSalary: p.basicSalary,
          houseRent: p.houseRent,
          medicalAllowance: p.medicalAllowance,
          transportAllowance: p.transportAllowance,
          grossSalary: p.grossSalary,
          totalDeductions: p.totalDeductions,
          netSalary: p.netSalary,
          loanDeduction: p.loanDeduction,
          weeklyLoanDeduction: p.weeklyLoanDeduction,
          mealDeduction: p.mealDeduction,
          absentDeduction: p.absentDeduction,
          workingDays: p.workingDays,
          paidDate: p.paidDate || matchingPayment?.paidDate || '',
          status: p.status,
          overtimeHours: p.overtimeHours ?? 0,
          presentDays: 0,
          absentDays: 0,
        });
      });

      paymentByEmployeeMonth.forEach((paymentsList, key) => {
        const [, yearStr, monthStr] = key.split('-');
        const year = Number(yearStr);
        const month = Number(monthStr);
        paymentsList.forEach((payment) => {
          const alreadyExists = salaryRecords.some(r => r.employeeId === payment.employeeId && r.year === year && r.month === month);
          if (!alreadyExists) {
            salaryRecords.push({
              employeeId: payment.employeeId,
              employeeName: payment.employeeName,
              month, year, monthLabel: getMonthName(month),
              basicSalary: 0, houseRent: 0, medicalAllowance: 0, transportAllowance: 0,
              grossSalary: 0, totalDeductions: 0, netSalary: payment.amount ? payment.amount : 0,
              amount: payment.amount, loanDeduction: 0, weeklyLoanDeduction: 0, mealDeduction: 0, absentDeduction: 0,
              paidDate: payment.paidDate, status: 'Paid',
              overtimeHours: 0,
              presentDays: 0,
              absentDays: 0,
            });
          }
        });
      });

      // Fetch attendance (present/absent days + overtime) per employee+month for each record
      const uniqueKeys = new Set<string>();
      salaryRecords.forEach((r) => uniqueKeys.add(`${r.employeeId}-${r.year}-${r.month}`));
      const attendanceByKey = new Map<string, { presentDays: number; absentDays: number; overtimeHours: number }>();
      (async () => {
        for (const key of Array.from(uniqueKeys)) {
        const [empId, yearStr, monthStr] = key.split('-');
        try {
          const attRes = await api.get('/payslips/attendance-summary', {
            params: { employeeId: empId, month: Number(monthStr), year: Number(yearStr) }
          });
          const att = attRes.data || {};
          attendanceByKey.set(key, {
            presentDays: Number(att.presentDays || 0),
            absentDays: Number(att.absentDays || 0),
            overtimeHours: Number(att.totalOvertimeHours || 0),
          });
        } catch (e) {
          console.error('Error fetching attendance summary for', key, e);
          attendanceByKey.set(key, { presentDays: 0, absentDays: 0, overtimeHours: 0 });
        }
      }
    })();

      salaryRecords.forEach((r) => {
        const att = attendanceByKey.get(`${r.employeeId}-${r.year}-${r.month}`) || { presentDays: 0, absentDays: 0, overtimeHours: 0 };
        r.overtimeHours = att.overtimeHours;
        r.presentDays = att.presentDays;
        r.absentDays = att.absentDays;
      });

      setRecords(salaryRecords);

      try {
        const lbRes = await api.get('/payslips/loan-balance');
        const lbList: { employeeId: number; balance: number }[] = lbRes.data || [];
        const lbMap = new Map<number, number>();
        lbList.forEach((b) => lbMap.set(b.employeeId, b.balance));
        setLoanBalances(lbMap);
      } catch (e) {
        console.error('Error fetching loan balances:', e);
      }
    } catch (err: any) {
      console.error('Error loading salary history:', err);
    } finally {
      setHistoryLoading(false);
    }
  }, [filterEmployee, filterFromMonth, filterFromYear, filterToMonth, filterToYear]);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  const fmtN = (n: number) => '৳' + Math.max(0, Number(n || 0)).toLocaleString('en-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const getDaysInMonth = (month: number, year: number) => new Date(year, month, 0).getDate();

  const selectedEmployee = employees.find(e => String(e.id) === selectedEmployeeId);

  const calculateSalary = () => {
    if (!selectedEmployee || !summary) return null;
    const daysInMonth = getDaysInMonth(selectedMonth, selectedYear);
    const totalFixedSalary = selectedEmployee.basicSalary + selectedEmployee.houseRent + selectedEmployee.medicalAllowance + selectedEmployee.transportAllowance;
    const perDayRate = totalFixedSalary / daysInMonth;
    const earnedSalary = perDayRate * summary.presentDays;
    const otRate = selectedEmployee.basicSalary / daysInMonth / 8;
    const overtimeAmount = Math.round(otRate * summary.totalOvertimeHours * 2 * 100) / 100;
    const mealDeduction = (summary.presentDays + summary.halfDays) * selectedEmployee.dailyMealCost;
    const grossSalary = earnedSalary + overtimeAmount;
    const totalDeductions = mealDeduction;
    const netSalary = Math.max(0, grossSalary - totalDeductions);
    return { perDayRate, earnedSalary, otRate, overtimeAmount, mealDeduction, grossSalary, netSalary, daysInMonth };
  };

  const salaryData = calculateSalary();

  const totalNet = records.reduce((s, r) => s + r.netSalary, 0);
  const paidCount = records.filter(r => r.status === 'Paid').length;

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
          <CalculatorIcon className="w-8 h-8 text-indigo-600" />
          বেতন (Salary Sheet)
        </h1>
        <p className="text-gray-600 mt-1">উপস্থিতি অনুযায়ী সম্ভাব্য বেতন ও পরিশোধিত বেতনের সম্পূর্ণ হিস্টোরি একসাথে।</p>
      </div>

      {/* ===== Attendance-based Calculator ===== */}
      <section className="mb-10">
        <h2 className="text-lg font-semibold text-gray-700 mb-4">উপস্থিতি ভিত্তিক বেতন ক্যালকুলেটর</h2>
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 mb-6 grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">কর্মচারী নির্বাচন করুন</label>
            <select className="w-full border-gray-300 rounded-lg shadow-sm focus:ring-indigo-500 focus:border-indigo-500"
              value={selectedEmployeeId} onChange={(e) => setSelectedEmployeeId(e.target.value)}>
              {employees.map(emp => (
                <option key={emp.id} value={emp.id}>{emp.name} ({emp.code})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">মাস</label>
            <select className="w-full border-gray-300 rounded-lg shadow-sm focus:ring-indigo-500 focus:border-indigo-500"
              value={selectedMonth} onChange={(e) => setSelectedMonth(parseInt(e.target.value))}>
              {MONTHS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">বছর</label>
            <select className="w-full border-gray-300 rounded-lg shadow-sm focus:ring-indigo-500 focus:border-indigo-500"
              value={selectedYear} onChange={(e) => setSelectedYear(parseInt(e.target.value))}>
              {Array.from({ length: 5 }, (_, i) => currentYear - i).map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <button onClick={calculatePreview} disabled={loading || !selectedEmployeeId}
            className="bg-indigo-600 text-white px-6 py-2 rounded-lg font-medium hover:bg-indigo-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
            {loading ? 'লোড হচ্ছে...' : 'হিসাব করুন'}
          </button>
        </div>

        {error && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg mb-6">{error}</div>}

        {summary && salaryData && selectedEmployee && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
            <div className="lg:col-span-1 space-y-4">
              <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100">
                <h3 className="text-base font-semibold text-gray-800 mb-3 flex items-center gap-2">
                  <CalendarIcon className="w-5 h-5 text-indigo-500" /> অ্যাটেন্ডেন্স রিপোর্ট
                </h3>
                <div className="space-y-2">
                  {[
                    { label: 'মোট দিন (মাসে)', value: `${salaryData.daysInMonth} দিন`, cls: 'bg-gray-50 text-gray-800' },
                    { label: 'উপস্থিত', value: `${summary.presentDays} দিন`, cls: 'bg-green-50 text-green-700' },
                    { label: 'অনুপস্থিত', value: `${summary.absentDays} দিন`, cls: 'bg-red-50 text-red-700' },
                    { label: 'দেরিতে', value: `${summary.lateDays} দিন`, cls: 'bg-yellow-50 text-yellow-700' },
                    { label: 'অর্ধদিন', value: `${summary.halfDays} দিন`, cls: 'bg-orange-50 text-orange-700' },
                    { label: 'ছুটি/Holiday', value: `${summary.holidayDays + summary.leaveDays} দিন`, cls: 'bg-blue-50 text-blue-700' },
                    { label: 'ওভারটাইম', value: `${summary.totalOvertimeHours} ঘণ্টা`, cls: 'bg-indigo-50 text-indigo-700' },
                  ].map(row => (
                    <div key={row.label} className={`flex justify-between items-center p-2 rounded-lg ${row.cls}`}>
                      <span className="text-sm">{row.label}</span>
                      <span className="font-semibold text-sm">{row.value}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100">
                <h3 className="text-base font-semibold text-gray-800 mb-3 flex items-center gap-2">
                  <UserGroupIcon className="w-5 h-5 text-indigo-500" /> মৌলিক তথ্য
                </h3>
                <div className="space-y-1 text-sm">
                  {[
                    { label: 'বেসিক বেতন', value: selectedEmployee.basicSalary },
                    { label: 'বাড়ি ভাড়া', value: selectedEmployee.houseRent },
                    { label: 'চিকিৎসা ভাতা', value: selectedEmployee.medicalAllowance },
                    { label: 'যাতায়াত ভাতা', value: selectedEmployee.transportAllowance },
                  ].map(row => (
                    <div key={row.label} className="flex justify-between py-1 border-b border-gray-50">
                      <span className="text-gray-500">{row.label}</span>
                      <span className="text-gray-800">{fmtN(row.value)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between py-2 mt-1 font-semibold text-indigo-600 border-t border-indigo-100">
                    <span>মোট নির্ধারিত বেতন</span>
                    <span>{fmtN(selectedEmployee.basicSalary + selectedEmployee.houseRent + selectedEmployee.medicalAllowance + selectedEmployee.transportAllowance)}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-2 space-y-4">
              <div className="bg-white p-6 rounded-xl shadow-md border border-indigo-100 relative overflow-hidden">
                <div className="absolute top-0 right-0 p-4 opacity-5">
                  <TakaIcon className="w-24 h-24 text-indigo-900" />
                </div>
                <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                  <TakaIcon className="w-5 h-5 text-indigo-600" /> বেতন হিসাবের বিস্তারিত
                </h3>
                <div className="space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
                      <p className="text-xs text-gray-500 uppercase tracking-wider mb-1 font-semibold">প্রতিদিনের হার (মাসে {salaryData.daysInMonth} দিন)</p>
                      <p className="text-xl font-bold text-gray-800">{fmtN(salaryData.perDayRate)}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-green-50 border border-green-100">
                      <p className="text-xs text-green-600 uppercase tracking-wider mb-1 font-semibold">উপস্থিতি অনুযায়ী উপার্জিত বেতন</p>
                      <p className="text-xl font-bold text-green-700">{fmtN(salaryData.earnedSalary)}</p>
                      <p className="text-[10px] text-green-600 mt-1">({fmtN(salaryData.perDayRate)} × {summary.presentDays} দিন)</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-100">
                      <p className="text-xs text-indigo-600 uppercase tracking-wider mb-1 font-semibold">ওভারটাইম পেমেন্ট (২ গুণ হারে)</p>
                      <p className="text-xl font-bold text-indigo-700">{fmtN(salaryData.overtimeAmount)}</p>
                      <p className="text-[10px] text-indigo-500 mt-1">({fmtN(salaryData.otRate)} × {summary.totalOvertimeHours} ঘণ্টা × ২)</p>
                    </div>
                    <div className="p-3 rounded-xl bg-red-50 border border-red-100">
                      <p className="text-xs text-red-600 uppercase tracking-wider mb-1 font-semibold">মিল কর্তন (খাবার খরচ)</p>
                      <p className="text-xl font-bold text-red-700">-{fmtN(salaryData.mealDeduction)}</p>
                      <p className="text-[10px] text-red-500 mt-1">({selectedEmployee.dailyMealCost} ৳ × {summary.presentDays + summary.halfDays} দিন)</p>
                    </div>
                  </div>
                  <div className="mt-4 pt-4 border-t-2 border-dashed border-gray-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <p className="text-gray-500 text-sm">মোট উপার্জিত (Gross)</p>
                      <p className="text-2xl font-bold text-gray-800">{fmtN(salaryData.grossSalary)}</p>
                    </div>
                    <div className="text-right bg-indigo-600 p-5 rounded-2xl text-white shadow-lg">
                      <p className="text-indigo-100 text-sm font-medium mb-1">সর্বমোট প্রদেয় (Net Payable)</p>
                      <p className="text-3xl font-extrabold">{fmtN(salaryData.netSalary)}</p>
                    </div>
                  </div>
                </div>
              </div>
              <div className="bg-yellow-50 border border-yellow-200 p-3 rounded-xl flex items-start gap-3">
                <InfoIcon className="w-5 h-5 text-yellow-600 shrink-0 mt-0.5" />
                <div className="text-sm text-yellow-800">
                  <p className="font-bold mb-1">বিঃদ্রঃ</p>
                  <p>এটি একটি প্রাথমিক হিসাব। চূড়ান্ত বেতন পে-স্লিপ জেনারেট করার সময় নির্ধারিত হবে।</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {!summary && !loading && (
          <div className="bg-gray-50 border border-gray-200 rounded-2xl p-8 text-center mb-6">
            <CalculatorIcon className="w-12 h-12 text-gray-300 mx-auto mb-3" />
            <h3 className="text-base font-medium text-gray-900">ডেটা নেই</h3>
            <p className="text-gray-500 text-sm">কর্মচারী এবং মাস নির্বাচন করে 'হিসাব করুন' বাটনে ক্লিক করুন।</p>
          </div>
        )}
      </section>

      {/* ===== Salary History ===== */}
      <section>
        <h2 className="text-lg font-semibold text-gray-700 mb-4">বেতন হিস্টোরি (Salary History)</h2>

        <div className="flex flex-wrap items-center gap-2 mb-4 bg-white border border-gray-200 rounded-xl px-4 py-3 shadow-sm">
          <span className="text-xs font-semibold text-gray-500 whitespace-nowrap">থেকে:</span>
          <select value={filterFromMonth} onChange={e => setFilterFromMonth(Number(e.target.value))}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
            {MONTHS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
          <select value={filterFromYear} onChange={e => setFilterFromYear(Number(e.target.value))}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
            {Array.from({ length: 5 }, (_, i) => 2025 + i).map(y => <option key={y}>{y}</option>)}
          </select>
          <span className="text-gray-400">→</span>
          <select value={filterToMonth} onChange={e => setFilterToMonth(Number(e.target.value))}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
            {MONTHS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
          <select value={filterToYear} onChange={e => setFilterToYear(Number(e.target.value))}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
            {Array.from({ length: 5 }, (_, i) => 2025 + i).map(y => <option key={y}>{y}</option>)}
          </select>
          <div className="w-px h-6 bg-gray-200 mx-1" />
          <select value={filterEmployee !== null ? String(filterEmployee) : ''}
            onChange={e => setFilterEmployee(e.target.value ? Number(e.target.value) : null)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
            <option value="">সকল কর্মী</option>
            {employees.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {[
            { label: 'মোট Payslip', value: records.length, isMoney: false, color: 'text-gray-800' },
            { label: 'মোট নেট বেতন', value: totalNet, isMoney: true, color: 'text-red-600' },
            { label: 'পরিশোধিত', value: paidCount, isMoney: false, color: 'text-green-600' },
            { label: 'বাকি', value: records.length - paidCount, isMoney: false, color: 'text-red-600' },
          ].map(card => (
            <div key={card.label} className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
              <p className="text-xs text-gray-500">{card.label}</p>
              <p className={`text-xl font-bold mt-1 ${card.color}`}>
                {card.isMoney ? fmt(card.value as number) : card.value}
              </p>
            </div>
          ))}
        </div>

        {historyLoading ? (
          <div className="flex justify-center items-center h-32">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-red-600" />
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b">
                <tr>
                  {['SL.', 'নাম', 'মাস', 'মূল বেতন', 'উপস্থিতি', 'অনুপস্থিতি', 'ওভারটাইম', 'Salary', 'Weekly Payment', 'Advanced Payment', 'Loan', 'Loan Due', 'Total', 'Signature'].map(h => (
                    <th key={h} className="text-left px-3 py-3 font-semibold text-gray-600 whitespace-nowrap text-xs">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {records.length === 0 ? (
                  <tr><td colSpan={14} className="text-center py-12 text-gray-400">
                    {getMonthName(filterFromMonth)} {filterFromYear} — {getMonthName(filterToMonth)} {filterToYear} এর কোনো রেকর্ড নেই।
                    <br /><span className="text-xs">ফিল্টার বদলে দেখাবে ডেটা।</span>
                  </td></tr>
                ) : records.map((r, idx) => (
                  <tr key={idx} className="hover:bg-gray-50">
                    <td className="px-3 py-3 text-gray-500">{idx + 1}</td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <button onClick={() => setDetailEmployeeId(r.employeeId)}
                        className="font-medium text-red-600 hover:text-red-700 hover:underline inline-flex items-center gap-1"
                        title="সম্পূর্ণ বেতন বিস্তারিত দেখুন">
                        {r.employeeName}
                        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" className="w-3.5 h-3.5"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                      </button>
                    </td>
                    <td className="px-3 py-3 text-gray-400 text-[10px] whitespace-nowrap">{r.monthLabel} {r.year}</td>
                    <td className="px-3 py-3 text-gray-700">{fmtN(r.basicSalary)}</td>
                    <td className="px-3 py-3 text-gray-700 text-center">{r.presentDays}</td>
                    <td className="px-3 py-3 text-gray-700 text-center">{r.absentDays}</td>
                    <td className="px-3 py-3 text-indigo-600 text-center">{r.overtimeHours}</td>
                    <td className="px-3 py-3 text-green-600 font-medium">{fmtN(r.grossSalary)}</td>
                    <td className="px-3 py-3 text-orange-500">{fmtN(r.weeklyLoanDeduction || 0)}</td>
                    <td className="px-3 py-3 text-red-500">{fmtN(r.totalDeductions)}</td>
                    <td className="px-3 py-3 text-red-500">{fmtN(r.loanDeduction)}</td>
                    <td className="px-3 py-3 text-red-500">{fmtN(loanBalances.get(r.employeeId) || 0)}</td>
                    <td className="px-3 py-3 font-bold text-gray-800">{fmtN(r.netSalary)}</td>
                    <td className="px-3 py-3"></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Employee Detail */}
      <Modal isOpen={detailEmployeeId !== null} onClose={() => setDetailEmployeeId(null)} title="বেতন বিস্তারিত" size="xl">
        {detailEmployeeId !== null && (
          <EmployeeSalaryDetail employeeId={detailEmployeeId} onBack={() => setDetailEmployeeId(null)} />
        )}
      </Modal>
    </div>
  );
}