import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { getBranchFilter, getCreateBranchId } from '../utils/branchFilter';
import prisma from '../lib/prisma';

const getNextNumber = async () => {
  const last = await prisma.inventoryTransfer.findFirst({ orderBy: { id: 'desc' } });
  const num = last ? parseInt(last.transferNumber.replace('IT-', '')) + 1 : 1;
  return `IT-${String(num).padStart(5, '0')}`;
};

export const getAll = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const transfers = await prisma.inventoryTransfer.findMany({
      where: { ...getBranchFilter(req) },
      include: {
        items: {
          include: { item: { select: { name: true, unit: true, code: true } } },
        },
      },
      orderBy: { date: 'desc' },
    });
    res.json(transfers);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const getOne = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const transfer = await prisma.inventoryTransfer.findUnique({
      where: { id: Number(req.params.id) },
      include: {
        items: {
          include: { item: { select: { name: true, unit: true, code: true } } },
        },
      },
    });
    if (!transfer) { res.status(404).json({ message: 'Not found' }); return; }
    res.json(transfer);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const create = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { date, fromLocation, toLocation, notes, items } = req.body;
    const transferNumber = await getNextNumber();

    const transfer = await prisma.inventoryTransfer.create({
      data: {
        transferNumber,
        date:         new Date(date),
        fromLocation: fromLocation.trim(),
        toLocation:   toLocation.trim(),
        notes:        notes || null,
        branchId:     getCreateBranchId(req),
        items: {
          create: items.map((i: any) => ({
            itemId:   Number(i.itemId),
            quantity: Number(i.quantity),
          })),
        },
      },
      include: {
        items: { include: { item: { select: { name: true, unit: true } } } },
      },
    });
    res.status(201).json(transfer);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const update = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { date, fromLocation, toLocation, notes, items } = req.body;
    const id = Number(req.params.id);

    await prisma.inventoryTransferItem.deleteMany({ where: { transferId: id } });

    const transfer = await prisma.inventoryTransfer.update({
      where: { id },
      data: {
        date:         new Date(date),
        fromLocation: fromLocation.trim(),
        toLocation:   toLocation.trim(),
        notes:        notes || null,
        items: {
          create: items.map((i: any) => ({
            itemId:   Number(i.itemId),
            quantity: Number(i.quantity),
          })),
        },
      },
      include: {
        items: { include: { item: { select: { name: true, unit: true } } } },
      },
    });
    res.json(transfer);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const remove = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    const transfer = await prisma.inventoryTransfer.findUnique({ where: { id } });
    if (!transfer) { res.status(404).json({ message: 'Not found' }); return; }
    await prisma.inventoryTransfer.delete({ where: { id } });
    res.json({ message: 'Deleted' });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};
