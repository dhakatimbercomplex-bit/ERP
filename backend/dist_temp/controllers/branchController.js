"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.remove = exports.update = exports.create = exports.getOne = exports.getAll = void 0;
const prisma_1 = __importDefault(require("../lib/prisma"));
const getAll = async (_req, res) => {
    try {
        const branches = await prisma_1.default.branch.findMany({ orderBy: { id: 'asc' } });
        res.json(branches);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getAll = getAll;
const getOne = async (req, res) => {
    try {
        const branch = await prisma_1.default.branch.findUnique({ where: { id: Number(req.params.id) } });
        if (!branch) {
            res.status(404).json({ message: 'Branch not found' });
            return;
        }
        res.json(branch);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getOne = getOne;
const create = async (req, res) => {
    try {
        const { code, name, address, phone, email } = req.body;
        if (!code || !name) {
            res.status(400).json({ message: 'code and name are required' });
            return;
        }
        const branch = await prisma_1.default.branch.create({
            data: { code, name, address, phone, email },
        });
        res.status(201).json(branch);
    }
    catch (error) {
        if (error.code === 'P2002') {
            res.status(400).json({ message: 'Branch code already exists' });
            return;
        }
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.create = create;
const update = async (req, res) => {
    try {
        const { name, address, phone, email, isActive } = req.body;
        const branch = await prisma_1.default.branch.update({
            where: { id: Number(req.params.id) },
            data: { name, address, phone, email, isActive },
        });
        res.json(branch);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.update = update;
const remove = async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (id === 1) {
            res.status(400).json({ message: 'Cannot delete the Main Branch' });
            return;
        }
        await prisma_1.default.branch.delete({ where: { id } });
        res.json({ message: 'Branch deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.remove = remove;
