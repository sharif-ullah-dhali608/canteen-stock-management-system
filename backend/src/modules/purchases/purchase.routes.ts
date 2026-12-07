import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requireRoles } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import * as purchaseController from './purchase.controller';
import { createPurchaseSchema, updatePurchaseSchema } from './purchase.validation';

const router = Router();
router.use(authenticate, requireRoles('admin', 'manager'));

router.get('/', purchaseController.list);
router.post('/', validate(createPurchaseSchema), purchaseController.create);
router.get('/:id', purchaseController.getById);
router.patch('/:id', validate(updatePurchaseSchema), purchaseController.update);
router.post('/:id/submit', purchaseController.submit);
router.post('/:id/receive', purchaseController.receive);
router.post('/:id/cancel', purchaseController.cancel);

export default router;
