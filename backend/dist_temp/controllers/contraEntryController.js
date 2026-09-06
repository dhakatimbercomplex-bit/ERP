"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteContraEntry = exports.createContraEntry = exports.getContraEntries = void 0;
const prisma_1 = __importDefault(require("../lib/prisma"));
const branchFilter_1 = require("../utils/branchFilter");
const getNextNumber = async () => {
    const last = await prisma_1.default.contraEntry.findFirst({ orderBy: { id: 'desc' } });
    const num = last ? parseInt(last.contraNumber.replace('CONTRA-', '')) + 1 : 1;
    return `CONTRA-${String(num).padStart(5, '0')}`;
};
const getContraEntries = async (req, res) => {
    try {
        const entries = await prisma_1.default.contraEntry.findMany({
            where: (0, branchFilter_1.getBranchFilter)(req),
            include: {
                customer: { select: { id: true, name: true, code: true } },
                supplier: { select: { id: true, name: true, code: true } },
            },
            orderBy: { date: 'desc' },
        });
        res.json(entries);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getContraEntries = getContraEntries;
const createContraEntry = async (req, res) => {
    try {
        const { customerId, supplierId, amount, date, description } = req.body;
        if (!customerId || !supplierId || !amount) {
            res.status(400).json({ message: 'customerId, supplierId, amount required' });
            return;
        }
        const contraNumber = await getNextNumber();
        const entry = await prisma_1.default.contraEntry.create({
            data: {
                contraNumber,
                date: new Date(date || Date.now()),
                customerId: Number(customerId),
                supplierId: Number(supplierId),
                amount: Number(amount),
                description: description || '',
                branchId: (0, branchFilter_1.getCreateBranchId)(req),
            },
            include: {
                customer: { select: { name: true } },
                supplier: { select: { name: true } },
            },
        });
        res.status(201).json(entry);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.createContraEntry = createContraEntry;
const deleteContraEntry = async (req, res) => {
    try {
        const id = Number(req.params.id);
        await prisma_1.default.contraEntry.delete({ where: { id } });
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.deleteContraEntry = deleteContraEntry;
