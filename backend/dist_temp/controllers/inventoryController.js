"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getHistory = exports.remove = exports.adjustStock = exports.update = exports.create = exports.getOne = exports.getAll = void 0;
const prisma_1 = __importDefault(require("../lib/prisma"));
const branchFilter_1 = require("../utils/branchFilter");
const getNextCode = async () => {
    const last = await prisma_1.default.inventoryItem.findFirst({ orderBy: { id: 'desc' } });
    const num = last ? parseInt(last.code.replace('ITM-', '')) + 1 : 1;
    return `ITM-${String(num).padStart(4, '0')}`;
};
const getAll = async (req, res) => {
    try {
        const items = await prisma_1.default.inventoryItem.findMany({
            where: { ...(0, branchFilter_1.getBranchFilter)(req) },
            orderBy: { name: 'asc' },
        });
        // Weighted average cost = (openingStock × costPrice + totalPurchaseValue) / (openingStock + totalPurchaseQty)
        const purchaseAgg = await prisma_1.default.purchaseInvoiceItem.groupBy({
            by: ['itemId'],
            _sum: { quantity: true, total: true },
        });
        const purchaseMap = {};
        for (const row of purchaseAgg) {
            if (row.itemId === null)
                continue;
            purchaseMap[row.itemId] = {
                totalValue: row._sum.total ?? 0,
                totalQty: row._sum.quantity ?? 0,
            };
        }
        const result = items.map(item => {
            const agg = purchaseMap[item.id];
            const openingQty = Number(item.openingStock) || 0;
            const openingValue = openingQty * Number(item.costPrice);
            const purchaseQty = agg?.totalQty ?? 0;
            const purchaseVal = agg?.totalValue ?? 0;
            const totalQty = openingQty + purchaseQty;
            const avgCostPrice = totalQty > 0
                ? parseFloat(((openingValue + purchaseVal) / totalQty).toFixed(2))
                : Number(item.costPrice);
            return { ...item, avgCostPrice, totalPurchaseValue: purchaseVal, totalPurchaseQty: purchaseQty };
        });
        res.json(result);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getAll = getAll;
const getOne = async (req, res) => {
    try {
        const item = await prisma_1.default.inventoryItem.findUnique({ where: { id: Number(req.params.id) } });
        if (!item) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        res.json(item);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getOne = getOne;
const create = async (req, res) => {
    try {
        const { name, description, unit, category, itemType, costPrice, salePrice, openingStock, offsizeStock, minStockLevel } = req.body;
        const code = await getNextCode();
        const item = await prisma_1.default.inventoryItem.create({
            data: {
                code, name, description,
                unit: unit || 'Pcs',
                category: category || null,
                itemType: itemType || 'Stock',
                costPrice: Number(costPrice) || 0,
                salePrice: Number(salePrice) || 0,
                openingStock: Number(openingStock) || 0,
                currentStock: Number(openingStock) || 0,
                offsizeStock: Number(offsizeStock) || 0,
                minStockLevel: Number(minStockLevel) || 0,
                branchId: (0, branchFilter_1.getCreateBranchId)(req),
            }
        });
        res.status(201).json(item);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.create = create;
const update = async (req, res) => {
    try {
        const { name, description, unit, category, itemType, costPrice, salePrice, minStockLevel, isActive, currentStock, offsizeStock } = req.body;
        const updateData = {
            name,
            description,
            unit,
            category: category ?? null,
            itemType: itemType || 'Stock',
            costPrice: Number(costPrice) || 0,
            salePrice: Number(salePrice) || 0,
            minStockLevel: Number(minStockLevel) || 0,
        };
        if (isActive !== undefined)
            updateData.isActive = isActive;
        if (currentStock !== undefined && currentStock !== '')
            updateData.currentStock = Number(currentStock);
        if (offsizeStock !== undefined && offsizeStock !== '')
            updateData.offsizeStock = Number(offsizeStock);
        const item = await prisma_1.default.inventoryItem.update({
            where: { id: Number(req.params.id) },
            data: updateData,
        });
        res.json(item);
    }
    catch (error) {
        console.error('Inventory update error:', error);
        res.status(500).json({ message: 'Server error', error: String(error) });
    }
};
exports.update = update;
// Stock Adjustment — set currentStock and/or offsizeStock directly
const adjustStock = async (req, res) => {
    try {
        const { currentStock, offsizeStock } = req.body;
        if (currentStock === undefined && offsizeStock === undefined) {
            res.status(400).json({ message: 'currentStock or offsizeStock is required' });
            return;
        }
        const data = {};
        if (currentStock !== undefined && currentStock !== null)
            data.currentStock = Number(currentStock);
        if (offsizeStock !== undefined && offsizeStock !== null)
            data.offsizeStock = Number(offsizeStock);
        const item = await prisma_1.default.inventoryItem.update({
            where: { id: Number(req.params.id) },
            data,
        });
        res.json(item);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.adjustStock = adjustStock;
const remove = async (req, res) => {
    const id = Number(req.params.id);
    const force = req.query.force === 'true';
    try {
        // Count usage across all related tables
        const [siCount, piCount, soCount, sqCount, dnCount, poCount, cnCount, dbCount, itCount, prodIn, prodOut] = await Promise.all([
            prisma_1.default.salesInvoiceItem.count({ where: { itemId: id } }),
            prisma_1.default.purchaseInvoiceItem.count({ where: { itemId: id } }),
            prisma_1.default.salesOrderItem.count({ where: { itemId: id } }),
            prisma_1.default.salesQuoteItem.count({ where: { itemId: id } }),
            prisma_1.default.deliveryNoteItem.count({ where: { itemId: id } }),
            prisma_1.default.purchaseOrderItem.count({ where: { itemId: id } }),
            prisma_1.default.creditNoteItem.count({ where: { itemId: id } }),
            prisma_1.default.debitNoteItem.count({ where: { itemId: id } }),
            prisma_1.default.inventoryTransferItem.count({ where: { itemId: id } }),
            prisma_1.default.productionOrderInput.count({ where: { itemId: id } }),
            prisma_1.default.productionOrderOutput.count({ where: { itemId: id } }),
        ]);
        const totalUsage = siCount + piCount + soCount + sqCount + dnCount +
            poCount + cnCount + dbCount + itCount + prodIn + prodOut;
        if (totalUsage === 0) {
            // No references — safe direct delete
            await prisma_1.default.inventoryItem.delete({ where: { id } });
            res.json({ message: 'deleted' });
            return;
        }
        if (!force) {
            // Return usage details so frontend can ask user what to do
            res.status(409).json({
                message: 'in_use',
                totalUsage,
                usage: {
                    salesInvoice: siCount,
                    purchaseInvoice: piCount,
                    salesOrder: soCount,
                    salesQuote: sqCount,
                    deliveryNote: dnCount,
                    purchaseOrder: poCount,
                    creditNote: cnCount,
                    debitNote: dbCount,
                    transfer: itCount,
                    productionInput: prodIn,
                    productionOutput: prodOut,
                },
            });
            return;
        }
        // force=true — delete all line items first, then the inventory item
        await prisma_1.default.$transaction([
            prisma_1.default.salesInvoiceItem.deleteMany({ where: { itemId: id } }),
            prisma_1.default.purchaseInvoiceItem.deleteMany({ where: { itemId: id } }),
            prisma_1.default.salesOrderItem.deleteMany({ where: { itemId: id } }),
            prisma_1.default.salesQuoteItem.deleteMany({ where: { itemId: id } }),
            prisma_1.default.deliveryNoteItem.deleteMany({ where: { itemId: id } }),
            prisma_1.default.purchaseOrderItem.deleteMany({ where: { itemId: id } }),
            prisma_1.default.creditNoteItem.deleteMany({ where: { itemId: id } }),
            prisma_1.default.debitNoteItem.deleteMany({ where: { itemId: id } }),
            prisma_1.default.inventoryTransferItem.deleteMany({ where: { itemId: id } }),
            prisma_1.default.productionOrderInput.deleteMany({ where: { itemId: id } }),
            prisma_1.default.productionOrderOutput.deleteMany({ where: { itemId: id } }),
            prisma_1.default.inventoryItem.delete({ where: { id } }),
        ]);
        res.json({ message: 'force_deleted', totalUsage });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.remove = remove;
// GET /inventory/:id/history — full transaction history for one item
const getHistory = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const item = await prisma_1.default.inventoryItem.findUnique({ where: { id } });
        if (!item) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        const txns = [];
        // Opening stock
        if (Number(item.openingStock) > 0) {
            txns.push({ date: item.createdAt, type: 'opening', label: 'Opening Stock', ref: '—', qty: Number(item.openingStock), direction: 'in' });
        }
        // Purchase Invoices (IN)
        const piItems = await prisma_1.default.purchaseInvoiceItem.findMany({
            where: { itemId: id },
            include: { invoice: { select: { invoiceNumber: true, date: true, status: true, supplier: { select: { name: true } } } } },
        });
        for (const pi of piItems) {
            txns.push({ date: pi.invoice.date, type: 'purchase', label: 'Purchase Invoice', ref: pi.invoice.invoiceNumber, qty: Number(pi.quantity), direction: 'in', status: pi.invoice.status, supplier: pi.invoice.supplier?.name || '' });
        }
        // Inventory Transfers
        const transfers = await prisma_1.default.inventoryTransferItem.findMany({
            where: { itemId: id },
            include: { transfer: { select: { transferNumber: true, date: true } } },
        });
        for (const t of transfers) {
            txns.push({ date: t.transfer.date, type: 'transfer', label: 'Stock Transfer', ref: t.transfer.transferNumber, qty: Number(t.quantity), direction: 'in' });
        }
        // WIP (Sales Order CONFIRMED → OUT)
        const wipItems = await prisma_1.default.wipItem.findMany({
            where: { itemId: id },
            include: {
                salesOrder: { select: { orderNumber: true, date: true, status: true, customer: { select: { name: true } } } },
                orderItem: { select: { description: true, sizeType: true, cft: true } },
            },
        });
        for (const w of wipItems) {
            // Determine if deduction was CFT-based or Quantity-based
            const orderSizeType = w.orderItem?.sizeType || '';
            const isCftBased = ['door_frame', 'door_shutter', 'manual'].includes(orderSizeType);
            const subtype = isCftBased ? 'cft' : 'qty';
            txns.push({
                date: w.salesOrder.date,
                type: 'wip',
                label: `WIP — ${w.salesOrder.customer?.name || ''}`,
                ref: w.salesOrder.orderNumber,
                qty: Number(w.quantity),
                direction: 'out',
                status: 'WIP',
                description: w.orderItem?.description,
                customer: w.salesOrder.customer?.name || '',
                subtype, // 'cft' or 'qty'
                sizeType: orderSizeType,
            });
        }
        // Sort: Opening always first, then by date ascending
        txns.sort((a, b) => {
            if (a.type === 'opening' && b.type !== 'opening')
                return -1;
            if (a.type !== 'opening' && b.type === 'opening')
                return 1;
            return new Date(a.date).getTime() - new Date(b.date).getTime();
        });
        // Running balance (oldest → newest)
        let balance = 0;
        const rows = txns.map(t => {
            if (t.direction === 'in')
                balance += t.qty;
            else
                balance -= t.qty;
            return { ...t, balance };
        });
        res.json({ item, rows, currentStock: Number(item.currentStock), offsizeStock: Number(item.offsizeStock ?? 0), wipTotal: wipItems.reduce((s, w) => s + Number(w.quantity), 0) });
    }
    catch (error) {
        console.error('[getHistory] error:', error);
        res.status(500).json({ message: 'Server error', error: String(error) });
    }
};
exports.getHistory = getHistory;
