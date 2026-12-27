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
    const allowed = /jpeg|jpg|png|gif|webp|pdf/;
    cb(null, allowed.test(path.extname(file.originalname).toLowerCase()) || allowed.test(file.mimetype));
  },
}).single('attachment');

const getNextNumber = async () => {
  const last = await prisma.purchaseInvoice.findFirst({ orderBy: { id: 'desc' } });
  const num = last ? parseInt(last.invoiceNumber.replace('PI-', '')) + 1 : 1;
  return `PI-${String(num).padStart(5, '0')}`;
};

export const getAll = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const invoices = await prisma.purchaseInvoice.findMany({
      where: { ...getBranchFilter(req) },
      include: {
        supplier: { select: { name: true, phone: true } },
        items: { include: { item: { select: { name: true, unit: true } } } },
      },
      orderBy: { date: 'desc' },
    });
    res.json(invoices);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const getOne = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const invoice = await prisma.purchaseInvoice.findUnique({
      where: { id: Number(req.params.id) },
      include: {
        supplier: true,
        items: { include: { item: { select: { name: true, unit: true, code: true } } } },
      },
    });
    if (!invoice) { res.status(404).json({ message: 'Not found' }); return; }
    res.json(invoice);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const create = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { date, dueDate, supplierId, supplierInvoiceNumber, items, tax, discount, notes, status } = req.body;
    const invoiceNumber = await getNextNumber();

    const subtotal = items.reduce((sum: number, i: any) => sum + Number(i.total), 0);
    const total = subtotal + Number(tax || 0) - Number(discount || 0);

    const invoice = await prisma.$transaction(async (tx) => {
      const inv = await tx.purchaseInvoice.create({
        data: {
          invoiceNumber,
          supplierInvoiceNumber,
          date: new Date(date),
          dueDate: dueDate ? new Date(dueDate) : null,
          supplierId: Number(supplierId),
          status: status || 'DRAFT',
          subtotal,
          tax: Number(tax || 0),
          discount: Number(discount || 0),
          total,
          notes,
          branchId: getCreateBranchId(req),
          items: {
            create: items.map((i: any) => ({
              itemId: i.itemId ? Number(i.itemId) : null,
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

      // Increase inventory stock (only for items with itemId)
      for (const item of items) {
        if (item.itemId) {
          await tx.inventoryItem.update({
            where: { id: Number(item.itemId) },
            data: {
              currentStock: { increment: Number(item.quantity) },
              costPrice: Number(item.unitPrice),
            },
          });
        }
      }
      return inv;
    });
    res.status(201).json(invoice);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const update = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { date, dueDate, supplierId, supplierInvoiceNumber, items, tax, discount, notes, status, amountPaid } = req.body;
    const id = Number(req.params.id);

    const oldInvoice = await prisma.purchaseInvoice.findUnique({
      where: { id }, include: { items: true },
    });
    if (!oldInvoice) { res.status(404).json({ message: 'Not found' }); return; }

    const subtotal = items.reduce((sum: number, i: any) => sum + Number(i.total), 0);
    const total = subtotal + Number(tax || 0) - Number(discount || 0);

    const invoice = await prisma.$transaction(async (tx) => {
      // Reverse old stock (only for items with itemId)
      for (const oldItem of oldInvoice.items) {
        if (oldItem.itemId) {
          await tx.inventoryItem.update({
            where: { id: oldItem.itemId },
            data: { currentStock: { decrement: oldItem.quantity } },
          });
        }
      }

      await tx.purchaseInvoiceItem.deleteMany({ where: { invoiceId: id } });

      const inv = await tx.purchaseInvoice.update({
        where: { id },
        data: {
          supplierInvoiceNumber,
          date: new Date(date),
          dueDate: dueDate ? new Date(dueDate) : null,
          supplierId: Number(supplierId),
          status: status || 'DRAFT',
          subtotal,
          tax: Number(tax || 0),
          discount: Number(discount || 0),
          total,
          amountPaid: Number(amountPaid || 0),
          notes,
          items: {
            create: items.map((i: any) => ({
              itemId: i.itemId ? Number(i.itemId) : null,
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

      // Add new stock (only for items with itemId)
      for (const item of items) {
        if (item.itemId) {
          await tx.inventoryItem.update({
            where: { id: Number(item.itemId) },
            data: {
              currentStock: { increment: Number(item.quantity) },
              costPrice: Number(item.unitPrice),
            },
          });
        }
      }
      return inv;
    });
    res.json(invoice);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const remove = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    const invoice = await prisma.purchaseInvoice.findUnique({
      where: { id }, include: { items: true },
    });
    if (!invoice) { res.status(404).json({ message: 'Not found' }); return; }

    await prisma.$transaction(async (tx) => {
      for (const item of invoice.items) {
        if (item.itemId) {
          await tx.inventoryItem.update({
            where: { id: item.itemId },
            data: { currentStock: { decrement: item.quantity } },
          });
        }
      }
      await tx.purchaseInvoice.delete({ where: { id } });
    });
    res.json({ message: 'Deleted' });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const uploadAttachment = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    if (!req.file) { res.status(400).json({ message: 'No file uploaded' }); return; }

    // Delete old attachment if exists
    const existing = await prisma.purchaseInvoice.findUnique({ where: { id } });
    if (existing?.attachmentPath && !existing.attachmentPath.startsWith('http')) {
      const parts = existing.attachmentPath.split('/');
      const fileName = parts[parts.length - 1];
      await supabase.storage.from('uploads').remove([`invoices/${fileName}`]);
    }

    const fileExt = path.extname(req.file.originalname);
    const fileName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${fileExt}`;

    const { error: uploadError } = await supabase.storage
      .from('uploads')
      .upload(`invoices/${fileName}`, req.file.buffer, {
        contentType: req.file.mimetype,
      });

    if (uploadError) throw uploadError;

    const { data: publicUrlData } = supabase.storage
      .from('uploads')
      .getPublicUrl(`invoices/${fileName}`);

    const invoice = await prisma.purchaseInvoice.update({
      where: { id },
      data: {
        attachmentName: req.file.originalname,
        attachmentPath: publicUrlData.publicUrl,
      },
    });
    res.json({ attachmentName: invoice.attachmentName, attachmentPath: invoice.attachmentPath });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const deleteAttachment = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    const invoice = await prisma.purchaseInvoice.findUnique({ where: { id } });
    if (!invoice) { res.status(404).json({ message: 'Not found' }); return; }

    if (invoice.attachmentPath) {
      const urlParts = invoice.attachmentPath.split('/');
      const bucketIndex = urlParts.indexOf('uploads');
      if (bucketIndex !== -1) {
        const filePath = urlParts.slice(bucketIndex + 1).join('/');
        await supabase.storage.from('uploads').remove([filePath]);
      }
    }
    await prisma.purchaseInvoice.update({
      where: { id },
      data: { attachmentName: null, attachmentPath: null },
    });
    res.json({ message: 'Attachment deleted' });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};
