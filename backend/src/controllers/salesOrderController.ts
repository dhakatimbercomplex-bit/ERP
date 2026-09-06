import { Response } from 'express';
import prisma from '../lib/prisma';
import { AuthRequest } from '../middleware/auth';
import { getBranchFilter, getCreateBranchId } from '../utils/branchFilter';

const getNextNumber = async () => {
  const last = await prisma.salesOrder.findFirst({ orderBy: { id: 'desc' } });
  const num = last ? parseInt(last.orderNumber.replace('SO-', '')) + 1 : 1;
  return `SO-${String(num).padStart(5, '0')}`;
};

export const nextNumber = async (_req: AuthRequest, res: Response): Promise<void> => {
  try { res.json({ number: await getNextNumber() }); }
  catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const getAll = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const orders = await prisma.salesOrder.findMany({
      where: { ...getBranchFilter(req) },
      include: {
        customer: { select: { name: true, phone: true } },
        items: { include: { item: { select: { name: true, unit: true } } } },
        invoices: { select: { invoiceNumber: true, id: true } },
      },
      orderBy: { date: 'desc' },
    });
    res.json(orders);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const getOne = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const order = await prisma.salesOrder.findUnique({
      where: { id: Number(req.params.id) },
      include: {
        customer: true,
        items: { include: { item: { select: { name: true, unit: true, code: true } } } },
        invoices: { select: { invoiceNumber: true, id: true } },
      },
    });
    if (!order) { res.status(404).json({ message: 'Not found' }); return; }
    res.json(order);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const create = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { date, customerId, items, tax, discount, notes, status, quoteRef, orderNumber: customNum } = req.body;
    const orderNumber = customNum || await getNextNumber();

    const subtotal = items.reduce((sum: number, i: any) => sum + Number(i.total), 0);
    const total = subtotal + Number(tax || 0) - Number(discount || 0);

    const order = await prisma.salesOrder.create({
      data: {
        orderNumber,
        date: new Date(date),
        customerId: Number(customerId),
        status: status || 'DRAFT',
        subtotal,
        tax: Number(tax || 0),
        discount: Number(discount || 0),
        total,
        notes,
        quoteRef: quoteRef || null,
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
      include: {
        customer: { select: { name: true } },
        items: { include: { item: { select: { name: true, unit: true } } } },
      },
    });
    res.status(201).json(order);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const update = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { date, customerId, items, tax, discount, notes, status } = req.body;
    const id = Number(req.params.id);

    const subtotal = items.reduce((sum: number, i: any) => sum + Number(i.total), 0);
    const total = subtotal + Number(tax || 0) - Number(discount || 0);

    await prisma.salesOrderItem.deleteMany({ where: { orderId: id } });

    const order = await prisma.salesOrder.update({
      where: { id },
      data: {
        date: new Date(date),
        customerId: Number(customerId),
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
      include: {
        customer: { select: { name: true } },
        items: { include: { item: { select: { name: true, unit: true } } } },
      },
    });
    res.json(order);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const remove = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    const order = await prisma.salesOrder.findUnique({ where: { id } });
    if (!order) { res.status(404).json({ message: 'Not found' }); return; }
    await prisma.salesOrder.delete({ where: { id } });
    res.json({ message: 'Deleted' });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};
