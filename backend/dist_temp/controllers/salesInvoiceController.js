"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.remove = exports.update = exports.create = exports.getOne = exports.getAll = exports.nextNumber = void 0;
const prisma_1 = __importDefault(require("../lib/prisma"));
const branchFilter_1 = require("../utils/branchFilter");
const getNextNumber = async () => {
    const last = await prisma_1.default.salesInvoice.findFirst({ orderBy: { id: 'desc' } });
    const num = last ? parseInt(last.invoiceNumber.replace('SI-', '')) + 1 : 1;
    return `SI-${String(num).padStart(5, '0')}`;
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
        const invoices = await prisma_1.default.salesInvoice.findMany({
            where: { ...(0, branchFilter_1.getBranchFilter)(req) },
            include: {
                customer: { select: { name: true, phone: true, address: true, email: true } },
                items: { include: { item: { select: { name: true, unit: true, costPrice: true } } } },
                order: { select: { orderNumber: true, quoteRef: true } },
            },
            orderBy: { date: 'desc' },
        });
        res.json(invoices);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getAll = getAll;
const getOne = async (req, res) => {
    try {
        const invoice = await prisma_1.default.salesInvoice.findUnique({
            where: { id: Number(req.params.id) },
            include: {
                customer: true,
                items: { include: { item: { select: { name: true, unit: true, code: true } } } },
                order: { select: { orderNumber: true, quoteRef: true } },
            },
        });
        if (!invoice) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        res.json(invoice);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getOne = getOne;
const create = async (req, res) => {
    try {
        const { date, dueDate, customerId, items, tax, discount, notes, status, orderId, invoiceNumber: customNum } = req.body;
        const invoiceNumber = customNum || await getNextNumber();
        const subtotal = items.reduce((sum, i) => sum + Number(i.total), 0);
        const total = subtotal + Number(tax || 0) - Number(discount || 0);
        const invoice = await prisma_1.default.$transaction(async (tx) => {
            const inv = await tx.salesInvoice.create({
                data: {
                    invoiceNumber,
                    date: new Date(date),
                    dueDate: dueDate ? new Date(dueDate) : null,
                    customerId: Number(customerId),
                    orderId: orderId ? Number(orderId) : null,
                    status: status || 'DRAFT',
                    subtotal,
                    tax: Number(tax || 0),
                    discount: Number(discount || 0),
                    total,
                    notes,
                    branchId: (0, branchFilter_1.getCreateBranchId)(req),
                    items: {
                        create: items.map((i) => ({
                            itemId: i.isService ? null : (i.itemId ? Number(i.itemId) : null),
                            isService: !!i.isService,
                            description: i.description || '',
                            sizeDisplay: i.sizeDisplay || null,
                            quantity: Number(i.quantity),
                            unitPrice: Number(i.unitPrice),
                            discount: Number(i.discount || 0),
                            total: Number(i.total),
                            totalCft: i.totalCft ? Number(i.totalCft) : null,
                        })),
                    },
                },
                include: { items: true },
            });
            // Reduce inventory stock (only for items with itemId)
            for (const item of items) {
                if (item.itemId) {
                    await tx.inventoryItem.update({
                        where: { id: Number(item.itemId) },
                        data: { currentStock: { decrement: Number(item.quantity) } },
                    });
                }
            }
            // Auto-apply customer advance balance
            if (customerId) {
                const customer = await tx.customer.findUnique({ where: { id: Number(customerId) } });
                const advance = customer?.advanceBalance ?? 0;
                if (advance > 0) {
                    const toApply = Math.min(advance, total);
                    // Find oldest unlinked advance receipts for this customer
                    const advanceReceipts = await tx.receipt.findMany({
                        where: { customerId: Number(customerId), salesInvoiceId: null },
                        orderBy: { date: 'asc' },
                    });
                    let remaining = toApply;
                    for (const r of advanceReceipts) {
                        if (remaining <= 0)
                            break;
                        const applyAmt = Math.min(r.amount, remaining);
                        // Link this receipt (or part of it) to the new invoice
                        await tx.receipt.update({ where: { id: r.id }, data: { salesInvoiceId: inv.id, amount: applyAmt } });
                        // If receipt was larger than what we applied, create a leftover receipt for the remainder
                        if (r.amount > applyAmt) {
                            const lastRec = await tx.receipt.findFirst({ orderBy: { id: 'desc' } });
                            const nextNum = lastRec
                                ? `REC-${String(parseInt(lastRec.receiptNumber.replace('REC-', '')) + 1).padStart(5, '0')}`
                                : 'REC-00001';
                            await tx.receipt.create({
                                data: {
                                    receiptNumber: nextNum,
                                    date: r.date,
                                    bankAccountId: r.bankAccountId,
                                    customerId: r.customerId,
                                    salesInvoiceId: null,
                                    amount: r.amount - applyAmt,
                                    description: r.description || null,
                                    reference: r.reference || null,
                                    branchId: r.branchId,
                                },
                            });
                        }
                        remaining -= applyAmt;
                    }
                    // Update invoice: set amountPaid and status
                    const newStatus = toApply >= total ? 'PAID' : 'PARTIAL';
                    await tx.salesInvoice.update({
                        where: { id: inv.id },
                        data: { amountPaid: toApply, status: newStatus },
                    });
                    // Reduce customer advance balance
                    await tx.customer.update({
                        where: { id: Number(customerId) },
                        data: { advanceBalance: { decrement: toApply } },
                    });
                }
            }
            return inv;
        });
        res.status(201).json(invoice);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.create = create;
const update = async (req, res) => {
    try {
        const { date, dueDate, customerId, items, tax, discount, notes, status, amountPaid } = req.body;
        const id = Number(req.params.id);
        // Get old items for stock reversal
        const oldInvoice = await prisma_1.default.salesInvoice.findUnique({
            where: { id },
            include: { items: true },
        });
        if (!oldInvoice) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        const subtotal = items.reduce((sum, i) => sum + Number(i.total), 0);
        const total = subtotal + Number(tax || 0) - Number(discount || 0);
        const invoice = await prisma_1.default.$transaction(async (tx) => {
            // Restore old stock (only for items with itemId)
            for (const oldItem of oldInvoice.items) {
                if (oldItem.itemId) {
                    await tx.inventoryItem.update({
                        where: { id: oldItem.itemId },
                        data: { currentStock: { increment: oldItem.quantity } },
                    });
                }
            }
            // Delete old items
            await tx.salesInvoiceItem.deleteMany({ where: { invoiceId: id } });
            // Update invoice
            const inv = await tx.salesInvoice.update({
                where: { id },
                data: {
                    date: new Date(date),
                    dueDate: dueDate ? new Date(dueDate) : null,
                    customerId: Number(customerId),
                    status: status || 'DRAFT',
                    subtotal,
                    tax: Number(tax || 0),
                    discount: Number(discount || 0),
                    total,
                    amountPaid: Number(amountPaid || 0),
                    notes,
                    items: {
                        create: items.map((i) => {
                            const itemIdNum = (!i.isService && i.itemId) ? Number(i.itemId) : null;
                            return {
                                ...(itemIdNum ? { item: { connect: { id: itemIdNum } } } : {}),
                                isService: !!i.isService,
                                description: i.description || '',
                                sizeDisplay: i.sizeDisplay || null,
                                quantity: Number(i.quantity),
                                unitPrice: Number(i.unitPrice),
                                discount: Number(i.discount || 0),
                                total: Number(i.total),
                                totalCft: i.totalCft ? Number(i.totalCft) : null,
                            };
                        }),
                    },
                },
                include: { items: true },
            });
            // Deduct new stock (only for items with itemId)
            for (const item of items) {
                if (item.itemId) {
                    await tx.inventoryItem.update({
                        where: { id: Number(item.itemId) },
                        data: { currentStock: { decrement: Number(item.quantity) } },
                    });
                }
            }
            return inv;
        });
        res.json(invoice);
    }
    catch (error) {
        console.error('Invoice update error:', JSON.stringify(error?.message || error, null, 2));
        res.status(500).json({ message: error?.message || 'Server error', error });
    }
};
exports.update = update;
const remove = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const invoice = await prisma_1.default.salesInvoice.findUnique({
            where: { id }, include: { items: true },
        });
        if (!invoice) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        await prisma_1.default.$transaction(async (tx) => {
            // Restore stock (only for items with itemId)
            for (const item of invoice.items) {
                if (item.itemId) {
                    await tx.inventoryItem.update({
                        where: { id: item.itemId },
                        data: { currentStock: { increment: item.quantity } },
                    });
                }
            }
            await tx.salesInvoice.delete({ where: { id } });
        });
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.remove = remove;
