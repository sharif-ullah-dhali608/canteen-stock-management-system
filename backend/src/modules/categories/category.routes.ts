import { Request, Response, Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requireRoles } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { AppError } from '../../utils/AppError';
import { sendPaginated, sendSuccess } from '../../utils/apiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';
import { ProductModel } from '../products/product.model';
import { CategoryModel } from './category.model';
import { createCategorySchema, updateCategorySchema } from './category.validation';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);
    const filter: Record<string, unknown> = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.search && typeof req.query.search === 'string') {
      filter.name = new RegExp(req.query.search.trim(), 'i');
    }

    const [categories, total] = await Promise.all([
      CategoryModel.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
      CategoryModel.countDocuments(filter),
    ]);
    sendPaginated(res, categories, buildPaginationMeta(page, limit, total));
  }),
);

router.post(
  '/',
  requireRoles('admin'),
  validate(createCategorySchema),
  asyncHandler(async (req: Request, res: Response) => {
    const category = await CategoryModel.create(req.body);
    sendSuccess(res, category, 'Category created successfully', 201);
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req: Request, res: Response) => {
    const category = await CategoryModel.findById(req.params.id).lean();
    if (!category) throw new AppError(404, 'Category not found', 'NOT_FOUND');
    sendSuccess(res, category, 'Category fetched successfully');
  }),
);

router.patch(
  '/:id',
  requireRoles('admin'),
  validate(updateCategorySchema),
  asyncHandler(async (req: Request, res: Response) => {
    const category = await CategoryModel.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!category) throw new AppError(404, 'Category not found', 'NOT_FOUND');
    sendSuccess(res, category, 'Category updated successfully');
  }),
);

router.delete(
  '/:id',
  requireRoles('admin'),
  asyncHandler(async (req: Request, res: Response) => {
    const category = await CategoryModel.findById(req.params.id);
    if (!category) throw new AppError(404, 'Category not found', 'NOT_FOUND');

    const activeProducts = await ProductModel.countDocuments({
      categoryId: category._id,
      status: { $ne: 'archived' },
    });
    if (activeProducts > 0) {
      throw new AppError(
        409,
        'Cannot archive category that has active products',
        'CATEGORY_IN_USE',
      );
    }

    category.status = 'archived';
    await category.save();
    sendSuccess(res, category, 'Category archived successfully');
  }),
);

export default router;
