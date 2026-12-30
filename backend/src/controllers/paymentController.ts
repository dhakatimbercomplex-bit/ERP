import { Response } from 'express';
import prisma from '../lib/prisma';
import { AuthRequest } from '../middleware/auth';
import { getBranchFilter, getCreateBranchId } from '../utils/branchFilter';

const getNextNumber = async () => {
  const last = await prisma.payment.findFirst({ orderBy: { id: 'desc' } });
  const num = last ? parseInt(last.paymentNumber.replace('PAY-', '')) + 1 : 1;
  return `PAY-${String(num).padStart(5, '0')}`;
};

const applyToPurchaseInvoice = async (tx: any, invoiceId: number, delta: number) => {
  const inv = await tx.purchaseInvoice.findUnique({ where: { id: invoiceId } });
  if (!inv) return { applied: 0, excess: delta };
  const balanceDue = inv.total - inv.amountPaid;
  const applied    = Math.min(delta, balanceDue);
  const excess     = delta - applied;
  if (applied !== 0) {
    const newPaid   = Math.max(0, inv.amountPaid + applied);
    const newStatus = newPaid >= inv.total ? 'PAID' : newPaid > 0 ? 'PARTIAL' : inv.status;
    await tx.purchaseInvoice.update({ where: { id: invoiceId }, data: { amountPaid: newPaid, status: newStatus } });
  }
  return { applied, excess };
};

const reversePurchaseInvoicePayment = async (tx: any, invoiceId: number, amount: number) => {
  const inv = await tx.purchaseInvoice.findUnique({ where: { id: invoiceId } });
  if (!inv) return;
  const newPaid   = Math.max(0, inv.amountPaid - amount);
  const newStatus = newPaid >= inv.total ? 'PAID' : newPaid > 0 ? 'PARTIAL'
    : (inv.status === 'PAID' || inv.status === 'PARTIAL') ? 'SENT' : inv.status;
  await tx.purchaseInvoice.update({ where: { id: invoiceId }, data: { amountPaid: newPaid, status: newStatus } });
};

export const getAll = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { employeeId } = req.query;
    const where: any = { ...getBranchFilter(req) };
    if (employeeId) where.employeeId = Number(employeeId);

    const payments = await prisma.payment.findMany({
      where,
      include: {
        bankAccount:     { select: { name: true } },
        supplier:        { select: { name: true, advanceBalance: true } },
        employee:        { select: { name: true, code: true } },
        payslip:         { select: { payslipNumber: true, month: true, year: true } },
        purchaseInvoice: { select: { invoiceNumber: true, total: true, amountPaid: true } },
      },
      orderBy: { date: 'desc' }
    });
    res.json(payments);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const create = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { date, bankAccountId, supplierId, employeeId, payslipId, purchaseInvoiceId, amount, description, reference, paidByCheque, chequeBank, chequeDate } = req.body;
    const paymentNumber = await getNextNumber();
    const amt = Number(amount);

    const payment = await prisma.$transaction(async (tx) => {
      let excessToSupplier = 0;

      if (purchaseInvoiceId) {
        const { excess } = await applyToPurchaseInvoice(tx, Number(purchaseInvoiceId), amt);
        excessToSupplier = excess;
      } else if (supplierId) {
        excessToSupplier = amt;
      }

      if (excessToSupplier > 0 && supplierId) {
        await tx.supplier.update({
          where: { id: Number(supplierId) },
          data:  { advanceBalance: { increment: excessToSupplier } },
        });
      }

      const p = await tx.payment.create({
        data: {
          paymentNumber,
          date:              new Date(date),
          bankAccountId:     Number(bankAccountId),
          supplierId:        supplierId        ? Number(supplierId)        : null,
          employeeId:        employeeId        ? Number(employeeId)        : null,
          payslipId:         payslipId         ? Number(payslipId)         : null,
          purchaseInvoiceId: purchaseInvoiceId ? Number(purchaseInvoiceId) : null,
          amount:      amt,
          description: description || null,
          reference:   reference   || null,
          paidByCheque: Boolean(paidByCheque) || false,
          chequeBank:   paidByCheque ? (chequeBank || null) : null,
          chequeDate:   paidByCheque && chequeDate ? new Date(chequeDate) : null,
          branchId:    getCreateBranchId(req),
        }
      });

      await tx.bankAccount.update({ where: { id: Number(bankAccountId) }, data: { currentBalance: { decrement: amt } } });
      return p;
    });

    res.status(201).json(payment);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const update = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { date, bankAccountId, supplierId, employeeId, payslipId, purchaseInvoiceId, amount, description, reference, paidByCheque, chequeBank, chequeDate } = req.body;
    const old = await prisma.payment.findUnique({ where: { id: Number(req.params.id) } });
    if (!old) { res.status(404).json({ message: 'Not found' }); return; }

    const payment = await prisma.$transaction(async (tx) => {
      // ── Reverse old ──────────────────────────────────────────
      await tx.bankAccount.update({ where: { id: old.bankAccountId }, data: { currentBalance: { increment: old.amount } } });

      if (old.purchaseInvoiceId) {
        const oldInv = await tx.purchaseInvoice.findUnique({ where: { id: old.purchaseInvoiceId } });
        if (oldInv) {
          const applied = Math.min(old.amount, oldInv.total);
          await reversePurchaseInvoicePayment(tx, old.purchaseInvoiceId, applied);
          const excess = old.amount - applied;
          if (excess > 0 && old.supplierId) {
            await tx.supplier.update({ where: { id: old.supplierId }, data: { advanceBalance: { decrement: excess } } });
          }
        }
      } else if (old.supplierId) {
        await tx.supplier.update({ where: { id: old.supplierId }, data: { advanceBalance: { decrement: old.amount } } });
      }

      // ── Apply new ────────────────────────────────────────────
      const amt = Number(amount);
      let excessToSupplier = 0;

      if (purchaseInvoiceId) {
        const { excess } = await applyToPurchaseInvoice(tx, Number(purchaseInvoiceId), amt);
        excessToSupplier = excess;
      } else if (supplierId) {
        excessToSupplier = amt;
      }

      if (excessToSupplier > 0 && supplierId) {
        await tx.supplier.update({ where: { id: Number(supplierId) }, data: { advanceBalance: { increment: excessToSupplier } } });
      }

      const p = await tx.payment.update({
        where: { id: Number(req.params.id) },
        data: {
          date:              new Date(date),
          bankAccountId:     Number(bankAccountId),
          supplierId:        supplierId        ? Number(supplierId)        : null,
          employeeId:        employeeId        ? Number(employeeId)        : null,
          payslipId:         payslipId         ? Number(payslipId)         : null,
          purchaseInvoiceId: purchaseInvoiceId ? Number(purchaseInvoiceId) : null,
          amount:            amt,
          description:       description || null,
          reference:         reference   || null,
        }
      });

      await tx.bankAccount.update({ where: { id: Number(bankAccountId) }, data: { currentBalance: { decrement: amt } } });
      return p;
    });

    res.json(payment);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const remove = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const old = await prisma.payment.findUnique({ where: { id: Number(req.params.id) } });
    if (!old) { res.status(404).json({ message: 'Not found' }); return; }

    await prisma.$transaction(async (tx) => {
      if (old.purchaseInvoiceId) {
        const oldInv = await tx.purchaseInvoice.findUnique({ where: { id: old.purchaseInvoiceId } });
        if (oldInv) {
          const applied = Math.min(old.amount, oldInv.total);
          await reversePurchaseInvoicePayment(tx, old.purchaseInvoiceId, applied);
          const excess = old.amount - applied;
          if (excess > 0 && old.supplierId) {
            await tx.supplier.update({ where: { id: old.supplierId }, data: { advanceBalance: { decrement: excess } } });
          }
        }
      } else if (old.supplierId) {
        await tx.supplier.update({ where: { id: old.supplierId }, data: { advanceBalance: { decrement: old.amount } } });
      }

      await tx.payment.delete({ where: { id: Number(req.params.id) } });
      await tx.bankAccount.update({ where: { id: old.bankAccountId }, data: { currentBalance: { increment: old.amount } } });
    });

    res.json({ message: 'Deleted' });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};
