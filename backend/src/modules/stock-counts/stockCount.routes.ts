import { Request, Response, Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requireRoles } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { sendPaginated, sendSuccess } from '../../utils/apiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import * as stockCountService from './stockCount.service';
import {
  createStockCountSchema,
  reviewStockCountSchema,
  upsertStockCountItemsSchema,
} from './stockCount.validation';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  requireRoles('admin', 'manager', 'stock_manager'),
  asyncHandler(async (req: Request, res: Response) => {
    const { counts, pagination } = await stockCountService.listStockCounts(
      req.query as Record<string, unknown>,
    );
    sendPaginated(res, counts, pagination);
  }),
);

router.post(
  '/',
  requireRoles('admin', 'stock_manager'),
  validate(createStockCountSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const count = await stockCountService.createStockCount(req.body, req.user!.id);
    sendSuccess(res, count, 'Stock count session created', 201);
  }),
);

router.get(
  '/:id',
  requireRoles('admin', 'manager', 'stock_manager'),
  asyncHandler(async (req: Request, res: Response) => {
    const count = await stockCountService.getStockCountById(String(req.params.id));
    sendSuccess(res, count, 'Stock count session fetched');
  }),
);

router.post(
  '/:id/items',
  requireRoles('admin', 'stock_manager'),
  validate(upsertStockCountItemsSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const count = await stockCountService.upsertStockCountItems(String(req.params.id), req.body.items);
    sendSuccess(res, count, 'Stock count items saved');
  }),
);

router.post(
  '/:id/submit',
  requireRoles('admin', 'stock_manager'),
  asyncHandler(async (req: Request, res: Response) => {
    const count = await stockCountService.submitStockCount(String(req.params.id));
    sendSuccess(res, count, 'Stock count submitted for approval');
  }),
);

router.post(
  '/:id/approve',
  requireRoles('admin', 'manager'),
  validate(reviewStockCountSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const count = await stockCountService.approveStockCount(
      String(req.params.id),
      req.user!.id,
      req.body.reviewNotes,
      req.requestId,
    );
    sendSuccess(res, count, 'Stock count approved and stock updated');
  }),
);

router.post(
  '/:id/reject',
  requireRoles('admin', 'manager'),
  validate(reviewStockCountSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const count = await stockCountService.rejectStockCount(
      String(req.params.id),
      req.user!.id,
      req.body.reviewNotes,
      req.requestId,
    );
    sendSuccess(res, count, 'Stock count rejected');
  }),
);

export default router;
