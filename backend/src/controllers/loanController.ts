import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { getBranchFilter, getCreateBranchId } from '../utils/branchFilter';
import prisma from '../lib/prisma';

const getNextLoanNumber = async () => {
  const last = await prisma.loan.findFirst({ orderBy: { id: 'desc' } });
  const num = last ? parseInt(last.loanNumber.replace('LOAN-', '')) + 1 : 1;
  return `LOAN-${String(num).padStart(5, '0')}`;
};

const getNextRepaymentNumber = async () => {
  const last = await prisma.loanRepayment.findFirst({ orderBy: { id: 'desc' } });
  const num = last ? parseInt(last.repaymentNumber.replace('RPAY-', '')) + 1 : 1;
  return `RPAY-${String(num).padStart(5, '0')}`;
};

// ── Loans ──────────────────────────────────────────────────

export const getAll = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { type, status, employeeId } = req.query;
    const where: any = { ...getBranchFilter(req) };
    if (type)   where.type   = type as string;
    if (status) where.status = status as string;
    if (employeeId) where.employeeId = Number(employeeId);

    const loans = await prisma.loan.findMany({
      where,
      include: {
        bankAccount: { select: { name: true } },
        employee:    { select: { id: true, name: true, code: true } },
        repayments:  { include: { bankAccount: { select: { name: true } } } },
      },
      orderBy: { startDate: 'desc' },
    });

    // Calculate outstanding for each loan
    const result = loans.map(loan => {
      const totalRepaid = loan.repayments.reduce((s, r) => s + r.amount, 0);
      const outstanding = loan.principalAmount - loan.repayments.reduce((s, r) => s + r.principal, 0);
      return { ...loan, totalRepaid, outstanding };
    });

    res.json(result);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const getOne = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const loan = await prisma.loan.findUnique({
      where: { id: Number(req.params.id) },
      include: {
        bankAccount: { select: { name: true } },
        employee:    { select: { id: true, name: true, code: true } },
        repayments: {
          include: { bankAccount: { select: { name: true } } },
          orderBy: { date: 'desc' },
        },
      },
    });
    if (!loan) { res.status(404).json({ message: 'Not found' }); return; }

    const totalRepaid   = loan.repayments.reduce((s, r) => s + r.amount, 0);
    const totalPrincipal = loan.repayments.reduce((s, r) => s + r.principal, 0);
    const totalInterest  = loan.repayments.reduce((s, r) => s + r.interest, 0);
    const outstanding   = loan.principalAmount - totalPrincipal;

    res.json({ ...loan, totalRepaid, totalPrincipal, totalInterest, outstanding });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const create = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { type, partyName, partyType, principalAmount, interestRate, weeklyDeduction, startDate, dueDate, bankAccountId, description, isOpeningBalance, employeeId } = req.body;

    if (!type || !partyName || !principalAmount || !startDate || !bankAccountId) {
      res.status(400).json({ message: 'type, partyName, principalAmount, startDate, bankAccountId are required' });
      return;
    }

    const loanNumber = await getNextLoanNumber();
    const loan = await prisma.loan.create({
      data: {
        loanNumber,
        type,
        partyName,
        partyType:        partyType        || 'Person',
        employeeId:       employeeId       ? Number(employeeId) : null,
        principalAmount:  Number(principalAmount),
        interestRate:     Number(interestRate || 0),
        weeklyDeduction:  Number(weeklyDeduction || 0),
        startDate:        new Date(startDate),
        dueDate:          dueDate ? new Date(dueDate) : null,
        bankAccountId:    Number(bankAccountId),
        description:      description || null,
        isOpeningBalance: Boolean(isOpeningBalance),
        status:           'Active',
        branchId:         getCreateBranchId(req),
      },
      include: {
        bankAccount: { select: { name: true } },
        employee:    { select: { id: true, name: true, code: true } },
      },
    });

    // Opening balance loans do NOT affect bank balance (money already moved in the past)
    if (!isOpeningBalance) {
      const balanceChange = type === 'received'
        ? { increment: Number(principalAmount) }
        : { decrement: Number(principalAmount) };
      await prisma.bankAccount.update({
        where: { id: Number(bankAccountId) },
        data:  { currentBalance: balanceChange },
      });
    }

    res.status(201).json(loan);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const update = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { partyName, partyType, interestRate, weeklyDeduction, dueDate, description } = req.body;
    const id = Number(req.params.id);

    const loan = await prisma.loan.update({
      where: { id },
      data: {
        partyName,
        partyType:        partyType        || 'Person',
        interestRate:     Number(interestRate || 0),
        weeklyDeduction:  weeklyDeduction !== undefined ? Number(weeklyDeduction || 0) : undefined,
        dueDate:          dueDate ? new Date(dueDate) : null,
        description:      description || null,
      },
      include: { bankAccount: { select: { name: true } } },
    });
    res.json(loan);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const remove = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    const loan = await prisma.loan.findUnique({
      where: { id },
      include: { repayments: true },
    });
    if (!loan) { res.status(404).json({ message: 'Not found' }); return; }
    if (loan.repayments.length > 0) {
      res.status(400).json({ message: 'Cannot delete loan with repayments. Delete repayments first.' });
      return;
    }

    await prisma.loan.delete({ where: { id } });

    // Reverse bank balance change
    const balanceChange = loan.type === 'received'
      ? { decrement: loan.principalAmount }
      : { increment: loan.principalAmount };

    await prisma.bankAccount.update({
      where: { id: loan.bankAccountId },
      data:  { currentBalance: balanceChange },
    });

    res.json({ message: 'Deleted' });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

// ── Repayments ─────────────────────────────────────────────

export const addRepayment = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const loanId = Number(req.params.id);
    const { date, amount, principal, interest, bankAccountId, description } = req.body;

    const loan = await prisma.loan.findUnique({ where: { id: loanId } });
    if (!loan) { res.status(404).json({ message: 'Loan not found' }); return; }

    const repaymentNumber = await getNextRepaymentNumber();
    const amt  = Number(amount);
    const inte = Number(interest  || 0);
    // If principal not provided or 0, treat full amount minus interest as principal
    let prin = Number(principal || 0);
    if (prin === 0) prin = amt - inte;

    const repayment = await prisma.loanRepayment.create({
      data: {
        repaymentNumber,
        loanId,
        date:          new Date(date),
        amount:        amt,
        principal:     prin,
        interest:      inte,
        bankAccountId: bankAccountId ? Number(bankAccountId) : null,
        description:   description || null,
      },
      include: { bankAccount: { select: { name: true } } },
    });

    // Repayment:
    // Loan received → repaying → bank decreases (paying back)
    // Loan given    → receiving repayment → bank increases
    const balanceChange = loan.type === 'received'
      ? { decrement: Number(amount) }
      : { increment: Number(amount) };

    await prisma.bankAccount.update({
      where: { id: Number(bankAccountId) },
      data:  { currentBalance: balanceChange },
    });

    // Update loan status
    const allRepayments = await prisma.loanRepayment.findMany({ where: { loanId } });
    const totalPrincipalPaid = allRepayments.reduce((s, r) => s + r.principal, 0);
    let newStatus = 'Active';
    if (totalPrincipalPaid >= loan.principalAmount - 0.01) newStatus = 'Paid';
    else if (totalPrincipalPaid > 0) newStatus = 'Partial';

    await prisma.loan.update({ where: { id: loanId }, data: { status: newStatus } });

    res.status(201).json(repayment);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const updateRepayment = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const repaymentId = Number(req.params.repaymentId);
    const { date, amount, principal, interest, bankAccountId, description } = req.body;

    const old = await prisma.loanRepayment.findUnique({ where: { id: repaymentId } });
    if (!old) { res.status(404).json({ message: 'Not found' }); return; }

    const loan = await prisma.loan.findUnique({ where: { id: old.loanId } });
    if (!loan) { res.status(404).json({ message: 'Loan not found' }); return; }

    const newAmt  = Number(amount);
    const newInte = Number(interest  || 0);
    let   newPrin = Number(principal || 0);
    if (newPrin === 0) newPrin = newAmt - newInte;

    // Reverse old bank balance change
    if (old.bankAccountId) {
      const oldReverse = loan.type === 'received'
        ? { increment: old.amount }
        : { decrement: old.amount };
      await prisma.bankAccount.update({ where: { id: old.bankAccountId }, data: { currentBalance: oldReverse } });
    }

    // Apply new bank balance change
    const newBankId = bankAccountId ? Number(bankAccountId) : null;
    if (newBankId) {
      const newChange = loan.type === 'received'
        ? { decrement: newAmt }
        : { increment: newAmt };
      await prisma.bankAccount.update({ where: { id: newBankId }, data: { currentBalance: newChange } });
    }

    const repayment = await prisma.loanRepayment.update({
      where: { id: repaymentId },
      data: {
        date:          new Date(date),
        amount:        newAmt,
        principal:     newPrin,
        interest:      newInte,
        bankAccountId: newBankId,
        description:   description || null,
      },
      include: { bankAccount: { select: { name: true } } },
    });

    // Recalculate loan status
    const allRepayments = await prisma.loanRepayment.findMany({ where: { loanId: old.loanId } });
    const totalPrincipalPaid = allRepayments.reduce((s, r) => s + r.principal, 0);
    let newStatus = 'Active';
    if (totalPrincipalPaid >= loan.principalAmount - 0.01) newStatus = 'Paid';
    else if (totalPrincipalPaid > 0) newStatus = 'Partial';
    await prisma.loan.update({ where: { id: old.loanId }, data: { status: newStatus } });

    res.json(repayment);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

// ── Auto weekly deduction ────────────────────────────────────
export const processWeeklyDeductions = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const employeeId = req.query.employeeId ? Number(req.query.employeeId) : (req.body?.employeeId ? Number(req.body.employeeId) : null);
    const where: any = { ...getBranchFilter(req), status: { not: 'Paid' }, weeklyDeduction: { gt: 0 } };
    if (employeeId) where.employeeId = employeeId;
    const loans = await prisma.loan.findMany({
      where,
      include: { repayments: true },
    });

    const results: any[] = [];
    for (const loan of loans) {
      const totalPrincipalPaid = loan.repayments.reduce((s, r) => s + r.principal, 0);
      const outstanding = loan.principalAmount - totalPrincipalPaid;
      if (outstanding <= 0.01) continue;
      const amt = Math.min(loan.weeklyDeduction, outstanding);

      const repaymentNumber = await getNextRepaymentNumber();
      const repayment = await prisma.loanRepayment.create({
        data: {
          repaymentNumber,
          loanId: loan.id,
          date: new Date(),
          amount: amt,
          principal: amt,
          interest: 0,
          bankAccountId: loan.bankAccountId,
          description: 'Auto weekly deduction',
        },
      });

      // bank balance change
      const balanceChange = loan.type === 'received'
        ? { decrement: amt }
        : { increment: amt };
      await prisma.bankAccount.update({
        where: { id: loan.bankAccountId },
        data: { currentBalance: balanceChange },
      });

      // recalc status
      const allRepayments = await prisma.loanRepayment.findMany({ where: { loanId: loan.id } });
      const totalPaid = allRepayments.reduce((s, r) => s + r.principal, 0);
      let newStatus = 'Active';
      if (totalPaid >= loan.principalAmount - 0.01) newStatus = 'Paid';
      else if (totalPaid > 0) newStatus = 'Partial';
      await prisma.loan.update({ where: { id: loan.id }, data: { status: newStatus } });

      results.push({ loanId: loan.id, loanNumber: loan.loanNumber, partyName: loan.partyName, amount: amt, status: newStatus });
    }

    res.json({ processed: results.length, results });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const deleteRepayment = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const repaymentId = Number(req.params.repaymentId);
    const repayment = await prisma.loanRepayment.findUnique({ where: { id: repaymentId } });
    if (!repayment) { res.status(404).json({ message: 'Not found' }); return; }

    await prisma.loanRepayment.delete({ where: { id: repaymentId } });

    // Reverse bank balance
    const loan = await prisma.loan.findUnique({ where: { id: repayment.loanId } });
    const balanceChange = loan!.type === 'received'
      ? { increment: repayment.amount }
      : { decrement: repayment.amount };

    if (repayment.bankAccountId) {
      await prisma.bankAccount.update({
        where: { id: repayment.bankAccountId },
        data:  { currentBalance: balanceChange },
      });
    }

    // Recalculate status
    const remaining = await prisma.loanRepayment.findMany({ where: { loanId: repayment.loanId } });
    const totalPrincipalPaid = remaining.reduce((s, r) => s + r.principal, 0);
    let newStatus = 'Active';
    if (totalPrincipalPaid >= loan!.principalAmount - 0.01) newStatus = 'Paid';
    else if (totalPrincipalPaid > 0) newStatus = 'Partial';

    await prisma.loan.update({ where: { id: repayment.loanId }, data: { status: newStatus } });

    res.json({ message: 'Deleted' });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};
