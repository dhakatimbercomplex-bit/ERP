"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getWip = exports.remove = exports.update = exports.create = exports.getOne = exports.getAll = exports.nextNumber = void 0;
const prisma_1 = __importDefault(require("../lib/prisma"));
const branchFilter_1 = require("../utils/branchFilter");
const getNextNumber = async () => {
    const all = await prisma_1.default.salesOrder.findMany({ select: { orderNumber: true } });
    const maxNum = all.reduce((m, o) => {
        const n = parseInt(o.orderNumber.replace(/^S[IO]-0*/i, '').replace(/^0+/, '') || '0');
        return isNaN(n) ? m : Math.max(m, n);
    }, 0);
    const next = maxNum + 1;
    return `SI-${String(next).padStart(5, '0')}`;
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
// 4th number (height) → feet
const getHeightFeet = (inches) => {
    if (inches <= 84)
        return 7;
    if (inches <= 90)
        return 7.5;
    if (inches <= 96)
        return 8;
    if (inches <= 102)
        return 8.5;
    return 9;
};
// 3rd number (door width) → feet
const getWidthFeet = (inches) => {
    if (inches <= 18)
        return 1.5;
    if (inches <= 24)
        return 2;
    if (inches <= 30)
        return 2.5;
    if (inches <= 36)
        return 3;
    if (inches <= 42)
        return 3.5;
    if (inches <= 48)
        return 4;
    if (inches <= 54)
        return 4.5;
    if (inches <= 60)
        return 5;
    if (inches <= 66)
        return 5.5;
    return 6;
};
// Door frame CFT = a × b × (widthFt + 2 × heightFt) / 144
const calcDoorFrameCft = (a, b, c, d) => (a * b * (getWidthFeet(c) + 2 * getHeightFeet(d))) / 144;
// Helper: create WIP entries and deduct stock for CONFIRMED orders
const createWipForOrder = async (client, orderId, items) => {
    const tx = client;
    for (const item of items) {
        if (!item.itemId)
            continue;
        const desc = (item.description || '').toLowerCase();
        const isCatDoor = desc.includes('cat door') || desc.includes('catdoor');
        const qty = Number(item.quantity || 1);
        const mainCft = isCatDoor ? 0 : Number(item.cft || 0) * qty;
        // Cat door: cft = offsize (same field), others: use stored offsize
        const offsizeCft = isCatDoor
            ? Number(item.cft || 0) * qty
            : Number(item.offsize || 0) * qty;
        // Deduct main wood from currentStock (CFT-based: door_frame / door_shutter / manual / cat door)
        if (mainCft > 0) {
            await tx.inventoryItem.update({
                where: { id: Number(item.itemId) },
                data: { currentStock: { decrement: mainCft } },
            });
            await tx.wipItem.create({
                data: {
                    salesOrderId: orderId,
                    orderItemId: item.id,
                    itemId: Number(item.itemId),
                    quantity: mainCft,
                    description: item.description || '',
                },
            });
        }
        // Deduct offsize wood from offsizeStock
        if (offsizeCft > 0) {
            await tx.inventoryItem.update({
                where: { id: Number(item.itemId) },
                data: { offsizeStock: { decrement: offsizeCft } },
            });
            await tx.wipItem.create({
                data: {
                    salesOrderId: orderId,
                    orderItemId: item.id,
                    itemId: Number(item.itemId),
                    quantity: offsizeCft,
                    description: '[OFFSIZE] ' + (item.description || ''),
                },
            });
        }
    }
};
// Helper: remove WIP entries and restore stock
const removeWipForOrder = async (client, orderId) => {
    const tx = client;
    const wipItems = await tx.wipItem.findMany({ where: { salesOrderId: orderId } });
    for (const wip of wipItems) {
        const isOffsize = (wip.description || '').startsWith('[OFFSIZE]');
        await tx.inventoryItem.update({
            where: { id: wip.itemId },
            data: isOffsize
                ? { offsizeStock: { increment: wip.quantity } }
                : { currentStock: { increment: wip.quantity } },
        });
    }
    await tx.wipItem.deleteMany({ where: { salesOrderId: orderId } });
};
const getAll = async (req, res) => {
    try {
        const orders = await prisma_1.default.salesOrder.findMany({
            where: { ...(0, branchFilter_1.getBranchFilter)(req) },
            include: {
                customer: { select: { name: true, phone: true } },
                items: { include: { item: { select: { name: true, unit: true, costPrice: true } } } },
                invoices: { select: { invoiceNumber: true, id: true, total: true, amountPaid: true, status: true } },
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
        const order = await prisma_1.default.salesOrder.findUnique({
            where: { id: Number(req.params.id) },
            include: {
                customer: true,
                items: { include: { item: { select: { name: true, unit: true, code: true } } } },
                invoices: { select: { invoiceNumber: true, id: true } },
                wipItems: { include: { item: { select: { name: true, unit: true } } } },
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
        const { date, customerId, items, tax, discount, notes, status, quoteRef, orderNumber: customNum } = req.body;
        const orderNumber = customNum || await getNextNumber();
        const newStatus = status || 'DRAFT';
        const subtotal = items.reduce((sum, i) => sum + Number(i.total), 0);
        const total = subtotal + Number(tax || 0) - Number(discount || 0);
        const order = await prisma_1.default.$transaction(async (tx) => {
            const created = await tx.salesOrder.create({
                data: {
                    orderNumber,
                    date: new Date(date),
                    customerId: Number(customerId),
                    status: newStatus,
                    subtotal,
                    tax: Number(tax || 0),
                    discount: Number(discount || 0),
                    total,
                    notes,
                    quoteRef: quoteRef || null,
                    branchId: (0, branchFilter_1.getCreateBranchId)(req),
                    items: {
                        create: items.map((i) => {
                            const sizeType = i.sizeType || null;
                            let cft = null;
                            let totalCft = null;
                            if (sizeType === 'door_frame' && i.sizeA && i.sizeB && i.sizeC && i.sizeD) {
                                cft = calcDoorFrameCft(Number(i.sizeA), Number(i.sizeB), Number(i.sizeC), Number(i.sizeD));
                                totalCft = cft * Number(i.quantity || 1);
                            }
                            else if ((sizeType === 'door_shutter' || sizeType === 'manual' || sizeType === 'direct') && i.cft) {
                                // 'direct' = user entered CFT directly in the calcSize field
                                cft = Number(i.cft);
                                totalCft = cft * Number(i.quantity || 1);
                            }
                            return {
                                itemId: i.isService ? null : (i.itemId ? Number(i.itemId) : null),
                                isService: !!i.isService,
                                description: i.description || '',
                                quantity: Number(i.quantity),
                                unitPrice: Number(i.unitPrice),
                                discount: Number(i.discount || 0),
                                total: Number(i.total),
                                sizeDisplay: i.sizeDisplay || null,
                                sizeType,
                                sizeA: i.sizeA ? Number(i.sizeA) : null,
                                sizeB: i.sizeB ? Number(i.sizeB) : null,
                                sizeC: i.sizeC ? Number(i.sizeC) : null,
                                sizeD: i.sizeD ? Number(i.sizeD) : null,
                                cft,
                                offsize: i.offsize ? Number(i.offsize) : null,
                                totalCft,
                            };
                        }),
                    },
                },
                include: {
                    customer: { select: { name: true } },
                    items: { include: { item: { select: { name: true, unit: true } } } },
                },
            });
            return created;
        });
        // If CONFIRMED or DELIVERED, create WIP/deduct stock (non-blocking)
        const createStatus = status || 'DRAFT';
        if (createStatus === 'CONFIRMED' || createStatus === 'DELIVERED') {
            try {
                const createdItems = await prisma_1.default.salesOrderItem.findMany({ where: { orderId: order.id } });
                await createWipForOrder(prisma_1.default, order.id, createdItems);
            }
            catch (wipErr) {
                console.error('WIP creation error (non-fatal):', wipErr?.message);
            }
        }
        res.status(201).json(order);
    }
    catch (error) {
        console.error('CREATE ORDER ERROR:', error?.message, error?.code);
        res.status(500).json({ message: error?.message || 'Server error', error });
    }
};
exports.create = create;
const update = async (req, res) => {
    try {
        const { date, customerId, items, tax, discount, notes, status } = req.body;
        const id = Number(req.params.id);
        const newStatus = status || 'DRAFT';
        const oldOrder = await prisma_1.default.salesOrder.findUnique({ where: { id } });
        if (!oldOrder) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        const oldStatus = oldOrder.status;
        const subtotal = items.reduce((sum, i) => sum + Number(i.total), 0);
        const total = subtotal + Number(tax || 0) - Number(discount || 0);
        // If old status was CONFIRMED or DELIVERED, remove old WIP and restore stock first
        if (oldStatus === 'CONFIRMED' || oldStatus === 'DELIVERED') {
            try {
                await removeWipForOrder(prisma_1.default, id);
            }
            catch { }
        }
        const order = await prisma_1.default.$transaction(async (tx) => {
            await tx.salesOrderItem.deleteMany({ where: { orderId: id } });
            const updated = await tx.salesOrder.update({
                where: { id },
                data: {
                    date: new Date(date),
                    customerId: Number(customerId),
                    status: newStatus,
                    subtotal,
                    tax: Number(tax || 0),
                    discount: Number(discount || 0),
                    total,
                    notes,
                    items: {
                        create: items.map((i) => {
                            const sizeType = i.sizeType || null;
                            let cft = null;
                            let totalCft = null;
                            if (sizeType === 'door_frame' && i.sizeA && i.sizeB && i.sizeC && i.sizeD) {
                                cft = calcDoorFrameCft(Number(i.sizeA), Number(i.sizeB), Number(i.sizeC), Number(i.sizeD));
                                totalCft = cft * Number(i.quantity || 1);
                            }
                            else if ((sizeType === 'door_shutter' || sizeType === 'manual' || sizeType === 'direct') && i.cft) {
                                // 'direct' = user entered CFT directly in the calcSize field
                                cft = Number(i.cft);
                                totalCft = cft * Number(i.quantity || 1);
                            }
                            return {
                                itemId: i.isService ? null : (i.itemId ? Number(i.itemId) : null),
                                isService: !!i.isService,
                                description: i.description || '',
                                quantity: Number(i.quantity),
                                unitPrice: Number(i.unitPrice),
                                discount: Number(i.discount || 0),
                                total: Number(i.total),
                                sizeDisplay: i.sizeDisplay || null,
                                sizeType,
                                sizeA: i.sizeA ? Number(i.sizeA) : null,
                                sizeB: i.sizeB ? Number(i.sizeB) : null,
                                sizeC: i.sizeC ? Number(i.sizeC) : null,
                                sizeD: i.sizeD ? Number(i.sizeD) : null,
                                cft,
                                offsize: i.offsize ? Number(i.offsize) : null,
                                totalCft,
                            };
                        }),
                    },
                },
                include: {
                    customer: { select: { name: true } },
                    items: { include: { item: { select: { name: true, unit: true } } } },
                },
            });
            return updated;
        });
        // If new status is CONFIRMED or DELIVERED, create WIP/deduct stock
        if (newStatus === 'CONFIRMED' || newStatus === 'DELIVERED') {
            try {
                const newItems = await prisma_1.default.salesOrderItem.findMany({ where: { orderId: id } });
                await createWipForOrder(prisma_1.default, id, newItems);
            }
            catch (wipErr) {
                console.error('WIP update error (non-fatal):', wipErr?.message);
            }
        }
        res.json(order);
    }
    catch (error) {
        console.error('UPDATE ORDER ERROR:', error?.message);
        res.status(500).json({ message: error?.message || 'Server error', error });
    }
};
exports.update = update;
const remove = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const order = await prisma_1.default.salesOrder.findUnique({ where: { id } });
        if (!order) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        if (order.status === 'CONFIRMED' || order.status === 'DELIVERED') {
            try {
                await removeWipForOrder(prisma_1.default, id);
            }
            catch { }
        }
        await prisma_1.default.salesOrder.delete({ where: { id } });
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.remove = remove;
// GET all WIP items (for reports)
const getWip = async (req, res) => {
    try {
        const wipItems = await prisma_1.default.wipItem.findMany({
            include: {
                item: { select: { name: true, unit: true, code: true } },
                salesOrder: { select: { orderNumber: true, date: true, customer: { select: { name: true } } } },
                orderItem: { select: { description: true, sizeType: true, sizeA: true, sizeB: true, sizeC: true, sizeD: true, cft: true, quantity: true } },
            },
            orderBy: { createdAt: 'desc' },
        });
        // Group by item
        const grouped = wipItems.reduce((acc, w) => {
            const key = w.itemId;
            if (!acc[key])
                acc[key] = { item: w.item, totalCft: 0, entries: [] };
            acc[key].totalCft += w.quantity;
            acc[key].entries.push(w);
            return acc;
        }, {});
        res.json({ items: wipItems, grouped: Object.values(grouped) });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getWip = getWip;
