import { Response } from 'express';
import prisma from '../lib/prisma';
import { AuthRequest } from '../middleware/auth';

export const getAll = async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const branches = await prisma.branch.findMany({ orderBy: { id: 'asc' } });
    res.json(branches);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error });
  }
};

export const getOne = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const branch = await prisma.branch.findUnique({ where: { id: Number(req.params.id) } });
    if (!branch) { res.status(404).json({ message: 'Branch not found' }); return; }
    res.json(branch);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error });
  }
};

export const create = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { code, name, address, phone, email } = req.body;
    if (!code || !name) {
      res.status(400).json({ message: 'code and name are required' });
      return;
    }
    const branch = await prisma.branch.create({
      data: { code, name, address, phone, email },
    });
    res.status(201).json(branch);
  } catch (error: any) {
    if (error.code === 'P2002') {
      res.status(400).json({ message: 'Branch code already exists' });
      return;
    }
    res.status(500).json({ message: 'Server error', error });
  }
};

export const update = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name, address, phone, email, isActive } = req.body;
    const branch = await prisma.branch.update({
      where: { id: Number(req.params.id) },
      data: { name, address, phone, email, isActive },
    });
    res.json(branch);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error });
  }
};

export const remove = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    if (id === 1) {
      res.status(400).json({ message: 'Cannot delete the Main Branch' });
      return;
    }
    await prisma.branch.delete({ where: { id } });
    res.json({ message: 'Branch deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error });
  }
};
