"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.remove = exports.update = exports.create = exports.getOne = exports.getAll = void 0;
const branchFilter_1 = require("../utils/branchFilter");
const prisma_1 = __importDefault(require("../lib/prisma"));
const getNextNumber = async () => {
    const last = await prisma_1.default.inventoryTransfer.findFirst({ orderBy: { id: 'desc' } });
    const num = last ? parseInt(last.transferNumber.replace('IT-', '')) + 1 : 1;
    return `IT-${String(num).padStart(5, '0')}`;
};
const getAll = async (req, res) => {
    try {
        const transfers = await prisma_1.default.inventoryTransfer.findMany({
            where: { ...(0, branchFilter_1.getBranchFilter)(req) },
            include: {
                items: {
                    include: { item: { select: { name: true, unit: true, code: true } } },
                },
            },
            orderBy: { date: 'desc' },
        });
        res.json(transfers);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getAll = getAll;
const getOne = async (req, res) => {
    try {
        const transfer = await prisma_1.default.inventoryTransfer.findUnique({
            where: { id: Number(req.params.id) },
            include: {
                items: {
                    include: { item: { select: { name: true, unit: true, code: true } } },
                },
            },
        });
        if (!transfer) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        res.json(transfer);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getOne = getOne;
const create = async (req, res) => {
    try {
        const { date, fromLocation, toLocation, notes, items } = req.body;
        const transferNumber = await getNextNumber();
        const transfer = await prisma_1.default.inventoryTransfer.create({
            data: {
                transferNumber,
                date: new Date(date),
                fromLocation: fromLocation.trim(),
                toLocation: toLocation.trim(),
                notes: notes || null,
                branchId: (0, branchFilter_1.getCreateBranchId)(req),
                items: {
                    create: items.map((i) => ({
                        itemId: Number(i.itemId),
                        quantity: Number(i.quantity),
                    })),
                },
            },
            include: {
                items: { include: { item: { select: { name: true, unit: true } } } },
            },
        });
        res.status(201).json(transfer);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.create = create;
const update = async (req, res) => {
    try {
        const { date, fromLocation, toLocation, notes, items } = req.body;
        const id = Number(req.params.id);
        await prisma_1.default.inventoryTransferItem.deleteMany({ where: { transferId: id } });
        const transfer = await prisma_1.default.inventoryTransfer.update({
            where: { id },
            data: {
                date: new Date(date),
                fromLocation: fromLocation.trim(),
                toLocation: toLocation.trim(),
                notes: notes || null,
                items: {
                    create: items.map((i) => ({
                        itemId: Number(i.itemId),
                        quantity: Number(i.quantity),
                    })),
                },
            },
            include: {
                items: { include: { item: { select: { name: true, unit: true } } } },
            },
        });
        res.json(transfer);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.update = update;
const remove = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const transfer = await prisma_1.default.inventoryTransfer.findUnique({ where: { id } });
        if (!transfer) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        await prisma_1.default.inventoryTransfer.delete({ where: { id } });
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.remove = remove;
