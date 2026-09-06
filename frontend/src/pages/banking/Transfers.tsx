import React, { useEffect, useState } from 'react';
import { ArrowRight, ArrowLeftRight, RefreshCw } from 'lucide-react';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';

const today = new Date().toISOString().split('T')[0];
const empty = { date: today, fromAccountId: '', toAccountId: '', amount: '', description: '' };

const Transfers: React.FC = () => {
  const [transfers,    setTransfers]    = useState<any[]>([]);
  const [bankAccounts, setBankAccounts] = useState<any[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [modal,        setModal]        = useState(false);
  const [form,         setForm]         = useState<any>(empty);
  const [deleteId,     setDeleteId]     = useState<number | null>(null);
  const [saving,       setSaving]       = useState(false);

  const load = () => {
    Promise.all([api.get('/transfers'), api.get('/bank-accounts')])
      .then(([t, b]) => { setTransfers(t.data); setBankAccounts(b.data); })
      .catch(err => console.error(err))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true);
    try {
      await api.post('/transfers', form);
      setModal(false); load();
    } catch (err: any) { alert(err.response?.data?.message || 'Error'); }
    finally { setSaving(false); }
  };

  const fmt     = (n: number) => '৳' + Number(n).toLocaleString('en-BD', { minimumFractionDigits: 2 });
  const fmtDate = (d: string) => new Date(d).toLocaleDateString('en-GB');

  const totalBalance = bankAccounts.reduce((s, a) => s + a.currentBalance, 0);

  if (loading) return (
    <div className="flex justify-center items-center h-64">
      <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-red-600" />
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Inter Account Transfers</h1>
          <p className="text-sm text-gray-500 mt-1">এক account থেকে অন্য account-এ টাকা স্থানান্তর</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={load} className="p-2 rounded-lg border border-gray-200 hover:bg-gray-50 text-gray-500" title="Refresh">
            <RefreshCw size={16} />
          </button>
          <button onClick={() => { setForm(empty); setModal(true); }}
            className="flex items-center gap-2 bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 text-sm font-medium">
            <ArrowLeftRight size={16} /> New Transfer
          </button>
        </div>
      </div>

      {/* Account Balance Cards — এখানেই effect দেখা যাবে */}
      <div className="bg-white rounded-xl border border-red-100 p-4">
        <div className="flex items-center justify-between mb-3">
          <p className="text-sm font-semibold text-gray-700">📊 সব Account-এর বর্তমান Balance</p>
          <span className="text-xs text-gray-400">Transfer করলে এই balance আপডেট হয়</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {bankAccounts.filter(a => a.isActive).map(acc => (
            <div key={acc.id}
              className={`rounded-lg p-3 border-2 ${acc.type === 'Cash' ? 'border-green-200 bg-green-50' : 'border-red-200 bg-red-50'}`}>
              <div className="flex items-center gap-1.5 mb-1">
                <span className={`text-xs font-bold px-1.5 py-0.5 rounded ${acc.type === 'Cash' ? 'bg-green-200 text-green-800' : 'bg-red-200 text-red-800'}`}>
                  {acc.type === 'Cash' ? 'Cash' : 'Bank'}
                </span>
              </div>
              <p className="text-xs text-gray-600 font-medium truncate" title={acc.name}>{acc.name}</p>
              <p className={`text-base font-bold mt-0.5 ${acc.currentBalance >= 0 ? (acc.type === 'Cash' ? 'text-green-700' : 'text-red-700') : 'text-red-600'}`}>
                {fmt(acc.currentBalance)}
              </p>
            </div>
          ))}
          {/* Total */}
          <div className="rounded-lg p-3 border-2 border-gray-300 bg-gray-50">
            <div className="flex items-center gap-1.5 mb-1">
              <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-gray-300 text-gray-800">Total</span>
            </div>
            <p className="text-xs text-gray-500 font-medium">সব মিলিয়ে</p>
            <p className={`text-base font-bold mt-0.5 ${totalBalance >= 0 ? 'text-gray-800' : 'text-red-600'}`}>
              {fmt(totalBalance)}
            </p>
          </div>
        </div>
        <p className="text-xs text-amber-600 mt-3 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          ⚠️ Transfer করলে <strong>Total Balance পরিবর্তন হয় না</strong> — কারণ একই টাকা এক account থেকে অন্যটায় যায়।
          শুধু individual account-এর balance পরিবর্তন হয়।
        </p>
      </div>

      {/* Transfer History */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-4 py-3 bg-gray-50 border-b border-gray-100">
          <p className="text-sm font-semibold text-gray-700">Transfer History</p>
        </div>
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              {['Transfer #', 'Date', 'From', '', 'To', 'Description', 'Amount', 'Actions'].map(h => (
                <th key={h} className="text-left px-4 py-3 font-semibold text-gray-600 text-xs uppercase whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {transfers.length === 0 ? (
              <tr>
                <td colSpan={8} className="text-center py-12 text-gray-400">
                  <ArrowLeftRight size={32} className="mx-auto mb-2 opacity-30" />
                  <p>কোনো transfer নেই</p>
                </td>
              </tr>
            ) : transfers.map(t => (
              <tr key={t.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-medium text-red-600 whitespace-nowrap">{t.transferNumber}</td>
                <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{fmtDate(t.date)}</td>
                <td className="px-4 py-3">
                  <span className="px-2 py-1 bg-red-50 text-red-700 rounded-lg text-xs font-medium whitespace-nowrap">
                    ↑ {t.fromAccount?.name}
                  </span>
                </td>
                <td className="px-2 py-3 text-gray-400">
                  <ArrowRight size={14} />
                </td>
                <td className="px-4 py-3">
                  <span className="px-2 py-1 bg-green-50 text-green-700 rounded-lg text-xs font-medium whitespace-nowrap">
                    ↓ {t.toAccount?.name}
                  </span>
                </td>
                <td className="px-4 py-3 text-gray-500">{t.description || '-'}</td>
                <td className="px-4 py-3 font-bold text-red-700 whitespace-nowrap">{fmt(t.amount)}</td>
                <td className="px-4 py-3">
                  <button onClick={() => setDeleteId(t.id)}
                    className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                    </svg>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* New Transfer Modal */}
      <Modal isOpen={modal} onClose={() => setModal(false)} title="New Transfer">
        <form onSubmit={handleSubmit} className="space-y-4">

          {/* Live balance preview */}
          {(form.fromAccountId || form.toAccountId) && (
            <div className="grid grid-cols-2 gap-3 bg-gray-50 rounded-lg p-3">
              {form.fromAccountId && (() => {
                const acc = bankAccounts.find(b => b.id === Number(form.fromAccountId));
                return acc ? (
                  <div className="text-center">
                    <p className="text-xs text-gray-500">From — বর্তমান balance</p>
                    <p className="font-bold text-red-600">{fmt(acc.currentBalance)}</p>
                    {form.amount && <p className="text-xs text-gray-400">→ হবে {fmt(acc.currentBalance - Number(form.amount))}</p>}
                  </div>
                ) : null;
              })()}
              {form.toAccountId && (() => {
                const acc = bankAccounts.find(b => b.id === Number(form.toAccountId));
                return acc ? (
                  <div className="text-center">
                    <p className="text-xs text-gray-500">To — বর্তমান balance</p>
                    <p className="font-bold text-green-600">{fmt(acc.currentBalance)}</p>
                    {form.amount && <p className="text-xs text-gray-400">→ হবে {fmt(acc.currentBalance + Number(form.amount))}</p>}
                  </div>
                ) : null;
              })()}
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Date *</label>
              <input type="date" value={form.date}
                onChange={e => setForm({...form, date: e.target.value})} required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Amount *</label>
              <input type="number" step="0.01" min="0" value={form.amount}
                onChange={e => setForm({...form, amount: e.target.value})} required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">From Account * <span className="text-red-500 text-xs">(যেখান থেকে যাবে)</span></label>
              <select value={form.fromAccountId}
                onChange={e => setForm({...form, fromAccountId: e.target.value})} required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                <option value="">Select...</option>
                {bankAccounts.map(b => (
                  <option key={b.id} value={b.id}>{b.name} — {fmt(b.currentBalance)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">To Account * <span className="text-green-600 text-xs">(যেখানে যাবে)</span></label>
              <select value={form.toAccountId}
                onChange={e => setForm({...form, toAccountId: e.target.value})} required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                <option value="">Select...</option>
                {bankAccounts.filter(b => b.id !== Number(form.fromAccountId)).map(b => (
                  <option key={b.id} value={b.id}>{b.name} — {fmt(b.currentBalance)}</option>
                ))}
              </select>
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
              <input value={form.description}
                onChange={e => setForm({...form, description: e.target.value})}
                placeholder="যেমন: office খরচের জন্য cash তুলা"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
          </div>

          <div className="flex gap-3 justify-end pt-2">
            <button type="button" onClick={() => setModal(false)}
              className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={saving}
              className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50">
              {saving ? 'Saving...' : 'Transfer করুন'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={deleteId !== null}
        onClose={() => setDeleteId(null)}
        onConfirm={() => deleteId && api.delete(`/transfers/${deleteId}`).then(() => { setDeleteId(null); load(); })}
        title="Transfer মুছুন"
        message="এই transfer মুছলে উভয় account-এর balance আগের অবস্থায় ফিরে যাবে।"
      />
    </div>
  );
};

export default Transfers;
