import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { getBranchFilter, getCreateBranchId } from '../utils/branchFilter';
import prisma from '../lib/prisma';
import multer from 'multer';
import path from 'path';
import { supabase } from '../lib/supabase';

const storage = multer.memoryStorage();
export const uploadMiddleware = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (_req, file, cb) => {
    const allowed = /jpeg|jpg|png|gif|webp|pdf|doc|docx/;
    cb(null, allowed.test(path.extname(file.originalname).toLowerCase()) || allowed.test(file.mimetype));
  },
}).single('attachment');

export const uploadAttachment = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    if (!req.file) { res.status(400).json({ message: 'No file uploaded' }); return; }

    const existing = await prisma.inventoryItem.findUnique({ where: { id } });
    if (existing?.attachmentPath && !existing.attachmentPath.startsWith('http')) {
      const parts = existing.attachmentPath.split('/');
      const fileName = parts[parts.length - 1];
      await supabase.storage.from('uploads').remove([`inventory-items/${fileName}`]);
    }

    const fileExt = path.extname(req.file.originalname);
    const fileName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${fileExt}`;

    const { error: uploadError } = await supabase.storage
      .from('uploads')
      .upload(`inventory-items/${fileName}`, req.file.buffer, {
        contentType: req.file.mimetype,
      });

    if (uploadError) throw uploadError;

    const { data: publicUrlData } = supabase.storage
      .from('uploads')
      .getPublicUrl(`inventory-items/${fileName}`);

    const item = await prisma.inventoryItem.update({
      where: { id },
      data: {
        attachmentName: req.file.originalname,
        attachmentPath: publicUrlData.publicUrl,
      },
    });
    res.json({ attachmentName: item.attachmentName, attachmentPath: item.attachmentPath });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const deleteAttachment = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    const item = await prisma.inventoryItem.findUnique({ where: { id } });
    if (!item) { res.status(404).json({ message: 'Not found' }); return; }

    if (item.attachmentPath) {
      const urlParts = item.attachmentPath.split('/');
      const bucketIndex = urlParts.indexOf('uploads');
      if (bucketIndex !== -1) {
        const filePath = urlParts.slice(bucketIndex + 1).join('/');
        await supabase.storage.from('uploads').remove([filePath]);
      }
    }
    await prisma.inventoryItem.update({
      where: { id },
      data: { attachmentName: null, attachmentPath: null },
    });
    res.json({ message: 'Attachment deleted' });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

const getNextCode = async () => {
  const last = await prisma.inventoryItem.findFirst({ orderBy: { id: 'desc' } });
  const num = last ? parseInt(last.code.replace('ITM-', '')) + 1 : 1;
  return `ITM-${String(num).padStart(4, '0')}`;
};

export const getAll = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const items = await prisma.inventoryItem.findMany({
      where: { ...getBranchFilter(req) },
      orderBy: { name: 'asc' },
    });

    // For Stock items: calculate avg cost price from purchase invoices
    // avgCostPrice = SUM(qty * unitPrice) / SUM(qty)
    const purchaseAgg = await prisma.purchaseInvoiceItem.groupBy({
      by: ['itemId'],
      _sum: { quantity: true, total: true },
    });
    const purchaseMap: Record<number, { totalValue: number; totalQty: number }> = {};
    for (const row of purchaseAgg) {
      if (row.itemId === null) continue;
      purchaseMap[row.itemId] = {
        totalValue: row._sum.total    ?? 0,
        totalQty:   row._sum.quantity ?? 0,
      };
    }

    const result = items.map(item => {
      const agg = purchaseMap[item.id];
      const avgCostPrice = agg && agg.totalQty > 0
        ? parseFloat((agg.totalValue / agg.totalQty).toFixed(2))
        : item.costPrice;
      return { ...item, avgCostPrice, totalPurchaseValue: agg?.totalValue ?? 0, totalPurchaseQty: agg?.totalQty ?? 0 };
    });

    res.json(result);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const getOne = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const item = await prisma.inventoryItem.findUnique({ where: { id: Number(req.params.id) } });
    if (!item) { res.status(404).json({ message: 'Not found' }); return; }
    res.json(item);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const create = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name, description, unit, category, itemType, costPrice, salePrice, openingStock, minStockLevel } = req.body;
    const code = await getNextCode();
    const item = await prisma.inventoryItem.create({
      data: {
        code, name, description,
        unit: unit || 'Pcs',
        category:      category     || null,
        itemType:      itemType     || 'Stock',
        costPrice:     Number(costPrice)     || 0,
        salePrice:     Number(salePrice)     || 0,
        openingStock:  Number(openingStock)  || 0,
        currentStock:  Number(openingStock)  || 0,
        minStockLevel: Number(minStockLevel) || 0,
        branchId:      getCreateBranchId(req),
      }
    });
    res.status(201).json(item);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const update = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name, description, unit, category, itemType, costPrice, salePrice, minStockLevel, isActive } = req.body;
    const item = await prisma.inventoryItem.update({
      where: { id: Number(req.params.id) },
      data: {
        name, description, unit,
        category:      category  ?? null,
        itemType:      itemType  || 'Stock',
        costPrice:     Number(costPrice),
        salePrice:     Number(salePrice),
        minStockLevel: Number(minStockLevel),
        isActive,
      }
    });
    res.json(item);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

// Stock Adjustment — set currentStock directly
export const adjustStock = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { currentStock } = req.body;
    if (currentStock === undefined || currentStock === null) {
      res.status(400).json({ message: 'currentStock is required' }); return;
    }
    const item = await prisma.inventoryItem.update({
      where: { id: Number(req.params.id) },
      data: { currentStock: Number(currentStock) },
    });
    res.json(item);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const remove = async (req: AuthRequest, res: Response): Promise<void> => {
  const id    = Number(req.params.id);
  const force = req.query.force === 'true';
  try {
    // Count usage across all related tables
    const [siCount, piCount, soCount, sqCount, dnCount, poCount, cnCount, dbCount, itCount, prodIn, prodOut] = await Promise.all([
      prisma.salesInvoiceItem.count({ where: { itemId: id } }),
      prisma.purchaseInvoiceItem.count({ where: { itemId: id } }),
      prisma.salesOrderItem.count({ where: { itemId: id } }),
      prisma.salesQuoteItem.count({ where: { itemId: id } }),
      prisma.deliveryNoteItem.count({ where: { itemId: id } }),
      prisma.purchaseOrderItem.count({ where: { itemId: id } }),
      prisma.creditNoteItem.count({ where: { itemId: id } }),
      prisma.debitNoteItem.count({ where: { itemId: id } }),
      prisma.inventoryTransferItem.count({ where: { itemId: id } }),
      prisma.productionOrderInput.count({ where: { itemId: id } }),
      prisma.productionOrderOutput.count({ where: { itemId: id } }),
    ]);

    const totalUsage = siCount + piCount + soCount + sqCount + dnCount +
                       poCount + cnCount + dbCount + itCount + prodIn + prodOut;

    if (totalUsage === 0) {
      // No references — safe direct delete
      await prisma.inventoryItem.delete({ where: { id } });
      res.json({ message: 'deleted' }); return;
    }

    if (!force) {
      // Return usage details so frontend can ask user what to do
      res.status(409).json({
        message: 'in_use',
        totalUsage,
        usage: {
          salesInvoice:    siCount,
          purchaseInvoice: piCount,
          salesOrder:      soCount,
          salesQuote:      sqCount,
          deliveryNote:    dnCount,
          purchaseOrder:   poCount,
          creditNote:      cnCount,
          debitNote:       dbCount,
          transfer:        itCount,
          productionInput: prodIn,
          productionOutput: prodOut,
        },
      }); return;
    }

    // force=true — delete all line items first, then the inventory item
    await prisma.$transaction([
      prisma.salesInvoiceItem.deleteMany({ where: { itemId: id } }),
      prisma.purchaseInvoiceItem.deleteMany({ where: { itemId: id } }),
      prisma.salesOrderItem.deleteMany({ where: { itemId: id } }),
      prisma.salesQuoteItem.deleteMany({ where: { itemId: id } }),
      prisma.deliveryNoteItem.deleteMany({ where: { itemId: id } }),
      prisma.purchaseOrderItem.deleteMany({ where: { itemId: id } }),
      prisma.creditNoteItem.deleteMany({ where: { itemId: id } }),
      prisma.debitNoteItem.deleteMany({ where: { itemId: id } }),
      prisma.inventoryTransferItem.deleteMany({ where: { itemId: id } }),
      prisma.productionOrderInput.deleteMany({ where: { itemId: id } }),
      prisma.productionOrderOutput.deleteMany({ where: { itemId: id } }),
      prisma.inventoryItem.delete({ where: { id } }),
    ]);

    res.json({ message: 'force_deleted', totalUsage });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error });
  }
};
