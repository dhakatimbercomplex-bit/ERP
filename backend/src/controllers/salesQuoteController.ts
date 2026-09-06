import { Response } from 'express';
import prisma from '../lib/prisma';
import { AuthRequest } from '../middleware/auth';
import { getBranchFilter, getCreateBranchId } from '../utils/branchFilter';

const getNextNumber = async () => {
  const last = await prisma.salesQuote.findFirst({ orderBy: { id: 'desc' } });
  const num = last ? parseInt(last.quoteNumber.replace('SQ-', '')) + 1 : 1;
  return `SQ-${String(num).padStart(5, '0')}`;
};

export const nextNumber = async (_req: AuthRequest, res: Response): Promise<void> => {
  try { res.json({ number: await getNextNumber() }); }
  catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const getAll = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const quotes = await prisma.salesQuote.findMany({
      where: { ...getBranchFilter(req) },
      include: {
        customer: { select: { name: true, phone: true } },
        items: { include: { item: { select: { name: true, unit: true } } } },
      },
      orderBy: { date: 'desc' },
    });
    res.json(quotes);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const getOne = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const quote = await prisma.salesQuote.findUnique({
      where: { id: Number(req.params.id) },
      include: {
        customer: true,
        items: { include: { item: { select: { name: true, unit: true, code: true } } } },
      },
    });
    if (!quote) { res.status(404).json({ message: 'Not found' }); return; }
    res.json(quote);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const create = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { date, expiryDate, customerId, items, tax, discount, notes, status, quoteNumber: customNum } = req.body;
    const quoteNumber = customNum || await getNextNumber();

    const subtotal = items.reduce((sum: number, i: any) => sum + Number(i.total), 0);
    const total = subtotal + Number(tax || 0) - Number(discount || 0);

    const quote = await prisma.salesQuote.create({
      data: {
        quoteNumber,
        date: new Date(date),
        expiryDate: expiryDate ? new Date(expiryDate) : null,
        customerId: Number(customerId),
        status: status || 'Draft',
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
      include: {
        customer: { select: { name: true } },
        items: { include: { item: { select: { name: true, unit: true } } } },
      },
    });
    res.status(201).json(quote);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const update = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { date, expiryDate, customerId, items, tax, discount, notes, status } = req.body;
    const id = Number(req.params.id);

    const subtotal = items.reduce((sum: number, i: any) => sum + Number(i.total), 0);
    const total = subtotal + Number(tax || 0) - Number(discount || 0);

    // Delete old items then update
    await prisma.salesQuoteItem.deleteMany({ where: { quoteId: id } });

    const quote = await prisma.salesQuote.update({
      where: { id },
      data: {
        date: new Date(date),
        expiryDate: expiryDate ? new Date(expiryDate) : null,
        customerId: Number(customerId),
        status: status || 'Draft',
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
    res.json(quote);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const remove = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    const quote = await prisma.salesQuote.findUnique({ where: { id } });
    if (!quote) { res.status(404).json({ message: 'Not found' }); return; }
    await prisma.salesQuote.delete({ where: { id } });
    res.json({ message: 'Deleted' });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};
