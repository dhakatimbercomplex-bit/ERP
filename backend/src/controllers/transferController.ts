import { Response } from 'express';
import prisma from '../lib/prisma';
import { AuthRequest } from '../middleware/auth';
import { getBranchFilter, getCreateBranchId } from '../utils/branchFilter';

const getNextNumber = async () => {
  const last = await prisma.interAccountTransfer.findFirst({ orderBy: { id: 'desc' } });
  const num = last ? parseInt(last.transferNumber.replace('TRF-', '')) + 1 : 1;
  return `TRF-${String(num).padStart(5, '0')}`;
};

export const getAll = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const transfers = await prisma.interAccountTransfer.findMany({
      where: { ...getBranchFilter(req) },
      include: { fromAccount: { select: { name: true } }, toAccount: { select: { name: true } } },
      orderBy: { date: 'desc' }
    });
    res.json(transfers);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const create = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { date, fromAccountId, toAccountId, amount, description } = req.body;
    if (fromAccountId === toAccountId) { res.status(400).json({ message: 'Cannot transfer to same account' }); return; }
    const transferNumber = await getNextNumber();
    const transfer = await prisma.$transaction(async (tx) => {
      const t = await tx.interAccountTransfer.create({
        data: {
          transferNumber,
          date: new Date(date),
          fromAccountId: Number(fromAccountId),
          toAccountId: Number(toAccountId),
          amount: Number(amount),
          description,
          branchId: getCreateBranchId(req),
        }
      });
      await tx.bankAccount.update({ where: { id: Number(fromAccountId) }, data: { currentBalance: { decrement: Number(amount) } } });
      await tx.bankAccount.update({ where: { id: Number(toAccountId) }, data: { currentBalance: { increment: Number(amount) } } });
      return t;
    });
    res.status(201).json(transfer);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const remove = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const old = await prisma.interAccountTransfer.findUnique({ where: { id: Number(req.params.id) } });
    if (!old) { res.status(404).json({ message: 'Not found' }); return; }
    await prisma.$transaction(async (tx) => {
      await tx.interAccountTransfer.delete({ where: { id: Number(req.params.id) } });
      await tx.bankAccount.update({ where: { id: old.fromAccountId }, data: { currentBalance: { increment: old.amount } } });
      await tx.bankAccount.update({ where: { id: old.toAccountId }, data: { currentBalance: { decrement: old.amount } } });
    });
    res.json({ message: 'Deleted' });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};
