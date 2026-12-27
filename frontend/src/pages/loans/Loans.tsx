import React, { useEffect, useState, useCallback } from 'react';
import {
  Plus, Search, Eye, Edit2, Trash2, ChevronDown,
  TrendingUp, TrendingDown, Printer, Zap,
} from 'lucide-react';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';

interface BankAccount { id: number; name: string; }
interface Employee    { id: number; name: string; code: string; }
interface Repayment {
  id: number; repaymentNumber: string; date: string;
  amount: number; principal: number; interest: number;
  description: string | null; bankAccount?: { name: string };
}
interface Loan {
  id: number; loanNumber: string; type: string; partyName: string; partyType: string;
  principalAmount: number; interestRate: number; weeklyDeduction?: number; startDate: string; dueDate: string | null;
  bankAccountId: number; bankAccount?: { name: string }; description: string | null;
  status: string; repayments: Repayment[];
  totalRepaid?: number; outstanding?: number;
}

const fmt = (n: number) => (n ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const toDate = (d: string | null) => d ? new Date(d).toLocaleDateString('en-GB') : '—';

const statusColor: Record<string, string> = {
  Active:  'bg-red-100 text-red-700',
  Partial: 'bg-yellow-100 text-yellow-700',
  Paid:    'bg-green-100 text-green-700',
};

const PARTY_TYPES = ['Bank', 'Person', 'Organization', 'NBFIs', 'Other'];

export default function Loans() {
  const [loans,        setLoans]        = useState<Loan[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [employees,    setEmployees]    = useState<Employee[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [search,       setSearch]       = useState('');
  const [activeTab,    setActiveTab]    = useState<'given' | 'received'>('given');
  const [statusFilter, setStatusFilter] = useState('');

  // modals
  const [showForm,     setShowForm]     = useState(false);
  const [showView,     setShowView]     = useState(false);
  const [showRepay,    setShowRepay]    = useState(false);
  const [editing,      setEditing]      = useState<Loan | null>(null);
  const [viewing,      setViewing]      = useState<Loan | null>(null);
  const [deleteId,     setDeleteId]     = useState<number | null>(null);
  const [deleteRepay,  setDeleteRepay]  = useState<{ loanId: number; repaymentId: number } | null>(null);
  const [editRepay,    setEditRepay]    = useState<Repayment | null>(null);
  const [saving,       setSaving]       = useState(false);

  // advance weekly payment
  const [showAdvance,  setShowAdvance]  = useState(false);
  const [advanceLoan,  setAdvanceLoan]  = useState<Loan | null>(null);
  const [advAmount,    setAdvAmount]    = useState('');
  const [advDate,      setAdvDate]      = useState(new Date().toISOString().split('T')[0]);
  const [advBankId,    setAdvBankId]    = useState('');
  const [advDesc,      setAdvDesc]      = useState('');

  // loan form
  const [fType,            setFType]            = useState('received');
  const [fPartyName,       setFPartyName]       = useState('');
  const [fPartyType,       setFPartyType]       = useState('Person');
  const [fEmployeeId,      setFEmployeeId]      = useState('');
  const [fAmount,          setFAmount]          = useState('');
  const [fRate,            setFRate]            = useState('');
  const [fStart,           setFStart]           = useState('');
  const [fDue,             setFDue]             = useState('');
  const [fBankId,          setFBankId]          = useState('');
  const [fDesc,            setFDesc]            = useState('');
  const [fOpeningBalance,  setFOpeningBalance]  = useState(false);
const [fWeeklyDeduction, setFWeeklyDeduction] = useState('');

  // repayment form
  const [rDate,        setRDate]        = useState('');
  const [rAmount,      setRAmount]      = useState('');
  const [rPrincipal,   setRPrincipal]   = useState('');
  const [rInterest,    setRInterest]    = useState('');
  const [rBankId,      setRBankId]      = useState('');
  const [rDesc,        setRDesc]        = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/loans');
      setLoans(res.data);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    api.get('/bank-accounts').then(r => setBankAccounts(r.data || [])).catch(() => {});
    api.get('/employees').then(r => setEmployees((r.data || []).filter((e: any) => e.isActive))).catch(() => {});
  }, []);

  // ── summaries ──────────────────────────────────────────────
  const received  = loans.filter(l => l.type.toLowerCase() === 'received');
  const given     = loans.filter(l => l.type.toLowerCase() === 'given');
  const totalRecv = received.reduce((s, l) => s + l.principalAmount, 0);
  const totalGiven = given.reduce((s, l) => s + l.principalAmount, 0);
  const outstandingRecv  = received.reduce((s, l) => s + (l.outstanding ?? l.principalAmount), 0);
  const outstandingGiven = given.reduce((s, l) => s + (l.outstanding ?? l.principalAmount), 0);

  // ── filtered by active tab ─────────────────────────────────
  const tabLoans = activeTab === 'given' ? given : received;
  const filtered = tabLoans.filter(l => {
    const q = search.toLowerCase();
    const matchS = !q || l.loanNumber.toLowerCase().includes(q) || l.partyName.toLowerCase().includes(q);
    const matchSt = !statusFilter || l.status === statusFilter;
    return matchS && matchSt;
  });

  // ── print loan ────────────────────────────────────────────
  const handlePrint = (loan: Loan) => {
    const totalRepaid   = (loan as any).totalRepaid   ?? 0;
    const totalInterest = (loan as any).totalInterest ?? 0;
    const outstanding   = (loan as any).outstanding   ?? loan.principalAmount;

    const rows = (loan.repayments || []).map((r, i) => `
      <tr>
        <td>${i + 1}</td>
        <td>${toDate(r.date)}</td>
        <td style="text-align:right">৳ ${fmt(r.amount)}</td>
        <td style="text-align:right">৳ ${fmt(r.principal)}</td>
        <td style="text-align:right">৳ ${fmt(r.interest)}</td>
        <td>${r.bankAccount?.name || '—'}</td>
        <td>${r.description || '—'}</td>
      </tr>`).join('');

    const html = `<!DOCTYPE html><html><head>
      <meta charset="utf-8"/>
      <title>Loan Statement — ${loan.loanNumber}</title>
      <style>
        body { font-family: Arial, sans-serif; font-size: 13px; color: #222; margin: 30px; }
        h2   { margin: 0 0 4px; font-size: 20px; }
        .sub { color: #666; font-size: 12px; margin-bottom: 20px; }
        .info-grid { display: grid; grid-template-columns: repeat(4,1fr); gap: 12px; background: #f5f7fa; border-radius: 8px; padding: 14px; margin-bottom: 18px; }
        .info-item label { display: block; font-size: 11px; color: #888; margin-bottom: 2px; }
        .info-item span  { font-weight: 600; font-size: 13px; }
        .summary { display: grid; grid-template-columns: repeat(3,1fr); gap: 12px; margin-bottom: 18px; }
        .sum-box { border-radius: 8px; padding: 12px; text-align: center; }
        .sum-box .lbl { font-size: 11px; color: #555; }
        .sum-box .val { font-size: 16px; font-weight: 700; margin-top: 4px; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; }
        th { background: #1e3a5f; color: #fff; padding: 8px 10px; text-align: left; }
        td { padding: 7px 10px; border-bottom: 1px solid #eee; }
        tr:nth-child(even) td { background: #fafafa; }
        tfoot td { font-weight: 700; background: #f0f0f0; border-top: 2px solid #ccc; }
        .badge { display: inline-block; padding: 2px 8px; border-radius: 20px; font-size: 11px; font-weight: 600; }
        .badge-partial { background: #fef3c7; color: #92400e; }
        .badge-paid    { background: #d1fae5; color: #065f46; }
        .badge-active  { background: #fee2e2; color: #1e40af; }
        @media print { body { margin: 15px; } }
      </style></head><body>
      ${(() => { const lg = localStorage.getItem('companyLogo'); return lg ? `<div style="margin-bottom:10px"><img src="${lg}" alt="logo" style="height:60px;object-fit:contain"/></div>` : ''; })()}
      <h2>Loan Statement</h2>
      <div class="sub">${loan.loanNumber} &nbsp;|&nbsp; Printed: ${new Date().toLocaleDateString('en-GB')}</div>

      <div class="info-grid">
        <div class="info-item"><label>Loan #</label><span>${loan.loanNumber}</span></div>
        <div class="info-item"><label>ধরন</label><span>${loan.type.toLowerCase() === 'received' ? 'ঋণ গ্রহণ' : 'ঋণ প্রদান'}</span></div>
        <div class="info-item"><label>পার্টি</label><span>${loan.partyName} (${loan.partyType})</span></div>
        <div class="info-item"><label>Status</label><span class="badge badge-${loan.status.toLowerCase()}">${loan.status}</span></div>
        <div class="info-item"><label>মূল পরিমাণ</label><span>৳ ${fmt(loan.principalAmount)}</span></div>
        <div class="info-item"><label>সুদের হার</label><span>${loan.interestRate}%</span></div>
        <div class="info-item"><label>সাপ্তাহিক কর্তন</label><span>৳ ${fmt((loan as any).weeklyDeduction || 0)}</span></div>
        <div class="info-item"><label>শুরুর তারিখ</label><span>${toDate(loan.startDate)}</span></div>
        <div class="info-item"><label>শেষ তারিখ</label><span>${toDate(loan.dueDate)}</span></div>
      </div>

      <div class="summary">
        <div class="sum-box" style="background:#fef2f2">
          <div class="lbl">মোট Repayment</div>
          <div class="val" style="color:#dc2626">৳ ${fmt(totalRepaid)}</div>
        </div>
        <div class="sum-box" style="background:#f0fdf4">
          <div class="lbl">মোট সুদ</div>
          <div class="val" style="color:#15803d">৳ ${fmt(totalInterest)}</div>
        </div>
        <div class="sum-box" style="background:#fef2f2">
          <div class="lbl">বাকি (Outstanding)</div>
          <div class="val" style="color:#dc2626">৳ ${fmt(outstanding)}</div>
        </div>
      </div>

      <table>
        <thead><tr>
          <th>#</th><th>তারিখ</th><th>মোট</th><th>মূল</th><th>সুদ</th><th>Account</th><th>বিবরণ</th>
        </tr></thead>
        <tbody>${rows || '<tr><td colspan="7" style="text-align:center;color:#999">কোনো repayment নেই</td></tr>'}</tbody>
        <tfoot><tr>
          <td colspan="2">মোট</td>
          <td style="text-align:right">৳ ${fmt(totalRepaid)}</td>
          <td style="text-align:right">৳ ${fmt((loan.repayments||[]).reduce((s,r)=>s+r.principal,0))}</td>
          <td style="text-align:right">৳ ${fmt(totalInterest)}</td>
          <td colspan="2"></td>
        </tr></tfoot>
      </table>
    </body></html>`;

    const win = window.open('', '_blank', 'width=850,height=650');
    if (win) {
      win.document.write(html);
      win.document.close();
      win.onload = () => { win.print(); };
    }
  };

  // ── open helpers ───────────────────────────────────────────
  const openCreate = (forceType?: string) => {
    setEditing(null);
    setFType(forceType || activeTab); setFPartyName(''); setFPartyType('Person'); setFEmployeeId('');
    setFAmount(''); setFRate('0');
    setFStart(new Date().toISOString().split('T')[0]); setFDue('');
    setFBankId(bankAccounts[0]?.id?.toString() || ''); setFDesc('');
    setFOpeningBalance(false);
    setShowForm(true);
  };

  const openEdit = (l: Loan) => {
    setEditing(l);
    setFType(l.type.toLowerCase()); setFPartyName(l.partyName); setFPartyType(l.partyType);
    setFEmployeeId((l as any).employeeId?.toString() || '');
    setFAmount(l.principalAmount.toString()); setFRate(l.interestRate.toString());
    setFStart(l.startDate.split('T')[0]); setFDue(l.dueDate ? l.dueDate.split('T')[0] : '');
    setFBankId(l.bankAccountId.toString()); setFDesc(l.description || '');
    setFWeeklyDeduction((l as any).weeklyDeduction ?? 0);
    setShowForm(true);
  };

  const openView = async (l: Loan) => {
    const res = await api.get(`/loans/${l.id}`);
    setViewing(res.data);
    setShowView(true);
  };

  const openRepay = (l: Loan) => {
    setViewing(l);
    setRDate(new Date().toISOString().split('T')[0]);
    setRAmount(''); setRPrincipal(''); setRInterest('');
    setRBankId(l.bankAccountId.toString()); setRDesc('');
    setShowRepay(true);
  };

  // ── save loan ──────────────────────────────────────────────
  const handleSave = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setSaving(true);
    try {
      const payload = {
        type: fType, partyName: fPartyName, partyType: fPartyType,
        employeeId: fEmployeeId ? Number(fEmployeeId) : null,
        principalAmount: Number(fAmount), interestRate: Number(fRate || 0),
        weeklyDeduction: Number(fWeeklyDeduction || 0),
        startDate: fStart, dueDate: fDue || null,
        bankAccountId: Number(fBankId),
        description: fDesc || null,
        isOpeningBalance: fOpeningBalance,
      };
      if (editing) await api.put(`/loans/${editing.id}`, payload);
      else         await api.post('/loans', payload);
      setShowForm(false);
      await load();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save');
    } finally { setSaving(false); }
  };

  // ── run weekly deductions now ───────────────────────────────
  const handleProcessWeekly = async () => {
    try {
      const res = await api.post('/loans/process-weekly-deductions');
      const n = res.data.processed || 0;
      alert(n > 0 ? `${n} loan-এ weekly deduction হয়ে গেছে` : 'এই মুহূর্তে কোনো loan এর weeklyDeduction নেই');
      await load();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to process weekly deductions');
    }
  };

  // ── advance weekly payment ────────────────────────────────────
  const openAdvance = (l: Loan) => {
    setAdvanceLoan(l);
    setAdvAmount((l as any).weeklyDeduction ? (l as any).weeklyDeduction.toString() : '');
    setAdvDate(new Date().toISOString().split('T')[0]);
    setAdvBankId(l.bankAccountId.toString());
    setAdvDesc('Advance weekly payment');
    setShowAdvance(true);
  };

  const handleAdvance = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!advanceLoan) return;
    setSaving(true);
    try {
      await api.post(`/loans/${advanceLoan.id}/repayments`, {
        date: advDate, amount: Number(advAmount),
        principal: Number(advAmount), interest: 0,
        bankAccountId: advBankId ? Number(advBankId) : null,
        description: advDesc || 'Advance weekly payment',
      });
      setShowAdvance(false);
      setAdvanceLoan(null);
      await load();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed');
    } finally { setSaving(false); }
  };

  // ── save repayment ─────────────────────────────────────────
  const handleRepay = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!viewing) return;
    setSaving(true);
    try {
      if (editRepay) {
        // UPDATE existing repayment
        await api.put(`/loans/${viewing.id}/repayments/${editRepay.id}`, {
          date: rDate, amount: Number(rAmount),
          principal: Number(rPrincipal || 0), interest: Number(rInterest || 0),
          bankAccountId: rBankId ? Number(rBankId) : null,
          description: rDesc || null,
        });
      } else {
        // CREATE new repayment
        await api.post(`/loans/${viewing.id}/repayments`, {
          date: rDate, amount: Number(rAmount),
          principal: Number(rPrincipal || 0), interest: Number(rInterest || 0),
          bankAccountId: rBankId ? Number(rBankId) : null,
          description: rDesc || null,
        });
      }
      setShowRepay(false);
      setEditRepay(null);
      // Reload the viewing loan details
      const res = await api.get(`/loans/${viewing.id}`);
      setViewing(res.data);
      await load();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save');
    } finally { setSaving(false); }
  };

  const openEditRepay = (r: Repayment) => {
    setEditRepay(r);
    setRDate(r.date.split('T')[0]);
    setRAmount(r.amount.toString());
    setRPrincipal(r.principal.toString());
    setRInterest(r.interest.toString());
    setRBankId(r.bankAccount ? bankAccounts.find(b => b.name === r.bankAccount?.name)?.id?.toString() || '' : '');
    setRDesc(r.description || '');
    setShowRepay(true);
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      await api.delete(`/loans/${deleteId}`);
      setDeleteId(null);
      await load();
    } catch (err: any) { alert(err.response?.data?.message || 'Failed'); setDeleteId(null); }
  };

  const handleDeleteRepay = async () => {
    if (!deleteRepay) return;
    try {
      await api.delete(`/loans/${deleteRepay.loanId}/repayments/${deleteRepay.repaymentId}`);
      setDeleteRepay(null);
      // reload viewing
      const res = await api.get(`/loans/${deleteRepay.loanId}`);
      setViewing(res.data);
      await load();
    } catch (err: any) { alert(err.response?.data?.message || 'Failed'); setDeleteRepay(null); }
  };

  // auto-fill total from principal + interest
  const syncTotal = (p: string, i: string) => {
    const total = (Number(p) || 0) + (Number(i) || 0);
    if (total > 0) setRAmount(total.toString());
  };

  // auto-fill principal from total when interest is 0
  const syncPrincipal = (total: string) => {
    if ((Number(rInterest) || 0) === 0) {
      setRPrincipal(total);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Loans</h1>
          <p className="text-sm text-gray-500 mt-1">ঋণ গ্রহণ ও প্রদান ট্র্যাক করুন</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={handleProcessWeekly}
            className="flex items-center gap-2 bg-amber-500 text-white px-4 py-2 rounded-lg hover:bg-amber-600 transition-colors">
            <Zap size={18} /> Weekly Deductions Run Now
          </button>
          <button onClick={() => {
            const givenLoans = loans.filter(l => l.type.toLowerCase() === 'given' && l.status !== 'Paid' && (l.weeklyDeduction || 0) > 0);
            if (givenLoans.length === 0) { alert('কোনো active loan নেই'); return; }
            if (givenLoans.length === 1) openAdvance(givenLoans[0]);
            else { const pick = prompt(`Loan সিলেক্ট করুন:\n${givenLoans.map((l,i)=>`${i+1}. ${l.loanNumber} — ${l.partyName}`).join('\n')}\n\nনম্বর:`); const idx = Number(pick)-1; if (givenLoans[idx]) openAdvance(givenLoans[idx]); }
          }}
            className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors">
            <Zap size={18} /> Advance Weekly Payment
          </button>
          <button onClick={() => openCreate(activeTab)}
            className="flex items-center gap-2 bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 transition-colors">
            <Plus size={18} /> New Loan
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="flex items-center gap-2 mb-1">
            <TrendingDown size={16} className="text-green-500" />
            <p className="text-sm text-gray-500">ঋণ গ্রহণ (Received)</p>
          </div>
          <p className="text-xl font-bold text-green-600">৳ {fmt(totalRecv)}</p>
          <p className="text-xs text-gray-400 mt-1">বাকি: ৳ {fmt(outstandingRecv)}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="flex items-center gap-2 mb-1">
            <TrendingUp size={16} className="text-orange-500" />
            <p className="text-sm text-gray-500">ঋণ প্রদান (Given)</p>
          </div>
          <p className="text-xl font-bold text-orange-600">৳ {fmt(totalGiven)}</p>
          <p className="text-xs text-gray-400 mt-1">বাকি: ৳ {fmt(outstandingGiven)}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-sm text-gray-500 mb-1">মোট Loan</p>
          <p className="text-xl font-bold text-red-600">{loans.length}</p>
          <p className="text-xs text-gray-400 mt-1">Active: {loans.filter(l => l.status === 'Active').length}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-sm text-gray-500 mb-1">পরিশোধিত</p>
          <p className="text-xl font-bold text-purple-600">{loans.filter(l => l.status === 'Paid').length}</p>
          <p className="text-xs text-gray-400 mt-1">Partial: {loans.filter(l => l.status === 'Partial').length}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-0 border-b border-gray-200">
        <button
          onClick={() => { setActiveTab('given'); setStatusFilter(''); setSearch(''); }}
          className={`flex items-center gap-2 px-6 py-3 text-sm font-semibold border-b-2 transition-colors ${
            activeTab === 'given'
              ? 'border-orange-500 text-orange-600 bg-orange-50'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:bg-gray-50'
          }`}>
          <TrendingUp size={16}/> ঋণ প্রদান (Given)
          <span className={`ml-1 px-2 py-0.5 rounded-full text-xs font-bold ${activeTab === 'given' ? 'bg-orange-100 text-orange-700' : 'bg-gray-100 text-gray-500'}`}>
            {given.length}
          </span>
        </button>
        <button
          onClick={() => { setActiveTab('received'); setStatusFilter(''); setSearch(''); }}
          className={`flex items-center gap-2 px-6 py-3 text-sm font-semibold border-b-2 transition-colors ${
            activeTab === 'received'
              ? 'border-green-500 text-green-600 bg-green-50'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:bg-gray-50'
          }`}>
          <TrendingDown size={16}/> ঋণ গ্রহণ (Received)
          <span className={`ml-1 px-2 py-0.5 rounded-full text-xs font-bold ${activeTab === 'received' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
            {received.length}
          </span>
        </button>
      </div>

      {/* Tab Summary */}
      <div className={`rounded-xl p-4 flex items-center justify-between ${activeTab === 'given' ? 'bg-orange-50 border border-orange-100' : 'bg-green-50 border border-green-100'}`}>
        <div>
          <p className={`text-xs font-semibold uppercase tracking-wide mb-1 ${activeTab === 'given' ? 'text-orange-600' : 'text-green-600'}`}>
            {activeTab === 'given' ? '↗ ঋণ প্রদান — আমরা যাদের টাকা দিয়েছি' : '↙ ঋণ গ্রহণ — আমরা যাদের কাছ থেকে টাকা নিয়েছি'}
          </p>
          <p className={`text-2xl font-bold ${activeTab === 'given' ? 'text-orange-700' : 'text-green-700'}`}>
            ৳ {fmt(activeTab === 'given' ? outstandingGiven : outstandingRecv)}
          </p>
          <p className="text-xs text-gray-400 mt-1">মোট বাকি | মূল: ৳ {fmt(activeTab === 'given' ? totalGiven : totalRecv)}</p>
        </div>
        <button
          onClick={() => openCreate(activeTab)}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white ${activeTab === 'given' ? 'bg-orange-500 hover:bg-orange-600' : 'bg-green-500 hover:bg-green-600'}`}>
          <Plus size={16}/>
          {activeTab === 'given' ? 'নতুন ঋণ প্রদান' : 'নতুন ঋণ গ্রহণ'}
        </button>
      </div>

      {/* Search + Status Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Loan # বা পার্টি নাম খুঁজুন…"
            className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 bg-white" />
        </div>
        <div className="relative">
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
            className="appearance-none pl-3 pr-8 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 bg-white">
            <option value="">সব Status</option>
            <option value="Active">Active</option>
            <option value="Partial">Partial</option>
            <option value="Paid">Paid</option>
          </select>
          <ChevronDown size={14} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-48">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-red-600" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-gray-400">
            <TrendingDown size={40} className="mb-2 opacity-30" />
            <p className="text-sm">কোনো Loan পাওয়া যায়নি</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  {['Loan #','ধরন','পার্টি','মূল পরিমাণ','সুদ %','শুরুর তারিখ','শেষ তারিখ','Account','বাকি','Status','Actions'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map(loan => {
                  const outstanding = loan.outstanding ?? loan.principalAmount;
                  return (
                    <tr key={loan.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3 font-medium text-red-600 whitespace-nowrap">{loan.loanNumber}</td>
                      <td className="px-4 py-3">
                        {loan.type.toLowerCase() === 'received' ? (
                          <span className="flex items-center gap-1 px-2 py-0.5 bg-green-100 text-green-700 rounded-full text-xs font-medium w-fit">
                            <TrendingDown size={11}/> গ্রহণ
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 px-2 py-0.5 bg-orange-100 text-orange-700 rounded-full text-xs font-medium w-fit">
                            <TrendingUp size={11}/> প্রদান
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-gray-900">{loan.partyName}</div>
                        <div className="text-xs text-gray-400">{loan.partyType}</div>
                      </td>
                      <td className="px-4 py-3 font-medium text-gray-900 whitespace-nowrap">৳ {fmt(loan.principalAmount)}</td>
                      <td className="px-4 py-3 text-gray-600">{loan.interestRate}%</td>
                      <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{toDate(loan.startDate)}</td>
                      <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{toDate(loan.dueDate)}</td>
                      <td className="px-4 py-3 text-gray-500 text-xs">{loan.bankAccount?.name}</td>
                      <td className="px-4 py-3 font-semibold whitespace-nowrap">
                        <span className={outstanding > 0 ? 'text-red-600' : 'text-green-600'}>
                          ৳ {fmt(outstanding)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusColor[loan.status] || 'bg-gray-100 text-gray-600'}`}>
                          {loan.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          <button onClick={() => openView(loan)}
                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="বিস্তারিত">
                            <Eye size={14}/>
                          </button>
                          {loan.status !== 'Paid' && (
                            <button onClick={() => openRepay(loan)}
                              className="p-1.5 text-gray-400 hover:text-green-600 hover:bg-green-50 rounded-lg transition-colors" title="কিস্তি দিন">
                              <Plus size={14}/>
                            </button>
                          )}
                          {loan.status !== 'Paid' && (loan.weeklyDeduction || 0) > 0 && (
                            <button onClick={() => openAdvance(loan)}
                              className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors" title="Advance Weekly Payment">
                              <Zap size={14}/>
                            </button>
                          )}
                          <button onClick={() => openEdit(loan)}
                            className="p-1.5 text-gray-400 hover:text-yellow-600 hover:bg-yellow-50 rounded-lg transition-colors" title="Edit">
                            <Edit2 size={14}/>
                          </button>
                          <button onClick={() => setDeleteId(loan.id)}
                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Delete">
                            <Trash2 size={14}/>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-gray-50 border-t-2 border-gray-300">
                <tr>
                  <td colSpan={3} className="px-4 py-3 text-sm font-bold text-gray-700">
                    মোট ({filtered.length}টি)
                  </td>
                  <td className="px-4 py-3 font-bold text-gray-900 whitespace-nowrap">
                    ৳ {fmt(filtered.reduce((s, l) => s + l.principalAmount, 0))}
                  </td>
                  <td colSpan={4} />
                  <td className="px-4 py-3 font-bold whitespace-nowrap">
                    <span className="text-red-600">
                      ৳ {fmt(filtered.reduce((s, l) => s + (l.outstanding ?? l.principalAmount), 0))}
                    </span>
                  </td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* ── Create / Edit Loan Modal ─────────────────────────── */}
      <Modal isOpen={showForm} onClose={() => setShowForm(false)}
        title={editing ? `Edit Loan — ${editing.loanNumber}` : fType === 'received' ? 'নতুন ঋণ গ্রহণ' : 'নতুন ঋণ প্রদান'} size="lg">
        <form onSubmit={handleSave} className="space-y-4">

          {/* Type — read-only indicator */}
          <div className={`flex items-center gap-3 px-4 py-3 rounded-xl border-2 ${fType === 'received' ? 'border-green-400 bg-green-50' : 'border-orange-400 bg-orange-50'}`}>
            {fType === 'received'
              ? <TrendingDown size={20} className="text-green-600 flex-shrink-0"/>
              : <TrendingUp   size={20} className="text-orange-600 flex-shrink-0"/>}
            <div>
              <p className={`text-sm font-bold ${fType === 'received' ? 'text-green-700' : 'text-orange-700'}`}>
                {fType === 'received' ? 'ঋণ গ্রহণ' : 'ঋণ প্রদান'}
              </p>
              <p className={`text-xs mt-0.5 ${fType === 'received' ? 'text-green-600' : 'text-orange-600'}`}>
                {fType === 'received'
                  ? 'বন্ধু/পরিচিত এর কাছ থেকে ঋণ নিচ্ছেন — Bank balance বাড়বে'
                  : 'কাউকে ঋণ দিচ্ছেন (Staff বা অন্য) — Bank balance কমবে'}
              </p>
            </div>
          </div>

          {/* Staff Loan — Employee selector */}
          {fType === 'given' && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3">
              <p className="text-xs font-semibold text-red-700 mb-2">👤 কর্মচারীকে Loan দিচ্ছেন?</p>
              <select value={fEmployeeId} onChange={e => {
                  const emp = employees.find(em => em.id === Number(e.target.value));
                  setFEmployeeId(e.target.value);
                  if (emp) { setFPartyName(emp.name); setFPartyType('Employee'); }
                  else { setFPartyType('Person'); }
                }}
                className="w-full px-3 py-2 border border-red-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-400 bg-white">
                <option value="">— কর্মচারী নয় / অন্য কেউ —</option>
                {employees.map(e => <option key={e.id} value={e.id}>{e.name} ({e.code})</option>)}
              </select>
              {fEmployeeId && <p className="text-xs text-red-500 mt-1">✓ Payslip-এ এই loan-এর কিস্তি কাটা যাবে</p>}
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {fType === 'received' ? 'ঋণদাতার নাম *' : 'ঋণগ্রহীতার নাম *'}
              </label>
              <input required value={fPartyName} onChange={e => setFPartyName(e.target.value)}
                placeholder="নাম লিখুন"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">পার্টি ধরন</label>
              <select value={fPartyType} onChange={e => setFPartyType(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                {PARTY_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">মূল পরিমাণ (৳) *</label>
              <input required type="number" min="1" step="any" value={fAmount}
                onChange={e => setFAmount(e.target.value)}
                disabled={!!editing}
                placeholder="0.00"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 disabled:bg-gray-100" />
              {editing && <p className="text-xs text-gray-400 mt-0.5">পরিমাণ পরিবর্তন হয় না</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">সুদের হার (%)</label>
              <input type="number" min="0" step="any" value={fRate}
                onChange={e => setFRate(e.target.value)}
                placeholder="0"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">সাপ্তাহিক কর্তন (৳)</label>
              <input type="number" min="0" step="any" value={fWeeklyDeduction}
                onChange={e => setFWeeklyDeduction(e.target.value)}
                placeholder="0"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
              <p className="text-xs text-gray-400 mt-0.5">প্রতি সপ্তাহের বেতন থেকে কাটা হবে</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">শুরুর তারিখ *</label>
              <input required type="date" value={fStart} onChange={e => setFStart(e.target.value)}
                disabled={!!editing}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 disabled:bg-gray-100" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">শেষ তারিখ (Due)</label>
              <input type="date" value={fDue} onChange={e => setFDue(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {fType === 'received' ? 'টাকা জমা হয়েছে (Bank Account) *' : 'টাকা দেওয়া হয়েছে (Bank Account) *'}
            </label>
            <select required value={fBankId} onChange={e => setFBankId(e.target.value)}
              disabled={!!editing}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 disabled:bg-gray-100">
              <option value="">Account সিলেক্ট করুন</option>
              {bankAccounts.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">বিবরণ</label>
            <textarea rows={2} value={fDesc} onChange={e => setFDesc(e.target.value)}
              placeholder="অতিরিক্ত তথ্য (ঐচ্ছিক)"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 resize-none" />
          </div>

          {/* Opening Balance toggle */}
          {!editing && (
            <div
              onClick={() => setFOpeningBalance(v => !v)}
              className={`flex items-start gap-3 p-3 rounded-lg border-2 cursor-pointer transition-colors ${fOpeningBalance ? 'border-amber-400 bg-amber-50' : 'border-gray-200 hover:border-gray-300'}`}>
              <div className={`mt-0.5 w-5 h-5 rounded flex items-center justify-center flex-shrink-0 border-2 transition-colors ${fOpeningBalance ? 'bg-amber-500 border-amber-500' : 'border-gray-300'}`}>
                {fOpeningBalance && <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7"/></svg>}
              </div>
              <div>
                <p className="text-sm font-medium text-gray-700">Opening Balance Loan</p>
                <p className="text-xs text-gray-400 mt-0.5">
                  এই loan আগে থেকেই ছিল — Bank balance <strong>পরিবর্তন হবে না</strong>। শুধু বকেয়া track করার জন্য।
                </p>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-1">
            <button type="button" onClick={() => setShowForm(false)}
              className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm">Cancel</button>
            <button type="submit" disabled={saving}
              className="px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm disabled:opacity-50">
              {saving ? 'Saving…' : editing ? 'Update' : 'Create Loan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── Repayment Modal ──────────────────────────────────── */}
      <Modal isOpen={showRepay} onClose={() => { setShowRepay(false); setEditRepay(null); }}
        title={editRepay ? `কিস্তি Edit — ${editRepay.repaymentNumber}` : `নতুন কিস্তি — ${viewing?.loanNumber}`} size="md">
        {viewing && (
          <form onSubmit={handleRepay} className="space-y-4">
            <div className="bg-red-50 rounded-lg p-3 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-600">মূল পরিমাণ:</span>
                <span className="font-semibold">৳ {fmt(viewing.principalAmount)}</span>
              </div>
              <div className="flex justify-between mt-1">
                <span className="text-gray-600">বাকি:</span>
                <span className="font-bold text-red-600">৳ {fmt(viewing.outstanding ?? viewing.principalAmount)}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">তারিখ *</label>
                <input required type="date" value={rDate} onChange={e => setRDate(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">মোট পরিমাণ (৳) *</label>
                <input required type="number" min="0.01" step="any" value={rAmount}
                  onChange={e => { setRAmount(e.target.value); syncPrincipal(e.target.value); }}
                  placeholder="0.00"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">মূলের অংশ (৳)</label>
                <input type="number" min="0" step="any" value={rPrincipal}
                  onChange={e => { setRPrincipal(e.target.value); syncTotal(e.target.value, rInterest); }}
                  placeholder="0.00"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">সুদের অংশ (৳)</label>
                <input type="number" min="0" step="any" value={rInterest}
                  onChange={e => { setRInterest(e.target.value); syncTotal(rPrincipal, e.target.value); }}
                  placeholder="0.00"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Bank Account *</label>
              <select required value={rBankId} onChange={e => setRBankId(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                <option value="">Account সিলেক্ট করুন</option>
                {bankAccounts.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">বিবরণ</label>
              <input value={rDesc} onChange={e => setRDesc(e.target.value)}
                placeholder="কিস্তির বিবরণ (ঐচ্ছিক)"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>

            <div className="flex justify-end gap-3 pt-1">
              <button type="button" onClick={() => setShowRepay(false)}
                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm">Cancel</button>
              <button type="submit" disabled={saving}
                className="px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm disabled:opacity-50">
                {saving ? 'Saving…' : editRepay ? 'Update করুন' : 'কিস্তি সেভ করুন'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* ── View Modal ───────────────────────────────────────── */}
      <Modal isOpen={showView} onClose={() => setShowView(false)} title="Loan বিস্তারিত" size="xl">
        {viewing && (
          <div className="space-y-5">
            {/* Info strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-gray-50 rounded-xl p-4 text-sm">
              <div>
                <span className="text-gray-400 block text-xs">Loan #</span>
                <span className="font-semibold text-red-600">{viewing.loanNumber}</span>
              </div>
              <div>
                <span className="text-gray-400 block text-xs">ধরন</span>
                {viewing.type.toLowerCase() === 'received' ? (
                  <span className="flex items-center gap-1 text-green-700 font-medium"><TrendingDown size={14}/> গ্রহণ</span>
                ) : (
                  <span className="flex items-center gap-1 text-orange-700 font-medium"><TrendingUp size={14}/> প্রদান</span>
                )}
              </div>
              <div>
                <span className="text-gray-400 block text-xs">পার্টি</span>
                <span className="font-medium">{viewing.partyName} <span className="text-gray-400 text-xs">({viewing.partyType})</span></span>
              </div>
              <div>
                <span className="text-gray-400 block text-xs">Status</span>
                <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusColor[viewing.status]}`}>{viewing.status}</span>
              </div>
              <div>
                <span className="text-gray-400 block text-xs">মূল পরিমাণ</span>
                <span className="font-bold text-gray-900">৳ {fmt(viewing.principalAmount)}</span>
              </div>
              <div>
                <span className="text-gray-400 block text-xs">সুদের হার</span>
                <span className="font-medium">{viewing.interestRate}%</span>
              </div>
              <div>
                <span className="text-gray-400 block text-xs">শুরুর তারিখ</span>
                <span className="font-medium">{toDate(viewing.startDate)}</span>
              </div>
              <div>
                <span className="text-gray-400 block text-xs">শেষ তারিখ</span>
                <span className="font-medium">{toDate(viewing.dueDate)}</span>
              </div>
            </div>

            {/* Outstanding summary */}
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-red-50 rounded-lg p-3 text-center">
                <p className="text-xs text-gray-500">মোট Repayment</p>
                <p className="font-bold text-red-700">৳ {fmt((viewing as any).totalRepaid || 0)}</p>
              </div>
              <div className="bg-green-50 rounded-lg p-3 text-center">
                <p className="text-xs text-gray-500">মোট সুদ দেওয়া</p>
                <p className="font-bold text-green-700">৳ {fmt((viewing as any).totalInterest || 0)}</p>
              </div>
              <div className="bg-red-50 rounded-lg p-3 text-center">
                <p className="text-xs text-gray-500">বাকি (Outstanding)</p>
                <p className="font-bold text-red-700">৳ {fmt((viewing as any).outstanding ?? viewing.principalAmount)}</p>
              </div>
            </div>

            {/* Repayments table */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-semibold text-gray-700 text-sm">Repayment ইতিহাস ({viewing.repayments?.length || 0}টি)</h3>
                {viewing.status !== 'Paid' && (
                  <button onClick={() => { setShowView(false); openRepay(viewing); }}
                    className="flex items-center gap-1 text-sm text-green-600 hover:text-green-700 font-medium">
                    <Plus size={14}/> নতুন কিস্তি
                  </button>
                )}
              </div>
              {viewing.repayments?.length === 0 ? (
                <div className="text-center py-8 text-gray-400 text-sm border border-dashed border-gray-200 rounded-lg">
                  এখনো কোনো কিস্তি দেওয়া হয়নি
                </div>
              ) : (
                <div className="border border-gray-200 rounded-lg overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50">
                      <tr>
                        {['#','তারিখ','মোট','মূল','সুদ','Account','বিবরণ',''].map(h => (
                          <th key={h} className="px-3 py-2 text-left text-xs font-semibold text-gray-500">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {viewing.repayments.map((r, idx) => (
                        <tr key={r.id} className="hover:bg-gray-50">
                          <td className="px-3 py-2 text-gray-400 text-xs">{idx + 1}</td>
                          <td className="px-3 py-2 text-gray-700 whitespace-nowrap">{toDate(r.date)}</td>
                          <td className="px-3 py-2 font-semibold text-gray-900 whitespace-nowrap">৳ {fmt(r.amount)}</td>
                          <td className="px-3 py-2 text-red-600 whitespace-nowrap">৳ {fmt(r.principal)}</td>
                          <td className="px-3 py-2 text-orange-600 whitespace-nowrap">৳ {fmt(r.interest)}</td>
                          <td className="px-3 py-2 text-gray-400 text-xs">{r.bankAccount?.name}</td>
                          <td className="px-3 py-2 text-gray-500 text-xs">{r.description || '—'}</td>
                          <td className="px-3 py-2">
                            <div className="flex gap-1">
                              <button onClick={() => openEditRepay(r)}
                                className="p-1 text-gray-300 hover:text-red-500 transition-colors" title="Edit">
                                <Edit2 size={13}/>
                              </button>
                              <button onClick={() => setDeleteRepay({ loanId: viewing.id, repaymentId: r.id })}
                                className="p-1 text-gray-300 hover:text-red-500 transition-colors" title="Delete">
                                <Trash2 size={13}/>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="flex justify-between items-center">
              <button onClick={() => handlePrint(viewing)}
                className="flex items-center gap-2 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm">
                <Printer size={15}/> Print
              </button>
              <button onClick={() => setShowView(false)}
                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm">Close</button>
            </div>
          </div>
        )}
      </Modal>

      {/* ── Advance Weekly Payment Modal ──────────────────────── */}
      <Modal isOpen={showAdvance} onClose={() => { setShowAdvance(false); setAdvanceLoan(null); }}
        title={`Advance Weekly Payment — ${advanceLoan?.loanNumber}`} size="md">
        {advanceLoan && (
          <form onSubmit={handleAdvance} className="space-y-4">
            <div className="bg-blue-50 rounded-lg p-3 text-sm">
              <div className="flex justify-between"><span className="text-gray-600">পার্টি:</span><span className="font-semibold">{advanceLoan.partyName}</span></div>
              <div className="flex justify-between mt-1"><span className="text-gray-600">বাকি:</span><span className="font-bold text-red-600">৳ {fmt(advanceLoan.outstanding ?? advanceLoan.principalAmount)}</span></div>
              <div className="flex justify-between mt-1"><span className="text-gray-600">সাপ্তাহিক কর্তন:</span><span className="font-medium">৳ {fmt((advanceLoan as any).weeklyDeduction || 0)}</span></div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">তারিখ *</label>
                <input required type="date" value={advDate} onChange={e => setAdvDate(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">পরিমাণ (৳) *</label>
                <input required type="number" min="0.01" step="any" value={advAmount} onChange={e => setAdvAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Bank Account *</label>
              <select required value={advBankId} onChange={e => setAdvBankId(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                <option value="">Account সিলেক্ট করুন</option>
                {bankAccounts.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">বিবরণ</label>
              <input value={advDesc} onChange={e => setAdvDesc(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div className="flex justify-end gap-3 pt-1">
              <button type="button" onClick={() => { setShowAdvance(false); setAdvanceLoan(null); }}
                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm">Cancel</button>
              <button type="submit" disabled={saving}
                className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm disabled:opacity-50">
                {saving ? 'Saving…' : 'Advance Payment'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog isOpen={deleteId !== null} onClose={() => setDeleteId(null)} onConfirm={handleDelete}
        title="Loan মুছুন"
        message="এই Loan মুছে ফেলবেন? Bank balance পুনরুদ্ধার হবে। শুধুমাত্র repayment ছাড়া loan মুছা যাবে।" />

      <ConfirmDialog isOpen={deleteRepay !== null} onClose={() => setDeleteRepay(null)} onConfirm={handleDeleteRepay}
        title="Repayment মুছুন"
        message="এই কিস্তি মুছে ফেলবেন? Bank balance পুনরুদ্ধার হবে এবং Loan status আপডেট হবে।" />
    </div>
  );
}
