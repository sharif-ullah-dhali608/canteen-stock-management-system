import { Request, Response, Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requireRoles } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { sendPaginated, sendSuccess } from '../../utils/apiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import * as dailyBalanceService from './dailyBalance.service';
import { createDailyBalanceSchema, updateDailyBalanceSchema } from './dailyBalance.validation';

const router = Router();
router.use(authenticate, requireRoles('admin', 'manager'));

router.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const { records, pagination } = await dailyBalanceService.listDailyBalances(
      req.query as Record<string, unknown>,
    );
    sendPaginated(res, records, pagination);
  }),
);

router.post(
  '/',
  validate(createDailyBalanceSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const record = await dailyBalanceService.createDailyBalance(
      req.body,
      req.user!.id,
      req.requestId,
    );
    sendSuccess(res, record, 'Daily balance recorded successfully', 201);
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req: Request, res: Response) => {
    const record = await dailyBalanceService.getDailyBalanceById(String(req.params.id));
    sendSuccess(res, record, 'Daily balance fetched successfully');
  }),
);

router.patch(
  '/:id',
  validate(updateDailyBalanceSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const record = await dailyBalanceService.updateDailyBalance(
      String(req.params.id),
      req.body,
      req.user!.id,
      req.requestId,
    );
    sendSuccess(res, record, 'Daily balance updated successfully');
  }),
);

export default router;