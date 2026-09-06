"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCeoReport = exports.updateSettings = exports.getSettings = exports.deleteDraw = exports.updateDraw = exports.createDraw = exports.getDraws = void 0;
const prisma_1 = __importDefault(require("../lib/prisma"));
const getNextDrawNumber = async () => {
    const last = await prisma_1.default.ceoHonorariumDraw.findFirst({ orderBy: { id: 'desc' } });
    const num = last ? parseInt(last.drawNumber.replace('CEO-', '')) + 1 : 1;
    return `CEO-${String(num).padStart(5, '0')}`;
};
// ── Draws ──────────────────────────────────────────────────
const getDraws = async (req, res) => {
    try {
        const { from, to, ceoBranchId } = req.query;
        const where = {};
        if (ceoBranchId)
            where.ceoBranchId = Number(ceoBranchId);
        if (from || to) {
            where.date = {};
            if (from)
                where.date.gte = new Date(from);
            if (to)
                where.date.lte = new Date(to);
        }
        const draws = await prisma_1.default.ceoHonorariumDraw.findMany({
            where,
            include: {
                sourceBranch: { select: { id: true, name: true } },
                ceoBranch: { select: { id: true, name: true } },
                sourceBankAccount: { select: { id: true, name: true } },
                ceoBankAccount: { select: { id: true, name: true } },
            },
            orderBy: { date: 'desc' },
        });
        res.json(draws);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getDraws = getDraws;
const createDraw = async (req, res) => {
    try {
        const { date, amount, sourceBranchId, ceoBranchId, sourceBankAccountId, ceoBankAccountId, description } = req.body;
        if (!date || !amount || !sourceBranchId || !ceoBranchId) {
            res.status(400).json({ message: 'date, amount, sourceBranchId, ceoBranchId are required' });
            return;
        }
        const drawNumber = await getNextDrawNumber();
        const draw = await prisma_1.default.$transaction(async (tx) => {
            const created = await tx.ceoHonorariumDraw.create({
                data: {
                    drawNumber,
                    date: new Date(date),
                    amount: Number(amount),
                    sourceBranchId: Number(sourceBranchId),
                    ceoBranchId: Number(ceoBranchId),
                    sourceBankAccountId: sourceBankAccountId ? Number(sourceBankAccountId) : null,
                    ceoBankAccountId: ceoBankAccountId ? Number(ceoBankAccountId) : null,
                    description: description || null,
                },
                include: {
                    sourceBranch: { select: { id: true, name: true } },
                    ceoBranch: { select: { id: true, name: true } },
                    sourceBankAccount: { select: { id: true, name: true } },
                    ceoBankAccount: { select: { id: true, name: true } },
                },
            });
            // Source section's cash decreases
            if (sourceBankAccountId) {
                await tx.bankAccount.update({
                    where: { id: Number(sourceBankAccountId) },
                    data: { currentBalance: { decrement: Number(amount) } },
                });
            }
            // CEO section's cash increases
            if (ceoBankAccountId) {
                await tx.bankAccount.update({
                    where: { id: Number(ceoBankAccountId) },
                    data: { currentBalance: { increment: Number(amount) } },
                });
            }
            return created;
        });
        res.status(201).json(draw);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.createDraw = createDraw;
const updateDraw = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const { date, amount, sourceBranchId, ceoBranchId, sourceBankAccountId, ceoBankAccountId, description } = req.body;
        const old = await prisma_1.default.ceoHonorariumDraw.findUnique({ where: { id } });
        if (!old) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        const draw = await prisma_1.default.$transaction(async (tx) => {
            // Reverse old bank effects
            if (old.sourceBankAccountId) {
                await tx.bankAccount.update({ where: { id: old.sourceBankAccountId }, data: { currentBalance: { increment: old.amount } } });
            }
            if (old.ceoBankAccountId) {
                await tx.bankAccount.update({ where: { id: old.ceoBankAccountId }, data: { currentBalance: { decrement: old.amount } } });
            }
            // Apply new bank effects
            const newAmt = Number(amount);
            const newSourceBank = sourceBankAccountId ? Number(sourceBankAccountId) : null;
            const newCeoBank = ceoBankAccountId ? Number(ceoBankAccountId) : null;
            if (newSourceBank) {
                await tx.bankAccount.update({ where: { id: newSourceBank }, data: { currentBalance: { decrement: newAmt } } });
            }
            if (newCeoBank) {
                await tx.bankAccount.update({ where: { id: newCeoBank }, data: { currentBalance: { increment: newAmt } } });
            }
            return tx.ceoHonorariumDraw.update({
                where: { id },
                data: {
                    date: new Date(date),
                    amount: newAmt,
                    sourceBranchId: Number(sourceBranchId),
                    ceoBranchId: Number(ceoBranchId),
                    sourceBankAccountId: newSourceBank,
                    ceoBankAccountId: newCeoBank,
                    description: description || null,
                },
                include: {
                    sourceBranch: { select: { id: true, name: true } },
                    ceoBranch: { select: { id: true, name: true } },
                    sourceBankAccount: { select: { id: true, name: true } },
                    ceoBankAccount: { select: { id: true, name: true } },
                },
            });
        });
        res.json(draw);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.updateDraw = updateDraw;
const deleteDraw = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const old = await prisma_1.default.ceoHonorariumDraw.findUnique({ where: { id } });
        if (!old) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        await prisma_1.default.$transaction(async (tx) => {
            await tx.ceoHonorariumDraw.delete({ where: { id } });
            if (old.sourceBankAccountId) {
                await tx.bankAccount.update({ where: { id: old.sourceBankAccountId }, data: { currentBalance: { increment: old.amount } } });
            }
            if (old.ceoBankAccountId) {
                await tx.bankAccount.update({ where: { id: old.ceoBankAccountId }, data: { currentBalance: { decrement: old.amount } } });
            }
        });
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.deleteDraw = deleteDraw;
// ── Settings (monthly limits) ──────────────────────────────
const getSettings = async (_req, res) => {
    try {
        const settings = await prisma_1.default.ceoSettings.findMany();
        res.json(settings);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getSettings = getSettings;
const updateSettings = async (req, res) => {
    try {
        const { sourceBranchId, monthlyHonorarium } = req.body;
        const setting = await prisma_1.default.ceoSettings.upsert({
            where: { sourceBranchId: Number(sourceBranchId) },
            update: { monthlyHonorarium: Number(monthlyHonorarium) },
            create: { sourceBranchId: Number(sourceBranchId), monthlyHonorarium: Number(monthlyHonorarium) },
        });
        res.json(setting);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.updateSettings = updateSettings;
// ── CEO Report ─────────────────────────────────────────────
const getCeoReport = async (req, res) => {
    try {
        const { from, to, ceoBranchId } = req.query;
        if (!ceoBranchId) {
            res.status(400).json({ message: 'ceoBranchId required' });
            return;
        }
        const dateFilter = {};
        if (from)
            dateFilter.gte = new Date(from);
        if (to)
            dateFilter.lte = new Date(to);
        const [draws, expenses, settings] = await Promise.all([
            prisma_1.default.ceoHonorariumDraw.findMany({
                where: { ceoBranchId: Number(ceoBranchId), ...(Object.keys(dateFilter).length ? { date: dateFilter } : {}) },
                include: { sourceBranch: { select: { id: true, name: true } } },
                orderBy: { date: 'desc' },
            }),
            prisma_1.default.expense.findMany({
                where: { branchId: Number(ceoBranchId), ...(Object.keys(dateFilter).length ? { date: dateFilter } : {}) },
                orderBy: { date: 'desc' },
            }),
            prisma_1.default.ceoSettings.findMany(),
        ]);
        // Build per-source-branch summary
        const sourceMap = {};
        for (const d of draws) {
            if (!sourceMap[d.sourceBranchId]) {
                const limit = settings.find(s => s.sourceBranchId === d.sourceBranchId)?.monthlyHonorarium || 0;
                sourceMap[d.sourceBranchId] = { branchId: d.sourceBranchId, branchName: d.sourceBranch.name, monthlyLimit: limit, totalDrawn: 0 };
            }
            sourceMap[d.sourceBranchId].totalDrawn += d.amount;
        }
        res.json({
            draws,
            expenses,
            sourceSummary: Object.values(sourceMap),
            totalDrawn: draws.reduce((s, d) => s + d.amount, 0),
            totalExpenses: expenses.reduce((s, e) => s + e.amount, 0),
        });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getCeoReport = getCeoReport;
