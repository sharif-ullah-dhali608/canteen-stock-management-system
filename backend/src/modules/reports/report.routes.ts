import { Request, Response, Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requireRoles } from '../../middleware/rbac.middleware';
import { sendSuccess } from '../../utils/apiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import { fromDecimal, roundCurrency, roundQuantity } from '../../utils/decimal';
import { StockAdjustmentModel } from '../adjustments/stockAdjustment.model';
import { DailyBalanceModel } from '../daily-balances/dailyBalance.model';
import { ExpenseModel } from '../expenses/expense.model';
import { ProductModel } from '../products/product.model';
import { PurchaseModel } from '../purchases/purchase.model';
import { StockBalanceModel } from '../stock/stockBalance.model';
import { StockMovementModel } from '../stock/stockMovement.model';

const router = Router();
router.use(authenticate, requireRoles('admin', 'manager'));

const IN_MOVEMENT_TYPES = new Set([
  'opening_stock',
  'purchase_in',
  'stock_in',
  'adjustment_in',
]);

const OUT_MOVEMENT_TYPES = new Set([
  'stock_out',
  'damaged_out',
  'expired_out',
  'adjustment_out',
]);

const COGS_MOVEMENT_TYPES = new Set(['stock_out', 'damaged_out', 'expired_out']);

function formatLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseDateKeyToLocalDate(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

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
      const totalPositiveQty = allBalances.reduce(
        (sum, entry) => sum + (entry.quantity > 0 ? entry.quantity : 0),
        0,
      );
      return {
        productId: p._id,
        sku: p.sku,
        name: p.name,
        category: cat?.name ?? '',
        unit: unit?.symbol ?? '',
        currentStock: allBalances.map((entry) => `${entry.quantity} ${entry.symbol}`).join(' / '),
        minimumStock: p.minimumStock,
        purchasePrice: p.purchasePrice,
        stockValue: roundCurrency(totalPositiveQty * p.purchasePrice),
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
      const additionalPositiveQty = (balance?.additionalBalances ?? []).reduce(
        (sum, e) => sum + Math.max(0, fromDecimal(e.quantity)),
        0,
      );
      const valueQty = Math.max(0, qty) + additionalPositiveQty;
      const val = roundCurrency(valueQty * p.purchasePrice);
      totalUnits += valueQty;
      totalValue += val;
      const cat = p.categoryId as unknown as { name?: string } | null;
      return {
        sku: p.sku,
        name: p.name,
        category: cat?.name ?? '',
        quantity: roundQuantity(valueQty),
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

router.get(
  '/income-summary',
  asyncHandler(async (req: Request, res: Response) => {
    const now = new Date();
    const defaultStart = new Date(now);
    defaultStart.setDate(now.getDate() - 6);
    defaultStart.setHours(0, 0, 0, 0);

    const startDate =
      typeof req.query.startDate === 'string' && req.query.startDate
        ? new Date(req.query.startDate)
        : defaultStart;
    startDate.setHours(0, 0, 0, 0);

    const endDate =
      typeof req.query.endDate === 'string' && req.query.endDate
        ? new Date(req.query.endDate)
        : new Date(now);
    endDate.setHours(23, 59, 59, 999);

    const dateKeys: string[] = [];
    const cursor = new Date(startDate);
    cursor.setHours(0, 0, 0, 0);
    const endDay = new Date(endDate);
    endDay.setHours(0, 0, 0, 0);

    while (cursor <= endDay) {
      dateKeys.push(formatLocalDateKey(cursor));
      cursor.setDate(cursor.getDate() + 1);
    }

    const startKey = dateKeys[0] ?? formatLocalDateKey(startDate);
    const endKey = dateKeys[dateKeys.length - 1] ?? formatLocalDateKey(endDate);

    const [products, currentBalances, dailyBalances, expenses, movementsFromStart] =
      await Promise.all([
        ProductModel.find({ status: 'active' }).lean(),
        StockBalanceModel.find().lean(),
        DailyBalanceModel.find({ date: { $gte: startKey, $lte: endKey } }).lean(),
        ExpenseModel.find({ createdAt: { $gte: startDate, $lte: endDate } }).lean(),
        StockMovementModel.find({ createdAt: { $gte: startDate } }).lean({ getters: true }),
      ]);

    const productMap = new Map(products.map((p) => [p._id.toString(), p]));

    const sellByDate = new Map<string, number>();
    for (const db of dailyBalances) {
      sellByDate.set(db.date, (sellByDate.get(db.date) ?? 0) + Number(db.totalSell ?? 0));
    }

    const stockInExpensesByDate = new Map<string, number>();
    const otherExpenseByDate = new Map<string, number>();
    for (const exp of expenses) {
      const key = formatLocalDateKey(new Date(exp.createdAt));
      const isAutoStockPurchase =
        typeof exp.referenceNo === 'string' && exp.referenceNo.startsWith('AUTO-STK-');
      if (isAutoStockPurchase) {
        stockInExpensesByDate.set(
          key,
          (stockInExpensesByDate.get(key) ?? 0) + Number(exp.amount ?? 0),
        );
      } else {
        otherExpenseByDate.set(key, (otherExpenseByDate.get(key) ?? 0) + Number(exp.amount ?? 0));
      }
    }

    const stockOutCostByDate = new Map<string, number>();
    const deltaAfterEnd = new Map<string, number>();
    const dayNetDelta = new Map<string, Map<string, number>>();

    for (const m of movementsFromStart) {
      const mDate = new Date(m.createdAt);
      const dayKey = formatLocalDateKey(mDate);
      const prodId = String(m.productId);
      const prod = productMap.get(prodId);
      const unitId = String(m.unitId ?? prod?.unitId ?? '');
      const puKey = `${prodId}::${unitId}`;
      const qty = fromDecimal(m.quantity);
      const price = Number(prod?.purchasePrice ?? 0);

      if (mDate <= endDate && COGS_MOVEMENT_TYPES.has(m.movementType)) {
        stockOutCostByDate.set(dayKey, (stockOutCostByDate.get(dayKey) ?? 0) + qty * price);
      }

      const signedDelta = IN_MOVEMENT_TYPES.has(m.movementType)
        ? qty
        : OUT_MOVEMENT_TYPES.has(m.movementType)
          ? -qty
          : 0;

      if (signedDelta !== 0) {
        if (mDate > endDate) {
          deltaAfterEnd.set(puKey, (deltaAfterEnd.get(puKey) ?? 0) + signedDelta);
        } else {
          if (!dayNetDelta.has(dayKey)) dayNetDelta.set(dayKey, new Map());
          const dMap = dayNetDelta.get(dayKey)!;
          dMap.set(puKey, (dMap.get(puKey) ?? 0) + signedDelta);
        }
      }
    }

    const currentQtyByProductUnit = new Map<string, number>();
    for (const bal of currentBalances) {
      const prodId = String(bal.productId);
      const prod = productMap.get(prodId);
      if (!prod) continue;
      currentQtyByProductUnit.set(`${prodId}::${String(prod.unitId)}`, fromDecimal(bal.quantity));
      for (const addBal of bal.additionalBalances ?? []) {
        const addUnitId = String(
          addBal.unitId && typeof addBal.unitId === 'object' && '_id' in addBal.unitId
            ? addBal.unitId._id
            : addBal.unitId,
        );
        currentQtyByProductUnit.set(`${prodId}::${addUnitId}`, fromDecimal(addBal.quantity));
      }
    }

    const runningQty = new Map<string, number>(currentQtyByProductUnit);
    for (const [puKey, afterDelta] of deltaAfterEnd.entries()) {
      runningQty.set(puKey, Math.max(0, (runningQty.get(puKey) ?? 0) - afterDelta));
    }

    const stockValueByDate = new Map<string, number>();
    for (let i = dateKeys.length - 1; i >= 0; i -= 1) {
      const dateKey = dateKeys[i];
      let stockValue = 0;
      for (const prod of products) {
        const prodId = prod._id.toString();
        const primaryQty = runningQty.get(`${prodId}::${String(prod.unitId)}`) ?? 0;
        let valueQty = primaryQty > 0 ? primaryQty : 0;
        if (valueQty <= 0) {
          for (const [puKey, qty] of runningQty.entries()) {
            if (puKey.startsWith(`${prodId}::`) && qty > 0) {
              valueQty = qty;
              break;
            }
          }
        }
        if (valueQty > 0) {
          stockValue += valueQty * Number(prod.purchasePrice ?? 0);
        }
      }
      stockValueByDate.set(dateKey, roundCurrency(stockValue));

      const dMap = dayNetDelta.get(dateKey);
      if (dMap) {
        for (const [puKey, dQty] of dMap.entries()) {
          runningQty.set(puKey, Math.max(0, (runningQty.get(puKey) ?? 0) - dQty));
        }
      }
    }

    const rows = dateKeys.map((dateKey) => {
      const income = roundCurrency(sellByDate.get(dateKey) ?? 0);
      const stockOutCost = roundCurrency(stockOutCostByDate.get(dateKey) ?? 0);
      const stockInExpenses = roundCurrency(stockInExpensesByDate.get(dateKey) ?? 0);
      const otherExpenses = roundCurrency(otherExpenseByDate.get(dateKey) ?? 0);
      const netIncome = roundCurrency(income - stockOutCost - otherExpenses);

      return {
        date: dateKey,
        label: parseDateKeyToLocalDate(dateKey).toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
        }),
        income,
        stockOutCost,
        stockInExpenses,
        otherExpenses,
        netIncome,
        stockValue: stockValueByDate.get(dateKey) ?? 0,
      };
    });

    const totals = rows.reduce(
      (acc, r) => ({
        totalIncome: roundCurrency(acc.totalIncome + r.income),
        totalStockOutCost: roundCurrency(acc.totalStockOutCost + r.stockOutCost),
        totalStockInExpenses: roundCurrency(acc.totalStockInExpenses + r.stockInExpenses),
        totalOtherExpenses: roundCurrency(acc.totalOtherExpenses + r.otherExpenses),
        totalNetIncome: roundCurrency(acc.totalNetIncome + r.netIncome),
        endingStockValue: rows.length > 0 ? rows[rows.length - 1].stockValue : 0,
      }),
      {
        totalIncome: 0,
        totalStockOutCost: 0,
        totalStockInExpenses: 0,
        totalOtherExpenses: 0,
        totalNetIncome: 0,
        endingStockValue: 0,
      },
    );

    respondReport(
      req,
      res,
      'income-net-income-stock-report',
      { summary: totals, rows },
      rows,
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
