import React, { useEffect, useState, useCallback } from 'react';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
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
  paidDate: string;
  status: string;
}

export default function SalaryHistory() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [records, setRecords] = useState<SalaryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [detailEmployeeId, setDetailEmployeeId] = useState<number | null>(null);
  const [filterEmployee, setFilterEmployee] = useState<number | null>(null);
  const [filterFromMonth, setFilterFromMonth] = useState(1);
  const [filterFromYear, setFilterFromYear] = useState(2025);
  const [filterToMonth, setFilterToMonth] = useState(12);
  const [filterToYear, setFilterToYear] = useState(2026);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      // Fetch employees
      const empRes = await api.get('/employees');
      const empList: Employee[] = empRes.data || [];
      setEmployees(empList);

      // Fetch all payslips with filters
      const params: any = {
        fromMonth: filterFromMonth,
        fromYear: filterFromYear,
        toMonth: filterToMonth,
        toYear: filterToYear,
      };
      if (filterEmployee) params.employeeId = filterEmployee;

      const payslipRes = await api.get('/payslips', { params });
      const payslips = payslipRes.data || [];

      // Fetch all payments
      const paymentRes = await api.get('/payments');
      const payments = paymentRes.data || [];

      // Build salary records combining payslips and payments
      const salaryRecords: SalaryRecord[] = [];

      // Group payments by employee and month/year
      const paymentByEmployeeMonth: Map<string, SalaryRecord[]> = new Map();

      payments.forEach((p: Payment) => {
        if (p.employeeId && p.date) {
          const month = new Date(p.date).getMonth() + 1;
          const year = new Date(p.date).getFullYear();
          const key = `${p.employeeId}-${year}-${month}`;

          if (!paymentByEmployeeMonth.has(key)) {
            paymentByEmployeeMonth.set(key, []);
          }
          paymentByEmployeeMonth.get(key)!.push({
            employeeId: p.employeeId,
            employeeName: '', // Will be filled later
            month,
            year,
            monthLabel: getMonthName(month),
            basicSalary: 0,
            houseRent: 0,
            medicalAllowance: 0,
            transportAllowance: 0,
            grossSalary: 0,
            totalDeductions: 0,
            netSalary: 0,
            amount: p.amount,
            loanDeduction: 0,
            weeklyLoanDeduction: 0,
            mealDeduction: 0,
            absentDeduction: 0,
            paidDate: p.date,
            status: 'Paid',
          });
        }
      });

      // Fill employee names into payment-only records so they display correctly
      paymentByEmployeeMonth.forEach((list) => {
        list.forEach((rec) => {
          const emp = empList.find((e: any) => e.id === rec.employeeId);
          if (emp) rec.employeeName = emp.name;
        });
      });

      // Process payslips and merge with payments
      payslips.forEach((p: Payslip) => {
        const employee = empList.find((e: any) => e.id === p.employeeId);
        if (!employee) return;

        const monthName = getMonthName(p.month);
        const key = `${p.employeeId}-${p.year}-${p.month}`;

        // Find matching payment for this employee/month
        const matchingPayments = paymentByEmployeeMonth.get(key) || [];
        const matchingPayment = matchingPayments.length > 0 ? matchingPayments[0] : null;

        const record: SalaryRecord = {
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
          paidDate: p.paidDate || matchingPayment?.paidDate || '',
          status: p.status,
        };

        salaryRecords.push(record);
      });

      // Add payments that don't have corresponding payslips
      paymentByEmployeeMonth.forEach((paymentsList, key) => {
        const [, yearStr, monthStr] = key.split('-');
        const year = Number(yearStr);
        const month = Number(monthStr);

        paymentsList.forEach((payment) => {
          // Check if already added from payslips
          const alreadyExists = salaryRecords.some(
            r => r.employeeId === payment.employeeId && r.year === year && r.month === month
          );
          if (!alreadyExists) {
            salaryRecords.push({
              employeeId: payment.employeeId,
              employeeName: payment.employeeName,
              month,
              year,
              monthLabel: getMonthName(month),
              basicSalary: 0,
              houseRent: 0,
              medicalAllowance: 0,
              transportAllowance: 0,
              grossSalary: 0,
              totalDeductions: 0,
              netSalary: payment.amount ? payment.amount : 0,
              amount: payment.amount,
              loanDeduction: 0,
              weeklyLoanDeduction: 0,
              mealDeduction: 0,
              absentDeduction: 0,
              paidDate: payment.paidDate,
              status: 'Paid',
            });
          }
        });
      });

      setRecords(salaryRecords);
    } catch (err: any) {
      console.error('Error loading salary history:', err);
    } finally {
      setLoading(false);
    }
  }, [filterEmployee, filterFromMonth, filterFromYear, filterToMonth, filterToYear]);

  useEffect(() => { load(); }, [load]);

  const fmtN = (n: number) => '৳' + Number(n || 0).toLocaleString('en-BD', { minimumFractionDigits: 2 });

  const totalNet = records.reduce((s, r) => s + r.netSalary, 0);
  const paidCount = records.filter(r => r.status === 'Paid').length;

  if (loading) return (
    <div className="flex justify-center items-center h-64">
      <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-red-600" />
    </div>
  );

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-800">বেতন হিস্টোরি (Salary History)</h1>
        <div className="flex gap-2">
          <button onClick={() => setFilterEmployee(null)}
            className="flex items-center gap-2 border border-gray-300 text-gray-600 px-3 py-1 rounded text-sm hover:bg-gray-50">
            <span>সকল কর্মী</span>
          </button>
          <select value={filterEmployee !== null ? String(filterEmployee) : ''}
            onChange={e => setFilterEmployee(e.target.value ? Number(e.target.value) : null)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
            <option value="">সকল কর্মী</option>
            {employees.map((e: any) => (
              <option key={e.id} value={e.id}>{e.name} ({e.code})</option>
            ))}
          </select>
        </div>
      </div>

      {/* Filters */}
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

      {/* Summary Cards */}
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

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b">
            <tr>
              {['Employee', 'মাস/বছর', 'মূল বেতন', 'Gross', 'মোট কর্তন', 'নেট বেতন', 'Loan কিস্তি', 'সাপ্তাহিক কর্তন', 'পরিশোধের তারিখ', 'Status'].map(h => (
                <th key={h} className="text-left px-3 py-3 font-semibold text-gray-600 whitespace-nowrap text-xs">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {records.length === 0 ? (
              <tr><td colSpan={10} className="text-center py-12 text-gray-400">
                {getMonthName(filterFromMonth)} {filterFromYear} — {getMonthName(filterToMonth)} {filterToYear} এর কোনো রেকর্ড নেই।
                <br /><span className="text-xs">ফিল্টার বদলে দেখাবে ডেটা।</span>
              </td></tr>
            ) : records.map((r, idx) => (
              <tr key={idx} className="hover:bg-gray-50">
                <td className="px-3 py-3 whitespace-nowrap">
                  <button
                    onClick={() => setDetailEmployeeId(r.employeeId)}
                    className="font-medium text-red-600 hover:text-red-700 hover:underline inline-flex items-center gap-1"
                    title="সম্পূর্ণ বেতন বিস্তারিত দেখুন"
                  >
                    {r.employeeName}
                    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" className="w-3.5 h-3.5"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                  </button>
                </td>
                <td className="px-3 py-3 text-gray-600 whitespace-nowrap">{r.monthLabel} {r.year}</td>
                <td className="px-3 py-3 text-gray-700">{fmtN(r.basicSalary)}</td>
                <td className="px-3 py-3 text-green-600 font-medium">{fmtN(r.grossSalary)}</td>
                <td className="px-3 py-3 text-red-500">{fmtN(r.totalDeductions)}</td>
                <td className="px-3 py-3 font-bold text-gray-800">{fmtN(r.netSalary)}</td>
                <td className="px-3 py-3 text-red-500">{fmtN(r.loanDeduction)}</td>
                <td className="px-3 py-3 text-orange-500">{fmtN(r.weeklyLoanDeduction || 0)}</td>
                <td className="px-3 py-3 text-center">{fmtDate(r.paidDate)}</td>
                <td className="px-3 py-3">
                  {r.amount !== undefined ? (
                    <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-semibold bg-orange-100 text-orange-700">
                      সাপ্তাহিক পেমেন্ট
                    </span>
                  ) : (
                    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${r.status === 'Paid' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                      {r.status === 'Paid' ? 'পরিশোধিত' : 'Draft'}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Employee Detail */}
      <Modal
        isOpen={detailEmployeeId !== null}
        onClose={() => setDetailEmployeeId(null)}
        title="বেতন বিস্তারিত"
        size="xl"
      >
        {detailEmployeeId !== null && (
          <EmployeeSalaryDetail
            employeeId={detailEmployeeId}
            onBack={() => setDetailEmployeeId(null)}
          />
        )}
      </Modal>
    </div>
  );
}