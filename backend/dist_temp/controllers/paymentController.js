"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.remove = exports.update = exports.create = exports.getAll = void 0;
const prisma_1 = __importDefault(require("../lib/prisma"));
const branchFilter_1 = require("../utils/branchFilter");
const getNextNumber = async () => {
    const last = await prisma_1.default.payment.findFirst({ orderBy: { id: 'desc' } });
    const num = last ? parseInt(last.paymentNumber.replace('PAY-', '')) + 1 : 1;
    return `PAY-${String(num).padStart(5, '0')}`;
};
const applyToPurchaseInvoice = async (tx, invoiceId, delta) => {
    const inv = await tx.purchaseInvoice.findUnique({ where: { id: invoiceId } });
    if (!inv)
        return { applied: 0, excess: delta };
    const balanceDue = inv.total - inv.amountPaid;
    const applied = Math.min(delta, balanceDue);
    const excess = delta - applied;
    if (applied !== 0) {
        const newPaid = Math.max(0, inv.amountPaid + applied);
        const newStatus = newPaid >= inv.total ? 'PAID' : newPaid > 0 ? 'PARTIAL' : inv.status;
        await tx.purchaseInvoice.update({ where: { id: invoiceId }, data: { amountPaid: newPaid, status: newStatus } });
    }
    return { applied, excess };
};
const reversePurchaseInvoicePayment = async (tx, invoiceId, amount) => {
    const inv = await tx.purchaseInvoice.findUnique({ where: { id: invoiceId } });
    if (!inv)
        return;
    const newPaid = Math.max(0, inv.amountPaid - amount);
    const newStatus = newPaid >= inv.total ? 'PAID' : newPaid > 0 ? 'PARTIAL'
        : (inv.status === 'PAID' || inv.status === 'PARTIAL') ? 'RECEIVED' : inv.status;
    await tx.purchaseInvoice.update({ where: { id: invoiceId }, data: { amountPaid: newPaid, status: newStatus } });
};
const getAll = async (req, res) => {
    try {
        const { employeeId } = req.query;
        const where = { ...(0, branchFilter_1.getBranchFilter)(req) };
        if (employeeId)
            where.employeeId = Number(employeeId);
        const payments = await prisma_1.default.payment.findMany({
            where,
            include: {
                bankAccount: { select: { name: true } },
                supplier: { select: { name: true, advanceBalance: true } },
                customer: { select: { name: true } },
                employee: { select: { name: true, code: true } },
                payslip: { select: { payslipNumber: true, month: true, year: true } },
                purchaseInvoice: { select: { invoiceNumber: true, total: true, amountPaid: true } },
            },
            orderBy: { date: 'desc' }
        });
        res.json(payments);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getAll = getAll;
const create = async (req, res) => {
    try {
        const { date, bankAccountId, supplierId, customerId, employeeId, payslipId, purchaseInvoiceId, amount, description, reference } = req.body;
        const paymentNumber = await getNextNumber();
        const amt = Number(amount);
        const payment = await prisma_1.default.$transaction(async (tx) => {
            let excessToSupplier = 0;
            // Money paid to a CUSTOMER reduces their receivable — no supplier advance/invoice logic
            if (!customerId) {
                if (purchaseInvoiceId) {
                    const { excess } = await applyToPurchaseInvoice(tx, Number(purchaseInvoiceId), amt);
                    excessToSupplier = excess;
                }
                else if (supplierId) {
                    excessToSupplier = amt;
                }
                if (excessToSupplier > 0 && supplierId) {
                    await tx.supplier.update({
                        where: { id: Number(supplierId) },
                        data: { advanceBalance: { increment: excessToSupplier } },
                    });
                }
            }
            const p = await tx.payment.create({
                data: {
                    paymentNumber,
                    date: new Date(date),
                    bankAccountId: Number(bankAccountId),
                    supplierId: !customerId && supplierId ? Number(supplierId) : null,
                    customerId: customerId ? Number(customerId) : null,
                    employeeId: !customerId && employeeId ? Number(employeeId) : null,
                    payslipId: !customerId && payslipId ? Number(payslipId) : null,
                    purchaseInvoiceId: !customerId && purchaseInvoiceId ? Number(purchaseInvoiceId) : null,
                    amount: amt,
                    description: description || null,
                    reference: reference || null,
                    branchId: (0, branchFilter_1.getCreateBranchId)(req),
                }
            });
            await tx.bankAccount.update({ where: { id: Number(bankAccountId) }, data: { currentBalance: { decrement: amt } } });
            return p;
        });
        res.status(201).json(payment);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.create = create;
const update = async (req, res) => {
    try {
        const { date, bankAccountId, supplierId, customerId, employeeId, payslipId, purchaseInvoiceId, amount, description, reference } = req.body;
        const old = await prisma_1.default.payment.findUnique({ where: { id: Number(req.params.id) } });
        if (!old) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        const payment = await prisma_1.default.$transaction(async (tx) => {
            // ── Reverse old ──────────────────────────────────────────
            await tx.bankAccount.update({ where: { id: old.bankAccountId }, data: { currentBalance: { increment: old.amount } } });
            if (old.purchaseInvoiceId) {
                const oldInv = await tx.purchaseInvoice.findUnique({ where: { id: old.purchaseInvoiceId } });
                if (oldInv) {
                    const applied = Math.min(old.amount, oldInv.total);
                    await reversePurchaseInvoicePayment(tx, old.purchaseInvoiceId, applied);
                    const excess = old.amount - applied;
                    if (excess > 0 && old.supplierId) {
                        await tx.supplier.update({ where: { id: old.supplierId }, data: { advanceBalance: { decrement: excess } } });
                    }
                }
            }
            else if (old.supplierId) {
                await tx.supplier.update({ where: { id: old.supplierId }, data: { advanceBalance: { decrement: old.amount } } });
            }
            // ── Apply new ────────────────────────────────────────────
            const amt = Number(amount);
            let excessToSupplier = 0;
            // Customer payments: no supplier invoice/advance logic
            if (!customerId) {
                if (purchaseInvoiceId) {
                    const { excess } = await applyToPurchaseInvoice(tx, Number(purchaseInvoiceId), amt);
                    excessToSupplier = excess;
                }
                else if (supplierId) {
                    excessToSupplier = amt;
                }
                if (excessToSupplier > 0 && supplierId) {
                    await tx.supplier.update({ where: { id: Number(supplierId) }, data: { advanceBalance: { increment: excessToSupplier } } });
                }
            }
            const p = await tx.payment.update({
                where: { id: Number(req.params.id) },
                data: {
                    date: new Date(date),
                    bankAccountId: Number(bankAccountId),
                    supplierId: !customerId && supplierId ? Number(supplierId) : null,
                    customerId: customerId ? Number(customerId) : null,
                    employeeId: !customerId && employeeId ? Number(employeeId) : null,
                    payslipId: !customerId && payslipId ? Number(payslipId) : null,
                    purchaseInvoiceId: !customerId && purchaseInvoiceId ? Number(purchaseInvoiceId) : null,
                    amount: amt,
                    description: description || null,
                    reference: reference || null,
                }
            });
            await tx.bankAccount.update({ where: { id: Number(bankAccountId) }, data: { currentBalance: { decrement: amt } } });
            return p;
        });
        res.json(payment);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.update = update;
const remove = async (req, res) => {
    try {
        const old = await prisma_1.default.payment.findUnique({ where: { id: Number(req.params.id) } });
        if (!old) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        await prisma_1.default.$transaction(async (tx) => {
            if (old.purchaseInvoiceId) {
                const oldInv = await tx.purchaseInvoice.findUnique({ where: { id: old.purchaseInvoiceId } });
                if (oldInv) {
                    const applied = Math.min(old.amount, oldInv.total);
                    await reversePurchaseInvoicePayment(tx, old.purchaseInvoiceId, applied);
                    const excess = old.amount - applied;
                    if (excess > 0 && old.supplierId) {
                        await tx.supplier.update({ where: { id: old.supplierId }, data: { advanceBalance: { decrement: excess } } });
                    }
                }
            }
            else if (old.supplierId) {
                await tx.supplier.update({ where: { id: old.supplierId }, data: { advanceBalance: { decrement: old.amount } } });
            }
            await tx.payment.delete({ where: { id: Number(req.params.id) } });
            await tx.bankAccount.update({ where: { id: old.bankAccountId }, data: { currentBalance: { increment: old.amount } } });
        });
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.remove = remove;
