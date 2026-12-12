import { withTransaction } from '../../database/transaction';
import { AppError } from '../../utils/AppError';
import { fromDecimal, roundCurrency, roundQuantity, toDecimal128 } from '../../utils/decimal';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';
import { recordAuditLog } from '../audit-logs/auditLog.service';
import { ProductModel } from '../products/product.model';
import { assertProductUnitAllowed } from '../products/productUnits.service';
import { StockBalanceModel } from './stockBalance.model';
import { decreaseUnitBalance, getUnitBalance, increaseUnitBalance } from './stockBalance.service';
import { MovementType, StockMovementModel } from './stockMovement.model';
import { UnitModel } from '../units/unit.model';
import { syncDailyStockPurchaseExpense } from '../expenses/expenseSync.service';

export function calculateMovingAvgPrice(params: {
  oldStockQty: number;
  oldPurchasePrice: number;
  newStockInQty: number;
  newUnitPrice?: number;
}): number {
  const { oldStockQty, oldPurchasePrice, newStockInQty, newUnitPrice } = params;

  const safeOldQty = Math.max(0, Number(oldStockQty) || 0);
  const safeOldPrice = Math.max(0, Number(oldPurchasePrice) || 0);
  const safeNewQty = Math.max(0, Number(newStockInQty) || 0);
  const safeNewPrice = Number(newUnitPrice);

  if (!Number.isFinite(safeNewPrice) || safeNewPrice <= 0 || safeNewQty <= 0) {
    return roundCurrency(safeOldPrice);
  }

  const totalQty = safeOldQty + safeNewQty;
  if (totalQty <= 0 || safeOldQty <= 0) {
    return roundCurrency(safeNewPrice);
  }

  const weightedTotal = safeOldQty * safeOldPrice + safeNewQty * safeNewPrice;
  return roundCurrency(weightedTotal / totalQty);
}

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
      .populate('additionalUnitIds', 'name symbol')
      .sort({ name: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ProductModel.countDocuments(productFilter),
  ]);

  const productIds = products.map((p) => p._id);
  const balances = await StockBalanceModel.find({ productId: { $in: productIds } })
    .populate('additionalBalances.unitId', 'name symbol')
    .lean();
  const balanceMap = new Map(balances.map((balance) => [balance.productId.toString(), balance]));

  const items = products.map((p) => {
    const balance = balanceMap.get(p._id.toString());
    const currentStock = balance ? fromDecimal(balance.quantity) : 0;
    const configuredUnitIds = new Set(
      (p.additionalUnitIds ?? []).map((unit) =>
        String(unit && typeof unit === 'object' && '_id' in unit ? unit._id : unit),
      ),
    );
    const additionalBalances = [
      ...(p.additionalUnitIds ?? []).map((unit) => {
        const unitId = String(unit && typeof unit === 'object' && '_id' in unit ? unit._id : unit);
        const storedBalance = balance?.additionalBalances.find((entry) => {
          const entryUnitId =
            entry.unitId && typeof entry.unitId === 'object' && '_id' in entry.unitId
              ? entry.unitId._id
              : entry.unitId;
          return String(entryUnitId) === unitId;
        });
        return { unit, quantity: storedBalance ? fromDecimal(storedBalance.quantity) : 0 };
      }),
      ...(balance?.additionalBalances ?? [])
        .filter((entry) => {
          const unitId =
            entry.unitId && typeof entry.unitId === 'object' && '_id' in entry.unitId
              ? entry.unitId._id
              : entry.unitId;
          return !configuredUnitIds.has(String(unitId));
        })
        .map((entry) => ({ unit: entry.unitId, quantity: fromDecimal(entry.quantity) })),
    ];
    const allowedUnits = [
      p.unitId,
      ...(p.additionalUnitIds ?? []),
      ...additionalBalances.map((entry) => entry.unit),
    ].filter((unit, index, all) => {
      const getId = (value: unknown) =>
        value && typeof value === 'object' && '_id' in value
          ? String(value._id)
          : String(value);
      return all.findIndex((candidate) => getId(candidate) === getId(unit)) === index;
    });
    const hasStock = currentStock > 0 || additionalBalances.some((entry) => entry.quantity > 0);
    const valueQty =
      currentStock > 0
        ? currentStock
        : (additionalBalances.find((entry) => entry.quantity > 0)?.quantity ?? 0);
    return {
      productId: p._id,
      sku: p.sku,
      name: p.name,
      category: p.categoryId,
      unit: p.unitId,
      allowedUnits,
      purchasePrice: p.purchasePrice,
      minimumStock: p.minimumStock,
      reorderQuantity: p.reorderQuantity,
      currentStock,
      balances: [
        { unit: p.unitId, quantity: currentStock },
        ...additionalBalances,
      ],
      stockValue: Number((valueQty * p.purchasePrice).toFixed(2)),
      isLowStock: currentStock > 0 && currentStock <= p.minimumStock,
      isOutOfStock: !hasStock,
      status: p.status,
    };
  });

  return { items, pagination: buildPaginationMeta(page, limit, total) };
}

export async function getStockByProduct(productId: string) {
  const product = await ProductModel.findById(productId)
    .populate('categoryId', 'name')
    .populate('unitId', 'name symbol')
    .populate('additionalUnitIds', 'name symbol')
    .lean();
  if (!product) throw new AppError(404, 'Product not found', 'NOT_FOUND');

  const balance = await StockBalanceModel.findOne({ productId })
    .populate('additionalBalances.unitId', 'name symbol')
    .lean();
  const currentStock = balance ? fromDecimal(balance.quantity) : 0;
  const configuredUnitIds = new Set(
    (product.additionalUnitIds ?? []).map((unit) =>
      String(unit && typeof unit === 'object' && '_id' in unit ? unit._id : unit),
    ),
  );
  const additionalBalances = [
    ...(product.additionalUnitIds ?? []).map((unit) => {
      const unitId = String(unit && typeof unit === 'object' && '_id' in unit ? unit._id : unit);
      const storedBalance = balance?.additionalBalances.find((entry) => {
        const entryUnitId =
          entry.unitId && typeof entry.unitId === 'object' && '_id' in entry.unitId
            ? entry.unitId._id
            : entry.unitId;
        return String(entryUnitId) === unitId;
      });
      return { unit, quantity: storedBalance ? fromDecimal(storedBalance.quantity) : 0 };
    }),
    ...(balance?.additionalBalances ?? [])
      .filter((entry) => {
        const unitId =
          entry.unitId && typeof entry.unitId === 'object' && '_id' in entry.unitId
            ? entry.unitId._id
            : entry.unitId;
        return !configuredUnitIds.has(String(unitId));
      })
      .map((entry) => ({ unit: entry.unitId, quantity: fromDecimal(entry.quantity) })),
  ];
  const allowedUnits = [
    product.unitId,
    ...(product.additionalUnitIds ?? []),
    ...additionalBalances.map((entry) => entry.unit),
  ].filter((unit, index, all) => {
    const getId = (value: unknown) =>
      value && typeof value === 'object' && '_id' in value
        ? String(value._id)
        : String(value);
    return all.findIndex((candidate) => getId(candidate) === getId(unit)) === index;
  });
  return {
    productId: product._id,
    sku: product.sku,
    name: product.name,
    category: product.categoryId,
    unit: product.unitId,
    allowedUnits,
    minimumStock: product.minimumStock,
    reorderQuantity: product.reorderQuantity,
    currentStock,
    balances: [
      { unit: product.unitId, quantity: currentStock },
      ...additionalBalances,
    ],
    updatedAt: balance?.updatedAt ?? product.updatedAt,
  };
}

function parseEntryDate(entryDate?: string): Date {
  if (!entryDate) return new Date();
  const [y, m, d] = entryDate.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export async function recordStockIn(
  input: {
    productId: string;
    unitId?: string;
    quantity: number;
    unitPrice?: number;
    reason: string;
    reference?: string;
    notes?: string;
    entryDate?: string;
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
  const unitId = input.unitId ?? product.unitId.toString();
  const unit = await UnitModel.findOne({ _id: unitId, status: 'active' }).lean();
  if (!unit) throw new AppError(404, 'Active unit not found', 'UNIT_NOT_FOUND');

  const movementDate = parseEntryDate(input.entryDate);
  const result = await withTransaction(async (session) => {
    const isPrimaryUnit = product.unitId.toString() === unitId;
    const isAdditionalUnit = (product.additionalUnitIds ?? []).some(
      (id) => id.toString() === unitId,
    );
    if (!isPrimaryUnit && !isAdditionalUnit) {
      await ProductModel.findByIdAndUpdate(
        input.productId,
        { $addToSet: { additionalUnitIds: unitId } },
        { session },
      );
    }
    if (input.idempotencyKey) {
      const dup = await StockMovementModel.findOne({ idempotencyKey: input.idempotencyKey })
        .session(session)
        .lean({ getters: true });
      if (dup) {
        const current = await getUnitBalance(
          input.productId,
          product.unitId,
          unitId,
          session,
        );
        return { movement: dup, balance: current };
      }
    }

    // Read existing stock quantity BEFORE increasing balance for Moving Average calculation
    const oldStockQty = await getUnitBalance(
      input.productId,
      product.unitId,
      unitId,
      session,
    );
    const oldPurchasePrice = Number(product.purchasePrice ?? 0);

    await increaseUnitBalance(
      input.productId,
      product.unitId,
      unitId,
      qty,
      session,
    );

    let updatedPurchasePrice = oldPurchasePrice;
    if (input.unitPrice !== undefined && input.unitPrice > 0) {
      updatedPurchasePrice = calculateMovingAvgPrice({
        oldStockQty,
        oldPurchasePrice,
        newStockInQty: qty,
        newUnitPrice: input.unitPrice,
      });
      await ProductModel.findByIdAndUpdate(
        input.productId,
        { purchasePrice: updatedPurchasePrice },
        { session },
      );
    }

    const movementType: MovementType =
      input.reason.toLowerCase() === 'opening stock' ? 'opening_stock' : 'stock_in';

    const [movement] = await StockMovementModel.create(
      [
        {
          productId: input.productId,
          unitId,
          movementType,
          quantity: toDecimal128(qty),
          referenceType: input.reference ? 'manual_reference' : 'manual',
          reason: input.reason,
          notes: input.reference
            ? `${input.reference}${input.notes ? ` - ${input.notes}` : ''}`
            : input.notes ?? '',
          idempotencyKey: input.idempotencyKey,
          createdBy: actorId,
          createdAt: movementDate,
        },
      ],
      { session },
    );

    const newQuantity = await getUnitBalance(
      input.productId,
      product.unitId,
      unitId,
      session,
    );

    await recordAuditLog({
      userId: actorId,
      action: 'STOCK_IN',
      entityType: 'stockMovement',
      entityId: movement._id,
      newData: {
        productId: input.productId,
        unitId,
        quantity: qty,
        newBalance: newQuantity,
        oldPurchasePrice,
        newPurchasePrice: updatedPurchasePrice,
      },
      requestReference,
      session,
    });

    return {
      movement: movement.toJSON(),
      balance: newQuantity,
    };
  });

  await syncDailyStockPurchaseExpense(movementDate, actorId);
  return result;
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
    unitId?: string;
    quantity: number;
    reason: string;
    movementType?: 'stock_out' | 'damaged_out' | 'expired_out';
    reference?: string;
    notes?: string;
    imageUrl?: string;
    entryDate?: string;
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
  const unitId = input.unitId ?? product.unitId.toString();
  const unit = await UnitModel.findOne({ _id: unitId, status: 'active' }).lean();
  if (!unit) throw new AppError(404, 'Active unit not found', 'UNIT_NOT_FOUND');

  return withTransaction(async (session) => {
    const isPrimaryUnit = product.unitId.toString() === unitId;
    const isAdditionalUnit = (product.additionalUnitIds ?? []).some(
      (id) => id.toString() === unitId,
    );
    if (!isPrimaryUnit && !isAdditionalUnit) {
      await ProductModel.findByIdAndUpdate(
        input.productId,
        { $addToSet: { additionalUnitIds: unitId } },
        { session },
      );
    }
    if (input.idempotencyKey) {
      const dup = await StockMovementModel.findOne({ idempotencyKey: input.idempotencyKey })
        .session(session)
        .lean({ getters: true });
      if (dup) {
        const current = await getUnitBalance(
          input.productId,
          product.unitId,
          unitId,
          session,
        );
        return { movement: dup, balance: current };
      }
    }

    await decreaseUnitBalance(
      input.productId,
      product.unitId,
      unitId,
      qty,
      session,
    );

    const movementType = resolveOutMovementType(input.reason, input.movementType);

    const [movement] = await StockMovementModel.create(
      [
        {
          productId: input.productId,
          unitId,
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
          createdAt: parseEntryDate(input.entryDate),
        },
      ],
      { session },
    );

    const newQuantity = await getUnitBalance(
      input.productId,
      product.unitId,
      unitId,
      session,
    );

    await recordAuditLog({
      userId: actorId,
      action: movementType.toUpperCase(),
      entityType: 'stockMovement',
      entityId: movement._id,
      newData: { productId: input.productId, unitId, quantity: qty, newBalance: newQuantity },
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
      .populate({
        path: 'productId',
        select: 'sku name unitId',
        populate: { path: 'unitId', select: 'symbol' },
      })
      .populate('unitId', 'name symbol')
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
  })
    .populate('additionalBalances.unitId', 'name symbol')
    .lean();
  const balanceMap = new Map(balances.map((balance) => [balance.productId.toString(), balance]));

  return products
    .map((product) => {
      const balance = balanceMap.get(product._id.toString());
      const currentStock = balance ? fromDecimal(balance.quantity) : 0;
      const additionalBalances = (balance?.additionalBalances ?? []).map((entry) => ({
        unit: entry.unitId,
        quantity: fromDecimal(entry.quantity),
      }));
      return {
        ...product,
        currentStock,
        balances: [
          { unit: product.unitId, quantity: currentStock },
          ...additionalBalances,
        ],
        isOutOfStock:
          currentStock <= 0 && additionalBalances.every((entry) => entry.quantity <= 0),
      };
    })
    .filter((product) => product.isOutOfStock);
}