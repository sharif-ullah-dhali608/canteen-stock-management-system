import { withTransaction } from '../../database/transaction';
import { AppError } from '../../utils/AppError';
import { fromDecimal, roundQuantity, toDecimal128 } from '../../utils/decimal';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';
import { recordAuditLog } from '../audit-logs/auditLog.service';
import { CategoryModel } from '../categories/category.model';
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
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ProductModel.countDocuments(filter),
  ]);

  const productIds = products.map((p) => p._id);
  const balances = await StockBalanceModel.find({ productId: { $in: productIds } }).lean();
  const balanceMap = new Map<string, number>();
  for (const b of balances) {
    balanceMap.set(b.productId.toString(), fromDecimal(b.quantity));
  }

  const enriched = products.map((p) => ({
    ...p,
    currentStock: balanceMap.get(p._id.toString()) ?? 0,
  }));

  return { products: enriched, pagination: buildPaginationMeta(page, limit, total) };
}

export async function createProduct(
  input: {
    sku: string;
    name: string;
    description: string;
    categoryId: string;
    unitId: string;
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
  const [category, unit] = await Promise.all([
    CategoryModel.findById(input.categoryId).lean(),
    UnitModel.findById(input.unitId).lean(),
  ]);
  if (!category) throw new AppError(404, 'Category not found', 'CATEGORY_NOT_FOUND');
  if (!unit) throw new AppError(404, 'Unit not found', 'UNIT_NOT_FOUND');

  const existingSku = await ProductModel.findOne({ sku: input.sku }).lean();
  if (existingSku) throw new AppError(409, 'SKU already exists', 'DUPLICATE_SKU');

  const openingQty = roundQuantity(input.openingStock ?? 0);

  return withTransaction(async (session) => {
    const [product] = await ProductModel.create(
      [
        {
          sku: input.sku,
          name: input.name,
          description: input.description,
          categoryId: input.categoryId,
          unitId: input.unitId,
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
        },
      ],
      { session },
    );

    if (openingQty > 0) {
      await StockMovementModel.create(
        [
          {
            productId: product._id,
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

    await recordAuditLog({
      userId: actorId,
      action: 'PRODUCT_CREATED',
      entityType: 'product',
      entityId: product._id,
      newData: { sku: product.sku, name: product.name, openingStock: openingQty },
      requestReference,
      session,
    });

    return {
      ...product.toJSON(),
      currentStock: openingQty,
    };
  });
}

export async function getProductById(id: string) {
  const product = await ProductModel.findById(id)
    .populate('categoryId', 'name')
    .populate('unitId', 'name symbol')
    .lean();
  if (!product) throw new AppError(404, 'Product not found', 'NOT_FOUND');

  const balance = await StockBalanceModel.findOne({ productId: id }).lean();
  return {
    ...product,
    currentStock: balance ? fromDecimal(balance.quantity) : 0,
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
  const product = await ProductModel.findById(id).populate('unitId', 'name symbol').lean();
  if (!product) throw new AppError(404, 'Product not found', 'NOT_FOUND');
  const balance = await StockBalanceModel.findOne({ productId: id }).lean();
  return {
    productId: id,
    sku: product.sku,
    name: product.name,
    unit: product.unitId,
    quantity: balance ? fromDecimal(balance.quantity) : 0,
    minimumStock: product.minimumStock,
    updatedAt: balance?.updatedAt ?? product.updatedAt,
  };
}

export async function getProductMovements(id: string, query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query);
  const filter = { productId: id };

  const [movements, total] = await Promise.all([
    StockMovementModel.find(filter)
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
