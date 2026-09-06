"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getDepositsByAccount = exports.deleteDeposit = exports.addDeposit = exports.getDeposits = exports.remove = exports.update = exports.create = exports.getLedger = exports.getAll = void 0;
const prisma_1 = __importDefault(require("../lib/prisma"));
const branchFilter_1 = require("../utils/branchFilter");
// GET /tenants — list with total rent received
const getAll = async (req, res) => {
    try {
        const tenants = await prisma_1.default.tenant.findMany({
            where: { ...(0, branchFilter_1.getBranchFilter)(req) },
            orderBy: { name: 'asc' },
        });
        const result = await Promise.all(tenants.map(async (t) => {
            const breakdown = await prisma_1.default.otherIncome.groupBy({
                by: ['category'],
                where: { tenantId: t.id },
                _sum: { amount: true },
            });
            const get = (key) => breakdown.find(b => b.category?.includes(key))?._sum.amount || 0;
            const rentReceived = get('Rent');
            const guardReceived = get('Guard');
            const electricReceived = get('Electric');
            const totalReceived = rentReceived + guardReceived + electricReceived;
            const lastRentEntry = await prisma_1.default.otherIncome.findFirst({
                where: { tenantId: t.id, category: { contains: 'Rent' } },
                orderBy: { date: 'desc' },
                select: { reference: true },
            });
            return { ...t, totalReceived, rentReceived, guardReceived, electricReceived, lastRentRef: lastRentEntry?.reference || null };
        }));
        res.json(result);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getAll = getAll;
// GET /tenants/:id/ledger — tenant info + all rent receipts (chronological)
const getLedger = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const tenant = await prisma_1.default.tenant.findUnique({ where: { id } });
        if (!tenant) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        const receipts = await prisma_1.default.otherIncome.findMany({
            where: { tenantId: id },
            include: { bankAccount: { select: { name: true } } },
            orderBy: { date: 'asc' },
        });
        const totalReceived = receipts.reduce((s, r) => s + r.amount, 0);
        res.json({ tenant, receipts, summary: { totalReceived, monthlyRent: tenant.monthlyRent, openingBalance: tenant.openingBalance } });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getLedger = getLedger;
const create = async (req, res) => {
    try {
        const { name, phone, property, monthlyRent, openingBalance, notes } = req.body;
        if (!name) {
            res.status(400).json({ message: 'name is required' });
            return;
        }
        const tenant = await prisma_1.default.tenant.create({
            data: {
                name,
                phone: phone || null,
                property: property || null,
                monthlyRent: Number(monthlyRent) || 0,
                guardSalary: Number(req.body.guardSalary) || 0,
                openingBalance: Number(openingBalance) || 0,
                notes: notes || null,
                branchId: (0, branchFilter_1.getCreateBranchId)(req),
            },
        });
        res.status(201).json(tenant);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.create = create;
const update = async (req, res) => {
    try {
        const { name, phone, property, monthlyRent, openingBalance, notes, isActive } = req.body;
        const tenant = await prisma_1.default.tenant.update({
            where: { id: Number(req.params.id) },
            data: {
                name,
                phone: phone || null,
                property: property || null,
                monthlyRent: Number(monthlyRent) || 0,
                guardSalary: Number(req.body.guardSalary) || 0,
                openingBalance: Number(openingBalance) || 0,
                notes: notes || null,
                ...(isActive !== undefined ? { isActive: !!isActive } : {}),
            },
        });
        res.json(tenant);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.update = update;
const remove = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const count = await prisma_1.default.otherIncome.count({ where: { tenantId: id } });
        if (count > 0) {
            res.status(409).json({ message: `এই ভাড়াটিয়ার ${count}টি আয় entry আছে — আগে সেগুলো মুছুন।` });
            return;
        }
        await prisma_1.default.tenant.delete({ where: { id } });
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.remove = remove;
// ── Security Deposit ─────────────────────────────────────────────────────────
const getDeposits = async (req, res) => {
    try {
        const tenantId = Number(req.params.id);
        const deposits = await prisma_1.default.securityDeposit.findMany({
            where: { tenantId },
            include: { bankAccount: { select: { name: true } } },
            orderBy: { date: 'asc' },
        });
        const totalReceived = deposits.filter(d => d.type === 'received').reduce((s, d) => s + d.amount, 0);
        const totalRefunded = deposits.filter(d => d.type === 'refunded').reduce((s, d) => s + d.amount, 0);
        const totalAdjusted = deposits.filter(d => d.type === 'adjusted').reduce((s, d) => s + d.amount, 0);
        const balance = totalReceived - totalRefunded - totalAdjusted;
        res.json({ deposits, summary: { totalReceived, totalRefunded, totalAdjusted, balance } });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getDeposits = getDeposits;
const addDeposit = async (req, res) => {
    try {
        const tenantId = Number(req.params.id);
        const { date, type, amount, bankAccountId, notes } = req.body;
        if (!date || !type || !amount) {
            res.status(400).json({ message: 'date, type, amount required' });
            return;
        }
        if (!['received', 'refunded', 'adjusted'].includes(type)) {
            res.status(400).json({ message: 'type must be received, refunded, or adjusted' });
            return;
        }
        const deposit = await prisma_1.default.securityDeposit.create({
            data: {
                tenantId,
                date: new Date(date),
                type,
                amount: Number(amount),
                bankAccountId: bankAccountId ? Number(bankAccountId) : null,
                notes: notes || null,
                branchId: (0, branchFilter_1.getCreateBranchId)(req),
            },
            include: { bankAccount: { select: { name: true } }, tenant: { select: { name: true } } },
        });
        // Update bank account balance
        if (bankAccountId) {
            if (type === 'received') {
                await prisma_1.default.bankAccount.update({
                    where: { id: Number(bankAccountId) },
                    data: { currentBalance: { increment: Number(amount) } },
                });
            }
            else if (type === 'refunded') {
                await prisma_1.default.bankAccount.update({
                    where: { id: Number(bankAccountId) },
                    data: { currentBalance: { decrement: Number(amount) } },
                });
            }
        }
        res.status(201).json(deposit);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.addDeposit = addDeposit;
const deleteDeposit = async (req, res) => {
    try {
        const dep = await prisma_1.default.securityDeposit.findUnique({ where: { id: Number(req.params.depositId) } });
        if (!dep) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        await prisma_1.default.securityDeposit.delete({ where: { id: Number(req.params.depositId) } });
        // Reverse bank balance
        if (dep.bankAccountId) {
            if (dep.type === 'received') {
                await prisma_1.default.bankAccount.update({
                    where: { id: dep.bankAccountId },
                    data: { currentBalance: { decrement: dep.amount } },
                });
            }
            else if (dep.type === 'refunded') {
                await prisma_1.default.bankAccount.update({
                    where: { id: dep.bankAccountId },
                    data: { currentBalance: { increment: dep.amount } },
                });
            }
        }
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.deleteDeposit = deleteDeposit;
// GET /tenants/deposits/by-account/:bankAccountId — for bank statement view
const getDepositsByAccount = async (req, res) => {
    try {
        const bankAccountId = Number(req.params.bankAccountId);
        const deposits = await prisma_1.default.securityDeposit.findMany({
            where: { bankAccountId },
            include: { tenant: { select: { name: true } } },
            orderBy: { date: 'asc' },
        });
        res.json(deposits);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getDepositsByAccount = getDepositsByAccount;
