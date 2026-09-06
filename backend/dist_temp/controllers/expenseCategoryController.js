"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.remove = exports.update = exports.create = exports.getAll = void 0;
const prisma_1 = __importDefault(require("../lib/prisma"));
const branchFilter_1 = require("../utils/branchFilter");
// Default categories used to seed a branch that has none yet
const DEFAULT_CATEGORIES = [
    'নাস্তা / খাবার',
    'যাতায়াত ভাড়া',
    'বাড়ি ভাড়া',
    'বিদ্যুৎ বিল',
    'পানি বিল',
    'গ্যাস বিল',
    'ইন্টারনেট বিল',
    'মোবাইল বিল',
    'হার্ডওয়্যার',
    'লেকার ও পলিস মালামাল',
    'কাঠ / কাঁচামাল',
    'মেশিনারি রিপেয়ার',
    'অফিস সাপ্লাই',
    'বিজ্ঞাপন / মার্কেটিং',
    'আইনি / পেশাদার',
    'ব্যাংক চার্জ',
    'বিমা',
    'অন্যান্য',
];
// Seed a branch with defaults + any categories already used in its expenses
const seedBranchCategories = async (branchId) => {
    // Categories already used in this branch's expenses
    const usedRows = await prisma_1.default.expense.findMany({
        where: { branchId },
        select: { category: true },
        distinct: ['category'],
    });
    const used = usedRows.map(r => r.category).filter(Boolean);
    const names = Array.from(new Set([...DEFAULT_CATEGORIES, ...used]));
    await prisma_1.default.expenseCategory.createMany({
        data: names.map((name, i) => ({ name, sortOrder: i, branchId })),
        skipDuplicates: true,
    });
};
const getAll = async (req, res) => {
    try {
        const bf = (0, branchFilter_1.getBranchFilter)(req);
        // Determine the single branch context (for seeding when empty)
        const branchId = typeof bf.branchId === 'number' ? bf.branchId : undefined;
        // If a specific branch is in context and has no categories yet, seed it
        if (branchId !== undefined) {
            const count = await prisma_1.default.expenseCategory.count({ where: { branchId } });
            if (count === 0)
                await seedBranchCategories(branchId);
        }
        const cats = await prisma_1.default.expenseCategory.findMany({
            where: { ...bf },
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
        // For "all branches" view, dedupe by name
        const seen = new Set();
        const unique = cats.filter(c => {
            if (seen.has(c.name))
                return false;
            seen.add(c.name);
            return true;
        });
        res.json(unique);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getAll = getAll;
const create = async (req, res) => {
    try {
        const name = String(req.body.name || '').trim();
        if (!name) {
            res.status(400).json({ message: 'name is required' });
            return;
        }
        const branchId = (0, branchFilter_1.getCreateBranchId)(req);
        const exists = await prisma_1.default.expenseCategory.findFirst({ where: { branchId, name } });
        if (exists) {
            res.status(200).json(exists);
            return;
        }
        const max = await prisma_1.default.expenseCategory.aggregate({
            where: { branchId }, _max: { sortOrder: true },
        });
        const cat = await prisma_1.default.expenseCategory.create({
            data: { name, branchId, sortOrder: (max._max.sortOrder ?? 0) + 1 },
        });
        res.status(201).json(cat);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.create = create;
const update = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const name = String(req.body.name || '').trim();
        if (!name) {
            res.status(400).json({ message: 'name is required' });
            return;
        }
        const old = await prisma_1.default.expenseCategory.findUnique({ where: { id } });
        if (!old) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        // Rename: also update existing expense records that used the old name (same branch)
        const cat = await prisma_1.default.expenseCategory.update({ where: { id }, data: { name } });
        if (old.name !== name) {
            await prisma_1.default.expense.updateMany({
                where: { branchId: old.branchId, category: old.name },
                data: { category: name },
            });
        }
        res.json(cat);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.update = update;
const remove = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const old = await prisma_1.default.expenseCategory.findUnique({ where: { id } });
        if (!old) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        await prisma_1.default.expenseCategory.delete({ where: { id } });
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.remove = remove;
