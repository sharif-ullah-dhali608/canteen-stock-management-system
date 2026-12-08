import { Request, Response, Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requireRoles } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { AppError } from '../../utils/AppError';
import { sendPaginated, sendSuccess } from '../../utils/apiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import * as expenseService from './expense.service';
import {
  createExpenseCategorySchema,
  createExpenseSchema,
  updateExpenseCategorySchema,
} from './expense.validation';

const router = Router();
router.use(authenticate, requireRoles('admin', 'manager'));

router.get(
  '/categories',
  asyncHandler(async (req: Request, res: Response) => {
    const { categories, pagination } = await expenseService.listExpenseCategories(
      req.query as Record<string, unknown>,
    );
    sendPaginated(res, categories, pagination);
  }),
);

router.post(
  '/categories',
  validate(createExpenseCategorySchema),
  asyncHandler(async (req: Request, res: Response) => {
    const category = await expenseService.createExpenseCategory(req.body);
    sendSuccess(res, category, 'Expense category created successfully', 201);
  }),
);

router.patch(
  '/categories/:id',
  validate(updateExpenseCategorySchema),
  asyncHandler(async (req: Request, res: Response) => {
    const category = await expenseService.updateExpenseCategory(String(req.params.id), req.body);
    sendSuccess(res, category, 'Expense category updated successfully');
  }),
);

router.delete(
  '/categories/:id',
  asyncHandler(async (req: Request, res: Response) => {
    const category = await expenseService.archiveExpenseCategory(String(req.params.id));
    sendSuccess(res, category, 'Expense category archived successfully');
  }),
);

router.get(
  '/monthly-report',
  asyncHandler(async (req: Request, res: Response) => {
    const requestedYear = req.query.year === undefined ? new Date().getUTCFullYear() : Number(req.query.year);
    if (!Number.isInteger(requestedYear) || requestedYear < 2000 || requestedYear > 2100) {
      throw new AppError(400, 'Year must be between 2000 and 2100', 'INVALID_YEAR');
    }
    const report = await expenseService.getMonthlyExpenseReport(requestedYear);
    sendSuccess(res, report, 'Monthly expense report generated successfully');
  }),
);

router.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const { expenses, pagination } = await expenseService.listExpenses(
      req.query as Record<string, unknown>,
    );
    sendPaginated(res, expenses, pagination);
  }),
);

router.post(
  '/',
  validate(createExpenseSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const expense = await expenseService.createExpense(req.body, req.user!.id, req.requestId);
    sendSuccess(res, expense, 'Expense recorded successfully', 201);
  }),
);

export default router;
