import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, TrendingUp, TrendingDown, ArrowLeftRight } from 'lucide-react';
import api from '../../api/axios';

interface Transaction {
  id: number;
  date: string;
  type: 'receipt' | 'payment' | 'expense' | 'transfer_in' | 'transfer_out' | 'loan_received' | 'loan_given' | 'loan_repayment';
  description: string;
  reference?: string;
  amount: number;
  direction: 'credit' | 'debit';
  party?: string;
}

interface Account {
  id: number; name: string; accountNumber: string; bankName: string;
  branchName: string; type: string; openingBalance: number;
  currentBalance: number; currency: string;
}

const fmt = (n: number) => n.toLocaleString('en-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const toDate = (d: string) => new Date(d).toLocaleDateString('en-GB');

export default function BankAccountStatement() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [account,  setAccount]  = useState<Account | null>(null);
  const [txns,     setTxns]     = useState<Transaction[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [filter,   setFilter]   = useState('');

  useEffect(() => {
    if (!id) return;
    setLoading(true);

    Promise.all([
      api.get(`/bank-accounts/${id}`),
      api.get('/receipts'),
      api.get('/payments'),
      api.get('/expenses'),
      api.get('/transfers'),
      api.get('/loans'),
    ]).then(([accRes, rxRes, pyRes, exRes, trRes, lnRes]) => {
      setAccount(accRes.data);
      const accId = Number(id);
      const all: Transaction[] = [];

      // Receipts (credit)
      (rxRes.data || []).filter((r: any) => r.bankAccountId === accId).forEach((r: any) => {
        all.push({ id: r.id, date: r.date, type: 'receipt', direction: 'credit',
          description: r.description || 'Receipt', reference: r.receiptNumber,
          amount: r.amount, party: r.customer?.name });
      });

      // Payments (debit)
      (pyRes.data || []).filter((p: any) => p.bankAccountId === accId).forEach((p: any) => {
        all.push({ id: p.id, date: p.date, type: 'payment', direction: 'debit',
          description: p.description || 'Payment', reference: p.paymentNumber,
          amount: p.amount, party: p.supplier?.name || p.employee?.name });
      });

      // Expenses (debit)
      (exRes.data || []).filter((e: any) => e.bankAccountId === accId).forEach((e: any) => {
        all.push({ id: e.id, date: e.date, type: 'expense', direction: 'debit',
          description: e.description || e.category, reference: e.expenseNumber,
          amount: e.amount, party: e.paidTo });
      });

      // Transfers
      (trRes.data || []).forEach((t: any) => {
        if (t.fromAccountId === accId) {
          all.push({ id: t.id, date: t.date, type: 'transfer_out', direction: 'debit',
            description: `Transfer → ${t.toAccount?.name || ''}`,
            reference: t.transferNumber, amount: t.amount });
        }
        if (t.toAccountId === accId) {
          all.push({ id: t.id, date: t.date, type: 'transfer_in', direction: 'credit',
            description: `Transfer ← ${t.fromAccount?.name || ''}`,
            reference: t.transferNumber, amount: t.amount });
        }
      });

      // Loans
      (lnRes.data || []).filter((l: any) => l.bankAccountId === accId).forEach((l: any) => {
        const dir = l.type === 'received' ? 'credit' : 'debit';
        all.push({ id: l.id, date: l.startDate, type: l.type === 'received' ? 'loan_received' : 'loan_given',
          direction: dir, description: `Loan ${l.type === 'received' ? 'গ্রহণ' : 'প্রদান'} — ${l.partyName}`,
          reference: l.loanNumber, amount: l.principalAmount });
        // Repayments
        (l.repayments || []).forEach((r: any) => {
          if (r.bankAccountId === accId) {
            all.push({ id: r.id, date: r.date, type: 'loan_repayment',
              direction: l.type === 'received' ? 'debit' : 'credit',
              description: `Loan কিস্তি — ${l.partyName}`,
              reference: r.repaymentNumber, amount: r.amount });
          }
        });
      });

      // Sort by date descending
      all.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      setTxns(all);
    }).catch(console.error)
      .finally(() => setLoading(false));
  }, [id]);

  const filtered = txns.filter(t => {
    if (!filter) return true;
    const q = filter.toLowerCase();
    return t.description.toLowerCase().includes(q) ||
      (t.reference || '').toLowerCase().includes(q) ||
      (t.party || '').toLowerCase().includes(q);
  });

  const totalCredit = filtered.filter(t => t.direction === 'credit').reduce((s, t) => s + t.amount, 0);
  const totalDebit  = filtered.filter(t => t.direction === 'debit').reduce((s, t) => s + t.amount, 0);

  const typeLabel: Record<string, { label: string; color: string }> = {
    receipt:       { label: 'Receipt',      color: 'bg-green-100 text-green-700' },
    payment:       { label: 'Payment',      color: 'bg-red-100 text-red-700' },
    expense:       { label: 'Expense',      color: 'bg-orange-100 text-orange-700' },
    transfer_in:   { label: 'Transfer IN',  color: 'bg-red-100 text-red-700' },
    transfer_out:  { label: 'Transfer OUT', color: 'bg-purple-100 text-purple-700' },
    loan_received: { label: 'Loan গ্রহণ',   color: 'bg-teal-100 text-teal-700' },
    loan_given:    { label: 'Loan প্রদান',  color: 'bg-yellow-100 text-yellow-700' },
    loan_repayment:{ label: 'Loan কিস্তি',  color: 'bg-indigo-100 text-indigo-700' },
  };

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-red-600" />
    </div>
  );

  if (!account) return (
    <div className="text-center py-20 text-gray-400">Account পাওয়া যায়নি</div>
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <button onClick={() => navigate('/bank-accounts')}
          className="p-2 rounded-lg hover:bg-gray-100 text-gray-500">
          <ArrowLeft size={20} />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{account.name}</h1>
          <p className="text-sm text-gray-500">
            {account.type} {account.accountNumber ? `· ${account.accountNumber}` : ''} {account.bankName ? `· ${account.bankName}` : ''}
          </p>
        </div>
      </div>

      {/* Balance Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-red-50 rounded-xl p-4 border border-red-100">
          <p className="text-xs text-red-500 font-medium mb-1">Current Balance</p>
          <p className={`text-2xl font-bold ${account.currentBalance >= 0 ? 'text-red-700' : 'text-red-600'}`}>
            ৳ {fmt(account.currentBalance)}
          </p>
        </div>
        <div className="bg-green-50 rounded-xl p-4 border border-green-100">
          <p className="text-xs text-green-600 font-medium mb-1 flex items-center gap-1"><TrendingUp size={12}/> মোট জমা (Credit)</p>
          <p className="text-xl font-bold text-green-700">৳ {fmt(totalCredit)}</p>
        </div>
        <div className="bg-red-50 rounded-xl p-4 border border-red-100">
          <p className="text-xs text-red-500 font-medium mb-1 flex items-center gap-1"><TrendingDown size={12}/> মোট খরচ (Debit)</p>
          <p className="text-xl font-bold text-red-600">৳ {fmt(totalDebit)}</p>
        </div>
      </div>

      {/* Transactions */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between gap-3">
          <h2 className="font-semibold text-gray-700">Transactions ({filtered.length})</h2>
          <input value={filter} onChange={e => setFilter(e.target.value)}
            placeholder="Search..."
            className="border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-400 w-56" />
        </div>

        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-gray-400">
            <ArrowLeftRight size={36} className="mb-3 opacity-30" />
            <p className="text-sm">কোনো transaction নেই</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  {['তারিখ', 'ধরন', 'বিবরণ / Party', 'Reference', 'জমা (Credit)', 'খরচ (Debit)'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filtered.map((t, i) => (
                  <tr key={i} className="hover:bg-gray-50">
                    <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{toDate(t.date)}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${typeLabel[t.type]?.color || 'bg-gray-100 text-gray-600'}`}>
                        {typeLabel[t.type]?.label || t.type}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-gray-800">{t.description}</div>
                      {t.party && <div className="text-xs text-gray-400">{t.party}</div>}
                    </td>
                    <td className="px-4 py-3 text-gray-400 text-xs">{t.reference || '—'}</td>
                    <td className="px-4 py-3 font-semibold text-green-600 whitespace-nowrap">
                      {t.direction === 'credit' ? `৳ ${fmt(t.amount)}` : '—'}
                    </td>
                    <td className="px-4 py-3 font-semibold text-red-500 whitespace-nowrap">
                      {t.direction === 'debit' ? `৳ ${fmt(t.amount)}` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-gray-50 border-t-2 border-gray-200">
                <tr>
                  <td colSpan={4} className="px-4 py-3 text-sm font-bold text-gray-700">মোট</td>
                  <td className="px-4 py-3 font-bold text-green-700 whitespace-nowrap">৳ {fmt(totalCredit)}</td>
                  <td className="px-4 py-3 font-bold text-red-600 whitespace-nowrap">৳ {fmt(totalDebit)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
