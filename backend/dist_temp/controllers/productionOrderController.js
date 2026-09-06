"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.remove = exports.update = exports.create = exports.getOne = exports.getAll = void 0;
const branchFilter_1 = require("../utils/branchFilter");
const prisma_1 = __importDefault(require("../lib/prisma"));
const getNextNumber = async () => {
    const last = await prisma_1.default.productionOrder.findFirst({ orderBy: { id: 'desc' } });
    const num = last ? parseInt(last.orderNumber.replace('PO-', '')) + 1 : 1;
    return `PO-${String(num).padStart(5, '0')}`;
};
const getAll = async (req, res) => {
    try {
        const orders = await prisma_1.default.productionOrder.findMany({
            where: { ...(0, branchFilter_1.getBranchFilter)(req) },
            include: {
                customer: { select: { id: true, name: true } },
                inputs: { include: { item: { select: { name: true, unit: true, code: true } } } },
                outputs: { include: { item: { select: { name: true, unit: true, code: true } } } },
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
        const order = await prisma_1.default.productionOrder.findUnique({
            where: { id: Number(req.params.id) },
            include: {
                customer: { select: { id: true, name: true } },
                inputs: { include: { item: { select: { name: true, unit: true, code: true } } } },
                outputs: { include: { item: { select: { name: true, unit: true, code: true } } } },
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
        const { date, completionDate, status, notes, customerId, customerNote, inputs, outputs } = req.body;
        const orderNumber = await getNextNumber();
        const order = await prisma_1.default.$transaction(async (tx) => {
            const o = await tx.productionOrder.create({
                data: {
                    orderNumber,
                    date: new Date(date),
                    completionDate: completionDate ? new Date(completionDate) : null,
                    status: status || 'Draft',
                    notes: notes || null,
                    customerId: customerId ? Number(customerId) : null,
                    customerNote: customerNote || null,
                    branchId: (0, branchFilter_1.getCreateBranchId)(req),
                    inputs: {
                        create: inputs.map((i) => ({
                            itemId: Number(i.itemId),
                            quantity: Number(i.quantity),
                            unitCost: Number(i.unitCost || 0),
                        })),
                    },
                    outputs: {
                        create: outputs.map((o) => ({
                            itemId: Number(o.itemId),
                            quantity: Number(o.quantity),
                            unitCost: Number(o.unitCost || 0),
                        })),
                    },
                },
                include: {
                    customer: { select: { id: true, name: true } },
                    inputs: { include: { item: { select: { name: true, unit: true } } } },
                    outputs: { include: { item: { select: { name: true, unit: true } } } },
                },
            });
            // If created directly as Completed → apply stock immediately
            if (status === 'Completed') {
                for (const i of inputs) {
                    await tx.inventoryItem.update({
                        where: { id: Number(i.itemId) },
                        data: { currentStock: { decrement: Number(i.quantity) } },
                    });
                }
                for (const out of outputs) {
                    await tx.inventoryItem.update({
                        where: { id: Number(out.itemId) },
                        data: { currentStock: { increment: Number(out.quantity) } },
                    });
                }
            }
            return o;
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
        const { date, completionDate, status, notes, customerId, customerNote, inputs, outputs } = req.body;
        const id = Number(req.params.id);
        // Fetch current state to detect status transitions
        const existing = await prisma_1.default.productionOrder.findUnique({
            where: { id },
            include: { inputs: true, outputs: true },
        });
        if (!existing) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        const wasCompleted = existing.status === 'Completed';
        const willComplete = status === 'Completed';
        const order = await prisma_1.default.$transaction(async (tx) => {
            // Reverse stock if it was completed before (we're either re-editing or un-completing)
            if (wasCompleted) {
                for (const i of existing.inputs) {
                    await tx.inventoryItem.update({
                        where: { id: i.itemId },
                        data: { currentStock: { increment: i.quantity } },
                    });
                }
                for (const out of existing.outputs) {
                    await tx.inventoryItem.update({
                        where: { id: out.itemId },
                        data: { currentStock: { decrement: out.quantity } },
                    });
                }
            }
            // Delete old line items
            await tx.productionOrderInput.deleteMany({ where: { orderId: id } });
            await tx.productionOrderOutput.deleteMany({ where: { orderId: id } });
            // Update order
            const updated = await tx.productionOrder.update({
                where: { id },
                data: {
                    date: new Date(date),
                    completionDate: completionDate ? new Date(completionDate) : null,
                    status: status || 'Draft',
                    notes: notes || null,
                    customerId: customerId ? Number(customerId) : null,
                    customerNote: customerNote || null,
                    inputs: {
                        create: inputs.map((i) => ({
                            itemId: Number(i.itemId),
                            quantity: Number(i.quantity),
                            unitCost: Number(i.unitCost || 0),
                        })),
                    },
                    outputs: {
                        create: outputs.map((o) => ({
                            itemId: Number(o.itemId),
                            quantity: Number(o.quantity),
                            unitCost: Number(o.unitCost || 0),
                        })),
                    },
                },
                include: {
                    customer: { select: { id: true, name: true } },
                    inputs: { include: { item: { select: { name: true, unit: true } } } },
                    outputs: { include: { item: { select: { name: true, unit: true } } } },
                },
            });
            // Apply stock if the new status is Completed
            if (willComplete) {
                for (const i of inputs) {
                    await tx.inventoryItem.update({
                        where: { id: Number(i.itemId) },
                        data: { currentStock: { decrement: Number(i.quantity) } },
                    });
                }
                for (const out of outputs) {
                    await tx.inventoryItem.update({
                        where: { id: Number(out.itemId) },
                        data: { currentStock: { increment: Number(out.quantity) } },
                    });
                }
            }
            return updated;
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
        const order = await prisma_1.default.productionOrder.findUnique({
            where: { id },
            include: { inputs: true, outputs: true },
        });
        if (!order) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        await prisma_1.default.$transaction(async (tx) => {
            // Reverse stock if it was completed
            if (order.status === 'Completed') {
                for (const i of order.inputs) {
                    await tx.inventoryItem.update({
                        where: { id: i.itemId },
                        data: { currentStock: { increment: i.quantity } },
                    });
                }
                for (const out of order.outputs) {
                    await tx.inventoryItem.update({
                        where: { id: out.itemId },
                        data: { currentStock: { decrement: out.quantity } },
                    });
                }
            }
            await tx.productionOrder.delete({ where: { id } });
        });
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.remove = remove;
