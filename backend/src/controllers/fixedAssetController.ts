import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { getBranchFilter, getCreateBranchId } from '../utils/branchFilter';
import prisma from '../lib/prisma';

const getNextCode = async () => {
  const last = await prisma.fixedAsset.findFirst({ orderBy: { id: 'desc' } });
  const num = last ? parseInt(last.code.replace('FA-', '')) + 1 : 1;
  return `FA-${String(num).padStart(5, '0')}`;
};

export const getAll = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const assets = await prisma.fixedAsset.findMany({
      where: { ...getBranchFilter(req) },
      include: { depreciationEntries: { orderBy: { date: 'desc' } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json(assets);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const getOne = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const asset = await prisma.fixedAsset.findUnique({
      where: { id: Number(req.params.id) },
      include: { depreciationEntries: { orderBy: { date: 'desc' } } },
    });
    if (!asset) { res.status(404).json({ message: 'Not found' }); return; }
    res.json(asset);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const create = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const {
      name, category, purchaseDate, purchasePrice,
      depreciationMethod, usefulLife, residualValue, location, isActive,
    } = req.body;
    const code = await getNextCode();

    const asset = await prisma.fixedAsset.create({
      data: {
        code,
        name,
        category:           category || null,
        purchaseDate:       purchaseDate ? new Date(purchaseDate) : null,
        purchasePrice:      Number(purchasePrice || 0),
        currentValue:       Number(purchasePrice || 0), // starts at purchase price
        depreciationMethod: depreciationMethod || 'Straight Line',
        usefulLife:         Number(usefulLife || 5),
        residualValue:      Number(residualValue || 0),
        location:           location || null,
        isActive:           isActive !== undefined ? Boolean(isActive) : true,
        branchId:           getCreateBranchId(req),
      },
    });
    res.status(201).json(asset);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const update = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const {
      name, category, purchaseDate, purchasePrice, currentValue,
      depreciationMethod, usefulLife, residualValue, location, isActive,
    } = req.body;
    const id = Number(req.params.id);

    const asset = await prisma.fixedAsset.update({
      where: { id },
      data: {
        name,
        category:           category || null,
        purchaseDate:       purchaseDate ? new Date(purchaseDate) : null,
        purchasePrice:      Number(purchasePrice || 0),
        currentValue:       Number(currentValue || 0),
        depreciationMethod: depreciationMethod || 'Straight Line',
        usefulLife:         Number(usefulLife || 5),
        residualValue:      Number(residualValue || 0),
        location:           location || null,
        isActive:           Boolean(isActive),
      },
    });
    res.json(asset);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const remove = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    const asset = await prisma.fixedAsset.findUnique({ where: { id } });
    if (!asset) { res.status(404).json({ message: 'Not found' }); return; }
    // Delete depreciation entries first (no cascade in schema)
    await prisma.depreciationEntry.deleteMany({ where: { assetId: id } });
    await prisma.fixedAsset.delete({ where: { id } });
    res.json({ message: 'Deleted' });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};
