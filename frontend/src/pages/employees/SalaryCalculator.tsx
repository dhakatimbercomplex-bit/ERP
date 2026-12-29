import React, { useState, useEffect } from 'react';
import api from '../../api/axios';

interface Employee {
  id: string;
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

const MONTHS_BN = [
  { value: 1, label: 'জানুয়ারি' },
  { value: 2, label: 'ফেব্রুয়ারি' },
  { value: 3, label: 'মার্চ' },
  { value: 4, label: 'এপ্রিল' },
  { value: 5, label: 'মে' },
  { value: 6, label: 'জুন' },
  { value: 7, label: 'জুলাই' },
  { value: 8, label: 'আগস্ট' },
  { value: 9, label: 'সেপ্টেম্বর' },
  { value: 10, label: 'অক্টোবর' },
  { value: 11, label: 'নভেম্বর' },
  { value: 12, label: 'ডিসেম্বর' },
];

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

const SalaryCalculator: React.FC = () => {
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth() + 1;

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');
  const [selectedMonth, setSelectedMonth] = useState<number>(currentMonth);
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [loading, setLoading] = useState<boolean>(false);
  const [summary, setSummary] = useState<AttendanceSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchEmployees();
  }, []);

  const fetchEmployees = async () => {
    try {
      const response = await api.get('/employees');
      setEmployees(response.data);
      if (response.data.length > 0) {
        setSelectedEmployeeId(response.data[0].id);
      }
    } catch (err) {
      console.error('Error fetching employees:', err);
      setError('কর্মচারীদের তালিকা আনতে সমস্যা হয়েছে।');
    }
  };

  const calculatePreview = async () => {
    if (!selectedEmployeeId) return;

    setLoading(true);
    setError(null);
    try {
      const response = await api.get('/payslips/attendance-summary', {
        params: {
          employeeId: selectedEmployeeId,
          month: selectedMonth,
          year: selectedYear
        }
      });
      setSummary(response.data);
    } catch (err) {
      console.error('Error fetching summary:', err);
      setError('অ্যাটেন্ডেন্স সামারি আনতে সমস্যা হয়েছে।');
      setSummary(null);
    } finally {
      setLoading(false);
    }
  };

  const fmtN = (n: number) =>
    '৳' + Number(n || 0).toLocaleString('en-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const getDaysInMonth = (month: number, year: number) => new Date(year, month, 0).getDate();

  const selectedEmployee = employees.find(e => e.id === selectedEmployeeId);

  // Salary Calculation Logic (mirrors backend computeSalary)
  const calculateSalary = () => {
    if (!selectedEmployee || !summary) return null;

    const daysInMonth = getDaysInMonth(selectedMonth, selectedYear);
    const totalFixedSalary =
      selectedEmployee.basicSalary +
      selectedEmployee.houseRent +
      selectedEmployee.medicalAllowance +
      selectedEmployee.transportAllowance;

    const perDayRate = totalFixedSalary / daysInMonth;
    const earnedSalary = perDayRate * summary.presentDays;

    const otRate = selectedEmployee.basicSalary / daysInMonth / 8;
    const overtimeAmount = Math.round(otRate * summary.totalOvertimeHours * 2 * 100) / 100;

    const mealDeduction = (summary.presentDays + summary.halfDays) * selectedEmployee.dailyMealCost;

    const grossSalary = earnedSalary + overtimeAmount; // Simplifying: ignoring bonus/allowances for preview
    const totalDeductions = mealDeduction; // For preview, we show meal deductions. Loan/Weekly deduction can be added if needed.
    const netSalary = Math.max(0, grossSalary - totalDeductions);

    return {
      perDayRate,
      earnedSalary,
      otRate,
      overtimeAmount,
      mealDeduction,
      grossSalary,
      netSalary,
      daysInMonth
    };
  };

  const salaryData = calculateSalary();

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
          <CalculatorIcon className="w-8 h-8 text-indigo-600" />
          বেতন ক্যালকুলেটর (অ্যাটেন্ডেন্স ভিত্তিক)
        </h1>
        <p className="text-gray-600 mt-1">উপস্থিতি অনুযায়ী কর্মচারীর সম্ভাব্য বেতন চেক করুন।</p>
      </div>

      {/* Filters */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 mb-8 grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">কর্মচারী নির্বাচন করুন</label>
          <select
            className="w-full border-gray-300 rounded-lg shadow-sm focus:ring-indigo-500 focus:border-indigo-500"
            value={selectedEmployeeId}
            onChange={(e) => setSelectedEmployeeId(e.target.value)}
          >
            {employees.map(emp => (
              <option key={emp.id} value={emp.id}>{emp.name} ({emp.code})</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">মাস</label>
          <select
            className="w-full border-gray-300 rounded-lg shadow-sm focus:ring-indigo-500 focus:border-indigo-500"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(parseInt(e.target.value))}
          >
            {MONTHS_BN.map(m => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">বছর</label>
          <select
            className="w-full border-gray-300 rounded-lg shadow-sm focus:ring-indigo-500 focus:border-indigo-500"
            value={selectedYear}
            onChange={(e) => setSelectedYear(parseInt(e.target.value))}
          >
            {Array.from({ length: 5 }, (_, i) => currentYear - i).map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>
        <button
          onClick={calculatePreview}
          disabled={loading || !selectedEmployeeId}
          className="bg-indigo-600 text-white px-6 py-2 rounded-lg font-medium hover:bg-indigo-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {loading ? 'লোড হচ্ছে...' : 'হিসাব করুন'}
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg mb-8">
          {error}
        </div>
      )}

      {summary && salaryData && selectedEmployee && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 animate-fadeIn">
          {/* Attendance Breakdown */}
          <div className="lg:col-span-1 space-y-6">
            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
              <h2 className="text-lg font-semibold text-gray-800 mb-4 flex items-center gap-2">
                <CalendarIcon className="w-5 h-5 text-indigo-500" />
                অ্যাটেন্ডেন্স রিপোর্ট
              </h2>
              <div className="space-y-3">
                <div className="flex justify-between items-center p-2 rounded-lg bg-gray-50">
                  <span className="text-gray-600">মোট দিন (মাসে)</span>
                  <span className="font-semibold text-gray-800">{salaryData.daysInMonth} দিন</span>
                </div>
                <div className="flex justify-between items-center p-2 rounded-lg bg-green-50">
                  <span className="text-green-700 flex items-center gap-1">
                    <CheckIcon className="w-4 h-4" /> উপস্থিত
                  </span>
                  <span className="font-semibold text-green-700">{summary.presentDays} দিন</span>
                </div>
                <div className="flex justify-between items-center p-2 rounded-lg bg-red-50">
                  <span className="text-red-700 flex items-center gap-1">
                    <XIcon className="w-4 h-4" /> অনুপস্থিত
                  </span>
                  <span className="font-semibold text-red-700">{summary.absentDays} দিন</span>
                </div>
                <div className="flex justify-between items-center p-2 rounded-lg bg-yellow-50">
                  <span className="text-yellow-700 flex items-center gap-1">
                    <ClockIcon className="w-4 h-4" /> দেরিতে
                  </span>
                  <span className="font-semibold text-yellow-700">{summary.lateDays} দিন</span>
                </div>
                <div className="flex justify-between items-center p-2 rounded-lg bg-orange-50">
                  <span className="text-orange-700 flex items-center gap-1">
                    <WarningIcon className="w-4 h-4" /> অর্ধদিন
                  </span>
                  <span className="font-semibold text-orange-700">{summary.halfDays} দিন</span>
                </div>
                <div className="flex justify-between items-center p-2 rounded-lg bg-blue-50">
                  <span className="text-blue-700 flex items-center gap-1">
                    <InfoIcon className="w-4 h-4" /> ছুটি/Holiday
                  </span>
                  <span className="font-semibold text-blue-700">{summary.holidayDays + summary.leaveDays} দিন</span>
                </div>
                <div className="pt-2 border-t mt-2">
                  <div className="flex justify-between items-center p-2 rounded-lg bg-indigo-50">
                    <span className="text-indigo-700 font-medium">ওভারটাইম</span>
                    <span className="font-bold text-indigo-700">{summary.totalOvertimeHours} ঘণ্টা</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Basic Info */}
            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
              <h2 className="text-lg font-semibold text-gray-800 mb-4 flex items-center gap-2">
                <UserGroupIcon className="w-5 h-5 text-indigo-500" />
                মৌলিক তথ্য
              </h2>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between py-1 border-b border-gray-50">
                  <span className="text-gray-500">বেসিক বেতন</span>
                  <span className="text-gray-800">{fmtN(selectedEmployee.basicSalary)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-gray-50">
                  <span className="text-gray-500">বাড়ি ভাড়া</span>
                  <span className="text-gray-800">{fmtN(selectedEmployee.houseRent)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-gray-50">
                  <span className="text-gray-500">চিকিৎসা ভাতা</span>
                  <span className="text-gray-800">{fmtN(selectedEmployee.medicalAllowance)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-gray-50">
                  <span className="text-gray-500">যাতায়াত ভাতা</span>
                  <span className="text-gray-800">{fmtN(selectedEmployee.transportAllowance)}</span>
                </div>
                <div className="flex justify-between py-2 mt-1 font-semibold text-indigo-600 border-t border-indigo-100">
                  <span>মোট নির্ধারিত বেতন</span>
                  <span>{fmtN(selectedEmployee.basicSalary + selectedEmployee.houseRent + selectedEmployee.medicalAllowance + selectedEmployee.transportAllowance)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Salary Breakdown */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white p-8 rounded-xl shadow-md border border-indigo-100 relative overflow-hidden">
              <div className="absolute top-0 right-0 p-4 opacity-5">
                <TakaIcon className="w-32 h-32 text-indigo-900" />
              </div>

              <h2 className="text-xl font-bold text-gray-800 mb-6 flex items-center gap-2">
                <TakaIcon className="w-6 h-6 text-indigo-600" />
                বেতন হিসাবের বিস্তারিত
              </h2>

              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-gray-50 border border-gray-100">
                    <p className="text-xs text-gray-500 uppercase tracking-wider mb-1 font-semibold">প্রতিদিনের হার (মাসে {salaryData.daysInMonth} দিন)</p>
                    <p className="text-xl font-bold text-gray-800">{fmtN(salaryData.perDayRate)}</p>
                  </div>
                  <div className="p-4 rounded-xl bg-green-50 border border-green-100">
                    <p className="text-xs text-green-600 uppercase tracking-wider mb-1 font-semibold">উপস্থিতি অনুযায়ী উপার্জিত বেতন</p>
                    <p className="text-xl font-bold text-green-700">{fmtN(salaryData.earnedSalary)}</p>
                    <p className="text-[10px] text-green-600 mt-1">({fmtN(salaryData.perDayRate)} × {summary.presentDays} দিন)</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-100">
                    <p className="text-xs text-indigo-600 uppercase tracking-wider mb-1 font-semibold">ওভারটাইম পেমেন্ট (২ গুণ হারে)</p>
                    <p className="text-xl font-bold text-indigo-700">{fmtN(salaryData.overtimeAmount)}</p>
                    <p className="text-[10px] text-indigo-500 mt-1">({fmtN(salaryData.otRate)} × {summary.totalOvertimeHours} ঘণ্টা × ২)</p>
                  </div>
                  <div className="p-4 rounded-xl bg-red-50 border border-red-100">
                    <p className="text-xs text-red-600 uppercase tracking-wider mb-1 font-semibold">মিল কর্তন (খাবার খরচ)</p>
                    <p className="text-xl font-bold text-red-700">-{fmtN(salaryData.mealDeduction)}</p>
                    <p className="text-[10px] text-red-500 mt-1">({selectedEmployee.dailyMealCost} ৳ × {summary.presentDays + summary.halfDays} দিন)</p>
                  </div>
                </div>

                <div className="mt-8 pt-6 border-t-2 border-dashed border-gray-200">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                      <p className="text-gray-500 text-sm">মোট উপার্জিত (Gross)</p>
                      <p className="text-2xl font-bold text-gray-800">{fmtN(salaryData.grossSalary)}</p>
                    </div>
                    <div className="text-right bg-indigo-600 p-6 rounded-2xl text-white shadow-lg transform hover:scale-105 transition-transform">
                      <p className="text-indigo-100 text-sm font-medium mb-1">সর্বমোট প্রদেয় (Net Payable)</p>
                      <p className="text-4xl font-extrabold">{fmtN(salaryData.netSalary)}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-yellow-50 border border-yellow-200 p-4 rounded-xl flex items-start gap-3">
              <InfoIcon className="w-6 h-6 text-yellow-600 shrink-0 mt-0.5" />
              <div className="text-sm text-yellow-800">
                <p className="font-bold mb-1">বিঃদ্রঃ (Disclaimer)</p>
                <p>এটি একটি প্রাথমিক হিসাব। এই হিসাবে বোনাস, অন্যান্য ভাতা বা অগ্রিম/লোন কর্তন যোগ করা হয়নি। চূড়ান্ত বেতন পে-স্লিপ জেনারেট করার সময় নির্ধারিত হবে।</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {!summary && !loading && (
        <div className="bg-gray-50 border border-gray-200 rounded-2xl p-12 text-center">
          <CalculatorIcon className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900">ডেটা নেই</h3>
          <p className="text-gray-500">কর্মচারী এবং মাস নির্বাচন করে 'হিসাব করুন' বাটনে ক্লিক করুন।</p>
        </div>
      )}
    </div>
  );
};

export default SalaryCalculator;
