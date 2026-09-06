import { Response } from 'express';
import prisma from '../lib/prisma';
import { AuthRequest } from '../middleware/auth';
import { getBranchFilter, getCreateBranchId } from '../utils/branchFilter';

const getNextCode = async () => {
  const last = await prisma.customer.findFirst({ orderBy: { id: 'desc' } });
  const num = last ? parseInt(last.code.replace('CUS-', '')) + 1 : 1;
  return `CUS-${String(num).padStart(4, '0')}`;
};

export const getAll = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const customers = await prisma.customer.findMany({
      where: { ...getBranchFilter(req) },
      orderBy: { name: 'asc' },
    });

    // Calculate outstanding for each customer
    const result = await Promise.all(customers.map(async (c) => {
      const [invoices, receipts, creditNotes, journalLines] = await Promise.all([
        prisma.salesInvoice.aggregate({
          where: { customerId: c.id, status: { not: 'CANCELLED' } },
          _sum: { total: true },
        }),
        prisma.receipt.aggregate({
          where: { customerId: c.id },
          _sum: { amount: true },
        }),
        prisma.creditNote.aggregate({
          where: { customerId: c.id, status: 'Approved' },
          _sum: { total: true },
        }),
        prisma.journalLine.aggregate({
          where: { customerId: c.id, journal: { isPosted: true } },
          _sum: { debit: true, credit: true },
        }),
      ]);
      const totalInvoiced    = invoices.    _sum.total   ?? 0;
      const totalReceived    = receipts.    _sum.amount  ?? 0;
      const totalCreditNotes = creditNotes. _sum.total   ?? 0;
      // AR is an asset: debit increases outstanding, credit decreases it
      const journalDebit     = journalLines._sum.debit   ?? 0;
      const journalCredit    = journalLines._sum.credit  ?? 0;
      const outstanding = c.openingBalance + totalInvoiced - totalReceived - totalCreditNotes + journalDebit - journalCredit;
      return { ...c, outstanding };
    }));

    res.json(result);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const getOne = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const customer = await prisma.customer.findUnique({ where: { id: Number(req.params.id) } });
    if (!customer) { res.status(404).json({ message: 'Not found' }); return; }
    res.json(customer);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const create = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name, email, phone, address, creditLimit, openingBalance } = req.body;
    const code = await getNextCode();
    const customer = await prisma.customer.create({
      data: { code, name, email, phone, address, creditLimit: Number(creditLimit) || 0, openingBalance: Number(openingBalance) || 0, branchId: getCreateBranchId(req) }
    });
    res.status(201).json(customer);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const update = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name, email, phone, address, creditLimit, openingBalance, isActive } = req.body;
    const customer = await prisma.customer.update({
      where: { id: Number(req.params.id) },
      data: { name, email, phone, address, creditLimit: Number(creditLimit), openingBalance: Number(openingBalance), isActive }
    });
    res.json(customer);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const remove = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    await prisma.customer.delete({ where: { id: Number(req.params.id) } });
    res.json({ message: 'Deleted' });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const getLedger = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    const customer = await prisma.customer.findUnique({ where: { id } });
    if (!customer) { res.status(404).json({ message: 'Not found' }); return; }

    const [invoices, receipts, creditNotes, journalLines] = await Promise.all([
      prisma.salesInvoice.findMany({
        where: { customerId: id },
        orderBy: { date: 'desc' },
        select: { id: true, invoiceNumber: true, date: true, total: true, amountPaid: true, status: true, dueDate: true }
      }),
      prisma.receipt.findMany({
        where: { customerId: id },
        orderBy: { date: 'desc' },
        select: { id: true, receiptNumber: true, date: true, amount: true, description: true, reference: true }
      }),
      prisma.creditNote.findMany({
        where: { customerId: id },
        orderBy: { date: 'desc' },
        select: { id: true, creditNumber: true, date: true, total: true, status: true, reason: true }
      }),
      prisma.journalLine.findMany({
        where: { customerId: id, journal: { isPosted: true } },
        orderBy: { journal: { date: 'desc' } },
        select: {
          id: true, debit: true, credit: true, description: true,
          journal: { select: { id: true, entryNumber: true, date: true, description: true } },
          account: { select: { code: true, name: true } },
        },
      }),
    ]);

    const totalInvoiced = invoices.reduce((s, i) => s + i.total, 0);
    const totalAmountPaid = invoices.reduce((s, i) => s + i.amountPaid, 0);
    const totalReceived = receipts.reduce((s, r) => s + r.amount, 0);
    // Use whichever is higher: receipts linked to customer OR amountPaid tracked in invoices
    const effectivePaid = Math.max(totalReceived, totalAmountPaid);
    const totalCreditNotes = creditNotes.filter(c => c.status === 'Approved').reduce((s, c) => s + c.total, 0);
    // AR is an asset: debit increases outstanding, credit decreases it
    const journalDebit  = journalLines.reduce((s, l) => s + l.debit,  0);
    const journalCredit = journalLines.reduce((s, l) => s + l.credit, 0);
    const journalNet    = journalDebit - journalCredit;
    const outstanding   = customer.openingBalance + totalInvoiced - effectivePaid - totalCreditNotes + journalNet;

    res.json({ customer, invoices, receipts, creditNotes, journalLines, summary: { totalInvoiced, totalReceived: effectivePaid, totalCreditNotes, journalNet, outstanding } });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};
