import { Request, Response, Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requireRoles } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { AppError } from '../../utils/AppError';
import { sendPaginated, sendSuccess } from '../../utils/apiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';
import { PurchaseModel } from '../purchases/purchase.model';
import { ProductModel } from '../products/product.model';
import { StockBalanceModel } from '../stock/stockBalance.model';
import { StockMovementModel } from '../stock/stockMovement.model';
import { UnitModel } from './unit.model';
import { createUnitSchema, updateUnitSchema } from './unit.validation';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);
    const filter: Record<string, unknown> = {};
    if (req.query.status) filter.status = req.query.status;

    const [units, total] = await Promise.all([
      UnitModel.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
      UnitModel.countDocuments(filter),
    ]);
    sendPaginated(res, units, buildPaginationMeta(page, limit, total));
  }),
);

router.post(
  '/',
  requireRoles('admin'),
  validate(createUnitSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const unit = await UnitModel.create(req.body);
    sendSuccess(res, unit, 'Unit created successfully', 201);
  }),
);

router.patch(
  '/:id',
  requireRoles('admin'),
  validate(updateUnitSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const unit = await UnitModel.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!unit) throw new AppError(404, 'Unit not found', 'NOT_FOUND');
    sendSuccess(res, unit, 'Unit updated successfully');
  }),
);

router.delete(
  '/:id',
  requireRoles('admin'),
  asyncHandler(async (req: Request, res: Response) => {
    const unit = await UnitModel.findById(req.params.id);
    if (!unit) throw new AppError(404, 'Unit not found', 'NOT_FOUND');

    const [activeProducts, configuredProducts, balances, movements, purchases] = await Promise.all([
      ProductModel.countDocuments({ unitId: unit._id, status: { $ne: 'archived' } }),
      ProductModel.countDocuments({ additionalUnitIds: unit._id, status: { $ne: 'archived' } }),
      StockBalanceModel.countDocuments({ 'additionalBalances.unitId': unit._id }),
      StockMovementModel.countDocuments({ unitId: unit._id }),
      PurchaseModel.countDocuments({ 'items.unitId': unit._id }),
    ]);
    if (activeProducts + configuredProducts + balances + movements + purchases > 0) {
      throw new AppError(409, 'Cannot archive a unit used by products or inventory records', 'UNIT_IN_USE');
    }

    unit.status = 'archived';
    await unit.save();
    sendSuccess(res, unit, 'Unit archived successfully');
  }),
);

export default router;
