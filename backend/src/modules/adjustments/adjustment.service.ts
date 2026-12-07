import { withTransaction } from '../../database/transaction';
import { AppError } from '../../utils/AppError';
import { fromDecimal, roundQuantity, toDecimal128 } from '../../utils/decimal';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';
import { recordAuditLog } from '../audit-logs/auditLog.service';
import { ProductModel } from '../products/product.model';
import { StockBalanceModel } from '../stock/stockBalance.model';
import { StockMovementModel } from '../stock/stockMovement.model';
import { StockAdjustmentModel } from './stockAdjustment.model';

export async function listAdjustments(query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query);
  const filter: Record<string, unknown> = {};
  if (query.status) filter.status = query.status;
  if (query.productId) filter.productId = query.productId;

  const [adjustments, total] = await Promise.all([
    StockAdjustmentModel.find(filter)
      .populate('productId', 'sku name')
      .populate('requestedBy', 'fullName email role')
      .populate('reviewedBy', 'fullName email role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    StockAdjustmentModel.countDocuments(filter),
  ]);

  return {
    adjustments: adjustments.map((a) => ({
      ...a,
      currentQuantity: fromDecimal(a.currentQuantity),
      requestedQuantity: fromDecimal(a.requestedQuantity),
      difference: fromDecimal(a.difference),
    })),
    pagination: buildPaginationMeta(page, limit, total),
  };
}

export async function createAdjustment(
  input: {
    productId: string;
    requestedQuantity: number;
    reason: string;
    notes?: string;
  },
  actorId: string,
  requestReference?: string,
) {
  const product = await ProductModel.findById(input.productId).lean();
  if (!product || product.status === 'archived') {
    throw new AppError(404, 'Active product not found', 'PRODUCT_NOT_FOUND');
  }

  const balance = await StockBalanceModel.findOne({ productId: input.productId }).lean();
  const currentQuantity = balance ? fromDecimal(balance.quantity) : 0;
  const requestedQuantity = roundQuantity(input.requestedQuantity);
  const difference = roundQuantity(requestedQuantity - currentQuantity);

  if (difference === 0) {
    throw new AppError(
      400,
      'Requested quantity equals current stock quantity',
      'NO_ADJUSTMENT_NEEDED',
    );
  }

  const adjustment = await StockAdjustmentModel.create({
    productId: input.productId,
    currentQuantity: toDecimal128(currentQuantity),
    requestedQuantity: toDecimal128(requestedQuantity),
    difference: toDecimal128(difference),
    reason: input.reason,
    notes: input.notes ?? '',
    status: 'pending',
    requestedBy: actorId,
  });

  await recordAuditLog({
    userId: actorId,
    action: 'ADJUSTMENT_REQUESTED',
    entityType: 'stockAdjustment',
    entityId: adjustment._id,
    newData: { productId: input.productId, currentQuantity, requestedQuantity, difference },
    requestReference,
  });

  return getAdjustmentById(adjustment._id.toString());
}

export async function getAdjustmentById(id: string) {
  const adjustment = await StockAdjustmentModel.findById(id)
    .populate('productId', 'sku name')
    .populate('requestedBy', 'fullName email role')
    .populate('reviewedBy', 'fullName email role')
    .lean({ getters: true });
  if (!adjustment) throw new AppError(404, 'Adjustment request not found', 'NOT_FOUND');
  return adjustment;
}

export async function approveAdjustment(
  id: string,
  actorId: string,
  reviewNotes = '',
  requestReference?: string,
) {
  await withTransaction(async (session) => {
    const existing = await StockAdjustmentModel.findById(id).session(session);
    if (!existing) throw new AppError(404, 'Adjustment request not found', 'NOT_FOUND');

    if (existing.requestedBy.toString() === actorId) {
      throw new AppError(
        403,
        'You cannot approve your own adjustment request',
        'SELF_APPROVAL_FORBIDDEN',
      );
    }

    if (existing.status !== 'pending') {
      throw new AppError(
        400,
        `Adjustment request is already ${existing.status}`,
        'INVALID_ADJUSTMENT_STATUS',
      );
    }

    const claimed = await StockAdjustmentModel.findOneAndUpdate(
      { _id: id, status: 'pending' },
      {
        $set: {
          status: 'approved',
          reviewedBy: actorId,
          reviewedAt: new Date(),
          reviewNotes,
        },
      },
      { new: true, session },
    );

    if (!claimed) {
      throw new AppError(409, 'Adjustment request was already processed', 'ALREADY_PROCESSED');
    }

    const currentBalance = await StockBalanceModel.findOne({
      productId: claimed.productId,
    })
      .session(session)
      .lean({ getters: true });
    const currentQuantity = currentBalance ? fromDecimal(currentBalance.quantity) : 0;
    const recordedQuantity = fromDecimal(claimed.currentQuantity);

    if (roundQuantity(currentQuantity) !== roundQuantity(recordedQuantity)) {
      throw new AppError(
        409,
        'Adjustment request is stale because stock changed since it was submitted',
        'STALE_ADJUSTMENT_REQUEST',
      );
    }

    const diff = roundQuantity(Number(claimed.difference));

    if (diff > 0) {
      await StockBalanceModel.findOneAndUpdate(
        { productId: claimed.productId },
        { $inc: { quantity: toDecimal128(diff) } },
        { upsert: true, new: true, session },
      );
    } else if (diff < 0) {
      const absDiff = roundQuantity(Math.abs(diff));
      const updatedBalance = await StockBalanceModel.findOneAndUpdate(
        {
          productId: claimed.productId,
          quantity: { $gte: toDecimal128(absDiff) },
        },
        { $inc: { quantity: toDecimal128(-absDiff) } },
        { new: true, session },
      );

      if (!updatedBalance) {
        throw new AppError(
          409,
          'Current stock is lower than the requested negative adjustment (stale request)',
          'INSUFFICIENT_STOCK_FOR_ADJUSTMENT',
        );
      }
    }

    await StockMovementModel.create(
      [
        {
          productId: claimed.productId,
          movementType: diff >= 0 ? 'adjustment_in' : 'adjustment_out',
          quantity: toDecimal128(Math.abs(diff)),
          referenceType: 'stock_adjustment',
          referenceId: claimed._id,
          reason: claimed.reason,
          notes: claimed.notes || reviewNotes || '',
          createdBy: actorId,
        },
      ],
      { session },
    );

    await recordAuditLog({
      userId: actorId,
      action: 'ADJUSTMENT_APPROVED',
      entityType: 'stockAdjustment',
      entityId: claimed._id,
      oldData: { status: 'pending' },
      newData: { status: 'approved', difference: diff },
      requestReference,
      session,
    });
  });

  return getAdjustmentById(id);
}

export async function rejectAdjustment(
  id: string,
  actorId: string,
  reviewNotes = '',
  requestReference?: string,
) {
  const existing = await StockAdjustmentModel.findById(id);
  if (!existing) throw new AppError(404, 'Adjustment request not found', 'NOT_FOUND');

  if (existing.status !== 'pending') {
    throw new AppError(
      400,
      `Adjustment request is already ${existing.status}`,
      'INVALID_ADJUSTMENT_STATUS',
    );
  }

  existing.status = 'rejected';
  existing.reviewedBy = actorId as unknown as typeof existing.reviewedBy;
  existing.reviewedAt = new Date();
  existing.reviewNotes = reviewNotes;
  await existing.save();

  await recordAuditLog({
    userId: actorId,
    action: 'ADJUSTMENT_REJECTED',
    entityType: 'stockAdjustment',
    entityId: existing._id,
    oldData: { status: 'pending' },
    newData: { status: 'rejected', reviewNotes },
    requestReference,
  });

  return getAdjustmentById(id);
}
