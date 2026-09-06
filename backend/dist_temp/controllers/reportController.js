"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.dailyTopSheet = exports.inventoryStockReport = exports.fixedAssetReport = exports.allBranchesDaily = exports.deliveryReport = exports.woodUsageReport = exports.dailyCashBook = exports.dailyBalance = exports.bankStatement = exports.trialBalance = exports.cashFlow = exports.loanReport = exports.expenseReport = exports.payrollSummary = exports.receiptsSummary = exports.supplierSummary = exports.customerSummary = exports.balanceSheet = exports.profitLoss = void 0;
const prisma_1 = __importDefault(require("../lib/prisma"));
const branchFilter_1 = require("../utils/branchFilter");
/** Branch where-fragment for the active section (from x-branch-id header). */
const bf = (req) => (0, branchFilter_1.getBranchFilter)(req);
/** Payslip/attendance have no branchId column — filter via the employee relation. */
const empBf = (req) => {
    const f = (0, branchFilter_1.getBranchFilter)(req);
    return Object.keys(f).length ? { employee: f } : {};
};
/** Bank-account-linked rows (receipt/payment/expense/transfer) — filter via bankAccount.branchId. */
const acctBf = (req) => {
    const f = (0, branchFilter_1.getBranchFilter)(req);
    return Object.keys(f).length ? { bankAccount: f } : {};
};
const parseRange = (req) => {
    const startDate = req.query.startDate ? new Date(req.query.startDate) : new Date(new Date().getFullYear(), 0, 1);
    const endDate = req.query.endDate ? new Date(req.query.endDate) : new Date();
    endDate.setHours(23, 59, 59, 999);
    return { startDate, endDate };
};
const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const monthLabel = (key) => {
    const [y, m] = key.split('-');
    return new Date(Number(y), Number(m) - 1).toLocaleString('en-US', { month: 'short', year: 'numeric' });
};
// ─── Profit & Loss (Invoice Revenue + Production COGS) ───────────────────────
const profitLoss = async (req, res) => {
    try {
        const { startDate, endDate } = parseRange(req);
        const [salesInvoices, payslips, depEntries, expenses, productionOrders] = await Promise.all([
            prisma_1.default.salesInvoice.findMany({
                where: { date: { gte: startDate, lte: endDate }, status: { notIn: ['DRAFT', 'CANCELLED'] }, ...bf(req) },
                select: {
                    invoiceNumber: true, date: true, total: true,
                    customer: { select: { name: true } },
                    items: {
                        select: {
                            quantity: true, unitPrice: true, discount: true, total: true, itemId: true, isService: true, description: true,
                            item: { select: { id: true, name: true, code: true, category: true, costPrice: true } },
                        },
                    },
                },
            }),
            prisma_1.default.payslip.findMany({
                where: { status: { in: ['Approved', 'Paid'] }, createdAt: { gte: startDate, lte: endDate }, ...empBf(req) },
                select: { netSalary: true, month: true, year: true },
            }),
            prisma_1.default.depreciationEntry.findMany({
                where: { date: { gte: startDate, lte: endDate }, asset: { ...bf(req) } },
                select: { date: true, amount: true },
            }),
            prisma_1.default.expense.findMany({
                where: { date: { gte: startDate, lte: endDate }, ...bf(req) },
                select: { date: true, amount: true, category: true, description: true, paidTo: true, expenseNumber: true },
            }),
            // All production orders to build weighted avg unit cost per finished product
            prisma_1.default.productionOrder.findMany({
                where: { ...bf(req) },
                select: {
                    inputs: { select: { quantity: true, unitCost: true } },
                    outputs: { select: { itemId: true, quantity: true } },
                },
            }),
        ]);
        // ── Build unit cost map from production orders ─────────────────
        // unitCostMap[outputItemId] = weighted average production cost per unit
        const prodAccum = {};
        for (const order of productionOrders) {
            const totalInputCost = order.inputs.reduce((s, inp) => s + inp.quantity * inp.unitCost, 0);
            const totalOutputQty = order.outputs.reduce((s, out) => s + out.quantity, 0);
            if (totalOutputQty === 0 || totalInputCost === 0)
                continue;
            for (const out of order.outputs) {
                // Allocate input cost proportionally by output quantity
                const share = out.quantity / totalOutputQty;
                if (!prodAccum[out.itemId])
                    prodAccum[out.itemId] = { totalCost: 0, totalQty: 0 };
                prodAccum[out.itemId].totalCost += totalInputCost * share;
                prodAccum[out.itemId].totalQty += out.quantity;
            }
        }
        const unitCostMap = {};
        for (const [id, acc] of Object.entries(prodAccum)) {
            unitCostMap[Number(id)] = acc.totalQty > 0 ? acc.totalCost / acc.totalQty : 0;
        }
        // ── Per-product breakdown (from invoice items) ─────────────────
        const productMap = {};
        salesInvoices.forEach((inv) => {
            inv.items.forEach((li) => {
                if (!li.item)
                    return;
                const rev = li.total;
                // Use production-derived unit cost; fallback to item.costPrice
                const unitCost = unitCostMap[li.item.id] ?? (li.item.costPrice ?? 0);
                const cst = li.quantity * unitCost;
                const key = li.item.id;
                if (!productMap[key]) {
                    productMap[key] = { id: li.item.id, name: li.item.name, code: li.item.code, category: li.item.category, qty: 0, revenue: 0, cost: 0 };
                }
                productMap[key].qty += li.quantity;
                productMap[key].revenue += rev;
                productMap[key].cost += cst;
            });
        });
        const products = Object.values(productMap)
            .map(p => ({ ...p, grossProfit: p.revenue - p.cost, margin: p.revenue > 0 ? ((p.revenue - p.cost) / p.revenue * 100) : 0 }))
            .sort((a, b) => b.revenue - a.revenue);
        const revenue = salesInvoices.reduce((s, i) => s + i.total, 0);
        // Service income = sales invoice এ isService=true line items (customer কে সেবার বিল)
        const serviceIncome = salesInvoices.reduce((s, inv) => s + inv.items.filter((li) => li.isService || !li.item).reduce((x, li) => x + (li.total || 0), 0), 0);
        const productRevenue = revenue - serviceIncome; // delivered products only
        const cogs = products.reduce((s, p) => s + p.cost, 0);
        const grossProfit = revenue - cogs;
        const salariesTotal = payslips.reduce((s, p) => s + p.netSalary, 0);
        const depTotal = depEntries.reduce((s, d) => s + d.amount, 0);
        const expensesTotal = expenses.reduce((s, e) => s + e.amount, 0);
        const totalOpex = salariesTotal + depTotal + expensesTotal;
        const netProfit = grossProfit - totalOpex;
        // ── Monthly breakdown ──────────────────────────────────────────
        const monthMap = {};
        const ensureMonth = (k) => {
            if (!monthMap[k])
                monthMap[k] = { revenue: 0, cogs: 0, salaries: 0, depreciation: 0, expenses: 0 };
        };
        salesInvoices.forEach((inv) => {
            const k = monthKey(new Date(inv.date));
            ensureMonth(k);
            monthMap[k].revenue += inv.total;
            inv.items.forEach((li) => {
                if (li.item) {
                    const unitCost = unitCostMap[li.item.id] ?? (li.item.costPrice ?? 0);
                    monthMap[k].cogs += li.quantity * unitCost;
                }
            });
        });
        payslips.forEach(p => {
            const k = `${p.year}-${String(p.month).padStart(2, '0')}`;
            ensureMonth(k);
            monthMap[k].salaries += p.netSalary;
        });
        depEntries.forEach(d => {
            const k = monthKey(new Date(d.date));
            ensureMonth(k);
            monthMap[k].depreciation += d.amount;
        });
        expenses.forEach(e => {
            const k = monthKey(new Date(e.date));
            ensureMonth(k);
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
        // ── Expense category breakdown (with individual entries) ─────────
        const expCatMap = {};
        expenses.forEach(e => { expCatMap[e.category] = (expCatMap[e.category] || 0) + e.amount; });
        const expenseBreakdown = Object.entries(expCatMap).map(([cat, amt]) => ({
            category: cat, amount: amt,
            entries: expenses
                .filter(e => e.category === cat)
                .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
                .map(e => ({ date: e.date, amount: e.amount, description: e.description || null, paidTo: e.paidTo || null, ref: e.expenseNumber || null })),
        })).sort((a, b) => b.amount - a.amount);
        // ── Per-product entries for drill-down ───────────────────────
        const productEntryMap = {};
        salesInvoices.forEach((inv) => {
            inv.items.forEach((li) => {
                if (!li.item)
                    return;
                if (!productEntryMap[li.item.id])
                    productEntryMap[li.item.id] = [];
                productEntryMap[li.item.id].push({
                    date: inv.date, invoiceNumber: inv.invoiceNumber,
                    customer: inv.customer?.name || '—', qty: li.quantity, amount: li.total,
                });
            });
        });
        const productsWithEntries = products.map(p => ({
            ...p,
            entries: (productEntryMap[p.id] || []).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()),
        }));
        // ── Income entries for drill-down ─────────────────────────────
        const salesEntries = salesInvoices
            .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
            .map((inv) => {
            const productTotal = inv.items.filter((li) => !li.isService).reduce((s, li) => s + li.total, 0);
            const serviceTotal = inv.items.filter((li) => li.isService).reduce((s, li) => s + li.total, 0);
            return { date: inv.date, invoiceNumber: inv.invoiceNumber, customer: inv.customer?.name || '—', productAmount: productTotal, serviceAmount: serviceTotal, total: inv.total };
        });
        res.json({
            summary: {
                revenue, productRevenue, serviceIncome, cogs, grossProfit,
                expenses: { salaries: salariesTotal, depreciation: depTotal, other: expensesTotal, total: totalOpex, breakdown: expenseBreakdown },
                netProfit,
                grossMargin: revenue > 0 ? (grossProfit / revenue * 100) : 0,
                netMargin: revenue > 0 ? (netProfit / revenue * 100) : 0,
            },
            products: productsWithEntries,
            monthly,
            salesEntries,
            counts: { invoices: salesInvoices.length, products: products.length, payslips: payslips.length },
        });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.profitLoss = profitLoss;
// ─── Balance Sheet ─────────────────────────────────────────────────────────
const balanceSheet = async (req, res) => {
    try {
        const asOf = req.query.date ? new Date(req.query.date) : new Date();
        asOf.setHours(23, 59, 59, 999);
        const [bankAccounts, salesInvoices, purchaseInvoices, inventoryItems, fixedAssets, loans, suppliers, customers, directSupplierPayments, directCustomerReceipts] = await Promise.all([
            prisma_1.default.bankAccount.findMany({ where: { isActive: true, ...bf(req) }, select: { name: true, currentBalance: true, type: true } }),
            prisma_1.default.salesInvoice.findMany({
                where: { date: { lte: asOf }, status: { notIn: ['DRAFT', 'CANCELLED'] }, ...bf(req) },
                select: { total: true, amountPaid: true, status: true, customer: { select: { id: true, name: true } } },
            }),
            prisma_1.default.purchaseInvoice.findMany({
                where: { date: { lte: asOf }, status: { notIn: ['DRAFT', 'CANCELLED'] }, ...bf(req) },
                select: { total: true, amountPaid: true, supplier: { select: { id: true, name: true } } },
            }),
            prisma_1.default.inventoryItem.findMany({ where: { isActive: true, ...bf(req) }, select: { currentStock: true, costPrice: true, name: true } }),
            prisma_1.default.fixedAsset.findMany({ where: { isActive: true, ...bf(req) }, select: { name: true, purchasePrice: true, currentValue: true, category: true } }),
            prisma_1.default.loan.findMany({
                where: { status: 'Active', ...bf(req) },
                select: { partyName: true, type: true, principalAmount: true, repayments: { select: { amount: true } } },
            }),
            prisma_1.default.supplier.findMany({ where: { isActive: true, ...bf(req) }, select: { id: true, name: true, openingBalance: true } }),
            prisma_1.default.customer.findMany({ where: { isActive: true, ...bf(req) }, select: { id: true, name: true, openingBalance: true } }),
            prisma_1.default.payment.groupBy({
                by: ['supplierId'],
                where: { supplierId: { not: null }, purchaseInvoiceId: null, date: { lte: asOf }, ...bf(req) },
                _sum: { amount: true },
            }),
            prisma_1.default.receipt.groupBy({
                by: ['customerId'],
                where: { customerId: { not: null }, salesInvoiceId: null, date: { lte: asOf }, ...bf(req) },
                _sum: { amount: true },
            }),
        ]);
        // Outstanding loan balance per loan = principal - total repayments
        const loanOutstanding = (loan) => Math.max(0, loan.principalAmount - loan.repayments.reduce((s, r) => s + r.amount, 0));
        const loansGiven = loans.filter(l => l.type === 'given');
        const loansReceived = loans.filter(l => l.type === 'received');
        const loanReceivable = loansGiven.reduce((s, l) => s + loanOutstanding(l), 0);
        const loanPayable = loansReceived.reduce((s, l) => s + loanOutstanding(l), 0);
        // ── Supplier opening balance breakdown ──────────────────────────────
        const supplierPayMap = {};
        directSupplierPayments.forEach((p) => {
            if (p.supplierId)
                supplierPayMap[p.supplierId] = p._sum.amount || 0;
        });
        const supplierOpeningItems = suppliers
            .map(sup => ({ name: sup.name, outstanding: Math.max(0, sup.openingBalance - (supplierPayMap[sup.id] || 0)) }))
            .filter(s => s.outstanding > 0);
        const supplierOpeningPayable = supplierOpeningItems.reduce((s, i) => s + i.outstanding, 0);
        // ── Customer opening balance breakdown ───────────────────────────────
        const customerReceiptMap = {};
        directCustomerReceipts.forEach((r) => {
            if (r.customerId)
                customerReceiptMap[r.customerId] = r._sum.amount || 0;
        });
        const customerOpeningItems = customers
            .map(cust => ({ name: cust.name, outstanding: Math.max(0, cust.openingBalance - (customerReceiptMap[cust.id] || 0)) }))
            .filter(c => c.outstanding > 0);
        const customerOpeningReceivable = customerOpeningItems.reduce((s, i) => s + i.outstanding, 0);
        // ── Customer-wise invoice receivables ────────────────────────────────
        const custInvMap = {};
        salesInvoices.forEach((inv) => {
            const outstanding = Math.max(inv.total - inv.amountPaid, 0);
            if (outstanding <= 0)
                return;
            const key = inv.customer?.id ?? 'unknown';
            const name = inv.customer?.name ?? 'Unknown Customer';
            if (!custInvMap[key])
                custInvMap[key] = { name, outstanding: 0 };
            custInvMap[key].outstanding += outstanding;
        });
        const customerReceivableItems = Object.values(custInvMap).filter(c => c.outstanding > 0);
        // ── Supplier-wise invoice payables ───────────────────────────────────
        const suppInvMap = {};
        purchaseInvoices.forEach((inv) => {
            const outstanding = Math.max(inv.total - inv.amountPaid, 0);
            if (outstanding <= 0)
                return;
            const key = inv.supplier?.id ?? 'unknown';
            const name = inv.supplier?.name ?? 'Unknown Supplier';
            if (!suppInvMap[key])
                suppInvMap[key] = { name, outstanding: 0 };
            suppInvMap[key].outstanding += outstanding;
        });
        const supplierInvoiceItems = Object.values(suppInvMap).filter(s => s.outstanding > 0);
        const cashTotal = bankAccounts.reduce((s, b) => s + b.currentBalance, 0);
        const invoiceReceivable = salesInvoices.reduce((s, i) => s + Math.max(i.total - i.amountPaid, 0), 0);
        const receivables = invoiceReceivable + customerOpeningReceivable;
        const inventoryValue = inventoryItems.reduce((s, i) => s + i.currentStock * i.costPrice, 0);
        const totalCurrentAssets = cashTotal + receivables + inventoryValue + loanReceivable;
        const fixedAssetValue = fixedAssets.reduce((s, a) => s + a.currentValue, 0);
        const totalAssets = totalCurrentAssets + fixedAssetValue;
        const invoicePayables = purchaseInvoices.reduce((s, i) => s + Math.max(i.total - i.amountPaid, 0), 0);
        const payables = invoicePayables + supplierOpeningPayable;
        const totalLiabilities = payables + loanPayable;
        const equity = totalAssets - totalLiabilities;
        res.json({
            asOf,
            assets: {
                current: {
                    bankAccounts: bankAccounts.map(b => ({ name: b.name, type: b.type, balance: b.currentBalance })),
                    cashTotal,
                    receivables,
                    invoiceReceivable,
                    customerReceivableItems,
                    customerOpeningReceivable,
                    customerOpeningItems,
                    inventoryValue,
                    inventoryItems: inventoryItems.map(i => ({ name: i.name, value: i.currentStock * i.costPrice })).filter(i => i.value > 0),
                    loanReceivable,
                    loanReceivableItems: loansGiven
                        .filter(l => loanOutstanding(l) > 0)
                        .map(l => ({ name: l.partyName, outstanding: loanOutstanding(l) })),
                    total: totalCurrentAssets,
                },
                fixed: {
                    items: fixedAssets.map(a => ({ name: a.name, category: a.category, bookValue: a.currentValue })),
                    total: fixedAssetValue,
                },
                total: totalAssets,
            },
            liabilities: {
                invoicePayables,
                supplierInvoiceItems,
                supplierOpeningPayable,
                supplierOpeningItems,
                payables,
                loanPayable,
                loanPayableItems: loansReceived
                    .filter(l => loanOutstanding(l) > 0)
                    .map(l => ({ name: l.partyName, outstanding: loanOutstanding(l) })),
                total: totalLiabilities,
            },
            equity: { total: equity },
        });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.balanceSheet = balanceSheet;
// ─── Customer Summary ──────────────────────────────────────────────────────
const customerSummary = async (req, res) => {
    try {
        const { startDate, endDate } = parseRange(req);
        const invoices = await prisma_1.default.salesInvoice.findMany({
            where: { date: { gte: startDate, lte: endDate }, status: { not: 'CANCELLED' }, ...bf(req) },
            include: { customer: { select: { id: true, name: true, phone: true } } },
        });
        const receipts = await prisma_1.default.receipt.findMany({
            where: { date: { gte: startDate, lte: endDate }, customerId: { not: null }, ...bf(req) },
            select: { customerId: true, amount: true },
        });
        const map = {};
        invoices.forEach(inv => {
            const cid = inv.customerId;
            if (!map[cid])
                map[cid] = { id: cid, name: inv.customer.name, phone: inv.customer.phone || '', invoiceCount: 0, subtotal: 0, tax: 0, discount: 0, total: 0, amountPaid: 0, receipts: 0 };
            map[cid].invoiceCount++;
            map[cid].subtotal += inv.subtotal;
            map[cid].tax += inv.tax;
            map[cid].discount += inv.discount;
            map[cid].total += inv.total;
            map[cid].amountPaid += inv.amountPaid;
        });
        receipts.forEach(r => {
            const cid = r.customerId;
            if (map[cid])
                map[cid].receipts += r.amount;
        });
        const rows = Object.values(map)
            .map(r => ({ ...r, balance: r.total - r.amountPaid }))
            .sort((a, b) => b.total - a.total);
        res.json({
            rows,
            totals: {
                invoiceCount: rows.reduce((s, r) => s + r.invoiceCount, 0),
                total: rows.reduce((s, r) => s + r.total, 0),
                amountPaid: rows.reduce((s, r) => s + r.amountPaid, 0),
                balance: rows.reduce((s, r) => s + r.balance, 0),
                receipts: rows.reduce((s, r) => s + r.receipts, 0),
            },
        });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.customerSummary = customerSummary;
// ─── Supplier Summary ──────────────────────────────────────────────────────
const supplierSummary = async (req, res) => {
    try {
        const { startDate, endDate } = parseRange(req);
        const [invoices, allPayments, suppliers] = await Promise.all([
            prisma_1.default.purchaseInvoice.findMany({
                where: { date: { gte: startDate, lte: endDate }, status: { not: 'CANCELLED' }, ...bf(req) },
                include: { supplier: { select: { id: true, name: true, phone: true } } },
            }),
            // ALL payments ever made to each supplier (all-time, not date-filtered) for true balance
            prisma_1.default.payment.findMany({
                where: { supplierId: { not: null }, ...bf(req) },
                select: { supplierId: true, amount: true },
            }),
            prisma_1.default.supplier.findMany({
                where: { isActive: true, ...bf(req) },
                select: { id: true, openingBalance: true },
            }),
        ]);
        const openingMap = {};
        suppliers.forEach(s => { openingMap[s.id] = s.openingBalance || 0; });
        const allPayMap = {};
        allPayments.forEach(p => { allPayMap[p.supplierId] = (allPayMap[p.supplierId] || 0) + p.amount; });
        // payments in date range (for the Payments column display)
        const rangePayMap = {};
        allPayments
            .filter(p => p.supplierId)
            .forEach(p => { rangePayMap[p.supplierId] = (rangePayMap[p.supplierId] || 0) + p.amount; });
        const map = {};
        invoices.forEach(inv => {
            const sid = inv.supplierId;
            if (!map[sid])
                map[sid] = { id: sid, name: inv.supplier.name, phone: inv.supplier.phone || '', invoiceCount: 0, total: 0, amountPaid: 0, payments: 0, openingBalance: openingMap[sid] || 0 };
            map[sid].invoiceCount++;
            map[sid].total += inv.total;
            map[sid].amountPaid += inv.amountPaid;
            map[sid].payments = rangePayMap[sid] || 0;
        });
        // balance = opening balance + invoice total - all payments ever made
        const rows = Object.values(map)
            .map(r => ({ ...r, balance: Math.max(0, r.openingBalance + r.total - (allPayMap[r.id] || 0)) }))
            .sort((a, b) => b.total - a.total);
        res.json({
            rows,
            totals: {
                invoiceCount: rows.reduce((s, r) => s + r.invoiceCount, 0),
                total: rows.reduce((s, r) => s + r.total, 0),
                amountPaid: rows.reduce((s, r) => s + r.amountPaid, 0),
                balance: rows.reduce((s, r) => s + r.balance, 0),
                payments: rows.reduce((s, r) => s + r.payments, 0),
            },
        });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.supplierSummary = supplierSummary;
// ─── Receipts Summary ─────────────────────────────────────────────────────
const receiptsSummary = async (req, res) => {
    try {
        const { startDate, endDate } = parseRange(req);
        const receipts = await prisma_1.default.receipt.findMany({
            where: { date: { gte: startDate, lte: endDate }, ...bf(req) },
            include: {
                bankAccount: { select: { name: true, type: true } },
                customer: { select: { name: true } },
            },
            orderBy: { date: 'asc' },
        });
        const total = receipts.reduce((s, r) => s + r.amount, 0);
        const count = receipts.length;
        // By account with individual transactions
        const byAccountMap = {};
        receipts.forEach(r => {
            const k = r.bankAccount.name;
            if (!byAccountMap[k])
                byAccountMap[k] = { accountName: k, type: r.bankAccount.type, total: 0, count: 0, transactions: [] };
            byAccountMap[k].total += r.amount;
            byAccountMap[k].count++;
            byAccountMap[k].transactions.push({
                id: r.id, receiptNumber: r.receiptNumber, date: r.date,
                amount: r.amount, description: r.description || '',
                customerName: r.customer?.name || '',
            });
        });
        // By customer/source
        const byCustomerMap = {};
        receipts.forEach(r => {
            const k = r.customer?.name || 'সরাসরি / Walk-in';
            if (!byCustomerMap[k])
                byCustomerMap[k] = { name: k, total: 0, count: 0, transactions: [] };
            byCustomerMap[k].total += r.amount;
            byCustomerMap[k].count++;
            byCustomerMap[k].transactions.push({
                id: r.id, receiptNumber: r.receiptNumber, date: r.date,
                amount: r.amount, description: r.description || '',
                accountName: r.bankAccount.name,
            });
        });
        // Monthly
        const byMonth = {};
        receipts.forEach(r => {
            const k = monthKey(new Date(r.date));
            byMonth[k] = (byMonth[k] || 0) + r.amount;
        });
        const monthly = Object.entries(byMonth)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([k, v]) => ({ month: monthLabel(k), total: v }));
        res.json({
            total, count,
            byAccount: Object.values(byAccountMap).sort((a, b) => b.total - a.total),
            byCustomer: Object.values(byCustomerMap).sort((a, b) => b.total - a.total),
            monthly,
        });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.receiptsSummary = receiptsSummary;
// ─── Payroll Summary ──────────────────────────────────────────────────────
const payrollSummary = async (req, res) => {
    try {
        const { startDate, endDate } = parseRange(req);
        const payslips = await prisma_1.default.payslip.findMany({
            where: { createdAt: { gte: startDate, lte: endDate }, ...empBf(req) },
            include: { employee: { select: { name: true, department: true, designation: true } } },
            orderBy: [{ year: 'asc' }, { month: 'asc' }],
        });
        const totalBasic = payslips.reduce((s, p) => s + p.basicSalary, 0);
        const totalAllowances = payslips.reduce((s, p) => s + p.allowances, 0);
        const totalDeductions = payslips.reduce((s, p) => s + p.deductions, 0);
        const totalNet = payslips.reduce((s, p) => s + p.netSalary, 0);
        // By month
        const monthMap = {};
        payslips.forEach(p => {
            const k = `${p.year}-${String(p.month).padStart(2, '0')}`;
            const label = new Date(p.year, p.month - 1).toLocaleString('en-US', { month: 'short', year: 'numeric' });
            if (!monthMap[k])
                monthMap[k] = { label, basic: 0, allowances: 0, deductions: 0, net: 0, count: 0 };
            monthMap[k].basic += p.basicSalary;
            monthMap[k].allowances += p.allowances;
            monthMap[k].deductions += p.deductions;
            monthMap[k].net += p.netSalary;
            monthMap[k].count++;
        });
        const byMonth = Object.entries(monthMap)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([, v]) => v);
        // By employee
        const empMap = {};
        payslips.forEach(p => {
            const eid = p.employeeId;
            if (!empMap[eid])
                empMap[eid] = { name: p.employee.name, department: p.employee.department || '', designation: p.employee.designation || '', basic: 0, allowances: 0, deductions: 0, net: 0, count: 0 };
            empMap[eid].basic += p.basicSalary;
            empMap[eid].allowances += p.allowances;
            empMap[eid].deductions += p.deductions;
            empMap[eid].net += p.netSalary;
            empMap[eid].count++;
        });
        const byEmployee = Object.values(empMap).sort((a, b) => b.net - a.net);
        // Status breakdown
        const statusBreakdown = {
            draft: payslips.filter(p => p.status === 'Draft').length,
            approved: payslips.filter(p => p.status === 'Approved').length,
            paid: payslips.filter(p => p.status === 'Paid').length,
        };
        res.json({
            summary: { totalBasic, totalAllowances, totalDeductions, totalNet, count: payslips.length },
            byMonth,
            byEmployee,
            statusBreakdown,
        });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.payrollSummary = payrollSummary;
// ─── Expense Report ────────────────────────────────────────────────────────
const expenseReport = async (req, res) => {
    try {
        const { startDate, endDate } = parseRange(req);
        const expenses = await prisma_1.default.expense.findMany({
            where: { date: { gte: startDate, lte: endDate }, ...bf(req) },
            include: { bankAccount: { select: { name: true, type: true } } },
            orderBy: { date: 'desc' },
        });
        const total = expenses.reduce((s, e) => s + e.amount, 0);
        const count = expenses.length;
        // By category
        const catMap = {};
        expenses.forEach(e => {
            if (!catMap[e.category])
                catMap[e.category] = { category: e.category, total: 0, count: 0 };
            catMap[e.category].total += e.amount;
            catMap[e.category].count++;
        });
        const byCategory = Object.values(catMap).sort((a, b) => b.total - a.total);
        // Monthly
        const monthMap = {};
        expenses.forEach(e => {
            const k = monthKey(new Date(e.date));
            monthMap[k] = (monthMap[k] || 0) + e.amount;
        });
        const monthly = Object.entries(monthMap)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([k, v]) => ({ month: monthLabel(k), total: v }));
        // By bank account
        const accMap = {};
        expenses.forEach(e => {
            const k = e.bankAccount?.name ?? 'Purchase Invoice (সেবা)';
            if (!accMap[k])
                accMap[k] = { name: k, total: 0, count: 0 };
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
                amount: e.amount, paidTo: e.paidTo, accountName: e.bankAccount?.name ?? 'Purchase Invoice (সেবা)',
            })),
        });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.expenseReport = expenseReport;
// ─── Loan Report ───────────────────────────────────────────────────────────
const loanReport = async (req, res) => {
    try {
        const loans = await prisma_1.default.loan.findMany({
            where: { ...bf(req) },
            include: {
                repayments: { select: { amount: true, principal: true, interest: true, date: true } },
                bankAccount: { select: { name: true } },
                employee: { select: { name: true } },
            },
            orderBy: { startDate: 'desc' },
        });
        const process = (loan) => {
            const totalPaid = loan.repayments.reduce((s, r) => s + r.principal, 0);
            const totalInterest = loan.repayments.reduce((s, r) => s + r.interest, 0);
            const outstanding = Math.max(0, loan.principalAmount - totalPaid);
            return { ...loan, totalPaid, totalInterest, outstanding };
        };
        const given = loans.filter(l => l.type === 'given').map(process);
        const received = loans.filter(l => l.type === 'received').map(process);
        res.json({
            summary: {
                givenCount: given.length,
                givenTotal: given.reduce((s, l) => s + l.principalAmount, 0),
                givenOutstanding: given.reduce((s, l) => s + l.outstanding, 0),
                receivedCount: received.length,
                receivedTotal: received.reduce((s, l) => s + l.principalAmount, 0),
                receivedOutstanding: received.reduce((s, l) => s + l.outstanding, 0),
            },
            given, received,
        });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.loanReport = loanReport;
// ─── Cash Flow ─────────────────────────────────────────────────────────────
const cashFlow = async (req, res) => {
    try {
        const { startDate, endDate } = parseRange(req);
        const [receipts, supplierPayments, employeePayments, expenses, loansGiven, loansReceived, payslips, repayGiven, repayReceived] = await Promise.all([
            prisma_1.default.receipt.findMany({
                where: { date: { gte: startDate, lte: endDate }, ...bf(req) },
                include: { customer: { select: { name: true } } },
            }),
            // Only actual supplier payments
            prisma_1.default.payment.findMany({
                where: { date: { gte: startDate, lte: endDate }, supplierId: { not: null }, ...bf(req) },
                include: { supplier: { select: { name: true } } },
            }),
            // Direct employee payments (not via payslip)
            prisma_1.default.payment.findMany({
                where: { date: { gte: startDate, lte: endDate }, employeeId: { not: null }, supplierId: null, ...bf(req) },
                include: { employee: { select: { name: true } } },
            }),
            prisma_1.default.expense.findMany({
                where: { date: { gte: startDate, lte: endDate }, ...bf(req) },
            }),
            prisma_1.default.loan.findMany({
                where: { type: 'given', startDate: { gte: startDate, lte: endDate }, ...bf(req) },
            }),
            prisma_1.default.loan.findMany({
                where: { type: 'received', startDate: { gte: startDate, lte: endDate }, ...bf(req) },
            }),
            prisma_1.default.payslip.findMany({
                where: { status: { in: ['Approved', 'Paid'] }, createdAt: { gte: startDate, lte: endDate }, ...empBf(req) },
                include: { employee: { select: { name: true } } },
            }),
            // Loan repayments received (from given loans)
            prisma_1.default.loanRepayment.findMany({
                where: { date: { gte: startDate, lte: endDate }, loan: { type: 'given', ...bf(req) } },
                include: { loan: { select: { partyName: true } } },
            }),
            // Loan repayments paid (for received loans)
            prisma_1.default.loanRepayment.findMany({
                where: { date: { gte: startDate, lte: endDate }, loan: { type: 'received', ...bf(req) } },
                include: { loan: { select: { partyName: true } } },
            }),
        ]);
        const totalInflows = {
            receipts: receipts.reduce((s, r) => s + r.amount, 0),
            loanReceived: loansReceived.reduce((s, l) => s + l.principalAmount, 0),
            loanRepayBack: repayGiven.reduce((s, r) => s + r.amount, 0),
        };
        const totalOutflows = {
            payments: supplierPayments.reduce((s, p) => s + p.amount, 0),
            expenses: expenses.reduce((s, e) => s + e.amount, 0),
            loanGiven: loansGiven.reduce((s, l) => s + l.principalAmount, 0),
            salaries: payslips.reduce((s, p) => s + p.netSalary, 0) + employeePayments.reduce((s, p) => s + p.amount, 0),
            loanRepayPaid: repayReceived.reduce((s, r) => s + r.amount, 0),
        };
        const netInflow = Object.values(totalInflows).reduce((s, v) => s + v, 0);
        const netOutflow = Object.values(totalOutflows).reduce((s, v) => s + v, 0);
        const netCash = netInflow - netOutflow;
        // Monthly breakdown
        const monthMap = {};
        const ensureM = (k) => { if (!monthMap[k])
            monthMap[k] = { inflow: 0, outflow: 0 }; };
        receipts.forEach(r => { const k = monthKey(new Date(r.date)); ensureM(k); monthMap[k].inflow += r.amount; });
        loansReceived.forEach(l => { const k = monthKey(new Date(l.startDate)); ensureM(k); monthMap[k].inflow += l.principalAmount; });
        repayGiven.forEach(r => { const k = monthKey(new Date(r.date)); ensureM(k); monthMap[k].inflow += r.amount; });
        supplierPayments.forEach(p => { const k = monthKey(new Date(p.date)); ensureM(k); monthMap[k].outflow += p.amount; });
        employeePayments.forEach(p => { const k = monthKey(new Date(p.date)); ensureM(k); monthMap[k].outflow += p.amount; });
        expenses.forEach(e => { const k = monthKey(new Date(e.date)); ensureM(k); monthMap[k].outflow += e.amount; });
        loansGiven.forEach(l => { const k = monthKey(new Date(l.startDate)); ensureM(k); monthMap[k].outflow += l.principalAmount; });
        repayReceived.forEach(r => { const k = monthKey(new Date(r.date)); ensureM(k); monthMap[k].outflow += r.amount; });
        payslips.forEach(p => { const k = `${p.year}-${String(p.month).padStart(2, '0')}`; ensureM(k); monthMap[k].outflow += p.netSalary; });
        const monthly = Object.entries(monthMap)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([k, v]) => ({ month: monthLabel(k), ...v, net: v.inflow - v.outflow }));
        const fmtD = (d) => new Date(d).toISOString().split('T')[0];
        res.json({
            inflows: totalInflows, outflows: totalOutflows,
            netInflow, netOutflow, netCash,
            monthly,
            details: {
                receipts: receipts.length,
                payments: supplierPayments.length,
                expenses: expenses.length,
                loanGiven: loansGiven.length,
                loanReceived: loansReceived.length,
                payslips: payslips.length + employeePayments.length,
            },
            receiptsList: receipts.map(r => ({ ref: r.receiptNumber, date: fmtD(r.date), amount: r.amount, party: r.customer?.name || '—', note: r.description || r.reference || '' })),
            paymentsList: supplierPayments.map(p => ({ ref: p.paymentNumber, date: fmtD(p.date), amount: p.amount, party: p.supplier?.name || '—', note: p.description || p.reference || '' })),
            expensesList: expenses.map(e => ({ ref: e.expenseNumber, date: fmtD(e.date), amount: e.amount, party: e.category, note: e.description || e.paidTo || '' })),
            payslipsList: [
                ...payslips.map(p => ({ ref: p.payslipNumber, date: `${p.year}-${String(p.month).padStart(2, '0')}-01`, amount: p.netSalary, party: p.employee?.name || '—', note: 'Payslip' })),
                ...employeePayments.map((p) => ({ ref: p.paymentNumber, date: fmtD(p.date), amount: p.amount, party: p.employee?.name || '—', note: p.description || 'Direct Payment' })),
            ],
            loansGivenList: loansGiven.map(l => ({ ref: l.loanNumber, date: fmtD(l.startDate), amount: l.principalAmount, party: l.partyName, note: '' })),
            loansReceivedList: loansReceived.map(l => ({ ref: l.loanNumber, date: fmtD(l.startDate), amount: l.principalAmount, party: l.partyName, note: '' })),
            repayGivenList: repayGiven.map(r => ({ ref: r.repaymentNumber, date: fmtD(r.date), amount: r.amount, party: r.loan?.partyName || '—', note: r.description || '' })),
            repayReceivedList: repayReceived.map(r => ({ ref: r.repaymentNumber, date: fmtD(r.date), amount: r.amount, party: r.loan?.partyName || '—', note: r.description || '' })),
        });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.cashFlow = cashFlow;
// ─── Trial Balance ─────────────────────────────────────────────────────────
const trialBalance = async (req, res) => {
    try {
        const asOf = req.query.date ? new Date(req.query.date) : new Date();
        asOf.setHours(23, 59, 59, 999);
        const yearStart = new Date(asOf.getFullYear(), 0, 1);
        yearStart.setHours(0, 0, 0, 0);
        const br = bf(req);
        const [bankAccounts, salesInvoices, purchaseInvoices, inventoryItems, fixedAssets, loans, suppliers, customers, directSupplierPay, directCustomerReceipt, ytdSales, ytdExpenses, ytdPayslips, ytdDepreciation,] = await Promise.all([
            prisma_1.default.bankAccount.findMany({ where: { isActive: true, ...br }, select: { name: true, currentBalance: true, type: true } }),
            prisma_1.default.salesInvoice.findMany({
                where: { date: { lte: asOf }, status: { notIn: ['DRAFT', 'CANCELLED'] }, ...br },
                select: { total: true, amountPaid: true, customer: { select: { id: true } } },
            }),
            prisma_1.default.purchaseInvoice.findMany({
                where: { date: { lte: asOf }, status: { notIn: ['DRAFT', 'CANCELLED'] }, ...br },
                select: { total: true, amountPaid: true, supplier: { select: { id: true } } },
            }),
            prisma_1.default.inventoryItem.findMany({ where: { isActive: true, ...br }, select: { currentStock: true, costPrice: true, name: true } }),
            prisma_1.default.fixedAsset.findMany({ where: { isActive: true, ...br }, select: { name: true, currentValue: true, category: true } }),
            prisma_1.default.loan.findMany({ where: { status: 'Active', ...br }, select: { type: true, principalAmount: true, repayments: { select: { amount: true } } } }),
            prisma_1.default.supplier.findMany({ where: { isActive: true, ...br }, select: { id: true, openingBalance: true } }),
            prisma_1.default.customer.findMany({ where: { isActive: true, ...br }, select: { id: true, openingBalance: true } }),
            prisma_1.default.payment.groupBy({ by: ['supplierId'], where: { supplierId: { not: null }, purchaseInvoiceId: null, date: { lte: asOf }, ...br }, _sum: { amount: true } }),
            prisma_1.default.receipt.groupBy({ by: ['customerId'], where: { customerId: { not: null }, salesInvoiceId: null, date: { lte: asOf }, ...br }, _sum: { amount: true } }),
            // Year-to-date income statement data
            prisma_1.default.salesInvoice.aggregate({ where: { date: { gte: yearStart, lte: asOf }, status: { notIn: ['DRAFT', 'CANCELLED'] }, ...br }, _sum: { total: true } }),
            prisma_1.default.expense.groupBy({ by: ['category'], where: { date: { gte: yearStart, lte: asOf }, ...br }, _sum: { amount: true } }),
            prisma_1.default.payslip.aggregate({ where: { status: 'Paid', year: asOf.getFullYear(), ...(br.branchId ? { employee: { branchId: br.branchId } } : {}) }, _sum: { netSalary: true } }),
            prisma_1.default.depreciationEntry.aggregate({ where: { date: { gte: yearStart, lte: asOf }, asset: { ...br } }, _sum: { amount: true } }),
        ]);
        const loanOut = (l) => Math.max(0, l.principalAmount - l.repayments.reduce((s, r) => s + r.amount, 0));
        // ── Balance Sheet values ──────────────────────────────────────────
        const cashTotal = bankAccounts.reduce((s, b) => s + b.currentBalance, 0);
        const supplierPayMap = {};
        directSupplierPay.forEach((p) => { if (p.supplierId)
            supplierPayMap[p.supplierId] = p._sum.amount || 0; });
        const supplierOpeningPayable = suppliers.reduce((s, sup) => s + Math.max(0, sup.openingBalance - (supplierPayMap[sup.id] || 0)), 0);
        const customerReceiptMap = {};
        directCustomerReceipt.forEach((r) => { if (r.customerId)
            customerReceiptMap[r.customerId] = r._sum.amount || 0; });
        const customerOpeningReceivable = customers.reduce((s, c) => s + Math.max(0, c.openingBalance - (customerReceiptMap[c.id] || 0)), 0);
        const invoiceReceivable = salesInvoices.reduce((s, i) => s + Math.max(i.total - i.amountPaid, 0), 0);
        const totalReceivable = invoiceReceivable + customerOpeningReceivable;
        const inventoryValue = inventoryItems.reduce((s, i) => s + i.currentStock * i.costPrice, 0);
        const fixedAssetValue = fixedAssets.reduce((s, a) => s + a.currentValue, 0);
        const loanReceivable = loans.filter(l => l.type === 'given').reduce((s, l) => s + loanOut(l), 0);
        const invoicePayables = purchaseInvoices.reduce((s, i) => s + Math.max(i.total - i.amountPaid, 0), 0);
        const totalPayable = invoicePayables + supplierOpeningPayable;
        const loanPayable = loans.filter(l => l.type === 'received').reduce((s, l) => s + loanOut(l), 0);
        const totalAssets = cashTotal + totalReceivable + inventoryValue + fixedAssetValue + loanReceivable;
        const totalLiabilities = totalPayable + loanPayable;
        const equity = totalAssets - totalLiabilities;
        // ── Income Statement values (year-to-date) ────────────────────────
        const salesRevenue = ytdSales._sum.total || 0;
        const expensesByCategory = ytdExpenses.map((e) => ({ name: e.category || 'Other', amount: e._sum.amount || 0 }));
        const salaryTotal = ytdPayslips._sum.netSalary || 0;
        const depTotal = ytdDepreciation._sum.amount || 0;
        const totalExpenses = expensesByCategory.reduce((s, e) => s + e.amount, 0) + salaryTotal + depTotal;
        const netIncome = salesRevenue - totalExpenses;
        const openingCapital = equity - netIncome;
        // ── Build Trial Balance rows ──────────────────────────────────────
        // Code format: 1xxx=Assets, 2xxx=Liabilities, 3xxx=Equity, 4xxx=Revenue, 5xxx=Expenses
        const rows = [];
        // ASSETS
        bankAccounts.forEach((b, i) => rows.push({ code: `1${String(i + 1).padStart(3, '0')}`, name: b.name, type: 'Asset — Cash/Bank', debit: Math.max(0, b.currentBalance), credit: b.currentBalance < 0 ? Math.abs(b.currentBalance) : 0 }));
        if (totalReceivable > 0)
            rows.push({ code: '1100', name: 'Accounts Receivable', type: 'Asset — Receivable', debit: totalReceivable, credit: 0 });
        if (inventoryValue > 0)
            rows.push({ code: '1200', name: 'Inventory / Stock', type: 'Asset — Inventory', debit: inventoryValue, credit: 0 });
        if (loanReceivable > 0)
            rows.push({ code: '1300', name: 'Loans Given (Receivable)', type: 'Asset — Loan', debit: loanReceivable, credit: 0 });
        if (fixedAssetValue > 0)
            rows.push({ code: '1400', name: 'Fixed Assets (Book Value)', type: 'Asset — Fixed', debit: fixedAssetValue, credit: 0 });
        // LIABILITIES
        if (totalPayable > 0)
            rows.push({ code: '2100', name: 'Accounts Payable', type: 'Liability — Payable', debit: 0, credit: totalPayable });
        if (loanPayable > 0)
            rows.push({ code: '2200', name: 'Loans Payable (Borrowed)', type: 'Liability — Loan', debit: 0, credit: loanPayable });
        // EQUITY
        if (openingCapital !== 0)
            rows.push({ code: '3000', name: "Owner's Capital (Opening)", type: 'Equity', debit: openingCapital < 0 ? Math.abs(openingCapital) : 0, credit: openingCapital > 0 ? openingCapital : 0 });
        // REVENUE
        if (salesRevenue > 0)
            rows.push({ code: '4000', name: 'Sales Revenue (YTD)', type: 'Revenue', debit: 0, credit: salesRevenue });
        // EXPENSES
        if (salaryTotal > 0)
            rows.push({ code: '5000', name: 'Salaries & Wages (YTD)', type: 'Expense', debit: salaryTotal, credit: 0 });
        if (depTotal > 0)
            rows.push({ code: '5100', name: 'Depreciation (YTD)', type: 'Expense', debit: depTotal, credit: 0 });
        expensesByCategory
            .sort((a, b) => b.amount - a.amount)
            .forEach((e, i) => { if (e.amount > 0)
            rows.push({ code: `52${String(i).padStart(2, '0')}`, name: `${e.name} (YTD)`, type: 'Expense', debit: e.amount, credit: 0 }); });
        const totalDebit = rows.reduce((s, r) => s + r.debit, 0);
        const totalCredit = rows.reduce((s, r) => s + r.credit, 0);
        res.json({ rows, totalDebit, totalCredit, balanced: Math.abs(totalDebit - totalCredit) < 1, yearStart, asOf });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.trialBalance = trialBalance;
// ─── Bank Statement ────────────────────────────────────────────────────────
const bankStatement = async (req, res) => {
    try {
        const accountId = req.query.accountId ? Number(req.query.accountId) : null;
        const startDate = req.query.startDate ? new Date(req.query.startDate) : new Date(new Date().getFullYear(), 0, 1);
        const endDate = req.query.endDate ? new Date(req.query.endDate) : new Date();
        startDate.setHours(0, 0, 0, 0);
        endDate.setHours(23, 59, 59, 999);
        // Get all bank accounts (this section only)
        const accounts = await prisma_1.default.bankAccount.findMany({ where: { ...bf(req) }, orderBy: { name: 'asc' } });
        if (!accountId) {
            res.json({ accounts, transactions: [], openingBalance: 0, closingBalance: 0, totalDebit: 0, totalCredit: 0 });
            return;
        }
        const account = await prisma_1.default.bankAccount.findUnique({ where: { id: accountId } });
        if (!account) {
            res.status(404).json({ message: 'Account not found' });
            return;
        }
        // Calculate opening balance (all transactions before startDate)
        const [prevReceipts, prevPayments, prevExpenses, prevTransfersIn, prevTransfersOut] = await Promise.all([
            prisma_1.default.receipt.aggregate({ where: { bankAccountId: accountId, date: { lt: startDate } }, _sum: { amount: true } }),
            prisma_1.default.payment.aggregate({ where: { bankAccountId: accountId, date: { lt: startDate } }, _sum: { amount: true } }),
            prisma_1.default.expense.aggregate({ where: { bankAccountId: accountId, date: { lt: startDate } }, _sum: { amount: true } }),
            prisma_1.default.interAccountTransfer.aggregate({ where: { toAccountId: accountId, date: { lt: startDate } }, _sum: { amount: true } }),
            prisma_1.default.interAccountTransfer.aggregate({ where: { fromAccountId: accountId, date: { lt: startDate } }, _sum: { amount: true } }),
        ]);
        const openingBalance = account.openingBalance
            + (prevReceipts._sum.amount ?? 0)
            - (prevPayments._sum.amount ?? 0)
            - (prevExpenses._sum.amount ?? 0)
            + (prevTransfersIn._sum.amount ?? 0)
            - (prevTransfersOut._sum.amount ?? 0);
        // Fetch transactions within date range
        const [receipts, payments, expenses, transfersIn, transfersOut] = await Promise.all([
            prisma_1.default.receipt.findMany({
                where: { bankAccountId: accountId, date: { gte: startDate, lte: endDate } },
                include: { customer: { select: { name: true } } },
                orderBy: { date: 'asc' },
            }),
            prisma_1.default.payment.findMany({
                where: { bankAccountId: accountId, date: { gte: startDate, lte: endDate } },
                include: {
                    supplier: { select: { name: true } },
                    employee: { select: { name: true } },
                },
                orderBy: { date: 'asc' },
            }),
            prisma_1.default.expense.findMany({
                where: { bankAccountId: accountId, date: { gte: startDate, lte: endDate } },
                orderBy: { date: 'asc' },
            }),
            prisma_1.default.interAccountTransfer.findMany({
                where: { toAccountId: accountId, date: { gte: startDate, lte: endDate } },
                include: { fromAccount: { select: { name: true } } },
                orderBy: { date: 'asc' },
            }),
            prisma_1.default.interAccountTransfer.findMany({
                where: { fromAccountId: accountId, date: { gte: startDate, lte: endDate } },
                include: { toAccount: { select: { name: true } } },
                orderBy: { date: 'asc' },
            }),
        ]);
        // Build unified transaction list
        const txns = [];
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
                debit: t.debit || null,
                credit: t.credit || null,
                balance,
            };
        });
        const totalDebit = txns.reduce((s, t) => s + t.debit, 0);
        const totalCredit = txns.reduce((s, t) => s + t.credit, 0);
        const closingBalance = openingBalance + totalCredit - totalDebit;
        res.json({ accounts, account, transactions, openingBalance, closingBalance, totalDebit, totalCredit });
    }
    catch (error) {
        console.error('bankStatement error:', error);
        res.status(500).json({ message: 'Server error', error: String(error) });
    }
};
exports.bankStatement = bankStatement;
// ─── Daily Cash & Bank Balance Sheet ──────────────────────────────────────────
const dailyBalance = async (req, res) => {
    try {
        const dateStr = req.query.date;
        const day = dateStr ? new Date(dateStr) : new Date();
        const dayStart = new Date(day);
        dayStart.setHours(0, 0, 0, 0);
        const dayEnd = new Date(day);
        dayEnd.setHours(23, 59, 59, 999);
        const accounts = await prisma_1.default.bankAccount.findMany({ where: { isActive: true, ...bf(req) }, orderBy: [{ type: 'asc' }, { name: 'asc' }] });
        const companySettings = await prisma_1.default.companySettings.findFirst();
        const accountRows = await Promise.all(accounts.map(async (acc) => {
            // Opening: openingBalance + all txns before dayStart
            const [prevRec, prevPay, prevExp, prevTrIn, prevTrOut] = await Promise.all([
                prisma_1.default.receipt.aggregate({ where: { bankAccountId: acc.id, date: { lt: dayStart } }, _sum: { amount: true } }),
                prisma_1.default.payment.aggregate({ where: { bankAccountId: acc.id, date: { lt: dayStart } }, _sum: { amount: true } }),
                prisma_1.default.expense.aggregate({ where: { bankAccountId: acc.id, date: { lt: dayStart } }, _sum: { amount: true } }),
                prisma_1.default.interAccountTransfer.aggregate({ where: { toAccountId: acc.id, date: { lt: dayStart } }, _sum: { amount: true } }),
                prisma_1.default.interAccountTransfer.aggregate({ where: { fromAccountId: acc.id, date: { lt: dayStart } }, _sum: { amount: true } }),
            ]);
            const openingBalance = acc.openingBalance
                + (prevRec._sum.amount ?? 0)
                - (prevPay._sum.amount ?? 0)
                - (prevExp._sum.amount ?? 0)
                + (prevTrIn._sum.amount ?? 0)
                - (prevTrOut._sum.amount ?? 0);
            // Day transactions
            const [dayRec, dayPay, dayExp, dayTrIn, dayTrOut] = await Promise.all([
                prisma_1.default.receipt.findMany({ where: { bankAccountId: acc.id, date: { gte: dayStart, lte: dayEnd } }, include: { customer: { select: { name: true } } }, orderBy: { date: 'asc' } }),
                prisma_1.default.payment.findMany({ where: { bankAccountId: acc.id, date: { gte: dayStart, lte: dayEnd } }, include: { supplier: { select: { name: true } }, employee: { select: { name: true } } }, orderBy: { date: 'asc' } }),
                prisma_1.default.expense.findMany({ where: { bankAccountId: acc.id, date: { gte: dayStart, lte: dayEnd } }, orderBy: { date: 'asc' } }),
                prisma_1.default.interAccountTransfer.findMany({ where: { toAccountId: acc.id, date: { gte: dayStart, lte: dayEnd } }, include: { fromAccount: { select: { name: true } } }, orderBy: { date: 'asc' } }),
                prisma_1.default.interAccountTransfer.findMany({ where: { fromAccountId: acc.id, date: { gte: dayStart, lte: dayEnd } }, include: { toAccount: { select: { name: true } } }, orderBy: { date: 'asc' } }),
            ]);
            const totalCredit = dayRec.reduce((s, r) => s + r.amount, 0) + dayTrIn.reduce((s, t) => s + t.amount, 0);
            const totalDebit = dayPay.reduce((s, p) => s + p.amount, 0) + dayExp.reduce((s, e) => s + e.amount, 0) + dayTrOut.reduce((s, t) => s + t.amount, 0);
            const closingBalance = openingBalance + totalCredit - totalDebit;
            const txns = [];
            dayRec.forEach(r => txns.push({ type: 'Receipt', reference: r.receiptNumber || '', description: r.customer?.name ? `Receipt — ${r.customer.name}` : (r.description || 'Receipt'), credit: r.amount, debit: 0 }));
            dayTrIn.forEach(t => txns.push({ type: 'Transfer IN', reference: t.transferNumber || '', description: `Transfer ← ${t.fromAccount.name}`, credit: t.amount, debit: 0 }));
            dayPay.forEach(p => txns.push({ type: 'Payment', reference: p.paymentNumber || '', description: p.supplier?.name ? `Payment — ${p.supplier.name}` : p.employee?.name ? `Salary — ${p.employee.name}` : (p.description || 'Payment'), credit: 0, debit: p.amount }));
            dayExp.forEach(e => txns.push({ type: 'Expense', reference: e.expenseNumber || '', description: e.paidTo ? `${e.category} — ${e.paidTo}` : (e.description || e.category), credit: 0, debit: e.amount }));
            dayTrOut.forEach(t => txns.push({ type: 'Transfer OUT', reference: t.transferNumber || '', description: `Transfer → ${t.toAccount.name}`, credit: 0, debit: t.amount }));
            return { id: acc.id, name: acc.name, type: acc.type, bankName: acc.bankName, openingBalance, totalCredit, totalDebit, closingBalance, txns };
        }));
        const grandOpening = accountRows.reduce((s, a) => s + a.openingBalance, 0);
        const grandCredit = accountRows.reduce((s, a) => s + a.totalCredit, 0);
        const grandDebit = accountRows.reduce((s, a) => s + a.totalDebit, 0);
        const grandClosing = accountRows.reduce((s, a) => s + a.closingBalance, 0);
        res.json({ date: dayStart, accounts: accountRows, grand: { openingBalance: grandOpening, totalCredit: grandCredit, totalDebit: grandDebit, closingBalance: grandClosing }, company: companySettings });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error: String(error) });
    }
};
exports.dailyBalance = dailyBalance;
// ─── Daily Cash Book ───────────────────────────────────────────────────────────
const dailyCashBook = async (req, res) => {
    try {
        const dateStr = req.query.date;
        const day = dateStr ? new Date(dateStr) : new Date();
        const dayStart = new Date(day);
        dayStart.setHours(0, 0, 0, 0);
        const dayEnd = new Date(day);
        dayEnd.setHours(23, 59, 59, 999);
        // Company info
        const company = await prisma_1.default.companySettings.findFirst();
        // Get Cash account (type = Cash) — this section only
        const cashAccounts = await prisma_1.default.bankAccount.findMany({ where: { type: 'Cash', isActive: true, ...bf(req) } });
        const cashIds = cashAccounts.map(a => a.id);
        if (cashIds.length === 0) {
            res.json({ date: dayStart, openingBalance: 0, receipts: [], paymentGroups: [], advances: [], totalIn: 0, totalOut: 0, closingBalance: 0, company });
            return;
        }
        // ── Opening balance (sum of all cash accounts before dayStart) ──
        const [prevRec, prevPay, prevExp, prevTrIn, prevTrOut] = await Promise.all([
            prisma_1.default.receipt.aggregate({ where: { bankAccountId: { in: cashIds }, date: { lt: dayStart } }, _sum: { amount: true } }),
            prisma_1.default.payment.aggregate({ where: { bankAccountId: { in: cashIds }, date: { lt: dayStart } }, _sum: { amount: true } }),
            prisma_1.default.expense.aggregate({ where: { bankAccountId: { in: cashIds }, date: { lt: dayStart } }, _sum: { amount: true } }),
            prisma_1.default.interAccountTransfer.aggregate({ where: { toAccountId: { in: cashIds }, date: { lt: dayStart } }, _sum: { amount: true } }),
            prisma_1.default.interAccountTransfer.aggregate({ where: { fromAccountId: { in: cashIds }, date: { lt: dayStart } }, _sum: { amount: true } }),
        ]);
        const baseOpening = cashAccounts.reduce((s, a) => s + a.openingBalance, 0);
        const openingBalance = baseOpening
            + (prevRec._sum.amount ?? 0)
            - (prevPay._sum.amount ?? 0)
            - (prevExp._sum.amount ?? 0)
            + (prevTrIn._sum.amount ?? 0)
            - (prevTrOut._sum.amount ?? 0);
        // ── Day transactions ──
        const [dayRec, dayPay, dayExp, dayTrIn, dayTrOut] = await Promise.all([
            prisma_1.default.receipt.findMany({
                where: { bankAccountId: { in: cashIds }, date: { gte: dayStart, lte: dayEnd } },
                include: { customer: { select: { name: true } } },
                orderBy: { date: 'asc' },
            }),
            prisma_1.default.payment.findMany({
                where: { bankAccountId: { in: cashIds }, date: { gte: dayStart, lte: dayEnd } },
                include: { supplier: { select: { name: true } }, employee: { select: { name: true } }, branch: { select: { name: true } } },
                orderBy: { date: 'asc' },
            }),
            prisma_1.default.expense.findMany({
                where: { bankAccountId: { in: cashIds }, date: { gte: dayStart, lte: dayEnd } },
                include: { branch: { select: { name: true } } },
                orderBy: { date: 'asc' },
            }),
            prisma_1.default.interAccountTransfer.findMany({
                where: { toAccountId: { in: cashIds }, date: { gte: dayStart, lte: dayEnd } },
                include: { fromAccount: { select: { name: true } } },
                orderBy: { date: 'asc' },
            }),
            prisma_1.default.interAccountTransfer.findMany({
                where: { fromAccountId: { in: cashIds }, date: { gte: dayStart, lte: dayEnd } },
                include: { toAccount: { select: { name: true } } },
                orderBy: { date: 'asc' },
            }),
        ]);
        const receipts = [];
        let sl = 1;
        dayRec.forEach(r => receipts.push({
            sl: sl++,
            description: r.customer?.name ? `Cash received from ${r.customer.name}` : (r.description || 'Cash Receipt'),
            ref: r.receiptNumber || '',
            amount: r.amount,
            tag: 'Receipt',
        }));
        dayTrIn.forEach(t => receipts.push({
            sl: sl++,
            description: `Cash from Bank — ${t.fromAccount.name}`,
            ref: t.transferNumber || '',
            amount: t.amount,
            tag: 'Bank Fund',
        }));
        const advances = [];
        const expBySection = {};
        let psl = 1;
        const ADVANCE_CATS = ['advance', 'cash in advance', 'অগ্রিম'];
        dayExp.forEach((e) => {
            const section = e.branch?.name || 'অন্যান্য';
            const cat = e.category || 'General';
            const isAdvance = ADVANCE_CATS.some(a => cat.toLowerCase().includes(a))
                || ADVANCE_CATS.some(a => (e.description || '').toLowerCase().includes(a));
            const row = {
                sl: psl++,
                description: e.paidTo
                    ? `${e.description || e.category} — ${e.paidTo}`
                    : (e.description || e.category),
                ref: e.expenseNumber || '',
                amount: e.amount,
                category: cat,
            };
            if (isAdvance) {
                advances.push(row);
            }
            else {
                if (!expBySection[section])
                    expBySection[section] = [];
                expBySection[section].push(row);
            }
        });
        dayPay.forEach((p) => {
            const section = p.branch?.name || 'অন্যান্য';
            const desc = p.description || '';
            const isAdvance = ADVANCE_CATS.some(a => desc.toLowerCase().includes(a)) || p.employeeId;
            const row = {
                sl: psl++,
                description: p.supplier?.name ? `Payment — ${p.supplier.name}` :
                    p.employee?.name ? `Advance — ${p.employee.name}` :
                        (p.description || 'Payment'),
                ref: p.paymentNumber || '',
                amount: p.amount,
            };
            if (isAdvance) {
                advances.push(row);
            }
            else {
                if (!expBySection[section])
                    expBySection[section] = [];
                expBySection[section].push(row);
            }
        });
        dayTrOut.forEach(t => {
            const sec = 'Bank Transfer';
            if (!expBySection[sec])
                expBySection[sec] = [];
            expBySection[sec].push({ sl: psl++, description: `Cash to Bank — ${t.toAccount.name}`, ref: t.transferNumber || '', amount: t.amount });
        });
        const paymentGroups = Object.entries(expBySection).map(([category, rows]) => ({
            category,
            rows,
            subtotal: rows.reduce((s, r) => s + r.amount, 0),
        }));
        const totalIn = receipts.reduce((s, r) => s + r.amount, 0);
        const totalOut = paymentGroups.reduce((s, g) => s + g.subtotal, 0) + advances.reduce((s, r) => s + r.amount, 0);
        const closingBalance = openingBalance + totalIn - totalOut;
        res.json({
            date: dayStart,
            company,
            openingBalance,
            receipts,
            paymentGroups,
            advances,
            advanceTotal: advances.reduce((s, r) => s + r.amount, 0),
            totalIn,
            totalOut,
            closingBalance,
        });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error: String(error) });
    }
};
exports.dailyCashBook = dailyCashBook;
// ── Wood Usage Report ─────────────────────────────────────────────────────────
const woodUsageReport = async (req, res) => {
    try {
        const { from, to } = req.query;
        const where = { status: 'Completed', ...bf(req) };
        if (from || to) {
            where.date = {};
            if (from)
                where.date.gte = new Date(from);
            if (to)
                where.date.lte = new Date(to + 'T23:59:59');
        }
        const orders = await prisma_1.default.productionOrder.findMany({
            where,
            include: {
                customer: { select: { id: true, name: true } },
                inputs: { include: { item: { select: { id: true, name: true, unit: true } } } },
                outputs: { include: { item: { select: { id: true, name: true, unit: true } } } },
            },
            orderBy: { date: 'desc' },
        });
        // Per-wood summary: { woodName → { totalQty, totalCost, customers: [...] } }
        const woodMap = {};
        for (const order of orders) {
            order.inputs.forEach((inp, idx) => {
                const key = String(inp.item?.id);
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
                woodMap[key].totalQty += inp.quantity;
                woodMap[key].totalCost += cost;
                woodMap[key].customers.push({
                    customerId: order.customerId ?? null,
                    customerName: order.customer?.name ?? 'N/A (Customer নেই)',
                    qty: inp.quantity,
                    cost,
                    orderNumber: order.orderNumber,
                    date: order.date.toISOString().split('T')[0],
                    outputs: [outputLabel],
                });
            });
        }
        const woods = Object.values(woodMap).sort((a, b) => a.woodName.localeCompare(b.woodName));
        res.json({ woods, totalOrders: orders.length });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error: String(error) });
    }
};
exports.woodUsageReport = woodUsageReport;
// ── Delivery Notes Report ─────────────────────────────────────────────────────
const deliveryReport = async (req, res) => {
    try {
        const { from, to } = req.query;
        const where = { ...bf(req) };
        if (from || to) {
            where.date = {};
            if (from)
                where.date.gte = new Date(from);
            if (to)
                where.date.lte = new Date(to + 'T23:59:59');
        }
        const notes = await prisma_1.default.deliveryNote.findMany({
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
            id: n.id,
            deliveryNumber: n.deliveryNumber,
            date: n.date.toISOString().slice(0, 10),
            status: n.status,
            customerId: n.customerId,
            customerName: n.customer.name,
            customerPhone: n.customer.phone ?? '',
            deliveryAddress: n.deliveryAddress ?? '',
            notes: n.notes ?? '',
            items: n.items.map(i => ({
                itemId: i.itemId,
                itemName: i.item.name,
                itemCode: i.item.code,
                unit: i.item.unit,
                quantity: i.quantity,
                description: i.description ?? '',
            })),
            totalItems: n.items.reduce((s, i) => s + i.quantity, 0),
        }));
        // Customer summary: per customer → deliveries + items
        const custMap = {};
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
        const prodMap = {};
        for (const n of notes) {
            for (const i of n.items) {
                if (!prodMap[i.itemId])
                    prodMap[i.itemId] = { itemName: i.item.name, unit: i.item.unit, totalQty: 0, customers: [] };
                prodMap[i.itemId].totalQty += i.quantity;
                if (!prodMap[i.itemId].customers.includes(n.customer.name))
                    prodMap[i.itemId].customers.push(n.customer.name);
            }
        }
        const products = Object.values(prodMap).sort((a, b) => b.totalQty - a.totalQty);
        res.json({ totalDeliveries: notes.length, rows, customers, products });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error: String(error) });
    }
};
exports.deliveryReport = deliveryReport;
// ─── All Branches Daily Income/Expense Report ─────────────────────────────────
const allBranchesDaily = async (_req, res) => {
    try {
        const dateStr = _req.query.date;
        const day = dateStr ? new Date(dateStr) : new Date();
        const dayStart = new Date(day);
        dayStart.setHours(0, 0, 0, 0);
        const dayEnd = new Date(day);
        dayEnd.setHours(23, 59, 59, 999);
        const company = await prisma_1.default.companySettings.findFirst();
        const branches = await prisma_1.default.branch.findMany({ orderBy: { id: 'asc' } });
        const branchData = await Promise.all(branches.map(async (branch) => {
            const bf = { branchId: branch.id };
            // Day receipts (জমা)
            const [dayRec, dayTrIn] = await Promise.all([
                prisma_1.default.receipt.findMany({
                    where: { ...bf, date: { gte: dayStart, lte: dayEnd } },
                    include: { customer: { select: { name: true } }, bankAccount: { select: { name: true, type: true } } },
                    orderBy: { date: 'asc' },
                }),
                prisma_1.default.interAccountTransfer.findMany({
                    where: { toAccount: bf, date: { gte: dayStart, lte: dayEnd } },
                    include: { fromAccount: { select: { name: true } }, toAccount: { select: { name: true } } },
                    orderBy: { date: 'asc' },
                }),
            ]);
            // Day payments/expenses (খরচ)
            const [dayPay, dayExp, dayTrOut] = await Promise.all([
                prisma_1.default.payment.findMany({
                    where: { ...bf, date: { gte: dayStart, lte: dayEnd } },
                    include: { supplier: { select: { name: true } }, employee: { select: { name: true } }, bankAccount: { select: { name: true } } },
                    orderBy: { date: 'asc' },
                }),
                prisma_1.default.expense.findMany({
                    where: { ...bf, date: { gte: dayStart, lte: dayEnd } },
                    include: { bankAccount: { select: { name: true } } },
                    orderBy: { date: 'asc' },
                }),
                prisma_1.default.interAccountTransfer.findMany({
                    where: { fromAccount: bf, date: { gte: dayStart, lte: dayEnd } },
                    include: { fromAccount: { select: { name: true } }, toAccount: { select: { name: true } } },
                    orderBy: { date: 'asc' },
                }),
            ]);
            const incomeRows = [];
            dayRec.forEach(r => incomeRows.push({
                description: r.customer?.name ? `Receipt — ${r.customer.name}` : (r.description || 'Cash Receipt'),
                ref: r.receiptNumber || '',
                amount: r.amount,
                account: r.bankAccount?.name || '',
            }));
            dayTrIn.forEach(t => incomeRows.push({
                description: `Transfer IN ← ${t.fromAccount.name}`,
                ref: t.transferNumber || '',
                amount: t.amount,
                account: t.toAccount.name,
            }));
            // Build expense rows
            const expenseRows = [];
            dayPay.forEach(p => expenseRows.push({
                description: p.supplier?.name ? `Payment — ${p.supplier.name}` : p.employee?.name ? `Salary — ${p.employee.name}` : (p.description || 'Payment'),
                ref: p.paymentNumber || '',
                amount: p.amount,
                account: p.bankAccount?.name || '',
            }));
            dayExp.forEach(e => expenseRows.push({
                description: e.paidTo ? `${e.description || e.category} — ${e.paidTo}` : (e.description || e.category),
                ref: e.expenseNumber || '',
                amount: e.amount,
                account: e.bankAccount?.name || '',
            }));
            dayTrOut.forEach(t => expenseRows.push({
                description: `Transfer OUT → ${t.toAccount.name}`,
                ref: t.transferNumber || '',
                amount: t.amount,
                account: t.fromAccount.name,
            }));
            const totalIn = incomeRows.reduce((s, r) => s + r.amount, 0);
            const totalOut = expenseRows.reduce((s, r) => s + r.amount, 0);
            // Cash & Bank balances for this branch
            const bankAccounts = await prisma_1.default.bankAccount.findMany({
                where: { branchId: branch.id, isActive: true },
                select: { id: true, name: true, type: true, currentBalance: true },
                orderBy: { type: 'asc' },
            });
            const cashBalance = bankAccounts
                .filter(a => a.type === 'Cash')
                .reduce((s, a) => s + Number(a.currentBalance), 0);
            const bankBalance = bankAccounts
                .filter(a => a.type === 'Bank')
                .reduce((s, a) => s + Number(a.currentBalance), 0);
            const totalBalance = cashBalance + bankBalance;
            return {
                branchId: branch.id,
                branchName: branch.name,
                branchCode: branch.code,
                totalIn,
                totalOut,
                net: totalIn - totalOut,
                cashBalance,
                bankBalance,
                totalBalance,
                bankAccounts,
                incomeRows,
                expenseRows,
            };
        }));
        const grandIn = branchData.reduce((s, b) => s + b.totalIn, 0);
        const grandOut = branchData.reduce((s, b) => s + b.totalOut, 0);
        const grandCash = branchData.reduce((s, b) => s + b.cashBalance, 0);
        const grandBank = branchData.reduce((s, b) => s + b.bankBalance, 0);
        const grandBalance = branchData.reduce((s, b) => s + b.totalBalance, 0);
        res.json({
            date: dayStart,
            company,
            branches: branchData,
            grand: {
                totalIn: grandIn, totalOut: grandOut, net: grandIn - grandOut,
                cashBalance: grandCash, bankBalance: grandBank, totalBalance: grandBalance,
            },
        });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error: String(error) });
    }
};
exports.allBranchesDaily = allBranchesDaily;
// ─── Fixed Assets Report ────────────────────────────────────────────────────
const fixedAssetReport = async (req, res) => {
    try {
        const assets = await prisma_1.default.fixedAsset.findMany({
            where: { ...bf(req) },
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
                id: a.id,
                name: a.name,
                code: a.code,
                category: a.category || 'Uncategorized',
                purchaseDate: a.purchaseDate,
                purchasePrice: a.purchasePrice,
                residualValue: a.residualValue,
                usefulLife: a.usefulLife,
                depreciationMethod: a.depreciationMethod,
                totalDepreciation,
                bookValue,
                yearlyDepreciation: yearlyDep,
                depreciationRate: depRate,
                depreciationCount: a.depreciationEntries.length,
                isActive: a.isActive,
                location: a.location,
            };
        });
        const catMap = {};
        rows.forEach(r => {
            if (!catMap[r.category])
                catMap[r.category] = { count: 0, purchasePrice: 0, totalDepreciation: 0, bookValue: 0 };
            catMap[r.category].count++;
            catMap[r.category].purchasePrice += r.purchasePrice;
            catMap[r.category].totalDepreciation += r.totalDepreciation;
            catMap[r.category].bookValue += r.bookValue;
        });
        const categories = Object.entries(catMap).map(([name, v]) => ({ name, ...v }));
        const summary = {
            totalAssets: rows.length,
            totalPurchasePrice: rows.reduce((s, r) => s + r.purchasePrice, 0),
            totalDepreciation: rows.reduce((s, r) => s + r.totalDepreciation, 0),
            totalBookValue: rows.reduce((s, r) => s + r.bookValue, 0),
        };
        res.json({ rows, categories, summary });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.fixedAssetReport = fixedAssetReport;
// ─── Inventory Stock Report ─────────────────────────────────────────────────
const inventoryStockReport = async (req, res) => {
    try {
        const items = await prisma_1.default.inventoryItem.findMany({
            where: { itemType: 'Stock', ...bf(req) },
            include: {
                purchaseInvoiceItems: {
                    include: { invoice: { select: { invoiceNumber: true, date: true, status: true } } },
                },
                wipItems: {
                    include: {
                        salesOrder: { select: { orderNumber: true, customer: { select: { name: true } } } },
                        orderItem: { select: { description: true } },
                    },
                },
            },
            orderBy: { name: 'asc' },
        });
        const rows = items.map(item => {
            const purchases = item.purchaseInvoiceItems.map(p => ({
                invoiceNumber: p.invoice.invoiceNumber,
                date: p.invoice.date,
                status: p.invoice.status,
                supplierQty: p.supplierQty != null ? Number(p.supplierQty) : null,
                qty: Number(p.quantity),
                unitCost: Number(p.unitPrice ?? 0),
                total: Number(p.quantity) * Number(p.unitPrice ?? 0),
            }));
            const totalPurchased = purchases.reduce((s, p) => s + p.qty, 0);
            const totalPurchaseCost = purchases.reduce((s, p) => s + p.total, 0);
            const wipUsage = item.wipItems.map(w => ({
                orderNumber: w.salesOrder.orderNumber,
                customer: w.salesOrder.customer?.name || '',
                description: w.orderItem?.description || '',
                qty: Number(w.quantity),
            }));
            const totalWip = wipUsage.reduce((s, w) => s + w.qty, 0);
            return {
                id: item.id,
                code: item.code,
                name: item.name,
                unit: item.unit,
                category: item.category || '',
                costPrice: Number(item.costPrice),
                currentStock: Number(item.currentStock),
                wipTotal: totalWip,
                totalStock: Number(item.currentStock) + totalWip,
                stockValue: Number(item.currentStock) * Number(item.costPrice),
                totalPurchased,
                totalPurchaseCost,
                purchases,
                wipUsage,
            };
        });
        const summary = {
            totalItems: rows.length,
            totalStockValue: rows.reduce((s, r) => s + r.stockValue, 0),
            totalWip: rows.reduce((s, r) => s + r.wipTotal, 0),
            totalPurchased: rows.reduce((s, r) => s + r.totalPurchaseCost, 0),
        };
        res.json({ rows, summary });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error: String(error) });
    }
};
exports.inventoryStockReport = inventoryStockReport;
// ── Daily Top Sheet (All Sections Combined — T-Account) ───────────────────────
const dailyTopSheet = async (req, res) => {
    try {
        const dateStr = req.query.date;
        const day = dateStr ? new Date(dateStr) : new Date();
        const dayStart = new Date(day);
        dayStart.setHours(0, 0, 0, 0);
        const dayEnd = new Date(day);
        dayEnd.setHours(23, 59, 59, 999);
        const company = await prisma_1.default.companySettings.findFirst();
        // Cash accounts for the active section
        const allAccounts = await prisma_1.default.bankAccount.findMany({ where: { isActive: true, ...bf(req) } });
        const cashIds = allAccounts.filter(a => a.type === 'Cash').map(a => a.id);
        // ── Opening balance (all cash accounts, all branches, before dayStart) ──
        const baseOpening = allAccounts
            .filter(a => a.type === 'Cash')
            .reduce((s, a) => s + a.openingBalance, 0);
        const [pRec, pPay, pExp, pTrIn, pTrOut] = await Promise.all([
            prisma_1.default.receipt.aggregate({ where: { bankAccountId: { in: cashIds }, date: { lt: dayStart } }, _sum: { amount: true } }),
            prisma_1.default.payment.aggregate({ where: { bankAccountId: { in: cashIds }, date: { lt: dayStart } }, _sum: { amount: true } }),
            prisma_1.default.expense.aggregate({ where: { bankAccountId: { in: cashIds }, date: { lt: dayStart } }, _sum: { amount: true } }),
            prisma_1.default.interAccountTransfer.aggregate({ where: { toAccountId: { in: cashIds }, date: { lt: dayStart } }, _sum: { amount: true } }),
            prisma_1.default.interAccountTransfer.aggregate({ where: { fromAccountId: { in: cashIds }, date: { lt: dayStart } }, _sum: { amount: true } }),
        ]);
        const openingBalance = baseOpening
            + (pRec._sum.amount ?? 0)
            - (pPay._sum.amount ?? 0)
            - (pExp._sum.amount ?? 0)
            + (pTrIn._sum.amount ?? 0)
            - (pTrOut._sum.amount ?? 0);
        // ── Day transactions (ALL branches, ALL cash accounts) ──
        const [dayRec, dayPay, dayExp, dayTrIn, dayTrOut] = await Promise.all([
            prisma_1.default.receipt.findMany({
                where: { bankAccountId: { in: cashIds }, date: { gte: dayStart, lte: dayEnd } },
                include: { customer: { select: { name: true } }, branch: { select: { name: true } } },
                orderBy: { date: 'asc' },
            }),
            prisma_1.default.payment.findMany({
                where: { bankAccountId: { in: cashIds }, date: { gte: dayStart, lte: dayEnd } },
                include: { supplier: { select: { name: true } }, employee: { select: { name: true } }, branch: { select: { name: true } } },
                orderBy: { date: 'asc' },
            }),
            prisma_1.default.expense.findMany({
                where: { bankAccountId: { in: cashIds }, date: { gte: dayStart, lte: dayEnd } },
                include: { branch: { select: { name: true } } },
                orderBy: [{ category: 'asc' }, { date: 'asc' }],
            }),
            prisma_1.default.interAccountTransfer.findMany({
                where: { toAccountId: { in: cashIds }, date: { gte: dayStart, lte: dayEnd } },
                include: { fromAccount: { select: { name: true } } },
                orderBy: { date: 'asc' },
            }),
            prisma_1.default.interAccountTransfer.findMany({
                where: { fromAccountId: { in: cashIds }, date: { gte: dayStart, lte: dayEnd } },
                include: { toAccount: { select: { name: true } } },
                orderBy: { date: 'asc' },
            }),
        ]);
        const incomeRows = [];
        dayRec.forEach(r => incomeRows.push({
            section: r.branch?.name || 'General',
            description: r.customer?.name ? `${r.customer.name}` : (r.description || 'Cash Receipt'),
            ref: r.receiptNumber || '',
            amount: r.amount,
        }));
        dayTrIn.forEach(t => incomeRows.push({
            section: 'Transfer',
            description: `Bank Fund — ${t.fromAccount.name}`,
            ref: t.transferNumber || '',
            amount: t.amount,
        }));
        // Group income by section
        const incomeBySection = {};
        incomeRows.forEach(r => {
            if (!incomeBySection[r.section])
                incomeBySection[r.section] = { rows: [], subtotal: 0 };
            incomeBySection[r.section].rows.push(r);
            incomeBySection[r.section].subtotal += r.amount;
        });
        // ── RIGHT SIDE: expenses grouped by category ──
        const ADVANCE_CATS = ['advance', 'অগ্রিম'];
        const expByCat = {};
        const advRows = [];
        dayExp.forEach(e => {
            const cat = e.category || 'General';
            const section = e.branch?.name || '';
            const isAdv = ADVANCE_CATS.some(a => cat.toLowerCase().includes(a));
            const row = {
                section,
                description: e.paidTo ? `${e.description || cat} — ${e.paidTo}` : (e.description || cat),
                ref: e.expenseNumber || '',
                amount: e.amount,
            };
            if (isAdv) {
                advRows.push(row);
            }
            else {
                if (!expByCat[cat])
                    expByCat[cat] = { rows: [], subtotal: 0 };
                expByCat[cat].rows.push(row);
                expByCat[cat].subtotal += row.amount;
            }
        });
        dayPay.forEach(p => {
            const section = p.branch?.name || '';
            const isAdv = p.employeeId || ADVANCE_CATS.some(a => (p.description || '').toLowerCase().includes(a));
            const row = {
                section,
                description: p.supplier?.name ? `${p.supplier.name}` :
                    p.employee?.name ? `Advance — ${p.employee.name}` :
                        (p.description || 'Payment'),
                ref: p.paymentNumber || '',
                amount: p.amount,
            };
            if (isAdv) {
                advRows.push(row);
            }
            else {
                const cat = p.supplier?.name ? 'Supplier Payment' : 'General';
                if (!expByCat[cat])
                    expByCat[cat] = { rows: [], subtotal: 0 };
                expByCat[cat].rows.push(row);
                expByCat[cat].subtotal += row.amount;
            }
        });
        dayTrOut.forEach(t => {
            const cat = 'Bank Transfer';
            if (!expByCat[cat])
                expByCat[cat] = { rows: [], subtotal: 0 };
            const row = { section: '', description: `To Bank — ${t.toAccount.name}`, ref: t.transferNumber || '', amount: t.amount };
            expByCat[cat].rows.push(row);
            expByCat[cat].subtotal += t.amount;
        });
        if (advRows.length > 0) {
            expByCat['Advance / অগ্রিম'] = { rows: advRows, subtotal: advRows.reduce((s, r) => s + r.amount, 0) };
        }
        const totalIn = incomeRows.reduce((s, r) => s + r.amount, 0);
        const totalOut = Object.values(expByCat).reduce((s, g) => s + g.subtotal, 0);
        const closingBalance = openingBalance + totalIn - totalOut;
        res.json({
            date: dayStart,
            company,
            openingBalance,
            totalIn,
            totalOut,
            closingBalance,
            incomeBySection,
            expByCat,
        });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error: String(error) });
    }
};
exports.dailyTopSheet = dailyTopSheet;
