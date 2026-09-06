"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.remove = exports.create = exports.getAll = void 0;
const prisma_1 = __importDefault(require("../lib/prisma"));
const branchFilter_1 = require("../utils/branchFilter");
const getNextNumber = async () => {
    const last = await prisma_1.default.interAccountTransfer.findFirst({ orderBy: { id: 'desc' } });
    const num = last ? parseInt(last.transferNumber.replace('TRF-', '')) + 1 : 1;
    return `TRF-${String(num).padStart(5, '0')}`;
};
const getAll = async (req, res) => {
    try {
        const transfers = await prisma_1.default.interAccountTransfer.findMany({
            where: { ...(0, branchFilter_1.getBranchFilter)(req) },
            include: { fromAccount: { select: { name: true } }, toAccount: { select: { name: true } } },
            orderBy: { date: 'desc' }
        });
        res.json(transfers);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getAll = getAll;
const create = async (req, res) => {
    try {
        const { date, fromAccountId, toAccountId, amount, description } = req.body;
        if (fromAccountId === toAccountId) {
            res.status(400).json({ message: 'Cannot transfer to same account' });
            return;
        }
        const transferNumber = await getNextNumber();
        const transfer = await prisma_1.default.$transaction(async (tx) => {
            const t = await tx.interAccountTransfer.create({
                data: {
                    transferNumber,
                    date: new Date(date),
                    fromAccountId: Number(fromAccountId),
                    toAccountId: Number(toAccountId),
                    amount: Number(amount),
                    description,
                    branchId: (0, branchFilter_1.getCreateBranchId)(req),
                }
            });
            await tx.bankAccount.update({ where: { id: Number(fromAccountId) }, data: { currentBalance: { decrement: Number(amount) } } });
            await tx.bankAccount.update({ where: { id: Number(toAccountId) }, data: { currentBalance: { increment: Number(amount) } } });
            return t;
        });
        res.status(201).json(transfer);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.create = create;
const remove = async (req, res) => {
    try {
        const old = await prisma_1.default.interAccountTransfer.findUnique({ where: { id: Number(req.params.id) } });
        if (!old) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        await prisma_1.default.$transaction(async (tx) => {
            await tx.interAccountTransfer.delete({ where: { id: Number(req.params.id) } });
            await tx.bankAccount.update({ where: { id: old.fromAccountId }, data: { currentBalance: { increment: old.amount } } });
            await tx.bankAccount.update({ where: { id: old.toAccountId }, data: { currentBalance: { decrement: old.amount } } });
        });
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.remove = remove;
