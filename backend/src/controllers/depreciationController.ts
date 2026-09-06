import { Request, Response } from 'express';
import prisma from '../lib/prisma';

export const getAll = async (req: Request, res: Response): Promise<void> => {
  try {
    const where = req.query.assetId ? { assetId: Number(req.query.assetId) } : {};
    const entries = await prisma.depreciationEntry.findMany({
      where,
      include: { asset: { select: { code: true, name: true, category: true } } },
      orderBy: { date: 'desc' },
    });
    res.json(entries);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const create = async (req: Request, res: Response): Promise<void> => {
  try {
    const { assetId, date, amount, notes } = req.body;

    const asset = await prisma.fixedAsset.findUnique({ where: { id: Number(assetId) } });
    if (!asset) { res.status(404).json({ message: 'Asset not found' }); return; }

    const newBookValue = Math.max(asset.currentValue - Number(amount), asset.residualValue);

    const entry = await prisma.$transaction(async (tx) => {
      const e = await tx.depreciationEntry.create({
        data: {
          assetId:   Number(assetId),
          date:      new Date(date),
          amount:    Number(amount),
          bookValue: newBookValue,
          notes:     notes || null,
        },
        include: { asset: { select: { code: true, name: true, category: true } } },
      });
      // Update asset's current value
      await tx.fixedAsset.update({
        where: { id: Number(assetId) },
        data:  { currentValue: newBookValue },
      });
      return e;
    });

    res.status(201).json(entry);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const update = async (req: Request, res: Response): Promise<void> => {
  try {
    const { date, amount, notes } = req.body;
    const id = Number(req.params.id);

    const existing = await prisma.depreciationEntry.findUnique({ where: { id } });
    if (!existing) { res.status(404).json({ message: 'Not found' }); return; }

    const asset = await prisma.fixedAsset.findUnique({ where: { id: existing.assetId } });
    if (!asset) { res.status(404).json({ message: 'Asset not found' }); return; }

    // Reverse old entry, apply new one
    const restoredValue  = asset.currentValue + existing.amount; // undo old depreciation
    const newBookValue   = Math.max(restoredValue - Number(amount), asset.residualValue);

    const entry = await prisma.$transaction(async (tx) => {
      const e = await tx.depreciationEntry.update({
        where: { id },
        data: {
          date:      new Date(date),
          amount:    Number(amount),
          bookValue: newBookValue,
          notes:     notes || null,
        },
        include: { asset: { select: { code: true, name: true, category: true } } },
      });
      await tx.fixedAsset.update({
        where: { id: existing.assetId },
        data:  { currentValue: newBookValue },
      });
      return e;
    });

    res.json(entry);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const remove = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    const entry = await prisma.depreciationEntry.findUnique({ where: { id } });
    if (!entry) { res.status(404).json({ message: 'Not found' }); return; }

    await prisma.$transaction(async (tx) => {
      // Restore book value
      await tx.fixedAsset.update({
        where: { id: entry.assetId },
        data:  { currentValue: { increment: entry.amount } },
      });
      await tx.depreciationEntry.delete({ where: { id } });
    });

    res.json({ message: 'Deleted' });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};
