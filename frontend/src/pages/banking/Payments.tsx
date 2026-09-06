import React, { useEffect, useState } from 'react';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';

interface Payment {
  id: number;
  paymentNumber: string;
  date: string;
  amount: number;
  description: string;
  reference: string;
  bankAccount: { name: string };
  supplier?: { name: string };
  employee?: { name: string; code: string };
  payslip?: { payslipNumber: string; month: number; year: number };
  purchaseInvoice?: { invoiceNumber: string; total: number; amountPaid: number };
}
interface PurchaseInvoice { id: number; invoiceNumber: string; total: number; amountPaid: number; status: string; }

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const today = new Date().toISOString().split('T')[0];
const empty = { date: today, bankAccountId: '', supplierId: '', employeeId: '', payslipId: '', purchaseInvoiceId: '', amount: '', description: '', reference: '' };
const fmtAmt = (n: number) => '৳' + Number(n || 0).toLocaleString('en-BD', { minimumFractionDigits: 2 });

const Payments: React.FC = () => {
  const [payments,          setPayments]          = useState<Payment[]>([]);
  const [bankAccounts,      setBankAccounts]      = useState<any[]>([]);
  const [suppliers,         setSuppliers]         = useState<any[]>([]);
  const [employees,         setEmployees]         = useState<any[]>([]);
  const [empPayslips,       setEmpPayslips]       = useState<any[]>([]);
  const [supplierInvoices,  setSupplierInvoices]  = useState<PurchaseInvoice[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [modal,        setModal]        = useState(false);
  const [editing,      setEditing]      = useState<any>(null);
  const [form,         setForm]         = useState<any>(empty);
  const [deleteId,     setDeleteId]     = useState<number | null>(null);
  const [saving,       setSaving]       = useState(false);

  const load = () => {
    setLoading(true);
    Promise.all([
      api.get('/payments'),
      api.get('/bank-accounts'),
      api.get('/suppliers'),
      api.get('/employees'),
    ]).then(([p, b, s, e]) => {
      setPayments(p.data   || []);
      setBankAccounts(b.data || []);
      setSuppliers(s.data  || []);
      setEmployees(e.data  || []);
    }).catch(() => {
      // fallback: load individually so partial failure doesn't break all
      api.get('/payments').then(r => setPayments(r.data || [])).catch(() => {});
      api.get('/bank-accounts').then(r => setBankAccounts(r.data || [])).catch(() => {});
      api.get('/suppliers').then(r => setSuppliers(r.data || [])).catch(() => {});
      api.get('/employees').then(r => setEmployees(r.data || [])).catch(() => {});
    }).finally(() => setLoading(false));
  };
  useEffect(load, []);

  // Load purchase invoices when supplier changes
  useEffect(() => {
    if (!form.supplierId) { setSupplierInvoices([]); return; }
    api.get('/purchase-invoices')
      .then(r => setSupplierInvoices(r.data.filter((inv: any) =>
        inv.supplierId === Number(form.supplierId) &&
        inv.status !== 'PAID' && inv.status !== 'CANCELLED'
      )))
      .catch(() => {});
  }, [form.supplierId]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...empty, bankAccountId: bankAccounts[0]?.id || '' });
    setSupplierInvoices([]);
    setModal(true);
  };

  const openEdit = async (p: any) => {
    setEditing(p);
    setForm({
      date:              p.date.split('T')[0],
      bankAccountId:     p.bankAccountId     || '',
      supplierId:        p.supplierId        || '',
      employeeId:        p.employeeId        || '',
      payslipId:         p.payslipId         || '',
      purchaseInvoiceId: p.purchaseInvoiceId || '',
      amount:            p.amount,
      description:       p.description || '',
      reference:         p.reference   || '',
    });
    if (p.employeeId) {
      try {
        const res = await api.get('/payslips', { params: { employeeId: p.employeeId } });
        setEmpPayslips(res.data || []);
      } catch { setEmpPayslips([]); }
    } else {
      setEmpPayslips([]);
    }
    setModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true);
    try {
      if (editing) await api.put(`/payments/${editing.id}`, form);
      else         await api.post('/payments', form);
      setModal(false); load();
    } catch (err: any) { alert(err.response?.data?.message || 'Error'); }
    finally { setSaving(false); }
  };

  // When supplier changes, clear employee and vice versa
  const handleSupplierChange = (val: string) => {
    setForm({ ...form, supplierId: val, employeeId: '', payslipId: '', purchaseInvoiceId: '' });
    setEmpPayslips([]);
  };
  const handleEmployeeChange = async (val: string) => {
    setForm({ ...form, employeeId: val, supplierId: '', payslipId: '' });
    if (val) {
      try {
        const res = await api.get('/payslips', { params: { employeeId: val } });
        setEmpPayslips(res.data || []);
      } catch { setEmpPayslips([]); }
    } else {
      setEmpPayslips([]);
    }
  };

  const fmt     = (n: number) => '৳' + Number(n).toLocaleString('en-BD', { minimumFractionDigits: 2 });
  const fmtDate = (d: string) => new Date(d).toLocaleDateString('en-BD');

  // Determine who/what this payment is linked to for display
  const paymentParty = (p: Payment) => {
    if (p.employee) return { label: p.employee.name, tag: 'Employee', color: 'bg-purple-100 text-purple-700' };
    if (p.supplier) return { label: p.supplier.name, tag: 'Supplier', color: 'bg-red-100 text-red-700' };
    return null;
  };

  if (loading) return (
    <div className="flex justify-center items-center h-64">
      <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-red-600" />
    </div>
  );

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Payments</h1>
        <button onClick={openCreate}
          className="flex items-center gap-2 bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 text-sm font-medium">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          New Payment
        </button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              {['Payment #', 'Date', 'Bank Account', 'Paid To', 'Invoice', 'Narration', 'Amount', 'Actions'].map(h => (
                <th key={h} className="text-left px-4 py-3 font-semibold text-gray-600 whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {payments.length === 0 ? (
              <tr><td colSpan={8} className="text-center py-10 text-gray-400">No payments found</td></tr>
            ) : payments.map(p => {
              const party = paymentParty(p);
              return (
                <tr key={p.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-red-600">{p.paymentNumber}</td>
                  <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{fmtDate(p.date)}</td>
                  <td className="px-4 py-3 text-gray-600">{p.bankAccount?.name}</td>
                  <td className="px-4 py-3">
                    {party ? (
                      <div className="flex items-center gap-1.5">
                        <span className={`inline-flex px-1.5 py-0.5 rounded text-xs font-medium ${party.color}`}>{party.tag}</span>
                        <span className="text-gray-700">{party.label}</span>
                      </div>
                    ) : (
                      <span className="text-gray-400">-</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {(p as any).purchaseInvoice ? (
                      <span className="text-xs font-medium text-orange-600 bg-orange-50 px-2 py-0.5 rounded-full">{(p as any).purchaseInvoice.invoiceNumber}</span>
                    ) : <span className="text-gray-400">-</span>}
                  </td>
                  <td className="px-4 py-3 text-gray-500">{p.description || '-'}</td>
                  <td className="px-4 py-3 font-semibold text-red-600">{fmt(p.amount)}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1">
                      <button onClick={() => openEdit(p)} title="Edit"
                        className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      </button>
                      <button onClick={() => setDeleteId(p.id)} title="Delete"
                        className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Modal */}
      <Modal isOpen={modal} onClose={() => setModal(false)} title={editing ? 'Edit Payment' : 'New Payment'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">

            {/* Date */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Date *</label>
              <input type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>

            {/* Bank Account */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Bank Account *</label>
              <select value={form.bankAccountId} onChange={e => setForm({ ...form, bankAccountId: e.target.value })} required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                <option value="">Select...</option>
                {bankAccounts.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>

            {/* Supplier */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Supplier
                {form.employeeId && <span className="ml-2 text-xs text-gray-400">(Employee selected — clear to use)</span>}
              </label>
              <select value={form.supplierId} onChange={e => handleSupplierChange(e.target.value)}
                disabled={!!form.employeeId}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 disabled:bg-gray-100 disabled:text-gray-400">
                <option value="">None</option>
                {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>

            {/* Employee */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Employee
                {form.supplierId && <span className="ml-2 text-xs text-gray-400">(Supplier selected — clear to use)</span>}
              </label>
              <select value={form.employeeId} onChange={e => handleEmployeeChange(e.target.value)}
                disabled={!!form.supplierId}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 disabled:bg-gray-100 disabled:text-gray-400">
                <option value="">None</option>
                {employees.map(emp => <option key={emp.id} value={emp.id}>{emp.name} ({emp.code})</option>)}
              </select>
            </div>

            {/* Purchase Invoice link — shown when supplier selected */}
            {form.supplierId && !form.employeeId && (
              <div className="col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Purchase Invoice <span className="text-xs text-gray-400">(বাকি invoice)</span>
                </label>
                <select value={form.purchaseInvoiceId} onChange={e => {
                  const inv = supplierInvoices.find(i => i.id === Number(e.target.value));
                  setForm({...form, purchaseInvoiceId: e.target.value, amount: inv ? String(inv.total - inv.amountPaid) : form.amount });
                }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500">
                  <option value="">-- Invoice select করুন (optional) --</option>
                  {supplierInvoices.map(inv => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoiceNumber} — বাকি {fmtAmt(inv.total - inv.amountPaid)}
                    </option>
                  ))}
                </select>
                {form.purchaseInvoiceId && supplierInvoices.find(i => i.id === Number(form.purchaseInvoiceId)) && (() => {
                  const inv = supplierInvoices.find(i => i.id === Number(form.purchaseInvoiceId))!;
                  return (
                    <div className="mt-1.5 text-xs text-gray-500 bg-orange-50 rounded px-2 py-1">
                      মোট বিল: <strong>{fmtAmt(inv.total)}</strong> &nbsp;|&nbsp;
                      আগে দেওয়া: <strong className="text-green-600">{fmtAmt(inv.amountPaid)}</strong> &nbsp;|&nbsp;
                      বাকি: <strong className="text-red-600">{fmtAmt(inv.total - inv.amountPaid)}</strong>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* Payslip link — shown only when employee selected */}
            {form.employeeId && (
              <div className="col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Link to Payslip
                  <span className="ml-2 text-xs text-gray-400">(optional — এই payment কোন মাসের salary-র জন্য?)</span>
                </label>
                <select value={form.payslipId} onChange={e => setForm({ ...form, payslipId: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-purple-500">
                  <option value="">-- Select Payslip --</option>
                  {empPayslips.map((ps: any) => (
                    <option key={ps.id} value={ps.id}>
                      {ps.payslipNumber} — {MONTHS[ps.month - 1]} {ps.year} (Net: ৳{Number(ps.netSalary).toLocaleString()})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Amount */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Amount *</label>
              <input type="number" step="0.01" min="0" value={form.amount}
                onChange={e => setForm({ ...form, amount: e.target.value })} required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>

            {/* Reference */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Reference</label>
              <input value={form.reference} onChange={e => setForm({ ...form, reference: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>

            {/* Narration */}
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Narration / বিবরণ</label>
              <input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })}
                placeholder="যেমন: PINV-00001 এর বিপরীতে নগদ পরিশোধ"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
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

      <ConfirmDialog
        isOpen={deleteId !== null} onClose={() => setDeleteId(null)}
        onConfirm={() => deleteId && api.delete(`/payments/${deleteId}`).then(load)}
        title="Payment মুছবেন?" message="এই payment মুছলে Purchase Invoice এর amount paid ও কমে যাবে। নিশ্চিত?"
      />
    </div>
  );
};

export default Payments;
