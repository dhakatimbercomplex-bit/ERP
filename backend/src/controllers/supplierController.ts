import { Response } from 'express';
import prisma from '../lib/prisma';
import { AuthRequest } from '../middleware/auth';
import { getBranchFilter, getCreateBranchId } from '../utils/branchFilter';

const getNextCode = async () => {
  const last = await prisma.supplier.findFirst({ orderBy: { id: 'desc' } });
  const num = last ? parseInt(last.code.replace('SUP-', '')) + 1 : 1;
  return `SUP-${String(num).padStart(4, '0')}`;
};

export const getAll = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const suppliers = await prisma.supplier.findMany({
      where: { ...getBranchFilter(req) },
      orderBy: { name: 'asc' },
    });

    // Calculate outstanding for each supplier
    const result = await Promise.all(suppliers.map(async (s) => {
      const [invoices, payments, debitNotes, journalLines] = await Promise.all([
        prisma.purchaseInvoice.aggregate({
          where: { supplierId: s.id, status: { not: 'CANCELLED' } },
          _sum: { total: true },
        }),
        prisma.payment.aggregate({
          where: { supplierId: s.id },
          _sum: { amount: true },
        }),
        prisma.debitNote.aggregate({
          where: { supplierId: s.id, status: 'Approved' },
          _sum: { total: true },
        }),
        prisma.journalLine.aggregate({
          where: { supplierId: s.id, journal: { isPosted: true } },
          _sum: { debit: true, credit: true },
        }),
      ]);
      const totalPurchased  = invoices._sum.total      ?? 0;
      const totalPaid       = payments._sum.amount     ?? 0;
      const totalDebitNotes = debitNotes._sum.total    ?? 0;
      // AP is a liability: credit increases outstanding, debit decreases it
      const journalDebit    = journalLines._sum.debit  ?? 0;
      const journalCredit   = journalLines._sum.credit ?? 0;
      const outstanding = s.openingBalance + totalPurchased - totalPaid - totalDebitNotes + journalCredit - journalDebit;
      return { ...s, outstanding };
    }));

    res.json(result);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const getOne = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const supplier = await prisma.supplier.findUnique({ where: { id: Number(req.params.id) } });
    if (!supplier) { res.status(404).json({ message: 'Not found' }); return; }
    res.json(supplier);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const create = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name, email, phone, address, openingBalance } = req.body;
    const code = await getNextCode();
    const supplier = await prisma.supplier.create({
      data: { code, name, email, phone, address, openingBalance: Number(openingBalance) || 0, branchId: getCreateBranchId(req) }
    });
    res.status(201).json(supplier);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const update = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name, email, phone, address, openingBalance, isActive } = req.body;
    const supplier = await prisma.supplier.update({
      where: { id: Number(req.params.id) },
      data: { name, email, phone, address, openingBalance: Number(openingBalance), isActive }
    });
    res.json(supplier);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const remove = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    await prisma.supplier.delete({ where: { id: Number(req.params.id) } });
    res.json({ message: 'Deleted' });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const getLedger = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    const supplier = await prisma.supplier.findUnique({ where: { id } });
    if (!supplier) { res.status(404).json({ message: 'Not found' }); return; }

    const [invoices, payments, debitNotes, journalLines] = await Promise.all([
      prisma.purchaseInvoice.findMany({
        where: { supplierId: id },
        orderBy: { date: 'desc' },
        select: { id: true, invoiceNumber: true, date: true, total: true, amountPaid: true, status: true, dueDate: true }
      }),
      prisma.payment.findMany({
        where: { supplierId: id },
        orderBy: { date: 'desc' },
        select: { id: true, paymentNumber: true, date: true, amount: true, description: true, reference: true }
      }),
      prisma.debitNote.findMany({
        where: { supplierId: id },
        orderBy: { date: 'desc' },
        select: { id: true, debitNumber: true, date: true, total: true, status: true, reason: true }
      }),
      prisma.journalLine.findMany({
        where: { supplierId: id, journal: { isPosted: true } },
        orderBy: { journal: { date: 'desc' } },
        select: {
          id: true, debit: true, credit: true, description: true,
          journal: { select: { id: true, entryNumber: true, date: true, description: true } },
          account: { select: { code: true, name: true } },
        },
      }),
    ]);

    const totalPurchased = invoices.reduce((s, i) => s + i.total, 0);
    const totalAmountPaid = invoices.reduce((s, i) => s + i.amountPaid, 0);
    const totalPaid = payments.reduce((s, p) => s + p.amount, 0);
    // Use whichever is higher: payments linked to supplier OR amountPaid tracked in invoices
    const effectivePaid = Math.max(totalPaid, totalAmountPaid);
    const totalDebitNotes = debitNotes.filter(d => d.status === 'Approved').reduce((s, d) => s + d.total, 0);
    // AP is a liability: credit increases outstanding, debit decreases it
    const journalDebit  = journalLines.reduce((s, l) => s + l.debit,  0);
    const journalCredit = journalLines.reduce((s, l) => s + l.credit, 0);
    const journalNet    = journalCredit - journalDebit;
    const outstanding   = supplier.openingBalance + totalPurchased - effectivePaid - totalDebitNotes + journalNet;

    res.json({ supplier, invoices, payments, debitNotes, journalLines, summary: { totalPurchased, totalPaid: effectivePaid, totalDebitNotes, journalNet, outstanding } });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};
