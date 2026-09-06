"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteAttachment = exports.uploadAttachment = exports.remove = exports.update = exports.create = exports.getOne = exports.getAll = exports.uploadMiddleware = void 0;
const branchFilter_1 = require("../utils/branchFilter");
const prisma_1 = __importDefault(require("../lib/prisma"));
const multer_1 = __importDefault(require("multer"));
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const invoiceStorage = multer_1.default.diskStorage({
    destination: (_req, _file, cb) => {
        const dir = path_1.default.join(process.cwd(), 'uploads', 'invoices');
        if (!fs_1.default.existsSync(dir))
            fs_1.default.mkdirSync(dir, { recursive: true });
        cb(null, dir);
    },
    filename: (_req, file, cb) => {
        const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
        cb(null, unique + path_1.default.extname(file.originalname));
    },
});
exports.uploadMiddleware = (0, multer_1.default)({
    storage: invoiceStorage,
    limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
    fileFilter: (_req, file, cb) => {
        const allowed = /jpeg|jpg|png|gif|webp|pdf/;
        cb(null, allowed.test(path_1.default.extname(file.originalname).toLowerCase()) || allowed.test(file.mimetype));
    },
}).single('attachment');
const getNextNumber = async () => {
    const last = await prisma_1.default.purchaseInvoice.findFirst({ orderBy: { id: 'desc' } });
    const num = last ? parseInt(last.invoiceNumber.replace('PI-', '')) + 1 : 1;
    return `PI-${String(num).padStart(5, '0')}`;
};
// Build the create-payload for one purchase invoice line (handles service lines)
const buildItemCreate = (i) => ({
    itemId: i.isService ? null : (i.itemId ? Number(i.itemId) : null),
    description: i.description || '',
    supplierQty: i.supplierQty !== '' && i.supplierQty != null ? Number(i.supplierQty) : null,
    offsizeQty: i.offsizeQty !== '' && i.offsizeQty != null ? Number(i.offsizeQty) : null,
    quantity: Number(i.quantity) || 0,
    unitPrice: Number(i.unitPrice) || 0,
    discount: Number(i.discount || 0),
    total: Number(i.total),
    isService: !!i.isService,
    expenseCategory: i.isService ? (i.expenseCategory || null) : null,
});
// Create accrued Expense records for service lines (e.g. কাঠ চিরাই).
// These have NO bankAccountId — they are "paid" through the supplier invoice,
// so they must NOT deduct from any bank balance. They are linked via
// purchaseInvoiceId and cascade-deleted with the invoice.
const createServiceExpenses = async (tx, items, invoiceId, invoiceNumber, date, branchId, supplierName) => {
    const serviceLines = items.filter((i) => i.isService && Number(i.total) > 0);
    if (serviceLines.length === 0)
        return;
    const last = await tx.expense.findFirst({ orderBy: { id: 'desc' } });
    let next = last ? parseInt(last.expenseNumber.replace('EXP-', '')) + 1 : 1;
    for (const s of serviceLines) {
        await tx.expense.create({
            data: {
                expenseNumber: `EXP-${String(next++).padStart(5, '0')}`,
                date: new Date(date),
                category: s.expenseCategory || 'অন্যান্য',
                description: s.description || s.expenseCategory || 'সেবা',
                amount: Number(s.total),
                bankAccountId: null,
                paidTo: supplierName,
                reference: invoiceNumber,
                purchaseInvoiceId: invoiceId,
                branchId,
            },
        });
    }
};
const getAll = async (req, res) => {
    try {
        const invoices = await prisma_1.default.purchaseInvoice.findMany({
            where: { ...(0, branchFilter_1.getBranchFilter)(req) },
            include: {
                supplier: { select: { name: true, phone: true } },
                items: { include: { item: { select: { name: true, unit: true, itemType: true } } } },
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
        const invoice = await prisma_1.default.purchaseInvoice.findUnique({
            where: { id: Number(req.params.id) },
            include: {
                supplier: true,
                items: { include: { item: { select: { name: true, unit: true, code: true } } } },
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
        const { date, dueDate, supplierId, supplierInvoiceNumber, items, tax, discount, notes, status } = req.body;
        const invoiceNumber = await getNextNumber();
        const subtotal = items.reduce((sum, i) => sum + Number(i.total), 0);
        const total = subtotal + Number(tax || 0) - Number(discount || 0);
        const invoice = await prisma_1.default.$transaction(async (tx) => {
            const inv = await tx.purchaseInvoice.create({
                data: {
                    invoiceNumber,
                    supplierInvoiceNumber,
                    date: new Date(date),
                    dueDate: dueDate ? new Date(dueDate) : null,
                    supplierId: Number(supplierId),
                    status: status || 'RECEIVED',
                    subtotal,
                    tax: Number(tax || 0),
                    discount: Number(discount || 0),
                    total,
                    notes,
                    branchId: (0, branchFilter_1.getCreateBranchId)(req),
                    items: {
                        create: items.map(buildItemCreate),
                    },
                },
                include: { items: true },
            });
            // Increase inventory stock (skip service lines and lines without itemId)
            for (const item of items) {
                if (item.isService || !item.itemId)
                    continue;
                const sizeQty = Number(item.quantity) || 0;
                const offsizeQty = item.offsizeQty ? Number(item.offsizeQty) : 0;
                if (sizeQty <= 0 && offsizeQty <= 0)
                    continue;
                const effectiveCost = sizeQty > 0 ? Number(item.total) / sizeQty : undefined;
                await tx.inventoryItem.update({
                    where: { id: Number(item.itemId) },
                    data: {
                        ...(sizeQty > 0 && { currentStock: { increment: sizeQty }, costPrice: effectiveCost }),
                        ...(offsizeQty > 0 && { offsizeStock: { increment: offsizeQty } }),
                    },
                });
            }
            // Book service lines as accrued expenses (no bank deduction)
            const supplier = await tx.supplier.findUnique({ where: { id: Number(supplierId) }, select: { name: true } });
            await createServiceExpenses(tx, items, inv.id, invoiceNumber, date, (0, branchFilter_1.getCreateBranchId)(req), supplier?.name ?? null);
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
        const { date, dueDate, supplierId, supplierInvoiceNumber, items, tax, discount, notes, status, amountPaid } = req.body;
        const id = Number(req.params.id);
        const oldInvoice = await prisma_1.default.purchaseInvoice.findUnique({
            where: { id }, include: { items: true },
        });
        if (!oldInvoice) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        const subtotal = items.reduce((sum, i) => sum + Number(i.total), 0);
        const total = subtotal + Number(tax || 0) - Number(discount || 0);
        const invoice = await prisma_1.default.$transaction(async (tx) => {
            // Reverse old stock (only for items with itemId)
            for (const oldItem of oldInvoice.items) {
                if (oldItem.itemId) {
                    const oldOffsize = oldItem.offsizeQty ? Number(oldItem.offsizeQty) : 0;
                    const oldSize = Number(oldItem.quantity) || 0;
                    await tx.inventoryItem.update({
                        where: { id: oldItem.itemId },
                        data: {
                            ...(oldSize > 0 && { currentStock: { decrement: oldSize } }),
                            ...(oldOffsize > 0 && { offsizeStock: { decrement: oldOffsize } }),
                        },
                    });
                }
            }
            await tx.purchaseInvoiceItem.deleteMany({ where: { invoiceId: id } });
            // Remove old accrued service expenses; they are recreated below
            await tx.expense.deleteMany({ where: { purchaseInvoiceId: id } });
            const inv = await tx.purchaseInvoice.update({
                where: { id },
                data: {
                    supplierInvoiceNumber,
                    date: new Date(date),
                    dueDate: dueDate ? new Date(dueDate) : null,
                    supplierId: Number(supplierId),
                    status: status || 'RECEIVED',
                    subtotal,
                    tax: Number(tax || 0),
                    discount: Number(discount || 0),
                    total,
                    amountPaid: Number(amountPaid || 0),
                    notes,
                    items: {
                        create: items.map(buildItemCreate),
                    },
                },
                include: { items: true },
            });
            // Add new stock (skip service lines and lines without itemId)
            for (const item of items) {
                if (item.isService || !item.itemId)
                    continue;
                const sizeQty = Number(item.quantity) || 0;
                const offsizeQty = item.offsizeQty ? Number(item.offsizeQty) : 0;
                if (sizeQty <= 0 && offsizeQty <= 0)
                    continue;
                const effectiveCost = sizeQty > 0 ? Number(item.total) / sizeQty : undefined;
                await tx.inventoryItem.update({
                    where: { id: Number(item.itemId) },
                    data: {
                        ...(sizeQty > 0 && { currentStock: { increment: sizeQty }, costPrice: effectiveCost }),
                        ...(offsizeQty > 0 && { offsizeStock: { increment: offsizeQty } }),
                    },
                });
            }
            // Re-book service lines as accrued expenses
            const supplier = await tx.supplier.findUnique({ where: { id: Number(supplierId) }, select: { name: true } });
            await createServiceExpenses(tx, items, inv.id, inv.invoiceNumber, date, inv.branchId, supplier?.name ?? null);
            return inv;
        });
        res.json(invoice);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.update = update;
const remove = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const invoice = await prisma_1.default.purchaseInvoice.findUnique({
            where: { id }, include: { items: true },
        });
        if (!invoice) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        await prisma_1.default.$transaction(async (tx) => {
            for (const item of invoice.items) {
                if (item.itemId) {
                    const oldOffsize = item.offsizeQty ? Number(item.offsizeQty) : 0;
                    const oldSize = Number(item.quantity) || 0;
                    await tx.inventoryItem.update({
                        where: { id: item.itemId },
                        data: {
                            ...(oldSize > 0 && { currentStock: { decrement: oldSize } }),
                            ...(oldOffsize > 0 && { offsizeStock: { decrement: oldOffsize } }),
                        },
                    });
                }
            }
            await tx.purchaseInvoice.delete({ where: { id } });
        });
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.remove = remove;
const uploadAttachment = async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!req.file) {
            res.status(400).json({ message: 'No file uploaded' });
            return;
        }
        // Delete old attachment if exists
        const existing = await prisma_1.default.purchaseInvoice.findUnique({ where: { id } });
        if (existing?.attachmentPath) {
            const oldPath = path_1.default.join(process.cwd(), 'uploads', 'invoices', path_1.default.basename(existing.attachmentPath));
            if (fs_1.default.existsSync(oldPath))
                fs_1.default.unlinkSync(oldPath);
        }
        const invoice = await prisma_1.default.purchaseInvoice.update({
            where: { id },
            data: {
                attachmentName: req.file.originalname,
                attachmentPath: `/uploads/invoices/${req.file.filename}`,
            },
        });
        res.json({ attachmentName: invoice.attachmentName, attachmentPath: invoice.attachmentPath });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.uploadAttachment = uploadAttachment;
const deleteAttachment = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const invoice = await prisma_1.default.purchaseInvoice.findUnique({ where: { id } });
        if (!invoice) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        if (invoice.attachmentPath) {
            const filePath = path_1.default.join(process.cwd(), 'uploads', 'invoices', path_1.default.basename(invoice.attachmentPath));
            if (fs_1.default.existsSync(filePath))
                fs_1.default.unlinkSync(filePath);
        }
        await prisma_1.default.purchaseInvoice.update({
            where: { id },
            data: { attachmentName: null, attachmentPath: null },
        });
        res.json({ message: 'Attachment deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.deleteAttachment = deleteAttachment;
