import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { getBranchFilter, getCreateBranchId } from '../utils/branchFilter';
import prisma from '../lib/prisma';

const getNextNumber = async () => {
  const last = await prisma.journalEntry.findFirst({ orderBy: { id: 'desc' } });
  const num = last ? parseInt(last.entryNumber.replace('JE-', '')) + 1 : 1;
  return `JE-${String(num).padStart(5, '0')}`;
};

const lineInclude = {
  account:  { select: { code: true, name: true, type: true } },
  customer: { select: { id: true, name: true } },
  supplier: { select: { id: true, name: true } },
};

export const getAll = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const entries = await prisma.journalEntry.findMany({
      where: { ...getBranchFilter(req) },
      include: { lines: { include: lineInclude } },
      orderBy: { date: 'desc' },
    });
    res.json(entries);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const getOne = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const entry = await prisma.journalEntry.findUnique({
      where: { id: Number(req.params.id) },
      include: { lines: { include: lineInclude } },
    });
    if (!entry) { res.status(404).json({ message: 'Not found' }); return; }
    res.json(entry);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

const mapLine = (l: any) => ({
  accountId:   Number(l.accountId),
  description: l.description || null,
  debit:       Number(l.debit  || 0),
  credit:      Number(l.credit || 0),
  customerId:  l.customerId  ? Number(l.customerId)  : null,
  supplierId:  l.supplierId  ? Number(l.supplierId)  : null,
});

export const create = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { date, description, reference, isPosted, lines } = req.body;

    const totalDebit  = lines.reduce((s: number, l: any) => s + Number(l.debit  || 0), 0);
    const totalCredit = lines.reduce((s: number, l: any) => s + Number(l.credit || 0), 0);
    if (Math.abs(totalDebit - totalCredit) > 0.001) {
      res.status(400).json({ message: `Journal entry is not balanced. Debits: ${totalDebit.toFixed(2)}, Credits: ${totalCredit.toFixed(2)}` });
      return;
    }

    const entryNumber = await getNextNumber();
    const entry = await prisma.journalEntry.create({
      data: {
        entryNumber,
        date:        new Date(date),
        description,
        reference:   reference || null,
        isPosted:    Boolean(isPosted),
        branchId:    getCreateBranchId(req),
        lines: { create: lines.map(mapLine) },
      },
      include: { lines: { include: lineInclude } },
    });
    res.status(201).json(entry);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const update = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { date, description, reference, isPosted, lines } = req.body;
    const id = Number(req.params.id);

    const existing = await prisma.journalEntry.findUnique({ where: { id } });
    if (!existing) { res.status(404).json({ message: 'Not found' }); return; }
    if (existing.isPosted) {
      res.status(400).json({ message: 'Posted entries cannot be edited. Un-post first.' });
      return;
    }

    const totalDebit  = lines.reduce((s: number, l: any) => s + Number(l.debit  || 0), 0);
    const totalCredit = lines.reduce((s: number, l: any) => s + Number(l.credit || 0), 0);
    if (Math.abs(totalDebit - totalCredit) > 0.001) {
      res.status(400).json({ message: `Not balanced. Debits: ${totalDebit.toFixed(2)}, Credits: ${totalCredit.toFixed(2)}` });
      return;
    }

    await prisma.journalLine.deleteMany({ where: { journalId: id } });

    const entry = await prisma.journalEntry.update({
      where: { id },
      data: {
        date:        new Date(date),
        description,
        reference:   reference || null,
        isPosted:    Boolean(isPosted),
        lines: { create: lines.map(mapLine) },
      },
      include: { lines: { include: lineInclude } },
    });
    res.json(entry);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const remove = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    const entry = await prisma.journalEntry.findUnique({ where: { id } });
    if (!entry) { res.status(404).json({ message: 'Not found' }); return; }
    if (entry.isPosted) {
      res.status(400).json({ message: 'Posted entries cannot be deleted. Un-post first.' });
      return;
    }
    await prisma.journalEntry.delete({ where: { id } });
    res.json({ message: 'Deleted' });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const togglePost = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    const entry = await prisma.journalEntry.findUnique({ where: { id } });
    if (!entry) { res.status(404).json({ message: 'Not found' }); return; }
    const updated = await prisma.journalEntry.update({
      where: { id },
      data:  { isPosted: !entry.isPosted },
    });
    res.json(updated);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};
