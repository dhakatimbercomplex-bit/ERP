import React, { useEffect, useState } from 'react';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';

interface Receipt { id: number; receiptNumber: string; date: string; amount: number; description: string; reference: string; bankAccount: { name: string }; customer?: { name: string }; salesInvoice?: { invoiceNumber: string; total: number; amountPaid: number }; }
interface BankAccount { id: number; name: string; }
interface Customer { id: number; name: string; }
interface SalesInvoice { id: number; invoiceNumber: string; total: number; amountPaid: number; status: string; }

const today = new Date().toISOString().split('T')[0];
const empty = { date: today, bankAccountId: '', customerId: '', salesInvoiceId: '', amount: '', description: '', reference: '' };
const fmt = (n: number) => '৳' + Number(n || 0).toLocaleString('en-BD', { minimumFractionDigits: 2 });

const Receipts: React.FC = () => {
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [invoices, setInvoices] = useState<SalesInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [viewing, setViewing] = useState<any>(null);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>(empty);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const load = () => {
    Promise.all([api.get('/receipts'), api.get('/bank-accounts'), api.get('/customers')])
      .then(([r, b, c]) => { setReceipts(r.data); setBankAccounts(b.data); setCustomers(c.data); })
      .catch(() => {})
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  // Load invoices when customer changes
  useEffect(() => {
    if (!form.customerId) { setInvoices([]); return; }
    api.get('/sales-invoices')
      .then(r => setInvoices(r.data.filter((inv: any) =>
        inv.customerId === Number(form.customerId) &&
        inv.status !== 'CANCELLED' &&
        (inv.status !== 'PAID' || (editing && inv.id === Number(editing.salesInvoiceId)))
      )))
      .catch(() => {});
  }, [form.customerId, editing]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...empty, bankAccountId: bankAccounts[0]?.id || '' });
    setInvoices([]);
    setModal(true);
  };

  const openEdit = (r: any) => {
    setEditing(r);
    setForm({
      date:           r.date.split('T')[0],
      bankAccountId:  r.bankAccountId  || '',
      customerId:     r.customerId     || '',
      salesInvoiceId: r.salesInvoiceId || '',
      amount:         String(Number(r.amount)),
      description:    r.description || '',
      reference:      r.reference   || '',
    });
    setModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true);
    try {
      if (editing) await api.put(`/receipts/${editing.id}`, form);
      else         await api.post('/receipts', form);
      setModal(false); load();
    } catch (err: any) { alert(err.response?.data?.message || 'Error'); }
    finally { setSaving(false); }
  };

  const fmtDate = (d: string) => new Date(d).toLocaleDateString('en-BD');

  const selectedInvoice  = invoices.find(inv => inv.id === Number(form.salesInvoiceId));
  const selectedCustomer = customers.find(c => c.id === Number(form.customerId)) as any;
  const invoiceDue  = selectedInvoice ? selectedInvoice.total - selectedInvoice.amountPaid : 0;
  const enteredAmt  = Number(form.amount) || 0;
  const overpayment = selectedInvoice && enteredAmt > invoiceDue ? enteredAmt - invoiceDue : 0;

  if (loading) return <div className="flex justify-center items-center h-64"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-red-600"></div></div>;

  const totalReceived = receipts.reduce((s, r) => s + r.amount, 0);

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Receipts</h1>
          <p className="text-sm text-gray-500 mt-0.5">Customer থেকে টাকা গ্রহণ</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 bg-emerald-600 text-white px-4 py-2 rounded-lg hover:bg-emerald-700 text-sm font-medium">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4"/></svg>
          New Receipt
        </button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 gap-4 mb-4">
        <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
          <p className="text-xs text-gray-500">মোট গ্রহণ (Total Received)</p>
          <p className="text-xl font-bold text-emerald-600">{fmt(totalReceived)}</p>
        </div>
        <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
          <p className="text-xs text-gray-500">মোট Receipts</p>
          <p className="text-xl font-bold text-gray-800">{receipts.length}</p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>{['Receipt #', 'Date', 'Bank Account', 'Customer', 'Invoice', 'Narration', 'Amount', 'Actions'].map(h =>
              <th key={h} className="text-left px-4 py-3 font-semibold text-gray-600 whitespace-nowrap">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {receipts.length === 0 ? (
              <tr><td colSpan={8} className="text-center py-10 text-gray-400">কোনো receipt নেই</td></tr>
            ) : receipts.map(r => (
              <tr key={r.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-medium text-emerald-600">{r.receiptNumber}</td>
                <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{fmtDate(r.date)}</td>
                <td className="px-4 py-3 text-gray-600">{r.bankAccount?.name}</td>
                <td className="px-4 py-3 text-gray-800 font-medium">{r.customer?.name || '-'}</td>
                <td className="px-4 py-3">
                  {r.salesInvoice ? (
                    <span className="text-xs font-medium text-red-600 bg-red-50 px-2 py-0.5 rounded-full">{r.salesInvoice.invoiceNumber}</span>
                  ) : <span className="text-gray-400">-</span>}
                </td>
                <td className="px-4 py-3 text-gray-500 max-w-xs truncate">{r.description || '-'}</td>
                <td className="px-4 py-3 font-semibold text-emerald-600">{fmt(r.amount)}</td>
                <td className="px-4 py-3">
                  <div className="flex gap-1">
                    <button onClick={() => setViewing(r)} title="বিস্তারিত দেখুন" className="p-1.5 rounded hover:bg-indigo-50 text-gray-400 hover:text-indigo-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
                    </button>
                    <button onClick={() => openEdit(r)} title="সম্পাদনা" className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                    </button>
                    <button onClick={() => setDeleteId(r.id)} title="মুছুন" className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal isOpen={modal} onClose={() => setModal(false)} title={editing ? 'Receipt সম্পাদনা' : 'নতুন Receipt'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">তারিখ *</label>
              <input type="date" value={form.date} onChange={e => setForm({...form, date: e.target.value})} required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Bank Account *</label>
              <select value={form.bankAccountId} onChange={e => setForm({...form, bankAccountId: e.target.value})} required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500">
                <option value="">Select...</option>
                {bankAccounts.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Customer</label>
              <select value={form.customerId} onChange={e => setForm({...form, customerId: e.target.value, salesInvoiceId: ''})}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500">
                <option value="">None</option>
                {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Sales Invoice <span className="text-xs text-gray-400">(বাকি invoice)</span>
              </label>
              <select value={form.salesInvoiceId} onChange={e => {
                const inv = invoices.find(i => i.id === Number(e.target.value));
                const due = inv ? inv.total - inv.amountPaid : 0;
                setForm({...form, salesInvoiceId: e.target.value, amount: due > 0 ? String(due) : form.amount });
              }}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                disabled={!form.customerId}>
                <option value="">-- Invoice select করুন --</option>
                {invoices.map(inv => {
                  const due = inv.total - inv.amountPaid;
                  return (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoiceNumber} — {due > 0 ? `বাকি ${fmt(due)}` : `✅ PAID (মোট ${fmt(inv.total)})`}
                    </option>
                  );
                })}
              </select>
              {selectedInvoice && (
                <div className="mt-1.5 text-xs text-gray-500 bg-red-50 rounded px-2 py-1">
                  মোট বিল: <strong>{fmt(selectedInvoice.total)}</strong> &nbsp;|&nbsp;
                  আগে নেওয়া: <strong className="text-green-600">{fmt(selectedInvoice.amountPaid)}</strong> &nbsp;|&nbsp;
                  বাকি: <strong className="text-red-600">{fmt(invoiceDue)}</strong>
                </div>
              )}
              {selectedCustomer?.advanceBalance > 0 && (
                <div className="mt-1 text-xs bg-emerald-50 rounded px-2 py-1 text-emerald-700">
                  ✅ এই customer এর Advance Balance: <strong>{fmt(selectedCustomer.advanceBalance)}</strong> (পূর্বে অতিরিক্ত দেওয়া)
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">পরিমাণ (Amount) *</label>
              <input type="number" step="0.01" min="0" value={form.amount} onChange={e => setForm({...form, amount: e.target.value})} required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 text-right font-semibold" />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Reference</label>
              <input value={form.reference} onChange={e => setForm({...form, reference: e.target.value})}
                placeholder="Cheque no, txn id..."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            </div>
          </div>

          {/* Overpayment preview */}
          {overpayment > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-sm">
              <div className="flex items-center gap-2 text-amber-700 font-semibold mb-1">
                ⚠️ অতিরিক্ত Payment
              </div>
              <div className="text-amber-700 text-xs space-y-0.5">
                <div>Invoice এ apply হবে: <strong>{fmt(invoiceDue)}</strong> → Invoice <strong>PAID ✅</strong></div>
                <div>অতিরিক্ত <strong>{fmt(overpayment)}</strong> → Customer এর Advance Account এ জমা হবে <span className="text-red-600 font-bold">(−{fmt(overpayment)} balance দেখাবে)</span></div>
              </div>
            </div>
          )}
          {!selectedInvoice && form.customerId && enteredAmt > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-xs text-red-700">
              Invoice select না করলে পুরো <strong>{fmt(enteredAmt)}</strong> Customer Advance Account এ জমা হবে
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Narration / বিবরণ</label>
            <input value={form.description} onChange={e => setForm({...form, description: e.target.value})}
              placeholder="যেমন: INV-00001 এর বিপরীতে নগদ প্রাপ্তি"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500" />
          </div>

          <div className="flex gap-3 justify-end pt-2 border-t border-gray-100">
            <button type="button" onClick={() => setModal(false)} className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-sm bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 font-medium">
              {saving ? 'সেভ হচ্ছে...' : 'Save Receipt'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Receipt Modal */}
      {viewing && (
        <Modal isOpen={!!viewing} onClose={() => setViewing(null)} title="">
          <div className="overflow-hidden rounded-xl">
            {/* Header */}
            <div className="bg-gradient-to-r from-emerald-600 to-teal-600 px-6 py-5 -mx-6 -mt-6 mb-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-emerald-100 text-xs font-medium uppercase tracking-wider">Receipt Voucher</p>
                  <p className="text-white text-2xl font-bold mt-0.5">{viewing.receiptNumber}</p>
                </div>
                <div className="text-right">
                  <p className="text-emerald-100 text-xs">তারিখ</p>
                  <p className="text-white font-semibold">{fmtDate(viewing.date)}</p>
                </div>
              </div>
            </div>

            {/* Amount highlight */}
            <div className="bg-emerald-50 border border-emerald-100 rounded-xl px-5 py-4 mb-5 text-center">
              <p className="text-xs text-emerald-600 font-medium uppercase tracking-wide mb-1">গ্রহণকৃত পরিমাণ</p>
              <p className="text-3xl font-extrabold text-emerald-700">{fmt(viewing.amount)}</p>
            </div>

            {/* Details grid */}
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-gray-50 rounded-lg px-4 py-3">
                  <p className="text-xs text-gray-400 mb-0.5">Bank Account</p>
                  <p className="font-semibold text-gray-800">{viewing.bankAccount?.name || '-'}</p>
                </div>
                <div className="bg-gray-50 rounded-lg px-4 py-3">
                  <p className="text-xs text-gray-400 mb-0.5">Customer</p>
                  <p className="font-semibold text-gray-800">{viewing.customer?.name || <span className="text-gray-400 font-normal">N/A</span>}</p>
                </div>
              </div>

              {viewing.salesInvoice && (
                <div className="bg-red-50 border border-red-100 rounded-lg px-4 py-3">
                  <p className="text-xs text-red-400 mb-1">Linked Invoice</p>
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-red-700">{viewing.salesInvoice.invoiceNumber}</span>
                    <div className="text-xs text-gray-500 space-x-3">
                      <span>মোট: <strong className="text-gray-700">{fmt(viewing.salesInvoice.total)}</strong></span>
                      <span>বাকি: <strong className="text-red-600">{fmt(viewing.salesInvoice.total - viewing.salesInvoice.amountPaid)}</strong></span>
                    </div>
                  </div>
                </div>
              )}

              {viewing.description && (
                <div className="bg-gray-50 rounded-lg px-4 py-3">
                  <p className="text-xs text-gray-400 mb-0.5">Narration / বিবরণ</p>
                  <p className="text-gray-700">{viewing.description}</p>
                </div>
              )}

              {viewing.reference && (
                <div className="bg-gray-50 rounded-lg px-4 py-3">
                  <p className="text-xs text-gray-400 mb-0.5">Reference</p>
                  <p className="text-gray-700 font-mono">{viewing.reference}</p>
                </div>
              )}
            </div>

            {/* Footer actions */}
            <div className="flex gap-3 justify-end pt-4 mt-4 border-t border-gray-100">
              <button onClick={() => { setViewing(null); openEdit(viewing); }}
                className="flex items-center gap-1.5 px-4 py-2 text-sm border border-red-200 text-red-600 rounded-lg hover:bg-red-50">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                Edit
              </button>
              <button onClick={() => setViewing(null)}
                className="px-4 py-2 text-sm bg-gray-800 text-white rounded-lg hover:bg-gray-700">
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}

      <ConfirmDialog isOpen={deleteId !== null} onClose={() => setDeleteId(null)}
        onConfirm={() => deleteId && api.delete(`/receipts/${deleteId}`).then(load)}
        title="Receipt মুছবেন?" message="এই receipt মুছলে Invoice এর amount paid ও কমে যাবে। নিশ্চিত?" />
    </div>
  );
};

export default Receipts;
