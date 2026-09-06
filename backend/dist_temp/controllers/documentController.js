"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createExcel = exports.moveDocument = exports.deleteDocument = exports.downloadDocument = exports.uploadDocument = exports.getDocuments = exports.deleteFolder = exports.renameFolder = exports.createFolder = exports.getFolders = exports.upload = void 0;
const prisma_1 = __importDefault(require("../lib/prisma"));
const multer_1 = __importDefault(require("multer"));
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const exceljs_1 = __importDefault(require("exceljs"));
// ── Multer storage ─────────────────────────────────────────
const storage = multer_1.default.diskStorage({
    destination: (_req, _file, cb) => {
        const dir = path_1.default.join(process.cwd(), 'uploads', 'documents');
        if (!fs_1.default.existsSync(dir))
            fs_1.default.mkdirSync(dir, { recursive: true });
        cb(null, dir);
    },
    filename: (_req, file, cb) => {
        const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
        cb(null, unique + path_1.default.extname(file.originalname));
    },
});
exports.upload = (0, multer_1.default)({ storage, limits: { fileSize: 20 * 1024 * 1024 } }); // 20MB
// ── Folders ────────────────────────────────────────────────
const getFolders = async (_req, res) => {
    try {
        const folders = await prisma_1.default.documentFolder.findMany({
            include: { children: true, _count: { select: { documents: true } } },
            orderBy: { name: 'asc' },
        });
        res.json(folders);
    }
    catch (e) {
        res.status(500).json({ message: 'Server error', error: e });
    }
};
exports.getFolders = getFolders;
const createFolder = async (req, res) => {
    try {
        const { name, parentId } = req.body;
        if (!name) {
            res.status(400).json({ message: 'name is required' });
            return;
        }
        const folder = await prisma_1.default.documentFolder.create({
            data: { name, parentId: parentId ? Number(parentId) : null },
        });
        res.status(201).json(folder);
    }
    catch (e) {
        res.status(500).json({ message: 'Server error', error: e });
    }
};
exports.createFolder = createFolder;
const renameFolder = async (req, res) => {
    try {
        const folder = await prisma_1.default.documentFolder.update({
            where: { id: Number(req.params.id) },
            data: { name: req.body.name },
        });
        res.json(folder);
    }
    catch (e) {
        res.status(500).json({ message: 'Server error', error: e });
    }
};
exports.renameFolder = renameFolder;
const deleteFolder = async (req, res) => {
    try {
        const id = Number(req.params.id);
        // Delete all documents inside first
        const docs = await prisma_1.default.document.findMany({ where: { folderId: id } });
        for (const doc of docs) {
            const fp = path_1.default.join(process.cwd(), 'uploads', 'documents', doc.fileName);
            if (fs_1.default.existsSync(fp))
                fs_1.default.unlinkSync(fp);
        }
        await prisma_1.default.document.deleteMany({ where: { folderId: id } });
        await prisma_1.default.documentFolder.delete({ where: { id } });
        res.json({ message: 'Deleted' });
    }
    catch (e) {
        res.status(500).json({ message: 'Server error', error: e });
    }
};
exports.deleteFolder = deleteFolder;
// ── Documents ──────────────────────────────────────────────
const getDocuments = async (req, res) => {
    try {
        const folderId = req.query.folderId;
        const where = {};
        if (folderId === 'root')
            where.folderId = null;
        else if (folderId)
            where.folderId = Number(folderId);
        const docs = await prisma_1.default.document.findMany({
            where, include: { folder: { select: { name: true } } },
            orderBy: { createdAt: 'desc' },
        });
        res.json(docs);
    }
    catch (e) {
        res.status(500).json({ message: 'Server error', error: e });
    }
};
exports.getDocuments = getDocuments;
const uploadDocument = async (req, res) => {
    try {
        if (!req.file) {
            res.status(400).json({ message: 'No file uploaded' });
            return;
        }
        const { folderId, notes, name } = req.body;
        const doc = await prisma_1.default.document.create({
            data: {
                name: name || req.file.originalname,
                fileName: req.file.filename,
                fileType: req.file.mimetype,
                fileSize: req.file.size,
                filePath: req.file.path,
                folderId: folderId ? Number(folderId) : null,
                notes: notes || null,
            },
        });
        res.status(201).json(doc);
    }
    catch (e) {
        res.status(500).json({ message: 'Server error', error: e });
    }
};
exports.uploadDocument = uploadDocument;
const downloadDocument = async (req, res) => {
    try {
        const doc = await prisma_1.default.document.findUnique({ where: { id: Number(req.params.id) } });
        if (!doc) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        const fp = path_1.default.join(process.cwd(), 'uploads', 'documents', doc.fileName);
        if (!fs_1.default.existsSync(fp)) {
            res.status(404).json({ message: 'File not found on disk' });
            return;
        }
        res.download(fp, doc.name);
    }
    catch (e) {
        res.status(500).json({ message: 'Server error', error: e });
    }
};
exports.downloadDocument = downloadDocument;
const deleteDocument = async (req, res) => {
    try {
        const doc = await prisma_1.default.document.findUnique({ where: { id: Number(req.params.id) } });
        if (!doc) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        const fp = path_1.default.join(process.cwd(), 'uploads', 'documents', doc.fileName);
        if (fs_1.default.existsSync(fp))
            fs_1.default.unlinkSync(fp);
        await prisma_1.default.document.delete({ where: { id: Number(req.params.id) } });
        res.json({ message: 'Deleted' });
    }
    catch (e) {
        res.status(500).json({ message: 'Server error', error: e });
    }
};
exports.deleteDocument = deleteDocument;
const moveDocument = async (req, res) => {
    try {
        const { folderId } = req.body;
        const doc = await prisma_1.default.document.update({
            where: { id: Number(req.params.id) },
            data: { folderId: folderId ? Number(folderId) : null },
        });
        res.json(doc);
    }
    catch (e) {
        res.status(500).json({ message: 'Server error', error: e });
    }
};
exports.moveDocument = moveDocument;
const createExcel = async (req, res) => {
    try {
        const { name, folderId, sheetName } = req.body;
        if (!name) {
            res.status(400).json({ message: 'name is required' });
            return;
        }
        const wb = new exceljs_1.default.Workbook();
        wb.creator = 'AccuBooks';
        wb.created = new Date();
        const ws = wb.addWorksheet(sheetName || 'Sheet1');
        // Default header style
        ws.getRow(1).font = { bold: true, size: 11 };
        ws.columns = [
            { header: 'বিবরণ', key: 'desc', width: 30 },
            { header: 'পরিমাণ', key: 'qty', width: 15 },
            { header: 'একক মূল্য', key: 'rate', width: 15 },
            { header: 'মোট', key: 'total', width: 15 },
        ];
        ws.getRow(1).eachCell(cell => {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9E1F2' } };
            cell.border = { bottom: { style: 'thin' } };
        });
        const dir = path_1.default.join(process.cwd(), 'uploads', 'documents');
        if (!fs_1.default.existsSync(dir))
            fs_1.default.mkdirSync(dir, { recursive: true });
        const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
        const fileName = unique + '.xlsx';
        const filePath = path_1.default.join(dir, fileName);
        await wb.xlsx.writeFile(filePath);
        const stats = fs_1.default.statSync(filePath);
        const safeName = name.endsWith('.xlsx') ? name : name + '.xlsx';
        const doc = await prisma_1.default.document.create({
            data: {
                name: safeName,
                fileName,
                fileType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                fileSize: stats.size,
                filePath,
                folderId: folderId ? Number(folderId) : null,
            },
        });
        res.status(201).json(doc);
    }
    catch (e) {
        res.status(500).json({ message: 'Server error', error: e });
    }
};
exports.createExcel = createExcel;
