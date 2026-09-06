import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import * as c from '../controllers/attendanceController';

const router = Router();

router.get('/',          authenticate, c.getAll);
router.get('/summary',   authenticate, c.getSummary);
router.post('/',         authenticate, c.upsert);
router.post('/bulk',     authenticate, c.bulkMark);
router.delete('/:id',    authenticate, c.remove);

export default router;
