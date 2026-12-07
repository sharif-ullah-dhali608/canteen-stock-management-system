import { Request, Response, Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requireRoles } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { sendPaginated, sendSuccess } from '../../utils/apiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import * as adjustmentService from './adjustment.service';
import { createAdjustmentSchema, reviewAdjustmentSchema } from './adjustment.validation';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  requireRoles('admin', 'manager', 'stock_manager'),
  asyncHandler(async (req: Request, res: Response) => {
    const { adjustments, pagination } = await adjustmentService.listAdjustments(
      req.query as Record<string, unknown>,
    );
    sendPaginated(res, adjustments, pagination);
  }),
);

router.post(
  '/',
  requireRoles('admin', 'stock_manager'),
  validate(createAdjustmentSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const adjustment = await adjustmentService.createAdjustment(
      req.body,
      req.user!.id,
      req.requestId,
    );
    sendSuccess(res, adjustment, 'Adjustment request submitted successfully', 201);
  }),
);

router.get(
  '/:id',
  requireRoles('admin', 'manager', 'stock_manager'),
  asyncHandler(async (req: Request, res: Response) => {
    const adjustment = await adjustmentService.getAdjustmentById(String(req.params.id));
    sendSuccess(res, adjustment, 'Adjustment request fetched successfully');
  }),
);

router.post(
  '/:id/approve',
  requireRoles('admin', 'manager'),
  validate(reviewAdjustmentSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const adjustment = await adjustmentService.approveAdjustment(
      String(req.params.id),
      req.user!.id,
      req.body.reviewNotes,
      req.requestId,
    );
    sendSuccess(res, adjustment, 'Adjustment request approved and stock updated');
  }),
);

router.post(
  '/:id/reject',
  requireRoles('admin', 'manager'),
  validate(reviewAdjustmentSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const adjustment = await adjustmentService.rejectAdjustment(
      String(req.params.id),
      req.user!.id,
      req.body.reviewNotes,
      req.requestId,
    );
    sendSuccess(res, adjustment, 'Adjustment request rejected');
  }),
);

export default router;
