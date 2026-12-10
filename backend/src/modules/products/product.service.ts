import { withTransaction } from '../../database/transaction';
import { AppError } from '../../utils/AppError';
import { fromDecimal, roundQuantity, toDecimal128 } from '../../utils/decimal';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';
import { recordAuditLog } from '../audit-logs/auditLog.service';
import { CategoryModel } from '../categories/category.model';
import { syncDailyStockPurchaseExpense } from '../expenses/expenseSync.service';
import { PurchaseModel } from '../purchases/purchase.model';
import { StockBalanceModel } from '../stock/stockBalance.model';
import { StockMovementModel } from '../stock/stockMovement.model';
import { UnitModel } from '../units/unit.model';
import { ProductModel } from './product.model';

export async function listProducts(query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query);
  const filter: Record<string, unknown> = {};

  if (query.status) {
    filter.status = query.status;
  } else {
    filter.status = { $ne: 'archived' };
  }
  if (query.categoryId) filter.categoryId = query.categoryId;
  if (query.unitId) filter.unitId = query.unitId;
  if (query.search && typeof query.search === 'string') {
    const regex = new RegExp(query.search.trim(), 'i');
    filter.$or = [{ name: regex }, { sku: regex }, { description: regex }];
  }

  const [products, total] = await Promise.all([
    ProductModel.find(filter)
      .populate('categoryId', 'name')
      .populate('unitId', 'name symbol')
      .populate('additionalUnitIds', 'name symbol')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ProductModel.countDocuments(filter),
  ]);

  const productIds = products.map((p) => p._id);
  const balances = await StockBalanceModel.find({ productId: { $in: productIds } })
    .populate('additionalBalances.unitId', 'name symbol')
    .lean();
  const balanceMap = new Map(balances.map((balance) => [balance.productId.toString(), balance]));

  const enriched = products.map((p) => {
    const balance = balanceMap.get(p._id.toString());
    const currentStock = balance ? fromDecimal(balance.quantity) : 0;
    const configuredUnitIds = new Set(
      (p.additionalUnitIds ?? []).map((unit) =>
        String(unit && typeof unit === 'object' && '_id' in unit ? unit._id : unit),
      ),
    );
    const configuredBalances = (p.additionalUnitIds ?? []).map((unit) => {
      const unitId = String(unit && typeof unit === 'object' && '_id' in unit ? unit._id : unit);
      const storedBalance = balance?.additionalBalances.find((entry) => {
        const entryUnitId =
          entry.unitId && typeof entry.unitId === 'object' && '_id' in entry.unitId
            ? entry.unitId._id
            : entry.unitId;
        return String(entryUnitId) === unitId;
      });
      return { unit, quantity: storedBalance ? fromDecimal(storedBalance.quantity) : 0 };
    });
    return {
      ...p,
      currentStock,
      balances: [
        { unit: p.unitId, quantity: currentStock },
        ...configuredBalances,
        ...(balance?.additionalBalances ?? [])
          .map((entry) => ({
            unit: entry.unitId,
            quantity: fromDecimal(entry.quantity),
          }))
          .filter((entry) => {
            const unitId =
              entry.unit && typeof entry.unit === 'object' && '_id' in entry.unit
                ? entry.unit._id
                : entry.unit;
            return !configuredUnitIds.has(String(unitId));
          }),
      ],
    };
  });

  return { products: enriched, pagination: buildPaginationMeta(page, limit, total) };
}

export async function createProduct(
  input: {
    sku: string;
    name: string;
    description: string;
    categoryId: string;
    unitId: string;
    additionalUnitIds: string[];
    additionalOpeningStock: Array<{ unitId: string; quantity: number }>;
    purchasePrice: number;
    minimumStock: number;
    reorderQuantity: number;
    imageUrl: string;
    status: 'active' | 'inactive';
    openingStock?: number;
  },
  actorId: string,
  requestReference?: string,
) {
  const [category, unit, additionalUnits] = await Promise.all([
    CategoryModel.findById(input.categoryId).lean(),
    UnitModel.findById(input.unitId).lean(),
    UnitModel.find({ _id: { $in: input.additionalUnitIds }, status: 'active' }).lean(),
  ]);
  if (!category) throw new AppError(404, 'Category not found', 'CATEGORY_NOT_FOUND');
  if (!unit) throw new AppError(404, 'Unit not found', 'UNIT_NOT_FOUND');
  if (input.additionalUnitIds.includes(input.unitId)) {
    throw new AppError(
      400,
      'Default unit cannot also be an additional unit',
      'DUPLICATE_PRODUCT_UNIT',
    );
  }
  if (additionalUnits.length !== input.additionalUnitIds.length) {
    throw new AppError(404, 'One or more additional units not found or inactive', 'UNIT_NOT_FOUND');
  }
  if (
    input.additionalOpeningStock.some(
      (entry) => !input.additionalUnitIds.includes(entry.unitId),
    )
  ) {
    throw new AppError(
      400,
      'Opening stock can only be entered for an enabled additional unit',
      'UNIT_NOT_ALLOWED',
    );
  }

  const existingSku = await ProductModel.findOne({ sku: input.sku }).lean();
  if (existingSku) throw new AppError(409, 'SKU already exists', 'DUPLICATE_SKU');

  const openingQty = roundQuantity(input.openingStock ?? 0);
  const additionalOpeningStock = input.additionalOpeningStock
    .map((entry) => ({ ...entry, quantity: roundQuantity(entry.quantity) }))
    .filter((entry) => entry.quantity > 0);

  const created = await withTransaction(async (session) => {
    const [product] = await ProductModel.create(
      [
        {
          sku: input.sku,
          name: input.name,
          description: input.description,
          categoryId: input.categoryId,
          unitId: input.unitId,
          additionalUnitIds: input.additionalUnitIds,
          purchasePrice: input.purchasePrice,
          minimumStock: input.minimumStock,
          reorderQuantity: input.reorderQuantity,
          imageUrl: input.imageUrl,
          status: input.status,
        },
      ],
      { session },
    );

    await StockBalanceModel.create(
      [
        {
          productId: product._id,
          quantity: toDecimal128(openingQty),
          additionalBalances: input.additionalOpeningStock.map((entry) => ({
            unitId: entry.unitId,
            quantity: toDecimal128(roundQuantity(entry.quantity)),
          })),
        },
      ],
      { session },
    );

    if (openingQty > 0) {
      await StockMovementModel.create(
        [
          {
            productId: product._id,
            unitId: input.unitId,
            movementType: 'opening_stock',
            quantity: toDecimal128(openingQty),
            referenceType: 'product',
            referenceId: product._id,
            reason: 'Opening stock',
            notes: 'Initial product opening stock',
            createdBy: actorId,
          },
        ],
        { session },
      );
    }

    if (additionalOpeningStock.length > 0) {
      await StockMovementModel.create(
        additionalOpeningStock.map((entry) => ({
          productId: product._id,
          unitId: entry.unitId,
          movementType: 'opening_stock' as const,
          quantity: toDecimal128(entry.quantity),
          referenceType: 'product' as const,
          referenceId: product._id,
          reason: 'Opening stock',
          notes: 'Initial additional-unit opening stock',
          createdBy: actorId,
        })),
        { session, ordered: true },
      );
    }

    await recordAuditLog({
      userId: actorId,
      action: 'PRODUCT_CREATED',
      entityType: 'product',
      entityId: product._id,
      newData: {
        sku: product.sku,
        name: product.name,
        openingStock: openingQty,
        additionalOpeningStock,
      },
      requestReference,
      session,
    });

    return {
      ...product.toJSON(),
      currentStock: openingQty,
    };
  });

  if (openingQty > 0 || additionalOpeningStock.length > 0) {
    await syncDailyStockPurchaseExpense(new Date(), actorId);
  }

  return created;
}

export async function getProductById(id: string) {
  const product = await ProductModel.findById(id)
    .populate('categoryId', 'name')
    .populate('unitId', 'name symbol')
    .populate('additionalUnitIds', 'name symbol')
    .lean();
  if (!product) throw new AppError(404, 'Product not found', 'NOT_FOUND');

  const balance = await StockBalanceModel.findOne({ productId: id })
    .populate('additionalBalances.unitId', 'name symbol')
    .lean();
  const currentStock = balance ? fromDecimal(balance.quantity) : 0;
  return {
    ...product,
    currentStock,
    balances: [
      { unit: product.unitId, quantity: currentStock },
      ...(balance?.additionalBalances ?? []).map((entry) => ({
        unit: entry.unitId,
        quantity: fromDecimal(entry.quantity),
      })),
    ],
  };
}

export async function updateProduct(
  id: string,
  input: Record<string, unknown>,
  actorId: string,
  requestReference?: string,
) {
  const product = await ProductModel.findById(id);
  if (!product) throw new AppError(404, 'Product not found', 'NOT_FOUND');

  const nextDefaultUnitId =
    typeof input.unitId === 'string' ? input.unitId : product.unitId.toString();
  const nextAdditionalUnitIds = Array.isArray(input.additionalUnitIds)
    ? (input.additionalUnitIds as string[])
    : product.additionalUnitIds.map((unit) => unit.toString());
  if (nextAdditionalUnitIds.includes(nextDefaultUnitId)) {
    throw new AppError(
      400,
      'Default unit cannot also be an additional unit',
      'DUPLICATE_PRODUCT_UNIT',
    );
  }
  if (Array.isArray(input.additionalUnitIds)) {
    const additionalUnits = await UnitModel.find({
      _id: { $in: nextAdditionalUnitIds },
      status: 'active',
    }).lean();
    if (additionalUnits.length !== nextAdditionalUnitIds.length) {
      throw new AppError(404, 'One or more additional units not found or inactive', 'UNIT_NOT_FOUND');
    }

    const removedUnitIds = product.additionalUnitIds
      .map((unit) => unit.toString())
      .filter((unitId) => !nextAdditionalUnitIds.includes(unitId));
    if (removedUnitIds.length > 0) {
      const [balanceCount, movementCount, purchaseCount] = await Promise.all([
        StockBalanceModel.countDocuments({
          productId: id,
          'additionalBalances.unitId': { $in: removedUnitIds },
        }),
        StockMovementModel.countDocuments({ productId: id, unitId: { $in: removedUnitIds } }),
        PurchaseModel.countDocuments({
          items: { $elemMatch: { productId: id, unitId: { $in: removedUnitIds } } },
        }),
      ]);
      if (balanceCount + movementCount + purchaseCount > 0) {
        throw new AppError(
          409,
          'Cannot remove a unit already used by this product inventory history',
          'PRODUCT_UNIT_IN_USE',
        );
      }
    }
  }

  if (
    typeof input.unitId === 'string' &&
    input.unitId !== product.unitId.toString()
  ) {
    const [balance, movementCount] = await Promise.all([
      StockBalanceModel.findOne({ productId: id }).lean(),
      StockMovementModel.countDocuments({ productId: id }),
    ]);
    const hasAdditionalStock = (balance?.additionalBalances ?? []).some(
      (entry) => fromDecimal(entry.quantity) > 0,
    );
    if ((balance && fromDecimal(balance.quantity) > 0) || hasAdditionalStock || movementCount > 0) {
      throw new AppError(
        409,
        'Cannot change the default unit after stock movements have been recorded',
        'UNIT_CHANGE_FORBIDDEN',
      );
    }
  }

  if (input.sku && input.sku !== product.sku) {
    const dup = await ProductModel.findOne({ sku: input.sku, _id: { $ne: id } }).lean();
    if (dup) throw new AppError(409, 'SKU already exists', 'DUPLICATE_SKU');
  }

  const oldData = {
    sku: product.sku,
    name: product.name,
    purchasePrice: product.purchasePrice,
    minimumStock: product.minimumStock,
    status: product.status,
  };

  Object.assign(product, input);
  await product.save();

  await recordAuditLog({
    userId: actorId,
    action: 'PRODUCT_UPDATED',
    entityType: 'product',
    entityId: product._id,
    oldData,
    newData: {
      sku: product.sku,
      name: product.name,
      purchasePrice: product.purchasePrice,
      minimumStock: product.minimumStock,
      status: product.status,
    },
    requestReference,
  });

  return getProductById(id);
}

export async function archiveProduct(id: string, actorId: string, requestReference?: string) {
  const product = await ProductModel.findById(id);
  if (!product) throw new AppError(404, 'Product not found', 'NOT_FOUND');

  const oldStatus = product.status;
  product.status = 'archived';
  await product.save();

  await recordAuditLog({
    userId: actorId,
    action: 'PRODUCT_ARCHIVED',
    entityType: 'product',
    entityId: product._id,
    oldData: { status: oldStatus },
    newData: { status: 'archived' },
    requestReference,
  });

  return product.toJSON();
}

export async function getProductStock(id: string) {
  const product = await ProductModel.findById(id)
    .populate('unitId', 'name symbol')
    .populate('additionalUnitIds', 'name symbol')
    .lean();
  if (!product) throw new AppError(404, 'Product not found', 'NOT_FOUND');
  const balance = await StockBalanceModel.findOne({ productId: id })
    .populate('additionalBalances.unitId', 'name symbol')
    .lean();
  const quantity = balance ? fromDecimal(balance.quantity) : 0;
  return {
    productId: id,
    sku: product.sku,
    name: product.name,
    unit: product.unitId,
    quantity,
    balances: [
      { unit: product.unitId, quantity },
      ...(balance?.additionalBalances ?? []).map((entry) => ({
        unit: entry.unitId,
        quantity: fromDecimal(entry.quantity),
      })),
    ],
    minimumStock: product.minimumStock,
    updatedAt: balance?.updatedAt ?? product.updatedAt,
  };
}

export async function getProductMovements(id: string, query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query);
  const filter = { productId: id };

  const [movements, total] = await Promise.all([
    StockMovementModel.find(filter)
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