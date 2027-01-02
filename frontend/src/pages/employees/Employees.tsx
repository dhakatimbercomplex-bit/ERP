import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PlusCircle } from 'lucide-react';
import api, { API_BASE_URL } from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';

const DEPARTMENTS  = ['Management', 'Production', 'Sales', 'Accounts', 'Delivery', 'Store', 'Other'];
const DESIGNATIONS = [
  'Manager',
  'Web Developer',
  'Marketing',
  'Accountant',
  'Salesman',
  'Mistri',
  'Polish Mistri',
  'Lacquer Mistri',
  'Helper',
  'Driver',
  'Guard',
  'Other',
  'Cook',
];

// Designation sort order
const DESIG_ORDER: Record<string, number> = Object.fromEntries(DESIGNATIONS.map((d, i) => [d, i]));
const MONTHS = [
  { value: 1, label: 'January' }, { value: 2, label: 'February' }, { value: 3, label: 'March' },
  { value: 4, label: 'April' }, { value: 5, label: 'May' }, { value: 6, label: 'June' },
  { value: 7, label: 'July' }, { value: 8, label: 'August' }, { value: 9, label: 'September' },
  { value: 10, label: 'October' }, { value: 11, label: 'November' }, { value: 12, label: 'December' },
];
const currentYear  = new Date().getFullYear();
const currentMonth = new Date().getMonth() + 1;
const YEARS = Array.from({ length: 5 }, (_, i) => currentYear - i);

const emptyEmp = { name: '', email: '', phone: '', address: '', designation: '', department: '', joiningDate: '', basicSalary: '', houseRent: '', medicalAllowance: '', transportAllowance: '', dailyMealCost: '', overtimeRatePerHour: '' };
const emptyPayForm = (emp?: any) => ({
  month: currentMonth, year: currentYear,
  basicSalary: emp?.basicSalary || '', allowances: '0', deductions: '0',
  notes: '', status: 'Draft', paidDate: '',
});

const fmt     = (n: number) => '৳' + Number(n).toLocaleString('en-BD', { minimumFractionDigits: 2 });
const fmtDate = (d: string) => d ? new Date(d).toLocaleDateString('en-BD') : '-';
const monthName = (m: number) => MONTHS.find(x => x.value === m)?.label || m;

const Employees: React.FC = () => {
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading,   setLoading]   = useState(true);
  const [modal,     setModal]     = useState(false);
  const [viewModal, setViewModal] = useState(false);
  const [viewing,   setViewing]   = useState<any>(null);
  const [editing,   setEditing]   = useState<any>(null);
  const [form,      setForm]      = useState<any>(emptyEmp);
  const [deleteId,  setDeleteId]  = useState<number | null>(null);
  const [deleteInfo, setDeleteInfo] = useState<{ id: number; name: string; totalUsage: number; usage: Record<string, number> } | null>(null);
  const [forceDeleting, setForceDeleting] = useState(false);
  const [saving,    setSaving]    = useState(false);
  const [search,       setSearch]       = useState('');
  const [filterDept,   setFilterDept]   = useState('');
  const [filterDesig,  setFilterDesig]  = useState('');
  const [searchParams, setSearchParams] = useSearchParams();

  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [lightbox,    setLightbox]    = useState<string | null>(null);
  const attachInputRef = useRef<HTMLInputElement>(null);
  const [payslips,      setPayslips]      = useState<any[]>([]);
  const [empPayments,   setEmpPayments]   = useState<any[]>([]);
  const [payLoading,    setPayLoading]    = useState(false);
  const [payForm,       setPayForm]       = useState<any>(emptyPayForm());
  const [payFormOpen,   setPayFormOpen]   = useState(false);
  const [editPayslip,   setEditPayslip]   = useState<any>(null);
  const [payRollEmp,    setPayRollEmp]    = useState<any>(null);
  const [paySaving,     setPaySaving]     = useState(false);
  const [deletePayId,   setDeletePayId]   = useState<number | null>(null);
  const [payTab,        setPayTab]        = useState<'payslips'|'history'>('payslips');

  // Employee details modal (attendance + salary + advance/loan)
  const [detailsEmp,    setDetailsEmp]    = useState<any>(null);
  const [detailsLoading,setDetailsLoading]= useState(false);
  const [attSummary,    setAttSummary]    = useState<any>(null);
  const [empLoans,      setEmpLoans]      = useState<any[]>([]);

  // Advance payment
  const [advModal,     setAdvModal]     = useState<any>(null);
  const [advAmount,    setAdvAmount]    = useState('');
  const [advDate,      setAdvDate]      = useState(new Date().toISOString().split('T')[0]);
  const [advBank,      setAdvBank]      = useState('');
  const [advSaving,    setAdvSaving]    = useState(false);
  const [bankAccounts, setBankAccounts] = useState<any[]>([]);

  // Inline cell editing state
  const [inlineCell, setInlineCell] = useState<{ empId: number; field: string } | null>(null);
  const [inlineValue, setInlineValue] = useState<string>('');

  const startInline = (emp: any, field: string) => {
    setInlineCell({ empId: emp.id, field });
    setInlineValue(emp[field] != null ? String(emp[field]).split('T')[0] : '');
  };

  const cancelInline = () => { setInlineCell(null); setInlineValue(''); };

  const saveInline = async (emp: any, field: string, value: string) => {
    try {
      let payload: any = {};
      if (field === 'basicSalary') payload = { basicSalary: Number(value) || 0 };
      else if (field === 'joiningDate') payload = { joiningDate: value || null };
      else if (field === 'isActive') payload = { isActive: value === 'true' };
      else payload = { [field]: value };
      await api.put(`/employees/${emp.id}`, payload);
      setEmployees(prev => prev.map(e => e.id === emp.id ? { ...e, [field]: field === 'basicSalary' ? (Number(value) || 0) : (field === 'joiningDate' ? (value || null) : (field === 'isActive' ? value === 'true' : value)) } : e));
    } catch (err: any) {
      alert(err.response?.data?.message || 'Save failed');
    } finally {
      cancelInline();
    }
  };

  useEffect(() => {
    api.get('/bank-accounts').then(r => {
      setBankAccounts(r.data || []);
      setAdvBank((r.data || [])[0]?.id?.toString() || '');
    }).catch(() => {});
  }, []);

  const openAdvance = (emp: any) => {
    setAdvModal(emp);
    setAdvAmount('');
    setAdvDate(new Date().toISOString().split('T')[0]);
  };

  const handleAdvanceSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdvSaving(true);
    try {
      await api.post('/loans', {
        type: 'given',
        partyName: advModal.name,
        partyType: 'Person',
        employeeId: advModal.id,
        principalAmount: Number(advAmount),
        interestRate: 0,
        weeklyDeduction: 0,
        startDate: advDate,
        bankAccountId: Number(advBank),
        description: 'Advance payment',
      });
      setAdvModal(null);
      alert(`${advModal.name} কে ৳${Number(advAmount).toLocaleString('en-BD')} advance দেওয়া হয়েছে।`);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Error');
    } finally { setAdvSaving(false); }
  };

  const load = () => {
    api.get('/employees').then(r => setEmployees(r.data)).catch(() => {}).finally(() => setLoading(false));
  };
  useEffect(load, []);

  // Read designation filter from URL params (e.g. /employees?designation=Helper)
  useEffect(() => {
    const desig = searchParams.get('designation');
    if (desig) {
      setFilterDesig(desig);
      setSearchParams({}, { replace: true }); // clean URL after reading
    }
  }, [searchParams]);

  const [salarySummary, setSalarySummary] = useState<Map<number, {
    totalPresent: number; overtime: number; weeklyTk: number; payable: number;
    remainingLoan: number; absenceCount: number; advanceGiven: number; dueSalary: number;
  }>>(new Map());

  useEffect(() => {
    api.get('/payslips/salary-summary').then(r => {
      const map = new Map<number, {
        totalPresent: number; overtime: number; weeklyTk: number; payable: number;
        remainingLoan: number; absenceCount: number; advanceGiven: number; dueSalary: number;
      }>();
      (r.data || []).forEach((row: any) => map.set(row.employeeId, {
        totalPresent:  row.totalPresent   || 0,
        overtime:      row.overtime       || 0,
        weeklyTk:      row.weeklyTk       || 0,
        payable:       row.payable        || 0,
        remainingLoan: row.remainingLoan  || 0,
        absenceCount:  row.absenceCount   || 0,
        advanceGiven:  row.advanceGiven   || 0,
        dueSalary:     row.dueSalary      || 0,
      }));
      setSalarySummary(map);
    }).catch(() => {});
  }, []);

  // Load payslips + payment history for the selected employee
  const loadPayslips = useCallback(async (empId: number) => {
    setPayLoading(true);
    try {
      const [psRes, pmRes] = await Promise.all([
        api.get('/payslips', { params: { employeeId: empId } }),
        api.get('/payments', { params: { employeeId: empId } }),
      ]);
      setPayslips(psRes.data);
      // Filter only payments for this employee
      const allPayments: any[] = pmRes.data || [];
      setEmpPayments(allPayments.filter((p: any) => p.employeeId === empId));
    } finally { setPayLoading(false); }
  }, []);

  const openPayroll = (emp: any) => {
    setPayRollEmp(emp);
    setPayFormOpen(false);
    setEditPayslip(null);
    setPayForm(emptyPayForm(emp));
    setPayTab('payslips');
    loadPayslips(emp.id);
  };

  const openPayEdit = (ps: any) => {
    setEditPayslip(ps);
    setPayForm({
      month: ps.month, year: ps.year,
      basicSalary: ps.basicSalary, allowances: ps.allowances,
      deductions: ps.deductions, notes: ps.notes || '',
      status: ps.status, paidDate: ps.paidDate ? ps.paidDate.split('T')[0] : '',
    });
    setPayFormOpen(true);
  };

  const handlePaySave = async (e: React.FormEvent) => {
    e.preventDefault(); setPaySaving(true);
    try {
      if (editPayslip) {
        await api.put(`/payslips/${editPayslip.id}`, payForm);
      } else {
        await api.post('/payslips', { ...payForm, employeeId: payRollEmp.id });
      }
      setPayFormOpen(false);
      setEditPayslip(null);
      setPayForm(emptyPayForm(payRollEmp));
      await loadPayslips(payRollEmp.id);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Error saving payslip');
    } finally { setPaySaving(false); }
  };

  const handlePayDelete = async () => {
    if (!deletePayId) return;
    await api.delete(`/payslips/${deletePayId}`);
    setDeletePayId(null);
    if (payRollEmp) loadPayslips(payRollEmp.id);
  };

  const netSalary = (Number(payForm.basicSalary) || 0) + (Number(payForm.allowances) || 0) - (Number(payForm.deductions) || 0);
  const totalPaid = payslips.filter(p => p.status === 'Paid').reduce((s, p) => s + p.netSalary, 0);

  // ── Employee CRUD ──────────────────────────────────────────
  const openEdit = (e: any) => {
    setEditing(e);
    setForm({
      name: e.name, email: e.email || '', phone: e.phone || '', address: e.address || '',
      designation: e.designation || '', department: e.department || '',
      joiningDate: e.joiningDate ? e.joiningDate.split('T')[0] : '',
      basicSalary:         e.basicSalary,
      houseRent:           e.houseRent           || '',
      medicalAllowance:    e.medicalAllowance     || '',
      transportAllowance:  e.transportAllowance   || '',
      dailyMealCost:       e.dailyMealCost        || '',
      overtimeRatePerHour: e.overtimeRatePerHour  || '',
    });
    setModal(true);
  };

  const openView = async (e: any) => {
    const full = await api.get(`/employees/${e.id}`);
    setViewing(full.data);
    setViewModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true);
    try {
      if (editing) await api.put(`/employees/${editing.id}`, form);
      else         await api.post('/employees', form);
      setModal(false); load();
    } catch (err: any) { alert(err.response?.data?.message || 'Error'); }
    finally { setSaving(false); }
  };

  const handleAttachmentUpload = async (file: File) => {
    if (!viewing) return;
    setUploadingAttachment(true);
    try {
      const fd = new FormData();
      fd.append('attachment', file);
      const res = await api.post(`/employees/${viewing.id}/attachment`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setViewing((prev: any) => ({ ...prev, attachmentName: res.data.attachmentName, attachmentPath: res.data.attachmentPath }));
      load();
    } catch (e: any) {
      alert(e.response?.data?.message || 'Upload failed');
    } finally { setUploadingAttachment(false); }
  };

  const handleAttachmentDelete = async () => {
    if (!viewing || !window.confirm('Attachment মুছে ফেলবেন?')) return;
    await api.delete(`/employees/${viewing.id}/attachment`);
    setViewing((prev: any) => ({ ...prev, attachmentName: null, attachmentPath: null }));
    load();
  };

  const filtered = employees
    .filter(e =>
      (e.name.toLowerCase().includes(search.toLowerCase()) || e.code?.includes(search) || e.phone?.includes(search)) &&
      (filterDept  === '' || e.department  === filterDept) &&
      (filterDesig === '' || e.designation === filterDesig)
    )
    .sort((a, b) => {
      const ao = DESIG_ORDER[a.designation] ?? 999;
      const bo = DESIG_ORDER[b.designation] ?? 999;
      if (ao !== bo) return ao - bo;
      // Same designation → sort by salary descending
      return (b.basicSalary || 0) - (a.basicSalary || 0);
    });
  const totalSalary = employees.filter(e => e.isActive).reduce((s, e) => s + e.basicSalary, 0);
  const filteredTotalSalary = filtered.reduce((s, e) => s + (e.basicSalary || 0), 0);

  if (loading) return (
    <div className="flex justify-center items-center h-64">
      <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-red-600" />
    </div>
  );

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Employees</h1>
        <button onClick={() => { setEditing(null); setForm(emptyEmp); setModal(true); }}
          className="flex items-center gap-2 bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 text-sm font-medium">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          New Employee
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[
          { label: 'Total Employees', value: employees.length,                        sub: 'All staff',          color: 'bg-red-50 text-red-700'   },
          { label: 'Active',          value: employees.filter(e => e.isActive).length, sub: 'Currently working',  color: 'bg-green-50 text-green-700'  },
          { label: 'Inactive',        value: employees.filter(e => !e.isActive).length,sub: 'Not working',        color: 'bg-red-50 text-red-700'     },
          { label: 'Monthly Salary',  value: fmt(totalSalary),                         sub: 'Active employees',   color: 'bg-purple-50 text-purple-700' },
        ].map(card => (
          <div key={card.label} className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
            <div className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium mb-2 ${card.color}`}>{card.label}</div>
            <p className="text-2xl font-bold text-gray-800">{card.value}</p>
            <p className="text-xs text-gray-400 mt-0.5">{card.sub}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-4">
        <input placeholder="Search by name, code or phone..." value={search} onChange={e => setSearch(e.target.value)}
          className="flex-1 min-w-[200px] max-w-sm px-4 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
        <select value={filterDesig} onChange={e => setFilterDesig(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
          <option value="">সব পদ</option>
          {DESIGNATIONS.map(d => <option key={d}>{d}</option>)}
        </select>
        <select value={filterDept} onChange={e => setFilterDept(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
          <option value="">All Departments</option>
          {DEPARTMENTS.map(d => <option key={d}>{d}</option>)}
        </select>
        {(filterDesig || filterDept || search) && (
          <button onClick={() => { setFilterDesig(''); setFilterDept(''); setSearch(''); }}
            className="px-3 py-2 text-xs text-red-600 border border-red-200 rounded-lg hover:bg-red-50">
            ✕ Clear
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              {['Code','Name','Designation','Department','Phone','Joining Date','Basic Salary','Status','Actions','Total Hajira','Overtime','Weekly TK','Payable Salary','Remaining Loan','Absence','Advance Given','Due'].map(h => (
                <th key={h} className="text-left px-4 py-3 font-semibold text-gray-600 whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {filtered.length === 0 ? (
              <tr><td colSpan={17} className="text-center py-12 text-gray-400">No employees found.</td></tr>
            ) : filtered.map(emp => {
              const isEdit = (field: string) => !!inlineCell && inlineCell.empId === emp.id && inlineCell.field === field;
              return (
              <tr key={emp.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-medium text-gray-500">{emp.code}</td>
                {/* Name (click to edit) */}
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full bg-red-100 text-red-700 flex items-center justify-center text-xs font-bold flex-shrink-0">
                      {(isEdit('name') ? inlineValue : emp.name).charAt(0).toUpperCase()}
                    </div>
                    {isEdit('name') ? (
                      <input autoFocus value={inlineValue} onChange={e => setInlineValue(e.target.value)}
                        onBlur={() => saveInline(emp, 'name', inlineValue)}
                        onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') cancelInline(); }}
                        className="border border-red-400 rounded px-1 py-0.5 text-sm w-28" />
                    ) : (
                      <span className="font-medium text-gray-800 cursor-pointer hover:underline" onClick={() => startInline(emp, 'name')}>{emp.name}</span>
                    )}
                  </div>
                </td>
                {/* Designation */}
                <td className="px-4 py-3 text-gray-600">
                  {isEdit('designation') ? (
                    <select autoFocus value={inlineValue} onChange={e => setInlineValue(e.target.value)}
                      onBlur={() => saveInline(emp, 'designation', inlineValue)}
                      onKeyDown={e => { if (e.key === 'Escape') cancelInline(); }}
                      className="border border-red-400 rounded px-1 py-0.5 text-sm">
                      {DESIGNATIONS.map(d => <option key={d}>{d}</option>)}
                    </select>
                  ) : (
                    <span className="cursor-pointer hover:underline" onClick={() => startInline(emp, 'designation')}>{emp.designation || '-'}</span>
                  )}
                </td>
                {/* Department */}
                <td className="px-4 py-3 text-gray-600">
                  {isEdit('department') ? (
                    <select autoFocus value={inlineValue} onChange={e => setInlineValue(e.target.value)}
                      onBlur={() => saveInline(emp, 'department', inlineValue)}
                      onKeyDown={e => { if (e.key === 'Escape') cancelInline(); }}
                      className="border border-red-400 rounded px-1 py-0.5 text-sm">
                      {DEPARTMENTS.map(d => <option key={d}>{d}</option>)}
                    </select>
                  ) : (
                    <span className="cursor-pointer hover:underline" onClick={() => startInline(emp, 'department')}>{emp.department || '-'}</span>
                  )}
                </td>
                {/* Phone */}
                <td className="px-4 py-3 text-gray-600">
                  {isEdit('phone') ? (
                    <input autoFocus value={inlineValue} onChange={e => setInlineValue(e.target.value)}
                      onBlur={() => saveInline(emp, 'phone', inlineValue)}
                      onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') cancelInline(); }}
                      className="border border-red-400 rounded px-1 py-0.5 text-sm w-24" />
                  ) : (
                    <span className="cursor-pointer hover:underline" onClick={() => startInline(emp, 'phone')}>{emp.phone || '-'}</span>
                  )}
                </td>
                {/* Joining Date */}
                <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                  {isEdit('joiningDate') ? (
                    <input type="date" autoFocus value={inlineValue} onChange={e => setInlineValue(e.target.value)}
                      onBlur={() => saveInline(emp, 'joiningDate', inlineValue)}
                      onKeyDown={e => { if (e.key === 'Escape') cancelInline(); }}
                      className="border border-red-400 rounded px-1 py-0.5 text-sm" />
                  ) : (
                    <span className="cursor-pointer hover:underline" onClick={() => startInline(emp, 'joiningDate')}>{fmtDate(emp.joiningDate)}</span>
                  )}
                </td>
                {/* Basic Salary */}
                <td className="px-4 py-3 font-semibold text-gray-800">
                  {isEdit('basicSalary') ? (
                    <input type="number" autoFocus value={inlineValue} onChange={e => setInlineValue(e.target.value)}
                      onBlur={() => saveInline(emp, 'basicSalary', inlineValue)}
                      onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') cancelInline(); }}
                      className="border border-red-400 rounded px-1 py-0.5 text-sm w-20" />
                  ) : (
                    <span className="cursor-pointer hover:underline" onClick={() => startInline(emp, 'basicSalary')}>{fmt(emp.basicSalary)}</span>
                  )}
                </td>
                {/* Status toggle */}
                <td className="px-4 py-3">
                  {isEdit('isActive') ? (
                    <select autoFocus value={inlineValue} onChange={e => setInlineValue(e.target.value)}
                      onBlur={() => saveInline(emp, 'isActive', inlineValue)}
                      onKeyDown={e => { if (e.key === 'Escape') cancelInline(); }}
                      className="border border-red-400 rounded px-1 py-0.5 text-sm">
                      <option value="true">Active</option>
                      <option value="false">Inactive</option>
                    </select>
                  ) : (
                    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium cursor-pointer hover:opacity-80 ${emp.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}
                      onClick={() => startInline(emp, 'isActive')}>
                      {emp.isActive ? 'Active' : 'Inactive'}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    {/* 💸 Advance Button */}
                    <button onClick={() => openAdvance(emp)} title="Give Advance"
                      className="px-2 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded text-xs font-semibold flex items-center gap-1 shadow-sm whitespace-nowrap">
                      <span>+ Advance</span>
                    </button>
                    {/* View */}
                    <button onClick={() => openView(emp)} title="View" className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                    </button>
                    {/* Edit */}
                    <button onClick={() => openEdit(emp)} title="Edit" className="p-1.5 rounded hover:bg-green-50 text-gray-400 hover:text-green-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                    </button>
                    {/* 💰 Payroll */}
                    <button onClick={() => openPayroll(emp)} title="Payroll / Payslips"
                      className="p-1.5 rounded hover:bg-purple-50 text-gray-400 hover:text-purple-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    </button>
                    {/* 📎 Attachment */}
                    <button
                      title={emp.attachmentPath ? 'Attachment আছে' : 'Image Attach করুন'}
                      onClick={async () => {
                        const full = await api.get(`/employees/${emp.id}`);
                        setViewing(full.data);
                        setViewModal(true);
                        setTimeout(() => attachInputRef.current?.click(), 400);
                      }}
                      className={`p-1.5 rounded hover:bg-orange-50 ${emp.attachmentPath ? 'text-orange-500' : 'text-gray-400 hover:text-orange-500'}`}>
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                      </svg>
                    </button>
                    {/* Delete */}
                    <button onClick={() => setDeleteId(emp.id)} title="Delete" className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                    </button>
                  </div>
                </td>
                {(() => {
                  const ss = salarySummary.get(emp.id) || {
                    totalPresent: 0, overtime: 0, weeklyTk: 0, payable: 0,
                    remainingLoan: 0, absenceCount: 0, advanceGiven: 0, dueSalary: 0,
                  };
                  return (
                    <>
                      <td className="px-4 py-3 text-gray-700 text-center">{ss.totalPresent}</td>
                      <td className="px-4 py-3 text-gray-700 text-center">{ss.overtime}h</td>
                      <td className="px-4 py-3 text-gray-700 text-center">{ss.weeklyTk > 0 ? fmt(ss.weeklyTk) : '-'}</td>
                      <td className="px-4 py-3 font-semibold text-gray-800 text-center">{ss.payable > 0 ? fmt(ss.payable) : '-'}</td>
                      <td className={`px-4 py-3 text-center ${ss.remainingLoan > 0 ? 'text-red-600 font-semibold' : 'text-gray-400'}`}>
                        {ss.remainingLoan > 0 ? fmt(ss.remainingLoan) : '—'}
                      </td>
                      <td className={`px-4 py-3 text-center ${ss.absenceCount > 0 ? 'text-orange-600' : 'text-gray-400'}`}>
                        {ss.absenceCount}
                      </td>
                      <td className="px-4 py-3 text-gray-700 text-center">{ss.advanceGiven > 0 ? fmt(ss.advanceGiven) : '-'}</td>
                      <td className="px-4 py-3 text-blue-700 text-center">{ss.dueSalary > 0 ? fmt(ss.dueSalary) : '-'}</td>
                    </>
                  );
                })()}
              </tr>
              );
            })}
          </tbody>
          {filtered.length > 0 && (
            <tfoot className="bg-red-50 border-t-2 border-red-200">
              <tr>
                <td colSpan={6} className="px-4 py-3 text-sm font-bold text-red-700">
                  মোট ({filtered.length} জন কর্মচারী)
                </td>
                <td className="px-4 py-3 text-base font-bold text-red-700">{fmt(filteredTotalSalary)}</td>
                <td colSpan={10} />
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* ── Payroll Modal ────────────────────────────────────── */}
      <Modal
        isOpen={payRollEmp !== null}
        onClose={() => { setPayRollEmp(null); setPayFormOpen(false); }}
        title={`Payroll — ${payRollEmp?.name}`}
        size="xl"
        headerExtra={
          payTab === 'payslips' && !payFormOpen ? (
            <button
              onClick={() => { setEditPayslip(null); setPayForm(emptyPayForm(payRollEmp)); setPayFormOpen(true); }}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-purple-600 hover:bg-purple-700 text-white rounded-lg"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
              New Payslip
            </button>
          ) : undefined
        }
      >
        {payRollEmp && (
          <div className="space-y-4">
            {/* Employee summary */}
            <div className="flex items-center gap-3 bg-purple-50 rounded-xl p-3">

              <div className="w-10 h-10 rounded-full bg-purple-200 text-purple-700 flex items-center justify-center font-bold text-sm">
                {payRollEmp.name.charAt(0).toUpperCase()}
              </div>
              <div className="flex-1">
                <p className="font-semibold text-gray-800">{payRollEmp.name}</p>
                <p className="text-xs text-gray-500">{payRollEmp.designation} {payRollEmp.department ? `• ${payRollEmp.department}` : ''} • Basic: <strong>{fmt(payRollEmp.basicSalary)}</strong></p>
              </div>
              <div className="text-right text-sm space-y-0.5">
                <div>
                  <p className="text-xs text-gray-400">Payslip Total</p>
                  <p className="font-bold text-green-600">{fmt(totalPaid)}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-400">Bank Payments</p>
                  <p className="font-bold text-red-600">{fmt(empPayments.reduce((s,p)=>s+p.amount,0))}</p>
                </div>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-gray-200">
              <button
                onClick={() => { setPayTab('payslips'); setPayFormOpen(false); }}
                className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${payTab === 'payslips' ? 'border-purple-600 text-purple-700' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
              >
                📋 Payslips ({payslips.length})
              </button>
              <button
                onClick={() => { setPayTab('history'); setPayFormOpen(false); }}
                className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${payTab === 'history' ? 'border-red-600 text-red-700' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
              >
                💳 Payment History ({empPayments.length})
              </button>
            </div>

            {/* ── Payment History Tab ──────────────────────── */}
            {payTab === 'history' && (
              payLoading ? (
                <div className="flex justify-center py-8">
                  <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-red-600" />
                </div>
              ) : empPayments.length === 0 ? (
                <div className="text-center py-10 text-gray-400 text-sm">
                  No payments yet. Go to <strong>Payments</strong> page → select this employee.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b border-gray-200">
                      <tr>
                        {['Payment #','Date','Bank Account','Payslip','Amount','Description'].map(h=>(
                          <th key={h} className="px-3 py-2 text-left text-xs font-semibold text-gray-500 whitespace-nowrap">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {empPayments.map((pm: any) => (
                        <tr key={pm.id} className="hover:bg-gray-50">
                          <td className="px-3 py-2 font-medium text-red-600">{pm.paymentNumber}</td>
                          <td className="px-3 py-2 text-gray-600 whitespace-nowrap">{fmtDate(pm.date)}</td>
                          <td className="px-3 py-2 text-gray-600">{pm.bankAccount?.name || '-'}</td>
                          <td className="px-3 py-2">
                            {pm.payslip
                              ? <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-700">{pm.payslip.payslipNumber} — {monthName(pm.payslip.month)} {pm.payslip.year}</span>
                              : <span className="text-gray-300 text-xs">Not linked</span>}
                          </td>
                          <td className="px-3 py-2 font-bold text-red-700">{fmt(pm.amount)}</td>
                          <td className="px-3 py-2 text-gray-500">{pm.description || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-red-50 border-t border-gray-200">
                      <tr>
                        <td colSpan={4} className="px-3 py-2 text-xs font-semibold text-red-700">Total Paid</td>
                        <td className="px-3 py-2 font-bold text-red-700">{fmt(empPayments.reduce((s,p)=>s+p.amount,0))}</td>
                        <td />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )
            )}

            {/* ── Payslips Tab ─────────────────────────────── */}
            {payTab === 'payslips' && <>

            {/* New / Edit Payslip Form */}
            {payFormOpen && (
              <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
                <h4 className="text-sm font-semibold text-gray-700 mb-3">
                  {editPayslip ? `Edit Payslip — ${monthName(editPayslip.month)} ${editPayslip.year}` : 'New Payslip'}
                </h4>
                <form onSubmit={handlePaySave} className="space-y-3">
                  {!editPayslip && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-gray-600 mb-1">Month</label>
                        <select value={payForm.month} onChange={e => setPayForm({ ...payForm, month: Number(e.target.value) })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-purple-500">
                          {MONTHS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-600 mb-1">Year</label>
                        <select value={payForm.year} onChange={e => setPayForm({ ...payForm, year: Number(e.target.value) })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-purple-500">
                          {YEARS.map(y => <option key={y}>{y}</option>)}
                        </select>
                      </div>
                    </div>
                  )}
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Basic Salary (৳)</label>
                      <input type="number" step="0.01" min="0" value={payForm.basicSalary}
                        onChange={e => setPayForm({ ...payForm, basicSalary: e.target.value })} required
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-purple-500" />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Allowances (৳)</label>
                      <input type="number" step="0.01" min="0" value={payForm.allowances}
                        onChange={e => setPayForm({ ...payForm, allowances: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-purple-500" />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Deductions (৳)</label>
                      <input type="number" step="0.01" min="0" value={payForm.deductions}
                        onChange={e => setPayForm({ ...payForm, deductions: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-purple-500" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Status</label>
                      <select value={payForm.status} onChange={e => setPayForm({ ...payForm, status: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-purple-500">
                        <option>Draft</option><option>Paid</option>
                      </select>
                    </div>
                    {payForm.status === 'Paid' && (
                      <div>
                        <label className="block text-xs font-medium text-gray-600 mb-1">Paid Date</label>
                        <input type="date" value={payForm.paidDate} onChange={e => setPayForm({ ...payForm, paidDate: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-purple-500" />
                      </div>
                    )}
                  </div>

                  {/* Net preview */}
                  <div className="bg-white border border-gray-200 rounded-lg px-4 py-2 flex items-center justify-between text-sm">
                    <span className="text-gray-500">Net Salary Preview:</span>
                    <span className="font-bold text-purple-700 text-base">{fmt(netSalary)}</span>
                  </div>

                  <div className="flex gap-2 justify-end">
                    <button type="button" onClick={() => { setPayFormOpen(false); setEditPayslip(null); }}
                      className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
                    <button type="submit" disabled={paySaving}
                      className="px-4 py-1.5 text-sm bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50">
                      {paySaving ? 'Saving...' : editPayslip ? 'Update' : 'Create Payslip'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Payslips list */}
            {payLoading ? (
              <div className="flex justify-center py-8">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-purple-600" />
              </div>
            ) : payslips.length === 0 ? (
              <div className="text-center py-8 text-gray-400 text-sm">
                No payslips yet. Click <strong>New Payslip</strong> to add one.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      {['Payslip #','Month/Year','Basic','Allowance','Deduction','Net Salary','Paid via Bank','Balance','Status','Paid Date',''].map(h => (
                        <th key={h} className="px-3 py-2 text-left text-xs font-semibold text-gray-500 whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {payslips.map(ps => {
                      const paidViaBank = ps.paidViaBank || 0;
                      const balance     = ps.balance ?? ps.netSalary;
                      return (
                      <tr key={ps.id} className="hover:bg-gray-50">
                        <td className="px-3 py-2 font-medium text-purple-600">{ps.payslipNumber}</td>
                        <td className="px-3 py-2 text-gray-700 whitespace-nowrap">{monthName(ps.month)} {ps.year}</td>
                        <td className="px-3 py-2 text-gray-600">{fmt(ps.basicSalary)}</td>
                        <td className="px-3 py-2 text-green-600">+{fmt(ps.allowances)}</td>
                        <td className="px-3 py-2 text-red-500">-{fmt(ps.deductions)}</td>
                        <td className="px-3 py-2 font-bold text-gray-800">{fmt(ps.netSalary)}</td>
                        {/* Paid via Bank */}
                        <td className="px-3 py-2">
                          {paidViaBank > 0
                            ? <span className="font-semibold text-red-600">-{fmt(paidViaBank)}</span>
                            : <span className="text-gray-300">—</span>}
                        </td>
                        {/* Balance */}
                        <td className="px-3 py-2">
                          <span className={`font-bold ${balance <= 0 ? 'text-green-600' : 'text-orange-500'}`}>
                            {balance <= 0 ? fmt(0) : fmt(balance)}
                          </span>
                        </td>
                        <td className="px-3 py-2">
                          <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${ps.status === 'Paid' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                            {ps.status}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-gray-500 whitespace-nowrap">{fmtDate(ps.paidDate)}</td>
                        <td className="px-3 py-2">
                          <div className="flex gap-1">
                            <button onClick={() => openPayEdit(ps)} title="Edit" className="p-1 rounded hover:bg-red-50 text-gray-400 hover:text-red-600">
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                            </button>
                            <button onClick={() => setDeletePayId(ps.id)} title="Delete" className="p-1 rounded hover:bg-red-50 text-gray-400 hover:text-red-600">
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                            </button>
                          </div>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-purple-50 border-t border-gray-200">
                    <tr>
                      <td colSpan={5} className="px-3 py-2 text-xs font-semibold text-purple-700">Total</td>
                      <td className="px-3 py-2 font-bold text-purple-700">{fmt(payslips.reduce((s,p) => s + p.netSalary, 0))}</td>
                      <td className="px-3 py-2 font-bold text-red-600">{fmt(payslips.reduce((s,p) => s + (p.paidViaBank||0), 0))}</td>
                      <td className="px-3 py-2 font-bold text-orange-500">{fmt(payslips.reduce((s,p) => s + Math.max(0, p.balance ?? p.netSalary), 0))}</td>
                      <td colSpan={3} />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
            </> /* end payslips tab */}
          </div>
        )}
      </Modal>

      {/* ── Create/Edit Employee Modal ───────────────────────── */}
      <Modal isOpen={modal} onClose={() => setModal(false)} title={editing ? 'Edit Employee' : 'New Employee'} size="lg">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Full Name *</label>
              <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
              <input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
              <input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Designation</label>
              <select value={form.designation} onChange={e => setForm({ ...form, designation: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                <option value="">Select...</option>
                {DESIGNATIONS.map(d => <option key={d}>{d}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Department</label>
              <select value={form.department} onChange={e => setForm({ ...form, department: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                <option value="">Select...</option>
                {DEPARTMENTS.map(d => <option key={d}>{d}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Joining Date</label>
              <input type="date" value={form.joiningDate} onChange={e => setForm({ ...form, joiningDate: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">মূল বেতন — Basic Salary (৳) *</label>
              <input type="number" step="0.01" min="0" value={form.basicSalary}
                onChange={e => setForm({ ...form, basicSalary: e.target.value })} required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            {editing && (
              <div className="flex items-center gap-2 pt-2">
                <input type="checkbox" id="isActive" checked={form.isActive ?? true}
                  onChange={e => setForm({ ...form, isActive: e.target.checked })} className="w-4 h-4 text-red-600" />
                <label htmlFor="isActive" className="text-sm font-medium text-gray-700">Active</label>
              </div>
            )}
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
              <input value={form.address} onChange={e => setForm({ ...form, address: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>

            {/* Salary breakdown */}
            <div className="col-span-2 bg-red-50 border border-red-100 rounded-xl p-4 space-y-3">
              <p className="text-xs font-bold text-red-700 uppercase tracking-wide">ভাতা ও কর্তন সেটআপ</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">বাড়ি ভাড়া ভাতা (৳)</label>
                  <input type="number" step="0.01" min="0" value={(form as any).houseRent || ''}
                    onChange={e => setForm({ ...form, houseRent: e.target.value } as any)}
                    className="w-full px-2 py-1.5 border border-red-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-400" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">চিকিৎসা ভাতা (৳)</label>
                  <input type="number" step="0.01" min="0" value={(form as any).medicalAllowance || ''}
                    onChange={e => setForm({ ...form, medicalAllowance: e.target.value } as any)}
                    className="w-full px-2 py-1.5 border border-red-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-400" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">যাতায়াত ভাতা (৳)</label>
                  <input type="number" step="0.01" min="0" value={(form as any).transportAllowance || ''}
                    onChange={e => setForm({ ...form, transportAllowance: e.target.value } as any)}
                    className="w-full px-2 py-1.5 border border-red-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-400" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">দৈনিক খাবার কর্তন (৳)</label>
                  <input type="number" step="0.01" min="0" value={(form as any).dailyMealCost || ''}
                    onChange={e => setForm({ ...form, dailyMealCost: e.target.value } as any)}
                    placeholder="প্রতিদিন"
                    className="w-full px-2 py-1.5 border border-red-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-400" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">OT রেট (৳/ঘণ্টা)</label>
                  <input type="number" step="0.01" min="0" value={(form as any).overtimeRatePerHour || ''}
                    onChange={e => setForm({ ...form, overtimeRatePerHour: e.target.value } as any)}
                    placeholder="প্রতি ঘণ্টা"
                    className="w-full px-2 py-1.5 border border-red-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-400" />
                </div>
              </div>
            </div>
          </div>
          <div className="flex gap-3 justify-end pt-2">
            <button type="button" onClick={() => setModal(false)}
              className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={saving}
              className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50">
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── View Modal ───────────────────────────────────────── */}
      <Modal isOpen={viewModal} onClose={() => setViewModal(false)} title="Employee Details">
        {viewing && (
          <div className="space-y-4">
            <div className="flex items-center gap-4 pb-4 border-b border-gray-100">
              <div className="w-16 h-16 rounded-2xl bg-red-100 text-red-700 flex items-center justify-center text-2xl font-bold">
                {viewing.name.charAt(0).toUpperCase()}
              </div>
              <div>
                <h3 className="text-lg font-bold text-gray-800">{viewing.name}</h3>
                <p className="text-sm text-gray-500">{viewing.designation} {viewing.department ? `• ${viewing.department}` : ''}</p>
                <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium mt-1 ${viewing.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                  {viewing.isActive ? 'Active' : 'Inactive'}
                </span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              {[
                { label: 'Employee Code', value: viewing.code },
                { label: 'Phone',         value: viewing.phone || '-' },
                { label: 'Email',         value: viewing.email || '-' },
                { label: 'Joining Date',  value: fmtDate(viewing.joiningDate) },
                { label: 'Basic Salary',  value: fmt(viewing.basicSalary) },
                { label: 'Address',       value: viewing.address || '-' },
              ].map(item => (
                <div key={item.label}>
                  <p className="text-gray-400 text-xs">{item.label}</p>
                  <p className="font-medium text-gray-800">{item.value}</p>
                </div>
              ))}
            </div>
            <div className="pt-2 border-t border-gray-100">
              <button
                onClick={() => { setViewModal(false); openPayroll(viewing); }}
                className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 text-sm"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
              </button>
              </div>

            {/* Attachment Section */}
            <div className="border-t pt-4">
              <div className="flex items-center justify-between mb-3">
                <p className="text-sm font-semibold text-gray-700">📎 Image / Attachment</p>
                {!viewing?.attachmentPath && (
                  <button
                    onClick={() => attachInputRef.current?.click()}
                    disabled={uploadingAttachment}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50">
                    {uploadingAttachment ? 'Uploading…' : '+ Image যোগ করুন'}
                  </button>
                )}
                <input ref={attachInputRef} type="file" accept="image/*,application/pdf" className="hidden"
                  onChange={e => e.target.files?.[0] && handleAttachmentUpload(e.target.files[0])} />
              </div>

              {viewing?.attachmentPath ? (
                <div className="relative group">
                  {viewing.attachmentPath.match(/\.(jpg|jpeg|png|gif|webp)$/i) ? (
                    <div className="relative">
                      <img
                        src={viewing.attachmentPath}
                        alt={viewing.attachmentName}
                        className="w-full max-h-72 object-contain rounded-xl border border-gray-200 cursor-zoom-in bg-gray-50"
                        onClick={() => setLightbox(viewing.attachmentPath)}
                      />
                      <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={() => window.open(viewing.attachmentPath, '_blank')}
                          className="px-2 py-1 bg-white text-xs text-gray-700 rounded-lg shadow border border-gray-200 hover:bg-gray-50">
                          🔍 বড় দেখুন
                        </button>
                        <button
                          onClick={() => attachInputRef.current?.click()}
                          className="px-2 py-1 bg-white text-xs text-red-600 rounded-lg shadow border border-gray-200 hover:bg-red-50">
                          🔄 Change
                        </button>
                        <button
                          onClick={handleAttachmentDelete}
                          className="px-2 py-1 bg-white text-xs text-red-500 rounded-lg shadow border border-gray-200 hover:bg-red-50">
                          🗑 Delete
                        </button>
                      </div>
                      <p className="text-xs text-gray-400 mt-1 text-center">{viewing.attachmentName}</p>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl border border-gray-200">
                      <span className="text-2xl">📄</span>
                      <div className="flex-1">
                        <p className="text-sm font-medium text-gray-800">{viewing.attachmentName}</p>
                        <p className="text-xs text-gray-400">Document</p>
                      </div>
                      <div className="flex gap-1">
                        <button onClick={() => window.open(`${API_BASE_URL}${viewing.attachmentPath}`, '_blank')}
                          className="px-2 py-1 text-xs text-red-600 border border-red-200 rounded-lg hover:bg-red-50">Open</button>
                        <button onClick={handleAttachmentDelete}
                          className="px-2 py-1 text-xs text-red-500 border border-red-200 rounded-lg hover:bg-red-50">Delete</button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div
                  onClick={() => attachInputRef.current?.click()}
                  className="border-2 border-dashed border-gray-200 rounded-xl p-6 text-center cursor-pointer hover:border-red-300 hover:bg-red-50 transition-colors">
                  <p className="text-2xl mb-1">🖼️</p>
                  <p className="text-sm text-gray-400">Click করুন বা image drag করুন</p>
                  <p className="text-xs text-gray-300 mt-1">JPG, PNG, PDF — max 10MB</p>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* ── Lightbox ── */}
      {lightbox && (
        <Modal isOpen={true} onClose={() => setLightbox(null)} title="Attachment Preview" size="xl">
          <img src={lightbox} alt="Attachment" className="max-w-full max-h-full object-contain rounded-xl shadow-2xl" />
        </Modal>
      )}

      {/* ── Employee Delete Confirm ──────────────────────────── */}
      <ConfirmDialog
        isOpen={deleteId !== null} onClose={() => setDeleteId(null)}
        onConfirm={() => {
          if (!deleteId) return;
          const empName = employees.find(e => e.id === deleteId)?.name || '';
          api.delete(`/employees/${deleteId}`)
            .then(() => { setDeleteId(null); load(); })
            .catch((err: any) => {
              if (err.response?.status === 409) {
                const { totalUsage, usage } = err.response.data;
                setDeleteInfo({ id: deleteId, name: empName, totalUsage, usage });
                setDeleteId(null);
              }
            });
        }}
        title="Delete Employee" message="Are you sure you want to delete this employee?"
      />

      {/* ── Advance Payment Modal ────────────────────────────── */}
      <Modal
        isOpen={advModal !== null}
        onClose={() => setAdvModal(null)}
        title={`Give Advance — ${advModal?.name}`}
      >
        <form onSubmit={handleAdvanceSave} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Amount (৳)</label>
            <input
              type="number" step="0.01" min="1" required
              value={advAmount} onChange={e => setAdvAmount(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
              placeholder="Enter advance amount"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Date</label>
            <input
              type="date" required
              value={advDate} onChange={e => setAdvDate(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Bank Account</label>
            <select
              value={advBank} onChange={e => setAdvBank(e.target.value)} required
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              {bankAccounts.map(b => (
                <option key={b.id} value={b.id}>{b.name} ({fmt(b.currentBalance ?? b.balance ?? 0)})</option>
              ))}
            </select>
          </div>
          <div className="flex gap-3 pt-2">
            <button
              type="button" onClick={() => setAdvModal(null)}
              className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit" disabled={advSaving || !advBank}
              className="flex-1 px-4 py-2 bg-amber-600 text-white rounded-lg text-sm font-medium hover:bg-amber-700 disabled:opacity-50"
            >
              {advSaving ? 'Saving...' : 'Give Advance'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── Force Delete Modal ───────────────────────────────── */}
      {deleteInfo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center">
                <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                </svg>
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Employee ব্যবহৃত হচ্ছে</h3>
                <p className="text-sm text-gray-500">{deleteInfo.name}</p>
              </div>
            </div>

            <p className="text-sm text-gray-700 mb-3">
              এই employee <span className="font-semibold text-red-600">{deleteInfo.totalUsage}টি</span> রেকর্ডে ব্যবহৃত হয়েছে:
            </p>

            <div className="bg-gray-50 rounded-lg p-3 mb-4 space-y-1">
              {Object.entries(deleteInfo.usage)
                .filter(([, count]) => count > 0)
                .map(([key, count]) => {
                  const labels: Record<string, string> = {
                    payslip: 'Payslip',
                    payment: 'Payment',
                    loan: 'Loan',
                  };
                  return (
                    <div key={key} className="flex justify-between text-sm">
                      <span className="text-gray-600">{labels[key] || key}</span>
                      <span className="font-medium text-gray-800">{count}টি</span>
                    </div>
                  );
                })}
            </div>

            <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-5 text-xs text-red-700">
              ⚠️ Force Delete করলে সব Payslip ও Loan মুছে যাবে। Payment গুলো employee ছাড়াই থাকবে।
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => setDeleteInfo(null)}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm font-medium"
              >
                বাতিল করুন
              </button>
              <button
                disabled={forceDeleting}
                onClick={async () => {
                  setForceDeleting(true);
                  try {
                    await api.delete(`/employees/${deleteInfo.id}?force=true`);
                    setDeleteInfo(null);
                    load();
                  } catch (e) {
                    alert('Force delete failed');
                  } finally {
                    setForceDeleting(false);
                  }
                }}
                className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 text-sm font-medium"
              >
                {forceDeleting ? 'Deleting...' : '⚠️ Force Delete করুন'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Payslip Delete Confirm ───────────────────────────── */}
      <ConfirmDialog
        isOpen={deletePayId !== null} onClose={() => setDeletePayId(null)}
        onConfirm={handlePayDelete}
        title="Delete Payslip" message="Are you sure you want to delete this payslip?"
      />
    </div>
  );
};

export default Employees;
