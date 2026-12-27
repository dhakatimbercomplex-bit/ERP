import { Router } from 'express';
import { getAll, getOne, create, update, remove, addRepayment, updateRepayment, deleteRepayment, processWeeklyDeductions } from '../controllers/loanController';
import { authenticate } from '../middleware/auth';

const router = Router();
router.get('/',                        authenticate, getAll);
router.get('/:id',                     authenticate, getOne);
router.post('/',                       authenticate, create);
router.put('/:id',                     authenticate, update);
router.delete('/:id',                  authenticate, remove);
router.post('/:id/repayments',                    authenticate, addRepayment);
router.put('/:id/repayments/:repaymentId',        authenticate, updateRepayment);
router.delete('/:id/repayments/:repaymentId',     authenticate, deleteRepayment);
router.post('/process-weekly-deductions',         authenticate, processWeeklyDeductions);

export default router;
