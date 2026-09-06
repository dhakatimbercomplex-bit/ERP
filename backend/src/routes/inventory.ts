import { Router } from 'express';
import { getAll, getOne, create, update, remove, adjustStock } from '../controllers/inventoryController';
import { authenticate } from '../middleware/auth';

const router = Router();
router.get('/',              authenticate, getAll);
router.get('/:id',           authenticate, getOne);
router.post('/',             authenticate, create);
router.put('/:id',           authenticate, update);
router.patch('/:id/adjust',  authenticate, adjustStock);
router.delete('/:id',        authenticate, remove);
export default router;
