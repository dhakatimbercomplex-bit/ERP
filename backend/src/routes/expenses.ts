import { Router } from 'express';
import { getAll, create, update, remove, migrateCategories, uploadAttachment, deleteAttachment, uploadMiddleware } from '../controllers/expenseController';
import { authenticate } from '../middleware/auth';

const router = Router();
router.get('/',    authenticate, getAll);
router.patch('/migrate-categories', authenticate, migrateCategories);
router.post('/',   authenticate, create);
router.put('/:id', authenticate, update);
router.delete('/:id', authenticate, remove);
router.post('/:id/attachment', authenticate, uploadMiddleware, uploadAttachment);
router.delete('/:id/attachment', authenticate, deleteAttachment);
export default router;
