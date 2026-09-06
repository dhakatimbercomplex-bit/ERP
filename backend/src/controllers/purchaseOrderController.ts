import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { getBranchFilter, getCreateBranchId } from '../utils/branchFilter';
import prisma from '../lib/prisma';

const getNextNumber = async () => {
  const last = await prisma.purchaseOrder.findFirst({ orderBy: { id: 'desc' } });
  const num = last ? parseInt(last.orderNumber.replace('PO-', '')) + 1 : 1;
  return `PO-${String(num).padStart(5, '0')}`;
};

export const getAll = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const orders = await prisma.purchaseOrder.findMany({
      where: { ...getBranchFilter(req) },
      include: {
        supplier: { select: { name: true, phone: true } },
        items: { include: { item: { select: { name: true, unit: true } } } },
      },
      orderBy: { date: 'desc' },
    });
    res.json(orders);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const getOne = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const order = await prisma.purchaseOrder.findUnique({
      where: { id: Number(req.params.id) },
      include: {
        supplier: true,
        items: { include: { item: { select: { name: true, unit: true, code: true } } } },
      },
    });
    if (!order) { res.status(404).json({ message: 'Not found' }); return; }
    res.json(order);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const create = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { date, expectedDate, supplierId, items, tax, discount, notes, status } = req.body;
    const orderNumber = await getNextNumber();

    const subtotal = items.reduce((sum: number, i: any) => sum + Number(i.total), 0);
    const total = subtotal + Number(tax || 0) - Number(discount || 0);

    const order = await prisma.purchaseOrder.create({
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
        branchId: getCreateBranchId(req),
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
    res.status(201).json(order);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const update = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { date, expectedDate, supplierId, items, tax, discount, notes, status } = req.body;
    const id = Number(req.params.id);

    const existing = await prisma.purchaseOrder.findUnique({ where: { id } });
    if (!existing) { res.status(404).json({ message: 'Not found' }); return; }

    const subtotal = items.reduce((sum: number, i: any) => sum + Number(i.total), 0);
    const total = subtotal + Number(tax || 0) - Number(discount || 0);

    // Delete old items then recreate
    await prisma.purchaseOrderItem.deleteMany({ where: { orderId: id } });

    const order = await prisma.purchaseOrder.update({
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
    res.json(order);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const remove = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    const order = await prisma.purchaseOrder.findUnique({ where: { id } });
    if (!order) { res.status(404).json({ message: 'Not found' }); return; }
    await prisma.purchaseOrder.delete({ where: { id } });
    res.json({ message: 'Deleted' });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};
