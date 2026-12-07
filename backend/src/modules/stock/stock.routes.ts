import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requireRoles } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import * as stockController from './stock.controller';
import { stockInSchema, stockOutSchema } from './stock.validation';

const router = Router();
router.use(authenticate);

router.get('/', stockController.list);
router.get('/movements', stockController.movements);
router.get('/low-stock', stockController.lowStock);
router.get('/out-of-stock', stockController.outOfStock);
router.post(
  '/in',
  requireRoles('admin', 'stock_manager'),
  validate(stockInSchema),
  stockController.stockIn,
);
router.post(
  '/out',
  requireRoles('admin', 'stock_manager'),
  validate(stockOutSchema),
  stockController.stockOut,
);
router.get('/:productId', stockController.getByProduct);

export default router;
