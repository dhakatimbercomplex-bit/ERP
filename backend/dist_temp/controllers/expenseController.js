"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.remove = exports.migrateCategories = exports.update = exports.create = exports.getAll = void 0;
const prisma_1 = __importDefault(require("../lib/prisma"));
const branchFilter_1 = require("../utils/branchFilter");
const getNextNumber = async () => {
    const last = await prisma_1.default.expense.findFirst({ orderBy: { id: 'desc' } });
    const num = last ? parseInt(last.expenseNumber.replace('EXP-', '')) + 1 : 1;
    return `EXP-${String(num).padStart(5, '0')}`;
};
const getAll = async (req, res) => {
    try {
        const { category, from, to } = req.query;
        const where = { ...(0, branchFilter_1.getBranchFilter)(req) };
        if (category)
            where.category = category;
        if (from || to) {
            where.date = {};
            if (from)
                where.date.gte = new Date(from);
            if (to)
                where.date.lte = new Date(to);
        }
        const expenses = await prisma_1.default.expense.findMany({
            where,
            include: {
                bankAccount: { select: { name: true } },
                purchaseInvoice: { select: { invoiceNumber: true } },
            },
            orderBy: { date: 'desc' },
        });
        res.json(expenses);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getAll = getAll;
const create = async (req, res) => {
    try {
        const { date, category, description, amount, bankAccountId, paidTo, reference, costCenterId } = req.body;
        if (!date || !category || !amount || !bankAccountId) {
            res.status(400).json({ message: 'date, category, amount and bankAccountId are required' });
            return;
        }
        const expenseNumber = await getNextNumber();
        const expense = await prisma_1.default.expense.create({
            data: {
                expenseNumber,
                date: new Date(date),
                category,
                description: description || null,
                amount: Number(amount),
                bankAccountId: Number(bankAccountId),
                paidTo: paidTo || null,
                reference: reference || null,
                costCenterId: costCenterId ? Number(costCenterId) : null,
                branchId: (0, branchFilter_1.getCreateBranchId)(req),
            },
            include: { bankAccount: { select: { name: true } } },
        });
        await prisma_1.default.bankAccount.update({
            where: { id: Number(bankAccountId) },
            data: { currentBalance: { decrement: Number(amount) } },
        });
        res.status(201).json(expense);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.create = create;
const update = async (req, res) => {
    try {
        const { date, category, description, amount, bankAccountId, paidTo, reference, costCenterId } = req.body;
        if (!date || !category || !amount || !bankAccountId) {
            res.status(400).json({ message: 'date, category, amount and bankAccountId are required' });
            return;
        }
        const old = await prisma_1.default.expense.findUnique({ where: { id: Number(req.params.id) } });
        if (!old) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        // Expenses linked to a purchase invoice are managed there, not here
        if (old.purchaseInvoiceId) {
            res.status(409).json({ message: 'এই খরচটি একটি Purchase Invoice থেকে এসেছে — Purchase Invoice থেকে পরিবর্তন করুন।' });
            return;
        }
        // Reverse old amount first (only if it was paid from a bank account)
        if (old.bankAccountId) {
            await prisma_1.default.bankAccount.update({
                where: { id: old.bankAccountId },
                data: { currentBalance: { increment: old.amount } },
            });
        }
        const expense = await prisma_1.default.expense.update({
            where: { id: Number(req.params.id) },
            data: {
                date: new Date(date),
                category,
                description: description || null,
                amount: Number(amount),
                bankAccountId: Number(bankAccountId),
                paidTo: paidTo || null,
                reference: reference || null,
                costCenterId: costCenterId ? Number(costCenterId) : null,
            },
            include: { bankAccount: { select: { name: true } } },
        });
        // Apply new amount
        if (bankAccountId) {
            await prisma_1.default.bankAccount.update({
                where: { id: Number(bankAccountId) },
                data: { currentBalance: { decrement: Number(amount) } },
            });
        }
        res.json(expense);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.update = update;
const migrateCategories = async (_req, res) => {
    try {
        const merged = 'লেকার ও পলিস মালামাল';
        const [a, b] = await Promise.all([
            prisma_1.default.expense.updateMany({ where: { category: 'পলিস মালামাল' }, data: { category: merged } }),
            prisma_1.default.expense.updateMany({ where: { category: 'লেকার মালামাল' }, data: { category: merged } }),
        ]);
        res.json({ updated: a.count + b.count });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.migrateCategories = migrateCategories;
const remove = async (req, res) => {
    try {
        const old = await prisma_1.default.expense.findUnique({ where: { id: Number(req.params.id) } });
        if (!old) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        // Expenses linked to a purchase invoice are removed by deleting/editing that invoice
        if (old.purchaseInvoiceId) {
            res.status(409).json({ message: 'এই খরচটি একটি Purchase Invoice থেকে এসেছে — Purchase Invoice থেকে মুছুন।' });
            return;
        }
        await prisma_1.default.expense.delete({ where: { id: Number(req.params.id) } });
        // Refund the bank only if this expense was paid from a bank account
        if (old.bankAccountId) {
            await prisma_1.default.bankAccount.update({
                where: { id: old.bankAccountId },
                data: { currentBalance: { increment: old.amount } },
            });
        }
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.remove = remove;
