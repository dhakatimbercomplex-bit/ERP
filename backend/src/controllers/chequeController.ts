import { Request, Response } from 'express';
import prisma from '../lib/prisma';
import { AuthRequest } from '../middleware/auth';
import { getBranchFilter, getCreateBranchId } from '../utils/branchFilter';

export const getAll = async (req: AuthRequest, res: Response) => {
  try {
    const { status, chequeType, payee, from, to } = req.query;
    const where: Record<string, unknown> = { ...getBranchFilter(req) };
    if (status) where.status = status;
    if (chequeType) where.chequeType = chequeType;
    if (payee) where.payee = { contains: String(payee) };
    if (from || to) {
      where.chequeDate = {};
      if (from) (where.chequeDate as Record<string, unknown>).gte = new Date(String(from));
      if (to) (where.chequeDate as Record<string, unknown>).lte = new Date(String(to));
    }
    const cheques = await prisma.cheque.findMany({
      where,
      orderBy: [{ chequeDate: 'desc' }, { id: 'desc' }],
    });
    res.json(cheques);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error });
  }
};

export const getOne = async (req: AuthRequest, res: Response) => {
  try {
    const cheque = await prisma.cheque.findUnique({
      where: { id: Number(req.params.id) },
    });
    if (!cheque) {
      return res.status(404).json({ message: 'Cheque not found' });
    }
    res.json(cheque);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error });
  }
};

export const create = async (req: AuthRequest, res: Response) => {
  try {
    const {
      chequeNumber,
      chequeDate,
      amount,
      payee,
      chequeType,
      status,
      bankAccountName,
      bankName,
      reference,
      notes,
      dueDate,
    } = req.body;
    const cheque = await prisma.cheque.create({
      data: {
        chequeNumber: String(chequeNumber ?? ''),
        chequeDate: new Date(chequeDate ?? Date.now()),
        amount: Number(amount) || 0,
        payee: String(payee ?? ''),
        chequeType: String(chequeType ?? 'Payment'),
        status: String(status ?? 'Pending'),
        bankAccountName: bankAccountName ? String(bankAccountName) : null,
        bankName: bankName ? String(bankName) : null,
        reference: reference ? String(reference) : null,
        notes: notes ? String(notes) : null,
        dueDate: dueDate ? new Date(String(dueDate)) : null,
        branchId: getCreateBranchId(req),
      },
    });
    res.status(201).json(cheque);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error });
  }
};

export const update = async (req: AuthRequest, res: Response) => {
  try {
    const {
      chequeNumber,
      chequeDate,
      amount,
      payee,
      chequeType,
      status,
      bankAccountName,
      bankName,
      reference,
      notes,
      dueDate,
    } = req.body;
    const cheque = await prisma.cheque.update({
      where: { id: Number(req.params.id) },
      data: {
        ...(chequeNumber !== undefined ? { chequeNumber: String(chequeNumber) } : {}),
        ...(chequeDate !== undefined ? { chequeDate: new Date(chequeDate) } : {}),
        ...(amount !== undefined ? { amount: Number(amount) } : {}),
        ...(payee !== undefined ? { payee: String(payee) } : {}),
        ...(chequeType !== undefined ? { chequeType: String(chequeType) } : {}),
        ...(status !== undefined ? { status: String(status) } : {}),
        ...(bankAccountName !== undefined ? { bankAccountName: bankAccountName ? String(bankAccountName) : null } : {}),
        ...(bankName !== undefined ? { bankName: bankName ? String(bankName) : null } : {}),
        ...(reference !== undefined ? { reference: reference ? String(reference) : null } : {}),
        ...(notes !== undefined ? { notes: notes ? String(notes) : null } : {}),
        ...(dueDate !== undefined ? { dueDate: dueDate ? new Date(String(dueDate)) : null } : {}),
      },
    });
    res.json(cheque);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error });
  }
};

export const remove = async (req: AuthRequest, res: Response) => {
  try {
    const cheque = await prisma.cheque.delete({
      where: { id: Number(req.params.id) },
    });
    res.json(cheque);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error });
  }
};
