"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.pendingItems = exports.customerOrders = exports.createInvoice = exports.invoiceData = exports.remove = exports.update = exports.create = exports.getOne = exports.getAll = exports.nextNumber = void 0;
const prisma_1 = __importDefault(require("../lib/prisma"));
const branchFilter_1 = require("../utils/branchFilter");
// Remove WIP entries for a Sales Order and restore stock
const removeWipForOrder = async (orderId) => {
    const wipItems = await prisma_1.default.wipItem.findMany({ where: { salesOrderId: orderId } });
    for (const wip of wipItems) {
        await prisma_1.default.inventoryItem.update({
            where: { id: wip.itemId },
            data: { currentStock: { increment: wip.quantity } },
        });
    }
    await prisma_1.default.wipItem.deleteMany({ where: { salesOrderId: orderId } });
};
/**
 * Set a Sales Order's status based on how much of it has actually been delivered:
 *  - fully delivered (every stock item's delivered qty ≥ ordered qty) → 'DELIVERED'
 *  - partially / not delivered → 'CONFIRMED' (so "Create Delivery Note" stays available)
 * Cancelled orders are left untouched.
 */
const syncOrderDeliveryStatus = async (orderId) => {
    const order = await prisma_1.default.salesOrder.findUnique({ where: { id: orderId }, include: { items: true } });
    if (!order || order.status === 'CANCELLED')
        return;
    // all non-cancelled delivery notes linked to this order (primary or linked)
    const notes = await prisma_1.default.deliveryNote.findMany({
        where: { status: { not: 'Cancelled' }, OR: [{ orderId }, { linkedOrders: { some: { orderId } } }] },
        include: { items: true },
    });
    const deliveredByItem = {};
    for (const n of notes)
        for (const it of n.items) {
            deliveredByItem[it.itemId] = (deliveredByItem[it.itemId] || 0) + it.quantity;
        }
    // only stock items (with itemId) are deliverable; service lines are ignored
    const deliverable = order.items.filter((oi) => oi.itemId != null);
    const fullyDelivered = deliverable.length > 0 &&
        deliverable.every((oi) => (deliveredByItem[oi.itemId] || 0) >= oi.quantity);
    const newStatus = fullyDelivered ? 'DELIVERED' : 'CONFIRMED';
    if (order.status !== newStatus) {
        await prisma_1.default.salesOrder.update({ where: { id: orderId }, data: { status: newStatus } });
    }
};
const getNextNumber = async () => {
    const last = await prisma_1.default.deliveryNote.findFirst({ orderBy: { id: 'desc' } });
    const num = last ? parseInt(last.deliveryNumber.replace('DN-', '')) + 1 : 1;
    return `DN-${String(num).padStart(5, '0')}`;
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
const includeAll = {
    customer: { select: { name: true, phone: true } },
    order: { select: { orderNumber: true } },
    linkedOrders: { include: { order: { select: { id: true, orderNumber: true } } } },
    items: { include: { item: { select: { name: true, unit: true, code: true } } } },
};
const getAll = async (req, res) => {
    try {
        const notes = await prisma_1.default.deliveryNote.findMany({
            where: { ...(0, branchFilter_1.getBranchFilter)(req) },
            include: includeAll,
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
        const note = await prisma_1.default.deliveryNote.findUnique({
            where: { id: Number(req.params.id) },
            include: { ...includeAll, customer: true },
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
        const { date, customerId, orderIds, deliveryAddress, status, notes, items, deliveryNumber: customNum } = req.body;
        // orderIds: number[] (array of linked sales order IDs)
        const primaryOrderId = orderIds && orderIds.length > 0 ? Number(orderIds[0]) : null;
        const deliveryNumber = customNum || await getNextNumber();
        const note = await prisma_1.default.deliveryNote.create({
            data: {
                deliveryNumber,
                date: new Date(date),
                customerId: Number(customerId),
                orderId: primaryOrderId,
                deliveryAddress: deliveryAddress || null,
                status: status || 'Draft',
                notes: notes || null,
                branchId: (0, branchFilter_1.getCreateBranchId)(req),
                items: {
                    create: items.map((i) => ({
                        itemId: Number(i.itemId),
                        description: i.description || '',
                        quantity: Number(i.quantity),
                    })),
                },
                linkedOrders: orderIds && orderIds.length > 0 ? {
                    create: orderIds.map((oid) => ({ orderId: Number(oid) })),
                } : undefined,
            },
            include: includeAll,
        });
        // If saved as Delivered, remove WIP and recompute each order's delivery status
        if ((status || 'Draft') === 'Delivered' && orderIds?.length > 0) {
            for (const oid of orderIds) {
                try {
                    await removeWipForOrder(Number(oid));
                    await syncOrderDeliveryStatus(Number(oid));
                }
                catch (e) { /* non-fatal */ }
            }
        }
        res.status(201).json(note);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.create = create;
const update = async (req, res) => {
    try {
        const { date, customerId, orderIds, deliveryAddress, status, notes, items } = req.body;
        const id = Number(req.params.id);
        const primaryOrderId = orderIds && orderIds.length > 0 ? Number(orderIds[0]) : null;
        await prisma_1.default.deliveryNoteItem.deleteMany({ where: { deliveryNoteId: id } });
        await prisma_1.default.deliveryNoteOrder.deleteMany({ where: { deliveryNoteId: id } });
        const note = await prisma_1.default.deliveryNote.update({
            where: { id },
            data: {
                date: new Date(date),
                customerId: Number(customerId),
                orderId: primaryOrderId,
                deliveryAddress: deliveryAddress || null,
                status: status || 'Draft',
                notes: notes || null,
                items: {
                    create: items.map((i) => ({
                        itemId: Number(i.itemId),
                        description: i.description || '',
                        quantity: Number(i.quantity),
                    })),
                },
                linkedOrders: orderIds && orderIds.length > 0 ? {
                    create: orderIds.map((oid) => ({ orderId: Number(oid) })),
                } : undefined,
            },
            include: includeAll,
        });
        // recompute delivery status for all involved orders
        for (const oid of (orderIds || [])) {
            try {
                await syncOrderDeliveryStatus(Number(oid));
            }
            catch { /* non-fatal */ }
        }
        res.json(note);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.update = update;
const remove = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const note = await prisma_1.default.deliveryNote.findUnique({ where: { id } });
        if (!note) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        await prisma_1.default.deliveryNote.delete({ where: { id } });
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.remove = remove;
// Helper: build invoice items from a delivery note (used by both invoiceData and createInvoice)
const computeInvoiceItems = async (note) => {
    const priceMap = {};
    note.order?.items.forEach((oi) => {
        if (oi.itemId != null)
            priceMap[oi.itemId] = { unitPrice: oi.unitPrice, discount: oi.discount };
    });
    note.linkedOrders.forEach((lo) => {
        lo.order?.items.forEach((oi) => {
            if (oi.itemId != null && !priceMap[oi.itemId])
                priceMap[oi.itemId] = { unitPrice: oi.unitPrice, discount: oi.discount };
        });
    });
    const items = note.items.map((di) => {
        const p = priceMap[di.itemId] || { unitPrice: 0, discount: 0 };
        const total = Math.max(0, di.quantity * p.unitPrice - (p.discount || 0));
        return {
            itemId: di.itemId, itemName: di.item?.name || '',
            isService: false, description: di.description || '',
            quantity: di.quantity, unitPrice: p.unitPrice, discount: p.discount || 0, total,
        };
    });
    const orderIds = [...new Set([
            ...(note.orderId ? [note.orderId] : []),
            ...note.linkedOrders.map((lo) => lo.orderId),
        ])];
    const priorInvoice = orderIds.length > 0
        ? await prisma_1.default.salesInvoice.findFirst({ where: { orderId: { in: orderIds }, items: { some: { isService: true } } } })
        : null;
    if (!priorInvoice) {
        const orders = [...(note.order ? [note.order] : []), ...note.linkedOrders.map((lo) => lo.order).filter(Boolean)];
        for (const ord of orders) {
            (ord?.items || []).filter((oi) => oi.isService).forEach((oi) => {
                items.push({
                    itemId: null, itemName: '', isService: true, description: oi.description || '',
                    quantity: oi.quantity, unitPrice: oi.unitPrice, discount: oi.discount || 0, total: oi.total,
                });
            });
        }
    }
    return items;
};
const noteIncludeForInvoice = {
    customer: { select: { name: true } },
    items: { include: { item: { select: { name: true, unit: true } } } },
    order: { include: { items: { select: { itemId: true, unitPrice: true, discount: true, isService: true, description: true, quantity: true, total: true } } } },
    linkedOrders: {
        include: {
            order: { include: { items: { select: { itemId: true, unitPrice: true, discount: true, isService: true, description: true, quantity: true, total: true } } } },
        },
    },
};
// GET /delivery-notes/:id/invoice-data — preview computed invoice items without saving
const invoiceData = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const note = await prisma_1.default.deliveryNote.findUnique({ where: { id }, include: noteIncludeForInvoice });
        if (!note) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        const items = await computeInvoiceItems(note);
        const allInvoices = await prisma_1.default.salesInvoice.findMany({ select: { invoiceNumber: true } });
        const maxNum = allInvoices.reduce((m, inv) => {
            const n = parseInt(inv.invoiceNumber.replace(/^SI-0*/i, '').replace(/^0+/, '') || '0');
            return isNaN(n) ? m : Math.max(m, n);
        }, 0);
        const invoiceNumber = `SI-${String(maxNum + 1).padStart(5, '0')}`;
        const today = new Date().toISOString().split('T')[0];
        const dueDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
        res.json({
            invoiceNumber, customerId: note.customerId, customerName: note.customer?.name,
            date: today, dueDate, orderId: note.orderId, items,
        });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.invoiceData = invoiceData;
// POST /delivery-notes/:id/invoice  — create Sales Invoice from this delivery
const createInvoice = async (req, res) => {
    try {
        const id = Number(req.params.id);
        // Optional: user-reviewed items from preview modal
        const overrideItems = req.body.items;
        const overrideDate = req.body.date;
        const overrideDueDate = req.body.dueDate;
        const note = await prisma_1.default.deliveryNote.findUnique({ where: { id }, include: noteIncludeForInvoice });
        if (!note) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        let invoiceItems;
        if (overrideItems && overrideItems.length > 0) {
            invoiceItems = overrideItems.map((i) => ({
                itemId: i.itemId ? Number(i.itemId) : null,
                isService: !!i.isService,
                description: i.description || '',
                quantity: Number(i.quantity),
                unitPrice: Number(i.unitPrice),
                discount: Number(i.discount || 0),
                total: Number(i.total),
            }));
        }
        else {
            invoiceItems = await computeInvoiceItems(note);
        }
        const subtotal = invoiceItems.reduce((s, i) => s + i.total, 0);
        // Next invoice number (SI-XXXXX format, matching SalesInvoices)
        const allInvoices = await prisma_1.default.salesInvoice.findMany({ select: { invoiceNumber: true } });
        const maxInvNum = allInvoices.reduce((m, inv) => {
            const n = parseInt(inv.invoiceNumber.replace(/^SI-0*/i, '').replace(/^0+/, '') || '0');
            return isNaN(n) ? m : Math.max(m, n);
        }, 0);
        const invoiceNumber = `SI-${String(maxInvNum + 1).padStart(5, '0')}`;
        const today = overrideDate ? new Date(overrideDate) : new Date();
        const dueDate = overrideDueDate ? new Date(overrideDueDate) : new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);
        const invoice = await prisma_1.default.salesInvoice.create({
            data: {
                invoiceNumber,
                date: today,
                dueDate,
                customerId: note.customerId,
                orderId: note.orderId,
                branchId: (0, branchFilter_1.getCreateBranchId)(req),
                status: 'SENT',
                subtotal,
                tax: 0,
                discount: 0,
                total: subtotal,
                amountPaid: 0,
                items: { create: invoiceItems.map(({ itemName, ...rest }) => rest) },
            },
        });
        // Mark delivery as Invoiced (so its "Convert to Invoice" button disappears)
        await prisma_1.default.deliveryNote.update({ where: { id }, data: { status: 'Invoiced' } });
        // Remove WIP for all linked Sales Orders and recompute their delivery status
        const allOrderIds = [
            ...(note.orderId ? [note.orderId] : []),
            ...note.linkedOrders.map((lo) => lo.orderId),
        ];
        const uniqueOrderIds = [...new Set(allOrderIds)];
        for (const oid of uniqueOrderIds) {
            try {
                await removeWipForOrder(oid);
                await syncOrderDeliveryStatus(oid);
            }
            catch (e) { /* non-fatal */ }
        }
        res.status(201).json(invoice);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.createInvoice = createInvoice;
// GET /delivery-notes/orders/:customerId
// Returns customer's open sales orders with their items
const customerOrders = async (req, res) => {
    try {
        const customerId = Number(req.params.customerId);
        const orders = await prisma_1.default.salesOrder.findMany({
            where: {
                customerId,
                status: { notIn: ['CANCELLED'] },
            },
            include: {
                items: {
                    include: { item: { select: { id: true, name: true, unit: true, code: true } } },
                },
            },
            orderBy: { date: 'desc' },
        });
        res.json(orders);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.customerOrders = customerOrders;
// GET /delivery-notes/pending/:customerId
// Returns items from Sales Invoices not yet fully delivered for a customer
const pendingItems = async (req, res) => {
    try {
        const customerId = Number(req.params.customerId);
        const invoiceItems = await prisma_1.default.salesInvoiceItem.findMany({
            where: {
                invoice: { customerId, status: { notIn: ['DRAFT', 'CANCELLED'] } },
                itemId: { not: null },
            },
            include: { item: { select: { id: true, name: true, unit: true, code: true } } },
        });
        const deliveredItems = await prisma_1.default.deliveryNoteItem.findMany({
            where: { deliveryNote: { customerId, status: { not: 'Cancelled' } } },
            select: { itemId: true, quantity: true },
        });
        const deliveredMap = {};
        for (const d of deliveredItems) {
            deliveredMap[d.itemId] = (deliveredMap[d.itemId] || 0) + d.quantity;
        }
        const invoicedMap = {};
        for (const ii of invoiceItems) {
            if (!ii.itemId || !ii.item)
                continue;
            if (!invoicedMap[ii.itemId]) {
                invoicedMap[ii.itemId] = { itemId: ii.itemId, itemName: ii.item.name, unit: ii.item.unit, code: ii.item.code, invoicedQty: 0 };
            }
            invoicedMap[ii.itemId].invoicedQty += ii.quantity;
        }
        const pending = Object.values(invoicedMap)
            .map(inv => ({
            itemId: inv.itemId, itemName: inv.itemName, unit: inv.unit, code: inv.code,
            invoicedQty: inv.invoicedQty,
            deliveredQty: deliveredMap[inv.itemId] || 0,
            pendingQty: inv.invoicedQty - (deliveredMap[inv.itemId] || 0),
        }))
            .filter(p => p.pendingQty > 0)
            .sort((a, b) => a.itemName.localeCompare(b.itemName));
        res.json(pending);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.pendingItems = pendingItems;
