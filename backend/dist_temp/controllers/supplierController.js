"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getLedger = exports.remove = exports.update = exports.create = exports.getOne = exports.getAll = void 0;
const prisma_1 = __importDefault(require("../lib/prisma"));
const branchFilter_1 = require("../utils/branchFilter");
const getNextCode = async () => {
    const last = await prisma_1.default.supplier.findFirst({ orderBy: { id: 'desc' } });
    const num = last ? parseInt(last.code.replace('SUP-', '')) + 1 : 1;
    return `SUP-${String(num).padStart(4, '0')}`;
};
const getAll = async (req, res) => {
    try {
        // ?allBranches=1 -> used by form dropdowns so cross-branch suppliers appear
        const allBranches = req.query.allBranches === "1";
        const suppliers = await prisma_1.default.supplier.findMany({
            where: allBranches ? {} : { ...(0, branchFilter_1.getBranchFilter)(req) },
            orderBy: { name: 'asc' },
        });
        // Calculate outstanding for each supplier
        const result = await Promise.all(suppliers.map(async (s) => {
            const [invoices, payments, receipts, debitNotes, journalLines] = await Promise.all([
                prisma_1.default.purchaseInvoice.aggregate({
                    where: { supplierId: s.id, status: { not: 'CANCELLED' } },
                    _sum: { total: true },
                }),
                prisma_1.default.payment.aggregate({
                    where: { supplierId: s.id },
                    _sum: { amount: true },
                }),
                // Money received FROM this supplier (refund/return) — reduces our payable
                prisma_1.default.receipt.aggregate({
                    where: { supplierId: s.id },
                    _sum: { amount: true },
                }),
                prisma_1.default.debitNote.aggregate({
                    where: { supplierId: s.id, status: 'Approved' },
                    _sum: { total: true },
                }),
                prisma_1.default.journalLine.aggregate({
                    where: { supplierId: s.id, journal: { isPosted: true } },
                    _sum: { debit: true, credit: true },
                }),
            ]);
            const totalPurchased = invoices._sum.total ?? 0;
            const totalPaid = payments._sum.amount ?? 0;
            const totalReceived = receipts._sum.amount ?? 0;
            const totalDebitNotes = debitNotes._sum.total ?? 0;
            // AP is a liability: credit increases outstanding, debit decreases it
            const journalDebit = journalLines._sum.debit ?? 0;
            const journalCredit = journalLines._sum.credit ?? 0;
            // Money received from a supplier (they funded us) INCREASES what we owe them
            const outstanding = s.openingBalance + totalPurchased - totalPaid + totalReceived - totalDebitNotes + journalCredit - journalDebit;
            return { ...s, outstanding };
        }));
        res.json(result);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getAll = getAll;
const getOne = async (req, res) => {
    try {
        const supplier = await prisma_1.default.supplier.findUnique({ where: { id: Number(req.params.id) } });
        if (!supplier) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        res.json(supplier);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getOne = getOne;
const create = async (req, res) => {
    try {
        const { name, email, phone, address, openingBalance } = req.body;
        const code = await getNextCode();
        const supplier = await prisma_1.default.supplier.create({
            data: { code, name, email, phone, address, openingBalance: Number(openingBalance) || 0, branchId: (0, branchFilter_1.getCreateBranchId)(req) }
        });
        res.status(201).json(supplier);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.create = create;
const update = async (req, res) => {
    try {
        const { name, email, phone, address, openingBalance, isActive } = req.body;
        const supplier = await prisma_1.default.supplier.update({
            where: { id: Number(req.params.id) },
            data: { name, email, phone, address, openingBalance: Number(openingBalance), isActive }
        });
        res.json(supplier);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.update = update;
const remove = async (req, res) => {
    try {
        await prisma_1.default.supplier.delete({ where: { id: Number(req.params.id) } });
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.remove = remove;
const getLedger = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const supplier = await prisma_1.default.supplier.findUnique({ where: { id } });
        if (!supplier) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        const [invoices, payments, receipts, debitNotes, journalLines] = await Promise.all([
            prisma_1.default.purchaseInvoice.findMany({
                where: { supplierId: id },
                orderBy: { date: 'desc' },
                select: { id: true, invoiceNumber: true, date: true, total: true, amountPaid: true, status: true, dueDate: true }
            }),
            prisma_1.default.payment.findMany({
                where: { supplierId: id },
                orderBy: { date: 'desc' },
                select: { id: true, paymentNumber: true, date: true, amount: true, description: true, reference: true }
            }),
            // Money received FROM this supplier (refund/return) — reduces our payable
            prisma_1.default.receipt.findMany({
                where: { supplierId: id },
                orderBy: { date: 'desc' },
                select: { id: true, receiptNumber: true, date: true, amount: true, description: true, reference: true }
            }),
            prisma_1.default.debitNote.findMany({
                where: { supplierId: id },
                orderBy: { date: 'desc' },
                select: { id: true, debitNumber: true, date: true, total: true, status: true, reason: true }
            }),
            prisma_1.default.journalLine.findMany({
                where: { supplierId: id, journal: { isPosted: true } },
                orderBy: { journal: { date: 'desc' } },
                select: {
                    id: true, debit: true, credit: true, description: true,
                    journal: { select: { id: true, entryNumber: true, date: true, description: true } },
                    account: { select: { code: true, name: true } },
                },
            }),
        ]);
        const totalPurchased = invoices.reduce((s, i) => s + i.total, 0);
        const totalAmountPaid = invoices.reduce((s, i) => s + i.amountPaid, 0);
        const totalPaid = payments.reduce((s, p) => s + p.amount, 0);
        // Use whichever is higher: payments linked to supplier OR amountPaid tracked in invoices
        const effectivePaid = Math.max(totalPaid, totalAmountPaid);
        const totalReceived = receipts.reduce((s, r) => s + r.amount, 0);
        const totalDebitNotes = debitNotes.filter(d => d.status === 'Approved').reduce((s, d) => s + d.total, 0);
        // AP is a liability: credit increases outstanding, debit decreases it
        const journalDebit = journalLines.reduce((s, l) => s + l.debit, 0);
        const journalCredit = journalLines.reduce((s, l) => s + l.credit, 0);
        const journalNet = journalCredit - journalDebit;
        // Money received from a supplier (they funded us) INCREASES what we owe them
        const outstanding = supplier.openingBalance + totalPurchased - effectivePaid + totalReceived - totalDebitNotes + journalNet;
        res.json({ supplier, invoices, payments, receipts, debitNotes, journalLines, summary: { totalPurchased, totalPaid: effectivePaid, totalReceived, totalDebitNotes, journalNet, outstanding } });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getLedger = getLedger;
