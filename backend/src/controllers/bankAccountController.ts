import { Response } from 'express';
import prisma from '../lib/prisma';
import { AuthRequest } from '../middleware/auth';
import { getBranchFilter, getCreateBranchId } from '../utils/branchFilter';

export const getAll = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const accounts = await prisma.bankAccount.findMany({
      where: { ...getBranchFilter(req) },
      orderBy: { createdAt: 'asc' },
    });
    res.json(accounts);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const getOne = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const account = await prisma.bankAccount.findUnique({ where: { id: Number(req.params.id) } });
    if (!account) { res.status(404).json({ message: 'Not found' }); return; }
    res.json(account);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const create = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name, accountNumber, bankName, branchName, type, openingBalance, currency } = req.body;
    const account = await prisma.bankAccount.create({
      data: {
        name, accountNumber, bankName, branchName,
        type: type || 'Bank',
        openingBalance: Number(openingBalance) || 0,
        currentBalance: Number(openingBalance) || 0,
        currency: currency || 'BDT',
        branchId: getCreateBranchId(req),
      }
    });
    res.status(201).json(account);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const update = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name, accountNumber, bankName, branchName, type, currency, isActive } = req.body;
    const account = await prisma.bankAccount.update({
      where: { id: Number(req.params.id) },
      data: { name, accountNumber, bankName, branchName, type, currency, isActive }
    });
    res.json(account);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const remove = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    await prisma.bankAccount.delete({ where: { id: Number(req.params.id) } });
    res.json({ message: 'Deleted' });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};
