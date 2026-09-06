"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getLedger = exports.remove = exports.update = exports.create = exports.getOne = exports.getAll = void 0;
const prisma_1 = __importDefault(require("../lib/prisma"));
const branchFilter_1 = require("../utils/branchFilter");
const getNextCode = async () => {
    const last = await prisma_1.default.customer.findFirst({ orderBy: { id: 'desc' } });
    const num = last ? parseInt(last.code.replace('CUS-', '')) + 1 : 1;
    return `CUS-${String(num).padStart(4, '0')}`;
};
const getAll = async (req, res) => {
    try {
        // ?allBranches=1 -> used by form dropdowns so cross-branch customers appear
        const allBranches = req.query.allBranches === "1";
        const customers = await prisma_1.default.customer.findMany({
            where: allBranches ? {} : { ...(0, branchFilter_1.getBranchFilter)(req) },
            orderBy: { name: 'asc' },
        });
        // Calculate outstanding for each customer
        const result = await Promise.all(customers.map(async (c) => {
            const [invoices, invoicePaid, unmatchedReceipts, payments, creditNotes, journalLines] = await Promise.all([
                prisma_1.default.salesInvoice.aggregate({
                    where: { customerId: c.id, status: { not: 'CANCELLED' } },
                    _sum: { total: true },
                }),
                // amountPaid on invoices covers both "payment nin" and Receipt-linked payments
                prisma_1.default.salesInvoice.aggregate({
                    where: { customerId: c.id, status: { not: 'CANCELLED' } },
                    _sum: { amountPaid: true },
                }),
                // Receipts NOT linked to an invoice (standalone customer payments)
                prisma_1.default.receipt.aggregate({
                    where: { customerId: c.id, salesInvoiceId: null },
                    _sum: { amount: true },
                }),
                // Money paid TO this customer (refund) — reduces their receivable
                prisma_1.default.payment.aggregate({
                    where: { customerId: c.id },
                    _sum: { amount: true },
                }),
                prisma_1.default.creditNote.aggregate({
                    where: { customerId: c.id, status: 'Approved' },
                    _sum: { total: true },
                }),
                prisma_1.default.journalLine.aggregate({
                    where: { customerId: c.id, journal: { isPosted: true } },
                    _sum: { debit: true, credit: true },
                }),
            ]);
            const totalInvoiced = invoices._sum.total ?? 0;
            // invoice.amountPaid captures both "payment nin" and receipt-linked payments;
            // add standalone receipts (no invoice link) to avoid double-counting
            const effectivePaid = (invoicePaid._sum.amountPaid ?? 0) + (unmatchedReceipts._sum.amount ?? 0);
            const totalPaidOut = payments._sum.amount ?? 0;
            const totalCreditNotes = creditNotes._sum.total ?? 0;
            // AR is an asset: debit increases outstanding, credit decreases it
            const journalDebit = journalLines._sum.debit ?? 0;
            const journalCredit = journalLines._sum.credit ?? 0;
            // Money paid TO a customer (we funded them) INCREASES what they owe us
            const outstanding = c.openingBalance + totalInvoiced - effectivePaid + totalPaidOut - totalCreditNotes + journalDebit - journalCredit;
            return { ...c, outstanding };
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
        const customer = await prisma_1.default.customer.findUnique({ where: { id: Number(req.params.id) } });
        if (!customer) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        res.json(customer);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getOne = getOne;
const create = async (req, res) => {
    try {
        const { name, email, phone, address, creditLimit, openingBalance } = req.body;
        const code = await getNextCode();
        const customer = await prisma_1.default.customer.create({
            data: { code, name, email, phone, address, creditLimit: Number(creditLimit) || 0, openingBalance: Number(openingBalance) || 0, branchId: (0, branchFilter_1.getCreateBranchId)(req) }
        });
        res.status(201).json(customer);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.create = create;
const update = async (req, res) => {
    try {
        const { name, email, phone, address, creditLimit, openingBalance, isActive } = req.body;
        const customer = await prisma_1.default.customer.update({
            where: { id: Number(req.params.id) },
            data: { name, email, phone, address, creditLimit: Number(creditLimit), openingBalance: Number(openingBalance), isActive }
        });
        res.json(customer);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.update = update;
const remove = async (req, res) => {
    try {
        await prisma_1.default.customer.delete({ where: { id: Number(req.params.id) } });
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
        const customer = await prisma_1.default.customer.findUnique({ where: { id } });
        if (!customer) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        const [invoices, receipts, payments, creditNotes, journalLines] = await Promise.all([
            prisma_1.default.salesInvoice.findMany({
                where: { customerId: id },
                orderBy: { date: 'desc' },
                select: { id: true, invoiceNumber: true, date: true, total: true, amountPaid: true, status: true, dueDate: true }
            }),
            prisma_1.default.receipt.findMany({
                where: { customerId: id },
                orderBy: { date: 'desc' },
                select: { id: true, receiptNumber: true, date: true, amount: true, description: true, reference: true, salesInvoiceId: true }
            }),
            // Money paid TO this customer (refund) — reduces their receivable
            prisma_1.default.payment.findMany({
                where: { customerId: id },
                orderBy: { date: 'desc' },
                select: { id: true, paymentNumber: true, date: true, amount: true, description: true, reference: true }
            }),
            prisma_1.default.creditNote.findMany({
                where: { customerId: id },
                orderBy: { date: 'desc' },
                select: { id: true, creditNumber: true, date: true, total: true, status: true, reason: true }
            }),
            prisma_1.default.journalLine.findMany({
                where: { customerId: id, journal: { isPosted: true } },
                orderBy: { journal: { date: 'desc' } },
                select: {
                    id: true, debit: true, credit: true, description: true,
                    journal: { select: { id: true, entryNumber: true, date: true, description: true } },
                    account: { select: { code: true, name: true } },
                },
            }),
        ]);
        const totalInvoiced = invoices.reduce((s, i) => s + i.total, 0);
        // amountPaid on invoices captures both "payment nin" and receipt-linked payments;
        // add standalone receipts (no invoice link) to avoid double-counting
        const invoicePaidTotal = invoices.reduce((s, i) => s + i.amountPaid, 0);
        const unmatchedReceiptsTotal = receipts.filter(r => !r.salesInvoiceId).reduce((s, r) => s + r.amount, 0);
        const effectivePaid = invoicePaidTotal + unmatchedReceiptsTotal;
        const totalPaidOut = payments.reduce((s, p) => s + p.amount, 0);
        const totalCreditNotes = creditNotes.filter(c => c.status === 'Approved').reduce((s, c) => s + c.total, 0);
        // AR is an asset: debit increases outstanding, credit decreases it
        const journalDebit = journalLines.reduce((s, l) => s + l.debit, 0);
        const journalCredit = journalLines.reduce((s, l) => s + l.credit, 0);
        const journalNet = journalDebit - journalCredit;
        // Money paid TO a customer (we funded them) INCREASES what they owe us
        const outstanding = customer.openingBalance + totalInvoiced - effectivePaid + totalPaidOut - totalCreditNotes + journalNet;
        res.json({ customer, invoices, receipts, payments, creditNotes, journalLines, summary: { totalInvoiced, totalReceived: effectivePaid, totalPaidOut, totalCreditNotes, journalNet, outstanding } });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getLedger = getLedger;
