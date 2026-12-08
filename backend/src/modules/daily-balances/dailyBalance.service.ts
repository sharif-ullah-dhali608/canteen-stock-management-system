import { AppError } from '../../utils/AppError';
import { roundCurrency } from '../../utils/decimal';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';
import { recordAuditLog } from '../audit-logs/auditLog.service';
import { DailyBalanceModel } from './dailyBalance.model';

export async function listDailyBalances(query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query);
  const filter: Record<string, unknown> = {};

  if (query.status && typeof query.status === 'string') {
    filter.status = query.status;
  }

  if (query.date && typeof query.date === 'string') {
    filter.date = query.date.trim();
  }

  if (query.search && typeof query.search === 'string') {
    const regex = new RegExp(query.search.trim(), 'i');
    filter.$or = [{ date: regex }, { takenBy: regex }, { takenReason: regex }, { notes: regex }];
  }

  const [records, total] = await Promise.all([
    DailyBalanceModel.find(filter)
      .populate('recordedBy', 'fullName email role')
      .sort({ date: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    DailyBalanceModel.countDocuments(filter),
  ]);

  return {
    records,
    pagination: buildPaginationMeta(page, limit, total),
  };
}

export async function getDailyBalanceById(id: string) {
  const record = await DailyBalanceModel.findById(id)
    .populate('recordedBy', 'fullName email role')
    .lean();
  if (!record) {
    throw new AppError(404, 'Daily balance record not found', 'NOT_FOUND');
  }
  return record;
}

export async function createDailyBalance(
  input: {
    date: string;
    openingBalance?: number;
    totalSell?: number;
    closingBalance?: number;
    cashTaken?: number;
    takenBy?: string;
    takenReason?: string;
    notes?: string;
    status?: 'open' | 'closed';
  },
  actorId: string,
  requestReference?: string,
) {
  const existing = await DailyBalanceModel.findOne({ date: input.date }).lean();
  if (existing) {
    throw new AppError(
      409,
      `Daily balance for ${input.date} already exists`,
      'DAILY_BALANCE_EXISTS',
    );
  }

  const openingBalance = roundCurrency(input.openingBalance ?? 0);
  const totalSell = roundCurrency(input.totalSell ?? 0);
  const closingBalance =
    input.closingBalance !== undefined
      ? roundCurrency(input.closingBalance)
      : roundCurrency(openingBalance + totalSell);

  const cashTaken = roundCurrency(input.cashTaken ?? 0);
  if (cashTaken > closingBalance) {
    throw new AppError(400, 'Cash taken cannot exceed closing balance', 'INVALID_CASH_TAKEN');
  }

  if (cashTaken > 0 && (!input.takenBy?.trim() || !input.takenReason?.trim())) {
    throw new AppError(
      400,
      'Receiver name and reason are required when cash is taken',
      'TAKEN_DETAILS_REQUIRED',
    );
  }

  const remainingCash = roundCurrency(closingBalance - cashTaken);

  const created = await DailyBalanceModel.create({
    date: input.date,
    openingBalance,
    totalSell,
    closingBalance,
    cashTaken,
    takenBy: cashTaken > 0 ? input.takenBy!.trim() : '',
    takenReason: cashTaken > 0 ? input.takenReason!.trim() : '',
    remainingCash,
    notes: input.notes ?? '',
    status: input.status ?? 'open',
    recordedBy: actorId,
  });

  await recordAuditLog({
    userId: actorId,
    action: 'DAILY_BALANCE_RECORDED',
    entityType: 'dailyBalance',
    entityId: created._id,
    newData: {
      date: created.date,
      openingBalance,
      totalSell,
      closingBalance,
      cashTaken,
      takenBy: created.takenBy,
      takenReason: created.takenReason,
      remainingCash,
      status: created.status,
    },
    requestReference,
  });

  return getDailyBalanceById(created._id.toString());
}

export async function updateDailyBalance(
  id: string,
  input: {
    openingBalance?: number;
    totalSell?: number;
    closingBalance?: number;
    cashTaken?: number;
    takenBy?: string;
    takenReason?: string;
    notes?: string;
    status?: 'open' | 'closed';
  },
  actorId: string,
  requestReference?: string,
) {
  const existing = await DailyBalanceModel.findById(id);
  if (!existing) {
    throw new AppError(404, 'Daily balance record not found', 'NOT_FOUND');
  }

  const oldData = {
    openingBalance: existing.openingBalance,
    totalSell: existing.totalSell,
    closingBalance: existing.closingBalance,
    cashTaken: existing.cashTaken,
    takenBy: existing.takenBy,
    takenReason: existing.takenReason,
    remainingCash: existing.remainingCash,
    notes: existing.notes,
    status: existing.status,
  };

  if (input.openingBalance !== undefined) {
    existing.openingBalance = roundCurrency(input.openingBalance);
  }
  if (input.totalSell !== undefined) {
    existing.totalSell = roundCurrency(input.totalSell);
  }

  if (input.closingBalance !== undefined) {
    existing.closingBalance = roundCurrency(input.closingBalance);
  } else {
    existing.closingBalance = roundCurrency(existing.openingBalance + existing.totalSell);
  }

  if (input.cashTaken !== undefined) {
    existing.cashTaken = roundCurrency(input.cashTaken);
  }
  if (input.takenBy !== undefined) {
    existing.takenBy = input.takenBy.trim();
  }
  if (input.takenReason !== undefined) {
    existing.takenReason = input.takenReason.trim();
  }

  if (existing.cashTaken === 0) {
    existing.takenBy = '';
    existing.takenReason = '';
  }

  if (existing.cashTaken > existing.closingBalance) {
    throw new AppError(400, 'Cash taken cannot exceed closing balance', 'INVALID_CASH_TAKEN');
  }

  if (existing.cashTaken > 0 && (!existing.takenBy || !existing.takenReason)) {
    throw new AppError(
      400,
      'Receiver name and reason are required when cash is taken',
      'TAKEN_DETAILS_REQUIRED',
    );
  }

  existing.remainingCash = roundCurrency(existing.closingBalance - existing.cashTaken);

  if (input.notes !== undefined) existing.notes = input.notes;
  if (input.status !== undefined) existing.status = input.status;

  await existing.save();

  await recordAuditLog({
    userId: actorId,
    action: 'DAILY_BALANCE_UPDATED',
    entityType: 'dailyBalance',
    entityId: existing._id,
    oldData,
    newData: {
      openingBalance: existing.openingBalance,
      totalSell: existing.totalSell,
      closingBalance: existing.closingBalance,
      cashTaken: existing.cashTaken,
      takenBy: existing.takenBy,
      takenReason: existing.takenReason,
      remainingCash: existing.remainingCash,
      notes: existing.notes,
      status: existing.status,
    },
    requestReference,
  });

  return getDailyBalanceById(existing._id.toString());
}