import { Router } from 'express';
import {
  profitLoss, balanceSheet, customerSummary,
  supplierSummary, receiptsSummary, payrollSummary,
  expenseReport, loanReport, cashFlow, trialBalance, bankStatement,
  woodUsageReport, deliveryReport, fixedAssetReport, itemSalesReport
} from '../controllers/reportController';
import { authenticate } from '../middleware/auth';

const router = Router();
router.get('/profit-loss',       authenticate, profitLoss);
router.get('/balance-sheet',     authenticate, balanceSheet);
router.get('/customer-summary',  authenticate, customerSummary);
router.get('/supplier-summary',  authenticate, supplierSummary);
router.get('/receipts-summary',  authenticate, receiptsSummary);
router.get('/payroll-summary',   authenticate, payrollSummary);
router.get('/expense-report',    authenticate, expenseReport);
router.get('/loan-report',       authenticate, loanReport);
router.get('/cash-flow',         authenticate, cashFlow);
router.get('/trial-balance',     authenticate, trialBalance);
router.get('/bank-statement',    authenticate, bankStatement);
router.get('/wood-usage',        authenticate, woodUsageReport);
router.get('/item-sales',        authenticate, itemSalesReport);
router.get('/delivery',          authenticate, deliveryReport);
router.get('/fixed-assets',      authenticate, fixedAssetReport);
export default router;
