import { Router } from 'express';
import { getAll, getOne, create, update, remove, togglePost } from '../controllers/journalEntryController';
import { authenticate } from '../middleware/auth';

const router = Router();
router.get('/',         authenticate, getAll);
router.get('/:id',      authenticate, getOne);
router.post('/',        authenticate, create);
router.put('/:id',      authenticate, update);
router.delete('/:id',   authenticate, remove);
router.patch('/:id/toggle-post', authenticate, togglePost);
export default router;
