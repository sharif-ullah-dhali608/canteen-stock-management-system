import { Request, Response, Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requireRoles } from '../../middleware/rbac.middleware';
import { sendSuccess } from '../../utils/apiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import { fromDecimal, roundCurrency, roundQuantity } from '../../utils/decimal';
import { StockAdjustmentModel } from '../adjustments/stockAdjustment.model';
import { ProductModel } from '../products/product.model';
import { PurchaseModel } from '../purchases/purchase.model';
import { StockBalanceModel } from '../stock/stockBalance.model';
import { StockMovementModel } from '../stock/stockMovement.model';

const router = Router();
router.use(authenticate, requireRoles('admin', 'manager'));

function buildDateFilter(query: Record<string, unknown>) {
  if (!query.startDate && !query.endDate) return undefined;
  const range: Record<string, Date> = {};
  if (typeof query.startDate === 'string' && query.startDate) {
    range.$gte = new Date(query.startDate);
  }
  if (typeof query.endDate === 'string' && query.endDate) {
    const end = new Date(query.endDate);
    end.setHours(23, 59, 59, 999);
    range.$lte = end;
  }
  return range;
}

function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0]);
  const escape = (val: unknown) => {
    const str = val === null || val === undefined ? '' : String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };
  return [
    headers.join(','),
    ...rows.map((r) => headers.map((h) => escape(r[h])).join(',')),
  ].join('\n');
}

function respondReport(
  req: Request,
  res: Response,
  filename: string,
  data: unknown,
  csvRows?: Record<string, unknown>[],
) {
  if (req.query.format === 'csv' && csvRows) {
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}.csv"`);
    return res.send(toCsv(csvRows));
  }
  return sendSuccess(res, data, 'Report generated successfully');
}

router.get(
  '/current-stock',
  asyncHandler(async (req: Request, res: Response) => {
    const productFilter: Record<string, unknown> = { status: { $ne: 'archived' } };
    if (req.query.categoryId) productFilter.categoryId = req.query.categoryId;

    const products = await ProductModel.find(productFilter)
      .populate('categoryId', 'name')
      .populate('unitId', 'name symbol')
      .populate('additionalUnitIds', 'name symbol')
      .sort({ name: 1 })
      .lean();
    const balances = await StockBalanceModel.find()
      .populate('additionalBalances.unitId', 'symbol')
      .lean();
    const balanceMap = new Map(balances.map((balance) => [balance.productId.toString(), balance]));

    const rows = products.map((p) => {
      const balance = balanceMap.get(p._id.toString());
      const qty = balance ? fromDecimal(balance.quantity) : 0;
      const cat = p.categoryId as unknown as { name?: string } | null;
      const unit = p.unitId as unknown as { name?: string; symbol?: string } | null;
      const configuredUnitIds = new Set(
        (p.additionalUnitIds ?? []).map((additionalUnit) => {
          const value = additionalUnit as unknown as { _id?: unknown };
          return String(value?._id ?? additionalUnit);
        }),
      );
      const allBalances = [
        { quantity: qty, symbol: unit?.symbol ?? '' },
        ...(p.additionalUnitIds ?? []).map((additionalUnit) => {
          const value = additionalUnit as unknown as { _id?: unknown; symbol?: string };
          const storedBalance = balance?.additionalBalances.find((entry) => {
            const entryUnit = entry.unitId as unknown as { _id?: unknown };
            return String(entryUnit?._id ?? entry.unitId) === String(value?._id ?? additionalUnit);
          });
          return {
            quantity: storedBalance ? fromDecimal(storedBalance.quantity) : 0,
            symbol: value?.symbol ?? '',
          };
        }),
        ...(balance?.additionalBalances ?? [])
          .filter((entry) => {
            const value = entry.unitId as unknown as { _id?: unknown };
            return !configuredUnitIds.has(String(value?._id ?? entry.unitId));
          })
          .map((entry) => ({
            quantity: fromDecimal(entry.quantity),
            symbol:
              typeof entry.unitId === 'object' && entry.unitId !== null
                ? (entry.unitId as unknown as { symbol?: string }).symbol ?? ''
                : '',
          })),
      ];
      const valueQty =
        qty > 0 ? qty : (allBalances.find((entry) => entry.quantity > 0)?.quantity ?? 0);
      return {
        productId: p._id,
        sku: p.sku,
        name: p.name,
        category: cat?.name ?? '',
        unit: unit?.symbol ?? '',
        currentStock: allBalances.map((entry) => `${entry.quantity} ${entry.symbol}`).join(' / '),
        minimumStock: p.minimumStock,
        purchasePrice: p.purchasePrice,
        stockValue: roundCurrency(valueQty * p.purchasePrice),
        status:
          allBalances.every((entry) => entry.quantity <= 0)
            ? 'out_of_stock'
            : qty > 0 && qty <= p.minimumStock
              ? 'low_stock'
              : 'in_stock',
      };
    });

    respondReport(req, res, 'current-stock-report', rows, rows);
  }),
);

router.get(
  '/inventory-valuation',
  asyncHandler(async (req: Request, res: Response) => {
    const products = await ProductModel.find({ status: { $ne: 'archived' } })
      .populate('categoryId', 'name')
      .populate('unitId', 'symbol')
      .lean();
    const balances = await StockBalanceModel.find().lean();
    const balanceMap = new Map(balances.map((b) => [b.productId.toString(), b]));

    let totalValue = 0;
    let totalUnits = 0;
    const items = products.map((p) => {
      const balance = balanceMap.get(p._id.toString());
      const qty = balance ? fromDecimal(balance.quantity) : 0;
      const firstAdditional =
        balance?.additionalBalances?.map((e) => fromDecimal(e.quantity)).find((q) => q > 0) ?? 0;
      const valueQty = qty > 0 ? qty : firstAdditional;
      const val = roundCurrency(valueQty * p.purchasePrice);
      totalUnits += valueQty;
      totalValue += val;
      const cat = p.categoryId as unknown as { name?: string } | null;
      return {
        sku: p.sku,
        name: p.name,
        category: cat?.name ?? '',
        quantity: valueQty,
        unitCost: p.purchasePrice,
        totalValue: val,
      };
    });

    respondReport(
      req,
      res,
      'inventory-valuation',
      {
        totalProducts: items.length,
        totalQuantity: roundQuantity(totalUnits),
        totalValue: roundCurrency(totalValue),
        items,
      },
      items,
    );
  }),
);

async function queryMovementsReport(
  req: Request,
  res: Response,
  filename: string,
  defaultTypes?: string[],
) {
  const filter: Record<string, unknown> = {};
  const dateRange = buildDateFilter(req.query as Record<string, unknown>);
  if (dateRange) filter.createdAt = dateRange;
  if (req.query.productId) filter.productId = req.query.productId;
  if (req.query.userId) filter.createdBy = req.query.userId;
  if (req.query.movementType) {
    filter.movementType = req.query.movementType;
  } else if (defaultTypes) {
    filter.movementType = { $in: defaultTypes };
  }

  const rawMovements = await StockMovementModel.find(filter)
    .populate('productId', 'sku name')
    .populate('unitId', 'symbol')
    .populate('createdBy', 'fullName email')
    .sort({ createdAt: -1 })
    .limit(1000)
    .lean();

  const movements = rawMovements.map((m) => ({
    ...m,
    quantity: fromDecimal(m.quantity),
  }));

  const csvRows = movements.map((m) => {
    const prod = m.productId as unknown as { sku?: string; name?: string } | null;
    const user = m.createdBy as unknown as { fullName?: string } | null;
    const unit = m.unitId as unknown as { symbol?: string } | null;
    return {
      date: m.createdAt,
      sku: prod?.sku ?? '',
      product: prod?.name ?? '',
      movementType: m.movementType,
      quantity: fromDecimal(m.quantity),
      unit: unit?.symbol ?? '',
      reason: m.reason,
      notes: m.notes,
      performedBy: user?.fullName ?? '',
    };
  });

  return respondReport(req, res, filename, movements, csvRows);
}

router.get(
  '/stock-in',
  asyncHandler((req, res) =>
    queryMovementsReport(req, res, 'stock-in-report', ['opening_stock', 'purchase_in', 'stock_in']),
  ),
);

router.get(
  '/stock-out',
  asyncHandler((req, res) =>
    queryMovementsReport(req, res, 'stock-out-report', [
      'stock_out',
      'damaged_out',
      'expired_out',
    ]),
  ),
);

router.get(
  '/damaged-stock',
  asyncHandler((req, res) => queryMovementsReport(req, res, 'damaged-stock-report', ['damaged_out'])),
);

router.get(
  '/expired-stock',
  asyncHandler((req, res) => queryMovementsReport(req, res, 'expired-stock-report', ['expired_out'])),
);

router.get(
  '/movements',
  asyncHandler((req, res) => queryMovementsReport(req, res, 'stock-movements-report')),
);

router.get(
  '/purchases',
  asyncHandler(async (req: Request, res: Response) => {
    const filter: Record<string, unknown> = {};
    const dateRange = buildDateFilter(req.query as Record<string, unknown>);
    if (dateRange) filter.createdAt = dateRange;
    if (req.query.supplierId) filter.supplierId = req.query.supplierId;
    if (req.query.status) filter.status = req.query.status;

    const purchases = await PurchaseModel.find(filter)
      .populate('supplierId', 'name')
      .populate('createdBy', 'fullName')
      .sort({ createdAt: -1 })
      .limit(1000)
      .lean({ getters: true });

    const csvRows = purchases.map((p) => {
      const sup = p.supplierId as unknown as { name?: string } | null;
      return {
        purchaseNumber: p.purchaseNumber,
        supplier: sup?.name ?? '',
        status: p.status,
        subtotal: p.subtotal,
        discount: p.discount,
        additionalCost: p.additionalCost,
        totalAmount: p.totalAmount,
        createdAt: p.createdAt,
      };
    });

    respondReport(req, res, 'purchases-report', purchases, csvRows);
  }),
);

router.get(
  '/adjustments',
  asyncHandler(async (req: Request, res: Response) => {
    const filter: Record<string, unknown> = {};
    const dateRange = buildDateFilter(req.query as Record<string, unknown>);
    if (dateRange) filter.createdAt = dateRange;
    if (req.query.productId) filter.productId = req.query.productId;
    if (req.query.status) filter.status = req.query.status;

    const adjustments = await StockAdjustmentModel.find(filter)
      .populate('productId', 'sku name')
      .populate('requestedBy', 'fullName')
      .populate('reviewedBy', 'fullName')
      .sort({ createdAt: -1 })
      .limit(1000)
      .lean({ getters: true });

    const csvRows = adjustments.map((a) => {
      const prod = a.productId as unknown as { sku?: string; name?: string } | null;
      return {
        sku: prod?.sku ?? '',
        product: prod?.name ?? '',
        currentQuantity: fromDecimal(a.currentQuantity),
        requestedQuantity: fromDecimal(a.requestedQuantity),
        difference: fromDecimal(a.difference),
        status: a.status,
        reason: a.reason,
        createdAt: a.createdAt,
      };
    });

    respondReport(req, res, 'adjustments-report', adjustments, csvRows);
  }),
);

export default router;
