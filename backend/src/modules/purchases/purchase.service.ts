import { withTransaction } from '../../database/transaction';
import { AppError } from '../../utils/AppError';
import { fromDecimal, roundCurrency, roundQuantity, toDecimal128 } from '../../utils/decimal';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';
import { recordAuditLog } from '../audit-logs/auditLog.service';
import { ProductModel } from '../products/product.model';
import { assertProductUnitAllowed } from '../products/productUnits.service';
import { increaseUnitBalance } from '../stock/stockBalance.service';
import { StockMovementModel } from '../stock/stockMovement.model';
import { SupplierModel } from '../suppliers/supplier.model';
import { UnitModel } from '../units/unit.model';
import { PurchaseModel } from './purchase.model';

async function generatePurchaseNumber(): Promise<string> {
  const count = await PurchaseModel.countDocuments();
  return `PUR-${String(count + 1).padStart(4, '0')}-${Date.now().toString().slice(-4)}`;
}

function computeTotals(
  items: Array<{ productId: string; unitId?: string; quantity: number; unitPrice: number }>,
  discount = 0,
  additionalCost = 0,
) {
  const normalizedItems = items.map((item) => {
    const qty = roundQuantity(item.quantity);
    const price = roundCurrency(item.unitPrice);
    const subtotal = roundCurrency(qty * price);
    return {
      productId: item.productId,
      unitId: item.unitId,
      quantity: toDecimal128(qty),
      unitPrice: price,
      subtotal,
    };
  });

  const subtotal = roundCurrency(normalizedItems.reduce((acc, it) => acc + it.subtotal, 0));
  const totalAmount = Math.max(0, roundCurrency(subtotal - discount + additionalCost));

  return { normalizedItems, subtotal, discount, additionalCost, totalAmount };
}

export async function listPurchases(query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query);
  const filter: Record<string, unknown> = {};
  if (query.status) filter.status = query.status;
  if (query.supplierId) filter.supplierId = query.supplierId;
  if (query.search && typeof query.search === 'string') {
    filter.purchaseNumber = new RegExp(query.search.trim(), 'i');
  }

  const [purchases, total] = await Promise.all([
    PurchaseModel.find(filter)
      .populate('supplierId', 'name contactPerson phone')
      .populate('createdBy', 'fullName email')
      .populate('receivedBy', 'fullName email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean({ getters: true }),
    PurchaseModel.countDocuments(filter),
  ]);

  return { purchases, pagination: buildPaginationMeta(page, limit, total) };
}

export async function createPurchase(
  input: {
    supplierId: string;
    items: Array<{ productId: string; unitId?: string; quantity: number; unitPrice: number }>;
    discount?: number;
    additionalCost?: number;
    notes?: string;
  },
  actorId: string,
  requestReference?: string,
) {
  const supplier = await SupplierModel.findById(input.supplierId).lean();
  if (!supplier) throw new AppError(404, 'Supplier not found', 'SUPPLIER_NOT_FOUND');

  const productIds = input.items.map((i) => i.productId);
  const products = await ProductModel.find({ _id: { $in: productIds } }).lean();
  if (products.length !== new Set(productIds).size) {
    throw new AppError(404, 'One or more products not found', 'PRODUCT_NOT_FOUND');
  }

  const productMap = new Map(products.map((product) => [product._id.toString(), product]));
  const items = await Promise.all(
    input.items.map(async (item) => {
      const product = productMap.get(item.productId);
      const unitId = item.unitId ?? product!.unitId.toString();
      const unit = await UnitModel.findOne({ _id: unitId, status: 'active' }).lean();
      if (!unit) throw new AppError(404, 'Active unit not found', 'UNIT_NOT_FOUND');
      await assertProductUnitAllowed(product!, unitId);
      return { ...item, unitId };
    }),
  );
  const totals = computeTotals(items, input.discount ?? 0, input.additionalCost ?? 0);
  const purchaseNumber = await generatePurchaseNumber();

  const purchase = await PurchaseModel.create({
    purchaseNumber,
    supplierId: input.supplierId,
    status: 'draft',
    items: totals.normalizedItems,
    subtotal: totals.subtotal,
    discount: totals.discount,
    additionalCost: totals.additionalCost,
    totalAmount: totals.totalAmount,
    notes: input.notes ?? '',
    createdBy: actorId,
  });

  await recordAuditLog({
    userId: actorId,
    action: 'PURCHASE_CREATED',
    entityType: 'purchase',
    entityId: purchase._id,
    newData: { purchaseNumber: purchase.purchaseNumber, totalAmount: purchase.totalAmount },
    requestReference,
  });

  return getPurchaseById(purchase._id.toString());
}

export async function getPurchaseById(id: string) {
  const purchase = await PurchaseModel.findById(id)
    .populate('supplierId', 'name contactPerson phone email address')
    .populate({
      path: 'items.productId',
      select: 'sku name unitId',
      populate: { path: 'unitId', select: 'symbol' },
    })
    .populate('items.unitId', 'name symbol')
    .populate('createdBy', 'fullName email')
    .populate('submittedBy', 'fullName email')
    .populate('receivedBy', 'fullName email')
    .lean({ getters: true });
  if (!purchase) throw new AppError(404, 'Purchase not found', 'NOT_FOUND');
  return {
    ...purchase,
    items: purchase.items.map((item) => ({
      ...item,
      quantity: fromDecimal(item.quantity),
    })),
  };
}

export async function updatePurchase(
  id: string,
  input: {
    supplierId?: string;
    items?: Array<{ productId: string; unitId?: string; quantity: number; unitPrice: number }>;
    discount?: number;
    additionalCost?: number;
    notes?: string;
  },
) {
  const purchase = await PurchaseModel.findById(id);
  if (!purchase) throw new AppError(404, 'Purchase not found', 'NOT_FOUND');
  if (purchase.status !== 'draft') {
    throw new AppError(400, 'Only draft purchases can be edited', 'INVALID_PURCHASE_STATUS');
  }

  if (input.supplierId) {
    const supplier = await SupplierModel.findById(input.supplierId).lean();
    if (!supplier) throw new AppError(404, 'Supplier not found', 'SUPPLIER_NOT_FOUND');
    purchase.supplierId = supplier._id;
  }

  if (input.notes !== undefined) purchase.notes = input.notes;

  const itemsToUse =
    input.items ??
    purchase.items.map((it) => ({
      productId: it.productId.toString(),
      unitId: it.unitId?.toString(),
      quantity: it.quantity,
      unitPrice: it.unitPrice,
    }));

  const totals = computeTotals(
    itemsToUse,
    input.discount ?? purchase.discount,
    input.additionalCost ?? purchase.additionalCost,
  );

  purchase.set('items', totals.normalizedItems);
  purchase.subtotal = totals.subtotal;
  purchase.discount = totals.discount;
  purchase.additionalCost = totals.additionalCost;
  purchase.totalAmount = totals.totalAmount;

  await purchase.save();
  return getPurchaseById(id);
}

export async function submitPurchase(id: string, actorId: string, requestReference?: string) {
  const purchase = await PurchaseModel.findOneAndUpdate(
    { _id: id, status: 'draft' },
    { $set: { status: 'submitted', submittedBy: actorId, submittedAt: new Date() } },
    { new: true },
  );
  if (!purchase) {
    throw new AppError(
      400,
      'Purchase not found or not in draft status',
      'INVALID_PURCHASE_STATUS',
    );
  }

  await recordAuditLog({
    userId: actorId,
    action: 'PURCHASE_SUBMITTED',
    entityType: 'purchase',
    entityId: purchase._id,
    newData: { status: 'submitted' },
    requestReference,
  });

  return getPurchaseById(id);
}

export async function receivePurchase(id: string, actorId: string, requestReference?: string) {
  await withTransaction(async (session) => {
    const existing = await PurchaseModel.findById(id).session(session).lean();
    if (!existing) {
      throw new AppError(404, 'Purchase not found', 'NOT_FOUND');
    }
    if (existing.status === 'received') {
      throw new AppError(409, 'Purchase has already been received', 'PURCHASE_ALREADY_RECEIVED');
    }
    if (!['submitted', 'approved'].includes(existing.status)) {
      throw new AppError(
        400,
        'Purchase must be submitted or approved before receiving',
        'INVALID_PURCHASE_STATUS',
      );
    }

    const updated = await PurchaseModel.findOneAndUpdate(
      { _id: id, status: { $in: ['submitted', 'approved'] } },
      {
        $set: {
          status: 'received',
          receivedBy: actorId,
          receivedAt: new Date(),
        },
      },
      { new: true, session },
    );

    if (!updated) {
      throw new AppError(409, 'Purchase has already been received', 'PURCHASE_ALREADY_RECEIVED');
    }

    const products = await ProductModel.find({
      _id: { $in: updated.items.map((item) => item.productId) },
    })
      .select('unitId')
      .session(session)
      .lean();
    const productMap = new Map(products.map((product) => [product._id.toString(), product]));

    for (const item of updated.items) {
      const qty = roundQuantity(Number(item.quantity));
      const product = productMap.get(item.productId.toString());
      if (!product) throw new AppError(404, 'Purchased product not found', 'PRODUCT_NOT_FOUND');
      const unitId = item.unitId?.toString() ?? product.unitId.toString();
      await increaseUnitBalance(
        item.productId,
        product.unitId,
        unitId,
        qty,
        session,
      );

      if (typeof item.unitPrice === 'number' && item.unitPrice > 0) {
        await ProductModel.findByIdAndUpdate(
          item.productId,
          { purchasePrice: roundCurrency(item.unitPrice) },
          { session },
        );
      }

      await StockMovementModel.create(
        [
          {
            productId: item.productId,
            unitId,
            movementType: 'purchase_in',
            quantity: toDecimal128(qty),
            referenceType: 'purchase',
            referenceId: updated._id,
            reason: `Purchase received (${updated.purchaseNumber})`,
            notes: updated.notes || '',
            createdBy: actorId,
          },
        ],
        { session },
      );
    }

    await recordAuditLog({
      userId: actorId,
      action: 'PURCHASE_RECEIVED',
      entityType: 'purchase',
      entityId: updated._id,
      oldData: { status: existing.status },
      newData: { status: 'received', itemCount: updated.items.length },
      requestReference,
      session,
    });
  });

  return getPurchaseById(id);
}

export async function cancelPurchase(id: string, actorId: string, requestReference?: string) {
  const purchase = await PurchaseModel.findOneAndUpdate(
    { _id: id, status: { $in: ['draft', 'submitted', 'approved'] } },
    { $set: { status: 'cancelled', cancelledBy: actorId, cancelledAt: new Date() } },
    { new: true },
  );
  if (!purchase) {
    throw new AppError(
      400,
      'Purchase not found or already received/cancelled',
      'INVALID_PURCHASE_STATUS',
    );
  }

  await recordAuditLog({
    userId: actorId,
    action: 'PURCHASE_CANCELLED',
    entityType: 'purchase',
    entityId: purchase._id,
    newData: { status: 'cancelled' },
    requestReference,
  });

  return getPurchaseById(id);
}
