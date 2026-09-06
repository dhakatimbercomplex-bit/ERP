"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteRepayment = exports.updateRepayment = exports.addRepayment = exports.remove = exports.update = exports.create = exports.getOne = exports.getAll = void 0;
const branchFilter_1 = require("../utils/branchFilter");
const prisma_1 = __importDefault(require("../lib/prisma"));
const getNextLoanNumber = async () => {
    const last = await prisma_1.default.loan.findFirst({ orderBy: { id: 'desc' } });
    const num = last ? parseInt(last.loanNumber.replace('LOAN-', '')) + 1 : 1;
    return `LOAN-${String(num).padStart(5, '0')}`;
};
const getNextRepaymentNumber = async () => {
    const last = await prisma_1.default.loanRepayment.findFirst({ orderBy: { id: 'desc' } });
    const num = last ? parseInt(last.repaymentNumber.replace('RPAY-', '')) + 1 : 1;
    return `RPAY-${String(num).padStart(5, '0')}`;
};
// ── Loans ──────────────────────────────────────────────────
const getAll = async (req, res) => {
    try {
        const { type, status } = req.query;
        const where = { ...(0, branchFilter_1.getBranchFilter)(req) };
        if (type)
            where.type = type;
        if (status)
            where.status = status;
        const loans = await prisma_1.default.loan.findMany({
            where,
            include: {
                bankAccount: { select: { name: true } },
                employee: { select: { id: true, name: true, code: true } },
                repayments: true,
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
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getAll = getAll;
const getOne = async (req, res) => {
    try {
        const loan = await prisma_1.default.loan.findUnique({
            where: { id: Number(req.params.id) },
            include: {
                bankAccount: { select: { name: true } },
                employee: { select: { id: true, name: true, code: true } },
                repayments: {
                    include: { bankAccount: { select: { name: true } } },
                    orderBy: { date: 'desc' },
                },
            },
        });
        if (!loan) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        const totalRepaid = loan.repayments.reduce((s, r) => s + r.amount, 0);
        const totalPrincipal = loan.repayments.reduce((s, r) => s + r.principal, 0);
        const totalInterest = loan.repayments.reduce((s, r) => s + r.interest, 0);
        const outstanding = loan.principalAmount - totalPrincipal;
        res.json({ ...loan, totalRepaid, totalPrincipal, totalInterest, outstanding });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getOne = getOne;
const create = async (req, res) => {
    try {
        const { type, partyName, partyType, principalAmount, interestRate, startDate, dueDate, bankAccountId, description, isOpeningBalance, employeeId } = req.body;
        if (!type || !partyName || !principalAmount || !startDate || !bankAccountId) {
            res.status(400).json({ message: 'type, partyName, principalAmount, startDate, bankAccountId are required' });
            return;
        }
        const loanNumber = await getNextLoanNumber();
        const loan = await prisma_1.default.loan.create({
            data: {
                loanNumber,
                type,
                partyName,
                partyType: partyType || 'Person',
                employeeId: employeeId ? Number(employeeId) : null,
                principalAmount: Number(principalAmount),
                interestRate: Number(interestRate || 0),
                startDate: new Date(startDate),
                dueDate: dueDate ? new Date(dueDate) : null,
                bankAccountId: Number(bankAccountId),
                description: description || null,
                isOpeningBalance: Boolean(isOpeningBalance),
                status: 'Active',
                branchId: (0, branchFilter_1.getCreateBranchId)(req),
            },
            include: {
                bankAccount: { select: { name: true } },
                employee: { select: { id: true, name: true, code: true } },
            },
        });
        // Opening balance loans do NOT affect bank balance (money already moved in the past)
        if (!isOpeningBalance) {
            const balanceChange = type === 'received'
                ? { increment: Number(principalAmount) }
                : { decrement: Number(principalAmount) };
            await prisma_1.default.bankAccount.update({
                where: { id: Number(bankAccountId) },
                data: { currentBalance: balanceChange },
            });
        }
        res.status(201).json(loan);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.create = create;
const update = async (req, res) => {
    try {
        const { partyName, partyType, principalAmount, interestRate, startDate, dueDate, bankAccountId, description, employeeId } = req.body;
        const id = Number(req.params.id);
        const existing = await prisma_1.default.loan.findUnique({ where: { id } });
        if (!existing) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        const newAmount = principalAmount !== undefined ? Number(principalAmount) : existing.principalAmount;
        const newBankId = bankAccountId !== undefined ? Number(bankAccountId) : existing.bankAccountId;
        const newStartDate = startDate ? new Date(startDate) : existing.startDate;
        const loan = await prisma_1.default.$transaction(async (tx) => {
            // If NOT an opening balance loan AND amount/bank changed → adjust bank balance
            if (!existing.isOpeningBalance) {
                const amountChanged = newAmount !== existing.principalAmount;
                const bankChanged = newBankId !== existing.bankAccountId;
                if (amountChanged || bankChanged) {
                    // Reverse old effect on old bank
                    const reverseDir = existing.type === 'received' ? { decrement: existing.principalAmount } : { increment: existing.principalAmount };
                    await tx.bankAccount.update({ where: { id: existing.bankAccountId }, data: { currentBalance: reverseDir } });
                    // Apply new effect on new bank
                    const applyDir = existing.type === 'received' ? { increment: newAmount } : { decrement: newAmount };
                    await tx.bankAccount.update({ where: { id: newBankId }, data: { currentBalance: applyDir } });
                }
            }
            return tx.loan.update({
                where: { id },
                data: {
                    partyName,
                    partyType: partyType || existing.partyType,
                    principalAmount: newAmount,
                    interestRate: Number(interestRate ?? existing.interestRate),
                    startDate: newStartDate,
                    dueDate: dueDate ? new Date(dueDate) : null,
                    bankAccountId: newBankId,
                    description: description ?? existing.description,
                    employeeId: employeeId !== undefined ? (employeeId ? Number(employeeId) : null) : existing.employeeId,
                },
                include: { bankAccount: { select: { name: true } } },
            });
        });
        res.json(loan);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.update = update;
const remove = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const loan = await prisma_1.default.loan.findUnique({
            where: { id },
            include: { repayments: true },
        });
        if (!loan) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        if (loan.repayments.length > 0) {
            res.status(400).json({ message: 'Cannot delete loan with repayments. Delete repayments first.' });
            return;
        }
        await prisma_1.default.loan.delete({ where: { id } });
        // Reverse bank balance change
        const balanceChange = loan.type === 'received'
            ? { decrement: loan.principalAmount }
            : { increment: loan.principalAmount };
        await prisma_1.default.bankAccount.update({
            where: { id: loan.bankAccountId },
            data: { currentBalance: balanceChange },
        });
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.remove = remove;
// ── Repayments ─────────────────────────────────────────────
const addRepayment = async (req, res) => {
    try {
        const loanId = Number(req.params.id);
        const { date, amount, principal, interest, bankAccountId, description } = req.body;
        const loan = await prisma_1.default.loan.findUnique({ where: { id: loanId } });
        if (!loan) {
            res.status(404).json({ message: 'Loan not found' });
            return;
        }
        const repaymentNumber = await getNextRepaymentNumber();
        const amt = Number(amount);
        const inte = Number(interest || 0);
        // If principal not provided or 0, treat full amount minus interest as principal
        let prin = Number(principal || 0);
        if (prin === 0)
            prin = amt - inte;
        const repayment = await prisma_1.default.loanRepayment.create({
            data: {
                repaymentNumber,
                loanId,
                date: new Date(date),
                amount: amt,
                principal: prin,
                interest: inte,
                bankAccountId: bankAccountId ? Number(bankAccountId) : null,
                description: description || null,
            },
            include: { bankAccount: { select: { name: true } } },
        });
        // Only update bank balance if a bank account is specified (not salary deduction)
        if (bankAccountId) {
            const balanceChange = loan.type === 'received'
                ? { decrement: Number(amount) }
                : { increment: Number(amount) };
            await prisma_1.default.bankAccount.update({
                where: { id: Number(bankAccountId) },
                data: { currentBalance: balanceChange },
            });
        }
        // Update loan status
        const allRepayments = await prisma_1.default.loanRepayment.findMany({ where: { loanId } });
        const totalPrincipalPaid = allRepayments.reduce((s, r) => s + r.principal, 0);
        let newStatus = 'Active';
        if (totalPrincipalPaid >= loan.principalAmount - 0.01)
            newStatus = 'Paid';
        else if (totalPrincipalPaid > 0)
            newStatus = 'Partial';
        await prisma_1.default.loan.update({ where: { id: loanId }, data: { status: newStatus } });
        res.status(201).json(repayment);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.addRepayment = addRepayment;
const updateRepayment = async (req, res) => {
    try {
        const repaymentId = Number(req.params.repaymentId);
        const { date, amount, principal, interest, bankAccountId, description } = req.body;
        const old = await prisma_1.default.loanRepayment.findUnique({ where: { id: repaymentId } });
        if (!old) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        const loan = await prisma_1.default.loan.findUnique({ where: { id: old.loanId } });
        if (!loan) {
            res.status(404).json({ message: 'Loan not found' });
            return;
        }
        const newAmt = Number(amount);
        const newInte = Number(interest || 0);
        let newPrin = Number(principal || 0);
        if (newPrin === 0)
            newPrin = newAmt - newInte;
        // Reverse old bank balance change
        if (old.bankAccountId) {
            const oldReverse = loan.type === 'received'
                ? { increment: old.amount }
                : { decrement: old.amount };
            await prisma_1.default.bankAccount.update({ where: { id: old.bankAccountId }, data: { currentBalance: oldReverse } });
        }
        // Apply new bank balance change
        const newBankId = bankAccountId ? Number(bankAccountId) : null;
        if (newBankId) {
            const newChange = loan.type === 'received'
                ? { decrement: newAmt }
                : { increment: newAmt };
            await prisma_1.default.bankAccount.update({ where: { id: newBankId }, data: { currentBalance: newChange } });
        }
        const repayment = await prisma_1.default.loanRepayment.update({
            where: { id: repaymentId },
            data: {
                date: new Date(date),
                amount: newAmt,
                principal: newPrin,
                interest: newInte,
                bankAccountId: newBankId,
                description: description || null,
            },
            include: { bankAccount: { select: { name: true } } },
        });
        // Recalculate loan status
        const allRepayments = await prisma_1.default.loanRepayment.findMany({ where: { loanId: old.loanId } });
        const totalPrincipalPaid = allRepayments.reduce((s, r) => s + r.principal, 0);
        let newStatus = 'Active';
        if (totalPrincipalPaid >= loan.principalAmount - 0.01)
            newStatus = 'Paid';
        else if (totalPrincipalPaid > 0)
            newStatus = 'Partial';
        await prisma_1.default.loan.update({ where: { id: old.loanId }, data: { status: newStatus } });
        res.json(repayment);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.updateRepayment = updateRepayment;
const deleteRepayment = async (req, res) => {
    try {
        const repaymentId = Number(req.params.repaymentId);
        const repayment = await prisma_1.default.loanRepayment.findUnique({ where: { id: repaymentId } });
        if (!repayment) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        await prisma_1.default.loanRepayment.delete({ where: { id: repaymentId } });
        // Reverse bank balance
        const loan = await prisma_1.default.loan.findUnique({ where: { id: repayment.loanId } });
        const balanceChange = loan.type === 'received'
            ? { increment: repayment.amount }
            : { decrement: repayment.amount };
        if (repayment.bankAccountId) {
            await prisma_1.default.bankAccount.update({
                where: { id: repayment.bankAccountId },
                data: { currentBalance: balanceChange },
            });
        }
        // Recalculate status
        const remaining = await prisma_1.default.loanRepayment.findMany({ where: { loanId: repayment.loanId } });
        const totalPrincipalPaid = remaining.reduce((s, r) => s + r.principal, 0);
        let newStatus = 'Active';
        if (totalPrincipalPaid >= loan.principalAmount - 0.01)
            newStatus = 'Paid';
        else if (totalPrincipalPaid > 0)
            newStatus = 'Partial';
        await prisma_1.default.loan.update({ where: { id: repayment.loanId }, data: { status: newStatus } });
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.deleteRepayment = deleteRepayment;
