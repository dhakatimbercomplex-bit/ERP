"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.remove = exports.update = exports.create = exports.getAll = void 0;
const prisma_1 = __importDefault(require("../lib/prisma"));
const branchFilter_1 = require("../utils/branchFilter");
// Default designations used to seed a branch that has none yet
const DEFAULT_DESIGNATIONS = [
    'Manager', 'Web Developer', 'Marketing', 'Accountant', 'Salesman',
    'Mistri', 'Polish Mistri', 'Lacquer Mistri', 'Designer', 'Operator',
    'Helper', 'Driver', 'Guard', 'Cook', 'Other',
];
// Seed a branch with defaults + any designations already used by its employees
const seedBranchDesignations = async (branchId) => {
    const usedRows = await prisma_1.default.employee.findMany({
        where: { branchId },
        select: { designation: true },
        distinct: ['designation'],
    });
    const used = usedRows.map(r => r.designation).filter((d) => !!d);
    const names = Array.from(new Set([...DEFAULT_DESIGNATIONS, ...used]));
    await prisma_1.default.designation.createMany({
        data: names.map((name, i) => ({ name, sortOrder: i, branchId })),
        skipDuplicates: true,
    });
};
const getAll = async (req, res) => {
    try {
        const bf = (0, branchFilter_1.getBranchFilter)(req);
        const branchId = typeof bf.branchId === 'number' ? bf.branchId : undefined;
        if (branchId !== undefined) {
            const count = await prisma_1.default.designation.count({ where: { branchId } });
            if (count === 0)
                await seedBranchDesignations(branchId);
        }
        const list = await prisma_1.default.designation.findMany({
            where: { ...bf },
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        });
        // For "all branches" view, dedupe by name
        const seen = new Set();
        const unique = list.filter(d => {
            if (seen.has(d.name))
                return false;
            seen.add(d.name);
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
        const exists = await prisma_1.default.designation.findFirst({ where: { branchId, name } });
        if (exists) {
            res.status(200).json(exists);
            return;
        }
        const max = await prisma_1.default.designation.aggregate({ where: { branchId }, _max: { sortOrder: true } });
        const created = await prisma_1.default.designation.create({
            data: { name, branchId, sortOrder: (max._max.sortOrder ?? 0) + 1 },
        });
        res.status(201).json(created);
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
        const old = await prisma_1.default.designation.findUnique({ where: { id } });
        if (!old) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        const d = await prisma_1.default.designation.update({ where: { id }, data: { name } });
        // Rename: update employees of this branch that used the old name
        if (old.name !== name) {
            await prisma_1.default.employee.updateMany({
                where: { branchId: old.branchId, designation: old.name },
                data: { designation: name },
            });
        }
        res.json(d);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.update = update;
const remove = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const old = await prisma_1.default.designation.findUnique({ where: { id } });
        if (!old) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        // Block delete if any employee in this branch currently uses it
        const inUse = await prisma_1.default.employee.count({ where: { branchId: old.branchId, designation: old.name } });
        if (inUse > 0) {
            res.status(409).json({ message: `${inUse} জন কর্মীর এই পদবি আছে — আগে তাদের পদবি পরিবর্তন করুন।` });
            return;
        }
        await prisma_1.default.designation.delete({ where: { id } });
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.remove = remove;
