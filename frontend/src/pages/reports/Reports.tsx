import React, { useEffect, useState, useCallback } from 'react';
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell,
} from 'recharts';
import {
  TrendingUp, TrendingDown, DollarSign, Users, ShoppingBag,
  Wallet, FileText, Calendar, RefreshCw, Building2, Receipt,
  ArrowUpCircle, ArrowDownCircle, Scale, CreditCard, Printer, Landmark, TreePine, Truck, Wrench,
} from 'lucide-react';
import api from '../../api/axios';

// ── Print helper ─────────────────────────────────────────────────────────────
const printStyles = `
  body { font-family: Arial, sans-serif; font-size: 12px; color: #111; margin: 0; padding: 20px; }
  h1 { font-size: 18px; margin-bottom: 4px; } h2 { font-size: 14px; margin: 16px 0 6px; color: #333; }
  .meta { font-size: 11px; color: #666; margin-bottom: 16px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 11px; }
  th { background: #f3f4f6; text-align: left; padding: 6px 8px; font-size: 10px; text-transform: uppercase; border-bottom: 2px solid #d1d5db; }
  td { padding: 5px 8px; border-bottom: 1px solid #f3f4f6; }
  tfoot td { font-weight: bold; background: #fef2f2; border-top: 2px solid #fecaca; }
  .right { text-align: right; }
  .section { background: #f9fafb; padding: 10px; border-radius: 6px; margin-bottom: 12px; }
  .row { display: flex; justify-content: space-between; padding: 4px 0; border-bottom: 1px solid #f3f4f6; }
  .label { color: #555; } .value { font-weight: 600; }
  .green { color: #15803d; } .red { color: #dc2626; } .blue { color: #dc2626; }
  .badge { display: inline-block; padding: 1px 6px; border-radius: 9999px; font-size: 10px; }
  .badge-green { background: #dcfce7; color: #15803d; } .badge-yellow { background: #fef9c3; color: #854d0e; }
  .badge-blue { background: #fee2e2; color: #dc2626; } .badge-red { background: #fee2e2; color: #dc2626; }
  .summary-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 16px; }
  .summary-card { background: #f3f4f6; border-radius: 6px; padding: 10px; }
  .summary-card .title { font-size: 10px; color: #666; } .summary-card .amount { font-size: 16px; font-weight: 700; margin-top: 4px; }
  @media print { body { padding: 10px; } }
`;

const openPrint = (title: string, body: string, dateRange?: string) => {
  const w = window.open('', '_blank', 'width=900,height=700');
  if (!w) return;
  const logo = localStorage.getItem('companyLogo') || '';
  const logoHtml = logo
    ? `<img src="${logo}" alt="logo" style="height:60px;object-fit:contain;"/>`
    : '';
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"/>
    <title>${title}</title><style>${printStyles}</style></head>
    <body>
      <div style="display:flex;align-items:center;gap:16px;margin-bottom:4px;">
        ${logoHtml}
        <div><h1 style="margin:0">${title}</h1></div>
      </div>
      <div class="meta">DHAKA TIMBER COMPLEX &nbsp;|&nbsp; ${dateRange || new Date().toLocaleDateString('en-BD')} &nbsp;|&nbsp; Generated: ${new Date().toLocaleString('en-BD')}</div>
      <hr style="border:none;border-top:1px solid #e5e7eb;margin:10px 0 16px"/>
      ${body}
      <script>window.onload=()=>{window.print();}</script>
    </body></html>`);
  w.document.close();
};

// ── Types ────────────────────────────────────────────────────────────────────
interface PLData {
  summary: {
    revenue: number; cogs: number; grossProfit: number;
    expenses: { salaries: number; depreciation: number; other: number; total: number; breakdown: { category: string; amount: number }[] };
    netProfit: number;
    grossMargin: number; netMargin: number;
  };
  products: { id: number; name: string; code: string; category: string | null; qty: number; revenue: number; cost: number; grossProfit: number; margin: number }[];
  monthly: { month: string; revenue: number; cogs: number; expenses: number; grossProfit: number; netProfit: number }[];
  counts: { invoices: number; products: number; payslips: number };
}
interface BSData {
  assets: {
    current: { bankAccounts: { name: string; type: string; balance: number }[]; cashTotal: number; receivables: number; inventoryValue: number; inventoryItems: { name: string; value: number }[]; total: number };
    fixed: { items: { name: string; category: string | null; bookValue: number }[]; total: number };
    total: number;
  };
  liabilities: { payables: number; total: number };
  equity: { total: number };
}
interface CustomerRow { id: number; name: string; phone: string; invoiceCount: number; subtotal: number; tax: number; discount: number; total: number; amountPaid: number; balance: number; receipts: number; }
interface SupplierRow  { id: number; name: string; phone: string; invoiceCount: number; total: number; amountPaid: number; balance: number; payments: number; }
interface ReceiptsData {
  total: number; count: number;
  byAccount: { accountName: string; type: string; total: number; count: number }[];
  monthly: { month: string; total: number }[];
  recent: { id: number; receiptNumber: string; date: string; amount: number; accountName: string; customerName: string; description?: string }[];
}
interface PayrollData {
  summary: { totalBasic: number; totalAllowances: number; totalDeductions: number; totalNet: number; count: number };
  byMonth: { label: string; basic: number; allowances: number; deductions: number; net: number; count: number }[];
  byEmployee: { name: string; department: string; designation: string; basic: number; allowances: number; deductions: number; net: number; count: number }[];
  statusBreakdown: { draft: number; approved: number; paid: number };
}
interface ExpenseData {
  total: number; count: number;
  byCategory: { category: string; total: number; count: number }[];
  monthly: { month: string; total: number }[];
  byAccount: { name: string; total: number; count: number }[];
  expenses: { id: number; expenseNumber: string; date: string; category: string; description?: string; amount: number; paidTo?: string; accountName: string }[];
}
interface LoanReportData {
  summary: { givenCount: number; givenTotal: number; givenOutstanding: number; receivedCount: number; receivedTotal: number; receivedOutstanding: number };
  given:    any[];
  received: any[];
}
interface CashFlowData {
  inflows:  { receipts: number; loanReceived: number; loanRepayBack: number };
  outflows: { payments: number; expenses: number; loanGiven: number; salaries: number; loanRepayPaid: number };
  netInflow: number; netOutflow: number; netCash: number;
  monthly: { month: string; inflow: number; outflow: number; net: number }[];
  details: { receipts: number; payments: number; expenses: number; loanGiven: number; loanReceived: number; payslips: number };
}
interface TrialBalanceData {
  rows: { code: string; name: string; type: string; debit: number; credit: number }[];
  totalDebit: number; totalCredit: number; balanced: boolean;
}
interface BankAccount { id: number; name: string; type: string; currentBalance: number; bankName?: string; accountNumber?: string; }
interface BankTxn { date: string; type: string; reference: string; description: string; debit: number | null; credit: number | null; balance: number; }
interface BankStatementData {
  accounts: BankAccount[];
  account?: BankAccount;
  transactions: BankTxn[];
  openingBalance: number;
  closingBalance: number;
  totalDebit: number;
  totalCredit: number;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
const fmt = (n: number) => (n ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtShort = (n: number) => {
  if (Math.abs(n) >= 1_000_000) return `৳${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000)     return `৳${(n / 1_000).toFixed(0)}K`;
  return `৳${n.toFixed(0)}`;
};
const today = new Date().toISOString().split('T')[0];
const janFirst = `${new Date().getFullYear()}-01-01`;
const PIE_COLORS = ['#3b82f6','#10b981','#f59e0b','#ef4444','#8b5cf6','#06b6d4'];

const TABS = [
  { key: 'cashflow', label: 'Cash Flow',            icon: ArrowUpCircle   },
  { key: 'bank',     label: 'Bank Statement',       icon: Landmark        },
  { key: 'expense',  label: 'Expense Report',       icon: Receipt         },
  { key: 'loan',     label: 'Loan Report',          icon: CreditCard      },
  { key: 'pl',       label: 'Profit & Loss',        icon: TrendingUp      },
  { key: 'bs',       label: 'Balance Sheet',        icon: Building2       },
  { key: 'trial',    label: 'Trial Balance',        icon: Scale           },
  { key: 'customers',label: 'Customer Summary',     icon: Users           },
  { key: 'suppliers',label: 'Supplier Summary',     icon: ShoppingBag     },
  { key: 'receipts', label: 'Total Received',       icon: Wallet          },
  { key: 'payroll',  label: 'Payroll Summary',      icon: FileText        },
  { key: 'wood',     label: 'Wood Usage',           icon: TreePine        },
  { key: 'itemSales', label: 'Item Sales Report',    icon: ShoppingBag     },
  { key: 'delivery',     label: 'Delivery Notes',   icon: Truck           },
  { key: 'fixedAssets',  label: 'Fixed Assets',     icon: Wrench          },
] as const;
type TabKey = typeof TABS[number]['key'];

// ── Card component ────────────────────────────────────────────────────────────
const Card = ({ label, value, sub, color = 'blue', icon: Icon }: { label: string; value: string | number; sub?: string; color?: string; icon?: any }) => (
  <div className="bg-white rounded-xl border border-gray-200 p-4">
    <div className="flex items-center justify-between mb-2">
      <p className="text-sm text-gray-500">{label}</p>
      {Icon && <div className={`w-8 h-8 bg-${color}-50 rounded-lg flex items-center justify-center`}><Icon size={16} className={`text-${color}-600`}/></div>}
    </div>
    <p className={`text-xl font-bold text-${color}-600`}>{value}</p>
    {sub && <p className="text-xs text-gray-400 mt-1">{sub}</p>}
  </div>
);

// ── Section header ────────────────────────────────────────────────────────────
const SectionTitle = ({ children }: { children: React.ReactNode }) => (
  <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide border-b border-gray-100 pb-2 mb-3">{children}</h3>
);

export default function Reports() {
  const [activeTab, setActiveTab] = useState<TabKey>('cashflow');
  const [startDate, setStartDate] = useState(janFirst);
  const [endDate,   setEndDate]   = useState(today);
  const [bsDate,    setBsDate]    = useState(today);
  const [loading,   setLoading]   = useState(false);

  const [pl,        setPL]        = useState<PLData | null>(null);
  const [bs,        setBS]        = useState<BSData | null>(null);
  const [customers, setCustomers] = useState<{ rows: CustomerRow[]; totals: any } | null>(null);
  const [suppliers, setSuppliers] = useState<{ rows: SupplierRow[]; totals: any } | null>(null);
  const [receipts,  setReceipts]  = useState<ReceiptsData | null>(null);
  const [payroll,   setPayroll]   = useState<PayrollData | null>(null);
  const [expense,   setExpense]   = useState<ExpenseData | null>(null);
  const [loanRpt,   setLoanRpt]   = useState<LoanReportData | null>(null);
  const [woodRpt,        setWoodRpt]        = useState<any | null>(null);
  const [selectedWood,   setSelectedWood]   = useState('');
  const [itemSalesRpt,   setItemSalesRpt]   = useState<any[] | null>(null);
  const [selectedItem,   setSelectedItem]   = useState('');
  const [deliveryRpt,    setDeliveryRpt]    = useState<any | null>(null);
  const [deliveryFilter, setDeliveryFilter] = useState('');
  const [fixedAssetsRpt, setFixedAssetsRpt] = useState<any | null>(null);
  const [cashflow,  setCashflow]  = useState<CashFlowData | null>(null);
  const [trial,     setTrial]     = useState<TrialBalanceData | null>(null);
  const [bankStmt,  setBankStmt]  = useState<BankStatementData | null>(null);
  const [bankAccId, setBankAccId] = useState<number | ''>('');

  const loadTab = useCallback(async (tab: TabKey, overrideAccId?: number | '') => {
    setLoading(true);
    try {
      const q = `startDate=${startDate}&endDate=${endDate}`;
      if      (tab === 'pl')        { const r = await api.get(`/reports/profit-loss?${q}`);       setPL(r.data); }
      else if (tab === 'bs')        { const r = await api.get(`/reports/balance-sheet?date=${bsDate}`); setBS(r.data); }
      else if (tab === 'customers') { const r = await api.get(`/reports/customer-summary?${q}`);  setCustomers(r.data); }
      else if (tab === 'suppliers') { const r = await api.get(`/reports/supplier-summary?${q}`);  setSuppliers(r.data); }
      else if (tab === 'receipts')  { const r = await api.get(`/reports/receipts-summary?${q}`);  setReceipts(r.data); }
      else if (tab === 'payroll')   { const r = await api.get(`/reports/payroll-summary?${q}`);   setPayroll(r.data); }
      else if (tab === 'expense')   { const r = await api.get(`/reports/expense-report?${q}`);    setExpense(r.data); }
      else if (tab === 'loan')      { const r = await api.get(`/reports/loan-report`);             setLoanRpt(r.data); }
      else if (tab === 'wood')      { const r = await api.get(`/reports/wood-usage?from=${startDate}&to=${endDate}`); setWoodRpt(r.data); }
      else if (tab === 'itemSales') { const r = await api.get(`/reports/item-sales?from=${startDate}&to=${endDate}`); setItemSalesRpt(r.data); }
      else if (tab === 'delivery')    { const r = await api.get(`/reports/delivery?from=${startDate}&to=${endDate}`);    setDeliveryRpt(r.data); }
      else if (tab === 'fixedAssets') { const r = await api.get('/reports/fixed-assets'); setFixedAssetsRpt(r.data); }
      else if (tab === 'cashflow')  { const r = await api.get(`/reports/cash-flow?${q}`);          setCashflow(r.data); }
      else if (tab === 'trial')     { const r = await api.get(`/reports/trial-balance?date=${bsDate}`); setTrial(r.data); }
      else if (tab === 'bank')      {
        const accId = overrideAccId !== undefined ? overrideAccId : bankAccId;
        const r = await api.get(`/reports/bank-statement?${q}${accId ? `&accountId=${accId}` : ''}`);
        setBankStmt(r.data);
      }
    } finally { setLoading(false); }
  }, [startDate, endDate, bsDate, bankAccId]);

  useEffect(() => { loadTab(activeTab); }, [activeTab, loadTab]);

  const handleTabChange = (tab: TabKey) => { setActiveTab(tab); };
  const refresh = () => loadTab(activeTab);

  const dateRange = `${startDate} to ${endDate}`;

  const handlePrint = () => {
    const f = fmt;
    const dr = activeTab === 'bs' || activeTab === 'trial' ? `As of ${bsDate}` : dateRange;

    if (activeTab === 'pl' && pl) {
      openPrint('Profit & Loss Statement (Delivery ভিত্তিক)', `
        <div class="summary-grid">
          <div class="summary-card"><div class="title">Revenue</div><div class="amount green">৳ ${f(pl.summary.revenue)}</div></div>
          <div class="summary-card"><div class="title">Gross Profit</div><div class="amount blue">৳ ${f(pl.summary.grossProfit)} (${pl.summary.grossMargin.toFixed(1)}%)</div></div>
          <div class="summary-card"><div class="title">Net Profit</div><div class="amount ${pl.summary.netProfit>=0?'green':'red'}">৳ ${f(pl.summary.netProfit)} (${pl.summary.netMargin.toFixed(1)}%)</div></div>
        </div>
        <h2>Income Statement</h2>
        <table><tbody>
          <tr><td>Revenue (Delivered Products)</td><td class="right green">৳ ${f(pl.summary.revenue)}</td></tr>
          <tr><td>&nbsp;&nbsp;Cost of Goods Sold</td><td class="right red">- ৳ ${f(pl.summary.cogs)}</td></tr>
          <tr><td><b>Gross Profit (${pl.summary.grossMargin.toFixed(1)}%)</b></td><td class="right blue"><b>৳ ${f(pl.summary.grossProfit)}</b></td></tr>
          ${pl.summary.expenses.salaries > 0 ? `<tr><td>&nbsp;&nbsp;বেতন (Salaries)</td><td class="right red">- ৳ ${f(pl.summary.expenses.salaries)}</td></tr>` : ''}
          ${pl.summary.expenses.depreciation > 0 ? `<tr><td>&nbsp;&nbsp;Depreciation</td><td class="right red">- ৳ ${f(pl.summary.expenses.depreciation)}</td></tr>` : ''}
          ${pl.summary.expenses.breakdown.map((cat: any) => `<tr><td>&nbsp;&nbsp;${cat.category}</td><td class="right red">- ৳ ${f(cat.amount)}</td></tr>`).join('')}
          <tr><td>&nbsp;&nbsp;<b>মোট Expenses</b></td><td class="right red">- ৳ ${f(pl.summary.expenses.total)}</td></tr>
          <tr style="background:#f0fdf4"><td><b>Net Profit / (Loss) (${pl.summary.netMargin.toFixed(1)}%)</b></td><td class="right ${pl.summary.netProfit>=0?'green':'red'}"><b>৳ ${f(pl.summary.netProfit)}</b></td></tr>
        </tbody></table>
        ${pl.monthly.length>0?`<h2>মাসওয়ারি Breakdown</h2>
        <table><thead><tr><th>Month</th><th class="right">Revenue</th><th class="right">COGS</th><th class="right">Expenses</th><th class="right">Net Profit</th></tr></thead>
        <tbody>${pl.monthly.map(m=>`<tr><td>${m.month}</td><td class="right">৳ ${f(m.revenue)}</td><td class="right">৳ ${f(m.cogs)}</td><td class="right">৳ ${f(m.expenses)}</td><td class="right ${m.netProfit>=0?'green':'red'}">৳ ${f(m.netProfit)}</td></tr>`).join('')}</tbody></table>`:''}`
      , dr);

    } else if (activeTab === 'bs' && bs) {
      openPrint('Balance Sheet', `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
          <div><h2>Assets</h2>
            <table><tbody>
              ${bs.assets.current.bankAccounts.map(b=>`<tr><td>&nbsp;&nbsp;${b.name} (${b.type})</td><td class="right">৳ ${f(b.balance)}</td></tr>`).join('')}
              <tr><td>&nbsp;&nbsp;Accounts Receivable</td><td class="right">৳ ${f(bs.assets.current.receivables)}</td></tr>
              <tr><td>&nbsp;&nbsp;Inventory</td><td class="right">৳ ${f(bs.assets.current.inventoryValue)}</td></tr>
              <tr style="background:#fef2f2"><td><b>Total Current Assets</b></td><td class="right blue"><b>৳ ${f(bs.assets.current.total)}</b></td></tr>
              ${bs.assets.fixed.items.map(a=>`<tr><td>&nbsp;&nbsp;${a.name}</td><td class="right">৳ ${f(a.bookValue)}</td></tr>`).join('')}
              <tr style="background:#fef2f2"><td><b>Total Fixed Assets</b></td><td class="right blue"><b>৳ ${f(bs.assets.fixed.total)}</b></td></tr>
              <tr style="background:#fee2e2"><td><b>TOTAL ASSETS</b></td><td class="right blue"><b>৳ ${f(bs.assets.total)}</b></td></tr>
            </tbody></table>
          </div>
          <div><h2>Liabilities & Equity</h2>
            <table><tbody>
              <tr><td>&nbsp;&nbsp;Accounts Payable</td><td class="right">৳ ${f(bs.liabilities.payables)}</td></tr>
              <tr style="background:#fff1f2"><td><b>Total Liabilities</b></td><td class="right red"><b>৳ ${f(bs.liabilities.total)}</b></td></tr>
              <tr style="background:#f0fdf4"><td><b>Total Equity</b></td><td class="right green"><b>৳ ${f(bs.equity.total)}</b></td></tr>
              <tr style="background:#fee2e2"><td><b>TOTAL LIABILITIES + EQUITY</b></td><td class="right red"><b>৳ ${f(bs.liabilities.total+bs.equity.total)}</b></td></tr>
            </tbody></table>
          </div>
        </div>`, dr);

    } else if (activeTab === 'cashflow' && cashflow) {
      openPrint('Cash Flow Statement', `
        <div class="summary-grid">
          <div class="summary-card"><div class="title">মোট Inflow</div><div class="amount green">৳ ${f(cashflow.netInflow)}</div></div>
          <div class="summary-card"><div class="title">মোট Outflow</div><div class="amount red">৳ ${f(cashflow.netOutflow)}</div></div>
          <div class="summary-card"><div class="title">Net Cash Flow</div><div class="amount ${cashflow.netCash>=0?'green':'red'}">৳ ${f(cashflow.netCash)}</div></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
          <div><h2>Cash Inflows</h2>
            <table><tbody>
              <tr><td>Customer Receipts</td><td class="right green">৳ ${f(cashflow.inflows.receipts)}</td></tr>
              <tr><td>Loan গ্রহণ (নতুন)</td><td class="right green">৳ ${f(cashflow.inflows.loanReceived)}</td></tr>
              <tr><td>Loan পরিশোধ পাওয়া</td><td class="right green">৳ ${f(cashflow.inflows.loanRepayBack)}</td></tr>
              <tr style="background:#f0fdf4"><td><b>মোট Inflow</b></td><td class="right green"><b>৳ ${f(cashflow.netInflow)}</b></td></tr>
            </tbody></table>
          </div>
          <div><h2>Cash Outflows</h2>
            <table><tbody>
              <tr><td>Supplier Payments</td><td class="right red">৳ ${f(cashflow.outflows.payments)}</td></tr>
              <tr><td>Expenses</td><td class="right red">৳ ${f(cashflow.outflows.expenses)}</td></tr>
              <tr><td>বেতন (Salary)</td><td class="right red">৳ ${f(cashflow.outflows.salaries)}</td></tr>
              <tr><td>Loan প্রদান (নতুন)</td><td class="right red">৳ ${f(cashflow.outflows.loanGiven)}</td></tr>
              <tr><td>Loan পরিশোধ করা</td><td class="right red">৳ ${f(cashflow.outflows.loanRepayPaid)}</td></tr>
              <tr style="background:#fff1f2"><td><b>মোট Outflow</b></td><td class="right red"><b>৳ ${f(cashflow.netOutflow)}</b></td></tr>
            </tbody></table>
          </div>
        </div>
        ${cashflow.monthly.length>0?`<h2>মাসিক Cash Flow</h2>
        <table><thead><tr><th>Month</th><th class="right">Inflow</th><th class="right">Outflow</th><th class="right">Net</th></tr></thead>
        <tbody>${cashflow.monthly.map(m=>`<tr><td>${m.month}</td><td class="right green">৳ ${f(m.inflow)}</td><td class="right red">৳ ${f(m.outflow)}</td><td class="right ${m.net>=0?'green':'red'}">৳ ${f(m.net)}</td></tr>`).join('')}</tbody></table>`:''}`
      , dr);

    } else if (activeTab === 'expense' && expense) {
      openPrint('Expense Report', `
        <div class="summary-grid">
          <div class="summary-card"><div class="title">মোট খরচ</div><div class="amount red">৳ ${f(expense.total)}</div></div>
          <div class="summary-card"><div class="title">Transactions</div><div class="amount blue">${expense.count}টি</div></div>
          <div class="summary-card"><div class="title">Categories</div><div class="amount blue">${expense.byCategory.length}টি</div></div>
        </div>
        <h2>Category অনুযায়ী খরচ</h2>
        <table><thead><tr><th>Category</th><th class="right">Amount</th><th class="right">Count</th><th class="right">%</th></tr></thead>
        <tbody>${expense.byCategory.map(c=>`<tr><td>${c.category}</td><td class="right red">৳ ${f(c.total)}</td><td class="right">${c.count}</td><td class="right">${expense.total>0?((c.total/expense.total)*100).toFixed(1):0}%</td></tr>`).join('')}</tbody>
        <tfoot><tr><td>মোট</td><td class="right">৳ ${f(expense.total)}</td><td class="right">${expense.count}</td><td class="right">100%</td></tr></tfoot></table>
        <h2>বিস্তারিত তালিকা</h2>
        <table><thead><tr><th>#</th><th>তারিখ</th><th>Category</th><th>বিবরণ</th><th>Paid To</th><th>Account</th><th class="right">Amount</th></tr></thead>
        <tbody>${expense.expenses.map((e,i)=>`<tr><td>${i+1}</td><td>${new Date(e.date).toLocaleDateString('en-BD')}</td><td>${e.category}</td><td>${e.description||'—'}</td><td>${e.paidTo||'—'}</td><td>${e.accountName}</td><td class="right red">৳ ${f(e.amount)}</td></tr>`).join('')}</tbody>
        <tfoot><tr><td colspan="6"><b>মোট</b></td><td class="right"><b>৳ ${f(expense.total)}</b></td></tr></tfoot></table>`
      , dr);

    } else if (activeTab === 'loan' && loanRpt) {
      openPrint('Loan Report', `
        <div class="summary-grid">
          <div class="summary-card"><div class="title">Loan প্রদান (দেওয়া)</div><div class="amount blue">৳ ${f(loanRpt.summary.givenTotal)}</div></div>
          <div class="summary-card"><div class="title">বকেয়া (পাওনা)</div><div class="amount green">৳ ${f(loanRpt.summary.givenOutstanding)}</div></div>
          <div class="summary-card"><div class="title">Loan গ্রহণ (নেওয়া)</div><div class="amount red">৳ ${f(loanRpt.summary.receivedTotal)}</div></div>
        </div>
        ${loanRpt.given.length>0?`<h2>Loan প্রদান — Current Asset</h2>
        <table><thead><tr><th>Loan No</th><th>পক্ষ</th><th>Employee</th><th class="right">মূলধন</th><th class="right">পরিশোধিত</th><th class="right">বকেয়া</th><th>Status</th></tr></thead>
        <tbody>${loanRpt.given.map((l:any)=>`<tr><td>${l.loanNumber}</td><td>${l.partyName}</td><td>${l.employee?.name||'—'}</td><td class="right">৳ ${f(l.principalAmount)}</td><td class="right green">৳ ${f(l.totalPaid)}</td><td class="right blue">৳ ${f(l.outstanding)}</td><td>${l.status}</td></tr>`).join('')}</tbody>
        <tfoot><tr><td colspan="3">মোট</td><td class="right">৳ ${f(loanRpt.summary.givenTotal)}</td><td class="right">৳ ${f(loanRpt.summary.givenTotal-loanRpt.summary.givenOutstanding)}</td><td class="right">৳ ${f(loanRpt.summary.givenOutstanding)}</td><td></td></tr></tfoot></table>`:''}
        ${loanRpt.received.length>0?`<h2>Loan গ্রহণ — Liability</h2>
        <table><thead><tr><th>Loan No</th><th>পক্ষ</th><th>Account</th><th class="right">মূলধন</th><th class="right">পরিশোধিত</th><th class="right">বকেয়া</th><th>Status</th></tr></thead>
        <tbody>${loanRpt.received.map((l:any)=>`<tr><td>${l.loanNumber}</td><td>${l.partyName}</td><td>${l.bankAccount?.name}</td><td class="right">৳ ${f(l.principalAmount)}</td><td class="right green">৳ ${f(l.totalPaid)}</td><td class="right red">৳ ${f(l.outstanding)}</td><td>${l.status}</td></tr>`).join('')}</tbody>
        <tfoot><tr><td colspan="3">মোট</td><td class="right">৳ ${f(loanRpt.summary.receivedTotal)}</td><td class="right">৳ ${f(loanRpt.summary.receivedTotal-loanRpt.summary.receivedOutstanding)}</td><td class="right">৳ ${f(loanRpt.summary.receivedOutstanding)}</td><td></td></tr></tfoot></table>`:''}`
      );

    } else if (activeTab === 'customers' && customers) {
      openPrint('Customer Summary', `
        <table><thead><tr><th>#</th><th>Customer</th><th>Phone</th><th class="right">Invoices</th><th class="right">Total</th><th class="right">Paid</th><th class="right">Balance</th></tr></thead>
        <tbody>${customers.rows.map((r,i)=>`<tr><td>${i+1}</td><td>${r.name}</td><td>${r.phone||'—'}</td><td class="right">${r.invoiceCount}</td><td class="right">৳ ${f(r.total)}</td><td class="right green">৳ ${f(r.amountPaid)}</td><td class="right red">৳ ${f(r.balance)}</td></tr>`).join('')}</tbody>
        <tfoot><tr><td colspan="3">মোট</td><td class="right">${customers.totals.invoiceCount}</td><td class="right">৳ ${f(customers.totals.total)}</td><td class="right green">৳ ${f(customers.totals.amountPaid)}</td><td class="right red">৳ ${f(customers.totals.balance)}</td></tr></tfoot></table>`
      , dr);

    } else if (activeTab === 'suppliers' && suppliers) {
      openPrint('Supplier Summary', `
        <table><thead><tr><th>#</th><th>Supplier</th><th>Phone</th><th class="right">Invoices</th><th class="right">Total</th><th class="right">Paid</th><th class="right">Balance</th></tr></thead>
        <tbody>${suppliers.rows.map((r,i)=>`<tr><td>${i+1}</td><td>${r.name}</td><td>${r.phone||'—'}</td><td class="right">${r.invoiceCount}</td><td class="right">৳ ${f(r.total)}</td><td class="right green">৳ ${f(r.amountPaid)}</td><td class="right red">৳ ${f(r.balance)}</td></tr>`).join('')}</tbody>
        <tfoot><tr><td colspan="3">মোট</td><td class="right">${suppliers.totals.invoiceCount}</td><td class="right">৳ ${f(suppliers.totals.total)}</td><td class="right green">৳ ${f(suppliers.totals.amountPaid)}</td><td class="right red">৳ ${f(suppliers.totals.balance)}</td></tr></tfoot></table>`
      , dr);

    } else if (activeTab === 'receipts' && receipts) {
      openPrint('Total Received — Receipts Summary', `
        <div class="summary-grid">
          <div class="summary-card"><div class="title">মোট প্রাপ্তি</div><div class="amount green">৳ ${f(receipts.total)}</div></div>
          <div class="summary-card"><div class="title">Transactions</div><div class="amount blue">${receipts.count}টি</div></div>
          <div class="summary-card"><div class="title">Accounts</div><div class="amount blue">${receipts.byAccount.length}টি</div></div>
        </div>
        <h2>Account অনুযায়ী</h2>
        <table><thead><tr><th>Account</th><th>Type</th><th class="right">Transactions</th><th class="right">Amount</th></tr></thead>
        <tbody>${receipts.byAccount.map(a=>`<tr><td>${a.accountName}</td><td>${a.type}</td><td class="right">${a.count}</td><td class="right green">৳ ${f(a.total)}</td></tr>`).join('')}</tbody>
        <tfoot><tr><td colspan="2">মোট</td><td class="right">${receipts.count}</td><td class="right">৳ ${f(receipts.total)}</td></tr></tfoot></table>`
      , dr);

    } else if (activeTab === 'payroll' && payroll) {
      openPrint('Payroll Summary', `
        <div class="summary-grid">
          <div class="summary-card"><div class="title">মোট Basic</div><div class="amount blue">৳ ${f(payroll.summary.totalBasic)}</div></div>
          <div class="summary-card"><div class="title">মোট Allowances</div><div class="amount green">৳ ${f(payroll.summary.totalAllowances)}</div></div>
          <div class="summary-card"><div class="title">মোট Net Salary</div><div class="amount blue">৳ ${f(payroll.summary.totalNet)}</div></div>
        </div>
        <h2>Employee অনুযায়ী</h2>
        <table><thead><tr><th>#</th><th>Employee</th><th>Department</th><th class="right">Basic</th><th class="right">Allowances</th><th class="right">Deductions</th><th class="right">Net Salary</th></tr></thead>
        <tbody>${payroll.byEmployee.map((e,i)=>`<tr><td>${i+1}</td><td>${e.name}</td><td>${e.department||'—'}</td><td class="right">৳ ${f(e.basic)}</td><td class="right green">৳ ${f(e.allowances)}</td><td class="right red">৳ ${f(e.deductions)}</td><td class="right blue">৳ ${f(e.net)}</td></tr>`).join('')}</tbody>
        <tfoot><tr><td colspan="3">মোট</td><td class="right">৳ ${f(payroll.summary.totalBasic)}</td><td class="right">৳ ${f(payroll.summary.totalAllowances)}</td><td class="right">৳ ${f(payroll.summary.totalDeductions)}</td><td class="right">৳ ${f(payroll.summary.totalNet)}</td></tr></tfoot></table>`
      , dr);

    } else if (activeTab === 'trial' && trial) {
      openPrint('Trial Balance', `
        <div class="summary-grid">
          <div class="summary-card"><div class="title">মোট Debit</div><div class="amount blue">৳ ${f(trial.totalDebit)}</div></div>
          <div class="summary-card"><div class="title">মোট Credit</div><div class="amount green">৳ ${f(trial.totalCredit)}</div></div>
          <div class="summary-card"><div class="title">Status</div><div class="amount ${trial.balanced?'green':'red'}">${trial.balanced?'✅ Balanced':'⚠️ Unbalanced'}</div></div>
        </div>
        <table><thead><tr><th>Code</th><th>Account Name</th><th>Type</th><th class="right">Debit (৳)</th><th class="right">Credit (৳)</th></tr></thead>
        <tbody>${trial.rows.map(r=>`<tr><td>${r.code}</td><td>${r.name}</td><td>${r.type}</td><td class="right blue">${r.debit>0?`৳ ${f(r.debit)}`:'—'}</td><td class="right green">${r.credit>0?`৳ ${f(r.credit)}`:'—'}</td></tr>`).join('')}</tbody>
        <tfoot><tr><td colspan="3">TOTAL</td><td class="right blue">৳ ${f(trial.totalDebit)}</td><td class="right green">৳ ${f(trial.totalCredit)}</td></tr></tfoot></table>`
      , dr);

    } else if (activeTab === 'bank' && bankStmt && bankStmt.account) {
      openPrint(`Bank Statement — ${bankStmt.account.name}`, `
        <div class="summary-grid">
          <div class="summary-card"><div class="title">Opening Balance</div><div class="amount blue">৳ ${f(bankStmt.openingBalance)}</div></div>
          <div class="summary-card"><div class="title">মোট Credit (IN)</div><div class="amount green">৳ ${f(bankStmt.totalCredit)}</div></div>
          <div class="summary-card"><div class="title">মোট Debit (OUT)</div><div class="amount red">৳ ${f(bankStmt.totalDebit)}</div></div>
          <div class="summary-card"><div class="title">Closing Balance</div><div class="amount ${bankStmt.closingBalance>=0?'blue':'red'}">৳ ${f(bankStmt.closingBalance)}</div></div>
          <div class="summary-card"><div class="title">Transactions</div><div class="amount blue">${bankStmt.transactions.length}টি</div></div>
          <div class="summary-card"><div class="title">Account Type</div><div class="amount blue">${bankStmt.account.type}</div></div>
        </div>
        <h2>Transaction Details</h2>
        <table><thead><tr><th>তারিখ</th><th>Type</th><th>Reference</th><th>বিবরণ</th><th class="right">Debit (OUT)</th><th class="right">Credit (IN)</th><th class="right">Balance</th></tr></thead>
        <tbody>
          <tr style="background:#fef2f2"><td colspan="4"><b>Opening Balance</b></td><td></td><td></td><td class="right blue"><b>৳ ${f(bankStmt.openingBalance)}</b></td></tr>
          ${bankStmt.transactions.map(t=>`<tr><td>${new Date(t.date).toLocaleDateString('en-GB')}</td><td><span class="badge ${t.credit?'badge-green':'badge-red'}">${t.type}</span></td><td>${t.reference||'—'}</td><td>${t.description}</td><td class="right red">${t.debit?`৳ ${f(t.debit)}`:'—'}</td><td class="right green">${t.credit?`৳ ${f(t.credit)}`:'—'}</td><td class="right ${t.balance>=0?'blue':'red'}">৳ ${f(t.balance)}</td></tr>`).join('')}
        </tbody>
        <tfoot><tr><td colspan="4">Closing Balance</td><td class="right red">৳ ${f(bankStmt.totalDebit)}</td><td class="right green">৳ ${f(bankStmt.totalCredit)}</td><td class="right ${bankStmt.closingBalance>=0?'blue':'red'}">৳ ${f(bankStmt.closingBalance)}</td></tr></tfoot></table>`
      , dr);
    }
  };

  const printProductPL = () => {
    if (!pl || pl.products.length === 0) return;
    const f = fmt;
    openPrint('Product ভিত্তিক লাভ/লোকসান', `
      <div class="summary-grid">
        <div class="summary-card"><div class="title">মোট Revenue</div><div class="amount green">৳ ${f(pl.summary.revenue)}</div></div>
        <div class="summary-card"><div class="title">মোট COGS</div><div class="amount" style="color:#d97706">৳ ${f(pl.summary.cogs)}</div></div>
        <div class="summary-card"><div class="title">Gross Profit</div><div class="amount blue">৳ ${f(pl.summary.grossProfit)} (${pl.summary.grossMargin.toFixed(1)}%)</div></div>
      </div>
      <h2>Product ভিত্তিক লাভ/লোকসান (Production Cost ভিত্তিক)</h2>
      <table>
        <thead><tr>
          <th>Code</th><th>Product</th><th>Category</th>
          <th class="right">Qty</th><th class="right">Revenue</th>
          <th class="right">Production Cost</th><th class="right">Gross Profit</th><th class="right">Margin</th>
        </tr></thead>
        <tbody>
          ${pl.products.map(p => `
            <tr>
              <td>${p.code}</td><td>${p.name}</td><td>${p.category || '—'}</td>
              <td class="right">${p.qty}</td>
              <td class="right green">৳ ${f(p.revenue)}</td>
              <td class="right" style="color:#d97706">৳ ${f(p.cost)}</td>
              <td class="right ${p.grossProfit >= 0 ? 'blue' : 'red'}">৳ ${f(p.grossProfit)}</td>
              <td class="right ${p.margin >= 30 ? 'green' : p.margin >= 0 ? '' : 'red'}">${p.margin.toFixed(1)}%</td>
            </tr>`).join('')}
        </tbody>
        <tfoot>
          <tr>
            <td colspan="4"><b>মোট (${pl.products.length}টি product)</b></td>
            <td class="right green"><b>৳ ${f(pl.summary.revenue)}</b></td>
            <td class="right" style="color:#d97706"><b>৳ ${f(pl.summary.cogs)}</b></td>
            <td class="right blue"><b>৳ ${f(pl.summary.grossProfit)}</b></td>
            <td class="right blue"><b>${pl.summary.grossMargin.toFixed(1)}%</b></td>
          </tr>
        </tfoot>
      </table>`, dateRange);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Reports</h1>
          <p className="text-sm text-gray-500 mt-1">Financial reports and business insights</p>
        </div>
        <div className="flex gap-2">
          <button onClick={refresh} className="flex items-center gap-2 px-3 py-2 border border-gray-300 text-gray-600 rounded-lg hover:bg-gray-50 text-sm">
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''}/> Refresh
          </button>
          <button onClick={handlePrint} disabled={loading}
            className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm disabled:opacity-50">
            <Printer size={15}/> Print / PDF
          </button>
        </div>
      </div>

      {/* Tab nav — FIRST */}
      <div className="flex gap-1 bg-gray-100 p-1 rounded-xl overflow-x-auto">
        {TABS.map(t => {
          const Icon = t.icon;
          return (
            <button key={t.key} onClick={() => handleTabChange(t.key)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-all
                ${activeTab === t.key ? 'bg-white text-red-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}>
              <Icon size={15}/>{t.label}
            </button>
          );
        })}
      </div>

      {/* Date range bar — after tabs */}
      {activeTab !== 'loan' && (
        <div className="bg-white rounded-xl border border-gray-200 px-4 py-3 flex flex-wrap items-center gap-4 text-sm">
          <Calendar size={16} className="text-gray-400"/>
          {activeTab === 'bs' || activeTab === 'trial' ? (
            <div className="flex items-center gap-2">
              <label className="text-gray-500">As of date:</label>
              <input type="date" value={bsDate} onChange={e => { setBsDate(e.target.value); }}
                className="border border-gray-300 rounded-lg px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"/>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <label className="text-gray-500">From:</label>
                <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)}
                  className="border border-gray-300 rounded-lg px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"/>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-gray-500">To:</label>
                <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)}
                  className="border border-gray-300 rounded-lg px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"/>
              </div>
            </>
          )}
          <div className="flex gap-2 ml-auto">
            {[
              { label: 'এই মাস',    start: `${new Date().getFullYear()}-${String(new Date().getMonth()+1).padStart(2,'0')}-01` },
              { label: 'এই বছর',   start: `${new Date().getFullYear()}-01-01` },
              { label: 'গত বছর',   start: `${new Date().getFullYear()-1}-01-01`, end: `${new Date().getFullYear()-1}-12-31` },
            ].map(p => (
              <button key={p.label} onClick={() => { setStartDate(p.start); setEndDate(p.end || today); }}
                className="px-2 py-1 bg-gray-100 hover:bg-red-50 hover:text-red-600 rounded text-xs transition-colors">
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Content */}
      {loading ? (
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-red-600"/>
        </div>
      ) : (
        <>
          {/* ══ P&L ══════════════════════════════════════════════════ */}
          {activeTab === 'pl' && pl && (
            <div className="space-y-5">
              {/* Summary cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <Card label="মোট Revenue"   value={`৳ ${fmt(pl.summary.revenue)}`}     color="green"  icon={TrendingUp}  sub={`${pl.counts.invoices} invoice · Margin ${pl.summary.grossMargin.toFixed(1)}%`}/>
                <Card label="Cost of Goods" value={`৳ ${fmt(pl.summary.cogs)}`}        color="orange" icon={ShoppingBag} sub={`${pl.counts.products} product`}/>
                <Card label="Gross Profit"  value={`৳ ${fmt(pl.summary.grossProfit)}`} color={pl.summary.grossProfit >= 0 ? 'blue' : 'red'} icon={DollarSign} sub={`GM: ${pl.summary.grossMargin.toFixed(1)}%`}/>
                <Card label="Net Profit"    value={`৳ ${fmt(pl.summary.netProfit)}`}   color={pl.summary.netProfit >= 0 ? 'green' : 'red'} icon={TrendingUp} sub={`NM: ${pl.summary.netMargin.toFixed(1)}%`}/>
              </div>

              {/* P&L Statement + Pie */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white rounded-xl border border-gray-200 p-5">
                  <SectionTitle>Income Statement (Delivery ভিত্তিক)</SectionTitle>
                  <div className="space-y-1 text-sm">
                    <div className="flex justify-between py-1.5 border-b border-gray-100">
                      <span className="font-medium text-gray-700">Revenue (delivered products)</span>
                      <span className="font-semibold text-green-600">৳ {fmt(pl.summary.revenue)}</span>
                    </div>
                    <div className="flex justify-between py-1 pl-3">
                      <span className="text-gray-500">Cost of Goods Sold</span>
                      <span className="text-orange-600">- ৳ {fmt(pl.summary.cogs)}</span>
                    </div>
                    <div className="flex justify-between py-1.5 bg-red-50 rounded px-2 font-semibold">
                      <span className="text-red-800">Gross Profit <span className="font-normal text-xs text-red-500">({pl.summary.grossMargin.toFixed(1)}%)</span></span>
                      <span className={pl.summary.grossProfit >= 0 ? 'text-red-700' : 'text-red-600'}>৳ {fmt(pl.summary.grossProfit)}</span>
                    </div>
                    <div className="pt-2">
                      <p className="text-gray-400 text-xs font-semibold uppercase mb-1.5">Operating Expenses</p>
                      {pl.summary.expenses.salaries > 0 && (
                        <div className="flex justify-between py-1 pl-3"><span className="text-gray-500">বেতন (Salaries)</span><span className="text-red-500">- ৳ {fmt(pl.summary.expenses.salaries)}</span></div>
                      )}
                      {pl.summary.expenses.depreciation > 0 && (
                        <div className="flex justify-between py-1 pl-3"><span className="text-gray-500">Depreciation</span><span className="text-red-500">- ৳ {fmt(pl.summary.expenses.depreciation)}</span></div>
                      )}
                      {pl.summary.expenses.breakdown.map((cat: any) => (
                        <div key={cat.category} className="flex justify-between py-1 pl-3">
                          <span className="text-gray-500">{cat.category}</span>
                          <span className="text-red-500">- ৳ {fmt(cat.amount)}</span>
                        </div>
                      ))}
                      <div className="flex justify-between py-1.5 border-t border-gray-100 font-medium pl-2">
                        <span>মোট Expenses</span><span className="text-red-600">- ৳ {fmt(pl.summary.expenses.total)}</span>
                      </div>
                    </div>
                    <div className={`flex justify-between py-2 rounded px-2 font-bold text-base mt-1 ${pl.summary.netProfit >= 0 ? 'bg-green-50' : 'bg-red-50'}`}>
                      <span className={pl.summary.netProfit >= 0 ? 'text-green-800' : 'text-red-800'}>
                        Net Profit / (Loss) <span className="font-normal text-xs">({pl.summary.netMargin.toFixed(1)}%)</span>
                      </span>
                      <span className={pl.summary.netProfit >= 0 ? 'text-green-700' : 'text-red-600'}>৳ {fmt(pl.summary.netProfit)}</span>
                    </div>
                  </div>
                </div>

                {/* Cost breakdown pie */}
                <div className="bg-white rounded-xl border border-gray-200 p-5">
                  <SectionTitle>Cost Breakdown</SectionTitle>
                  {(pl.summary.cogs + pl.summary.expenses.total) > 0 ? (
                    <ResponsiveContainer width="100%" height={200}>
                      <PieChart>
                        <Pie data={[
                          { name: 'COGS',         value: pl.summary.cogs },
                          { name: 'বেতন',          value: pl.summary.expenses.salaries },
                          { name: 'Depreciation', value: pl.summary.expenses.depreciation },
                          { name: 'Expenses',     value: pl.summary.expenses.other },
                        ].filter(d => d.value > 0)} cx="50%" cy="50%" outerRadius={75} dataKey="value"
                          label={({ name, percent }: any) => `${name} ${((percent||0)*100).toFixed(0)}%`} labelLine={false}>
                          {['#f59e0b','#3b82f6','#8b5cf6','#ef4444'].map((c, i) => <Cell key={i} fill={c}/>)}
                        </Pie>
                        <Tooltip formatter={(v: any) => `৳ ${fmt(Number(v))}`}/>
                      </PieChart>
                    </ResponsiveContainer>
                  ) : <div className="flex items-center justify-center h-48 text-gray-400 text-sm">No data</div>}
                  {/* Expense breakdown list */}
                  {pl.summary.expenses.breakdown.length > 0 && (
                    <div className="mt-3 border-t border-gray-100 pt-3 space-y-1">
                      <p className="text-xs font-semibold text-gray-400 uppercase mb-1">Expense বিস্তারিত</p>
                      {pl.summary.expenses.breakdown.map((e: any) => (
                        <div key={e.category} className="flex justify-between text-xs">
                          <span className="text-gray-500 truncate max-w-[150px]">{e.category}</span>
                          <span className="text-red-500 font-medium">৳ {fmt(e.amount)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* ── Product P&L separate print button ─────────────── */}
              {pl.products.length > 0 && (
                <div className="bg-white rounded-xl border border-indigo-100 p-5 flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-gray-800">Product ভিত্তিক লাভ/লোকসান</p>
                    <p className="text-xs text-gray-400 mt-0.5">{pl.products.length}টি product · Production cost ভিত্তিক · GM: {pl.summary.grossMargin.toFixed(1)}%</p>
                  </div>
                  <button onClick={printProductPL}
                    className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm font-medium">
                    <Printer size={14}/> Print Product P&L
                  </button>
                </div>
              )}

              {/* Monthly chart */}
              {pl.monthly.length > 0 && (
                <div className="bg-white rounded-xl border border-gray-200 p-5">
                  <SectionTitle>মাসওয়ারি Revenue vs Expenses</SectionTitle>
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={pl.monthly} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0"/>
                      <XAxis dataKey="month" tick={{ fontSize: 11 }}/>
                      <YAxis tickFormatter={fmtShort} tick={{ fontSize: 11 }}/>
                      <Tooltip formatter={(v: any) => `৳ ${fmt(Number(v))}`}/>
                      <Legend/>
                      <Bar dataKey="revenue"  name="Revenue"  fill="#10b981" radius={[3,3,0,0]}/>
                      <Bar dataKey="cogs"     name="COGS"     fill="#f59e0b" radius={[3,3,0,0]}/>
                      <Bar dataKey="expenses" name="Expenses" fill="#ef4444" radius={[3,3,0,0]}/>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
              {pl.monthly.length > 0 && (
                <div className="bg-white rounded-xl border border-gray-200 p-5">
                  <SectionTitle>মাসওয়ারি Net Profit Trend</SectionTitle>
                  <ResponsiveContainer width="100%" height={220}>
                    <LineChart data={pl.monthly} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0"/>
                      <XAxis dataKey="month" tick={{ fontSize: 11 }}/>
                      <YAxis tickFormatter={fmtShort} tick={{ fontSize: 11 }}/>
                      <Tooltip formatter={(v: any) => `৳ ${fmt(Number(v))}`}/>
                      <Legend/>
                      <Line type="monotone" dataKey="netProfit"   name="Net Profit"   stroke="#3b82f6" strokeWidth={2} dot={{ r: 4 }}/>
                      <Line type="monotone" dataKey="grossProfit" name="Gross Profit" stroke="#10b981" strokeWidth={2} strokeDasharray="5 5" dot={false}/>
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          )}

          {/* ══ Balance Sheet ════════════════════════════════════════ */}
          {activeTab === 'bs' && bs && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Assets */}
              <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <SectionTitle>Assets</SectionTitle>
                  <span className="text-lg font-bold text-red-600">৳ {fmt(bs.assets.total)}</span>
                </div>

                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Current Assets</p>
                  <div className="space-y-1 text-sm">
                    {bs.assets.current.bankAccounts.map((b, i) => (
                      <div key={i} className="flex justify-between py-1 px-2 hover:bg-gray-50 rounded">
                        <span className="text-gray-600 pl-2">{b.name} <span className="text-xs text-gray-400">({b.type})</span></span>
                        <span className="font-medium">৳ {fmt(b.balance)}</span>
                      </div>
                    ))}
                    <div className="flex justify-between py-1 px-2 hover:bg-gray-50 rounded">
                      <span className="text-gray-600 pl-2">Accounts Receivable</span>
                      <span className="font-medium">৳ {fmt(bs.assets.current.receivables)}</span>
                    </div>
                    <div className="flex justify-between py-1 px-2 hover:bg-gray-50 rounded">
                      <span className="text-gray-600 pl-2">Inventory</span>
                      <span className="font-medium">৳ {fmt(bs.assets.current.inventoryValue)}</span>
                    </div>
                    <div className="flex justify-between py-1.5 px-2 bg-red-50 rounded font-semibold text-red-800">
                      <span>Total Current Assets</span>
                      <span>৳ {fmt(bs.assets.current.total)}</span>
                    </div>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Fixed Assets</p>
                  <div className="space-y-1 text-sm">
                    {bs.assets.fixed.items.map((a, i) => (
                      <div key={i} className="flex justify-between py-1 px-2 hover:bg-gray-50 rounded">
                        <span className="text-gray-600 pl-2">{a.name} {a.category && <span className="text-xs text-gray-400">({a.category})</span>}</span>
                        <span className="font-medium">৳ {fmt(a.bookValue)}</span>
                      </div>
                    ))}
                    <div className="flex justify-between py-1.5 px-2 bg-red-50 rounded font-semibold text-red-800">
                      <span>Total Fixed Assets</span>
                      <span>৳ {fmt(bs.assets.fixed.total)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex justify-between py-2 px-3 bg-red-600 text-white rounded-lg font-bold">
                  <span>TOTAL ASSETS</span>
                  <span>৳ {fmt(bs.assets.total)}</span>
                </div>
              </div>

              {/* Liabilities + Equity */}
              <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <SectionTitle>Liabilities & Equity</SectionTitle>
                  <span className="text-lg font-bold text-red-600">৳ {fmt(bs.liabilities.total + bs.equity.total)}</span>
                </div>

                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Liabilities</p>
                  <div className="space-y-1 text-sm">
                    <div className="flex justify-between py-1 px-2 hover:bg-gray-50 rounded">
                      <span className="text-gray-600 pl-2">Accounts Payable</span>
                      <span className="font-medium">৳ {fmt(bs.liabilities.payables)}</span>
                    </div>
                    <div className="flex justify-between py-1.5 px-2 bg-red-50 rounded font-semibold text-red-800">
                      <span>Total Liabilities</span>
                      <span>৳ {fmt(bs.liabilities.total)}</span>
                    </div>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Equity</p>
                  <div className="space-y-1 text-sm">
                    <div className="flex justify-between py-1.5 px-2 bg-green-50 rounded font-semibold text-green-800">
                      <span>Total Equity (Assets - Liabilities)</span>
                      <span>৳ {fmt(bs.equity.total)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex justify-between py-2 px-3 bg-red-600 text-white rounded-lg font-bold">
                  <span>TOTAL LIABILITIES + EQUITY</span>
                  <span>৳ {fmt(bs.liabilities.total + bs.equity.total)}</span>
                </div>

                {/* Visual breakdown */}
                <div className="pt-2">
                  <p className="text-xs font-semibold text-gray-500 uppercase mb-3">Structure Breakdown</p>
                  {bs.assets.total > 0 && (
                    <ResponsiveContainer width="100%" height={180}>
                      <PieChart>
                        <Pie data={[
                          { name: 'Cash & Bank',    value: bs.assets.current.cashTotal },
                          { name: 'Receivables',    value: bs.assets.current.receivables },
                          { name: 'Inventory',      value: bs.assets.current.inventoryValue },
                          { name: 'Fixed Assets',   value: bs.assets.fixed.total },
                        ].filter(d => d.value > 0)} cx="50%" cy="50%" outerRadius={65} dataKey="value" label={({ name, percent }: any) => `${name} ${((percent||0)*100).toFixed(0)}%`} labelLine={false} fontSize={10}>
                          {PIE_COLORS.map((c, i) => <Cell key={i} fill={c}/>)}
                        </Pie>
                        <Tooltip formatter={(v: any) => `৳ ${fmt(Number(v))}`}/>
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ══ Customer Summary ════════════════════════════════════ */}
          {activeTab === 'customers' && customers && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <Card label="Customers"     value={customers.rows.length}                  color="blue"   icon={Users}/>
                <Card label="Total Sales"   value={`৳ ${fmt(customers.totals.total)}`}     color="green"  icon={TrendingUp}  sub={`${customers.totals.invoiceCount} invoices`}/>
                <Card label="Total Received" value={`৳ ${fmt(customers.totals.receipts)}`} color="purple" icon={Wallet}/>
                <Card label="Outstanding"   value={`৳ ${fmt(customers.totals.balance)}`}   color="orange" icon={TrendingDown}/>
              </div>
              <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b border-gray-200">
                      <tr>
                        {['#','Customer','Phone','Invoices','Subtotal','Tax','Discount','Total','Paid','Receipts','Balance'].map(h => (
                          <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase whitespace-nowrap">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {customers.rows.map((r, i) => (
                        <tr key={r.id} className="hover:bg-gray-50">
                          <td className="px-4 py-2 text-gray-400 text-xs">{i+1}</td>
                          <td className="px-4 py-2 font-medium text-gray-900">{r.name}</td>
                          <td className="px-4 py-2 text-gray-500 text-xs">{r.phone || '—'}</td>
                          <td className="px-4 py-2 text-center text-gray-600">{r.invoiceCount}</td>
                          <td className="px-4 py-2 text-right text-gray-600">৳ {fmt(r.subtotal)}</td>
                          <td className="px-4 py-2 text-right text-gray-600">৳ {fmt(r.tax)}</td>
                          <td className="px-4 py-2 text-right text-gray-600">৳ {fmt(r.discount)}</td>
                          <td className="px-4 py-2 text-right font-semibold text-gray-900">৳ {fmt(r.total)}</td>
                          <td className="px-4 py-2 text-right text-green-600">৳ {fmt(r.amountPaid)}</td>
                          <td className="px-4 py-2 text-right text-purple-600">৳ {fmt(r.receipts)}</td>
                          <td className="px-4 py-2 text-right font-semibold text-orange-600">৳ {fmt(r.balance)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-red-50 border-t-2 border-red-200 font-bold text-sm">
                      <tr>
                        <td colSpan={3} className="px-4 py-2 text-red-800">TOTAL</td>
                        <td className="px-4 py-2 text-center text-red-800">{customers.totals.invoiceCount}</td>
                        <td colSpan={2} />
                        <td />
                        <td className="px-4 py-2 text-right text-red-800">৳ {fmt(customers.totals.total)}</td>
                        <td className="px-4 py-2 text-right text-green-700">৳ {fmt(customers.totals.amountPaid)}</td>
                        <td className="px-4 py-2 text-right text-purple-700">৳ {fmt(customers.totals.receipts)}</td>
                        <td className="px-4 py-2 text-right text-orange-700">৳ {fmt(customers.totals.balance)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
              {customers.rows.length > 0 && (
                <div className="bg-white rounded-xl border border-gray-200 p-5">
                  <SectionTitle>Top Customers by Sales</SectionTitle>
                  <ResponsiveContainer width="100%" height={250}>
                    <BarChart data={customers.rows.slice(0,10)} layout="vertical" margin={{ left: 80, right: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0"/>
                      <XAxis type="number" tickFormatter={fmtShort} tick={{ fontSize: 11 }}/>
                      <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={80}/>
                      <Tooltip formatter={(v: any) => `৳ ${fmt(Number(v))}`}/>
                      <Legend/>
                      <Bar dataKey="total"      name="Total Sales" fill="#3b82f6" radius={[0,3,3,0]}/>
                      <Bar dataKey="amountPaid" name="Paid"        fill="#10b981" radius={[0,3,3,0]}/>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          )}

          {/* ══ Supplier Summary ════════════════════════════════════ */}
          {activeTab === 'suppliers' && suppliers && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <Card label="Suppliers"      value={suppliers.rows.length}                 color="blue"   icon={Users}/>
                <Card label="Total Purchases" value={`৳ ${fmt(suppliers.totals.total)}`}   color="orange" icon={ShoppingBag} sub={`${suppliers.totals.invoiceCount} invoices`}/>
                <Card label="Total Payments" value={`৳ ${fmt(suppliers.totals.payments)}`} color="green"  icon={Wallet}/>
                <Card label="Outstanding"    value={`৳ ${fmt(suppliers.totals.balance)}`}  color="red"    icon={TrendingDown}/>
              </div>
              <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b border-gray-200">
                      <tr>
                        {['#','Supplier','Phone','Invoices','Total Cost','Amount Paid','Payments','Balance'].map(h => (
                          <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase whitespace-nowrap">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {suppliers.rows.map((r, i) => (
                        <tr key={r.id} className="hover:bg-gray-50">
                          <td className="px-4 py-2 text-gray-400 text-xs">{i+1}</td>
                          <td className="px-4 py-2 font-medium text-gray-900">{r.name}</td>
                          <td className="px-4 py-2 text-gray-500 text-xs">{r.phone || '—'}</td>
                          <td className="px-4 py-2 text-center text-gray-600">{r.invoiceCount}</td>
                          <td className="px-4 py-2 text-right font-semibold text-gray-900">৳ {fmt(r.total)}</td>
                          <td className="px-4 py-2 text-right text-green-600">৳ {fmt(r.amountPaid)}</td>
                          <td className="px-4 py-2 text-right text-purple-600">৳ {fmt(r.payments)}</td>
                          <td className="px-4 py-2 text-right font-semibold text-red-600">৳ {fmt(r.balance)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-orange-50 border-t-2 border-orange-200 font-bold text-sm">
                      <tr>
                        <td colSpan={3} className="px-4 py-2 text-orange-800">TOTAL</td>
                        <td className="px-4 py-2 text-center text-orange-800">{suppliers.totals.invoiceCount}</td>
                        <td className="px-4 py-2 text-right text-orange-800">৳ {fmt(suppliers.totals.total)}</td>
                        <td className="px-4 py-2 text-right text-green-700">৳ {fmt(suppliers.totals.amountPaid)}</td>
                        <td className="px-4 py-2 text-right text-purple-700">৳ {fmt(suppliers.totals.payments)}</td>
                        <td className="px-4 py-2 text-right text-red-700">৳ {fmt(suppliers.totals.balance)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ══ Receipts Summary ════════════════════════════════════ */}
          {activeTab === 'receipts' && receipts && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <Card label="Total Received" value={`৳ ${fmt(receipts.total)}`} color="green"  icon={Wallet}      sub="All receipts"/>
                <Card label="Transactions"   value={receipts.count}             color="blue"   icon={FileText}    sub="Receipt count"/>
                <Card label="Accounts"       value={receipts.byAccount.length}  color="purple" icon={Building2}   sub="Bank accounts"/>
                <Card label="Avg per Txn"    value={receipts.count > 0 ? `৳ ${fmt(receipts.total / receipts.count)}` : '—'} color="orange" icon={DollarSign}/>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white rounded-xl border border-gray-200 p-5">
                  <SectionTitle>By Bank Account</SectionTitle>
                  {receipts.byAccount.length > 0 ? (
                    <div className="space-y-2">
                      {receipts.byAccount.map((a, i) => (
                        <div key={i} className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0">
                          <div>
                            <p className="text-sm font-medium text-gray-900">{a.accountName}</p>
                            <p className="text-xs text-gray-400">{a.type} · {a.count} transactions</p>
                          </div>
                          <span className="font-bold text-green-600">৳ {fmt(a.total)}</span>
                        </div>
                      ))}
                    </div>
                  ) : <p className="text-gray-400 text-sm">No data</p>}
                </div>

                <div className="bg-white rounded-xl border border-gray-200 p-5">
                  <SectionTitle>Account Distribution</SectionTitle>
                  {receipts.byAccount.length > 0 ? (
                    <ResponsiveContainer width="100%" height={200}>
                      <PieChart>
                        <Pie data={receipts.byAccount} cx="50%" cy="50%" outerRadius={75} dataKey="total" nameKey="accountName"
                          label={({ accountName, percent }: any) => `${accountName} ${((percent||0)*100).toFixed(0)}%`} labelLine={false} fontSize={11}>
                          {receipts.byAccount.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]}/>)}
                        </Pie>
                        <Tooltip formatter={(v: any) => `৳ ${fmt(Number(v))}`}/>
                      </PieChart>
                    </ResponsiveContainer>
                  ) : <div className="flex items-center justify-center h-48 text-gray-400 text-sm">No data</div>}
                </div>
              </div>

              {receipts.monthly.length > 0 && (
                <div className="bg-white rounded-xl border border-gray-200 p-5">
                  <SectionTitle>Monthly Receipts Trend</SectionTitle>
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={receipts.monthly} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0"/>
                      <XAxis dataKey="month" tick={{ fontSize: 11 }}/>
                      <YAxis tickFormatter={fmtShort} tick={{ fontSize: 11 }}/>
                      <Tooltip formatter={(v: any) => `৳ ${fmt(Number(v))}`}/>
                      <Bar dataKey="total" name="Received" fill="#10b981" radius={[4,4,0,0]}/>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          )}

          {/* ══ Cash Flow ═══════════════════════════════════════════ */}
          {activeTab === 'cashflow' && cashflow && (
            <div className="space-y-5">
              {/* Summary cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white rounded-xl border border-green-200 p-5">
                  <p className="text-sm text-gray-500 mb-1">মোট Cash আসা (Inflow)</p>
                  <p className="text-2xl font-bold text-green-600">৳ {fmt(cashflow.netInflow)}</p>
                  <p className="text-xs text-gray-400 mt-1">{cashflow.details.receipts} receipts + loans + repayments</p>
                </div>
                <div className="bg-white rounded-xl border border-red-200 p-5">
                  <p className="text-sm text-gray-500 mb-1">মোট Cash যাওয়া (Outflow)</p>
                  <p className="text-2xl font-bold text-red-600">৳ {fmt(cashflow.netOutflow)}</p>
                  <p className="text-xs text-gray-400 mt-1">{cashflow.details.payments} payments + expenses + salaries</p>
                </div>
                <div className={`bg-white rounded-xl border p-5 ${cashflow.netCash >= 0 ? 'border-green-200' : 'border-red-200'}`}>
                  <p className="text-sm text-gray-500 mb-1">Net Cash Flow</p>
                  <p className={`text-2xl font-bold ${cashflow.netCash >= 0 ? 'text-green-600' : 'text-red-600'}`}>৳ {fmt(cashflow.netCash)}</p>
                  <p className="text-xs text-gray-400 mt-1">{cashflow.netCash >= 0 ? '✅ Positive' : '⚠️ Negative'}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                {/* Inflows breakdown */}
                <div className="bg-white rounded-xl border border-gray-200 p-5 min-w-0">
                  <SectionTitle>Cash আসার উৎস (Inflows)</SectionTitle>
                  <div className="space-y-2 text-sm">
                    {[
                      { label: 'Customer Receipts',       value: cashflow.inflows.receipts },
                      { label: 'Loan গ্রহণ (নতুন)',       value: cashflow.inflows.loanReceived },
                      { label: 'Loan পরিশোধ পাওয়া',      value: cashflow.inflows.loanRepayBack },
                    ].map(row => (
                      <div key={row.label} className="flex justify-between py-1.5 border-b border-gray-50 gap-2">
                        <span className="text-gray-600 flex items-center gap-2 truncate">
                          <ArrowUpCircle size={13} className="text-green-500 shrink-0"/>
                          <span className="truncate">{row.label}</span>
                        </span>
                        <span className="font-semibold text-green-600 whitespace-nowrap">৳ {fmt(row.value)}</span>
                      </div>
                    ))}
                    <div className="flex justify-between py-1.5 bg-green-50 rounded px-2 font-bold text-green-800 gap-2">
                      <span>মোট Inflow</span>
                      <span className="whitespace-nowrap">৳ {fmt(cashflow.netInflow)}</span>
                    </div>
                  </div>
                </div>

                {/* Outflows breakdown */}
                <div className="bg-white rounded-xl border border-gray-200 p-5 min-w-0">
                  <SectionTitle>Cash যাওয়ার খাত (Outflows)</SectionTitle>
                  <div className="space-y-2 text-sm">
                    {[
                      { label: 'Supplier Payments',        value: cashflow.outflows.payments },
                      { label: 'Expenses (খরচ)',           value: cashflow.outflows.expenses },
                      { label: 'বেতন (Salary)',            value: cashflow.outflows.salaries },
                      { label: 'Loan প্রদান (নতুন)',       value: cashflow.outflows.loanGiven },
                      { label: 'Loan পরিশোধ করা',         value: cashflow.outflows.loanRepayPaid },
                    ].map(row => (
                      <div key={row.label} className="flex justify-between py-1.5 border-b border-gray-50 gap-2">
                        <span className="text-gray-600 flex items-center gap-2 truncate">
                          <ArrowDownCircle size={13} className="text-red-500 shrink-0"/>
                          <span className="truncate">{row.label}</span>
                        </span>
                        <span className="font-semibold text-red-600 whitespace-nowrap">৳ {fmt(row.value)}</span>
                      </div>
                    ))}
                    <div className="flex justify-between py-1.5 bg-red-50 rounded px-2 font-bold text-red-800 gap-2">
                      <span>মোট Outflow</span>
                      <span className="whitespace-nowrap">৳ {fmt(cashflow.netOutflow)}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Monthly chart */}
              {cashflow.monthly.length > 0 && (
                <div className="bg-white rounded-xl border border-gray-200 p-5">
                  <SectionTitle>মাসিক Cash Flow</SectionTitle>
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={cashflow.monthly} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0"/>
                      <XAxis dataKey="month" tick={{ fontSize: 11 }}/>
                      <YAxis tickFormatter={fmtShort} tick={{ fontSize: 11 }}/>
                      <Tooltip formatter={(v: any) => `৳ ${fmt(Number(v))}`}/>
                      <Legend/>
                      <Bar dataKey="inflow"  name="Inflow"  fill="#10b981" radius={[3,3,0,0]}/>
                      <Bar dataKey="outflow" name="Outflow" fill="#ef4444" radius={[3,3,0,0]}/>
                      <Line type="monotone" dataKey="net" name="Net" stroke="#3b82f6" strokeWidth={2}/>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          )}

          {/* ══ Trial Balance ════════════════════════════════════════ */}
          {activeTab === 'trial' && trial && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Card label="মোট Debit"  value={`৳ ${fmt(trial.totalDebit)}`}  color="blue"  icon={ArrowDownCircle}/>
                <Card label="মোট Credit" value={`৳ ${fmt(trial.totalCredit)}`} color="green" icon={ArrowUpCircle}/>
                <div className={`bg-white rounded-xl border p-4 ${trial.balanced ? 'border-green-300' : 'border-red-300'}`}>
                  <p className="text-sm text-gray-500 mb-1">Balance Status</p>
                  <p className={`text-xl font-bold ${trial.balanced ? 'text-green-600' : 'text-red-600'}`}>
                    {trial.balanced ? '✅ Balanced' : '⚠️ Unbalanced'}
                  </p>
                  {!trial.balanced && <p className="text-xs text-red-400">Difference: ৳ {fmt(Math.abs(trial.totalDebit - trial.totalCredit))}</p>}
                </div>
              </div>

              {trial.rows.length === 0 ? (
                <div className="bg-white rounded-xl border border-gray-200 p-12 text-center text-gray-400 text-sm">
                  কোনো posted journal entry নেই। Journal Entries → Post করলে এখানে দেখাবে।
                </div>
              ) : (
                <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 border-b border-gray-200">
                        <tr>
                          {['Code', 'Account Name', 'Type', 'Debit (৳)', 'Credit (৳)'].map(h => (
                            <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase whitespace-nowrap">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {trial.rows.map((r, i) => (
                          <tr key={i} className="hover:bg-gray-50">
                            <td className="px-4 py-2 font-mono text-xs text-red-600">{r.code}</td>
                            <td className="px-4 py-2 font-medium text-gray-900">{r.name}</td>
                            <td className="px-4 py-2 text-xs text-gray-500">{r.type}</td>
                            <td className="px-4 py-2 text-right text-red-700 font-medium">{r.debit > 0 ? `৳ ${fmt(r.debit)}` : '—'}</td>
                            <td className="px-4 py-2 text-right text-green-700 font-medium">{r.credit > 0 ? `৳ ${fmt(r.credit)}` : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-red-50 border-t-2 border-red-200 font-bold text-sm">
                        <tr>
                          <td colSpan={3} className="px-4 py-2 text-red-800">TOTAL</td>
                          <td className="px-4 py-2 text-right text-red-800">৳ {fmt(trial.totalDebit)}</td>
                          <td className="px-4 py-2 text-right text-green-800">৳ {fmt(trial.totalCredit)}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ══ Expense Report ═══════════════════════════════════════ */}
          {activeTab === 'expense' && expense && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <Card label="মোট খরচ"      value={`৳ ${fmt(expense.total)}`}           color="red"    icon={Receipt}      sub={`${expense.count} transactions`}/>
                <Card label="Category"     value={expense.byCategory.length}            color="orange" icon={FileText}     sub="types"/>
                <Card label="সর্বোচ্চ Category" value={expense.byCategory[0]?.category || '—'} color="purple" icon={TrendingDown}/>
                <Card label="গড় প্রতি খরচ" value={expense.count > 0 ? `৳ ${fmt(expense.total / expense.count)}` : '—'} color="blue" icon={DollarSign}/>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white rounded-xl border border-gray-200 p-5">
                  <SectionTitle>Category অনুযায়ী খরচ</SectionTitle>
                  <div className="space-y-2">
                    {expense.byCategory.map((c, i) => (
                      <div key={i} className="flex items-center justify-between py-1.5 border-b border-gray-50 text-sm">
                        <div>
                          <span className="font-medium text-gray-900">{c.category}</span>
                          <span className="text-xs text-gray-400 ml-2">{c.count}টি</span>
                        </div>
                        <div className="text-right">
                          <span className="font-bold text-red-600">৳ {fmt(c.total)}</span>
                          <span className="text-xs text-gray-400 ml-2">{expense.total > 0 ? ((c.total/expense.total)*100).toFixed(1) : 0}%</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-gray-200 p-5">
                  <SectionTitle>Category Distribution</SectionTitle>
                  {expense.byCategory.length > 0 ? (
                    <ResponsiveContainer width="100%" height={220}>
                      <PieChart>
                        <Pie data={expense.byCategory} cx="50%" cy="50%" outerRadius={80} dataKey="total" nameKey="category"
                          label={({ category, percent }: any) => `${category} ${((percent||0)*100).toFixed(0)}%`} labelLine={false} fontSize={10}>
                          {expense.byCategory.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]}/>)}
                        </Pie>
                        <Tooltip formatter={(v: any) => `৳ ${fmt(Number(v))}`}/>
                      </PieChart>
                    </ResponsiveContainer>
                  ) : <div className="flex items-center justify-center h-48 text-gray-400 text-sm">No data</div>}
                </div>
              </div>

              {expense.monthly.length > 0 && (
                <div className="bg-white rounded-xl border border-gray-200 p-5">
                  <SectionTitle>মাসিক খরচের ট্রেন্ড</SectionTitle>
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={expense.monthly} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0"/>
                      <XAxis dataKey="month" tick={{ fontSize: 11 }}/>
                      <YAxis tickFormatter={fmtShort} tick={{ fontSize: 11 }}/>
                      <Tooltip formatter={(v: any) => `৳ ${fmt(Number(v))}`}/>
                      <Bar dataKey="total" name="Expense" fill="#ef4444" radius={[4,4,0,0]}/>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}

              {/* Expense list */}
              {expense.expenses.length > 0 && (
                <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                  <div className="px-5 py-3 border-b border-gray-100 flex items-center justify-between">
                    <SectionTitle>বিস্তারিত খরচের তালিকা</SectionTitle>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50">
                        <tr>
                          {['#', 'তারিখ', 'Category', 'বিবরণ', 'Paid To', 'Account', 'Amount'].map(h => (
                            <th key={h} className="px-4 py-2 text-left text-xs font-semibold text-gray-500 uppercase whitespace-nowrap">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {expense.expenses.map((e, i) => (
                          <tr key={e.id} className="hover:bg-gray-50">
                            <td className="px-4 py-2 text-gray-400 text-xs">{i+1}</td>
                            <td className="px-4 py-2 text-gray-500 text-xs">{new Date(e.date).toLocaleDateString('en-BD')}</td>
                            <td className="px-4 py-2"><span className="px-2 py-0.5 bg-orange-100 text-orange-700 rounded-full text-xs">{e.category}</span></td>
                            <td className="px-4 py-2 text-gray-600">{e.description || '—'}</td>
                            <td className="px-4 py-2 text-gray-500 text-xs">{e.paidTo || '—'}</td>
                            <td className="px-4 py-2 text-gray-500 text-xs">{e.accountName}</td>
                            <td className="px-4 py-2 text-right font-semibold text-red-600">৳ {fmt(e.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ══ Loan Report ══════════════════════════════════════════ */}
          {activeTab === 'loan' && loanRpt && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                <Card label="Loan প্রদান (দেওয়া)"    value={`৳ ${fmt(loanRpt.summary.givenTotal)}`}       color="blue"   icon={CreditCard}  sub={`${loanRpt.summary.givenCount}টি loan`}/>
                <Card label="বকেয়া (পাওনা)"          value={`৳ ${fmt(loanRpt.summary.givenOutstanding)}`} color="teal"   icon={TrendingUp}  sub="এখনও পাওয়া যায়নি"/>
                <Card label="Loan গ্রহণ (নেওয়া)"     value={`৳ ${fmt(loanRpt.summary.receivedTotal)}`}    color="purple" icon={CreditCard}  sub={`${loanRpt.summary.receivedCount}টি loan`}/>
                <Card label="বকেয়া (দেনা)"           value={`৳ ${fmt(loanRpt.summary.receivedOutstanding)}`} color="red" icon={TrendingDown} sub="এখনও পরিশোধ করা হয়নি"/>
              </div>

              {/* Loans Given */}
              {loanRpt.given.length > 0 && (
                <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                  <div className="px-5 py-3 border-b border-gray-100 bg-red-50">
                    <p className="font-semibold text-red-800 text-sm">Loan প্রদান — আমরা দিয়েছি (Current Asset)</p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50">
                        <tr>
                          {['Loan No', 'পক্ষ', 'Employee', 'Account', 'মূলধন', 'পরিশোধিত', 'বকেয়া', 'Status'].map(h => (
                            <th key={h} className="px-4 py-2 text-left text-xs font-semibold text-gray-500 uppercase whitespace-nowrap">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {loanRpt.given.map((l: any) => (
                          <tr key={l.id} className="hover:bg-gray-50">
                            <td className="px-4 py-2 font-mono text-xs text-red-600">{l.loanNumber}</td>
                            <td className="px-4 py-2 font-medium text-gray-900">{l.partyName}</td>
                            <td className="px-4 py-2 text-gray-500 text-xs">{l.employee?.name || '—'}</td>
                            <td className="px-4 py-2 text-gray-500 text-xs">{l.bankAccount?.name}</td>
                            <td className="px-4 py-2 text-right text-gray-700">৳ {fmt(l.principalAmount)}</td>
                            <td className="px-4 py-2 text-right text-green-600">৳ {fmt(l.totalPaid)}</td>
                            <td className="px-4 py-2 text-right font-bold text-red-600">৳ {fmt(l.outstanding)}</td>
                            <td className="px-4 py-2">
                              <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${l.status === 'Paid' ? 'bg-green-100 text-green-700' : l.status === 'Partial' ? 'bg-yellow-100 text-yellow-700' : 'bg-red-100 text-red-700'}`}>{l.status}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-red-50 border-t-2 border-red-200 font-bold text-sm">
                        <tr>
                          <td colSpan={4} className="px-4 py-2 text-red-800">TOTAL</td>
                          <td className="px-4 py-2 text-right text-red-800">৳ {fmt(loanRpt.summary.givenTotal)}</td>
                          <td className="px-4 py-2 text-right text-green-700">৳ {fmt(loanRpt.summary.givenTotal - loanRpt.summary.givenOutstanding)}</td>
                          <td className="px-4 py-2 text-right text-red-700">৳ {fmt(loanRpt.summary.givenOutstanding)}</td>
                          <td/>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}

              {/* Loans Received */}
              {loanRpt.received.length > 0 && (
                <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                  <div className="px-5 py-3 border-b border-gray-100 bg-rose-50">
                    <p className="font-semibold text-rose-800 text-sm">Loan গ্রহণ — আমরা নিয়েছি (Liability)</p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50">
                        <tr>
                          {['Loan No', 'পক্ষ', 'Account', 'মূলধন', 'পরিশোধিত', 'বকেয়া', 'Status'].map(h => (
                            <th key={h} className="px-4 py-2 text-left text-xs font-semibold text-gray-500 uppercase whitespace-nowrap">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {loanRpt.received.map((l: any) => (
                          <tr key={l.id} className="hover:bg-gray-50">
                            <td className="px-4 py-2 font-mono text-xs text-rose-600">{l.loanNumber}</td>
                            <td className="px-4 py-2 font-medium text-gray-900">{l.partyName}</td>
                            <td className="px-4 py-2 text-gray-500 text-xs">{l.bankAccount?.name}</td>
                            <td className="px-4 py-2 text-right text-gray-700">৳ {fmt(l.principalAmount)}</td>
                            <td className="px-4 py-2 text-right text-green-600">৳ {fmt(l.totalPaid)}</td>
                            <td className="px-4 py-2 text-right font-bold text-rose-600">৳ {fmt(l.outstanding)}</td>
                            <td className="px-4 py-2">
                              <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${l.status === 'Paid' ? 'bg-green-100 text-green-700' : l.status === 'Partial' ? 'bg-yellow-100 text-yellow-700' : 'bg-rose-100 text-rose-700'}`}>{l.status}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-rose-50 border-t-2 border-rose-200 font-bold text-sm">
                        <tr>
                          <td colSpan={3} className="px-4 py-2 text-rose-800">TOTAL</td>
                          <td className="px-4 py-2 text-right text-rose-800">৳ {fmt(loanRpt.summary.receivedTotal)}</td>
                          <td className="px-4 py-2 text-right text-green-700">৳ {fmt(loanRpt.summary.receivedTotal - loanRpt.summary.receivedOutstanding)}</td>
                          <td className="px-4 py-2 text-right text-rose-700">৳ {fmt(loanRpt.summary.receivedOutstanding)}</td>
                          <td/>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}

              {loanRpt.given.length === 0 && loanRpt.received.length === 0 && (
                <div className="bg-white rounded-xl border border-gray-200 p-12 text-center text-gray-400 text-sm">
                  কোনো loan পাওয়া যায়নি
                </div>
              )}
            </div>
          )}

          {/* ══ Payroll Summary ══════════════════════════════════════ */}
          {activeTab === 'payroll' && payroll && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <Card label="Total Basic"      value={`৳ ${fmt(payroll.summary.totalBasic)}`}      color="blue"   icon={FileText}  sub={`${payroll.summary.count} payslips`}/>
                <Card label="Total Allowances" value={`৳ ${fmt(payroll.summary.totalAllowances)}`} color="green"  icon={TrendingUp}/>
                <Card label="Total Deductions" value={`৳ ${fmt(payroll.summary.totalDeductions)}`} color="orange" icon={TrendingDown}/>
                <Card label="Total Net Salary" value={`৳ ${fmt(payroll.summary.totalNet)}`}        color="purple" icon={Wallet}    sub="Paid to employees"/>
              </div>

              {/* Status */}
              <div className="bg-white rounded-xl border border-gray-200 p-5">
                <SectionTitle>Payslip Status Breakdown</SectionTitle>
                <div className="flex gap-4 flex-wrap">
                  {[
                    { label: 'Draft',    count: payroll.statusBreakdown.draft,    color: 'gray'   },
                    { label: 'Approved', count: payroll.statusBreakdown.approved, color: 'blue'   },
                    { label: 'Paid',     count: payroll.statusBreakdown.paid,     color: 'green'  },
                  ].map(s => (
                    <div key={s.label} className={`flex items-center gap-3 px-4 py-3 bg-${s.color}-50 border border-${s.color}-100 rounded-lg flex-1 min-w-[120px]`}>
                      <div>
                        <p className={`text-2xl font-bold text-${s.color}-600`}>{s.count}</p>
                        <p className={`text-xs text-${s.color}-500`}>{s.label}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Monthly chart */}
              {payroll.byMonth.length > 0 && (
                <div className="bg-white rounded-xl border border-gray-200 p-5">
                  <SectionTitle>Monthly Payroll Breakdown</SectionTitle>
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={payroll.byMonth} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0"/>
                      <XAxis dataKey="label" tick={{ fontSize: 11 }}/>
                      <YAxis tickFormatter={fmtShort} tick={{ fontSize: 11 }}/>
                      <Tooltip formatter={(v: any) => `৳ ${fmt(Number(v))}`}/>
                      <Legend/>
                      <Bar dataKey="basic"      name="Basic Salary" fill="#3b82f6" radius={[3,3,0,0]}/>
                      <Bar dataKey="allowances" name="Allowances"   fill="#10b981" radius={[3,3,0,0]}/>
                      <Bar dataKey="deductions" name="Deductions"   fill="#ef4444" radius={[3,3,0,0]}/>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}

              {/* Employee table */}
              {payroll.byEmployee.length > 0 && (
                <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                  <div className="px-5 py-3 border-b border-gray-100">
                    <SectionTitle>By Employee</SectionTitle>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50">
                        <tr>
                          {['#','Employee','Department','Designation','Payslips','Basic','Allowances','Deductions','Net Salary'].map(h => (
                            <th key={h} className="px-4 py-2 text-left text-xs font-semibold text-gray-500 uppercase whitespace-nowrap">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {payroll.byEmployee.map((e, i) => (
                          <tr key={i} className="hover:bg-gray-50">
                            <td className="px-4 py-2 text-gray-400 text-xs">{i+1}</td>
                            <td className="px-4 py-2 font-medium text-gray-900">{e.name}</td>
                            <td className="px-4 py-2 text-gray-500 text-xs">{e.department || '—'}</td>
                            <td className="px-4 py-2 text-gray-500 text-xs">{e.designation || '—'}</td>
                            <td className="px-4 py-2 text-center text-gray-600">{e.count}</td>
                            <td className="px-4 py-2 text-right text-gray-700">৳ {fmt(e.basic)}</td>
                            <td className="px-4 py-2 text-right text-green-600">৳ {fmt(e.allowances)}</td>
                            <td className="px-4 py-2 text-right text-red-500">৳ {fmt(e.deductions)}</td>
                            <td className="px-4 py-2 text-right font-bold text-purple-600">৳ {fmt(e.net)}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-purple-50 border-t-2 border-purple-200 font-bold text-sm">
                        <tr>
                          <td colSpan={4} className="px-4 py-2 text-purple-800">TOTAL</td>
                          <td className="px-4 py-2 text-center text-purple-800">{payroll.summary.count}</td>
                          <td className="px-4 py-2 text-right text-red-700">৳ {fmt(payroll.summary.totalBasic)}</td>
                          <td className="px-4 py-2 text-right text-green-700">৳ {fmt(payroll.summary.totalAllowances)}</td>
                          <td className="px-4 py-2 text-right text-red-700">৳ {fmt(payroll.summary.totalDeductions)}</td>
                          <td className="px-4 py-2 text-right text-purple-700">৳ {fmt(payroll.summary.totalNet)}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── Wood Usage Report ──────────────────────────────────── */}
          {activeTab === 'wood' && (() => {
            const visibleWoods = woodRpt?.woods
              ? (selectedWood ? woodRpt.woods.filter((w: any) => w.woodName === selectedWood) : woodRpt.woods)
              : [];

            const printWood = () => {
              const title = selectedWood ? `Wood Usage — ${selectedWood}` : 'Wood Usage Report';
              const dateRange = `${startDate} to ${endDate}`;
              const rows = visibleWoods.map((wood: any) => `
                <h2 style="margin-top:16px">${wood.woodName} (${wood.unit})</h2>
                <table>
                  <thead><tr><th>তারিখ</th><th>Order #</th><th>Customer</th><th>তৈরি পণ্য</th><th class="right">পরিমাণ</th><th class="right">খরচ</th></tr></thead>
                  <tbody>${wood.customers.map((r: any) => `
                    <tr>
                      <td>${r.date}</td><td>${r.orderNumber}</td><td>${r.customerName}</td>
                      <td>${r.outputs.join(', ')}</td>
                      <td class="right">${r.qty} ${wood.unit}</td>
                      <td class="right">৳ ${r.cost.toLocaleString('en-BD', {minimumFractionDigits:2})}</td>
                    </tr>`).join('')}</tbody>
                  <tfoot><tr><td colspan="4"><b>মোট — ${wood.woodName}</b></td><td class="right"><b>${wood.totalQty} ${wood.unit}</b></td><td class="right"><b>৳ ${wood.totalCost.toLocaleString('en-BD', {minimumFractionDigits:2})}</b></td></tr></tfoot>
                </table>`).join('');
              openPrint(title, rows, dateRange);
            };

            return (
            <div className="space-y-5">
              {!woodRpt ? (
                <div className="flex justify-center py-16 text-gray-400">Loading...</div>
              ) : woodRpt.woods.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-gray-400">
                  <TreePine size={40} className="mb-2 opacity-30" />
                  <p className="text-sm">কোনো Completed production order নেই।</p>
                </div>
              ) : (
                <>
                  {/* Filter + Print bar */}
                  <div className="bg-white border border-gray-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
                    <TreePine size={16} className="text-amber-600" />
                    <span className="text-sm font-medium text-gray-600">Wood filter:</span>
                    <select value={selectedWood} onChange={e => setSelectedWood(e.target.value)}
                      className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-400">
                      <option value="">— সব Wood —</option>
                      {woodRpt.woods.map((w: any) => (
                        <option key={w.woodId} value={w.woodName}>{w.woodName}</option>
                      ))}
                    </select>
                    {selectedWood && (
                      <button onClick={() => setSelectedWood('')}
                        className="text-xs text-red-500 border border-red-200 px-2 py-1 rounded hover:bg-red-50">
                        ✕ Clear
                      </button>
                    )}
                    <div className="ml-auto">
                      <button onClick={printWood}
                        className="flex items-center gap-1.5 px-4 py-1.5 bg-amber-600 text-white text-sm rounded-lg hover:bg-amber-700">
                        <Printer size={14} /> Print / PDF
                      </button>
                    </div>
                  </div>

                  {/* Summary */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-white border border-gray-200 rounded-xl p-4">
                      <p className="text-xs text-gray-400">মোট Orders</p>
                      <p className="text-2xl font-bold text-red-600 mt-1">{woodRpt.totalOrders}</p>
                      <p className="text-xs text-gray-400 mt-0.5">Completed</p>
                    </div>
                    <div className="bg-white border border-gray-200 rounded-xl p-4">
                      <p className="text-xs text-gray-400">Wood প্রকার</p>
                      <p className="text-2xl font-bold text-green-600 mt-1">{visibleWoods.length}</p>
                      <p className="text-xs text-gray-400 mt-0.5">{selectedWood ? 'filtered' : 'ব্যবহৃত'}</p>
                    </div>
                    <div className="bg-white border border-gray-200 rounded-xl p-4">
                      <p className="text-xs text-gray-400">মোট Wood ব্যবহার</p>
                      <p className="text-2xl font-bold text-orange-600 mt-1">{visibleWoods.reduce((s: number, w: any) => s + w.totalQty, 0).toLocaleString()}</p>
                      <p className="text-xs text-gray-400 mt-0.5">Cft</p>
                    </div>
                    <div className="bg-white border border-gray-200 rounded-xl p-4">
                      <p className="text-xs text-gray-400">মোট খরচ</p>
                      <p className="text-xl font-bold text-purple-600 mt-1">৳ {fmt(visibleWoods.reduce((s: number, w: any) => s + w.totalCost, 0))}</p>
                      <p className="text-xs text-gray-400 mt-0.5">{selectedWood || 'সব wood'}</p>
                    </div>
                  </div>

                  {/* Per-wood breakdown */}
                  {visibleWoods.map((wood: any) => (
                    <div key={wood.woodId} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                      <div className="bg-amber-50 border-b border-amber-100 px-5 py-3 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <TreePine size={16} className="text-amber-600" />
                          <h3 className="font-bold text-amber-800">{wood.woodName}</h3>
                          <span className="text-xs text-amber-500 bg-amber-100 px-2 py-0.5 rounded-full">{wood.unit}</span>
                        </div>
                        <div className="flex items-center gap-6 text-sm">
                          <div className="text-right">
                            <p className="text-xs text-gray-400">মোট ব্যবহার</p>
                            <p className="font-bold text-amber-700">{wood.totalQty.toLocaleString()} {wood.unit}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-xs text-gray-400">মোট খরচ</p>
                            <p className="font-bold text-orange-600">৳ {fmt(wood.totalCost)}</p>
                          </div>
                        </div>
                      </div>
                      <table className="w-full text-sm">
                        <thead className="bg-gray-50 border-b border-gray-100">
                          <tr>
                            {['তারিখ', 'Order #', 'Customer', 'তৈরি পণ্য', 'Wood পরিমাণ', 'খরচ'].map(h => (
                              <th key={h} className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 whitespace-nowrap">{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                          {wood.customers.map((row: any, i: number) => (
                            <tr key={i} className="hover:bg-gray-50">
                              <td className="px-4 py-2.5 text-gray-500 whitespace-nowrap text-xs">{row.date}</td>
                              <td className="px-4 py-2.5 font-medium text-red-600 whitespace-nowrap">{row.orderNumber}</td>
                              <td className="px-4 py-2.5">
                                <span className={`font-medium ${row.customerId ? 'text-gray-800' : 'text-gray-400 italic'}`}>{row.customerName}</span>
                              </td>
                              <td className="px-4 py-2.5 text-gray-600 text-xs">{row.outputs.join(', ')}</td>
                              <td className="px-4 py-2.5 font-semibold text-amber-700">{row.qty.toLocaleString()} {wood.unit}</td>
                              <td className="px-4 py-2.5 font-semibold text-gray-700">৳ {fmt(row.cost)}</td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot className="bg-amber-50 border-t-2 border-amber-200">
                          <tr>
                            <td colSpan={4} className="px-4 py-2.5 text-xs font-bold text-amber-700">মোট — {wood.woodName}</td>
                            <td className="px-4 py-2.5 font-bold text-amber-700">{wood.totalQty.toLocaleString()} {wood.unit}</td>
                            <td className="px-4 py-2.5 font-bold text-orange-600">৳ {fmt(wood.totalCost)}</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  ))}
                </>
              )}
            </div>
            );
          })()}

          {/* ── Wood / Item Sales Report ───────────────────────────── */}
          {activeTab === 'itemSales' && (() => {
            const visibleItems = itemSalesRpt
              ? (selectedItem ? itemSalesRpt.filter((i: any) => String(i.itemId) === selectedItem) : itemSalesRpt)
              : [];

            const printItemSales = () => {
              const itemObj = itemSalesRpt?.find((i: any) => String(i.itemId) === selectedItem);
              const title = itemObj ? `Sales Report — ${itemObj.itemName}` : 'Item / Wood Sales Report';
              const dateRange = `${startDate} to ${endDate}`;
              const rows = visibleItems.map((item: any) => `
                <h2 style="margin-top:16px">${item.itemName} (${item.unit})</h2>
                <table>
                  <thead><tr><th>তারিখ</th><th>Invoice #</th><th>Customer</th><th class="right">পরিমাণ</th><th class="right">বিক্রয়মূল্য (৳)</th></tr></thead>
                  <tbody>${item.customers.map((c: any) => `
                    <tr>
                      <td>${c.date}</td><td>${c.invoiceNumber}</td><td>${c.customerName}</td>
                      <td class="right">${c.qty} ${item.unit}</td>
                      <td class="right">৳ ${c.sales.toLocaleString('en-BD', {minimumFractionDigits:2})}</td>
                    </tr>`).join('')}</tbody>
                  <tfoot><tr><td colspan="3"><b>মোট — ${item.itemName}</b></td><td class="right"><b>${item.totalQty} ${item.unit}</b></td><td class="right"><b>৳ ${item.totalSales.toLocaleString('en-BD', {minimumFractionDigits:2})}</b></td></tr></tfoot>
                </table>`).join('');
              openPrint(title, rows, dateRange);
            };

            const totalRevenue = visibleItems.reduce((s, i) => s + i.totalSales, 0);
            const totalQty = visibleItems.reduce((s, i) => s + i.totalQty, 0);

            return (
            <div className="space-y-5">
              {!itemSalesRpt ? (
                <div className="flex justify-center py-16 text-gray-400">Loading...</div>
              ) : itemSalesRpt.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-gray-400">
                  <ShoppingBag size={40} className="mb-2 opacity-30" />
                  <p className="text-sm">এই সময়কালে কোনো Sales Invoice নেই।</p>
                </div>
              ) : (
                <>
                  {/* Filter + Print bar */}
                  <div className="bg-white border border-gray-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
                    <ShoppingBag size={16} className="text-emerald-600" />
                    <span className="text-sm font-medium text-gray-600">Wood / Item select:</span>
                    <select value={selectedItem} onChange={e => setSelectedItem(e.target.value)}
                      className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400">
                      <option value="">— সব Wood / Item —</option>
                      {itemSalesRpt.map((i: any) => (
                        <option key={i.itemId} value={i.itemId}>{i.itemName}</option>
                      ))}
                    </select>
                    {selectedItem && (
                      <button onClick={() => setSelectedItem('')}
                        className="text-xs text-red-500 border border-red-200 px-2 py-1 rounded hover:bg-red-50">
                        ✕ Clear
                      </button>
                    )}
                    <div className="ml-auto">
                      <button onClick={printItemSales}
                        className="flex items-center gap-1.5 px-4 py-1.5 bg-emerald-600 text-white text-sm rounded-lg hover:bg-emerald-700">
                        <Printer size={14} /> Print / PDF
                      </button>
                    </div>
                  </div>

                  {/* Summary */}
                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                    <div className="bg-white border border-gray-200 rounded-xl p-4">
                      <p className="text-xs text-gray-400">মোট বিক্রয় (Total Revenue)</p>
                      <p className="text-2xl font-bold text-emerald-600 mt-1">৳ {fmt(totalRevenue)}</p>
                      <p className="text-xs text-gray-400 mt-0.5">{selectedItem ? 'Selected Item' : 'All Items'}</p>
                    </div>
                    <div className="bg-white border border-gray-200 rounded-xl p-4">
                      <p className="text-xs text-gray-400">মোট পরিমাণ (Total Quantity)</p>
                      <p className="text-2xl font-bold text-blue-600 mt-1">{totalQty.toLocaleString()}</p>
                      <p className="text-xs text-gray-400 mt-0.5">Units sold</p>
                    </div>
                    <div className="bg-white border border-gray-200 rounded-xl p-4">
                      <p className="text-xs text-gray-400">আইটেম সংখ্যা</p>
                      <p className="text-2xl font-bold text-purple-600 mt-1">{visibleItems.length}</p>
                      <p className="text-xs text-gray-400 mt-0.5">items</p>
                    </div>
                  </div>

                  {/* Per-item breakdown */}
                  {visibleItems.map((item: any) => (
                    <div key={item.itemId} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                      <div className="bg-emerald-50 border-b border-emerald-100 px-5 py-3 flex items-center justify-between cursor-pointer"
                           onClick={() => setSelectedItem(selectedItem === String(item.itemId) ? '' : String(item.itemId))}>
                        <div className="flex items-center gap-2">
                          <TreePine size={16} className="text-emerald-600" />
                          <h3 className="font-bold text-emerald-900">{item.itemName}</h3>
                          <span className="text-xs text-emerald-600 bg-emerald-100 px-2 py-0.5 rounded-full">{item.unit}</span>
                        </div>
                        <div className="flex items-center gap-6 text-sm">
                          <div className="text-right">
                            <p className="text-xs text-gray-400">বিক্রয় পরিমাণ</p>
                            <p className="font-bold text-emerald-700">{item.totalQty.toLocaleString()} {item.unit}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-xs text-gray-400">মোট মূল্য</p>
                            <p className="font-bold text-emerald-700">৳ {fmt(item.totalSales)}</p>
                          </div>
                        </div>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead className="bg-gray-50 border-b border-gray-100">
                            <tr>
                              {['তারিখ', 'Invoice #', 'Customer Name', 'পরিমাণ', 'বিক্রয়মূল্য (৳)'].map(h => (
                                <th key={h} className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 whitespace-nowrap">{h}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-50">
                            {item.customers.map((c: any, idx: number) => (
                              <tr key={idx} className="hover:bg-gray-50">
                                <td className="px-4 py-2.5 text-gray-500 text-xs whitespace-nowrap">{c.date}</td>
                                <td className="px-4 py-2.5 font-mono text-xs text-emerald-600 font-semibold">{c.invoiceNumber}</td>
                                <td className="px-4 py-2.5 font-medium text-gray-800">{c.customerName}</td>
                                <td className="px-4 py-2.5 font-semibold text-gray-700">{c.qty.toLocaleString()} {item.unit}</td>
                                <td className="px-4 py-2.5 font-bold text-emerald-700">৳ {fmt(c.sales)}</td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot className="bg-emerald-50 border-t-2 border-emerald-200">
                            <tr>
                              <td colSpan={3} className="px-4 py-2.5 text-xs font-bold text-emerald-800">মোট — {item.itemName}</td>
                              <td className="px-4 py-2.5 font-bold text-emerald-800">{item.totalQty.toLocaleString()} {item.unit}</td>
                              <td className="px-4 py-2.5 font-bold text-emerald-800">৳ {fmt(item.totalSales)}</td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
            );
          })()}

          {/* ── Delivery Notes Report ──────────────────────────────── */}
          {activeTab === 'delivery' && (() => {
            const visibleRows = deliveryRpt?.rows
              ? (deliveryFilter
                  ? deliveryRpt.rows.filter((r: any) => r.customerName === deliveryFilter)
                  : deliveryRpt.rows)
              : [];

            const statusBadge = (s: string) => {
              const map: Record<string, string> = {
                Delivered: 'bg-green-100 text-green-700',
                Draft:     'bg-yellow-100 text-yellow-700',
                Cancelled: 'bg-red-100 text-red-700',
              };
              return map[s] || 'bg-gray-100 text-gray-600';
            };

            const printDelivery = () => {
              const title = deliveryFilter
                ? `Delivery Notes — ${deliveryFilter}`
                : 'Delivery Notes Report';
              const rows = visibleRows.map((r: any) => `
                <h2 style="margin-top:16px">${r.deliveryNumber} — ${r.customerName}</h2>
                <div class="meta">তারিখ: ${r.date} &nbsp;|&nbsp; Status: ${r.status}${r.deliveryAddress ? ` &nbsp;|&nbsp; Address: ${r.deliveryAddress}` : ''}</div>
                <table>
                  <thead><tr><th>পণ্যের নাম</th><th>Code</th><th class="right">পরিমাণ</th><th>Unit</th><th>বিবরণ</th></tr></thead>
                  <tbody>${r.items.map((i: any) => `
                    <tr>
                      <td>${i.itemName}</td><td>${i.itemCode}</td>
                      <td class="right">${i.quantity}</td><td>${i.unit}</td><td>${i.description || '—'}</td>
                    </tr>`).join('')}
                  </tbody>
                  <tfoot><tr><td colspan="2"><b>মোট</b></td><td class="right"><b>${r.totalItems}</b></td><td colspan="2"></td></tr></tfoot>
                </table>`).join('');
              openPrint(title, rows, `${startDate} to ${endDate}`);
            };

            return (
            <div className="space-y-5">
              {!deliveryRpt ? (
                <div className="flex justify-center py-16 text-gray-400">Loading...</div>
              ) : deliveryRpt.rows.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-gray-400">
                  <Truck size={40} className="mb-2 opacity-30" />
                  <p className="text-sm">এই সময়কালে কোনো Delivery Note নেই।</p>
                </div>
              ) : (
                <>
                  {/* Filter + Print bar */}
                  <div className="bg-white border border-gray-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
                    <Truck size={16} className="text-red-600" />
                    <span className="text-sm font-medium text-gray-600">Customer:</span>
                    <select
                      value={deliveryFilter} onChange={e => setDeliveryFilter(e.target.value)}
                      className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-400">
                      <option value="">— সব Customer —</option>
                      {deliveryRpt.customers.map((c: any) => (
                        <option key={c.customerId} value={c.customerName}>{c.customerName}</option>
                      ))}
                    </select>
                    {deliveryFilter && (
                      <button onClick={() => setDeliveryFilter('')}
                        className="text-xs text-red-500 border border-red-200 px-2 py-1 rounded hover:bg-red-50">
                        ✕ Clear
                      </button>
                    )}
                    <div className="ml-auto">
                      <button onClick={printDelivery}
                        className="flex items-center gap-1.5 px-4 py-1.5 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700">
                        <Printer size={14} /> Print / PDF
                      </button>
                    </div>
                  </div>

                  {/* Summary cards */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-white border border-gray-200 rounded-xl p-4">
                      <p className="text-xs text-gray-400">মোট Delivery</p>
                      <p className="text-2xl font-bold text-red-600 mt-1">{deliveryRpt.totalDeliveries}</p>
                      <p className="text-xs text-gray-400 mt-0.5">সর্বমোট</p>
                    </div>
                    <div className="bg-white border border-gray-200 rounded-xl p-4">
                      <p className="text-xs text-gray-400">দেখানো হচ্ছে</p>
                      <p className="text-2xl font-bold text-green-600 mt-1">{visibleRows.length}</p>
                      <p className="text-xs text-gray-400 mt-0.5">{deliveryFilter ? 'filtered' : 'সব'}</p>
                    </div>
                    <div className="bg-white border border-gray-200 rounded-xl p-4">
                      <p className="text-xs text-gray-400">Customer</p>
                      <p className="text-2xl font-bold text-purple-600 mt-1">{deliveryRpt.customers.length}</p>
                      <p className="text-xs text-gray-400 mt-0.5">unique</p>
                    </div>
                    <div className="bg-white border border-gray-200 rounded-xl p-4">
                      <p className="text-xs text-gray-400">পণ্যের ধরন</p>
                      <p className="text-2xl font-bold text-orange-600 mt-1">{deliveryRpt.products.length}</p>
                      <p className="text-xs text-gray-400 mt-0.5">distinct items</p>
                    </div>
                  </div>

                  {/* Delivery list */}
                  <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                    <div className="bg-red-50 border-b border-red-100 px-5 py-3 flex items-center gap-2">
                      <Truck size={16} className="text-red-600" />
                      <h3 className="font-bold text-red-800">Delivery Notes তালিকা</h3>
                      <span className="text-xs text-red-500 bg-red-100 px-2 py-0.5 rounded-full ml-1">{visibleRows.length} টি</span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-gray-50 border-b border-gray-100">
                          <tr>
                            {['#', 'তারিখ', 'Delivery #', 'Customer', 'পণ্যসমূহ', 'মোট পরিমাণ', 'Status', 'Address'].map(h => (
                              <th key={h} className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 whitespace-nowrap">{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                          {visibleRows.map((row: any, i: number) => (
                            <tr key={row.id} className="hover:bg-gray-50">
                              <td className="px-4 py-2.5 text-gray-400 text-xs">{i + 1}</td>
                              <td className="px-4 py-2.5 text-gray-500 text-xs whitespace-nowrap">{row.date}</td>
                              <td className="px-4 py-2.5 font-medium text-red-600 whitespace-nowrap">{row.deliveryNumber}</td>
                              <td className="px-4 py-2.5 font-semibold text-gray-800">
                                {row.customerName}
                                {row.customerPhone && <p className="text-xs text-gray-400 font-normal">{row.customerPhone}</p>}
                              </td>
                              <td className="px-4 py-2.5 text-xs text-gray-600 max-w-xs">
                                {row.items.map((it: any, j: number) => (
                                  <div key={j} className="flex items-center gap-1">
                                    <span className="font-medium text-gray-700">{it.itemName}</span>
                                    <span className="text-gray-400">×{it.quantity} {it.unit}</span>
                                  </div>
                                ))}
                              </td>
                              <td className="px-4 py-2.5 font-bold text-red-700">{row.totalItems.toLocaleString()}</td>
                              <td className="px-4 py-2.5">
                                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusBadge(row.status)}`}>
                                  {row.status}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 text-xs text-gray-500">{row.deliveryAddress || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Customer Summary */}
                  <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                    <div className="bg-purple-50 border-b border-purple-100 px-5 py-3 flex items-center gap-2">
                      <Users size={16} className="text-purple-600" />
                      <h3 className="font-bold text-purple-800">Customer ভিত্তিক সারসংক্ষেপ</h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-gray-50 border-b border-gray-100">
                          <tr>
                            {['Customer', 'Deliveries', 'মোট পরিমাণ', 'পণ্যের বিবরণ'].map(h => (
                              <th key={h} className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500">{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {deliveryRpt.customers.map((c: any, i: number) => (
                            <tr key={i} className="hover:bg-gray-50 align-top">
                              <td className="px-4 py-3 font-semibold text-gray-800">{c.customerName}</td>
                              <td className="px-4 py-3 text-center">
                                <span className="bg-red-100 text-red-700 px-2 py-0.5 rounded-full text-xs font-bold">{c.deliveries}</span>
                              </td>
                              <td className="px-4 py-3 font-bold text-purple-700">{c.totalItems.toLocaleString()}</td>
                              <td className="px-4 py-3">
                                <div className="flex flex-wrap gap-1">
                                  {c.products.map((p: any, j: number) => (
                                    <span key={j} className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                                      {p.itemName} <b className="text-gray-800">×{p.qty}</b> {p.unit}
                                    </span>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Product Summary */}
                  <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                    <div className="bg-orange-50 border-b border-orange-100 px-5 py-3 flex items-center gap-2">
                      <ShoppingBag size={16} className="text-orange-600" />
                      <h3 className="font-bold text-orange-800">পণ্য ভিত্তিক সারসংক্ষেপ</h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-gray-50 border-b border-gray-100">
                          <tr>
                            {['পণ্যের নাম', 'Unit', 'মোট Delivery', 'Customers'].map(h => (
                              <th key={h} className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500">{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {deliveryRpt.products.map((p: any, i: number) => (
                            <tr key={i} className="hover:bg-gray-50">
                              <td className="px-4 py-2.5 font-semibold text-gray-800">{p.itemName}</td>
                              <td className="px-4 py-2.5 text-gray-500 text-xs">{p.unit}</td>
                              <td className="px-4 py-2.5 font-bold text-orange-700 text-lg">{p.totalQty.toLocaleString()}</td>
                              <td className="px-4 py-2.5">
                                <div className="flex flex-wrap gap-1">
                                  {p.customers.map((cn: string, j: number) => (
                                    <span key={j} className="text-xs bg-orange-50 text-orange-700 border border-orange-200 px-2 py-0.5 rounded-full">{cn}</span>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>
            );
          })()}

          {/* ── Fixed Assets ───────────────────────────────────────── */}
          {activeTab === 'fixedAssets' && (() => {
            const fa = fixedAssetsRpt;
            const fmt = (n: number) => '৳' + Number(n || 0).toLocaleString('en-BD', { minimumFractionDigits: 0 });
            const fmtDate = (d: string | null) => d ? new Date(d).toLocaleDateString('en-GB') : '-';
            const depPct = (r: any) => r.purchasePrice > 0 ? ((r.totalDepreciation / r.purchasePrice) * 100).toFixed(1) : '0';
            return (
              <div className="space-y-5">
                {!fa ? (
                  <div className="flex justify-center items-center h-40"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-red-600" /></div>
                ) : (
                  <>
                    {/* Summary Cards */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                      {[
                        { label: 'মোট Asset',       value: fa.summary.totalAssets,        fmt: (v: any) => v,          color: 'blue'   },
                        { label: 'মোট ক্রয়মূল্য',  value: fa.summary.totalPurchasePrice, fmt,                         color: 'purple' },
                        { label: 'মোট Depreciation', value: fa.summary.totalDepreciation,  fmt,                         color: 'orange' },
                        { label: 'বর্তমান Book Value', value: fa.summary.totalBookValue,   fmt,                         color: 'green'  },
                      ].map(c => (
                        <div key={c.label} className="bg-white rounded-xl border border-gray-200 p-4">
                          <p className="text-xs text-gray-500">{c.label}</p>
                          <p className={`text-xl font-bold text-${c.color}-600 mt-1`}>{c.fmt(c.value)}</p>
                        </div>
                      ))}
                    </div>

                    {/* Category Summary */}
                    {fa.categories.length > 1 && (
                      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                        <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
                          <h3 className="text-sm font-semibold text-gray-700">Category অনুযায়ী</h3>
                        </div>
                        <table className="w-full text-sm">
                          <thead className="bg-gray-50">
                            <tr>{['Category', 'সংখ্যা', 'ক্রয়মূল্য', 'Depreciation', 'Book Value'].map(h =>
                              <th key={h} className="px-4 py-2 text-left text-xs font-semibold text-gray-500">{h}</th>)}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {fa.categories.map((c: any) => (
                              <tr key={c.name} className="hover:bg-gray-50">
                                <td className="px-4 py-2 font-medium text-gray-800">{c.name}</td>
                                <td className="px-4 py-2 text-gray-600">{c.count}</td>
                                <td className="px-4 py-2 text-purple-700 font-semibold">{fmt(c.purchasePrice)}</td>
                                <td className="px-4 py-2 text-orange-600">{fmt(c.totalDepreciation)}</td>
                                <td className="px-4 py-2 text-green-700 font-semibold">{fmt(c.bookValue)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Asset List */}
                    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                      <div className="px-4 py-3 border-b border-gray-100">
                        <h3 className="text-sm font-semibold text-gray-700">সকল Fixed Asset ({fa.rows.length}টি)</h3>
                      </div>
                      {fa.rows.length === 0 ? (
                        <div className="text-center py-10 text-gray-400 text-sm">কোনো Fixed Asset নেই</div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-sm">
                            <thead className="bg-gray-50">
                              <tr>{['Code', 'Name', 'Category', 'ক্রয় তারিখ', 'ক্রয়মূল্য', 'Residual', 'Useful Life', 'Dep Rate', 'বার্ষিক Dep.', 'মোট Dep.', 'Book Value', 'Dep %', 'Status'].map(h =>
                                <th key={h} className="px-3 py-2 text-left text-xs font-semibold text-gray-500 whitespace-nowrap">{h}</th>)}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                              {fa.rows.map((r: any) => (
                                <tr key={r.id} className="hover:bg-gray-50">
                                  <td className="px-3 py-2 font-mono text-xs text-gray-500">{r.code}</td>
                                  <td className="px-3 py-2 font-medium text-gray-900">{r.name}</td>
                                  <td className="px-3 py-2 text-gray-600">{r.category}</td>
                                  <td className="px-3 py-2 text-gray-500 whitespace-nowrap">{fmtDate(r.purchaseDate)}</td>
                                  <td className="px-3 py-2 text-right font-semibold text-purple-700 whitespace-nowrap">{fmt(r.purchasePrice)}</td>
                                  <td className="px-3 py-2 text-right text-gray-500 whitespace-nowrap">{fmt(r.residualValue)}</td>
                                  <td className="px-3 py-2 text-center text-gray-600">{r.usefulLife} yr</td>
                                  <td className="px-3 py-2 text-center whitespace-nowrap">
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-700">
                                      {r.depreciationRate}%/yr
                                    </span>
                                  </td>
                                  <td className="px-3 py-2 text-right text-orange-600 whitespace-nowrap">{fmt(r.yearlyDepreciation)}</td>
                                  <td className="px-3 py-2 text-right text-orange-700 whitespace-nowrap">{fmt(r.totalDepreciation)}</td>
                                  <td className="px-3 py-2 text-right font-bold text-green-700 whitespace-nowrap">{fmt(r.bookValue)}</td>
                                  <td className="px-3 py-2 text-center">
                                    <div className="flex items-center gap-1.5">
                                      <div className="flex-1 bg-gray-200 rounded-full h-1.5">
                                        <div className="bg-orange-400 h-1.5 rounded-full" style={{ width: `${Math.min(100, Number(depPct(r)))}%` }} />
                                      </div>
                                      <span className="text-xs text-gray-500 whitespace-nowrap">{depPct(r)}%</span>
                                    </div>
                                  </td>
                                  <td className="px-3 py-2">
                                    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${r.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>
                                      {r.isActive ? 'Active' : 'Inactive'}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                            <tfoot className="bg-red-50 border-t-2 border-red-200">
                              <tr>
                                <td colSpan={4} className="px-3 py-2 text-sm font-bold text-gray-700">মোট ({fa.rows.length}টি)</td>
                                <td className="px-3 py-2 text-right font-bold text-purple-700">{fmt(fa.summary.totalPurchasePrice)}</td>
                                <td colSpan={4}></td>
                                <td className="px-3 py-2 text-right font-bold text-orange-700">{fmt(fa.summary.totalDepreciation)}</td>
                                <td className="px-3 py-2 text-right font-bold text-green-700">{fmt(fa.summary.totalBookValue)}</td>
                                <td colSpan={2}></td>
                              </tr>
                            </tfoot>
                          </table>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })()}

          {/* ── Bank Statement ─────────────────────────────────────── */}
          {activeTab === 'bank' && (
            <div className="space-y-4">
              {/* Account selector */}
              <div className="bg-white rounded-xl border border-gray-200 p-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">Bank / Cash Account নির্বাচন করুন</label>
                <select
                  value={bankAccId}
                  onChange={e => {
                    const v = e.target.value ? Number(e.target.value) : '';
                    setBankAccId(v);
                    loadTab('bank', v);
                  }}
                  className="w-full max-w-sm border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-red-500"
                >
                  <option value="">— Account বেছে নিন —</option>
                  {bankStmt?.accounts.map(a => (
                    <option key={a.id} value={a.id}>{a.name} ({a.type})</option>
                  ))}
                </select>
              </div>

              {bankStmt && bankStmt.account && (
                <>
                  {/* Summary cards */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="bg-red-50 border border-red-100 rounded-xl p-4">
                      <p className="text-xs text-red-600 font-medium">Opening Balance</p>
                      <p className="text-xl font-bold text-red-700 mt-1">৳ {fmt(bankStmt.openingBalance)}</p>
                    </div>
                    <div className="bg-green-50 border border-green-100 rounded-xl p-4">
                      <p className="text-xs text-green-600 font-medium">মোট জমা (Credit IN)</p>
                      <p className="text-xl font-bold text-green-700 mt-1">৳ {fmt(bankStmt.totalCredit)}</p>
                    </div>
                    <div className="bg-red-50 border border-red-100 rounded-xl p-4">
                      <p className="text-xs text-red-600 font-medium">মোট উত্তোলন (Debit OUT)</p>
                      <p className="text-xl font-bold text-red-700 mt-1">৳ {fmt(bankStmt.totalDebit)}</p>
                    </div>
                    <div className={`${bankStmt.closingBalance >= 0 ? 'bg-indigo-50 border-indigo-100' : 'bg-red-50 border-red-100'} border rounded-xl p-4`}>
                      <p className={`text-xs font-medium ${bankStmt.closingBalance >= 0 ? 'text-indigo-600' : 'text-red-600'}`}>Closing Balance</p>
                      <p className={`text-xl font-bold mt-1 ${bankStmt.closingBalance >= 0 ? 'text-indigo-700' : 'text-red-700'}`}>৳ {fmt(bankStmt.closingBalance)}</p>
                    </div>
                  </div>

                  {/* Transaction table */}
                  <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                    <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-gray-700">
                        {bankStmt.account.name} — Transaction বিবরণ ({bankStmt.transactions.length}টি)
                      </h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase">#</th>
                            <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase">তারিখ</th>
                            <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase">Type</th>
                            <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase">Reference</th>
                            <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase">বিবরণ</th>
                            <th className="text-right px-4 py-2.5 text-xs font-semibold text-red-500 uppercase">Debit (OUT)</th>
                            <th className="text-right px-4 py-2.5 text-xs font-semibold text-green-600 uppercase">Credit (IN)</th>
                            <th className="text-right px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase">Balance</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                          {/* Opening Balance row */}
                          <tr className="bg-red-50">
                            <td className="px-4 py-2.5 text-gray-400">—</td>
                            <td className="px-4 py-2.5 text-gray-500 text-xs">{startDate}</td>
                            <td className="px-4 py-2.5">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700">Opening</span>
                            </td>
                            <td className="px-4 py-2.5 text-gray-400">—</td>
                            <td className="px-4 py-2.5 font-medium text-red-700">Opening Balance</td>
                            <td className="px-4 py-2.5 text-right text-gray-400">—</td>
                            <td className="px-4 py-2.5 text-right text-gray-400">—</td>
                            <td className="px-4 py-2.5 text-right font-semibold text-red-700">৳ {fmt(bankStmt.openingBalance)}</td>
                          </tr>
                          {bankStmt.transactions.length === 0 && (
                            <tr><td colSpan={8} className="text-center py-10 text-gray-400">এই সময়কালে কোনো transaction নেই</td></tr>
                          )}
                          {bankStmt.transactions.map((txn, i) => (
                            <tr key={i} className="hover:bg-gray-50">
                              <td className="px-4 py-2.5 text-gray-400 text-xs">{i + 1}</td>
                              <td className="px-4 py-2.5 text-gray-600 text-xs">{new Date(txn.date).toLocaleDateString('en-GB')}</td>
                              <td className="px-4 py-2.5">
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                                  txn.credit ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                                }`}>{txn.type}</span>
                              </td>
                              <td className="px-4 py-2.5 text-gray-500 text-xs">{txn.reference || '—'}</td>
                              <td className="px-4 py-2.5 text-gray-700">{txn.description}</td>
                              <td className="px-4 py-2.5 text-right font-medium text-red-600">
                                {txn.debit ? `৳ ${fmt(txn.debit)}` : '—'}
                              </td>
                              <td className="px-4 py-2.5 text-right font-medium text-green-600">
                                {txn.credit ? `৳ ${fmt(txn.credit)}` : '—'}
                              </td>
                              <td className={`px-4 py-2.5 text-right font-semibold ${txn.balance >= 0 ? 'text-red-700' : 'text-red-600'}`}>
                                ৳ {fmt(txn.balance)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot className="bg-gray-50 border-t-2 border-gray-200">
                          <tr>
                            <td colSpan={5} className="px-4 py-3 font-semibold text-gray-700">Closing Balance</td>
                            <td className="px-4 py-3 text-right font-bold text-red-600">৳ {fmt(bankStmt.totalDebit)}</td>
                            <td className="px-4 py-3 text-right font-bold text-green-600">৳ {fmt(bankStmt.totalCredit)}</td>
                            <td className={`px-4 py-3 text-right font-bold text-lg ${bankStmt.closingBalance >= 0 ? 'text-red-700' : 'text-red-600'}`}>
                              ৳ {fmt(bankStmt.closingBalance)}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                </>
              )}

              {bankStmt && !bankStmt.account && bankStmt.accounts.length > 0 && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-8 text-center text-red-600">
                  <Landmark size={40} className="mx-auto mb-3 opacity-50"/>
                  <p className="font-medium">উপরে থেকে একটি Bank / Cash Account নির্বাচন করুন</p>
                  <p className="text-sm text-red-400 mt-1">Account নির্বাচন করলে সেই account-এর সকল transaction দেখাবে</p>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
