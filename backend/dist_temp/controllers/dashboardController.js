"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSummary = void 0;
const prisma_1 = __importDefault(require("../lib/prisma"));
const branchFilter_1 = require("../utils/branchFilter");
const payslipController_1 = require("./payslipController");
const getSummary = async (req, res) => {
    try {
        const bf = (0, branchFilter_1.getBranchFilter)(req); // e.g. {} | { branchId: 2 } | { branchId: { in: [...] } }
        // Payslip has NO branchId column — filter through the employee relation instead
        const payslipBf = Object.keys(bf).length > 0 ? { employee: bf } : {};
        const [totalCustomers, totalSuppliers, totalInventoryItems, totalEmployees, salesInvoices, purchaseInvoices, bankAccounts, loansGiven, loansReceived, unpaidPayslips, customerOpeningBalances, supplierOpeningBalances, supplierList, totalExpenses, otherIncomeAgg, paidSalaries, fixedAssetsAggregate, inventoryItems, salesOrders,] = await Promise.all([
            prisma_1.default.customer.count({ where: { isActive: true, ...bf } }),
            prisma_1.default.supplier.count({ where: { isActive: true, ...bf } }),
            prisma_1.default.inventoryItem.count({ where: { isActive: true, itemType: 'Stock', ...bf } }),
            prisma_1.default.employee.count({ where: { isActive: true, ...bf } }),
            prisma_1.default.salesInvoice.findMany({ where: { status: { not: 'CANCELLED' }, ...bf }, select: { total: true, amountPaid: true, status: true } }),
            prisma_1.default.purchaseInvoice.findMany({ where: { status: { not: 'CANCELLED' }, ...bf }, select: { total: true, amountPaid: true, status: true, items: { select: { total: true, isService: true } } } }),
            prisma_1.default.bankAccount.findMany({ where: { isActive: true, ...bf }, select: { id: true, name: true, currentBalance: true, type: true, branch: { select: { name: true } } } }),
            prisma_1.default.loan.findMany({ where: { type: { in: ['given', 'Given'] }, status: { not: 'Paid' }, ...bf }, include: { repayments: { select: { principal: true } } } }),
            prisma_1.default.loan.findMany({ where: { type: { in: ['received', 'Received'] }, status: { not: 'Paid' }, ...bf }, select: { id: true, principalAmount: true, partyType: true, interestRate: true, startDate: true, repayments: { select: { principal: true, interest: true, date: true } } } }),
            prisma_1.default.payslip.findMany({ where: { status: { not: 'Paid' }, ...payslipBf }, select: { netSalary: true } }),
            prisma_1.default.customer.aggregate({ where: { isActive: true, ...bf }, _sum: { openingBalance: true } }),
            prisma_1.default.supplier.aggregate({ where: { isActive: true, ...bf }, _sum: { openingBalance: true } }),
            prisma_1.default.supplier.findMany({ where: { isActive: true, ...bf }, select: { id: true, name: true, openingBalance: true }, orderBy: { name: 'asc' } }),
            prisma_1.default.expense.aggregate({ where: { ...bf }, _sum: { amount: true } }),
            prisma_1.default.otherIncome.aggregate({ where: { ...bf }, _sum: { amount: true } }),
            prisma_1.default.payslip.aggregate({ where: { status: 'Paid', ...payslipBf }, _sum: { netSalary: true } }),
            prisma_1.default.fixedAsset.aggregate({ where: { isActive: true, ...bf }, _sum: { currentValue: true } }),
            prisma_1.default.inventoryItem.findMany({ where: { isActive: true, itemType: 'Stock', ...bf }, select: { currentStock: true, costPrice: true } }),
            prisma_1.default.salesOrder.findMany({
                where: { status: { not: 'CANCELLED' }, ...bf },
                select: {
                    total: true, status: true,
                    invoices: { select: { total: true, amountPaid: true, status: true } },
                    items: { select: { itemId: true, isService: true, quantity: true, totalCft: true, item: { select: { costPrice: true } } } },
                },
            }),
        ]);
        // Employee designation breakdown
        const employeeList = await prisma_1.default.employee.findMany({
            where: { isActive: true, ...bf },
            select: { designation: true, basicSalary: true },
            orderBy: { basicSalary: 'desc' },
        });
        const DESIG_ORDER = ['Manager', 'Web Developer', 'Marketing', 'Accountant', 'Salesman', 'Mistri', 'Half Mistri', 'Polish Mistri', 'Lacquer Mistri', 'Designer', 'Operator', 'Helper', 'Driver', 'Guard', 'Other'];
        const desigMap = {};
        for (const emp of employeeList) {
            const key = emp.designation || 'Other';
            if (!desigMap[key])
                desigMap[key] = { count: 0, totalSalary: 0 };
            desigMap[key].count++;
            desigMap[key].totalSalary += emp.basicSalary || 0;
        }
        // Per-designation paid/due (current month) from the same due-salary calculation
        const _now = new Date();
        let dueRows = [];
        try {
            dueRows = await (0, payslipController_1.calcDueRows)(bf, _now.getMonth() + 1, _now.getFullYear());
        }
        catch {
            dueRows = [];
        }
        const dueByDesig = {};
        for (const r of dueRows) {
            const key = r.designation || 'Other';
            if (!dueByDesig[key])
                dueByDesig[key] = { paid: 0, due: 0, advance: 0, attendanceSalary: 0 };
            dueByDesig[key].paid += r.paid || 0;
            dueByDesig[key].due += r.due || 0;
            dueByDesig[key].advance += r.advance || 0;
            dueByDesig[key].attendanceSalary += r.attendanceSalary || 0;
        }
        const employeeByDesignation = Object.entries(desigMap)
            .map(([designation, data]) => ({
            designation,
            ...data,
            ...(dueByDesig[designation] || { paid: 0, due: 0, advance: 0, attendanceSalary: 0 }),
        }))
            .sort((a, b) => {
            const ai = DESIG_ORDER.indexOf(a.designation);
            const bi = DESIG_ORDER.indexOf(b.designation);
            return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
        });
        const totalMonthlySalary = employeeList.reduce((s, e) => s + (e.basicSalary || 0), 0);
        // Salary advances paid to employees THIS MONTH (not yet linked to a payslip)
        const now = new Date();
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
        const advanceAgg = await prisma_1.default.payment.aggregate({
            where: { employeeId: { not: null }, payslipId: null, date: { gte: monthStart, lt: monthEnd }, ...bf },
            _sum: { amount: true },
        });
        const advanceSalaryThisMonth = advanceAgg._sum.amount ?? 0;
        const salaryRemaining = totalMonthlySalary - advanceSalaryThisMonth;
        // Per-supplier outstanding
        const supplierOutstandings = await Promise.all(supplierList.map(async (s) => {
            const [invoices, suppReceipts] = await Promise.all([
                prisma_1.default.purchaseInvoice.aggregate({
                    where: { supplierId: s.id, status: { notIn: ['CANCELLED', 'PAID'] } },
                    _sum: { total: true, amountPaid: true },
                }),
                prisma_1.default.receipt.aggregate({ where: { supplierId: s.id }, _sum: { amount: true } }),
            ]);
            const invoiceOutstanding = (invoices._sum.total ?? 0) - (invoices._sum.amountPaid ?? 0);
            // Money received from supplier (they funded us) increases what we owe them
            const outstanding = s.openingBalance + invoiceOutstanding + (suppReceipts._sum.amount ?? 0);
            return { id: s.id, name: s.name, outstanding };
        }));
        const totalExpenseAmount = totalExpenses._sum.amount ?? 0;
        const totalOtherIncome = otherIncomeAgg._sum.amount ?? 0;
        const totalPaidSalary = paidSalaries._sum.netSalary ?? 0;
        const totalFixedAssets = fixedAssetsAggregate._sum.currentValue ?? 0;
        const totalInventoryValue = inventoryItems.reduce((s, i) => s + (Number(i.currentStock) * Number(i.costPrice)), 0);
        // Cross-party cash: money paid TO customers (refund) and received FROM suppliers (refund)
        const [paymentsToCustomers, receiptsFromSuppliers] = await Promise.all([
            prisma_1.default.payment.aggregate({ where: { customerId: { not: null }, ...bf }, _sum: { amount: true } }),
            prisma_1.default.receipt.aggregate({ where: { supplierId: { not: null }, ...bf }, _sum: { amount: true } }),
        ]);
        const custRefundTotal = paymentsToCustomers._sum.amount ?? 0;
        const suppRefundTotal = receiptsFromSuppliers._sum.amount ?? 0;
        const totalSales = salesInvoices.reduce((sum, inv) => sum + inv.total, 0);
        const invoiceReceivable = salesInvoices
            .filter(inv => inv.status !== 'PAID')
            .reduce((sum, inv) => sum + (inv.total - inv.amountPaid), 0);
        const custOpeningTotal = customerOpeningBalances._sum.openingBalance ?? 0;
        // Paying a customer (funding them) increases what they owe us
        const totalReceivable = invoiceReceivable + custOpeningTotal + custRefundTotal;
        // Total Purchases = only stock/inventory portion. Service lines (চিরাই, glass, glue,
        // machine servicing etc.) are already booked as Expense, so they are excluded here to
        // avoid double-counting (they are NOT real "purchases" for COGS/gross-profit).
        const totalPurchases = purchaseInvoices.reduce((sum, inv) => {
            const serviceTotal = (inv.items || []).filter((it) => it.isService).reduce((s, it) => s + it.total, 0);
            return sum + Math.max(0, inv.total - serviceTotal); // invoice total already has discount/tax applied
        }, 0);
        const invoicePayable = purchaseInvoices
            .filter(inv => inv.status !== 'PAID')
            .reduce((sum, inv) => sum + (inv.total - inv.amountPaid), 0);
        const suppOpeningTotal = supplierOpeningBalances._sum.openingBalance ?? 0;
        // Receiving money from a supplier (they funded us) increases what we owe them
        const totalPayable = invoicePayable + suppOpeningTotal + suppRefundTotal;
        const totalCash = bankAccounts.reduce((sum, acc) => sum + acc.currentBalance, 0);
        // Loan outstanding calculations
        const loanGivenOutstanding = loansGiven.reduce((sum, l) => {
            const paid = l.repayments.reduce((s, r) => s + r.principal, 0);
            return sum + Math.max(0, l.principalAmount - paid);
        }, 0);
        // Split received loans into Bank Loan (partyType = 'Bank') vs General Loan (everything else)
        let bankLoanOutstanding = 0;
        let generalLoanOutstanding = 0;
        let bankLoanDailyInterest = 0;
        let bankLoanAccruedInterest = 0;
        let bankLoanAccruedDays = 0;
        let bankLoanInterestFromDate = null;
        const bankLoanDetails = [];
        const todayMs = new Date();
        todayMs.setHours(0, 0, 0, 0);
        for (const l of loansReceived) {
            const repayments = l.repayments || [];
            const paid = repayments.reduce((s, r) => s + (r.principal || 0), 0);
            const outstanding = Math.max(0, l.principalAmount - paid);
            if ((l.partyType || '').toLowerCase() === 'bank') {
                bankLoanOutstanding += outstanding;
                const rate = l.interestRate || 0;
                if (rate > 0 && outstanding > 0) {
                    const daily = outstanding * rate / 100 / 365;
                    bankLoanDailyInterest += daily;
                    // Find reset point: last interest payment date, else loan start date
                    const interestPayments = repayments.filter((r) => (r.interest || 0) > 0);
                    let fromDate;
                    if (interestPayments.length > 0) {
                        const latest = interestPayments.reduce((a, b) => new Date(a.date) > new Date(b.date) ? a : b);
                        fromDate = new Date(latest.date);
                        fromDate.setHours(0, 0, 0, 0);
                    }
                    else {
                        fromDate = new Date(l.startDate);
                        fromDate.setHours(0, 0, 0, 0);
                    }
                    const daysElapsed = Math.max(1, Math.floor((todayMs.getTime() - fromDate.getTime()) / 86400000) + 1);
                    const accrued = daily * daysElapsed;
                    bankLoanAccruedInterest += accrued;
                    bankLoanAccruedDays = daysElapsed; // single loan days (kept for backward compat)
                    bankLoanInterestFromDate = fromDate.toISOString().split('T')[0];
                    bankLoanDetails.push({ outstanding, rate, daily, days: daysElapsed, fromDate: fromDate.toISOString().split('T')[0], accrued });
                }
            }
            else
                generalLoanOutstanding += outstanding;
        }
        const loanReceivedOutstanding = bankLoanOutstanding + generalLoanOutstanding;
        // Due salary = attendance-based projection for the current month (matches the Due Salary page).
        // Reuse dueRows computed above; fall back to unpaid-payslip sum if it was empty.
        const totalDueSalary = dueRows.length > 0
            ? dueRows.reduce((sum, r) => sum + r.due, 0)
            : unpaidPayslips.reduce((sum, p) => sum + p.netSalary, 0);
        // Total advance from payslips (same source as Due Salary page)
        const totalAdvanceFromPayslips = dueRows.reduce((sum, r) => sum + (r.advance || 0), 0);
        // Sales Order summary
        const totalOrderValue = salesOrders.reduce((sum, o) => sum + o.total, 0);
        // DELIVERED orders only
        const deliveredOrders = salesOrders.filter(o => String(o.status).toUpperCase() === 'DELIVERED');
        // deliveredValue = sum of linked INVOICE totals (non-cancelled) for delivered orders
        // This matches Trading Account totalSales and avoids order-vs-invoice mismatch
        const deliveredValue = deliveredOrders.reduce((sum, o) => {
            const invTotal = o.invoices
                .filter((inv) => inv.status !== 'CANCELLED')
                .reduce((s, inv) => s + inv.total, 0);
            return sum + invTotal;
        }, 0);
        // Received = amount actually paid on those invoices
        const orderReceived = deliveredOrders.reduce((sum, o) => sum + o.invoices.reduce((s, inv) => s + inv.amountPaid, 0), 0);
        // Bill due = invoice total - amount paid (correct: both from same invoice table)
        const orderDue = deliveredOrders.reduce((sum, o) => {
            const invTotal = o.invoices
                .filter((inv) => inv.status !== 'CANCELLED')
                .reduce((s, inv) => s + inv.total, 0);
            const paid = o.invoices.reduce((s, inv) => s + inv.amountPaid, 0);
            return sum + Math.max(0, invTotal - paid);
        }, 0);
        // COGS for delivered orders = totalCft × costPrice (CFT items) or qty × costPrice
        const deliveredCogs = deliveredOrders.reduce((sum, o) => {
            return sum + (o.items || []).reduce((s, it) => {
                if (it.isService || !it.itemId)
                    return s;
                const cost = Number(it.item?.costPrice || 0);
                const qty = (it.totalCft && it.totalCft > 0) ? Number(it.totalCft) : Number(it.quantity);
                return s + qty * cost;
            }, 0);
        }, 0);
        const deliveredGrossProfit = deliveredValue - deliveredCogs;
        res.json({
            totalCustomers,
            totalSuppliers,
            totalInventoryItems,
            totalEmployees,
            totalSales,
            totalReceivable,
            totalPurchases,
            totalPayable,
            totalCash,
            bankAccounts,
            supplierOutstandings,
            loanGivenOutstanding,
            loanReceivedOutstanding,
            bankLoanOutstanding,
            bankLoanDailyInterest: Math.round(bankLoanDailyInterest),
            bankLoanAccruedInterest: Math.round(bankLoanAccruedInterest),
            bankLoanAccruedDays,
            bankLoanInterestFromDate,
            bankLoanDetails,
            generalLoanOutstanding,
            totalDueSalary,
            totalAdvanceFromPayslips,
            advanceSalaryThisMonth,
            salaryRemaining,
            employeeByDesignation,
            totalMonthlySalary,
            totalExpenseAmount,
            totalPaidSalary,
            totalFixedAssets,
            totalInventoryValue,
            totalOrderValue,
            deliveredValue,
            orderReceived,
            orderDue,
            deliveredCogs,
            deliveredGrossProfit,
            totalOtherIncome,
        });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getSummary = getSummary;
