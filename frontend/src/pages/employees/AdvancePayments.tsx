import React, { useEffect, useState } from 'react';
import { ArrowLeft, Download, TrendingUp, TrendingDown } from 'lucide-react';
import api from '../../api/axios';

interface Repayment {
  id: number; date: string; amount: number; principal: number; interest: number;
  description: string | null; bankAccount?: { name: string };
}
interface Loan {
  id: number; loanNumber: string; type: string; partyName: string;
  principalAmount: number; interestRate: number;
  weeklyDeduction?: number; startDate: string; dueDate: string | null;
  status: string; description: string | null;
  bankAccount?: { name: string };
  employee: { id: number; name: string; code: string };
  repayments: Repayment[];
  totalRepaid: number; outstanding: number;
}

const fmt = (n: number) => '৳' + Number(n).toLocaleString('en-BD', { minimumFractionDigits: 2 });
const toDate = (d: string | null) => d ? new Date(d).toLocaleDateString('en-GB') : '—';

const statusColor: Record<string, string> = {
  Active:  'bg-red-100 text-red-700',
  Partial: 'bg-yellow-100 text-yellow-700',
  Paid:    'bg-green-100 text-green-700',
};

export default function AdvancePayments() {
  const [loans, setLoans] = useState<Loan[]>([]);
  const [loading, setLoading] = useState(true);
  const [employeeFilter, setEmployeeFilter] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get('/loans?type=given');
        const data = res.data as Loan[];
        const empLoans = data.filter(l => l.employee?.id);
        if (employeeFilter) {
          setLoans(empLoans.filter(l => l.employee.id === Number(employeeFilter)));
        } else {
          setLoans(empLoans);
        }
      } catch { /* ignore */ }
      setLoading(false);
    })();
  }, [employeeFilter]);

  const totalGiven = loans.reduce((s, l) => s + l.principalAmount, 0);
  const totalRepaid = loans.reduce((s, l) => s + (l.totalRepaid || 0), 0);
  const totalOutstanding = loans.reduce((s, l) => s + (l.outstanding || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Advance Payments</h1>
          <p className="text-sm text-gray-500 mt-1">Employee advance / loan হিসাব</p>
        </div>
        <a
          href={api.defaults.baseURL ? `${api.defaults.baseURL}/loans?type=given` : '/api/loans?type=given'}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 transition-colors"
        >
          <Download className="w-4 h-4" /> Export
        </a>
      </div>

      {employeeFilter !== '' && (
        <div className="flex items-center gap-3 text-sm text-gray-600">
          <ArrowLeft className="w-4 h-4" />
          Viewing: <strong>{loans[0]?.employee.name}</strong>
          <button onClick={() => setEmployeeFilter('')} className="text-blue-600 hover:underline text-sm">
            Show all
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <TrendingDown className="w-4 h-4 text-red-500" />
            Total Given
          </div>
          <p className="text-2xl font-bold text-red-600 mt-1">{fmt(totalGiven)}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <TrendingUp className="w-4 h-4 text-green-500" />
            Total Repaid
          </div>
          <p className="text-2xl font-bold text-green-600 mt-1">{fmt(totalRepaid)}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <span className="text-yellow-600">⚠</span>
            Outstanding
          </div>
          <p className="text-2xl font-bold text-yellow-600 mt-1">{fmt(totalOutstanding)}</p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left px-4 py-3 font-semibold text-gray-600">Employee</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-600">Loan #</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-600">Date</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-600">Due Date</th>
                <th className="text-right px-4 py-3 font-semibold text-gray-600">Principal</th>
                <th className="text-right px-4 py-3 font-semibold text-gray-600">Repaid</th>
                <th className="text-right px-4 py-3 font-semibold text-gray-600">Outstanding</th>
                <th className="text-center px-4 py-3 font-semibold text-gray-600">Status</th>
                <th className="text-center px-4 py-3 font-semibold text-gray-600"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr><td colSpan={9} className="px-4 py-8 text-center text-gray-400">Loading...</td></tr>
              ) : loans.length === 0 ? (
                <tr><td colSpan={9} className="px-4 py-8 text-center text-gray-400">No advance loans found</td></tr>
              ) : loans.map(l => (
                <React.Fragment key={l.id}>
                  <tr
                    className="hover:bg-gray-50 cursor-pointer"
                    onClick={() => setEmployeeFilter(l.employee.id ? String(l.employee.id) : '')}
                  >
                    <td className="px-4 py-3">
                      <div className="font-medium text-gray-900">{l.employee?.name || '—'}</div>
                      <div className="text-xs text-gray-400">{l.employee?.code}</div>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{l.loanNumber}</td>
                    <td className="px-4 py-3 text-gray-600">{toDate(l.startDate)}</td>
                    <td className="px-4 py-3 text-gray-600">{toDate(l.dueDate)}</td>
                    <td className="px-4 py-3 text-right text-gray-900 font-medium">{fmt(l.principalAmount)}</td>
                    <td className="px-4 py-3 text-right text-green-600">{fmt(l.totalRepaid || 0)}</td>
                    <td className="px-4 py-3 text-right text-red-600 font-medium">{fmt(l.outstanding || 0)}</td>
                    <td className="px-4 py-3 text-center">
                      <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${statusColor[l.status] || 'bg-gray-100 text-gray-600'}`}>
                        {l.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <button
                        onClick={(e) => { e.stopPropagation(); setEmployeeFilter(l.employee.id ? String(l.employee.id) : ''); }}
                        className="text-blue-600 hover:text-blue-800 text-xs font-medium"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                  {l.employee && Number(employeeFilter) === l.employee.id && (
                    <tr>
                      <td colSpan={9} className="px-4 pb-4">
                        <div className="bg-gray-50 rounded-lg p-4">
                          <h4 className="text-sm font-semibold text-gray-700 mb-3">Repayment History</h4>
                          {l.repayments.length === 0 ? (
                            <p className="text-xs text-gray-400">No repayments yet</p>
                          ) : (
                            <table className="w-full text-xs">
                              <thead>
                                <tr className="text-gray-500 border-b border-gray-200">
                                  <th className="text-left py-1.5 pr-3">Date</th>
                                  <th className="text-right py-1.5 pr-3">Amount</th>
                                  <th className="text-right py-1.5 pr-3">Principal</th>
                                  <th className="text-right py-1.5 pr-3">Interest</th>
                                  <th className="text-left py-1.5">Source</th>
                                </tr>
                              </thead>
                              <tbody>
                                {l.repayments.map(r => (
                                  <tr key={r.id} className="border-b border-gray-100">
                                    <td className="py-1.5 pr-3 text-gray-600">{toDate(r.date)}</td>
                                    <td className="py-1.5 pr-3 text-right text-gray-900">{fmt(r.amount)}</td>
                                    <td className="py-1.5 pr-3 text-right text-green-600">{fmt(r.principal)}</td>
                                    <td className="py-1.5 pr-3 text-right text-orange-600">{fmt(r.interest)}</td>
                                    <td className="py-1.5 text-gray-500">{r.bankAccount?.name || 'Cash'}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}
                          {l.description && (
                            <p className="text-xs text-gray-500 mt-2 italic">{l.description}</p>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
