"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.remove = exports.deleteRepayment = exports.addRepayment = exports.update = exports.create = exports.getAll = void 0;
const prisma_1 = __importDefault(require("../lib/prisma"));
const nextNumber = async () => {
    const last = await prisma_1.default.interSectionLoan.findFirst({ orderBy: { id: 'desc' }, select: { loanNumber: true } });
    const n = last ? parseInt(last.loanNumber.replace('ISL-', '')) + 1 : 1;
    return `ISL-${String(n).padStart(4, '0')}`;
};
const nextPayNumber = async (tx) => {
    const last = await tx.payment.findFirst({ orderBy: { id: 'desc' } });
    const n = last ? parseInt(last.paymentNumber.replace('PAY-', '')) + 1 : 1;
    return `PAY-${String(n).padStart(5, '0')}`;
};
const nextRecNumber = async (tx) => {
    const last = await tx.receipt.findFirst({ orderBy: { id: 'desc' } });
    const n = last ? parseInt(last.receiptNumber.replace('REC-', '')) + 1 : 1;
    return `REC-${String(n).padStart(5, '0')}`;
};
const computeStatus = (amount, repaid) => {
    if (repaid <= 0)
        return 'Pending';
    if (repaid >= amount)
        return 'Repaid';
    return 'Partial';
};
const loanInclude = {
    fromBranch: { select: { id: true, name: true, code: true } },
    toBranch: { select: { id: true, name: true, code: true } },
    repayments: { orderBy: { date: 'asc' } },
};
// GET /inter-section-loans
const getAll = async (req, res) => {
    try {
        const loans = await prisma_1.default.interSectionLoan.findMany({
            include: loanInclude,
            orderBy: { date: 'desc' },
        });
        res.json(loans);
    }
    catch (e) {
        res.status(500).json({ message: 'Server error', error: e });
    }
};
exports.getAll = getAll;
// POST /inter-section-loans
const create = async (req, res) => {
    try {
        const { fromBranchId, toBranchId, fromBankAccountId, toBankAccountId, amount, date, description } = req.body;
        if (!fromBranchId || !toBranchId || !amount || !date) {
            res.status(400).json({ message: 'fromBranchId, toBranchId, amount, date required' });
            return;
        }
        if (Number(fromBranchId) === Number(toBranchId)) {
            res.status(400).json({ message: 'একই শাখায় ঋণ দেওয়া যাবে না' });
            return;
        }
        const loanNumber = await nextNumber();
        const amt = Number(amount);
        const loan = await prisma_1.default.$transaction(async (tx) => {
            let autoPaymentId = null;
            let autoReceiptId = null;
            // Payment from fromBranch — money going OUT
            if (fromBankAccountId) {
                const payNum = await nextPayNumber(tx);
                const pay = await tx.payment.create({
                    data: {
                        paymentNumber: payNum,
                        date: new Date(date),
                        bankAccountId: Number(fromBankAccountId),
                        amount: amt,
                        description: `আন্তঃ শাখা ঋণ প্রদান — ${loanNumber}`,
                        branchId: Number(fromBranchId),
                    },
                });
                await tx.bankAccount.update({
                    where: { id: Number(fromBankAccountId) },
                    data: { currentBalance: { decrement: amt } },
                });
                autoPaymentId = pay.id;
            }
            // Receipt for toBranch — money coming IN
            if (toBankAccountId) {
                const recNum = await nextRecNumber(tx);
                const rec = await tx.receipt.create({
                    data: {
                        receiptNumber: recNum,
                        date: new Date(date),
                        bankAccountId: Number(toBankAccountId),
                        amount: amt,
                        description: `আন্তঃ শাখা ঋণ প্রাপ্তি — ${loanNumber}`,
                        branchId: Number(toBranchId),
                    },
                });
                await tx.bankAccount.update({
                    where: { id: Number(toBankAccountId) },
                    data: { currentBalance: { increment: amt } },
                });
                autoReceiptId = rec.id;
            }
            return tx.interSectionLoan.create({
                data: {
                    loanNumber,
                    fromBranchId: Number(fromBranchId),
                    toBranchId: Number(toBranchId),
                    fromBankAccountId: fromBankAccountId ? Number(fromBankAccountId) : null,
                    toBankAccountId: toBankAccountId ? Number(toBankAccountId) : null,
                    autoPaymentId,
                    autoReceiptId,
                    amount: amt,
                    date: new Date(date),
                    description: description || null,
                    status: 'Pending',
                    repaidAmount: 0,
                },
                include: loanInclude,
            });
        });
        res.status(201).json(loan);
    }
    catch (e) {
        res.status(500).json({ message: 'Server error', error: e });
    }
};
exports.create = create;
// PUT /inter-section-loans/:id  (edit date / description only)
const update = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const { date, description } = req.body;
        const updated = await prisma_1.default.interSectionLoan.update({
            where: { id },
            data: {
                ...(date ? { date: new Date(date) } : {}),
                description: description ?? null,
            },
            include: loanInclude,
        });
        res.json(updated);
    }
    catch (e) {
        res.status(500).json({ message: 'Server error', error: e });
    }
};
exports.update = update;
// POST /inter-section-loans/:id/repayments
const addRepayment = async (req, res) => {
    try {
        const loanId = Number(req.params.id);
        const { amount, date, description } = req.body;
        if (!amount || !date) {
            res.status(400).json({ message: 'amount, date required' });
            return;
        }
        const loan = await prisma_1.default.interSectionLoan.findUnique({ where: { id: loanId } });
        if (!loan) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        const remaining = loan.amount - loan.repaidAmount;
        const repayAmt = Math.min(Number(amount), remaining);
        const updated = await prisma_1.default.$transaction(async (tx) => {
            let autoPaymentId = null;
            let autoReceiptId = null;
            // Payment from toBranch — repaying, money going OUT of toBranch
            if (loan.toBankAccountId) {
                const payNum = await nextPayNumber(tx);
                const pay = await tx.payment.create({
                    data: {
                        paymentNumber: payNum,
                        date: new Date(date),
                        bankAccountId: loan.toBankAccountId,
                        amount: repayAmt,
                        description: description || `ঋণ পরিশোধ — ${loan.loanNumber}`,
                        branchId: loan.toBranchId,
                    },
                });
                await tx.bankAccount.update({
                    where: { id: loan.toBankAccountId },
                    data: { currentBalance: { decrement: repayAmt } },
                });
                autoPaymentId = pay.id;
            }
            // Receipt for fromBranch — receiving repayment
            if (loan.fromBankAccountId) {
                const recNum = await nextRecNumber(tx);
                const rec = await tx.receipt.create({
                    data: {
                        receiptNumber: recNum,
                        date: new Date(date),
                        bankAccountId: loan.fromBankAccountId,
                        amount: repayAmt,
                        description: description || `ঋণ পরিশোধ প্রাপ্তি — ${loan.loanNumber}`,
                        branchId: loan.fromBranchId,
                    },
                });
                await tx.bankAccount.update({
                    where: { id: loan.fromBankAccountId },
                    data: { currentBalance: { increment: repayAmt } },
                });
                autoReceiptId = rec.id;
            }
            await tx.interSectionRepayment.create({
                data: {
                    loanId,
                    amount: repayAmt,
                    date: new Date(date),
                    description: description || null,
                    autoPaymentId,
                    autoReceiptId,
                },
            });
            const newRepaid = loan.repaidAmount + repayAmt;
            return tx.interSectionLoan.update({
                where: { id: loanId },
                data: { repaidAmount: newRepaid, status: computeStatus(loan.amount, newRepaid) },
                include: loanInclude,
            });
        });
        res.json(updated);
    }
    catch (e) {
        res.status(500).json({ message: 'Server error', error: e });
    }
};
exports.addRepayment = addRepayment;
// DELETE /inter-section-loans/:id/repayments/:repaymentId
const deleteRepayment = async (req, res) => {
    try {
        const loanId = Number(req.params.id);
        const repaymentId = Number(req.params.repaymentId);
        const repayment = await prisma_1.default.interSectionRepayment.findUnique({ where: { id: repaymentId } });
        if (!repayment || repayment.loanId !== loanId) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        const updated = await prisma_1.default.$transaction(async (tx) => {
            // Reverse payment — restore toBranch balance
            if (repayment.autoPaymentId) {
                const pay = await tx.payment.findUnique({ where: { id: repayment.autoPaymentId } });
                if (pay) {
                    await tx.payment.delete({ where: { id: repayment.autoPaymentId } });
                    await tx.bankAccount.update({ where: { id: pay.bankAccountId }, data: { currentBalance: { increment: pay.amount } } });
                }
            }
            // Reverse receipt — restore fromBranch balance
            if (repayment.autoReceiptId) {
                const rec = await tx.receipt.findUnique({ where: { id: repayment.autoReceiptId } });
                if (rec) {
                    await tx.receipt.delete({ where: { id: repayment.autoReceiptId } });
                    await tx.bankAccount.update({ where: { id: rec.bankAccountId }, data: { currentBalance: { decrement: rec.amount } } });
                }
            }
            await tx.interSectionRepayment.delete({ where: { id: repaymentId } });
            const loan = await tx.interSectionLoan.findUnique({
                where: { id: loanId }, include: { repayments: true },
            });
            const newRepaid = (loan?.repayments || []).reduce((s, r) => s + r.amount, 0);
            return tx.interSectionLoan.update({
                where: { id: loanId },
                data: { repaidAmount: newRepaid, status: computeStatus(loan.amount, newRepaid) },
                include: loanInclude,
            });
        });
        res.json(updated);
    }
    catch (e) {
        res.status(500).json({ message: 'Server error', error: e });
    }
};
exports.deleteRepayment = deleteRepayment;
// DELETE /inter-section-loans/:id
const remove = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const loan = await prisma_1.default.interSectionLoan.findUnique({ where: { id }, include: { repayments: true } });
        if (!loan) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        await prisma_1.default.$transaction(async (tx) => {
            // Reverse all repayment auto-entries
            for (const rep of loan.repayments) {
                if (rep.autoPaymentId) {
                    const pay = await tx.payment.findUnique({ where: { id: rep.autoPaymentId } });
                    if (pay) {
                        await tx.payment.delete({ where: { id: rep.autoPaymentId } });
                        await tx.bankAccount.update({ where: { id: pay.bankAccountId }, data: { currentBalance: { increment: pay.amount } } });
                    }
                }
                if (rep.autoReceiptId) {
                    const rec = await tx.receipt.findUnique({ where: { id: rep.autoReceiptId } });
                    if (rec) {
                        await tx.receipt.delete({ where: { id: rep.autoReceiptId } });
                        await tx.bankAccount.update({ where: { id: rec.bankAccountId }, data: { currentBalance: { decrement: rec.amount } } });
                    }
                }
            }
            await tx.interSectionRepayment.deleteMany({ where: { loanId: id } });
            // Reverse loan auto-payment
            if (loan.autoPaymentId) {
                const pay = await tx.payment.findUnique({ where: { id: loan.autoPaymentId } });
                if (pay) {
                    await tx.payment.delete({ where: { id: loan.autoPaymentId } });
                    await tx.bankAccount.update({ where: { id: pay.bankAccountId }, data: { currentBalance: { increment: pay.amount } } });
                }
            }
            // Reverse loan auto-receipt
            if (loan.autoReceiptId) {
                const rec = await tx.receipt.findUnique({ where: { id: loan.autoReceiptId } });
                if (rec) {
                    await tx.receipt.delete({ where: { id: loan.autoReceiptId } });
                    await tx.bankAccount.update({ where: { id: rec.bankAccountId }, data: { currentBalance: { decrement: rec.amount } } });
                }
            }
            await tx.interSectionLoan.delete({ where: { id } });
        });
        res.json({ message: 'Deleted' });
    }
    catch (e) {
        res.status(500).json({ message: 'Server error', error: e });
    }
};
exports.remove = remove;
