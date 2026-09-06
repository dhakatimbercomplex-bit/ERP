import { Response } from 'express';
import prisma from '../lib/prisma';
import { AuthRequest } from '../middleware/auth';
import { getBranchFilter, getCreateBranchId } from '../utils/branchFilter';

const getNextNumber = async () => {
  const last = await prisma.salesInvoice.findFirst({ orderBy: { id: 'desc' } });
  const num = last ? parseInt(last.invoiceNumber.replace('SI-', '')) + 1 : 1;
  return `SI-${String(num).padStart(5, '0')}`;
};

export const nextNumber = async (_req: AuthRequest, res: Response): Promise<void> => {
  try { res.json({ number: await getNextNumber() }); }
  catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const getAll = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const invoices = await prisma.salesInvoice.findMany({
      where: { ...getBranchFilter(req) },
      include: {
        customer: { select: { name: true, phone: true, address: true, email: true } },
        items: { include: { item: { select: { name: true, unit: true } } } },
        order: { select: { orderNumber: true, quoteRef: true } },
      },
      orderBy: { date: 'desc' },
    });
    res.json(invoices);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const getOne = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const invoice = await prisma.salesInvoice.findUnique({
      where: { id: Number(req.params.id) },
      include: {
        customer: true,
        items: { include: { item: { select: { name: true, unit: true, code: true } } } },
        order: { select: { orderNumber: true, quoteRef: true } },
      },
    });
    if (!invoice) { res.status(404).json({ message: 'Not found' }); return; }
    res.json(invoice);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const create = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { date, dueDate, customerId, items, tax, discount, notes, status, orderId, invoiceNumber: customNum } = req.body;
    const invoiceNumber = customNum || await getNextNumber();

    const subtotal = items.reduce((sum: number, i: any) => sum + Number(i.total), 0);
    const total = subtotal + Number(tax || 0) - Number(discount || 0);

    const invoice = await prisma.$transaction(async (tx) => {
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

      // Reduce inventory stock (only for items with itemId)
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
    res.status(201).json(invoice);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const update = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { date, dueDate, customerId, items, tax, discount, notes, status, amountPaid } = req.body;
    const id = Number(req.params.id);

    // Get old items for stock reversal
    const oldInvoice = await prisma.salesInvoice.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!oldInvoice) { res.status(404).json({ message: 'Not found' }); return; }

    const subtotal = items.reduce((sum: number, i: any) => sum + Number(i.total), 0);
    const total = subtotal + Number(tax || 0) - Number(discount || 0);

    const invoice = await prisma.$transaction(async (tx) => {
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
            create: items.map((i: any) => ({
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
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const remove = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    const invoice = await prisma.salesInvoice.findUnique({
      where: { id }, include: { items: true },
    });
    if (!invoice) { res.status(404).json({ message: 'Not found' }); return; }

    await prisma.$transaction(async (tx) => {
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
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

