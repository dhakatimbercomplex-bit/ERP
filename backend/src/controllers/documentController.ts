import { Request, Response } from 'express';
import prisma from '../lib/prisma';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { supabase } from '../lib/supabase';

// ── Multer storage ─────────────────────────────────────────
const storage = multer.memoryStorage();
export const upload = multer({ storage, limits: { fileSize: 20 * 1024 * 1024 } }); // 20MB

// ── Folders ────────────────────────────────────────────────

export const getFolders = async (_req: Request, res: Response): Promise<void> => {
  try {
    const folders = await prisma.documentFolder.findMany({
      include: { children: true, _count: { select: { documents: true } } },
      orderBy: { name: 'asc' },
    });
    res.json(folders);
  } catch (e) { res.status(500).json({ message: 'Server error', error: e }); }
};

export const createFolder = async (req: Request, res: Response): Promise<void> => {
  try {
    const { name, parentId } = req.body;
    if (!name) { res.status(400).json({ message: 'name is required' }); return; }
    const folder = await prisma.documentFolder.create({
      data: { name, parentId: parentId ? Number(parentId) : null },
    });
    res.status(201).json(folder);
  } catch (e) { res.status(500).json({ message: 'Server error', error: e }); }
};

export const renameFolder = async (req: Request, res: Response): Promise<void> => {
  try {
    const folder = await prisma.documentFolder.update({
      where: { id: Number(req.params.id) },
      data: { name: req.body.name },
    });
    res.json(folder);
  } catch (e) { res.status(500).json({ message: 'Server error', error: e }); }
};

export const deleteFolder = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    // Delete all documents inside first
    const docs = await prisma.document.findMany({ where: { folderId: id } });
    const filePaths = docs.map(doc => doc.filePath);
    if (filePaths.length > 0) {
      await supabase.storage.from('uploads').remove(filePaths);
    }
    await prisma.document.deleteMany({ where: { folderId: id } });
    await prisma.documentFolder.delete({ where: { id } });
    res.json({ message: 'Deleted' });
  } catch (e) { res.status(500).json({ message: 'Server error', error: e }); }
};

// ── Documents ──────────────────────────────────────────────

export const getDocuments = async (req: Request, res: Response): Promise<void> => {
  try {
    const folderId = req.query.folderId;
    const orderId  = req.query.orderId;
    const where: any = {};
    if (folderId === 'root') where.folderId = null;
    else if (folderId)       where.folderId = Number(folderId);
    if (orderId)             where.orderId = Number(orderId);
    const docs = await prisma.document.findMany({
      where, include: { folder: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json(docs);
  } catch (e) { res.status(500).json({ message: 'Server error', error: e }); }
};

export const uploadDocument = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.file) { res.status(400).json({ message: 'No file uploaded' }); return; }

    const { folderId, notes, name, type, orderId } = req.body;
    const fileExt = path.extname(req.file.originalname);
    const fileName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${fileExt}`;

    const { data, error } = await supabase.storage
      .from('uploads')
      .upload(`documents/${fileName}`, req.file.buffer, {
        contentType: req.file.mimetype,
      });

    if (error) throw error;

    const doc = await prisma.document.create({
      data: {
        name:     name || req.file.originalname,
        fileName: fileName,
        fileType: req.file.mimetype,
        fileSize: req.file.size,
        filePath: `documents/${fileName}`, // Relative path in bucket
        type:     type || null,
        orderId:  orderId ? Number(orderId) : null,
        folderId: folderId ? Number(folderId) : null,
        notes:    notes || null,
      },
    });
    res.status(201).json(doc);
  } catch (e) { res.status(500).json({ message: 'Server error', error: e }); }
};

export const downloadDocument = async (req: Request, res: Response): Promise<void> => {
  try {
    const doc = await prisma.document.findUnique({ where: { id: Number(req.params.id) } });
    if (!doc) { res.status(404).json({ message: 'Not found' }); return; }

    const { data, error } = await supabase.storage
      .from('uploads')
      .createSignedUrl(doc.filePath, 60);

    if (error) throw error;
    res.redirect(data.signedUrl);
  } catch (e) { res.status(500).json({ message: 'Server error', error: e }); }
};

export const deleteDocument = async (req: Request, res: Response): Promise<void> => {
  try {
    const doc = await prisma.document.findUnique({ where: { id: Number(req.params.id) } });
    if (!doc) { res.status(404).json({ message: 'Not found' }); return; }

    await supabase.storage
      .from('uploads')
      .remove([doc.filePath]);

    await prisma.document.delete({ where: { id: Number(req.params.id) } });
    res.json({ message: 'Deleted' });
  } catch (e) { res.status(500).json({ message: 'Server error', error: e }); }
};

export const moveDocument = async (req: Request, res: Response): Promise<void> => {
  try {
    const { folderId } = req.body;
    const doc = await prisma.document.update({
      where: { id: Number(req.params.id) },
      data: { folderId: folderId ? Number(folderId) : null },
    });
    res.json(doc);
  } catch (e) { res.status(500).json({ message: 'Server error', error: e }); }
};
