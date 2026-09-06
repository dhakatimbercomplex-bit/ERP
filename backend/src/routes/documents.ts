import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import {
  getFolders, createFolder, renameFolder, deleteFolder,
  getDocuments, uploadDocument, downloadDocument, deleteDocument, moveDocument,
  upload,
} from '../controllers/documentController';

const router = Router();
router.use(authenticate);

// Folders
router.get   ('/folders',        getFolders);
router.post  ('/folders',        createFolder);
router.put   ('/folders/:id',    renameFolder);
router.delete('/folders/:id',    deleteFolder);

// Documents
router.get   ('/',               getDocuments);
router.post  ('/',               upload.single('file'), uploadDocument);
router.get   ('/:id/download',   downloadDocument);
router.put   ('/:id/move',       moveDocument);
router.delete('/:id',            deleteDocument);

export default router;
