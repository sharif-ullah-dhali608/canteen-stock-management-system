import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requireRoles } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import * as productController from './product.controller';
import { createProductSchema, updateProductSchema } from './product.validation';

const router = Router();
router.use(authenticate);

router.get('/', productController.list);
router.post('/', requireRoles('admin'), validate(createProductSchema), productController.create);
router.get('/:id', productController.getById);
router.patch(
  '/:id',
  requireRoles('admin'),
  validate(updateProductSchema),
  productController.update,
);
router.delete('/:id', requireRoles('admin'), productController.remove);
router.get('/:id/stock', productController.getStock);
router.get('/:id/movements', productController.getMovements);

export default router;
