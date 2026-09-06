"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.remove = exports.update = exports.create = exports.getOne = exports.getAll = exports.nextNumber = void 0;
const prisma_1 = __importDefault(require("../lib/prisma"));
const branchFilter_1 = require("../utils/branchFilter");
const getNextNumber = async () => {
    const last = await prisma_1.default.salesQuote.findFirst({ orderBy: { id: 'desc' } });
    const num = last ? parseInt(last.quoteNumber.replace('SQ-', '')) + 1 : 1;
    return `SQ-${String(num).padStart(5, '0')}`;
};
const nextNumber = async (_req, res) => {
    try {
        res.json({ number: await getNextNumber() });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.nextNumber = nextNumber;
const getAll = async (req, res) => {
    try {
        const quotes = await prisma_1.default.salesQuote.findMany({
            where: { ...(0, branchFilter_1.getBranchFilter)(req) },
            include: {
                customer: { select: { name: true, phone: true } },
                items: { include: { item: { select: { name: true, unit: true } } } },
            },
            orderBy: { date: 'desc' },
        });
        res.json(quotes);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getAll = getAll;
const getOne = async (req, res) => {
    try {
        const quote = await prisma_1.default.salesQuote.findUnique({
            where: { id: Number(req.params.id) },
            include: {
                customer: true,
                items: { include: { item: { select: { name: true, unit: true, code: true } } } },
            },
        });
        if (!quote) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        res.json(quote);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getOne = getOne;
const create = async (req, res) => {
    try {
        const { date, expiryDate, customerId, items, tax, discount, notes, status, quoteNumber: customNum } = req.body;
        const quoteNumber = customNum || await getNextNumber();
        const subtotal = items.reduce((sum, i) => sum + Number(i.total), 0);
        const total = subtotal + Number(tax || 0) - Number(discount || 0);
        const quote = await prisma_1.default.salesQuote.create({
            data: {
                quoteNumber,
                date: new Date(date),
                expiryDate: expiryDate ? new Date(expiryDate) : null,
                customerId: Number(customerId),
                status: status || 'Draft',
                subtotal,
                tax: Number(tax || 0),
                discount: Number(discount || 0),
                total,
                notes,
                branchId: (0, branchFilter_1.getCreateBranchId)(req),
                items: {
                    create: items.map((i) => ({
                        itemId: Number(i.itemId),
                        description: i.description || '',
                        quantity: Number(i.quantity),
                        unitPrice: Number(i.unitPrice),
                        discount: Number(i.discount || 0),
                        total: Number(i.total),
                    })),
                },
            },
            include: {
                customer: { select: { name: true } },
                items: { include: { item: { select: { name: true, unit: true } } } },
            },
        });
        res.status(201).json(quote);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.create = create;
const update = async (req, res) => {
    try {
        const { date, expiryDate, customerId, items, tax, discount, notes, status } = req.body;
        const id = Number(req.params.id);
        const subtotal = items.reduce((sum, i) => sum + Number(i.total), 0);
        const total = subtotal + Number(tax || 0) - Number(discount || 0);
        // Delete old items then update
        await prisma_1.default.salesQuoteItem.deleteMany({ where: { quoteId: id } });
        const quote = await prisma_1.default.salesQuote.update({
            where: { id },
            data: {
                date: new Date(date),
                expiryDate: expiryDate ? new Date(expiryDate) : null,
                customerId: Number(customerId),
                status: status || 'Draft',
                subtotal,
                tax: Number(tax || 0),
                discount: Number(discount || 0),
                total,
                notes,
                items: {
                    create: items.map((i) => ({
                        itemId: Number(i.itemId),
                        description: i.description || '',
                        quantity: Number(i.quantity),
                        unitPrice: Number(i.unitPrice),
                        discount: Number(i.discount || 0),
                        total: Number(i.total),
                    })),
                },
            },
            include: {
                customer: { select: { name: true } },
                items: { include: { item: { select: { name: true, unit: true } } } },
            },
        });
        res.json(quote);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.update = update;
const remove = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const quote = await prisma_1.default.salesQuote.findUnique({ where: { id } });
        if (!quote) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        await prisma_1.default.salesQuote.delete({ where: { id } });
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.remove = remove;
