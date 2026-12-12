import { randomBytes } from 'node:crypto';
import { AppError } from '../../utils/AppError';
import { roundCurrency } from '../../utils/decimal';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';
import { recordAuditLog } from '../audit-logs/auditLog.service';
import { ExpenseCategoryModel } from './expenseCategory.model';
import { ExpenseModel } from './expense.model';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function generateExpenseReference(): string {
  return `EXP-${Date.now()}-${randomBytes(3).toString('hex').toUpperCase()}`;
}

export async function listExpenseCategories(query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query);
  const filter: Record<string, unknown> = {};
  if (query.status === 'active' || query.status === 'archived') filter.status = query.status;
  if (typeof query.search === 'string' && query.search.trim()) {
    filter.name = new RegExp(escapeRegex(query.search.trim()), 'i');
  }

  const [categories, total] = await Promise.all([
    ExpenseCategoryModel.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
    ExpenseCategoryModel.countDocuments(filter),
  ]);
  return { categories, pagination: buildPaginationMeta(page, limit, total) };
}

export async function createExpenseCategory(input: { name: string; description?: string }) {
  return ExpenseCategoryModel.create({
    name: input.name,
    description: input.description ?? '',
  });
}

export async function updateExpenseCategory(
  id: string,
  input: { name?: string; description?: string; status?: 'active' | 'archived' },
) {
  const category = await ExpenseCategoryModel.findByIdAndUpdate(id, input, {
    new: true,
    runValidators: true,
  });
  if (!category) throw new AppError(404, 'Expense category not found', 'NOT_FOUND');
  return category;
}

export async function archiveExpenseCategory(id: string) {
  return updateExpenseCategory(id, { status: 'archived' });
}

export async function listExpenses(query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query);
  const filter: Record<string, unknown> = {};
  if (typeof query.categoryId === 'string' && query.categoryId) {
    filter.categoryId = query.categoryId;
  }
  if (typeof query.search === 'string' && query.search.trim()) {
    const search = new RegExp(escapeRegex(query.search.trim()), 'i');
    filter.$or = [{ title: search }, { referenceNo: search }];
  }

  const [expenses, total] = await Promise.all([
    ExpenseModel.find(filter)
      .populate('categoryId', 'name')
      .populate('createdBy', 'fullName')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ExpenseModel.countDocuments(filter),
  ]);
  return { expenses, pagination: buildPaginationMeta(page, limit, total) };
}

export async function createExpense(
  input: {
    title: string;
    categoryId: string;
    amount: number;
    referenceNo?: string;
    note?: string;
    entryDate?: string;
  },
  actorId: string,
  requestReference?: string,
) {
  const category = await ExpenseCategoryModel.findOne({
    _id: input.categoryId,
    status: 'active',
  }).lean();
  if (!category) {
    throw new AppError(400, 'Select an active expense category', 'INVALID_EXPENSE_CATEGORY');
  }

  let createdAt: Date | undefined;
  if (input.entryDate) {
    const [y, m, d] = input.entryDate.split('-').map(Number);
    createdAt = new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
  }

  const expense = await ExpenseModel.create({
    title: input.title,
    categoryId: input.categoryId,
    amount: roundCurrency(input.amount),
    referenceNo: input.referenceNo || generateExpenseReference(),
    note: input.note ?? '',
    createdBy: actorId,
    ...(createdAt ? { createdAt } : {}),
  });

  await recordAuditLog({
    userId: actorId,
    action: 'EXPENSE_CREATED',
    entityType: 'expense',
    entityId: expense._id,
    newData: {
      title: expense.title,
      referenceNo: expense.referenceNo,
      amount: expense.amount,
    },
    requestReference,
  });

  return ExpenseModel.findById(expense._id)
    .populate('categoryId', 'name')
    .populate('createdBy', 'fullName')
    .lean();
}

export async function getMonthlyExpenseReport(year: number) {
  const start = new Date(Date.UTC(year, 0, 1));
  const end = new Date(Date.UTC(year + 1, 0, 1));
  const grouped = await ExpenseModel.aggregate<{
    _id: number;
    amount: number;
    count: number;
  }>([
    { $match: { createdAt: { $gte: start, $lt: end } } },
    {
      $group: {
        _id: { $month: '$createdAt' },
        amount: { $sum: '$amount' },
        count: { $sum: 1 },
      },
    },
  ]);
  const byMonth = new Map(grouped.map((entry) => [entry._id, entry]));
  const months = Array.from({ length: 12 }, (_, index) => {
    const result = byMonth.get(index + 1);
    return {
      month: index + 1,
      amount: roundCurrency(result?.amount ?? 0),
      count: result?.count ?? 0,
    };
  });
  return {
    year,
    months,
    totalAmount: roundCurrency(months.reduce((sum, month) => sum + month.amount, 0)),
    totalCount: months.reduce((sum, month) => sum + month.count, 0),
  };
}
