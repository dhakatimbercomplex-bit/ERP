"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.remove = exports.update = exports.create = exports.getAll = void 0;
const prisma_1 = __importDefault(require("../lib/prisma"));
const branchFilter_1 = require("../utils/branchFilter");
const getNextNumber = async () => {
    const last = await prisma_1.default.otherIncome.findFirst({ orderBy: { id: 'desc' } });
    const num = last ? parseInt(last.incomeNumber.replace('INC-', '')) + 1 : 1;
    return `INC-${String(num).padStart(5, '0')}`;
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
        const incomes = await prisma_1.default.otherIncome.findMany({
            where,
            include: { bankAccount: { select: { name: true } } },
            orderBy: { date: 'desc' },
        });
        res.json(incomes);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getAll = getAll;
const create = async (req, res) => {
    try {
        const { date, category, description, amount, bankAccountId, receivedFrom, reference, tenantId } = req.body;
        if (!date || !category || !amount || !bankAccountId) {
            res.status(400).json({ message: 'date, category, amount and bankAccountId are required' });
            return;
        }
        const incomeNumber = await getNextNumber();
        const income = await prisma_1.default.otherIncome.create({
            data: {
                incomeNumber,
                date: new Date(date),
                category,
                description: description || null,
                amount: Number(amount),
                bankAccountId: Number(bankAccountId),
                receivedFrom: receivedFrom || null,
                reference: reference || null,
                tenantId: tenantId ? Number(tenantId) : null,
                branchId: (0, branchFilter_1.getCreateBranchId)(req),
            },
            include: { bankAccount: { select: { name: true } } },
        });
        // Income INCREASES the bank/cash balance
        await prisma_1.default.bankAccount.update({
            where: { id: Number(bankAccountId) },
            data: { currentBalance: { increment: Number(amount) } },
        });
        res.status(201).json(income);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.create = create;
const update = async (req, res) => {
    try {
        const { date, category, description, amount, bankAccountId, receivedFrom, reference, tenantId } = req.body;
        const old = await prisma_1.default.otherIncome.findUnique({ where: { id: Number(req.params.id) } });
        if (!old) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        // Reverse old amount (income had increased the bank, so decrement it back)
        if (old.bankAccountId) {
            await prisma_1.default.bankAccount.update({
                where: { id: old.bankAccountId },
                data: { currentBalance: { decrement: old.amount } },
            });
        }
        const income = await prisma_1.default.otherIncome.update({
            where: { id: Number(req.params.id) },
            data: {
                date: new Date(date),
                category,
                description: description || null,
                amount: Number(amount),
                bankAccountId: Number(bankAccountId),
                receivedFrom: receivedFrom || null,
                reference: reference || null,
                tenantId: tenantId ? Number(tenantId) : null,
            },
            include: { bankAccount: { select: { name: true } } },
        });
        if (bankAccountId) {
            await prisma_1.default.bankAccount.update({
                where: { id: Number(bankAccountId) },
                data: { currentBalance: { increment: Number(amount) } },
            });
        }
        res.json(income);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.update = update;
const remove = async (req, res) => {
    try {
        const old = await prisma_1.default.otherIncome.findUnique({ where: { id: Number(req.params.id) } });
        if (!old) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        await prisma_1.default.otherIncome.delete({ where: { id: Number(req.params.id) } });
        // Income is removed → take the money back out of the bank
        if (old.bankAccountId) {
            await prisma_1.default.bankAccount.update({
                where: { id: old.bankAccountId },
                data: { currentBalance: { decrement: old.amount } },
            });
        }
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.remove = remove;
