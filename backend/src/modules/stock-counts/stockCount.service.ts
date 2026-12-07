import { withTransaction } from '../../database/transaction';
import { AppError } from '../../utils/AppError';
import { fromDecimal, roundQuantity, toDecimal128 } from '../../utils/decimal';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';
import { recordAuditLog } from '../audit-logs/auditLog.service';
import { ProductModel } from '../products/product.model';
import { StockBalanceModel } from '../stock/stockBalance.model';
import { StockMovementModel } from '../stock/stockMovement.model';
import { StockCountModel } from './stockCount.model';
import { StockCountItemModel } from './stockCountItem.model';

async function generateCountNumber(): Promise<string> {
  const count = await StockCountModel.countDocuments();
  return `COUNT-${String(count + 1).padStart(4, '0')}-${Date.now().toString().slice(-4)}`;
}

export async function listStockCounts(query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query);
  const filter: Record<string, unknown> = {};
  if (query.status) filter.status = query.status;

  const [counts, total] = await Promise.all([
    StockCountModel.find(filter)
      .populate('createdBy', 'fullName email')
      .populate('reviewedBy', 'fullName email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    StockCountModel.countDocuments(filter),
  ]);

  return { counts, pagination: buildPaginationMeta(page, limit, total) };
}

export async function createStockCount(
  input: { notes?: string; productIds?: string[] },
  actorId: string,
) {
  const countNumber = await generateCountNumber();
  const stockCount = await StockCountModel.create({
    countNumber,
    status: 'draft',
    notes: input.notes ?? '',
    createdBy: actorId,
  });

  if (input.productIds && input.productIds.length > 0) {
    const balances = await StockBalanceModel.find({
      productId: { $in: input.productIds },
    }).lean();
    const balanceMap = new Map(
      balances.map((b) => [b.productId.toString(), fromDecimal(b.quantity)]),
    );

    const docs = input.productIds.map((pid) => {
      const sysQty = balanceMap.get(pid) ?? 0;
      return {
        stockCountId: stockCount._id,
        productId: pid,
        systemQuantity: toDecimal128(sysQty),
        physicalQuantity: toDecimal128(sysQty),
        difference: toDecimal128(0),
        notes: '',
      };
    });
    await StockCountItemModel.insertMany(docs);
  }

  return getStockCountById(stockCount._id.toString());
}

export async function getStockCountById(id: string) {
  const stockCount = await StockCountModel.findById(id)
    .populate('createdBy', 'fullName email')
    .populate('reviewedBy', 'fullName email')
    .lean();
  if (!stockCount) throw new AppError(404, 'Stock count session not found', 'NOT_FOUND');

  const items = await StockCountItemModel.find({ stockCountId: id })
    .populate('productId', 'sku name unitId')
    .lean();

  return {
    ...stockCount,
    items: items.map((it) => ({
      ...it,
      systemQuantity: fromDecimal(it.systemQuantity),
      physicalQuantity: fromDecimal(it.physicalQuantity),
      difference: fromDecimal(it.difference),
    })),
  };
}

export async function upsertStockCountItems(
  id: string,
  items: Array<{ productId: string; physicalQuantity: number; notes?: string }>,
) {
  const stockCount = await StockCountModel.findById(id);
  if (!stockCount) throw new AppError(404, 'Stock count session not found', 'NOT_FOUND');
  if (stockCount.status !== 'draft') {
    throw new AppError(400, 'Can only add items to a draft stock count', 'INVALID_COUNT_STATUS');
  }

  const productIds = items.map((i) => i.productId);
  const products = await ProductModel.find({ _id: { $in: productIds } }).lean();
  if (products.length !== new Set(productIds).size) {
    throw new AppError(404, 'One or more products not found', 'PRODUCT_NOT_FOUND');
  }

  const balances = await StockBalanceModel.find({ productId: { $in: productIds } }).lean();
  const balanceMap = new Map(balances.map((b) => [b.productId.toString(), fromDecimal(b.quantity)]));

  for (const item of items) {
    const sysQty = balanceMap.get(item.productId) ?? 0;
    const physQty = roundQuantity(item.physicalQuantity);
    const diff = roundQuantity(physQty - sysQty);

    await StockCountItemModel.findOneAndUpdate(
      { stockCountId: id, productId: item.productId },
      {
        $set: {
          systemQuantity: toDecimal128(sysQty),
          physicalQuantity: toDecimal128(physQty),
          difference: toDecimal128(diff),
          notes: item.notes ?? '',
        },
      },
      { upsert: true, new: true },
    );
  }

  return getStockCountById(id);
}

export async function submitStockCount(id: string) {
  const countItems = await StockCountItemModel.countDocuments({ stockCountId: id });
  if (countItems === 0) {
    throw new AppError(400, 'Cannot submit an empty stock count', 'EMPTY_STOCK_COUNT');
  }

  const stockCount = await StockCountModel.findOneAndUpdate(
    { _id: id, status: 'draft' },
    { $set: { status: 'submitted', submittedAt: new Date() } },
    { new: true },
  );
  if (!stockCount) {
    throw new AppError(400, 'Stock count not found or not in draft status', 'INVALID_COUNT_STATUS');
  }

  return getStockCountById(id);
}

export async function approveStockCount(
  id: string,
  actorId: string,
  reviewNotes = '',
  requestReference?: string,
) {
  await withTransaction(async (session) => {
    const existing = await StockCountModel.findById(id).session(session);
    if (!existing) throw new AppError(404, 'Stock count not found', 'NOT_FOUND');

    if (existing.createdBy.toString() === actorId) {
      throw new AppError(
        403,
        'Cannot approve your own stock count session',
        'SELF_APPROVAL_FORBIDDEN',
      );
    }

    if (existing.status !== 'submitted') {
      throw new AppError(
        400,
        'Stock count must be submitted before approval',
        'INVALID_COUNT_STATUS',
      );
    }

    const claimed = await StockCountModel.findOneAndUpdate(
      { _id: id, status: 'submitted' },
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
      throw new AppError(409, 'Stock count already processed', 'ALREADY_PROCESSED');
    }

    const items = await StockCountItemModel.find({ stockCountId: id }).session(session);

    for (const item of items) {
      const currentBalance = await StockBalanceModel.findOne({ productId: item.productId })
        .session(session)
        .lean({ getters: true });
      const currentQuantity = currentBalance ? fromDecimal(currentBalance.quantity) : 0;
      const recordedQuantity = fromDecimal(item.systemQuantity);

      if (roundQuantity(currentQuantity) !== roundQuantity(recordedQuantity)) {
        throw new AppError(
          409,
          'Stock count is stale because stock changed since it was recorded',
          'STALE_STOCK_COUNT',
        );
      }

      const diff = roundQuantity(Number(item.difference));
      if (diff === 0) continue;

      if (diff > 0) {
        await StockBalanceModel.findOneAndUpdate(
          { productId: item.productId },
          { $inc: { quantity: toDecimal128(diff) } },
          { upsert: true, new: true, session },
        );
      } else {
        const absDiff = roundQuantity(Math.abs(diff));
        const updated = await StockBalanceModel.findOneAndUpdate(
          { productId: item.productId, quantity: { $gte: toDecimal128(absDiff) } },
          { $inc: { quantity: toDecimal128(-absDiff) } },
          { new: true, session },
        );
        if (!updated) {
          throw new AppError(
            409,
            'Insufficient current stock to apply physical count discrepancy',
            'INSUFFICIENT_STOCK',
          );
        }
      }

      await StockMovementModel.create(
        [
          {
            productId: item.productId,
            movementType: diff > 0 ? 'adjustment_in' : 'adjustment_out',
            quantity: toDecimal128(Math.abs(diff)),
            referenceType: 'stock_count',
            referenceId: claimed._id,
            reason: `Physical stock count (${claimed.countNumber})`,
            notes: item.notes || reviewNotes || '',
            createdBy: actorId,
          },
        ],
        { session },
      );
    }

    await recordAuditLog({
      userId: actorId,
      action: 'STOCK_COUNT_APPROVED',
      entityType: 'stockCount',
      entityId: claimed._id,
      oldData: { status: 'submitted' },
      newData: { status: 'approved', itemCount: items.length },
      requestReference,
      session,
    });
  });

  return getStockCountById(id);
}

export async function rejectStockCount(
  id: string,
  actorId: string,
  reviewNotes = '',
  requestReference?: string,
) {
  const stockCount = await StockCountModel.findOneAndUpdate(
    { _id: id, status: 'submitted' },
    {
      $set: {
        status: 'rejected',
        reviewedBy: actorId,
        reviewedAt: new Date(),
        reviewNotes,
      },
    },
    { new: true },
  );

  if (!stockCount) {
    throw new AppError(
      400,
      'Stock count not found or not in submitted status',
      'INVALID_COUNT_STATUS',
    );
  }

  await recordAuditLog({
    userId: actorId,
    action: 'STOCK_COUNT_REJECTED',
    entityType: 'stockCount',
    entityId: stockCount._id,
    oldData: { status: 'submitted' },
    newData: { status: 'rejected', reviewNotes },
    requestReference,
  });

  return getStockCountById(id);
}
