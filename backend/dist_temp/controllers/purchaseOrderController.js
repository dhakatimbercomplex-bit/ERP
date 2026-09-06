"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.remove = exports.update = exports.create = exports.getOne = exports.getAll = void 0;
const branchFilter_1 = require("../utils/branchFilter");
const prisma_1 = __importDefault(require("../lib/prisma"));
const getNextNumber = async () => {
    const last = await prisma_1.default.purchaseOrder.findFirst({ orderBy: { id: 'desc' } });
    const num = last ? parseInt(last.orderNumber.replace('PO-', '')) + 1 : 1;
    return `PO-${String(num).padStart(5, '0')}`;
};
const getAll = async (req, res) => {
    try {
        const orders = await prisma_1.default.purchaseOrder.findMany({
            where: { ...(0, branchFilter_1.getBranchFilter)(req) },
            include: {
                supplier: { select: { name: true, phone: true } },
                items: { include: { item: { select: { name: true, unit: true } } } },
            },
            orderBy: { date: 'desc' },
        });
        res.json(orders);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getAll = getAll;
const getOne = async (req, res) => {
    try {
        const order = await prisma_1.default.purchaseOrder.findUnique({
            where: { id: Number(req.params.id) },
            include: {
                supplier: true,
                items: { include: { item: { select: { name: true, unit: true, code: true } } } },
            },
        });
        if (!order) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        res.json(order);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getOne = getOne;
const create = async (req, res) => {
    try {
        const { date, expectedDate, supplierId, items, tax, discount, notes, status } = req.body;
        const orderNumber = await getNextNumber();
        const subtotal = items.reduce((sum, i) => sum + Number(i.total), 0);
        const total = subtotal + Number(tax || 0) - Number(discount || 0);
        const order = await prisma_1.default.purchaseOrder.create({
            data: {
                orderNumber,
                date: new Date(date),
                expectedDate: expectedDate ? new Date(expectedDate) : null,
                supplierId: Number(supplierId),
                status: status || 'DRAFT',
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
        res.status(201).json(order);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.create = create;
const update = async (req, res) => {
    try {
        const { date, expectedDate, supplierId, items, tax, discount, notes, status } = req.body;
        const id = Number(req.params.id);
        const existing = await prisma_1.default.purchaseOrder.findUnique({ where: { id } });
        if (!existing) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        const subtotal = items.reduce((sum, i) => sum + Number(i.total), 0);
        const total = subtotal + Number(tax || 0) - Number(discount || 0);
        // Delete old items then recreate
        await prisma_1.default.purchaseOrderItem.deleteMany({ where: { orderId: id } });
        const order = await prisma_1.default.purchaseOrder.update({
            where: { id },
            data: {
                date: new Date(date),
                expectedDate: expectedDate ? new Date(expectedDate) : null,
                supplierId: Number(supplierId),
                status: status || 'DRAFT',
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
        res.json(order);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.update = update;
const remove = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const order = await prisma_1.default.purchaseOrder.findUnique({ where: { id } });
        if (!order) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        await prisma_1.default.purchaseOrder.delete({ where: { id } });
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.remove = remove;
