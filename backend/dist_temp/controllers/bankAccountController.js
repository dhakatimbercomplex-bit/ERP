"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.remove = exports.update = exports.create = exports.getOne = exports.getAll = void 0;
const prisma_1 = __importDefault(require("../lib/prisma"));
const branchFilter_1 = require("../utils/branchFilter");
const getAll = async (req, res) => {
    try {
        const queryBranchId = req.query.branchId ? Number(req.query.branchId) : null;
        const where = queryBranchId ? { branchId: queryBranchId } : { ...(0, branchFilter_1.getBranchFilter)(req) };
        const accounts = await prisma_1.default.bankAccount.findMany({ where, orderBy: { createdAt: 'asc' } });
        res.json(accounts);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getAll = getAll;
const getOne = async (req, res) => {
    try {
        const account = await prisma_1.default.bankAccount.findUnique({ where: { id: Number(req.params.id) } });
        if (!account) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        res.json(account);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getOne = getOne;
const create = async (req, res) => {
    try {
        const { name, accountNumber, bankName, branchName, type, openingBalance, currency } = req.body;
        const account = await prisma_1.default.bankAccount.create({
            data: {
                name, accountNumber, bankName, branchName,
                type: type || 'Bank',
                openingBalance: Number(openingBalance) || 0,
                currentBalance: Number(openingBalance) || 0,
                currency: currency || 'BDT',
                branchId: (0, branchFilter_1.getCreateBranchId)(req),
            }
        });
        res.status(201).json(account);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.create = create;
const update = async (req, res) => {
    try {
        const { name, accountNumber, bankName, branchName, type, currency, isActive, openingBalance } = req.body;
        const id = Number(req.params.id);
        // Base update (name, type, etc.)
        const updateData = { name, accountNumber, bankName, branchName, type, currency, isActive };
        // If openingBalance is provided — recalculate currentBalance
        if (openingBalance !== undefined) {
            const newOpening = Number(openingBalance);
            updateData.openingBalance = newOpening;
            // Sum all transactions for this account
            const [receipts, payments, expenses, trIn, trOut] = await Promise.all([
                prisma_1.default.receipt.aggregate({ where: { bankAccountId: id }, _sum: { amount: true } }),
                prisma_1.default.payment.aggregate({ where: { bankAccountId: id }, _sum: { amount: true } }),
                prisma_1.default.expense.aggregate({ where: { bankAccountId: id }, _sum: { amount: true } }),
                prisma_1.default.interAccountTransfer.aggregate({ where: { toAccountId: id }, _sum: { amount: true } }),
                prisma_1.default.interAccountTransfer.aggregate({ where: { fromAccountId: id }, _sum: { amount: true } }),
            ]);
            const recalculated = newOpening
                + (receipts._sum.amount ?? 0)
                - (payments._sum.amount ?? 0)
                - (expenses._sum.amount ?? 0)
                + (trIn._sum.amount ?? 0)
                - (trOut._sum.amount ?? 0);
            updateData.currentBalance = recalculated;
        }
        const account = await prisma_1.default.bankAccount.update({
            where: { id },
            data: updateData,
        });
        res.json(account);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.update = update;
const remove = async (req, res) => {
    try {
        await prisma_1.default.bankAccount.delete({ where: { id: Number(req.params.id) } });
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.remove = remove;
