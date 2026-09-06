"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.remove = exports.update = exports.create = exports.getAll = void 0;
const prisma_1 = __importDefault(require("../lib/prisma"));
const branchFilter_1 = require("../utils/branchFilter");
const getNextNumber = async () => {
    const last = await prisma_1.default.receipt.findFirst({ orderBy: { id: 'desc' } });
    const num = last ? parseInt(last.receiptNumber.replace('REC-', '')) + 1 : 1;
    return `REC-${String(num).padStart(5, '0')}`;
};
// Apply payment to invoice, return actual amount applied and excess
const applyToInvoice = async (tx, invoiceId, delta) => {
    const inv = await tx.salesInvoice.findUnique({ where: { id: invoiceId } });
    if (!inv)
        return { applied: 0, excess: delta };
    const balanceDue = inv.total - inv.amountPaid;
    const applied = Math.min(delta, balanceDue); // can't overpay an invoice
    const excess = delta - applied; // any remaining goes to advance
    if (applied !== 0) {
        const newPaid = Math.max(0, inv.amountPaid + applied);
        const newStatus = newPaid >= inv.total ? 'PAID' : newPaid > 0 ? 'PARTIAL' : inv.status;
        await tx.salesInvoice.update({ where: { id: invoiceId }, data: { amountPaid: newPaid, status: newStatus } });
    }
    return { applied, excess };
};
// Reverse a previously applied invoice payment
const reverseInvoicePayment = async (tx, invoiceId, amount) => {
    const inv = await tx.salesInvoice.findUnique({ where: { id: invoiceId } });
    if (!inv)
        return;
    const newPaid = Math.max(0, inv.amountPaid - amount);
    const newStatus = newPaid >= inv.total ? 'PAID' : newPaid > 0 ? 'PARTIAL'
        : (inv.status === 'PAID' || inv.status === 'PARTIAL') ? 'SENT' : inv.status;
    await tx.salesInvoice.update({ where: { id: invoiceId }, data: { amountPaid: newPaid, status: newStatus } });
};
const getAll = async (req, res) => {
    try {
        const receipts = await prisma_1.default.receipt.findMany({
            where: { ...(0, branchFilter_1.getBranchFilter)(req) },
            include: {
                bankAccount: { select: { name: true } },
                customer: { select: { name: true, advanceBalance: true } },
                supplier: { select: { name: true } },
                salesInvoice: { select: { invoiceNumber: true, total: true, amountPaid: true } },
            },
            orderBy: { date: 'desc' }
        });
        res.json(receipts);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getAll = getAll;
const create = async (req, res) => {
    try {
        const { date, bankAccountId, customerId, supplierId, salesInvoiceId, amount, description, reference } = req.body;
        const receiptNumber = await getNextNumber();
        const amt = Number(amount);
        const receipt = await prisma_1.default.$transaction(async (tx) => {
            let excessToCustomer = 0;
            // Money received from a SUPPLIER reduces what we owe them — no advance/invoice logic
            if (!supplierId) {
                if (salesInvoiceId) {
                    const { excess } = await applyToInvoice(tx, Number(salesInvoiceId), amt);
                    excessToCustomer = excess;
                }
                else if (customerId) {
                    // No invoice linked — full amount is advance
                    excessToCustomer = amt;
                }
                // Add excess to customer advance balance
                if (excessToCustomer > 0 && customerId) {
                    await tx.customer.update({
                        where: { id: Number(customerId) },
                        data: { advanceBalance: { increment: excessToCustomer } },
                    });
                }
            }
            const r = await tx.receipt.create({
                data: {
                    receiptNumber,
                    date: new Date(date),
                    bankAccountId: Number(bankAccountId),
                    customerId: !supplierId && customerId ? Number(customerId) : null,
                    supplierId: supplierId ? Number(supplierId) : null,
                    salesInvoiceId: !supplierId && salesInvoiceId ? Number(salesInvoiceId) : null,
                    amount: amt,
                    description: description || null,
                    reference: reference || null,
                    branchId: (0, branchFilter_1.getCreateBranchId)(req),
                }
            });
            await tx.bankAccount.update({
                where: { id: Number(bankAccountId) },
                data: { currentBalance: { increment: amt } },
            });
            return r;
        });
        res.status(201).json(receipt);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.create = create;
const update = async (req, res) => {
    try {
        const { date, bankAccountId, customerId, supplierId, salesInvoiceId, amount, description, reference } = req.body;
        const old = await prisma_1.default.receipt.findUnique({ where: { id: Number(req.params.id) } });
        if (!old) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        const receipt = await prisma_1.default.$transaction(async (tx) => {
            // ── Reverse old ──────────────────────────────────────────
            await tx.bankAccount.update({ where: { id: old.bankAccountId }, data: { currentBalance: { decrement: old.amount } } });
            if (old.salesInvoiceId) {
                // Reverse only the amount applied to invoice (not excess)
                const oldInv = await tx.salesInvoice.findUnique({ where: { id: old.salesInvoiceId } });
                if (oldInv) {
                    const oldApplied = Math.min(old.amount, oldInv.total);
                    await reverseInvoicePayment(tx, old.salesInvoiceId, oldApplied);
                    const oldExcess = old.amount - oldApplied;
                    if (oldExcess > 0 && old.customerId) {
                        await tx.customer.update({ where: { id: old.customerId }, data: { advanceBalance: { decrement: oldExcess } } });
                    }
                }
            }
            else if (old.customerId) {
                // Was advance-only
                await tx.customer.update({ where: { id: old.customerId }, data: { advanceBalance: { decrement: old.amount } } });
            }
            // ── Apply new ────────────────────────────────────────────
            const amt = Number(amount);
            let excessToCustomer = 0;
            // Supplier receipts: no invoice/advance logic
            if (!supplierId) {
                if (salesInvoiceId) {
                    const { excess } = await applyToInvoice(tx, Number(salesInvoiceId), amt);
                    excessToCustomer = excess;
                }
                else if (customerId) {
                    excessToCustomer = amt;
                }
                if (excessToCustomer > 0 && customerId) {
                    await tx.customer.update({ where: { id: Number(customerId) }, data: { advanceBalance: { increment: excessToCustomer } } });
                }
            }
            const r = await tx.receipt.update({
                where: { id: Number(req.params.id) },
                data: {
                    date: new Date(date),
                    bankAccountId: Number(bankAccountId),
                    customerId: !supplierId && customerId ? Number(customerId) : null,
                    supplierId: supplierId ? Number(supplierId) : null,
                    salesInvoiceId: !supplierId && salesInvoiceId ? Number(salesInvoiceId) : null,
                    amount: amt,
                    description: description || null,
                    reference: reference || null,
                }
            });
            await tx.bankAccount.update({ where: { id: Number(bankAccountId) }, data: { currentBalance: { increment: amt } } });
            return r;
        });
        res.json(receipt);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.update = update;
const remove = async (req, res) => {
    try {
        const old = await prisma_1.default.receipt.findUnique({ where: { id: Number(req.params.id) } });
        if (!old) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        await prisma_1.default.$transaction(async (tx) => {
            if (old.salesInvoiceId) {
                const oldInv = await tx.salesInvoice.findUnique({ where: { id: old.salesInvoiceId } });
                if (oldInv) {
                    const applied = Math.min(old.amount, oldInv.total);
                    await reverseInvoicePayment(tx, old.salesInvoiceId, applied);
                    const excess = old.amount - applied;
                    if (excess > 0 && old.customerId) {
                        await tx.customer.update({ where: { id: old.customerId }, data: { advanceBalance: { decrement: excess } } });
                    }
                }
            }
            else if (old.customerId) {
                await tx.customer.update({ where: { id: old.customerId }, data: { advanceBalance: { decrement: old.amount } } });
            }
            await tx.receipt.delete({ where: { id: Number(req.params.id) } });
            await tx.bankAccount.update({ where: { id: old.bankAccountId }, data: { currentBalance: { decrement: old.amount } } });
        });
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.remove = remove;
