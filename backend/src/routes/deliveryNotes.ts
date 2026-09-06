import { Router } from 'express';
import { getAll, getOne, create, update, remove, pendingItems, customerOrders, nextNumber, createInvoice } from '../controllers/deliveryNoteController';
import { authenticate } from '../middleware/auth';

const router = Router();
router.get('/next-number',         authenticate, nextNumber);
router.get('/pending/:customerId', authenticate, pendingItems);
router.get('/orders/:customerId',  authenticate, customerOrders);
router.get('/',    authenticate, getAll);
router.get('/:id',         authenticate, getOne);
router.post('/:id/invoice', authenticate, createInvoice);
router.post('/',            authenticate, create);
router.put('/:id', authenticate, update);
router.delete('/:id', authenticate, remove);
export default router;
