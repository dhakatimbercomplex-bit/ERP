"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateUser = exports.deleteUser = exports.getUsers = exports.getMe = exports.login = exports.register = void 0;
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const prisma_1 = __importDefault(require("../lib/prisma"));
/* ─── helpers ─── */
/** Sync UserBranch rows for a user. Replaces all existing rows with the new set. */
async function syncUserBranches(userId, branchIds) {
    await prisma_1.default.userBranch.deleteMany({ where: { userId } });
    if (branchIds.length > 0) {
        await prisma_1.default.userBranch.createMany({
            data: branchIds.map(branchId => ({ userId, branchId })),
            skipDuplicates: true,
        });
    }
}
/** Build the JWT branch payload for a user. */
function buildBranchPayload(branchId, userBranches) {
    const ids = userBranches.map(ub => ub.branchId);
    // Merge legacy branchId into the list
    if (branchId && !ids.includes(branchId))
        ids.unshift(branchId);
    return { branchId: ids[0] ?? branchId ?? null, branchIds: ids };
}
/* ─── controllers ─── */
const register = async (req, res) => {
    try {
        const { name, email, password, role, branchId, branchIds } = req.body;
        const existing = await prisma_1.default.user.findUnique({ where: { email } });
        if (existing) {
            res.status(400).json({ message: 'Email already exists' });
            return;
        }
        const hashed = await bcryptjs_1.default.hash(password, 10);
        const isAdminRole = role === 'ADMIN';
        // Determine primary branchId (for legacy single-branch field)
        const resolvedIds = isAdminRole
            ? []
            : Array.isArray(branchIds) && branchIds.length > 0
                ? branchIds.map(Number)
                : branchId ? [Number(branchId)] : [];
        const primaryBranchId = isAdminRole ? null : (resolvedIds[0] ?? null);
        const user = await prisma_1.default.user.create({
            data: {
                name,
                email,
                password: hashed,
                role: role || 'ACCOUNTANT',
                branchId: primaryBranchId,
            },
            select: { id: true, name: true, email: true, role: true, branchId: true, createdAt: true },
        });
        // Sync UserBranch junction table
        await syncUserBranches(user.id, resolvedIds);
        res.status(201).json({ message: 'User created', user });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.register = register;
const login = async (req, res) => {
    try {
        const { email, password } = req.body;
        const user = await prisma_1.default.user.findUnique({
            where: { email },
            include: {
                branch: { select: { id: true, name: true, code: true } },
                branches: { select: { branchId: true, branch: { select: { id: true, name: true, code: true } } } },
            },
        });
        if (!user || !user.isActive) {
            res.status(401).json({ message: 'Invalid credentials' });
            return;
        }
        const valid = await bcryptjs_1.default.compare(password, user.password);
        if (!valid) {
            res.status(401).json({ message: 'Invalid credentials' });
            return;
        }
        const { branchId, branchIds } = buildBranchPayload(user.branchId, user.branches);
        const token = jsonwebtoken_1.default.sign({ userId: user.id, role: user.role, branchId, branchIds }, process.env.JWT_SECRET, { expiresIn: '7d' });
        // Build branch list for frontend
        const branchList = user.branches.map(ub => ub.branch);
        if (user.branch && !branchList.find(b => b.id === user.branch.id)) {
            branchList.unshift(user.branch);
        }
        res.json({
            token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                branchId,
                branch: branchList[0] ?? user.branch,
                branches: branchList,
            },
        });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.login = login;
const getMe = async (req, res) => {
    try {
        const user = await prisma_1.default.user.findUnique({
            where: { id: req.user.userId },
            select: {
                id: true, name: true, email: true, role: true, branchId: true, createdAt: true,
                branch: { select: { id: true, name: true, code: true } },
                branches: { select: { branchId: true, branch: { select: { id: true, name: true, code: true } } } },
            },
        });
        if (!user) {
            res.status(404).json({ message: 'User not found' });
            return;
        }
        const branchList = user.branches.map(ub => ub.branch);
        if (user.branch && !branchList.find(b => b.id === user.branch.id)) {
            branchList.unshift(user.branch);
        }
        res.json({ ...user, branches: branchList });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getMe = getMe;
const getUsers = async (_req, res) => {
    try {
        const users = await prisma_1.default.user.findMany({
            select: {
                id: true, name: true, email: true, role: true, isActive: true, branchId: true, createdAt: true,
                branch: { select: { id: true, name: true, code: true } },
                branches: { select: { branchId: true, branch: { select: { id: true, name: true, code: true } } } },
            },
            orderBy: { createdAt: 'desc' },
        });
        // Normalize branches field to array of Branch objects
        const normalized = users.map(u => ({
            ...u,
            branches: u.branches.map(ub => ub.branch),
        }));
        res.json(normalized);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getUsers = getUsers;
const deleteUser = async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (id === req.user.userId) {
            res.status(400).json({ message: 'নিজেকে delete করা যাবে না' });
            return;
        }
        await prisma_1.default.userBranch.deleteMany({ where: { userId: id } });
        await prisma_1.default.user.delete({ where: { id } });
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.deleteUser = deleteUser;
const updateUser = async (req, res) => {
    try {
        const { id } = req.params;
        const { name, role, isActive, branchId, branchIds, password } = req.body;
        const isAdminRole = role === 'ADMIN';
        const resolvedIds = isAdminRole
            ? []
            : Array.isArray(branchIds) && branchIds.length > 0
                ? branchIds.map(Number)
                : branchId ? [Number(branchId)] : [];
        const primaryBranchId = isAdminRole ? null : (resolvedIds[0] ?? null);
        const updateData = {
            ...(name !== undefined && { name }),
            ...(role !== undefined && { role }),
            ...(isActive !== undefined && { isActive }),
            branchId: primaryBranchId,
        };
        if (password && password.trim()) {
            updateData.password = await bcryptjs_1.default.hash(password.trim(), 10);
        }
        const user = await prisma_1.default.user.update({
            where: { id: Number(id) },
            data: updateData,
            select: {
                id: true, name: true, email: true, role: true, isActive: true, branchId: true,
                branch: { select: { id: true, name: true, code: true } },
            },
        });
        // Sync junction table
        await syncUserBranches(Number(id), resolvedIds);
        // Fetch updated branches
        const userBranches = await prisma_1.default.userBranch.findMany({
            where: { userId: Number(id) },
            select: { branch: { select: { id: true, name: true, code: true } } },
        });
        res.json({ ...user, branches: userBranches.map(ub => ub.branch) });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.updateUser = updateUser;
