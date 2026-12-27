import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import prisma from '../lib/prisma';
import { AuthRequest } from '../middleware/auth';

/* ─── helpers ─── */

/** Sync UserBranch rows for a user. Replaces all existing rows with the new set. */
async function syncUserBranches(userId: number, branchIds: number[]): Promise<void> {
  await prisma.userBranch.deleteMany({ where: { userId } });
  if (branchIds.length > 0) {
    await prisma.userBranch.createMany({
      data: branchIds.map(branchId => ({ userId, branchId })),
    });
  }
}

/** Build the JWT branch payload for a user. */
function buildBranchPayload(
  branchId: number | null,
  userBranches: { branchId: number }[]
): { branchId: number | null; branchIds: number[] } {
  const ids = userBranches.map(ub => ub.branchId);
  // Merge legacy branchId into the list
  if (branchId && !ids.includes(branchId)) ids.unshift(branchId);
  return { branchId: ids[0] ?? branchId ?? null, branchIds: ids };
}

/* ─── controllers ─── */

export const register = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name, email, password, role, branchId, branchIds } = req.body;
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      res.status(400).json({ message: 'Email already exists' });
      return;
    }
    const hashed = await bcrypt.hash(password, 10);
    const isAdminRole = role === 'ADMIN';

    // Determine primary branchId (for legacy single-branch field)
    const resolvedIds: number[] = isAdminRole
      ? []
      : Array.isArray(branchIds) && branchIds.length > 0
        ? branchIds.map(Number)
        : branchId ? [Number(branchId)] : [];

    const primaryBranchId = isAdminRole ? null : (resolvedIds[0] ?? null);

    const user = await prisma.user.create({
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
  } catch (error: any) {
    console.error('Auth controller error:', error);
    res.status(500).json({
      message: 'Server error',
      error: {
        message: error.message,
        name: error.name,
        code: error.code,
        meta: error.meta
      }
    });
  }
};

export const login = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body;
    const user = await prisma.user.findUnique({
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
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      res.status(401).json({ message: 'Invalid credentials' });
      return;
    }

    const { branchId, branchIds } = buildBranchPayload(user.branchId, user.branches);

    const token = jwt.sign(
      { userId: user.id, role: user.role, branchId, branchIds },
      process.env.JWT_SECRET!,
      { expiresIn: '7d' }
    );

    // Build branch list for frontend
    const branchList = user.branches.map(ub => ub.branch);
    if (user.branch && !branchList.find(b => b.id === user.branch!.id)) {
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
  } catch (error: any) {
    console.error('Auth controller error:', error);
    res.status(500).json({
      message: 'Server error',
      error: {
        message: error.message,
        name: error.name,
        code: error.code,
        meta: error.meta
      }
    });
  }
};

export const getMe = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      select: {
        id: true, name: true, email: true, role: true, branchId: true, createdAt: true,
        branch: { select: { id: true, name: true, code: true } },
        branches: { select: { branchId: true, branch: { select: { id: true, name: true, code: true } } } },
      },
    });
    if (!user) { res.status(404).json({ message: 'User not found' }); return; }

    const branchList = user.branches.map(ub => ub.branch);
    if (user.branch && !branchList.find(b => b.id === user.branch!.id)) {
      branchList.unshift(user.branch);
    }

    res.json({ ...user, branches: branchList });
  } catch (error: any) {
    console.error('Auth controller error:', error);
    res.status(500).json({
      message: 'Server error',
      error: {
        message: error.message,
        name: error.name,
        code: error.code,
        meta: error.meta
      }
    });
  }
};

export const getUsers = async (_req: Request, res: Response): Promise<void> => {
  try {
    const users = await prisma.user.findMany({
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
  } catch (error: any) {
    console.error('Auth controller error:', error);
    res.status(500).json({
      message: 'Server error',
      error: {
        message: error.message,
        name: error.name,
        code: error.code,
        meta: error.meta
      }
    });
  }
};

export const updateUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { name, role, isActive, branchId, branchIds } = req.body;
    const isAdminRole = role === 'ADMIN';

    const resolvedIds: number[] = isAdminRole
      ? []
      : Array.isArray(branchIds) && branchIds.length > 0
        ? branchIds.map(Number)
        : branchId ? [Number(branchId)] : [];

    const primaryBranchId = isAdminRole ? null : (resolvedIds[0] ?? null);

    const user = await prisma.user.update({
      where: { id: Number(id) },
      data: {
        ...(name !== undefined && { name }),
        ...(role !== undefined && { role }),
        ...(isActive !== undefined && { isActive }),
        branchId: primaryBranchId,
      },
      select: {
        id: true, name: true, email: true, role: true, isActive: true, branchId: true,
        branch: { select: { id: true, name: true, code: true } },
      },
    });

    // Sync junction table
    await syncUserBranches(Number(id), resolvedIds);

    // Fetch updated branches
    const userBranches = await prisma.userBranch.findMany({
      where: { userId: Number(id) },
      select: { branch: { select: { id: true, name: true, code: true } } },
    });

    res.json({ ...user, branches: userBranches.map(ub => ub.branch) });
  } catch (error: any) {
    console.error('Auth controller error:', error);
    res.status(500).json({
      message: 'Server error',
      error: {
        message: error.message,
        name: error.name,
        code: error.code,
        meta: error.meta
      }
    });
  }
};
