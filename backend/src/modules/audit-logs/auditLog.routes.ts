import { Request, Response, Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requireRoles } from '../../middleware/rbac.middleware';
import { AppError } from '../../utils/AppError';
import { sendPaginated, sendSuccess } from '../../utils/apiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';
import { AuditLogModel } from './auditLog.model';

const router = Router();
router.use(authenticate, requireRoles('admin'));

router.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);
    const filter: Record<string, unknown> = {};
    if (req.query.userId) filter.userId = req.query.userId;
    if (req.query.action) filter.action = req.query.action;
    if (req.query.entityType) filter.entityType = req.query.entityType;

    const [logs, total] = await Promise.all([
      AuditLogModel.find(filter)
        .populate('userId', 'fullName email role')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      AuditLogModel.countDocuments(filter),
    ]);

    sendPaginated(res, logs, buildPaginationMeta(page, limit, total));
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req: Request, res: Response) => {
    const log = await AuditLogModel.findById(req.params.id)
      .populate('userId', 'fullName email role')
      .lean();
    if (!log) throw new AppError(404, 'Audit log not found', 'NOT_FOUND');
    sendSuccess(res, log, 'Audit log fetched successfully');
  }),
);

export default router;
