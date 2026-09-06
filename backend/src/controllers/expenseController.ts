import { Response } from 'express';
import prisma from '../lib/prisma';
import { AuthRequest } from '../middleware/auth';
import { getBranchFilter, getCreateBranchId } from '../utils/branchFilter';

const getNextNumber = async () => {
  const last = await prisma.expense.findFirst({ orderBy: { id: 'desc' } });
  const num = last ? parseInt(last.expenseNumber.replace('EXP-', '')) + 1 : 1;
  return `EXP-${String(num).padStart(5, '0')}`;
};

export const getAll = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { category, from, to } = req.query;
    const where: any = { ...getBranchFilter(req) };
    if (category) where.category = category as string;
    if (from || to) {
      where.date = {};
      if (from) where.date.gte = new Date(from as string);
      if (to)   where.date.lte = new Date(to as string);
    }
    const expenses = await prisma.expense.findMany({
      where,
      include: { bankAccount: { select: { name: true } } },
      orderBy: { date: 'desc' },
    });
    res.json(expenses);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const create = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { date, category, description, amount, bankAccountId, paidTo, reference } = req.body;
    if (!date || !category || !amount || !bankAccountId) {
      res.status(400).json({ message: 'date, category, amount and bankAccountId are required' });
      return;
    }
    const expenseNumber = await getNextNumber();
    const expense = await prisma.expense.create({
      data: {
        expenseNumber,
        date: new Date(date),
        category,
        description: description || null,
        amount: Number(amount),
        bankAccountId: Number(bankAccountId),
        paidTo: paidTo || null,
        reference: reference || null,
        branchId: getCreateBranchId(req),
      },
      include: { bankAccount: { select: { name: true } } },
    });
    await prisma.bankAccount.update({
      where: { id: Number(bankAccountId) },
      data:  { currentBalance: { decrement: Number(amount) } },
    });
    res.status(201).json(expense);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const update = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { date, category, description, amount, bankAccountId, paidTo, reference } = req.body;
    const old = await prisma.expense.findUnique({ where: { id: Number(req.params.id) } });
    if (!old) { res.status(404).json({ message: 'Not found' }); return; }

    await prisma.bankAccount.update({
      where: { id: old.bankAccountId },
      data:  { currentBalance: { increment: old.amount } },
    });

    const expense = await prisma.expense.update({
      where: { id: Number(req.params.id) },
      data: {
        date: new Date(date),
        category,
        description: description || null,
        amount: Number(amount),
        bankAccountId: Number(bankAccountId),
        paidTo: paidTo || null,
        reference: reference || null,
      },
      include: { bankAccount: { select: { name: true } } },
    });

    await prisma.bankAccount.update({
      where: { id: Number(bankAccountId) },
      data:  { currentBalance: { decrement: Number(amount) } },
    });

    res.json(expense);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const migrateCategories = async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const merged = 'লেকার ও পলিস মালামাল';
    const [a, b] = await Promise.all([
      prisma.expense.updateMany({ where: { category: 'পলিস মালামাল' },  data: { category: merged } }),
      prisma.expense.updateMany({ where: { category: 'লেকার মালামাল' }, data: { category: merged } }),
    ]);
    res.json({ updated: a.count + b.count });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const remove = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const old = await prisma.expense.findUnique({ where: { id: Number(req.params.id) } });
    if (!old) { res.status(404).json({ message: 'Not found' }); return; }

    await prisma.expense.delete({ where: { id: Number(req.params.id) } });

    await prisma.bankAccount.update({
      where: { id: old.bankAccountId },
      data:  { currentBalance: { increment: old.amount } },
    });

    res.json({ message: 'Deleted' });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};
