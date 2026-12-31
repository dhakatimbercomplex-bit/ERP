import React, { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft, Upload, Download, Trash2, User, Phone, Mail, MapPin,
  Briefcase, Calendar, Banknote, Clock, FileText,
} from 'lucide-react';

import api from '../../api/axios';

const fmt = (n: number) => '৳' + Number(n).toLocaleString('en-BD', { minimumFractionDigits: 2 });
const toDate = (d: string | null | undefined) => d ? new Date(d).toLocaleDateString('en-GB') : '—';

interface Payslip {
  id: number;
  month: number;
  year: number;
  basicSalary: number;
  grossEarnings: number;
  totalDeductions: number;
  netPay: number;
  status: string;
}

interface Employee {
  id: number;
  code: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  designation?: string | null;
  department?: string | null;
  joiningDate?: string | null;
  basicSalary: number;
  houseRent: number;
  medicalAllowance: number;
  transportAllowance: number;
  dailyMealCost: number;
  overtimeRatePerHour: number;
  weeklyTk?: number;
  isActive: boolean;
  attachmentName?: string | null;
  attachmentPath?: string | null;
  branch?: { id: number; name: string };
  payslips: Payslip[];
}

const MONTH_LABELS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

interface AttendanceStat {
  Present: number;
  Absent: number;
  Late: number;
  HalfDay: number;
  Holiday: number;
  Leave: number;
}

interface LoanRow {
  id: number;
  loanNumber: string;
  principalAmount: number;
  totalRepaid: number;
  outstanding: number;
  status: string;
  startDate: string;
  weeklyDeduction?: number;
}

interface WeeklyPay {
  id: number;
  loanNumber: string;
  date: string;
  amount: number;
}

interface RepaymentRow {
  id: number;
  repaymentNumber: string;
  date: string;
  amount: number;
}

interface OvertimeRow {
  id: number;
  date: string;
  overtimeHours: number;
  overtimeRate: number;
}

export default function EmployeeProfile() {
  const { id } = useParams<{ id: string }>();
  const [emp, setEmp] = useState<Employee | null>(null);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState('');
  const [attStats, setAttStats] = useState<AttendanceStat | null>(null);
  const [loans, setLoans] = useState<LoanRow[]>([]);
  const [weeklyPayments, setWeeklyPayments] = useState<WeeklyPay[]>([]);
  const [weeklyTotal, setWeeklyTotal] = useState(0);
  const [otHours, setOtHours] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const [monthYear, setMonthYear] = useState<{month: number; year: number} | null>(null);

  const loadEmployee = async () => {
    if (!id) return;
    try {
      const res = await api.get(`/employees/${id}`);
      setEmp(res.data);
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Failed to load employee');
    }
  };

  useEffect(() => {
    if (!id) return;
    loadEmployee();

    const now = new Date();
    const defaultMonth = now.getMonth() + 1;
    const defaultYear = now.getFullYear();
    setMonthYear({ month: defaultMonth, year: defaultYear });

    const jobs = [
      api.get('/attendance/summary', { params: { month: defaultMonth, year: defaultYear, employeeId: Number(id) } }),
      api.get('/loans', { params: { employeeId: Number(id) } }),
    ];

    Promise.all(jobs).then(([a, l]) => {
      const summaryMap: Record<number, AttendanceStat> = a.data || {};
      setAttStats(summaryMap[Number(id)] || null);
      const allLoans: any[] = l.data || [];
      const empLoansRaw = allLoans.filter((loan: any) => loan.employeeId === Number(id) || loan.employee?.id === Number(id));
      const empLoans: LoanRow[] = empLoansRaw.map((loan: any) => ({
        id: loan.id,
        loanNumber: loan.loanNumber,
        principalAmount: Number(loan.principalAmount || 0),
        totalRepaid: Number(loan.totalRepaid || 0),
        outstanding: Number(loan.outstanding || 0),
        status: loan.status,
        startDate: loan.startDate,
        weeklyDeduction: loan.weeklyDeduction ? Number(loan.weeklyDeduction) : undefined,
      }));
      setLoans(empLoans);
      // Weekly total from loans' weeklyDeduction
      const weeklySum = empLoansRaw.reduce((s: number, loan: any) => s + Number(loan.weeklyDeduction || 0), 0);
      setWeeklyTotal(weeklySum);
      // Recent weekly payments (repayments tagged as auto deduction or weekly)
      const wp: WeeklyPay[] = [];
      empLoansRaw.forEach((loan: any) => {
        (loan.repayments || []).forEach((r: any) => {
          if (r.description === 'Auto weekly deduction' || r.weeklyPayment) {
            wp.push({ id: r.id, loanNumber: loan.loanNumber, date: new Date(r.date).toLocaleDateString('en-GB'), amount: Number(r.amount || 0) });
          }
        });
      });
      wp.sort((a, b) => b.date.localeCompare(a.date));
      setWeeklyPayments(wp.slice(0, 10));
    }).catch(() => {});

    // Overtime from attendance records
    api.get('/attendance', { params: { month: defaultMonth, year: defaultYear, employeeId: Number(id) } })
      .then(r => {
        const records: any[] = r.data || [];
        let hours = 0;
        records.forEach(rec => {
          hours += Number(rec.overtimeHours || 0);
        });
        setOtHours(hours);
      }).catch(() => {});
  }, [id]);


  const handleUpload = async (file: File) => {
    if (!id) return;
    setUploading(true);
    setNotice('');
    const fd = new FormData();
    fd.append('file', file);
    try {
      await api.post(`/employees/${id}/attachment`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const res = await api.get(`/employees/${id}`);
      setEmp(res.data);
      setNotice('Attachment uploaded successfully');
    } catch (e: any) {
      setNotice('Upload failed: ' + (e?.response?.data?.message || e?.message || 'error'));
    }
    setUploading(false);
  };

  const handleDeleteAttachment = async () => {
    if (!id) return;
    try {
      await api.delete(`/employees/${id}/attachment`);
      const res = await api.get(`/employees/${id}`);
      setEmp(res.data);
      setNotice('Attachment removed');
    } catch (e: any) {
      setNotice('Delete failed: ' + (e?.response?.data?.message || e?.message || 'error'));
    }
  };

  if (error) {
    return (
      <div className="space-y-4">
        <Link to="/employees" className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-gray-800">
          <ArrowLeft className="w-4 h-4" /> Back to Employees
        </Link>
        <div className="bg-white rounded-xl border border-red-200 p-6 text-center text-red-600">{error}</div>
      </div>
    );
  }

  if (!emp) {
    return (
      <div className="space-y-4">
        <Link to="/employees" className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-gray-800">
          <ArrowLeft className="w-4 h-4" /> Back to Employees
        </Link>
        <div className="text-center text-gray-400 py-12">Loading...</div>
      </div>
    );
  }

  const monthlyPayable =
    (emp.basicSalary + emp.houseRent + emp.medicalAllowance + emp.transportAllowance) -
    (emp.weeklyTk || 0) * 4;

  return (
    <div className="space-y-6">
      <div>
        <Link to="/employees" className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-gray-800 mb-4">
          <ArrowLeft className="w-4 h-4" /> Back to Employees
        </Link>
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-start justify-between flex-wrap gap-4">
            <div>
              <div className="flex items-center gap-3">
                <div className="w-14 h-14 rounded-full bg-gray-100 flex items-center justify-center">
                  <User className="w-7 h-7 text-gray-400" />
                </div>
                <div>
                  <h1 className="text-xl font-bold text-gray-900">{emp.name}</h1>
                  <p className="text-sm text-gray-500">{emp.code}{emp.designation ? ` · ${emp.designation}` : ''}</p>
                </div>
              </div>
            </div>
            <span className={`inline-block px-3 py-1 rounded-full text-xs font-medium ${emp.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
              {emp.isActive ? 'Active' : 'Inactive'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
            <InfoRow icon={<Phone className="w-4 h-4" />} label="Phone" value={emp.phone || '—'} />
            <InfoRow icon={<Mail className="w-4 h-4" />} label="Email" value={emp.email || '—'} />
            <InfoRow icon={<Briefcase className="w-4 h-4" />} label="Department" value={emp.department || '—'} />
            <InfoRow icon={<Calendar className="w-4 h-4" />} label="Joining Date" value={toDate(emp.joiningDate)} />
            <InfoRow icon={<MapPin className="w-4 h-4" />} label="Branch" value={emp.branch?.name || '—'} />
            <InfoRow icon={<FileText className="w-4 h-4" />} label="Address" value={emp.address || '—'} />
            <InfoRow icon={<Clock className="w-4 h-4" />} label="Overtime Rate" value={fmt(emp.overtimeRatePerHour) + '/hr'} />
            <InfoRow icon={<Banknote className="w-4 h-4" />} label="Daily Meal Cost" value={fmt(emp.dailyMealCost)} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Salary Structure</h2>
          <div className="space-y-3 text-sm">
            <SalaryRow label="Basic Salary" value={emp.basicSalary} />
            <SalaryRow label="House Rent" value={emp.houseRent} />
            <SalaryRow label="Medical Allowance" value={emp.medicalAllowance} />
            <SalaryRow label="Transport Allowance" value={emp.transportAllowance} />
            <SalaryRow label="Weekly TK" value={(emp.weeklyTk || 0) * 4} />
            <div className="border-t border-gray-200 pt-3">
              <SalaryRow label="Monthly Payable" value={Math.max(0, monthlyPayable)} bold />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Attachment / Document</h2>
          {emp.attachmentPath ? (
            <div className="space-y-3">
              <div className="flex items-center gap-3 bg-gray-50 rounded-lg p-3">
                <FileText className="w-5 h-5 text-gray-400" />
                <span className="text-sm text-gray-700 truncate flex-1">{emp.attachmentName || emp.attachmentPath}</span>
                <a
                  href={emp.attachmentPath}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </a>
                <button onClick={handleDeleteAttachment} className="flex items-center gap-1 text-xs text-red-600 hover:text-red-800 font-medium">
                  <Trash2 className="w-3.5 h-3.5" /> Remove
                </button>
              </div>
              <input type="file" ref={fileRef} className="hidden"
                onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0])} />
              <button onClick={() => fileRef.current?.click()}
                className="flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-sm rounded-lg text-gray-700 transition-colors">
                <Upload className="w-4 h-4" /> {uploading ? 'Uploading...' : 'Replace Attachment'}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <input type="file" ref={fileRef} className="hidden"
                onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0])} />
              <button onClick={() => fileRef.current?.click()}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm rounded-lg transition-colors">
                <Upload className="w-4 h-4" /> {uploading ? 'Uploading...' : 'Upload Attachment'}
              </button>
              <p className="text-xs text-gray-400">Upload an ID card, contract, or any document related to this employee.</p>
            </div>
          )}
          {notice && <p className="text-xs text-gray-600 mt-3">{notice}</p>}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Attendance + Overtime */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Attendance & Overtime ({monthYear ? `${MONTH_LABELS[monthYear.month - 1]} ${monthYear.year}` : ''})</h2>
          {attStats ? (
            <div className="grid grid-cols-3 gap-3 text-sm">
              {(['Present','Absent','Late','HalfDay','Holiday','Leave'] as const).map(k => (
                <div key={k} className="bg-gray-50 rounded-lg p-3 border border-gray-100">
                  <p className="text-xs text-gray-500">{k}</p>
                  <p className="text-lg font-bold text-gray-900">{attStats[k] || 0}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-400">কোনো উপস্থিতি রেকর্ড নেই</p>
          )}
          <div className="mt-4 border-t border-gray-100 pt-3 text-sm">
            <div className="flex justify-between"><span className="text-gray-600">মোট ওভারটাইম ঘণ্টা</span><span className="font-bold text-gray-900">{otHours} hr</span></div>
            <div className="flex justify-between mt-1"><span className="text-gray-600">ওভারটাইম টাকা</span><span className="font-bold text-green-700">{fmt(otHours * emp.overtimeRatePerHour)}</span></div>
          </div>
        </div>

        {/* Loans + Weekly */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900">Loans & Weekly Payments</h2>
            <Link to="/employee-loans" className="text-xs text-blue-600 hover:text-blue-800 font-medium">সব দেখুন →</Link>
          </div>
          <div className="grid grid-cols-2 gap-3 mb-4">
            <div className="bg-amber-50 border border-amber-100 rounded-lg p-3">
              <p className="text-xs text-gray-500">সাপ্তাহিক মোট কর্তন</p>
              <p className="text-lg font-bold text-amber-700">{fmt(weeklyTotal)}</p>
            </div>
            <div className="bg-blue-50 border border-blue-100 rounded-lg p-3">
              <p className="text-xs text-gray-500">মোট লোন সংখ্যা</p>
              <p className="text-lg font-bold text-blue-700">{loans.length}</p>
            </div>
          </div>
          {loans.length === 0 ? (
            <p className="text-sm text-gray-400">কোনো লোন নেই</p>
          ) : (
            <div className="space-y-2 text-sm mb-4">
              {loans.map(l => (
                <div key={l.id} className="border border-gray-100 rounded-lg p-3 bg-gray-50">
                  <div className="flex justify-between font-medium text-gray-900">
                    <span>{l.loanNumber}</span>
                    <span className={l.status === 'Paid' ? 'text-green-700' : 'text-red-600'}>{l.status}</span>
                  </div>
                  <div className="flex justify-between text-xs text-gray-500 mt-1">
                    <span>মূল: {fmt(l.principalAmount)}</span>
                    <span>বাকি: {fmt(l.outstanding)}</span>
                  </div>
                  {l.weeklyDeduction ? (
                    <div className="flex justify-between text-xs text-gray-600 mt-1">
                      <span>সাপ্তাহিক কর্তন</span>
                      <span className="font-medium text-amber-700">{fmt(l.weeklyDeduction)}</span>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
          {weeklyPayments.length > 0 ? (
            <div>
              <p className="text-xs font-semibold text-gray-500 mb-2">সাম্প্রতিক সাপ্তাহিক পেমেন্ট</p>
              <div className="space-y-1 text-xs">
                {weeklyPayments.map((w) => (
                  <div key={w.id} className="flex justify-between text-gray-700">
                    <span>{w.date}</span>
                    <span>{w.loanNumber}</span>
                    <span className="font-medium text-green-700">{fmt(w.amount)}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100">
          <h2 className="text-lg font-semibold text-gray-900">Payslip History</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left px-4 py-3 font-semibold text-gray-600">Month</th>
                <th className="text-right px-4 py-3 font-semibold text-gray-600">Gross</th>
                <th className="text-right px-4 py-3 font-semibold text-gray-600">Deductions</th>
                <th className="text-right px-4 py-3 font-semibold text-gray-600">Net Pay</th>
                <th className="text-center px-4 py-3 font-semibold text-gray-600">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {emp.payslips.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-400">No payslips yet</td></tr>
              ) : emp.payslips.map((p) => (
                <tr key={p.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-gray-900">{MONTH_LABELS[p.month - 1]} {p.year}</td>
                  <td className="px-4 py-3 text-right text-gray-700">{fmt(p.grossEarnings)}</td>
                  <td className="px-4 py-3 text-right text-red-600">{fmt(p.totalDeductions)}</td>
                  <td className="px-4 py-3 text-right text-green-700 font-medium">{fmt(p.netPay)}</td>
                  <td className="px-4 py-3 text-center">
                    <span className="inline-block px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600">{p.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function InfoRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start gap-2">
      <span className="text-gray-400 mt-0.5">{icon}</span>
      <div>
        <p className="text-xs text-gray-400">{label}</p>
        <p className="text-sm text-gray-800">{value}</p>
      </div>
    </div>
  );
}

function SalaryRow({ label, value, bold }: { label: string; value: number; bold?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <span className={bold ? 'font-semibold text-gray-900' : 'text-gray-600'}>{label}</span>
      <span className={bold ? 'font-bold text-blue-700' : 'text-gray-900'}>{fmt(value)}</span>
    </div>
  );
}
