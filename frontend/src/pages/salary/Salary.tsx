import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PlusCircle, ChevronRight } from 'lucide-react';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';

const MONTHS = [
  { value: 1, label: 'জানুয়ারি' }, { value: 2, label: 'ফেব্রুয়ারি' }, { value: 3, label: 'মার্চ' },
  { value: 4, label: 'এপ্রিল' }, { value: 5, label: 'মে' }, { value: 6, label: 'জুন' },
  { value: 7, label: 'জুলাই' }, { value: 8, label: 'আগস্ট' }, { value: 9, label: 'সেপ্টেম্বর' },
  { value: 10, label: 'অক্টোবর' }, { value: 11, label: 'নভেম্বর' }, { value: 12, label: 'ডিসেম্বর' },
];
const currentYear  = new Date().getFullYear();
const currentMonth = new Date().getMonth() + 1;
const YEARS = Array.from({ length: 5 }, (_, i) => currentYear - i);

const fmt = (n: number) => '৳' + Number(n || 0).toLocaleString('en-BD', { minimumFractionDigits: 2 });
const monthName = (m: number) => MONTHS.find(x => x.value === m)?.label || m;

interface SalaryRow {
  employeeId: number;
  name: string;
  code: string;
  designation?: string | null;
  department?: string | null;
  basicSalary: number;
  totalPresent: number;
  overtime: number;
  weeklyTk: number;
  payable: number;
  remainingLoan: number;
  absenceCount: number;
  advanceGiven: number;
  dueSalary: number;
}

const Salary: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [month, setMonth]      = useState(Number(searchParams.get('month')) || currentMonth);
  const [year,   setYear]      = useState(Number(searchParams.get('year'))  || currentYear);
  const [search, setSearch]    = useState('');
  const [employees, setEmployees] = useState<SalaryRow[]>([]);
  const [loading, setLoading]     = useState(false);

  /* ── Details modal state ── */
  const [detailsEmp, setDetailsEmp] = useState<any>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [attSummary, setAttSummary] = useState<any>(null);
  const [empLoans, setEmpLoans] = useState<any[]>([]);
  const [empPayslips, setEmpPayslips] = useState<any[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [empRes, summaryRes] = await Promise.all([
        api.get('/employees'),
        api.get('/payslips/salary-summary', {
          params: { month, year },
        }),
      ]);
      const empList: any[] = empRes.data || [];
      const summaryList: any[] = summaryRes.data || [];

      const byEmp = new Map<number, any>();
      summaryList.forEach((r: any) => byEmp.set(r.employeeId, r));

      const rows: SalaryRow[] = empList.map((e: any) => {
        const s = byEmp.get(e.id) || {};
        return {
          employeeId:   e.id,
          name:         e.name,
          code:         e.code,
          designation:  e.designation || '-',
          department:   e.department || '-',
          basicSalary:  Number(e.basicSalary || 0),
          totalPresent: s.totalPresent || 0,
          overtime:     s.overtime || 0,
          weeklyTk:     s.weeklyTk || 0,
          payable:      s.payable || 0,
          remainingLoan:s.remainingLoan || 0,
          absenceCount: s.absenceCount || 0,
          advanceGiven: s.advanceGiven || 0,
          dueSalary:    s.dueSalary || 0,
        };
      });

      const filtered = rows.filter(e =>
        e.name.toLowerCase().includes(search.toLowerCase()) ||
        e.code?.toLowerCase().includes(search.toLowerCase()) ||
        e.designation?.toLowerCase().includes(search.toLowerCase())
      );

      setEmployees(filtered);
    } catch (err) {
      console.error('Salary load error:', err);
    } finally {
      setLoading(false);
    }
  }, [month, year, search]);

  useEffect(() => {
    setSearchParams({ month: String(month), year: String(year) }, { replace: true });
    load();
  }, [month, year, search, setSearchParams]);

  /* ── Employee details modal ── */
  const openDetails = async (emp: SalaryRow) => {
    setDetailsEmp(emp);
    setDetailsLoading(true);
    setAttSummary(null);
    setEmpLoans([]);
    setEmpPayslips([]);
    try {
      const [attRes, loanRes, psRes] = await Promise.all([
        api.get('/attendance/summary', { params: { employeeId: emp.employeeId, month, year } }),
        api.get('/loans', { params: { employeeId: emp.employeeId } }),
        api.get('/payslips', { params: { employeeId: emp.employeeId } }),
      ]);
      setAttSummary(attRes.data || null);
      setEmpLoans(loanRes.data || []);
      setEmpPayslips(psRes.data || []);
    } catch (err) {
      console.error('Details load error:', err);
    } finally {
      setDetailsLoading(false);
    }
  };

  const totalSalary = employees.reduce((s, e) => s + e.basicSalary, 0);
  const totalPayable = employees.reduce((s, e) => s + e.payable, 0);
  const totalDue = employees.reduce((s, e) => s + e.dueSalary, 0);
  const totalLoan = employees.reduce((s, e) => s + e.remainingLoan, 0);
  const totalAdvance = employees.reduce((s, e) => s + e.advanceGiven, 0);

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-indigo-600" />
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Employee Salary</h1>
          <p className="text-sm text-gray-500">
            কর্মী-wise বেতন, উপস্থিতি, এডভান্স ও লোন বিবরণ
          </p>
        </div>
        <div className="flex gap-2">
          <select
            value={month}
            onChange={e => setMonth(Number(e.target.value))}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
          >
            {MONTHS.map(m => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </select>
          <select
            value={year}
            onChange={e => setYear(Number(e.target.value))}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
          >
            {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
          <button
            onClick={() => openDetails({ employeeId: 0, name: 'Demo' } as any)}
            className="px-3 py-2 text-sm border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50 disabled:opacity-50"
            disabled
          >
            Demo
          </button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4 mb-6">
        {[
          { label: 'Total Employees', value: employees.length, sub: 'All staff', color: 'bg-gray-50 text-gray-700' },
          { label: 'Monthly Salary', value: fmt(totalSalary), sub: 'Basic total', color: 'bg-indigo-50 text-indigo-700' },
          { label: 'Payable Salary', value: fmt(totalPayable), sub: 'After attendance', color: 'bg-blue-50 text-blue-700' },
          { label: 'Due Salary', value: fmt(totalDue), sub: 'Not yet paid', color: 'bg-orange-50 text-orange-700' },
          { label: 'Advance Given', value: fmt(totalAdvance), sub: 'Monthly advance', color: 'bg-amber-50 text-amber-700' },
        ].map(card => (
          <div key={card.label} className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
            <div className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium mb-2 ${card.color}`}>
              {card.label}
            </div>
            <p className="text-2xl font-bold text-gray-800">{card.value}</p>
            <p className="text-xs text-gray-400 mt-0.5">{card.sub}</p>
          </div>
        ))}
      </div>

      {/* Search */}
      <div className="mb-4">
        <input
          placeholder="Search by name, code or designation..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="w-full max-w-md px-4 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500"
        />
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              {[
                'Name', 'Code', 'Designation', 'Basic', 'Present', 'Absent', 'OT (hr)',
                'Payable', 'Advance', 'Actions',
              ].map(h => (
                <th key={h} className="text-left px-4 py-3 font-semibold text-gray-600 whitespace-nowrap">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {employees.length === 0 ? (
              <tr>
                <td colSpan={11} className="text-center py-12 text-gray-400">
                  No employees found.
                </td>
              </tr>
            ) : employees.map(emp => (
              <tr key={emp.employeeId} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-medium text-gray-800">{emp.name}</td>
                <td className="px-4 py-3 text-gray-600 text-center">{emp.code}</td>
                <td className="px-4 py-3 text-gray-600">{emp.designation}</td>
                <td className="px-4 py-3 text-gray-700 font-medium text-right">{fmt(emp.basicSalary)}</td>
                <td className="px-4 py-3 text-center text-green-600 font-medium">{emp.totalPresent}</td>
                <td className="px-4 py-3 text-center text-red-600 font-medium">{emp.absenceCount}</td>
                <td className="px-4 py-3 text-center text-indigo-600">{emp.overtime}h</td>
                <td className="px-4 py-3 font-semibold text-gray-800 text-right">{fmt(emp.payable)}</td>
                <td className="px-4 py-3 text-center">{emp.advanceGiven > 0 ? fmt(emp.advanceGiven) : '—'}</td>
                <td className="px-4 py-3 text-center">
                  <button
                    onClick={() => openDetails(emp)}
                    className="flex items-center gap-1 px-2.5 py-1.5 text-xs bg-indigo-600 text-white rounded hover:bg-indigo-700 transition-colors"
                  >
                    <ChevronRight className="w-3 h-3" /> Details
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
          {employees.length > 0 && (
            <tfoot className="bg-indigo-50 border-t border-indigo-100">
              <tr>
                <td colSpan={3} className="px-4 py-3 text-sm font-bold text-indigo-800">
                  Total ({employees.length} staff)
                </td>
                <td className="px-4 py-3 text-base font-bold text-indigo-800 text-right">{fmt(totalSalary)}</td>
                <td colSpan={4} />
                <td className="px-4 py-3 font-bold text-indigo-800 text-right">{fmt(totalPayable)}</td>
                <td className="px-4 py-3 text-center">{fmt(totalAdvance)}</td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* ── Employee Details Modal ── */}
      <Modal
        isOpen={detailsEmp !== null}
        onClose={() => setDetailsEmp(null)}
        title={`Salary Details — ${detailsEmp?.name}`}
        size="xl"
      >
        {detailsEmp && (
          <div className="space-y-5">
            <div className="flex items-center gap-4 bg-gray-50 rounded-xl p-4 border border-gray-100">
              <div className="w-12 h-12 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-lg">
                {detailsEmp.name.charAt(0).toUpperCase()}
              </div>
              <div className="flex-1">
                <p className="font-semibold text-gray-800 text-lg">{detailsEmp.name}</p>
                <p className="text-xs text-gray-500">
                  {detailsEmp.code} • {detailsEmp.designation} • {detailsEmp.department}
                </p>
              </div>
              <div className="text-right text-sm space-y-0.5">
                <div>
                  <p className="text-xs text-gray-400">Basic Salary</p>
                  <p className="font-bold text-gray-800">{fmt(detailsEmp.basicSalary)}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-400">Payable This Month</p>
                  <p className="font-bold text-green-600">{fmt(detailsEmp.payable)}</p>
                </div>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-gray-200">
              <button
                onClick={() => {}}
                className="px-4 py-2 text-sm font-medium border-b-2 border-indigo-600 text-indigo-700"
              >
                📅 Attendance
              </button>
              <button
                onClick={() => {}}
                className="px-4 py-2 text-sm font-medium border-b-2 border-transparent text-gray-500 hover:text-gray-700"
              >
                💰 Payslips
              </button>
              <button
                onClick={() => {}}
                className="px-4 py-2 text-sm font-medium border-b-2 border-transparent text-gray-500 hover:text-gray-700"
              >
                🏦 Loans / Advance
              </button>
            </div>

            {/* Attendance */}
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-gray-700 border-b pb-1">Attendance — {monthName(month)} {year}</h3>
              {detailsLoading ? (
                <div className="flex justify-center py-6">
                  <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-indigo-600" />
                </div>
              ) : attSummary ? (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {[
                    { label: 'Working Days', value: attSummary.workingDays ?? 0, unit: 'দিন', cls: 'bg-blue-50 text-blue-700' },
                    { label: 'Present', value: attSummary.presentDays ?? 0, unit: 'দিন', cls: 'bg-green-50 text-green-700' },
                    { label: 'Absent', value: attSummary.absentDays ?? 0, unit: 'দিন', cls: 'bg-red-50 text-red-700' },
                    { label: 'Half Day', value: attSummary.halfDays ?? 0, unit: 'দিন', cls: 'bg-yellow-50 text-yellow-700' },
                    { label: 'Late', value: attSummary.lateDays ?? 0, unit: 'দিন', cls: 'bg-orange-50 text-orange-700' },
                    { label: 'Leave', value: attSummary.leaveDays ?? 0, unit: 'দিন', cls: 'bg-purple-50 text-purple-700' },
                    { label: 'OT Hours', value: attSummary.totalOvertimeHours ?? 0, unit: 'ঘণ্টা', cls: 'bg-indigo-50 text-indigo-700' },
                    { label: 'Total Records', value: attSummary.totalRecords ?? 0, unit: '', cls: 'bg-gray-50 text-gray-700' },
                  ].map(c => (
                    <div key={c.label} className={`rounded-lg border p-3 ${c.cls}`}>
                      <p className="text-xs font-semibold opacity-70">{c.label}</p>
                      <p className="text-xl font-bold mt-1">{c.value}{c.unit ? ' ' + c.unit : ''}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-gray-500 text-sm">No attendance data.</p>
              )}
            </div>

            {/* Payslips */}
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-gray-700 border-b pb-1">Payslips</h3>
              {detailsLoading ? null : empPayslips.length === 0 ? (
                <p className="text-gray-500 text-sm">No payslips yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b">
                      <tr>
                        {['Month', 'Basic', 'Allowance', 'Deduction', 'Loan Ded.', 'Gross', 'Total Ded.', 'Net', 'Status'].map(h => (
                          <th key={h} className="text-left px-3 py-2 text-xs font-semibold text-gray-500 whitespace-nowrap">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {empPayslips.map(ps => (
                        <tr key={ps.id} className="hover:bg-gray-50">
                          <td className="px-3 py-2 text-gray-700">{monthName(ps.month)} {ps.year}</td>
                          <td className="px-3 py-2 text-gray-600 text-right">{fmt(ps.basicSalary)}</td>
                          <td className="px-3 py-2 text-gray-600 text-right">{fmt(ps.allowances)}</td>
                          <td className="px-3 py-2 text-gray-600 text-right">{fmt(ps.deductions)}</td>
                          <td className="px-3 py-2 text-gray-600 text-right">{fmt(ps.loanDeduction)}</td>
                          <td className="px-3 py-2 font-medium text-gray-800 text-right">{fmt(ps.grossSalary)}</td>
                          <td className="px-3 py-2 text-red-600 text-right">{fmt(ps.totalDeductions)}</td>
                          <td className="px-3 py-2 font-bold text-green-600 text-right">{fmt(ps.netSalary)}</td>
                          <td className="px-3 py-2 text-center">
                            <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${ps.status === 'Paid' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                              {ps.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Loans / Advance */}
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-gray-700 border-b pb-1">Loans / Advance</h3>
              {detailsLoading ? null : empLoans.length === 0 ? (
                <p className="text-gray-500 text-sm">No loans or advances.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b">
                      <tr>
                        {['Loan #', 'Type', 'Principal', 'Outstanding', 'Weekly Ded.', 'Status', 'Start Date'].map(h => (
                          <th key={h} className="text-left px-3 py-2 text-xs font-semibold text-gray-500 whitespace-nowrap">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {empLoans.map(loan => (
                        <tr key={loan.id} className="hover:bg-gray-50">
                          <td className="px-3 py-2 text-gray-700 font-medium">{loan.loanNumber}</td>
                          <td className="px-3 py-2 text-gray-600">{loan.type}</td>
                          <td className="px-3 py-2 text-gray-600 text-right">{fmt(loan.principalAmount)}</td>
                          <td className="px-3 py-2 text-red-600 font-semibold text-right">{fmt(loan.outstanding ?? loan.principalAmount)}</td>
                          <td className="px-3 py-2 text-gray-600 text-right">{fmt(loan.weeklyDeduction)}</td>
                          <td className="px-3 py-2 text-center">
                            <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${loan.status === 'Active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'}`}>
                              {loan.status}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-gray-500 text-sm">{new Date(loan.startDate).toLocaleDateString('en-GB')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default Salary;
