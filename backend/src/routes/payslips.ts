import { Router } from 'express';
import { getAll, getOne, create, update, remove, generateBulk, getAttendanceSummary, getLoanBalance, getSalarySummary, applyLoanDeductions } from '../controllers/payslipController';
import { authenticate } from '../middleware/auth';

const router = Router();
router.get('/attendance-summary', authenticate, getAttendanceSummary);
router.get('/loan-balance', authenticate, getLoanBalance);
router.post('/apply-loan-deductions', authenticate, applyLoanDeductions);
router.get('/salary-summary', authenticate, getSalarySummary);
router.get('/', authenticate, getAll);
router.get('/:id', authenticate, getOne);
router.post('/', authenticate, create);
router.post('/generate-bulk', authenticate, generateBulk);
router.put('/:id', authenticate, update);
router.delete('/:id', authenticate, remove);
export default router;
