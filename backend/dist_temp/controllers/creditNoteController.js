"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.remove = exports.update = exports.create = exports.getOne = exports.getAll = void 0;
const branchFilter_1 = require("../utils/branchFilter");
const prisma_1 = __importDefault(require("../lib/prisma"));
const getNextNumber = async () => {
    const last = await prisma_1.default.creditNote.findFirst({ orderBy: { id: 'desc' } });
    const num = last ? parseInt(last.creditNumber.replace('CN-', '')) + 1 : 1;
    return `CN-${String(num).padStart(5, '0')}`;
};
const getAll = async (req, res) => {
    try {
        const notes = await prisma_1.default.creditNote.findMany({
            where: { ...(0, branchFilter_1.getBranchFilter)(req) },
            include: {
                customer: { select: { name: true, phone: true } },
                invoice: { select: { invoiceNumber: true } },
                items: { include: { item: { select: { name: true, unit: true } } } },
            },
            orderBy: { date: 'desc' },
        });
        res.json(notes);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getAll = getAll;
const getOne = async (req, res) => {
    try {
        const note = await prisma_1.default.creditNote.findUnique({
            where: { id: Number(req.params.id) },
            include: {
                customer: true,
                invoice: { select: { invoiceNumber: true } },
                items: { include: { item: { select: { name: true, unit: true, code: true } } } },
            },
        });
        if (!note) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        res.json(note);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getOne = getOne;
const create = async (req, res) => {
    try {
        const { date, customerId, invoiceId, items, tax, discount, notes, status, reason } = req.body;
        const creditNumber = await getNextNumber();
        const subtotal = items.reduce((sum, i) => sum + Number(i.total), 0);
        const total = subtotal + Number(tax || 0) - Number(discount || 0);
        const creditNote = await prisma_1.default.$transaction(async (tx) => {
            const cn = await tx.creditNote.create({
                data: {
                    creditNumber,
                    date: new Date(date),
                    customerId: Number(customerId),
                    invoiceId: invoiceId ? Number(invoiceId) : null,
                    status: status || 'Draft',
                    reason: reason || '',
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
                include: { items: true },
            });
            // Customer returning goods: INCREMENT stock
            for (const item of items) {
                await tx.inventoryItem.update({
                    where: { id: Number(item.itemId) },
                    data: { currentStock: { increment: Number(item.quantity) } },
                });
            }
            return cn;
        });
        res.status(201).json(creditNote);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.create = create;
const update = async (req, res) => {
    try {
        const { date, customerId, invoiceId, items, tax, discount, notes, status, reason } = req.body;
        const id = Number(req.params.id);
        const oldNote = await prisma_1.default.creditNote.findUnique({
            where: { id },
            include: { items: true },
        });
        if (!oldNote) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        const subtotal = items.reduce((sum, i) => sum + Number(i.total), 0);
        const total = subtotal + Number(tax || 0) - Number(discount || 0);
        const creditNote = await prisma_1.default.$transaction(async (tx) => {
            // Reverse old stock increment (decrement back)
            for (const oldItem of oldNote.items) {
                await tx.inventoryItem.update({
                    where: { id: oldItem.itemId },
                    data: { currentStock: { decrement: oldItem.quantity } },
                });
            }
            // Delete old items
            await tx.creditNoteItem.deleteMany({ where: { creditNoteId: id } });
            // Update note
            const cn = await tx.creditNote.update({
                where: { id },
                data: {
                    date: new Date(date),
                    customerId: Number(customerId),
                    invoiceId: invoiceId ? Number(invoiceId) : null,
                    status: status || 'Draft',
                    reason: reason || '',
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
                include: { items: true },
            });
            // Apply new stock increment
            for (const item of items) {
                await tx.inventoryItem.update({
                    where: { id: Number(item.itemId) },
                    data: { currentStock: { increment: Number(item.quantity) } },
                });
            }
            return cn;
        });
        res.json(creditNote);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.update = update;
const remove = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const note = await prisma_1.default.creditNote.findUnique({
            where: { id }, include: { items: true },
        });
        if (!note) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        await prisma_1.default.$transaction(async (tx) => {
            // Reverse stock: customer had returned goods (increment), so on delete decrement
            for (const item of note.items) {
                await tx.inventoryItem.update({
                    where: { id: item.itemId },
                    data: { currentStock: { decrement: item.quantity } },
                });
            }
            await tx.creditNote.delete({ where: { id } });
        });
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.remove = remove;
