import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { getAll, getOne, create, update, remove } from '../controllers/chequeController';

const router = Router();

router.get('/', authenticate, getAll);
router.get('/:id', authenticate, getOne);
router.post('/', authenticate, create);
router.put('/:id', authenticate, update);
router.delete('/:id', authenticate, remove);

export default router;
