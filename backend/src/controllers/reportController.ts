import { Request, Response } from 'express';
import prisma from '../lib/prisma';

const parseRange = (req: Request) => {
  const startDate = req.query.startDate ? new Date(req.query.startDate as string) : new Date(new Date().getFullYear(), 0, 1);
  const endDate   = req.query.endDate   ? new Date(req.query.endDate   as string) : new Date();
  endDate.setHours(23, 59, 59, 999);
  return { startDate, endDate };
};

const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const monthLabel = (key: string) => {
  const [y, m] = key.split('-');
  return new Date(Number(y), Number(m) - 1).toLocaleString('en-US', { month: 'short', year: 'numeric' });
};

// ─── Profit & Loss (Invoice Revenue + Production COGS) ───────────────────────
export const profitLoss = async (req: Request, res: Response): Promise<void> => {
  try {
    const { startDate, endDate } = parseRange(req);

    const [salesInvoices, payslips, depEntries, expenses, productionOrders] = await Promise.all([
      prisma.salesInvoice.findMany({
        where: { date: { gte: startDate, lte: endDate }, status: { notIn: ['DRAFT', 'CANCELLED'] } },
        select: {
          date: true, total: true,
          items: {
            select: {
              quantity: true, unitPrice: true, discount: true, total: true, itemId: true,
              item: { select: { id: true, name: true, code: true, category: true, costPrice: true } },
            },
          },
        },
      }),
      prisma.payslip.findMany({
        where: { status: { in: ['Approved', 'Paid'] }, createdAt: { gte: startDate, lte: endDate } },
        select: { netSalary: true, month: true, year: true },
      }),
      prisma.depreciationEntry.findMany({
        where: { date: { gte: startDate, lte: endDate } },
        select: { date: true, amount: true },
      }),
      prisma.expense.findMany({
        where: { date: { gte: startDate, lte: endDate } },
        select: { date: true, amount: true, category: true },
      }),
      // All production orders to build weighted avg unit cost per finished product
      prisma.productionOrder.findMany({
        select: {
          inputs:  { select: { quantity: true, unitCost: true } },
          outputs: { select: { itemId: true, quantity: true } },
        },
      }),
    ]);

    // ── Build unit cost map from production orders ─────────────────
    // unitCostMap[outputItemId] = weighted average production cost per unit
    const prodAccum: Record<number, { totalCost: number; totalQty: number }> = {};
    for (const order of productionOrders) {
      const totalInputCost = order.inputs.reduce((s: number, inp: any) => s + inp.quantity * inp.unitCost, 0);
      const totalOutputQty = order.outputs.reduce((s: number, out: any) => s + out.quantity, 0);
      if (totalOutputQty === 0 || totalInputCost === 0) continue;
      for (const out of order.outputs) {
        // Allocate input cost proportionally by output quantity
        const share = out.quantity / totalOutputQty;
        if (!prodAccum[out.itemId]) prodAccum[out.itemId] = { totalCost: 0, totalQty: 0 };
        prodAccum[out.itemId].totalCost += totalInputCost * share;
        prodAccum[out.itemId].totalQty  += out.quantity;
      }
    }
    const unitCostMap: Record<number, number> = {};
    for (const [id, acc] of Object.entries(prodAccum)) {
      unitCostMap[Number(id)] = acc.totalQty > 0 ? acc.totalCost / acc.totalQty : 0;
    }

    // ── Per-product breakdown (from invoice items) ─────────────────
    const productMap: Record<number, {
      id: number; name: string; code: string; category: string | null;
      qty: number; revenue: number; cost: number;
    }> = {};

    salesInvoices.forEach((inv: any) => {
      inv.items.forEach((li: any) => {
        if (!li.item) return;
        const rev = li.total;
        // Use production-derived unit cost; fallback to item.costPrice
        const unitCost = unitCostMap[li.item.id] ?? (li.item.costPrice ?? 0);
        const cst = li.quantity * unitCost;
        const key = li.item.id;
        if (!productMap[key]) {
          productMap[key] = { id: li.item.id, name: li.item.name, code: li.item.code, category: li.item.category, qty: 0, revenue: 0, cost: 0 };
        }
        productMap[key].qty     += li.quantity;
        productMap[key].revenue += rev;
        productMap[key].cost    += cst;
      });
    });

    const products = Object.values(productMap)
      .map(p => ({ ...p, grossProfit: p.revenue - p.cost, margin: p.revenue > 0 ? ((p.revenue - p.cost) / p.revenue * 100) : 0 }))
      .sort((a, b) => b.revenue - a.revenue);

    const revenue     = salesInvoices.reduce((s: number, i: any) => s + i.total, 0);
    const cogs        = products.reduce((s, p) => s + p.cost, 0);
    const grossProfit = revenue - cogs;

    const salariesTotal = payslips.reduce((s, p) => s + p.netSalary, 0);
    const depTotal      = depEntries.reduce((s, d) => s + d.amount, 0);
    const expensesTotal = expenses.reduce((s, e) => s + e.amount, 0);
    const totalOpex     = salariesTotal + depTotal + expensesTotal;
    const netProfit     = grossProfit - totalOpex;

    // ── Monthly breakdown ──────────────────────────────────────────
    const monthMap: Record<string, { revenue: number; cogs: number; salaries: number; depreciation: number; expenses: number }> = {};
    const ensureMonth = (k: string) => {
      if (!monthMap[k]) monthMap[k] = { revenue: 0, cogs: 0, salaries: 0, depreciation: 0, expenses: 0 };
    };
    salesInvoices.forEach((inv: any) => {
      const k = monthKey(new Date(inv.date)); ensureMonth(k);
      monthMap[k].revenue += inv.total;
      inv.items.forEach((li: any) => {
        if (li.item) {
          const unitCost = unitCostMap[li.item.id] ?? (li.item.costPrice ?? 0);
          monthMap[k].cogs += li.quantity * unitCost;
        }
      });
    });
    payslips.forEach(p => {
      const k = `${p.year}-${String(p.month).padStart(2, '0')}`; ensureMonth(k);
      monthMap[k].salaries += p.netSalary;
    });
    depEntries.forEach(d => {
      const k = monthKey(new Date(d.date)); ensureMonth(k);
      monthMap[k].depreciation += d.amount;
    });
    expenses.forEach(e => {
      const k = monthKey(new Date(e.date)); ensureMonth(k);
      monthMap[k].expenses += e.amount;
    });

    const monthly = Object.entries(monthMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, v]) => ({
        month: monthLabel(key),
        revenue: v.revenue, cogs: v.cogs,
        expenses: v.salaries + v.depreciation + v.expenses,
        grossProfit: v.revenue - v.cogs,
        netProfit: v.revenue - v.cogs - v.salaries - v.depreciation - v.expenses,
      }));

    // ── Expense category breakdown ─────────────────────────────────
    const expCatMap: Record<string, number> = {};
    expenses.forEach(e => { expCatMap[e.category] = (expCatMap[e.category] || 0) + e.amount; });
    const expenseBreakdown = Object.entries(expCatMap).map(([cat, amt]) => ({ category: cat, amount: amt })).sort((a, b) => b.amount - a.amount);

    res.json({
      summary: {
        revenue, cogs, grossProfit,
        expenses: { salaries: salariesTotal, depreciation: depTotal, other: expensesTotal, total: totalOpex, breakdown: expenseBreakdown },
        netProfit,
        grossMargin: revenue > 0 ? (grossProfit / revenue * 100) : 0,
        netMargin:   revenue > 0 ? (netProfit   / revenue * 100) : 0,
      },
      products,
      monthly,
      counts: { invoices: salesInvoices.length, products: products.length, payslips: payslips.length },
    });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

// ─── Balance Sheet ─────────────────────────────────────────────────────────
export const balanceSheet = async (req: Request, res: Response): Promise<void> => {
  try {
    const asOf = req.query.date ? new Date(req.query.date as string) : new Date();
    asOf.setHours(23, 59, 59, 999);

    const [bankAccounts, salesInvoices, purchaseInvoices, inventoryItems, fixedAssets] = await Promise.all([
      prisma.bankAccount.findMany({ where: { isActive: true }, select: { name: true, currentBalance: true, type: true } }),
      prisma.salesInvoice.findMany({
        where: { date: { lte: asOf }, status: { notIn: ['DRAFT', 'CANCELLED'] } },
        select: { total: true, amountPaid: true, status: true },
      }),
      prisma.purchaseInvoice.findMany({
        where: { date: { lte: asOf }, status: { notIn: ['DRAFT', 'CANCELLED'] } },
        select: { total: true, amountPaid: true },
      }),
      prisma.inventoryItem.findMany({ where: { isActive: true }, select: { currentStock: true, costPrice: true, name: true } }),
      prisma.fixedAsset.findMany({ where: { isActive: true }, select: { name: true, purchasePrice: true, currentValue: true, category: true } }),
    ]);

    const cashTotal        = bankAccounts.reduce((s, b) => s + b.currentBalance, 0);
    const receivables      = salesInvoices.reduce((s, i) => s + Math.max(i.total - i.amountPaid, 0), 0);
    const inventoryValue   = inventoryItems.reduce((s, i) => s + i.currentStock * i.costPrice, 0);
    const totalCurrentAssets = cashTotal + receivables + inventoryValue;

    const fixedAssetValue  = fixedAssets.reduce((s, a) => s + a.currentValue, 0);
    const totalAssets      = totalCurrentAssets + fixedAssetValue;

    const payables         = purchaseInvoices.reduce((s, i) => s + Math.max(i.total - i.amountPaid, 0), 0);
    const totalLiabilities = payables;
    const equity           = totalAssets - totalLiabilities;

    res.json({
      asOf,
      assets: {
        current: {
          bankAccounts: bankAccounts.map(b => ({ name: b.name, type: b.type, balance: b.currentBalance })),
          cashTotal,
          receivables,
          inventoryValue,
          inventoryItems: inventoryItems.map(i => ({ name: i.name, value: i.currentStock * i.costPrice })),
          total: totalCurrentAssets,
        },
        fixed: {
          items: fixedAssets.map(a => ({ name: a.name, category: a.category, bookValue: a.currentValue })),
          total: fixedAssetValue,
        },
        total: totalAssets,
      },
      liabilities: {
        payables,
        payableDetails: purchaseInvoices
          .filter(i => i.total - i.amountPaid > 0)
          .map(i => ({ outstanding: i.total - i.amountPaid })),
        total: totalLiabilities,
      },
      equity: { total: equity },
    });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

// ─── Customer Summary ──────────────────────────────────────────────────────
export const customerSummary = async (req: Request, res: Response): Promise<void> => {
  try {
    const { startDate, endDate } = parseRange(req);

    const invoices = await prisma.salesInvoice.findMany({
      where: { date: { gte: startDate, lte: endDate }, status: { not: 'CANCELLED' } },
      include: { customer: { select: { id: true, name: true, phone: true } } },
    });

    const receipts = await prisma.receipt.findMany({
      where: { date: { gte: startDate, lte: endDate }, customerId: { not: null } },
      select: { customerId: true, amount: true },
    });

    const map: Record<number, { id: number; name: string; phone?: string; invoiceCount: number; subtotal: number; tax: number; discount: number; total: number; amountPaid: number; receipts: number }> = {};

    invoices.forEach(inv => {
      const cid = inv.customerId;
      if (!map[cid]) map[cid] = { id: cid, name: inv.customer.name, phone: inv.customer.phone || '', invoiceCount: 0, subtotal: 0, tax: 0, discount: 0, total: 0, amountPaid: 0, receipts: 0 };
      map[cid].invoiceCount++;
      map[cid].subtotal   += inv.subtotal;
      map[cid].tax        += inv.tax;
      map[cid].discount   += inv.discount;
      map[cid].total      += inv.total;
      map[cid].amountPaid += inv.amountPaid;
    });

    receipts.forEach(r => {
      const cid = r.customerId!;
      if (map[cid]) map[cid].receipts += r.amount;
    });

    const rows = Object.values(map)
      .map(r => ({ ...r, balance: r.total - r.amountPaid }))
      .sort((a, b) => b.total - a.total);

    res.json({
      rows,
      totals: {
        invoiceCount: rows.reduce((s, r) => s + r.invoiceCount, 0),
        total:        rows.reduce((s, r) => s + r.total, 0),
        amountPaid:   rows.reduce((s, r) => s + r.amountPaid, 0),
        balance:      rows.reduce((s, r) => s + r.balance, 0),
        receipts:     rows.reduce((s, r) => s + r.receipts, 0),
      },
    });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

// ─── Supplier Summary ──────────────────────────────────────────────────────
export const supplierSummary = async (req: Request, res: Response): Promise<void> => {
  try {
    const { startDate, endDate } = parseRange(req);

    const invoices = await prisma.purchaseInvoice.findMany({
      where: { date: { gte: startDate, lte: endDate }, status: { not: 'CANCELLED' } },
      include: { supplier: { select: { id: true, name: true, phone: true } } },
    });

    const payments = await prisma.payment.findMany({
      where: { date: { gte: startDate, lte: endDate }, supplierId: { not: null } },
      select: { supplierId: true, amount: true },
    });

    const map: Record<number, { id: number; name: string; phone?: string; invoiceCount: number; total: number; amountPaid: number; payments: number }> = {};

    invoices.forEach(inv => {
      const sid = inv.supplierId;
      if (!map[sid]) map[sid] = { id: sid, name: inv.supplier.name, phone: inv.supplier.phone || '', invoiceCount: 0, total: 0, amountPaid: 0, payments: 0 };
      map[sid].invoiceCount++;
      map[sid].total      += inv.total;
      map[sid].amountPaid += inv.amountPaid;
    });

    payments.forEach(p => {
      const sid = p.supplierId!;
      if (map[sid]) map[sid].payments += p.amount;
    });

    const rows = Object.values(map)
      .map(r => ({ ...r, balance: r.total - r.amountPaid }))
      .sort((a, b) => b.total - a.total);

    res.json({
      rows,
      totals: {
        invoiceCount: rows.reduce((s, r) => s + r.invoiceCount, 0),
        total:        rows.reduce((s, r) => s + r.total, 0),
        amountPaid:   rows.reduce((s, r) => s + r.amountPaid, 0),
        balance:      rows.reduce((s, r) => s + r.balance, 0),
        payments:     rows.reduce((s, r) => s + r.payments, 0),
      },
    });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

// ─── Receipts Summary ─────────────────────────────────────────────────────
export const receiptsSummary = async (req: Request, res: Response): Promise<void> => {
  try {
    const { startDate, endDate } = parseRange(req);

    const receipts = await prisma.receipt.findMany({
      where: { date: { gte: startDate, lte: endDate } },
      include: {
        bankAccount: { select: { name: true, type: true } },
        customer:    { select: { name: true } },
      },
      orderBy: { date: 'asc' },
    });

    const total = receipts.reduce((s, r) => s + r.amount, 0);
    const count = receipts.length;

    // By account
    const byAccount: Record<string, { accountName: string; type: string; total: number; count: number }> = {};
    receipts.forEach(r => {
      const k = r.bankAccount.name;
      if (!byAccount[k]) byAccount[k] = { accountName: k, type: r.bankAccount.type, total: 0, count: 0 };
      byAccount[k].total += r.amount;
      byAccount[k].count++;
    });

    // Monthly
    const byMonth: Record<string, number> = {};
    receipts.forEach(r => {
      const k = monthKey(new Date(r.date));
      byMonth[k] = (byMonth[k] || 0) + r.amount;
    });
    const monthly = Object.entries(byMonth)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => ({ month: monthLabel(k), total: v }));

    res.json({
      total, count,
      byAccount: Object.values(byAccount).sort((a, b) => b.total - a.total),
      monthly,
      recent: receipts.slice(-10).reverse().map(r => ({
        id: r.id, receiptNumber: r.receiptNumber, date: r.date,
        amount: r.amount, accountName: r.bankAccount.name,
        customerName: r.customer?.name || 'Walk-in',
        description: r.description,
      })),
    });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

// ─── Payroll Summary ──────────────────────────────────────────────────────
export const payrollSummary = async (req: Request, res: Response): Promise<void> => {
  try {
    const { startDate, endDate } = parseRange(req);

    const payslips = await prisma.payslip.findMany({
      where: { createdAt: { gte: startDate, lte: endDate } },
      include: { employee: { select: { name: true, department: true, designation: true } } },
      orderBy: [{ year: 'asc' }, { month: 'asc' }],
    });

    const totalBasic       = payslips.reduce((s, p) => s + p.basicSalary, 0);
    const totalAllowances  = payslips.reduce((s, p) => s + p.allowances, 0);
    const totalDeductions  = payslips.reduce((s, p) => s + p.deductions, 0);
    const totalNet         = payslips.reduce((s, p) => s + p.netSalary, 0);

    // By month
    const monthMap: Record<string, { label: string; basic: number; allowances: number; deductions: number; net: number; count: number }> = {};
    payslips.forEach(p => {
      const k = `${p.year}-${String(p.month).padStart(2, '0')}`;
      const label = new Date(p.year, p.month - 1).toLocaleString('en-US', { month: 'short', year: 'numeric' });
      if (!monthMap[k]) monthMap[k] = { label, basic: 0, allowances: 0, deductions: 0, net: 0, count: 0 };
      monthMap[k].basic       += p.basicSalary;
      monthMap[k].allowances  += p.allowances;
      monthMap[k].deductions  += p.deductions;
      monthMap[k].net         += p.netSalary;
      monthMap[k].count++;
    });
    const byMonth = Object.entries(monthMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => v);

    // By employee
    const empMap: Record<number, { name: string; department: string; designation: string; basic: number; allowances: number; deductions: number; net: number; count: number }> = {};
    payslips.forEach(p => {
      const eid = p.employeeId;
      if (!empMap[eid]) empMap[eid] = { name: p.employee.name, department: p.employee.department || '', designation: p.employee.designation || '', basic: 0, allowances: 0, deductions: 0, net: 0, count: 0 };
      empMap[eid].basic       += p.basicSalary;
      empMap[eid].allowances  += p.allowances;
      empMap[eid].deductions  += p.deductions;
      empMap[eid].net         += p.netSalary;
      empMap[eid].count++;
    });
    const byEmployee = Object.values(empMap).sort((a, b) => b.net - a.net);

    // Status breakdown
    const statusBreakdown = {
      draft:    payslips.filter(p => p.status === 'Draft').length,
      approved: payslips.filter(p => p.status === 'Approved').length,
      paid:     payslips.filter(p => p.status === 'Paid').length,
    };

    res.json({
      summary: { totalBasic, totalAllowances, totalDeductions, totalNet, count: payslips.length },
      byMonth,
      byEmployee,
      statusBreakdown,
    });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

// ─── Expense Report ────────────────────────────────────────────────────────
export const expenseReport = async (req: Request, res: Response): Promise<void> => {
  try {
    const { startDate, endDate } = parseRange(req);

    const expenses = await prisma.expense.findMany({
      where: { date: { gte: startDate, lte: endDate } },
      include: { bankAccount: { select: { name: true, type: true } } },
      orderBy: { date: 'desc' },
    });

    const total = expenses.reduce((s, e) => s + e.amount, 0);
    const count = expenses.length;

    // By category
    const catMap: Record<string, { category: string; total: number; count: number }> = {};
    expenses.forEach(e => {
      if (!catMap[e.category]) catMap[e.category] = { category: e.category, total: 0, count: 0 };
      catMap[e.category].total += e.amount;
      catMap[e.category].count++;
    });
    const byCategory = Object.values(catMap).sort((a, b) => b.total - a.total);

    // Monthly
    const monthMap: Record<string, number> = {};
    expenses.forEach(e => {
      const k = monthKey(new Date(e.date));
      monthMap[k] = (monthMap[k] || 0) + e.amount;
    });
    const monthly = Object.entries(monthMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => ({ month: monthLabel(k), total: v }));

    // By bank account
    const accMap: Record<string, { name: string; total: number; count: number }> = {};
    expenses.forEach(e => {
      const k = e.bankAccount.name;
      if (!accMap[k]) accMap[k] = { name: k, total: 0, count: 0 };
      accMap[k].total += e.amount;
      accMap[k].count++;
    });
    const byAccount = Object.values(accMap).sort((a, b) => b.total - a.total);

    res.json({
      total, count,
      byCategory, monthly, byAccount,
      expenses: expenses.map(e => ({
        id: e.id, expenseNumber: e.expenseNumber, date: e.date,
        category: e.category, description: e.description,
        amount: e.amount, paidTo: e.paidTo, accountName: e.bankAccount.name,
      })),
    });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

// ─── Loan Report ───────────────────────────────────────────────────────────
export const loanReport = async (req: Request, res: Response): Promise<void> => {
  try {
    const loans = await prisma.loan.findMany({
      include: {
        repayments: { select: { amount: true, principal: true, interest: true, date: true } },
        bankAccount: { select: { name: true } },
        employee:    { select: { name: true } },
      },
      orderBy: { startDate: 'desc' },
    });

    const process = (loan: any) => {
      const totalPaid      = loan.repayments.reduce((s: number, r: any) => s + r.principal, 0);
      const totalInterest  = loan.repayments.reduce((s: number, r: any) => s + r.interest, 0);
      const outstanding    = Math.max(0, loan.principalAmount - totalPaid);
      return { ...loan, totalPaid, totalInterest, outstanding };
    };

    const given    = loans.filter(l => l.type === 'given').map(process);
    const received = loans.filter(l => l.type === 'received').map(process);

    res.json({
      summary: {
        givenCount:            given.length,
        givenTotal:            given.reduce((s, l) => s + l.principalAmount, 0),
        givenOutstanding:      given.reduce((s, l) => s + l.outstanding, 0),
        receivedCount:         received.length,
        receivedTotal:         received.reduce((s, l) => s + l.principalAmount, 0),
        receivedOutstanding:   received.reduce((s, l) => s + l.outstanding, 0),
      },
      given, received,
    });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

// ─── Cash Flow ─────────────────────────────────────────────────────────────
export const cashFlow = async (req: Request, res: Response): Promise<void> => {
  try {
    const { startDate, endDate } = parseRange(req);

    const [receipts, payments, expenses, loansGiven, loansReceived, payslips, repayGiven, repayReceived] = await Promise.all([
      prisma.receipt.findMany({
        where: { date: { gte: startDate, lte: endDate } },
        include: { customer: { select: { name: true } } },
      }),
      prisma.payment.findMany({
        where: { date: { gte: startDate, lte: endDate } },
        include: { supplier: { select: { name: true } } },
      }),
      prisma.expense.findMany({
        where: { date: { gte: startDate, lte: endDate } },
      }),
      prisma.loan.findMany({
        where: { type: 'given', startDate: { gte: startDate, lte: endDate } },
      }),
      prisma.loan.findMany({
        where: { type: 'received', startDate: { gte: startDate, lte: endDate } },
      }),
      prisma.payslip.findMany({
        where: { status: { in: ['Approved', 'Paid'] }, createdAt: { gte: startDate, lte: endDate } },
        include: { employee: { select: { name: true } } },
      }),
      // Loan repayments received (from given loans)
      prisma.loanRepayment.findMany({
        where: { date: { gte: startDate, lte: endDate }, loan: { type: 'given' } },
        include: { loan: { select: { partyName: true } } },
      }),
      // Loan repayments paid (for received loans)
      prisma.loanRepayment.findMany({
        where: { date: { gte: startDate, lte: endDate }, loan: { type: 'received' } },
        include: { loan: { select: { partyName: true } } },
      }),
    ]);

    const totalInflows = {
      receipts:        receipts.reduce((s, r) => s + r.amount, 0),
      loanReceived:    loansReceived.reduce((s, l) => s + l.principalAmount, 0),
      loanRepayBack:   repayGiven.reduce((s, r) => s + r.amount, 0),
    };

    const totalOutflows = {
      payments:        payments.reduce((s, p) => s + p.amount, 0),
      expenses:        expenses.reduce((s, e) => s + e.amount, 0),
      loanGiven:       loansGiven.reduce((s, l) => s + l.principalAmount, 0),
      salaries:        payslips.reduce((s, p) => s + p.netSalary, 0),
      loanRepayPaid:   repayReceived.reduce((s, r) => s + r.amount, 0),
    };

    const netInflow  = Object.values(totalInflows).reduce((s, v) => s + v, 0);
    const netOutflow = Object.values(totalOutflows).reduce((s, v) => s + v, 0);
    const netCash    = netInflow - netOutflow;

    // Monthly breakdown
    const monthMap: Record<string, { inflow: number; outflow: number }> = {};
    const ensureM = (k: string) => { if (!monthMap[k]) monthMap[k] = { inflow: 0, outflow: 0 }; };

    receipts.forEach(r => { const k = monthKey(new Date(r.date)); ensureM(k); monthMap[k].inflow += r.amount; });
    loansReceived.forEach(l => { const k = monthKey(new Date(l.startDate)); ensureM(k); monthMap[k].inflow += l.principalAmount; });
    repayGiven.forEach(r => { const k = monthKey(new Date(r.date)); ensureM(k); monthMap[k].inflow += r.amount; });

    payments.forEach(p => { const k = monthKey(new Date(p.date)); ensureM(k); monthMap[k].outflow += p.amount; });
    expenses.forEach(e => { const k = monthKey(new Date(e.date)); ensureM(k); monthMap[k].outflow += e.amount; });
    loansGiven.forEach(l => { const k = monthKey(new Date(l.startDate)); ensureM(k); monthMap[k].outflow += l.principalAmount; });
    repayReceived.forEach(r => { const k = monthKey(new Date(r.date)); ensureM(k); monthMap[k].outflow += r.amount; });
    payslips.forEach(p => { const k = `${p.year}-${String(p.month).padStart(2,'0')}`; ensureM(k); monthMap[k].outflow += p.netSalary; });

    const monthly = Object.entries(monthMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => ({ month: monthLabel(k), ...v, net: v.inflow - v.outflow }));

    res.json({
      inflows: totalInflows, outflows: totalOutflows,
      netInflow, netOutflow, netCash,
      monthly,
      details: {
        receipts:      receipts.length,
        payments:      payments.length,
        expenses:      expenses.length,
        loanGiven:     loansGiven.length,
        loanReceived:  loansReceived.length,
        payslips:      payslips.length,
      },
    });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

// ─── Trial Balance ─────────────────────────────────────────────────────────
export const trialBalance = async (req: Request, res: Response): Promise<void> => {
  try {
    const asOf = req.query.date ? new Date(req.query.date as string) : new Date();
    asOf.setHours(23, 59, 59, 999);

    const accounts = await prisma.account.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } });

    const lines = await prisma.journalLine.findMany({
      where: { journal: { isPosted: true, date: { lte: asOf } } },
      include: { account: { select: { id: true, code: true, name: true, type: true } } },
    });

    // Sum debits/credits per account
    const map: Record<number, { code: string; name: string; type: string; debit: number; credit: number }> = {};
    accounts.forEach(a => {
      map[a.id] = { code: a.code, name: a.name, type: a.type, debit: 0, credit: 0 };
    });
    lines.forEach(l => {
      if (!map[l.accountId]) return;
      map[l.accountId].debit  += l.debit  || 0;
      map[l.accountId].credit += l.credit || 0;
    });

    const rows = Object.values(map)
      .filter(r => r.debit > 0 || r.credit > 0)
      .sort((a, b) => a.code.localeCompare(b.code));

    const totalDebit  = rows.reduce((s, r) => s + r.debit, 0);
    const totalCredit = rows.reduce((s, r) => s + r.credit, 0);

    res.json({ rows, totalDebit, totalCredit, balanced: Math.abs(totalDebit - totalCredit) < 0.01 });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

// ─── Bank Statement ────────────────────────────────────────────────────────
export const bankStatement = async (req: Request, res: Response): Promise<void> => {
  try {
    const accountId = req.query.accountId ? Number(req.query.accountId) : null;
    const startDate = req.query.startDate ? new Date(req.query.startDate as string) : new Date(new Date().getFullYear(), 0, 1);
    const endDate   = req.query.endDate   ? new Date(req.query.endDate as string)   : new Date();
    startDate.setHours(0, 0, 0, 0);
    endDate.setHours(23, 59, 59, 999);

    // Get all bank accounts
    const accounts = await prisma.bankAccount.findMany({ orderBy: { name: 'asc' } });

    if (!accountId) {
      res.json({ accounts, transactions: [], openingBalance: 0, closingBalance: 0, totalDebit: 0, totalCredit: 0 });
      return;
    }

    const account = await prisma.bankAccount.findUnique({ where: { id: accountId } });
    if (!account) { res.status(404).json({ message: 'Account not found' }); return; }

    // Calculate opening balance (all transactions before startDate)
    const [prevReceipts, prevPayments, prevExpenses, prevTransfersIn, prevTransfersOut] = await Promise.all([
      prisma.receipt.aggregate({ where: { bankAccountId: accountId, date: { lt: startDate } }, _sum: { amount: true } }),
      prisma.payment.aggregate({ where: { bankAccountId: accountId, date: { lt: startDate } }, _sum: { amount: true } }),
      prisma.expense.aggregate({ where: { bankAccountId: accountId, date: { lt: startDate } }, _sum: { amount: true } }),
      prisma.interAccountTransfer.aggregate({ where: { toAccountId: accountId, date: { lt: startDate } }, _sum: { amount: true } }),
      prisma.interAccountTransfer.aggregate({ where: { fromAccountId: accountId, date: { lt: startDate } }, _sum: { amount: true } }),
    ]);

    const openingBalance = account.openingBalance
      + (prevReceipts._sum.amount     ?? 0)
      - (prevPayments._sum.amount     ?? 0)
      - (prevExpenses._sum.amount     ?? 0)
      + (prevTransfersIn._sum.amount  ?? 0)
      - (prevTransfersOut._sum.amount ?? 0);

    // Fetch transactions within date range
    const [receipts, payments, expenses, transfersIn, transfersOut] = await Promise.all([
      prisma.receipt.findMany({
        where: { bankAccountId: accountId, date: { gte: startDate, lte: endDate } },
        include: { customer: { select: { name: true } } },
        orderBy: { date: 'asc' },
      }),
      prisma.payment.findMany({
        where: { bankAccountId: accountId, date: { gte: startDate, lte: endDate } },
        include: {
          supplier: { select: { name: true } },
          employee: { select: { name: true } },
        },
        orderBy: { date: 'asc' },
      }),
      prisma.expense.findMany({
        where: { bankAccountId: accountId, date: { gte: startDate, lte: endDate } },
        orderBy: { date: 'asc' },
      }),
      prisma.interAccountTransfer.findMany({
        where: { toAccountId: accountId, date: { gte: startDate, lte: endDate } },
        include: { fromAccount: { select: { name: true } } },
        orderBy: { date: 'asc' },
      }),
      prisma.interAccountTransfer.findMany({
        where: { fromAccountId: accountId, date: { gte: startDate, lte: endDate } },
        include: { toAccount: { select: { name: true } } },
        orderBy: { date: 'asc' },
      }),
    ]);

    // Build unified transaction list
    const txns: { date: Date; type: string; reference: string; description: string; debit: number; credit: number }[] = [];

    receipts.forEach(r => txns.push({
      date: r.date, type: 'Receipt',
      reference: r.receiptNumber || '',
      description: r.customer?.name ? `Receipt from ${r.customer.name}` : (r.description || 'Receipt'),
      debit: 0, credit: r.amount,
    }));

    payments.forEach(p => txns.push({
      date: p.date, type: 'Payment',
      reference: p.paymentNumber || '',
      description: p.supplier?.name ? `Payment to ${p.supplier.name}` :
                   p.employee?.name ? `Salary — ${p.employee.name}` :
                   (p.description || 'Payment'),
      debit: p.amount, credit: 0,
    }));

    expenses.forEach(e => txns.push({
      date: e.date, type: 'Expense',
      reference: e.expenseNumber || '',
      description: e.paidTo ? `${e.category} — ${e.paidTo}` : (e.description || e.category || 'Expense'),
      debit: e.amount, credit: 0,
    }));

    transfersIn.forEach(t => txns.push({
      date: t.date, type: 'Transfer In',
      reference: t.transferNumber || '',
      description: `Transfer from ${t.fromAccount.name}`,
      debit: 0, credit: t.amount,
    }));

    transfersOut.forEach(t => txns.push({
      date: t.date, type: 'Transfer Out',
      reference: t.transferNumber || '',
      description: `Transfer to ${t.toAccount.name}`,
      debit: t.amount, credit: 0,
    }));

    // Sort by date, compute running balance
    txns.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    let balance = openingBalance;
    const transactions = txns.map(t => {
      balance += t.credit - t.debit;
      return {
        date: t.date,
        type: t.type,
        reference: t.reference,
        description: t.description,
        debit:  t.debit  || null,
        credit: t.credit || null,
        balance,
      };
    });

    const totalDebit  = txns.reduce((s, t) => s + t.debit, 0);
    const totalCredit = txns.reduce((s, t) => s + t.credit, 0);
    const closingBalance = openingBalance + totalCredit - totalDebit;

    res.json({ accounts, account, transactions, openingBalance, closingBalance, totalDebit, totalCredit });
  } catch (error) {
    console.error('bankStatement error:', error);
    res.status(500).json({ message: 'Server error', error: String(error) });
  }
};

// ── Wood Usage Report ─────────────────────────────────────────────────────────
export const woodUsageReport = async (req: Request, res: Response): Promise<void> => {
  try {
    const { from, to } = req.query as { from?: string; to?: string };
    const where: any = { status: 'Completed' };
    if (from || to) {
      where.date = {};
      if (from) where.date.gte = new Date(from);
      if (to)   where.date.lte = new Date(to + 'T23:59:59');
    }

    const orders = await prisma.productionOrder.findMany({
      where,
      include: {
        customer: { select: { id: true, name: true } },
        inputs:   { include: { item: { select: { id: true, name: true, unit: true } } } },
        outputs:  { include: { item: { select: { id: true, name: true, unit: true } } } },
      },
      orderBy: { date: 'desc' },
    });

    // Per-wood summary: { woodName → { totalQty, totalCost, customers: [...] } }
    const woodMap: Record<string, {
      woodId: number; woodName: string; unit: string;
      totalQty: number; totalCost: number;
      customers: { customerId: number | null; customerName: string; qty: number; cost: number; orderNumber: string; date: string; outputs: string[] }[];
    }> = {};

    for (const order of orders) {
      order.inputs.forEach((inp, idx) => {
        const key  = String(inp.item?.id);
        const cost = inp.quantity * inp.unitCost;
        // Show only the corresponding output row (same index)
        const correspondingOutput = order.outputs[idx];
        const outputLabel = correspondingOutput
          ? `${correspondingOutput.item?.name} ×${correspondingOutput.quantity}`
          : '—';

        if (!woodMap[key]) {
          woodMap[key] = {
            woodId: inp.item?.id ?? 0,
            woodName: inp.item?.name ?? '',
            unit: inp.item?.unit ?? '',
            totalQty: 0, totalCost: 0,
            customers: [],
          };
        }
        woodMap[key].totalQty  += inp.quantity;
        woodMap[key].totalCost += cost;
        woodMap[key].customers.push({
          customerId:   order.customerId ?? null,
          customerName: order.customer?.name ?? 'N/A (Customer নেই)',
          qty:          inp.quantity,
          cost,
          orderNumber:  order.orderNumber,
          date:         order.date.toISOString().split('T')[0],
          outputs:      [outputLabel],
        });
      });
    }

    const woods = Object.values(woodMap).sort((a, b) => a.woodName.localeCompare(b.woodName));
    res.json({ woods, totalOrders: orders.length });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: String(error) });
  }
};

// ── Delivery Notes Report ─────────────────────────────────────────────────────
export const deliveryReport = async (req: Request, res: Response): Promise<void> => {
  try {
    const { from, to } = req.query as { from?: string; to?: string };
    const where: any = {};
    if (from || to) {
      where.date = {};
      if (from) where.date.gte = new Date(from);
      if (to)   where.date.lte = new Date(to + 'T23:59:59');
    }

    const notes = await prisma.deliveryNote.findMany({
      where,
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        items: {
          include: { item: { select: { id: true, name: true, unit: true, code: true } } },
        },
      },
      orderBy: { date: 'desc' },
    });

    // Per-delivery flat list
    const rows = notes.map(n => ({
      id:              n.id,
      deliveryNumber:  n.deliveryNumber,
      date:            n.date.toISOString().slice(0, 10),
      status:          n.status,
      customerId:      n.customerId,
      customerName:    n.customer.name,
      customerPhone:   n.customer.phone ?? '',
      deliveryAddress: n.deliveryAddress ?? '',
      notes:           n.notes ?? '',
      items: n.items.map(i => ({
        itemId:      i.itemId,
        itemName:    i.item.name,
        itemCode:    i.item.code,
        unit:        i.item.unit,
        quantity:    i.quantity,
        description: i.description ?? '',
      })),
      totalItems: n.items.reduce((s, i) => s + i.quantity, 0),
    }));

    // Customer summary: per customer → deliveries + items
    const custMap: Record<number, {
      customerId: number; customerName: string;
      deliveries: number; totalItems: number;
      products: Record<number, { itemName: string; unit: string; qty: number }>;
    }> = {};
    for (const n of notes) {
      if (!custMap[n.customerId]) {
        custMap[n.customerId] = {
          customerId: n.customerId, customerName: n.customer.name,
          deliveries: 0, totalItems: 0, products: {},
        };
      }
      custMap[n.customerId].deliveries++;
      for (const i of n.items) {
        custMap[n.customerId].totalItems += i.quantity;
        if (!custMap[n.customerId].products[i.itemId]) {
          custMap[n.customerId].products[i.itemId] = { itemName: i.item.name, unit: i.item.unit, qty: 0 };
        }
        custMap[n.customerId].products[i.itemId].qty += i.quantity;
      }
    }
    const customers = Object.values(custMap).map(c => ({
      ...c, products: Object.values(c.products).sort((a, b) => a.itemName.localeCompare(b.itemName)),
    })).sort((a, b) => a.customerName.localeCompare(b.customerName));

    // Product summary: per product → total qty delivered + customers
    const prodMap: Record<number, { itemName: string; unit: string; totalQty: number; customers: string[] }> = {};
    for (const n of notes) {
      for (const i of n.items) {
        if (!prodMap[i.itemId]) prodMap[i.itemId] = { itemName: i.item.name, unit: i.item.unit, totalQty: 0, customers: [] };
        prodMap[i.itemId].totalQty += i.quantity;
        if (!prodMap[i.itemId].customers.includes(n.customer.name))
          prodMap[i.itemId].customers.push(n.customer.name);
      }
    }
    const products = Object.values(prodMap).sort((a, b) => b.totalQty - a.totalQty);

    res.json({ totalDeliveries: notes.length, rows, customers, products });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: String(error) });
  }
};

// ─── Item Sales Report ──────────────────────────────────────────────────────
export const itemSalesReport = async (req: Request, res: Response): Promise<void> => {
  try {
    const { from, to } = req.query as { from?: string; to?: string };
    const where: any = {};
    if (from || to) {
      where.invoice = { date: {} };
      if (from) where.invoice.date.gte = new Date(from);
      if (to)   where.invoice.date.lte = new Date(to + 'T23:59:59');
    }

    const items = await prisma.salesInvoiceItem.findMany({
      where: {
        AND: [
            { invoice: where.invoice },
            { itemId: { not: null } }
        ]
      },
      include: {
        item: { select: { id: true, name: true, unit: true } },
        invoice: { select: { invoiceNumber: true, date: true, customer: { select: { name: true } } } }
      },
      orderBy: { invoice: { date: 'desc' } }
    });

    const itemMap: Record<number, {
      itemName: string; unit: string; totalQty: number; totalSales: number;
      customers: { customerName: string; qty: number; sales: number; date: string; invoiceNumber: string }[]
    }> = {};

    for (const i of items) {
      const itemId = i.itemId!;
      if (!itemMap[itemId]) {
        itemMap[itemId] = { itemName: i.item!.name, unit: i.item!.unit, totalQty: 0, totalSales: 0, customers: [] };
      }
      itemMap[itemId].totalQty += i.quantity;
      itemMap[itemId].totalSales += i.total;
      itemMap[itemId].customers.push({
        customerName: i.invoice.customer.name,
        qty: i.quantity,
        sales: i.total,
        date: i.invoice.date.toISOString().split('T')[0],
        invoiceNumber: i.invoice.invoiceNumber
      });
    }

    const result = Object.entries(itemMap).map(([id, data]) => ({
      itemId: Number(id),
      ...data
    })).sort((a, b) => b.totalSales - a.totalSales);

    res.json(result);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: String(error) });
  }
};

// ─── Fixed Assets Report ────────────────────────────────────────────────────
export const fixedAssetReport = async (_req: Request, res: Response): Promise<void> => {
  try {
    const assets = await prisma.fixedAsset.findMany({
      include: { depreciationEntries: { orderBy: { date: 'asc' } } },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });

    const rows = assets.map(a => {
      const totalDepreciation = a.depreciationEntries.reduce((s, e) => s + e.amount, 0);
      const lastEntry = a.depreciationEntries[a.depreciationEntries.length - 1];
      const bookValue = lastEntry ? lastEntry.bookValue : a.purchasePrice;
      const yearlyDep = a.usefulLife > 0
        ? (a.purchasePrice - a.residualValue) / a.usefulLife
        : 0;
      const depRate = a.usefulLife > 0 ? parseFloat((100 / a.usefulLife).toFixed(2)) : 0;
      return {
        id:                 a.id,
        name:               a.name,
        code:               a.code,
        category:           a.category || 'Uncategorized',
        purchaseDate:       a.purchaseDate,
        purchasePrice:      a.purchasePrice,
        residualValue:      a.residualValue,
        usefulLife:         a.usefulLife,
        depreciationMethod: a.depreciationMethod,
        totalDepreciation,
        bookValue,
        yearlyDepreciation: yearlyDep,
        depreciationRate:   depRate,
        depreciationCount:  a.depreciationEntries.length,
        isActive:           a.isActive,
        location:           a.location,
      };
    });

    const catMap: Record<string, { count: number; purchasePrice: number; totalDepreciation: number; bookValue: number }> = {};
    rows.forEach(r => {
      if (!catMap[r.category]) catMap[r.category] = { count: 0, purchasePrice: 0, totalDepreciation: 0, bookValue: 0 };
      catMap[r.category].count++;
      catMap[r.category].purchasePrice     += r.purchasePrice;
      catMap[r.category].totalDepreciation += r.totalDepreciation;
      catMap[r.category].bookValue         += r.bookValue;
    });
    const categories = Object.entries(catMap).map(([name, v]) => ({ name, ...v }));

    const summary = {
      totalAssets:        rows.length,
      totalPurchasePrice: rows.reduce((s, r) => s + r.purchasePrice, 0),
      totalDepreciation:  rows.reduce((s, r) => s + r.totalDepreciation, 0),
      totalBookValue:     rows.reduce((s, r) => s + r.bookValue, 0),
    };

    res.json({ rows, categories, summary });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};
