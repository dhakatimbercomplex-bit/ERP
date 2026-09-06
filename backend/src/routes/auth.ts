import { Router } from 'express';
import { register, login, getMe, getUsers, updateUser } from '../controllers/authController';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

router.post('/register', authenticate, authorize('ADMIN'), register);
router.post('/login', login);
router.get('/me', authenticate, getMe);
router.get('/users', authenticate, authorize('ADMIN'), getUsers);
router.put('/users/:id', authenticate, authorize('ADMIN'), updateUser);

export default router;
