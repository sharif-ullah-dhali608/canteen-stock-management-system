import { withTransaction } from '../../database/transaction';
import { AppError } from '../../utils/AppError';
import { fromDecimal, roundQuantity, toDecimal128 } from '../../utils/decimal';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';
import { recordAuditLog } from '../audit-logs/auditLog.service';
import { ProductModel } from '../products/product.model';
import { StockBalanceModel } from './stockBalance.model';
import { MovementType, StockMovementModel } from './stockMovement.model';

export async function listStock(query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query);
  const productFilter: Record<string, unknown> = { status: { $ne: 'archived' } };
  if (query.categoryId) productFilter.categoryId = query.categoryId;
  if (query.search && typeof query.search === 'string') {
    const regex = new RegExp(query.search.trim(), 'i');
    productFilter.$or = [{ name: regex }, { sku: regex }];
  }

  const [products, total] = await Promise.all([
    ProductModel.find(productFilter)
      .populate('categoryId', 'name')
      .populate('unitId', 'name symbol')
      .sort({ name: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ProductModel.countDocuments(productFilter),
  ]);

  const productIds = products.map((p) => p._id);
  const balances = await StockBalanceModel.find({ productId: { $in: productIds } }).lean();
  const balanceMap = new Map<string, number>();
  for (const b of balances) {
    balanceMap.set(b.productId.toString(), fromDecimal(b.quantity));
  }

  const items = products.map((p) => {
    const currentStock = balanceMap.get(p._id.toString()) ?? 0;
    return {
      productId: p._id,
      sku: p.sku,
      name: p.name,
      category: p.categoryId,
      unit: p.unitId,
      purchasePrice: p.purchasePrice,
      minimumStock: p.minimumStock,
      reorderQuantity: p.reorderQuantity,
      currentStock,
      stockValue: Number((currentStock * p.purchasePrice).toFixed(2)),
      isLowStock: currentStock > 0 && currentStock <= p.minimumStock,
      isOutOfStock: currentStock <= 0,
      status: p.status,
    };
  });

  return { items, pagination: buildPaginationMeta(page, limit, total) };
}

export async function getStockByProduct(productId: string) {
  const product = await ProductModel.findById(productId)
    .populate('categoryId', 'name')
    .populate('unitId', 'name symbol')
    .lean();
  if (!product) throw new AppError(404, 'Product not found', 'NOT_FOUND');

  const balance = await StockBalanceModel.findOne({ productId }).lean();
  const currentStock = balance ? fromDecimal(balance.quantity) : 0;
  return {
    productId: product._id,
    sku: product.sku,
    name: product.name,
    category: product.categoryId,
    unit: product.unitId,
    minimumStock: product.minimumStock,
    reorderQuantity: product.reorderQuantity,
    currentStock,
    updatedAt: balance?.updatedAt ?? product.updatedAt,
  };
}

export async function recordStockIn(
  input: {
    productId: string;
    quantity: number;
    reason: string;
    reference?: string;
    notes?: string;
    idempotencyKey?: string;
  },
  actorId: string,
  requestReference?: string,
) {
  const qty = roundQuantity(input.quantity);
  if (qty <= 0) throw new AppError(400, 'Quantity must be greater than zero', 'INVALID_QUANTITY');

  const product = await ProductModel.findById(input.productId).lean();
  if (!product || product.status === 'archived') {
    throw new AppError(404, 'Active product not found', 'PRODUCT_NOT_FOUND');
  }

  return withTransaction(async (session) => {
    if (input.idempotencyKey) {
      const dup = await StockMovementModel.findOne({ idempotencyKey: input.idempotencyKey })
        .session(session)
        .lean({ getters: true });
      if (dup) {
        const current = await StockBalanceModel.findOne({ productId: input.productId })
          .session(session)
          .lean({ getters: true });
        return { movement: dup, balance: current ? fromDecimal(current.quantity) : 0 };
      }
    }

    const balance = await StockBalanceModel.findOneAndUpdate(
      { productId: input.productId },
      { $inc: { quantity: toDecimal128(qty) } },
      { upsert: true, new: true, session },
    );

    const movementType: MovementType =
      input.reason.toLowerCase() === 'opening stock' ? 'opening_stock' : 'stock_in';

    const [movement] = await StockMovementModel.create(
      [
        {
          productId: input.productId,
          movementType,
          quantity: toDecimal128(qty),
          referenceType: input.reference ? 'manual_reference' : 'manual',
          reason: input.reason,
          notes: input.reference
            ? `${input.reference}${input.notes ? ` - ${input.notes}` : ''}`
            : input.notes ?? '',
          idempotencyKey: input.idempotencyKey,
          createdBy: actorId,
        },
      ],
      { session },
    );

    const newQuantity = fromDecimal(balance.quantity);

    await recordAuditLog({
      userId: actorId,
      action: 'STOCK_IN',
      entityType: 'stockMovement',
      entityId: movement._id,
      newData: { productId: input.productId, quantity: qty, newBalance: newQuantity },
      requestReference,
      session,
    });

    return {
      movement: movement.toJSON(),
      balance: newQuantity,
    };
  });
}

function resolveOutMovementType(reason: string, explicit?: MovementType): MovementType {
  if (explicit) return explicit;
  const lower = reason.toLowerCase();
  if (lower.includes('damaged')) return 'damaged_out';
  if (lower.includes('expired')) return 'expired_out';
  return 'stock_out';
}

export async function recordStockOut(
  input: {
    productId: string;
    quantity: number;
    reason: string;
    movementType?: 'stock_out' | 'damaged_out' | 'expired_out';
    reference?: string;
    notes?: string;
    imageUrl?: string;
    idempotencyKey?: string;
  },
  actorId: string,
  requestReference?: string,
) {
  const qty = roundQuantity(input.quantity);
  if (qty <= 0) throw new AppError(400, 'Quantity must be greater than zero', 'INVALID_QUANTITY');

  const product = await ProductModel.findById(input.productId).lean();
  if (!product || product.status === 'archived') {
    throw new AppError(404, 'Active product not found', 'PRODUCT_NOT_FOUND');
  }

  return withTransaction(async (session) => {
    if (input.idempotencyKey) {
      const dup = await StockMovementModel.findOne({ idempotencyKey: input.idempotencyKey })
        .session(session)
        .lean({ getters: true });
      if (dup) {
        const current = await StockBalanceModel.findOne({ productId: input.productId })
          .session(session)
          .lean({ getters: true });
        return { movement: dup, balance: current ? fromDecimal(current.quantity) : 0 };
      }
    }

    const updatedBalance = await StockBalanceModel.findOneAndUpdate(
      {
        productId: input.productId,
        quantity: { $gte: toDecimal128(qty) },
      },
      { $inc: { quantity: toDecimal128(-qty) } },
      { new: true, session },
    );

    if (!updatedBalance) {
      throw new AppError(400, 'Insufficient stock', 'INSUFFICIENT_STOCK');
    }

    const movementType = resolveOutMovementType(input.reason, input.movementType);

    const [movement] = await StockMovementModel.create(
      [
        {
          productId: input.productId,
          movementType,
          quantity: toDecimal128(qty),
          referenceType: input.reference ? 'manual_reference' : 'manual',
          reason: input.reason,
          notes: input.reference
            ? `${input.reference}${input.notes ? ` - ${input.notes}` : ''}`
            : input.notes ?? '',
          imageUrl: input.imageUrl ?? '',
          idempotencyKey: input.idempotencyKey,
          createdBy: actorId,
        },
      ],
      { session },
    );

    const newQuantity = fromDecimal(updatedBalance.quantity);

    await recordAuditLog({
      userId: actorId,
      action: movementType.toUpperCase(),
      entityType: 'stockMovement',
      entityId: movement._id,
      newData: { productId: input.productId, quantity: qty, newBalance: newQuantity },
      requestReference,
      session,
    });

    return {
      movement: movement.toJSON(),
      balance: newQuantity,
    };
  });
}

export async function listMovements(query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query);
  const filter: Record<string, unknown> = {};

  if (query.productId) filter.productId = query.productId;
  if (query.movementType) filter.movementType = query.movementType;
  if (query.createdBy) filter.createdBy = query.createdBy;
  if (query.startDate || query.endDate) {
    const dateFilter: Record<string, Date> = {};
    if (query.startDate && typeof query.startDate === 'string') {
      dateFilter.$gte = new Date(query.startDate);
    }
    if (query.endDate && typeof query.endDate === 'string') {
      dateFilter.$lte = new Date(query.endDate);
    }
    filter.createdAt = dateFilter;
  }

  const [movements, total] = await Promise.all([
    StockMovementModel.find(filter)
      .populate('productId', 'sku name')
      .populate('createdBy', 'fullName email role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    StockMovementModel.countDocuments(filter),
  ]);

  return {
    movements: movements.map((m) => ({ ...m, quantity: fromDecimal(m.quantity) })),
    pagination: buildPaginationMeta(page, limit, total),
  };
}

export async function listLowStockProducts() {
  const products = await ProductModel.find({ status: 'active' })
    .populate('categoryId', 'name')
    .populate('unitId', 'name symbol')
    .lean();

  const balances = await StockBalanceModel.find({
    productId: { $in: products.map((p) => p._id) },
  }).lean();
  const balanceMap = new Map(balances.map((b) => [b.productId.toString(), fromDecimal(b.quantity)]));

  return products
    .map((p) => ({
      ...p,
      currentStock: balanceMap.get(p._id.toString()) ?? 0,
    }))
    .filter((p) => p.currentStock > 0 && p.currentStock <= p.minimumStock);
}

export async function listOutOfStockProducts() {
  const products = await ProductModel.find({ status: 'active' })
    .populate('categoryId', 'name')
    .populate('unitId', 'name symbol')
    .lean();

  const balances = await StockBalanceModel.find({
    productId: { $in: products.map((p) => p._id) },
  }).lean();
  const balanceMap = new Map(balances.map((b) => [b.productId.toString(), fromDecimal(b.quantity)]));

  return products
    .map((p) => ({
      ...p,
      currentStock: balanceMap.get(p._id.toString()) ?? 0,
    }))
    .filter((p) => p.currentStock <= 0);
}
