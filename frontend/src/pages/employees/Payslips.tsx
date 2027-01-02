import React, { useEffect, useState, useCallback } from 'react';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';

const MONTHS = [
  { value: 1, label: 'জানুয়ারি' }, { value: 2, label: 'ফেব্রুয়ারি' }, { value: 3, label: 'মার্চ' },
  { value: 4, label: 'এপ্রিল' }, { value: 5, label: 'মে' }, { value: 6, label: 'জুন' },
  { value: 7, label: 'জুলাই' }, { value: 8, label: 'আগস্ট' }, { value: 9, label: 'সেপ্টেম্বর' },
  { value: 10, label: 'অক্টোবর' }, { value: 11, label: 'নভেম্বর' }, { value: 12, label: 'ডিসেম্বর' },
];

const now = new Date();
const currentYear  = now.getFullYear();
const currentMonth = now.getMonth() + 1;
const YEARS = Array.from({ length: 5 }, (_, i) => currentYear - i);
const getDaysInMonth = (m: number, y: number) => new Date(y, m, 0).getDate();

const emptyForm = () => ({
  employeeId: '',
  month: currentMonth, year: currentYear,
  // attendance
  workingDays: '', presentDays: '', absentDays: '', halfDays: '', lateDays: '', leaveDays: '',
  // basic salary fields
  basicSalary: '', houseRent: '', medicalAllowance: '', transportAllowance: '',
  // overtime (rate is auto-calculated — no input needed)
  overtimeHours: '0',
  // extras
  eidBonus: '0', allowances: '0',
  // deductions
  dailyMealCost: '',
  deductions: '0', loanDeduction: '0', weeklyLoanDeduction: '0', advanceDeduction: '0', loanId: '',
  // meta
  status: 'Draft', paidDate: '', notes: '',
});

const fmt = (n: number) => '৳' + Number(n || 0).toLocaleString('en-BD', { minimumFractionDigits: 2 });
const fmtDate = (d: string) => d ? new Date(d).toLocaleDateString('bn-BD') : '—';
const getMonthName = (m: number) => MONTHS.find(mo => mo.value === m)?.label || m;

/* Live salary calculator (mirrors backend logic exactly) */
function calcSalary(f: ReturnType<typeof emptyForm>, daysInMonth: number) {
  const basic     = parseFloat(f.basicSalary)       || 0;
  const hRent     = parseFloat(f.houseRent)          || 0;
  const medical   = parseFloat(f.medicalAllowance)   || 0;
  const transport = parseFloat(f.transportAllowance) || 0;
  const wDays     = parseFloat(f.workingDays)         || 0;
  const pDays     = parseFloat(f.presentDays)         || 0;
  const aDays     = parseFloat(f.absentDays)          || 0;
  const otHours   = parseFloat(f.overtimeHours)       || 0;
  const eid       = parseFloat(f.eidBonus)             || 0;
  const allow     = parseFloat(f.allowances)           || 0;
  const mealCost  = parseFloat(f.dailyMealCost)        || 0;
  const deduct    = parseFloat(f.deductions)           || 0;
  const loanDed   = parseFloat(f.loanDeduction)        || 0;
  const wLoanDed  = parseFloat(f.weeklyLoanDeduction)  || 0;
  const advDed    = parseFloat(f.advanceDeduction)     || 0;

  // OT formula: মূল বেতন ÷ মাসের দিন ÷ ৮ × OT ঘণ্টা
  const overtimeRate   = daysInMonth > 0 ? basic / daysInMonth / 8 : 0;
  const otAmount       = Math.round(overtimeRate * otHours);

  const totalMonthly  = basic + hRent + medical + transport;
  const perDay        = daysInMonth > 0 ? totalMonthly / daysInMonth : 0;
  const earnedSalary  = perDay * pDays; // 32000/31 × উপস্থিত দিন
  const absentDed     = perDay * aDays; // তথ্যের জন্য, কর্তনে যোগ হবে না
  const mealDed       = mealCost; // মোট খাবার খরচ, প্রতিদিন নয়
  const grossSalary   = earnedSalary + otAmount + eid + allow;
  const totalDed      = mealDed + deduct + loanDed + wLoanDed + advDed;
  const netSalary     = Math.max(0, grossSalary - totalDed);

  const r = (v: number) => Math.round(v * 100) / 100;
  return {
    overtimeRate:    r(overtimeRate),
    earnedSalary:    r(earnedSalary),
    absentDeduction: r(absentDed),
    overtimeAmount:  r(otAmount),
    mealDeduction:   r(mealDed),
    grossSalary:     r(grossSalary),
    totalDeductions: r(totalDed),
    netSalary:       r(netSalary),
  };
}

export default function Payslips() {
  const [payslips,   setPayslips]   = useState<any[]>([]);
  const [employees,  setEmployees]  = useState<any[]>([]);
  const [empLoans,   setEmpLoans]   = useState<any[]>([]);
  const [advanceMap, setAdvanceMap] = useState<Record<number, number>>({});
  const [loading,    setLoading]    = useState(true);
  const [modal,      setModal]      = useState(false);
  const [viewModal,  setViewModal]  = useState(false);
  const [viewing,    setViewing]    = useState<any>(null);
  const [editing,    setEditing]    = useState<any>(null);
  const [form,       setForm]       = useState<any>(emptyForm());
  const [deleteId,   setDeleteId]   = useState<number | null>(null);
  const [saving,     setSaving]     = useState(false);
  const [bulkModal,  setBulkModal]  = useState(false);
  const [bulkForm,   setBulkForm]   = useState({ month: currentMonth, year: currentYear });
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkResult, setBulkResult] = useState('');
  const [attLoading, setAttLoading] = useState(false);

  const [filterFromMonth, setFilterFromMonth] = useState(currentMonth);
  const [filterFromYear,  setFilterFromYear]  = useState(currentYear);
  const [filterToMonth,   setFilterToMonth]   = useState(currentMonth);
  const [filterToYear,    setFilterToYear]    = useState(currentYear);
  const [filterEmployee,  setFilterEmployee]  = useState('');

  const load = useCallback(() => {
    const params: any = { fromMonth: filterFromMonth, fromYear: filterFromYear, toMonth: filterToMonth, toYear: filterToYear };
    if (filterEmployee) params.employeeId = filterEmployee;
    setLoading(true);
    Promise.all([api.get('/payslips', { params }), api.get('/employees'), api.get('/loans', { params: { type: 'given' } })])
      .then(([p, e, l]) => {
        setPayslips(p.data);
        setEmployees(e.data);
        const map: Record<number, number> = {};
        for (const loan of (l.data || [])) {
          const eid = loan.employeeId;
          if (eid != null) map[eid] = (map[eid] || 0) + Number(loan.principalAmount || 0);
        }
        setAdvanceMap(map);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [filterFromMonth, filterFromYear, filterToMonth, filterToYear, filterEmployee]);

  /* ── Print ── */
  const printPayslip = (p: any) => {
    const monthName = getMonthName(p.month);
    const daysInM   = new Date(p.year, p.month, 0).getDate();
    const fmtN = (n: number) => '৳' + Number(n || 0).toLocaleString('en-BD', { minimumFractionDigits: 2 });
    const row  = (label: string, val: number, color: string) =>
      `<div class="row"><span>${label}</span><span style="color:${color}">${fmtN(val)}</span></div>`;

    const html = `<!DOCTYPE html><html><head><meta charset="UTF-8">
<title>${p.payslipNumber}</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:Arial,sans-serif;background:#f5f5f5;padding:20px}
  .slip{max-width:580px;margin:auto;background:#fff;border-radius:10px;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,.1)}
  .hdr{background:linear-gradient(135deg,#dc2626,#6366f1);color:#fff;padding:24px;text-align:center}
  .hdr h2{font-size:20px;margin:6px 0 3px}
  .hdr p{font-size:12px;opacity:.85}
  .att{background:#f0fdf4;border:1px solid #bbf7d0;margin:12px;border-radius:6px;padding:10px}
  .att-grid{display:flex;gap:24px;justify-content:center;text-align:center;font-size:12px}
  .att-val{font-size:18px;font-weight:bold;margin-bottom:2px}
  .formula{font-size:11px;color:#16a34a;text-align:center;margin-top:6px}
  .sec{padding:0 14px}
  .sec-title{font-size:10px;font-weight:bold;color:#888;text-transform:uppercase;letter-spacing:1px;margin:12px 0 5px}
  .row{display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid #f5f5f5;font-size:13px}
  .total-row{display:flex;justify-content:space-between;padding:7px 10px;border-radius:5px;font-weight:bold;font-size:13px;margin:4px 0}
  .net{background:#dc2626;color:#fff;display:flex;justify-content:space-between;align-items:center;margin:12px;border-radius:8px;padding:14px 16px}
  .net-lbl{font-size:16px;font-weight:bold}
  .net-amt{font-size:22px;font-weight:bold}
  .footer{padding:10px;text-align:center;font-size:10px;color:#aaa;border-top:1px solid #f0f0f0}
  @media print{body{background:#fff;padding:0}.slip{box-shadow:none}}
</style>
</head><body>
<div class="slip">
  <div class="hdr">
    <p style="font-size:10px;letter-spacing:2px;opacity:.6">SALARY SLIP</p>
    <h2>${p.employee?.name || ''}</h2>
    <p>${p.employee?.designation || ''}${p.employee?.department ? ' · ' + p.employee.department : ''}</p>
    <p style="margin-top:8px;font-weight:bold;font-size:14px">${monthName} ${p.year}</p>
    <p style="font-size:11px;opacity:.6">${p.payslipNumber}</p>
  </div>

  ${p.workingDays > 0 ? `<div class="att">
    <div class="att-grid">
      <div><div class="att-val">${p.workingDays}</div><div>মোট দিন</div></div>
      <div><div class="att-val" style="color:#16a34a">${p.presentDays}</div><div>উপস্থিত</div></div>
      <div><div class="att-val" style="color:#dc2626">${p.absentDays}</div><div>অনুপস্থিত</div></div>
      ${p.overtimeHours > 0 ? `<div><div class="att-val" style="color:#7c3aed">${p.overtimeHours}</div><div>OT ঘণ্টা</div></div>` : ''}
    </div>
    <div class="formula">Gross = ৳${Number(p.basicSalary || 0).toLocaleString()} ÷ ${daysInM} × ${p.presentDays} দিন</div>
  </div>` : ''}

  <div class="sec">
    <div class="sec-title">আয়</div>
    ${row('মূল বেতন', p.basicSalary, '#16a34a')}
    ${p.houseRent        ? row('বাড়ি ভাড়া ভাতা', p.houseRent, '#16a34a') : ''}
    ${p.medicalAllowance ? row('চিকিৎসা ভাতা', p.medicalAllowance, '#16a34a') : ''}
    ${p.transportAllowance ? row('যাতায়াত ভাতা', p.transportAllowance, '#16a34a') : ''}
    ${p.overtimeAmount   ? row('ওভারটাইম (' + p.overtimeHours + 'ঘণ্টা)', p.overtimeAmount, '#7c3aed') : ''}
    ${p.eidBonus         ? row('ঈদ বোনাস', p.eidBonus, '#ca8a04') : ''}
    ${p.allowances       ? row('অন্যান্য ভাতা', p.allowances, '#16a34a') : ''}
    <div class="total-row" style="background:#f0fdf4;color:#15803d"><span>Gross বেতন</span><span>${fmtN(p.grossSalary)}</span></div>
  </div>

  ${p.totalDeductions > 0 ? `<div class="sec">
    <div class="sec-title">কর্তন</div>
    ${p.mealDeduction  ? row('খাবার খরচ', p.mealDeduction, '#dc2626') : ''}
    ${p.loanDeduction  ? row('Loan কিস্তি', p.loanDeduction, '#dc2626') : ''}
    ${p.advanceDeduction ? row('Advance কর্তন', p.advanceDeduction, '#dc2626') : ''}
    ${p.deductions     ? row('অন্যান্য কর্তন', p.deductions, '#dc2626') : ''}
    <div class="total-row" style="background:#fff5f5;color:#dc2626"><span>মোট কর্তন</span><span>-${fmtN(p.totalDeductions)}</span></div>
  </div>` : ''}

  <div class="net">
    <span class="net-lbl">নেট বেতন</span>
    <span class="net-amt">${fmtN(p.netSalary)}</span>
  </div>

  <div class="footer">
    Status: ${p.status === 'Paid' ? 'পরিশোধিত ✓' : 'Draft'} &nbsp;|&nbsp; তারিখ: ${new Date().toLocaleDateString('bn-BD')}
  </div>
</div>
<script>window.onload=()=>{window.print()}</script>
</body></html>`;

    const win = window.open('', '_blank', 'width=700,height=900');
    if (win) { win.document.write(html); win.document.close(); }
  };

  useEffect(() => { load(); }, [load]);

  const f = (key: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((prev: any) => ({ ...prev, [key]: e.target.value }));

  /* When employee changes: prefill salary fields + load attendance + load loans */
  const handleEmployeeChange = async (empId: string) => {
    const emp = employees.find((e: any) => e.id === Number(empId));
    if (!emp) { setForm((prev: any) => ({ ...prev, employeeId: empId })); return; }
    setForm((prev: any) => ({
      ...prev,
      employeeId: empId,
      basicSalary:        emp.basicSalary        || '',
      houseRent:          emp.houseRent           || '',
      medicalAllowance:   emp.medicalAllowance    || '',
      transportAllowance: emp.transportAllowance  || '',
      dailyMealCost:      emp.dailyMealCost       || '',
      loanId: '', loanDeduction: '0', weeklyLoanDeduction: '0',
    }));

    // Load attendance summary
    try {
      setAttLoading(true);
      const att = await api.get('/payslips/attendance-summary', {
        params: { employeeId: empId, month: form.month, year: form.year },
      });
      const d = att.data;
      setForm((prev: any) => ({
        ...prev,
        workingDays: d.workingDays || getDaysInMonth(prev.month, prev.year),
        presentDays: d.presentDays || '',
        absentDays:  d.absentDays  || '',
        halfDays:    d.halfDays    || '',
        lateDays:    d.lateDays    || '',
        leaveDays:   d.leaveDays   || '',
      }));
    } catch { } finally { setAttLoading(false); }

    // Load loans
    try {
      const r = await api.get('/loans', { params: { type: 'given' } });
      setEmpLoans((r.data || []).filter((l: any) => l.employeeId === Number(empId) && l.status !== 'Paid'));
    } catch { setEmpLoans([]); }
  };

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setEmpLoans([]);
    setModal(true);
  };

  const openEdit = async (p: any) => {
    setEditing(p);
    setForm({
      employeeId:         p.employeeId,
      month: p.month, year: p.year,
      workingDays:        p.workingDays,
      presentDays:        p.presentDays,
      absentDays:         p.absentDays,
      halfDays:           p.halfDays,
      lateDays:           p.lateDays,
      leaveDays:          p.leaveDays,
      basicSalary:        p.basicSalary,
      houseRent:          p.houseRent,
      medicalAllowance:   p.medicalAllowance,
      transportAllowance: p.transportAllowance,
      overtimeHours:      p.overtimeHours,
      eidBonus:           p.eidBonus,
      allowances:         p.allowances,
      dailyMealCost:      p.presentDays > 0 && p.mealDeduction > 0 ? (p.mealDeduction / p.presentDays).toFixed(2) : '',
      deductions:         p.deductions,
      loanDeduction:      p.loanDeduction || '0',
      advanceDeduction:    p.advanceDeduction || '0',
      weeklyLoanDeduction: p.weeklyLoanDeduction || '0',
      loanId:             p.loanId || '',
      status:             p.status,
      paidDate:           p.paidDate ? p.paidDate.split('T')[0] : '',
      notes:              p.notes || '',
    });
    try {
      const r = await api.get('/loans', { params: { type: 'given' } });
      setEmpLoans((r.data || []).filter((l: any) => l.employeeId === p.employeeId && (l.status !== 'Paid' || l.id === p.loanId)));
    } catch { setEmpLoans([]); }
    setModal(true);
  };

  const daysInMonth = new Date(Number(form.year), Number(form.month), 0).getDate();
  const computed = calcSalary(form, daysInMonth);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        dailyMealCost: parseFloat(form.dailyMealCost) || 0,
      };
      if (editing) await api.put(`/payslips/${editing.id}`, payload);
      else         await api.post('/payslips', payload);
      setModal(false);
      load();
    } catch (err: any) {
      alert(err.response?.data?.message || 'সংরক্ষণ ব্যর্থ হয়েছে');
    } finally { setSaving(false); }
  };

  const handleBulkGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBulkSaving(true); setBulkResult('');
    try {
      const res = await api.post('/payslips/generate-bulk', bulkForm);
      setBulkResult(res.data.message);
      load();
    } catch (err: any) { setBulkResult(err.response?.data?.message || 'Error'); }
    finally { setBulkSaving(false); }
  };

  const totalNet  = payslips.reduce((s, p) => s + p.netSalary, 0);
  const paidCount = payslips.filter(p => p.status === 'Paid').length;

  if (loading) return (
    <div className="flex justify-center items-center h-64">
      <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-red-600" />
    </div>
  );

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-800">বেতন স্লিপ (Payslips)</h1>
        <div className="flex gap-2">
          <button onClick={() => { setBulkResult(''); setBulkModal(true); }}
            className="flex items-center gap-2 border border-red-600 text-red-600 px-4 py-2 rounded-lg hover:bg-red-50 text-sm font-medium">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg>
            Bulk Generate
          </button>
          <button onClick={openCreate}
            className="flex items-center gap-2 bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 text-sm font-medium">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
            নতুন Payslip
          </button>
        </div>
      </div>

      {/* Filters — Date Range */}
      <div className="flex flex-wrap items-center gap-2 mb-5 bg-white border border-gray-200 rounded-xl px-4 py-3 shadow-sm">
        <span className="text-xs font-semibold text-gray-500 whitespace-nowrap">থেকে:</span>
        <select value={filterFromMonth} onChange={e => setFilterFromMonth(Number(e.target.value))}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
          {MONTHS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
        </select>
        <select value={filterFromYear} onChange={e => setFilterFromYear(Number(e.target.value))}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
          {YEARS.map(y => <option key={y}>{y}</option>)}
        </select>

        <span className="text-gray-400">→</span>

        <span className="text-xs font-semibold text-gray-500 whitespace-nowrap">পর্যন্ত:</span>
        <select value={filterToMonth} onChange={e => setFilterToMonth(Number(e.target.value))}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
          {MONTHS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
        </select>
        <select value={filterToYear} onChange={e => setFilterToYear(Number(e.target.value))}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
          {YEARS.map(y => <option key={y}>{y}</option>)}
        </select>

        <div className="w-px h-6 bg-gray-200 mx-1" />

        <select value={filterEmployee} onChange={e => setFilterEmployee(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
          <option value="">সকল কর্মী</option>
          {employees.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[
          { label: 'মোট Payslip', value: payslips.length, isMoney: false, color: 'text-gray-800' },
          { label: 'মোট নেট বেতন', value: totalNet, isMoney: true, color: 'text-red-600' },
          { label: 'পরিশোধিত', value: paidCount, isMoney: false, color: 'text-green-600' },
          { label: 'বাকি', value: payslips.length - paidCount, isMoney: false, color: 'text-red-600' },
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
              {['Payslip #', 'কর্মী', 'মাস/বছর', 'উপস্থিতি', 'মূল বেতন', 'Gross', 'Loan', 'Advance', 'কর্তন', 'নেট বেতন', 'Status', 'কার্যক্রম'].map(h => (
                <th key={h} className="text-left px-3 py-3 font-semibold text-gray-600 whitespace-nowrap text-xs">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {payslips.length === 0 ? (
              <tr><td colSpan={12} className="text-center py-12 text-gray-400">
                {getMonthName(filterFromMonth)} {filterFromYear} — {getMonthName(filterToMonth)} {filterToYear} এর কোনো payslip নেই।
                <br /><span className="text-xs">Bulk Generate করুন।</span>
              </td></tr>
            ) : payslips.map(p => (
              <tr key={p.id} className="hover:bg-gray-50">
                <td className="px-3 py-3 font-medium text-red-600 whitespace-nowrap">{p.payslipNumber}</td>
                <td className="px-3 py-3">
                  <p className="font-medium text-gray-800">{p.employee?.name}</p>
                  <p className="text-xs text-gray-400">{p.employee?.designation || p.employee?.code}</p>
                </td>
                <td className="px-3 py-3 text-gray-600 whitespace-nowrap">{getMonthName(p.month)} {p.year}</td>
                <td className="px-3 py-3 text-center">
                  <div className="text-xs space-y-0.5">
                    <span className="inline-block bg-green-100 text-green-700 px-1.5 py-0.5 rounded font-semibold">{p.presentDays}দিন</span>
                    {p.absentDays > 0 && <span className="inline-block bg-red-100 text-red-600 px-1.5 py-0.5 rounded font-semibold ml-1">{p.absentDays}অন</span>}
                    {p.overtimeHours > 0 && <span className="inline-block bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded font-semibold ml-1">{p.overtimeHours}OT</span>}
                  </div>
                </td>
                <td className="px-3 py-3 text-gray-700">{fmt(p.basicSalary)}</td>
                <td className="px-3 py-3 text-green-600 font-medium">{fmt(p.grossSalary)}</td>
                <td className="px-3 py-3 text-orange-600">
                  {(Number(p.loanDeduction) || 0) + (Number(p.weeklyLoanDeduction) || 0) > 0 ? fmt((Number(p.loanDeduction) || 0) + (Number(p.weeklyLoanDeduction) || 0)) : '—'}
                  {p.loan?.loanNumber && <span className="block text-[10px] text-gray-400">{p.loan.loanNumber}</span>}
                </td>
                <td className="px-3 py-3 text-purple-700">{advanceMap[p.employee?.id] ? fmt(advanceMap[p.employee?.id]) : '—'}</td>
                <td className="px-3 py-3 text-red-500">{fmt(p.totalDeductions)}</td>
                <td className="px-3 py-3 font-bold text-gray-800">{fmt(p.netSalary)}</td>
                <td className="px-3 py-3">
                  <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${p.status === 'Paid' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                    {p.status === 'Paid' ? 'পরিশোধিত' : 'Draft'}
                  </span>
                </td>
                <td className="px-3 py-3">
                  <div className="flex gap-1">
                    <button onClick={() => { setViewing(p); setViewModal(true); }}
                      className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600" title="দেখুন">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                    </button>
                    <button onClick={() => printPayslip(p)}
                      className="p-1.5 rounded hover:bg-green-50 text-gray-400 hover:text-green-600" title="Print">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" /></svg>
                    </button>
                    <button onClick={() => openEdit(p)}
                      className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600" title="সম্পাদনা">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                    </button>
                    <button onClick={() => setDeleteId(p.id)}
                      className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600" title="মুছুন">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ── Create/Edit Modal ── */}
      <Modal isOpen={modal} onClose={() => setModal(false)} title={editing ? 'Payslip সম্পাদনা' : 'নতুন Payslip'} size="lg">
        <form onSubmit={handleSubmit} className="space-y-5">

          {/* Employee + Month + Year */}
          {!editing && (
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-3 sm:col-span-1">
                <label className="block text-xs font-semibold text-gray-600 mb-1">কর্মী *</label>
                <select value={form.employeeId} onChange={e => handleEmployeeChange(e.target.value)} required
                  className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                  <option value="">কর্মী নির্বাচন করুন…</option>
                  {employees.filter((e: any) => e.isActive).map((e: any) => (
                    <option key={e.id} value={e.id}>{e.name} ({e.code})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">মাস</label>
                <select value={form.month} onChange={f('month')}
                  className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                  {MONTHS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">বছর</label>
                <select value={form.year} onChange={f('year')}
                  className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                  {YEARS.map(y => <option key={y}>{y}</option>)}
                </select>
              </div>
            </div>
          )}

          {/* ── Section 1: Attendance ── */}
          <div className="bg-green-50 border border-green-200 rounded-xl p-4">
            <p className="text-sm font-bold text-green-800 mb-3 flex items-center gap-2">
              <span>📅</span> উপস্থিতি (Attendance)
              {attLoading && <span className="text-xs font-normal text-green-600 animate-pulse">লোড হচ্ছে…</span>}
            </p>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {[
                { key: 'workingDays', label: 'মোট কর্মদিবস' },
                { key: 'presentDays', label: 'উপস্থিত' },
                { key: 'absentDays',  label: 'অনুপস্থিত' },
                { key: 'halfDays',    label: 'অর্ধদিন' },
                { key: 'lateDays',    label: 'দেরি' },
                { key: 'leaveDays',   label: 'ছুটি' },
              ].map(({ key, label }) => (
                <div key={key}>
                  <label className="block text-xs font-medium text-green-700 mb-1">{label}</label>
                  <input type="number" min="0" step="0.5" value={(form as any)[key]}
                    onChange={f(key)}
                    className="w-full px-2 py-1.5 border border-green-200 rounded-lg text-sm text-center bg-white focus:outline-none focus:ring-2 focus:ring-green-400" />
                </div>
              ))}
            </div>
          </div>

          {/* ── Section 2: Basic Salary ── */}
          <div className="bg-red-50 border border-red-200 rounded-xl p-4">
            <p className="text-sm font-bold text-red-800 mb-3 flex items-center gap-2"><span>💼</span> মূল বেতন ও ভাতা</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { key: 'basicSalary',        label: 'মূল বেতন (৳) *' },
                { key: 'houseRent',          label: 'বাড়ি ভাড়া ভাতা (৳)' },
                { key: 'medicalAllowance',   label: 'চিকিৎসা ভাতা (৳)' },
                { key: 'transportAllowance', label: 'যাতায়াত ভাতা (৳)' },
              ].map(({ key, label }) => (
                <div key={key}>
                  <label className="block text-xs font-medium text-red-700 mb-1">{label}</label>
                  <input type="number" min="0" step="0.01" value={(form as any)[key]}
                    onChange={f(key)}
                    className="w-full px-2 py-1.5 border border-red-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-400" />
                </div>
              ))}
            </div>
          </div>

          {/* ── Section 3: Overtime ── */}
          <div className="bg-purple-50 border border-purple-200 rounded-xl p-4">
            <p className="text-sm font-bold text-purple-800 mb-3 flex items-center gap-2"><span>⏱️</span> ওভারটাইম</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-purple-700 mb-1">ওভারটাইম ঘণ্টা</label>
                <input type="number" min="0" step="0.5" value={form.overtimeHours} onChange={f('overtimeHours')}
                  className="w-full px-2 py-1.5 border border-purple-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-purple-400" />
              </div>
              <div className="bg-purple-100 rounded-lg px-3 py-2 flex flex-col justify-center">
                <p className="text-xs font-medium text-purple-700 mb-1">OT রেট (স্বয়ংক্রিয়)</p>
                <p className="text-sm font-bold text-purple-900">{fmt(computed.overtimeRate)} / ঘণ্টা</p>
                <p className="text-xs text-purple-500 mt-0.5">
                  {fmt(parseFloat(form.basicSalary)||0)} ÷ {daysInMonth} ÷ ৮
                </p>
              </div>
            </div>
            {computed.overtimeAmount > 0 && (
              <div className="mt-2 bg-purple-200 rounded-lg px-3 py-2 text-xs text-purple-800 font-semibold">
                OT মজুরি = {fmt(computed.overtimeRate)} × {form.overtimeHours} ঘণ্টা = <span className="text-purple-900 text-sm">{fmt(computed.overtimeAmount)}</span>
              </div>
            )}
          </div>

          {/* ── Section 4: Bonus & Extra ── */}
          <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4">
            <p className="text-sm font-bold text-yellow-800 mb-3 flex items-center gap-2"><span>🎁</span> বোনাস ও অন্যান্য ভাতা</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-yellow-700 mb-1">ঈদ বোনাস (৳)</label>
                <input type="number" min="0" step="0.01" value={form.eidBonus} onChange={f('eidBonus')}
                  className="w-full px-2 py-1.5 border border-yellow-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-yellow-400" />
              </div>
              <div>
                <label className="block text-xs font-medium text-yellow-700 mb-1">অন্যান্য ভাতা (৳)</label>
                <input type="number" min="0" step="0.01" value={form.allowances} onChange={f('allowances')}
                  className="w-full px-2 py-1.5 border border-yellow-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-yellow-400" />
              </div>
            </div>
          </div>

          {/* ── Section 5: Deductions ── */}
          <div className="bg-red-50 border border-red-200 rounded-xl p-4">
            <p className="text-sm font-bold text-red-800 mb-3 flex items-center gap-2"><span>✂️</span> কর্তন (Deductions)</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-red-700 mb-1">খাবার খরচ - মোট (৳)</label>
                <input type="number" min="0" step="0.01" value={form.dailyMealCost} onChange={f('dailyMealCost')}
                  placeholder="মাসের মোট টাকা লিখুন"
                  className="w-full px-2 py-1.5 border border-red-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-400" />
                <p className="text-xs text-red-400 mt-0.5">মাস শেষে মোট যা হবে তা লিখুন</p>
              </div>
              <div>
                <label className="block text-xs font-medium text-red-700 mb-1">Weekly Payment কিস্তি (৳)</label>
                <input type="number" min="0" step="0.01" value={form.weeklyLoanDeduction} onChange={f('weeklyLoanDeduction')}
                  placeholder="৳"
                  className="w-full px-2 py-1.5 border border-red-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-400" />
                <p className="text-xs text-red-400 mt-0.5">প্রতি সপ্তাহে দেওয়া Weekly Payment এখানে কর্তন হবে</p>
              </div>
              <div>
                <label className="block text-xs font-medium text-red-700 mb-1">অন্যান্য কর্তন (৳)</label>
                <input type="number" min="0" step="0.01" value={form.deductions} onChange={f('deductions')}
                  className="w-full px-2 py-1.5 border border-red-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-400" />
              </div>
              <div>
                <label className="block text-xs font-medium text-red-700 mb-1">Loan কিস্তি (৳)</label>
                <div className="flex gap-1">
                  <select value={form.loanId} onChange={f('loanId')}
                    className="flex-1 px-2 py-1.5 border border-red-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-red-400">
                    <option value="">— নেই —</option>
                    {empLoans.map((l: any) => (
                      <option key={l.id} value={l.id}>{l.loanNumber}</option>
                    ))}
                  </select>
                  <input type="number" min="0" step="0.01" value={form.loanDeduction} onChange={f('loanDeduction')}
                    placeholder="৳"
                    className="w-20 px-2 py-1.5 border border-red-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-400" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-red-700 mb-1">Advance কর্তন (৳)</label>
                <input type="number" min="0" step="0.01" value={form.advanceDeduction} onChange={f('advanceDeduction')}
                  placeholder="৳"
                  className="w-full px-2 py-1.5 border border-red-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-400" />
                <p className="text-xs text-red-400 mt-0.5">সালারি থেকে এডভান্সের টাকা কাটা হবে</p>
              </div>
            </div>

            {(() => {
              const sel = empLoans.find((l: any) => l.id === Number(form.loanId));
              if (!sel || !sel.repayments?.length) return null;
              const reps = Array.from(sel.repayments).sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime());
              const totalPaid = reps.reduce((s: number, r: any) => s + Number(r.amount || 0), 0);
              const remaining = Number(sel.principalAmount || 0) - reps.reduce((s: number, r: any) => s + Number(r.principal || 0), 0);
              return (
                <div className="col-span-full mt-3 bg-amber-50 border border-amber-200 rounded-lg p-3">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <p className="text-xs font-bold text-amber-800">
                        {sel.loanNumber} — Weekly Advance History
                      </p>
                      {Number(sel.weeklyDeduction) > 0 && (
                        <p className="text-xs text-amber-600 mt-0.5">
                          প্রতি সপ্তাহে: {fmt(Number(sel.weeklyDeduction))}
                        </p>
                      )}
                    </div>
                    <div className="text-right text-xs">
                      <p className="text-green-700 font-medium">মোট পরিশোধ: {fmt(totalPaid)}</p>
                      <p className="text-red-600 font-medium">বকেয়া: {fmt(remaining)}</p>
                    </div>
                  </div>
                  <div className="max-h-40 overflow-y-auto">
                    <table className="w-full text-xs">
                      <thead className="sticky top-0 bg-amber-50">
                        <tr className="text-amber-700 border-b border-amber-200">
                          <th className="text-left py-1 px-2">তারিখ</th>
                          <th className="text-right py-1 px-2">টাকা</th>
                          <th className="text-right py-1 px-2">প্রিন্সিপাল</th>
                          <th className="text-right py-1 px-2">ইন্টারেস্ট</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reps.map((r: any) => (
                          <tr key={r.id} className="border-b border-amber-100 text-gray-700">
                            <td className="py-1 px-2">{r.date ? new Date(r.date).toLocaleDateString('en-GB') : '—'}</td>
                            <td className="py-1 px-2 text-right font-medium">{fmt(r.amount)}</td>
                            <td className="py-1 px-2 text-right text-green-700">{fmt(r.principal)}</td>
                            <td className="py-1 px-2 text-right text-red-600">{fmt(r.interest)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}

            {computed.absentDeduction > 0 && (
              <p className="text-xs text-red-600 mt-2 font-semibold">
                অনুপস্থিতি কর্তন: {fmt(computed.absentDeduction)} (স্বয়ংক্রিয় হিসাব)
              </p>
            )}
          </div>

          {/* ── Live Salary Preview ── */}
          <div className="bg-gray-800 text-white rounded-xl p-4">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-3">বেতন হিসাব (Live Preview)</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center mb-3">
              <div className="bg-gray-700 rounded-lg p-2">
                <p className="text-xs text-gray-400">অর্জিত বেতন</p>
                <p className="font-bold text-white text-sm">{fmt(computed.earnedSalary)}</p>
              </div>
              {computed.overtimeAmount > 0 && (
                <div className="bg-purple-900 rounded-lg p-2">
                  <p className="text-xs text-purple-300">OT মজুরি</p>
                  <p className="font-bold text-purple-200 text-sm">+{fmt(computed.overtimeAmount)}</p>
                </div>
              )}
              {parseFloat(form.eidBonus) > 0 && (
                <div className="bg-yellow-900 rounded-lg p-2">
                  <p className="text-xs text-yellow-300">ঈদ বোনাস</p>
                  <p className="font-bold text-yellow-200 text-sm">+{fmt(parseFloat(form.eidBonus))}</p>
                </div>
              )}
              <div className="bg-green-900 rounded-lg p-2">
                <p className="text-xs text-green-300">Gross বেতন</p>
                <p className="font-bold text-green-200 text-sm">{fmt(computed.grossSalary)}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center mb-3">
              {computed.mealDeduction > 0 && (
                <div className="bg-red-900 rounded-lg p-2">
                  <p className="text-xs text-red-300">খাবার কর্তন</p>
                  <p className="font-bold text-red-200 text-sm">-{fmt(computed.mealDeduction)}</p>
                </div>
              )}
              {computed.absentDeduction > 0 && (
                <div className="bg-red-900 rounded-lg p-2">
                  <p className="text-xs text-red-300">অনুপস্থিতি</p>
                  <p className="font-bold text-red-200 text-sm">-{fmt(computed.absentDeduction)}</p>
                </div>
              )}
              {parseFloat(form.loanDeduction) > 0 && (
                <div className="bg-orange-900 rounded-lg p-2">
                  <p className="text-xs text-orange-300">Loan কিস্তি</p>
                  <p className="font-bold text-orange-200 text-sm">-{fmt(parseFloat(form.loanDeduction))}</p>
                </div>
              )}
              {parseFloat(form.advanceDeduction) > 0 && (
                <div className="bg-pink-900 rounded-lg p-2">
                  <p className="text-xs text-pink-300">Advance কর্তন</p>
                  <p className="font-bold text-pink-200 text-sm">-{fmt(parseFloat(form.advanceDeduction))}</p>
                </div>
              )}
              {parseFloat(form.weeklyLoanDeduction) > 0 && (
                <div className="bg-amber-900 rounded-lg p-2">
                  <p className="text-xs text-amber-300">Weekly Payment</p>
                  <p className="font-bold text-amber-200 text-sm">-{fmt(parseFloat(form.weeklyLoanDeduction))}</p>
                </div>
              )}
              <div className="bg-red-800 rounded-lg p-2">
                <p className="text-xs text-red-300">মোট কর্তন</p>
                <p className="font-bold text-red-200 text-sm">-{fmt(computed.totalDeductions)}</p>
              </div>
            </div>
            <div className="flex items-center justify-between bg-red-600 rounded-xl px-4 py-3">
              <span className="font-bold text-lg">নেট বেতন</span>
              <span className="font-bold text-2xl">{fmt(computed.netSalary)}</span>
            </div>
          </div>

          {/* Status + paid date + notes */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Status</label>
              <select value={form.status} onChange={f('status')}
                className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                <option value="Draft">Draft</option>
                <option value="Paid">Paid (পরিশোধিত)</option>
              </select>
            </div>
            {form.status === 'Paid' && (
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">পরিশোধের তারিখ</label>
                <input type="date" value={form.paidDate} onChange={f('paidDate')}
                  className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">নোট</label>
              <input value={form.notes} onChange={f('notes')}
                className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
          </div>

          <div className="flex gap-3 justify-end pt-1">
            <button type="button" onClick={() => setModal(false)}
              className="px-5 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">বাতিল</button>
            <button type="submit" disabled={saving}
              className="px-5 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 flex items-center gap-2">
              {saving && <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
              {saving ? 'সংরক্ষণ হচ্ছে…' : (editing ? 'আপডেট করুন' : 'Payslip তৈরি করুন')}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── View Payslip Modal ── */}
      <Modal isOpen={viewModal} onClose={() => setViewModal(false)} title={`Payslip — ${viewing?.payslipNumber}`} size="md">
        {viewing && (
          <div className="space-y-4">
            {/* Header */}
            <div className="bg-gradient-to-r from-red-600 to-indigo-600 text-white rounded-xl p-5 text-center">
              <p className="text-xs font-semibold uppercase tracking-widest opacity-80">Salary Slip</p>
              <p className="text-xl font-bold mt-1">{viewing.employee?.name}</p>
              <p className="text-sm opacity-80">{viewing.employee?.designation}{viewing.employee?.department ? ` · ${viewing.employee.department}` : ''}</p>
              <p className="text-sm font-semibold mt-2">{getMonthName(viewing.month)} {viewing.year}</p>
              <p className="text-xs opacity-70 mt-0.5">{viewing.payslipNumber}</p>
            </div>

            {/* Attendance */}
            {viewing.workingDays > 0 && (
              <div className="bg-green-50 rounded-xl p-3 border border-green-100">
                <p className="text-xs font-bold text-green-700 mb-2">📅 উপস্থিতি</p>
                <div className="grid grid-cols-4 gap-2 text-center text-xs">
                  <div><p className="text-gray-400">মোট দিন</p><p className="font-bold">{viewing.workingDays}</p></div>
                  <div><p className="text-green-600">উপস্থিত</p><p className="font-bold text-green-700">{viewing.presentDays}</p></div>
                  <div><p className="text-red-500">অনুপস্থিত</p><p className="font-bold text-red-600">{viewing.absentDays}</p></div>
                  {viewing.overtimeHours > 0 && <div><p className="text-purple-600">OT ঘণ্টা</p><p className="font-bold text-purple-700">{viewing.overtimeHours}</p></div>}
                </div>
                <p className="text-xs text-green-600 mt-2 text-center">
                  Gross = ৳{Number(viewing.basicSalary || 0).toLocaleString()} ÷ {new Date(viewing.year, viewing.month, 0).getDate()} × {viewing.presentDays} দিন
                </p>
              </div>
            )}

            {/* Earnings */}
            <div className="space-y-1 text-sm">
              <p className="font-bold text-gray-600 text-xs uppercase tracking-wide mb-1">আয়</p>
              {[
                { label: 'মূল বেতন', value: viewing.basicSalary },
                { label: 'বাড়ি ভাড়া ভাতা', value: viewing.houseRent, skip: !viewing.houseRent },
                { label: 'চিকিৎসা ভাতা', value: viewing.medicalAllowance, skip: !viewing.medicalAllowance },
                { label: 'যাতায়াত ভাতা', value: viewing.transportAllowance, skip: !viewing.transportAllowance },
                { label: `ওভারটাইম (${viewing.overtimeHours}ঘণ্টা × ${fmt(viewing.overtimeRate)}/ঘণ্টা)`, value: viewing.overtimeAmount, skip: !viewing.overtimeAmount },
                { label: 'ঈদ বোনাস', value: viewing.eidBonus, skip: !viewing.eidBonus },
                { label: 'অন্যান্য ভাতা', value: viewing.allowances, skip: !viewing.allowances },
              ].filter((r: any) => !r.skip).map(r => (
                <div key={r.label} className="flex justify-between py-1.5 border-b border-gray-50">
                  <span className="text-gray-600">{r.label}</span>
                  <span className="font-medium text-green-600">{fmt(r.value)}</span>
                </div>
              ))}
              <div className="flex justify-between py-1.5 bg-green-50 px-2 rounded font-bold">
                <span className="text-green-800">Gross বেতন</span>
                <span className="text-green-700">{fmt(viewing.grossSalary)}</span>
              </div>
            </div>

            {/* Deductions */}
            <div className="space-y-1 text-sm">
              <p className="font-bold text-gray-600 text-xs uppercase tracking-wide mb-1">কর্তন</p>
              {[
                { label: 'খাবার খরচ', value: viewing.mealDeduction, skip: !viewing.mealDeduction },
                { label: 'Loan কিস্তি', value: viewing.loanDeduction, skip: !viewing.loanDeduction },
                { label: 'Advance কর্তন', value: viewing.advanceDeduction, skip: !viewing.advanceDeduction },
                { label: 'অন্যান্য কর্তন', value: viewing.deductions, skip: !viewing.deductions },
              ].filter((r: any) => !r.skip).map(r => (
                <div key={r.label} className="flex justify-between py-1.5 border-b border-gray-50">
                  <span className="text-gray-600">{r.label}</span>
                  <span className="font-medium text-red-500">-{fmt(r.value)}</span>
                </div>
              ))}
              <div className="flex justify-between py-1.5 bg-red-50 px-2 rounded font-bold">
                <span className="text-red-800">মোট কর্তন</span>
                <span className="text-red-600">-{fmt(viewing.totalDeductions)}</span>
              </div>
            </div>

            {/* Net */}
            <div className="flex justify-between items-center bg-red-600 text-white rounded-xl px-4 py-3">
              <span className="font-bold text-lg">নেট বেতন</span>
              <span className="font-bold text-2xl">{fmt(viewing.netSalary)}</span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-gray-400 text-xs">Status</p>
                <span className={`inline-flex mt-1 px-2 py-0.5 rounded-full text-xs font-semibold ${viewing.status === 'Paid' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                  {viewing.status === 'Paid' ? 'পরিশোধিত' : 'Draft'}
                </span>
              </div>
              {viewing.paidDate && (
                <div><p className="text-gray-400 text-xs">পরিশোধের তারিখ</p><p className="font-medium">{fmtDate(viewing.paidDate)}</p></div>
              )}
              {viewing.notes && (
                <div className="col-span-2"><p className="text-gray-400 text-xs">নোট</p><p className="font-medium">{viewing.notes}</p></div>
              )}
            </div>

            {/* Print / Edit / Delete actions */}
            <div className="flex gap-2 pt-2 border-t border-gray-100">
              <button
                onClick={() => printPayslip(viewing)}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm font-medium">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" /></svg>
                Print / PDF
              </button>
              <button
                onClick={() => { setViewModal(false); openEdit(viewing); }}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2 border border-red-500 text-red-600 rounded-lg hover:bg-red-50 text-sm font-medium">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                সম্পাদনা
              </button>
              <button
                onClick={() => { setViewModal(false); setDeleteId(viewing.id); }}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2 border border-red-400 text-red-600 rounded-lg hover:bg-red-50 text-sm font-medium">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                মুছুন
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Bulk Generate Modal */}
      <Modal isOpen={bulkModal} onClose={() => setBulkModal(false)} title="Bulk Generate Payslips" size="sm">
        <form onSubmit={handleBulkGenerate} className="space-y-4">
          <p className="text-sm text-gray-500">
            সব active কর্মীর জন্য একসাথে payslip তৈরি করুন।
            উপস্থিতি রেকর্ড থেকে স্বয়ংক্রিয়ভাবে হিসাব হবে।
          </p>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">মাস</label>
              <select value={bulkForm.month} onChange={e => setBulkForm({ ...bulkForm, month: Number(e.target.value) })}
                className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                {MONTHS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">বছর</label>
              <select value={bulkForm.year} onChange={e => setBulkForm({ ...bulkForm, year: Number(e.target.value) })}
                className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                {YEARS.map(y => <option key={y}>{y}</option>)}
              </select>
            </div>
          </div>
          {bulkResult && (
            <div className={`px-4 py-3 rounded-lg text-sm ${bulkResult.includes('Error') ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'}`}>
              {bulkResult}
            </div>
          )}
          <div className="flex gap-3 justify-end">
            <button type="button" onClick={() => setBulkModal(false)} className="px-4 py-2 text-sm border rounded-lg hover:bg-gray-50">বাতিল</button>
            <button type="submit" disabled={bulkSaving} className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50">
              {bulkSaving ? 'তৈরি হচ্ছে…' : 'Generate করুন'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog isOpen={deleteId !== null} onClose={() => setDeleteId(null)}
        onConfirm={() => deleteId && api.delete(`/payslips/${deleteId}`).then(() => { setDeleteId(null); load(); })}
        title="Payslip মুছুন" message="এই payslip মুছে ফেলবেন?" />
    </div>
  );
}
