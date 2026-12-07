import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requireRoles } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import * as userController from './user.controller';
import {
  createUserSchema,
  updateUserRoleSchema,
  updateUserSchema,
  updateUserStatusSchema,
} from './user.validation';

const router = Router();

router.use(authenticate, requireRoles('admin'));

router.get('/', userController.list);
router.post('/', validate(createUserSchema), userController.create);
router.get('/:id', userController.getById);
router.patch('/:id', validate(updateUserSchema), userController.update);
router.patch('/:id/status', validate(updateUserStatusSchema), userController.updateStatus);
router.patch('/:id/role', validate(updateUserRoleSchema), userController.updateRole);

export default router;
