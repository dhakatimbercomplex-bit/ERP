import { Router } from 'express';
import { getAll, getOne, create, update, remove, uploadAttachment, deleteAttachment, uploadMiddleware } from '../controllers/purchaseInvoiceController';
import { authenticate } from '../middleware/auth';

const router = Router();
router.get('/', authenticate, getAll);
router.get('/:id', authenticate, getOne);
router.post('/', authenticate, create);
router.put('/:id', authenticate, update);
router.delete('/:id', authenticate, remove);
router.post('/:id/attachment', authenticate, uploadMiddleware, uploadAttachment);
router.delete('/:id/attachment', authenticate, deleteAttachment);
export default router;
