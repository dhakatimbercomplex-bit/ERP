"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateMonthly = exports.remove = exports.update = exports.create = exports.getAll = void 0;
const prisma_1 = __importDefault(require("../lib/prisma"));
// ── Helper: find next journal entry number ─────────────────────────────────
async function nextJournalNumber(branchId) {
    const last = await prisma_1.default.journalEntry.findFirst({
        where: { entryNumber: { startsWith: 'DEP-' } },
        orderBy: { id: 'desc' },
    });
    const n = last ? parseInt(last.entryNumber.replace('DEP-', '')) + 1 : 1;
    return `DEP-${String(n).padStart(5, '0')}`;
}
// ── Helper: create journal entry for Provision Method ──────────────────────
async function createProvisionJournalEntry(tx, asset, amount, date, branchId, notes) {
    const provAccId = asset.provisionAccountId;
    const expAccId = asset.expenseAccountId;
    // Auto-find accounts if not set on asset
    let provId = provAccId;
    let expId = expAccId;
    if (!provId) {
        const acc = await tx.account.findFirst({
            where: {
                OR: [
                    { name: { contains: 'Provision for Depreciation', mode: 'insensitive' } },
                    { name: { contains: 'Provision for Dep', mode: 'insensitive' } },
                ],
            },
        });
        provId = acc?.id ?? null;
    }
    if (!expId) {
        const acc = await tx.account.findFirst({
            where: {
                OR: [
                    { name: { contains: 'Depreciation Expense', mode: 'insensitive' } },
                    { name: { contains: 'Depreciation', mode: 'insensitive' }, type: 'Expense' },
                ],
            },
        });
        expId = acc?.id ?? null;
    }
    if (!provId || !expId)
        return null; // accounts not found — skip journal
    const entryNumber = await nextJournalNumber(branchId);
    const journal = await tx.journalEntry.create({
        data: {
            entryNumber,
            date,
            description: `Depreciation — ${asset.name} (${notes || 'মাসিক'})`,
            reference: `DEP-${asset.code}`,
            isPosted: true,
            branchId,
            lines: {
                create: [
                    { accountId: expId, debit: amount, credit: 0, description: `Dep Expense — ${asset.name}` },
                    { accountId: provId, debit: 0, credit: amount, description: `Provision — ${asset.name}` },
                ],
            },
        },
    });
    return journal.id;
}
// ── Get all entries ────────────────────────────────────────────────────────
const getAll = async (req, res) => {
    try {
        const where = req.query.assetId ? { assetId: Number(req.query.assetId) } : {};
        const entries = await prisma_1.default.depreciationEntry.findMany({
            where,
            include: { asset: { select: { code: true, name: true, category: true } } },
            orderBy: { date: 'desc' },
        });
        res.json(entries);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getAll = getAll;
// ── Create single entry ───────────────────────────────────────────────────
const create = async (req, res) => {
    try {
        const { assetId, date, amount, notes } = req.body;
        const asset = await prisma_1.default.fixedAsset.findUnique({ where: { id: Number(assetId) } });
        if (!asset) {
            res.status(404).json({ message: 'Asset not found' });
            return;
        }
        // Provision Method: Net Book Value = purchasePrice - sum of all entries
        const totalSoFar = await prisma_1.default.depreciationEntry.aggregate({
            where: { assetId: Number(assetId) },
            _sum: { amount: true },
        });
        const totalDep = totalSoFar._sum.amount ?? 0;
        const netBook = asset.purchasePrice - totalDep - Number(amount);
        const bookValue = Math.max(netBook, asset.residualValue);
        const entry = await prisma_1.default.$transaction(async (tx) => {
            let journalEntryId = null;
            if (asset.useProvision) {
                journalEntryId = await createProvisionJournalEntry(tx, asset, Number(amount), new Date(date), asset.branchId, notes || '');
            }
            const e = await tx.depreciationEntry.create({
                data: {
                    assetId: Number(assetId),
                    date: new Date(date),
                    amount: Number(amount),
                    bookValue,
                    notes: notes || null,
                    journalEntryId,
                },
                include: { asset: { select: { code: true, name: true, category: true } } },
            });
            // Provision Method: do NOT reduce currentValue — it stays as original cost
            // Direct Method: reduce currentValue
            if (!asset.useProvision) {
                await tx.fixedAsset.update({
                    where: { id: Number(assetId) },
                    data: { currentValue: bookValue },
                });
            }
            return e;
        });
        res.status(201).json(entry);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.create = create;
// ── Update entry ──────────────────────────────────────────────────────────
const update = async (req, res) => {
    try {
        const { date, amount, notes } = req.body;
        const id = Number(req.params.id);
        const existing = await prisma_1.default.depreciationEntry.findUnique({ where: { id } });
        if (!existing) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        const asset = await prisma_1.default.fixedAsset.findUnique({ where: { id: existing.assetId } });
        if (!asset) {
            res.status(404).json({ message: 'Asset not found' });
            return;
        }
        if (asset.useProvision) {
            // Provision: just update the entry, recalc bookValue
            const totalExcluding = await prisma_1.default.depreciationEntry.aggregate({
                where: { assetId: asset.id, NOT: { id } },
                _sum: { amount: true },
            });
            const bookValue = Math.max(asset.purchasePrice - (totalExcluding._sum.amount ?? 0) - Number(amount), asset.residualValue);
            const e = await prisma_1.default.depreciationEntry.update({
                where: { id },
                data: { date: new Date(date), amount: Number(amount), bookValue, notes: notes || null },
                include: { asset: { select: { code: true, name: true, category: true } } },
            });
            res.json(e);
        }
        else {
            // Direct: reverse old, apply new
            const restoredValue = asset.currentValue + existing.amount;
            const newBookValue = Math.max(restoredValue - Number(amount), asset.residualValue);
            const entry = await prisma_1.default.$transaction(async (tx) => {
                const e = await tx.depreciationEntry.update({
                    where: { id },
                    data: { date: new Date(date), amount: Number(amount), bookValue: newBookValue, notes: notes || null },
                    include: { asset: { select: { code: true, name: true, category: true } } },
                });
                await tx.fixedAsset.update({ where: { id: asset.id }, data: { currentValue: newBookValue } });
                return e;
            });
            res.json(entry);
        }
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.update = update;
// ── Delete entry ──────────────────────────────────────────────────────────
const remove = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const entry = await prisma_1.default.depreciationEntry.findUnique({ where: { id } });
        if (!entry) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        const asset = await prisma_1.default.fixedAsset.findUnique({ where: { id: entry.assetId } });
        await prisma_1.default.$transaction(async (tx) => {
            if (!asset?.useProvision) {
                await tx.fixedAsset.update({
                    where: { id: entry.assetId },
                    data: { currentValue: { increment: entry.amount } },
                });
            }
            await tx.depreciationEntry.delete({ where: { id } });
            // Delete linked journal entry if exists
            if (entry.journalEntryId) {
                await tx.journalEntry.delete({ where: { id: entry.journalEntryId } }).catch(() => { });
            }
        });
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.remove = remove;
// ── Generate monthly (bulk) ───────────────────────────────────────────────
const generateMonthly = async (req, res) => {
    try {
        const { year, month, branchId } = req.body;
        if (!year || !month || !branchId) {
            res.status(400).json({ message: 'year, month, branchId required' });
            return;
        }
        const y = Number(year);
        const m = Number(month);
        const assets = await prisma_1.default.fixedAsset.findMany({
            where: { branchId: Number(branchId), isActive: true },
        });
        const results = [];
        const skipped = [];
        for (const asset of assets) {
            // Provision Method: check if fully depreciated
            const totalSoFar = await prisma_1.default.depreciationEntry.aggregate({
                where: { assetId: asset.id },
                _sum: { amount: true },
            });
            const totalDep = totalSoFar._sum.amount ?? 0;
            const netBook = asset.purchasePrice - totalDep;
            if (netBook <= asset.residualValue) {
                skipped.push({ id: asset.id, name: asset.name, reason: 'সম্পূর্ণ Depreciated' });
                continue;
            }
            // Check duplicate for this month
            const monthStart = new Date(y, m - 1, 1);
            const monthEnd = new Date(y, m, 0, 23, 59, 59);
            const existing = await prisma_1.default.depreciationEntry.findFirst({
                where: { assetId: asset.id, date: { gte: monthStart, lte: monthEnd } },
            });
            if (existing) {
                skipped.push({ id: asset.id, name: asset.name, reason: 'এই মাসে আগেই হয়েছে' });
                continue;
            }
            const rate = asset.depreciationRate || 12;
            const monthlyAmt = parseFloat(((asset.purchasePrice * rate) / 100 / 12).toFixed(2));
            const actualAmt = Math.min(monthlyAmt, netBook - asset.residualValue);
            const bookValue = netBook - actualAmt;
            const entryDate = new Date(y, m - 1, 28);
            const notes = `Auto — ${m}/${y} (${rate}% বার্ষিক)`;
            const entry = await prisma_1.default.$transaction(async (tx) => {
                let journalEntryId = null;
                if (asset.useProvision) {
                    journalEntryId = await createProvisionJournalEntry(tx, asset, actualAmt, entryDate, asset.branchId, notes);
                }
                else {
                    await tx.fixedAsset.update({
                        where: { id: asset.id },
                        data: { currentValue: bookValue },
                    });
                }
                return tx.depreciationEntry.create({
                    data: { assetId: asset.id, date: entryDate, amount: actualAmt, bookValue, notes, journalEntryId },
                });
            });
            results.push({ id: entry.id, name: asset.name, amount: actualAmt, bookValue, journalCreated: !!entry.journalEntryId });
        }
        res.json({ generated: results.length, skipped: skipped.length, entries: results, skippedList: skipped });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.generateMonthly = generateMonthly;
