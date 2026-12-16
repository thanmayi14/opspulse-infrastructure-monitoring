import { Router } from 'express';
import makeAuthController from './authController.js';
import { createAuthMiddleware, authorize } from './authMiddleware.js';
import { USER_ROLES } from './User.js';

export default function createAuthRouter({ UserModel, jwtSecret }) {
  const router = Router();
  const controller = makeAuthController({ UserModel, jwtSecret });
  const authenticate = createAuthMiddleware(jwtSecret, UserModel);

  router.post('/register', controller.register);
  router.post('/login', controller.login);
  router.get('/me', authenticate, controller.currentUser);
  router.get('/users', authenticate, authorize(USER_ROLES.ADMIN), controller.listUsers);
  router.patch('/users/:userId/role', authenticate, authorize(USER_ROLES.ADMIN), controller.updateRole);

  return router;
}
