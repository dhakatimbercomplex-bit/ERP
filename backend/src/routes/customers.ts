import { Router } from 'express';
import { getAll, getOne, create, update, remove, getLedger } from '../controllers/customerController';
import { authenticate } from '../middleware/auth';

const router = Router();
router.get('/', authenticate, getAll);
router.get('/:id/ledger', authenticate, getLedger);
router.get('/:id', authenticate, getOne);
router.post('/', authenticate, create);
router.put('/:id', authenticate, update);
router.delete('/:id', authenticate, remove);
export default router;
