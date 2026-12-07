import { Request, Response, Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requireRoles } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { AppError } from '../../utils/AppError';
import { sendPaginated, sendSuccess } from '../../utils/apiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';
import { PurchaseModel } from '../purchases/purchase.model';
import { SupplierModel } from './supplier.model';
import { createSupplierSchema, updateSupplierSchema } from './supplier.validation';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  requireRoles('admin', 'manager'),
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);
    const filter: Record<string, unknown> = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.search && typeof req.query.search === 'string') {
      const regex = new RegExp(req.query.search.trim(), 'i');
      filter.$or = [{ name: regex }, { contactPerson: regex }, { phone: regex }, { email: regex }];
    }

    const [suppliers, total] = await Promise.all([
      SupplierModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      SupplierModel.countDocuments(filter),
    ]);
    sendPaginated(res, suppliers, buildPaginationMeta(page, limit, total));
  }),
);

router.post(
  '/',
  requireRoles('admin', 'manager'),
  validate(createSupplierSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const supplier = await SupplierModel.create(req.body);
    sendSuccess(res, supplier, 'Supplier created successfully', 201);
  }),
);

router.get(
  '/:id',
  requireRoles('admin', 'manager'),
  asyncHandler(async (req: Request, res: Response) => {
    const supplier = await SupplierModel.findById(req.params.id).lean();
    if (!supplier) throw new AppError(404, 'Supplier not found', 'NOT_FOUND');
    sendSuccess(res, supplier, 'Supplier fetched successfully');
  }),
);

router.patch(
  '/:id',
  requireRoles('admin', 'manager'),
  validate(updateSupplierSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const supplier = await SupplierModel.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!supplier) throw new AppError(404, 'Supplier not found', 'NOT_FOUND');
    sendSuccess(res, supplier, 'Supplier updated successfully');
  }),
);

router.delete(
  '/:id',
  requireRoles('admin', 'manager'),
  asyncHandler(async (req: Request, res: Response) => {
    const supplier = await SupplierModel.findByIdAndUpdate(
      req.params.id,
      { status: 'inactive' },
      { new: true },
    );
    if (!supplier) throw new AppError(404, 'Supplier not found', 'NOT_FOUND');
    sendSuccess(res, supplier, 'Supplier deactivated successfully');
  }),
);

router.get(
  '/:id/purchases',
  requireRoles('admin', 'manager'),
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);
    const filter = { supplierId: req.params.id };
    const [purchases, total] = await Promise.all([
      PurchaseModel.find(filter)
        .populate('createdBy', 'fullName')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean({ getters: true }),
      PurchaseModel.countDocuments(filter),
    ]);
    sendPaginated(res, purchases, buildPaginationMeta(page, limit, total));
  }),
);

export default router;
