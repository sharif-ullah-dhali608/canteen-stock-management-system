import { Request, Response, Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { sendSuccess } from '../../utils/apiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import { fromDecimal, roundCurrency, roundQuantity } from '../../utils/decimal';
import { StockAdjustmentModel } from '../adjustments/stockAdjustment.model';
import { DailyBalanceModel } from '../daily-balances/dailyBalance.model';
import { ExpenseModel } from '../expenses/expense.model';
import { ProductModel } from '../products/product.model';
import { PurchaseModel } from '../purchases/purchase.model';
import { StockCountModel } from '../stock-counts/stockCount.model';
import * as stockService from '../stock/stock.service';
import { StockBalanceModel } from '../stock/stockBalance.model';
import { StockMovementModel } from '../stock/stockMovement.model';

const router = Router();
router.use(authenticate);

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

router.get(
  '/summary',
  asyncHandler(async (_req: Request, res: Response) => {
    const now = new Date();
    const todayKey = formatLocalDateKey(now);

    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);

    const endOfToday = new Date(now);
    endOfToday.setHours(23, 59, 59, 999);

    const [
      products,
      balances,
      todayMovements,
      pendingAdjustments,
      pendingCounts,
      exactTodayBalance,
      latestBalance,
      todayExpenses,
    ] = await Promise.all([
      ProductModel.find({ status: 'active' }).lean(),
      StockBalanceModel.find().lean(),
      StockMovementModel.find({ createdAt: { $gte: startOfToday } }).lean({ getters: true }),
      StockAdjustmentModel.countDocuments({ status: 'pending' }),
      StockCountModel.countDocuments({ status: 'submitted' }),
      DailyBalanceModel.findOne({ date: todayKey }).lean(),
      DailyBalanceModel.findOne().sort({ date: -1, createdAt: -1 }).lean(),
      ExpenseModel.find({
        createdAt: { $gte: startOfToday, $lte: endOfToday },
      }).lean(),
    ]);

    const activeDailyBalance = exactTodayBalance ?? latestBalance;

    const balanceMap = new Map(
      balances.map((balance) => [
        balance.productId.toString(),
        {
          defaultQuantity: fromDecimal(balance.quantity),
          totalQuantity:
            fromDecimal(balance.quantity) +
            (balance.additionalBalances ?? []).reduce(
              (total, entry) => total + fromDecimal(entry.quantity),
              0,
            ),
          hasStock:
            fromDecimal(balance.quantity) > 0 ||
            (balance.additionalBalances ?? []).some((entry) => fromDecimal(entry.quantity) > 0),
        },
      ]),
    );

    let totalStockQuantity = 0;
    let totalInventoryValue = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;

    for (const p of products) {
      const balance = balanceMap.get(p._id.toString());
      const defaultQuantity = balance?.defaultQuantity ?? 0;
      const firstAdditional =
        balances
          .find((b) => b.productId.toString() === p._id.toString())
          ?.additionalBalances?.map((e) => fromDecimal(e.quantity))
          .find((q) => q > 0) ?? 0;
      const valueQty = defaultQuantity > 0 ? defaultQuantity : firstAdditional;
      totalStockQuantity += balance?.totalQuantity ?? 0;
      totalInventoryValue += valueQty * p.purchasePrice;
      if (!balance?.hasStock) outOfStockCount++;
      else if (defaultQuantity > 0 && defaultQuantity <= p.minimumStock) lowStockCount++;
    }

    let todayStockIn = 0;
    let todayStockOut = 0;
    for (const m of todayMovements) {
      const qty = fromDecimal(m.quantity);
      if (IN_MOVEMENT_TYPES.has(m.movementType)) {
        todayStockIn += qty;
      } else {
        todayStockOut += qty;
      }
    }

    const openingBalance = Number(activeDailyBalance?.openingBalance ?? 0);
    const totalSell = Number(activeDailyBalance?.totalSell ?? 0);
    const cashTaken = Number(activeDailyBalance?.cashTaken ?? 0);
    const remainingCash = Number(activeDailyBalance?.remainingCash ?? 0);
    const totalExpense = todayExpenses.reduce(
      (sum, item) => sum + Number(item.amount ?? 0),
      0,
    );

    const closingBalance =
      activeDailyBalance?.closingBalance !== undefined && activeDailyBalance?.closingBalance !== null
        ? Number(activeDailyBalance.closingBalance)
        : openingBalance + totalSell - totalExpense;

    sendSuccess(
      res,
      {
        totalProducts: products.length,
        totalStockQuantity: roundQuantity(totalStockQuantity),
        totalInventoryValue: roundCurrency(totalInventoryValue),
        lowStockCount,
        outOfStockCount,
        todayStockIn: roundQuantity(todayStockIn),
        todayStockOut: roundQuantity(todayStockOut),
        pendingAdjustmentRequests: pendingAdjustments,
        pendingStockCounts: pendingCounts,
        openingBalance: roundCurrency(openingBalance),
        totalSell: roundCurrency(totalSell),
        totalExpense: roundCurrency(totalExpense),
        cashTaken: roundCurrency(cashTaken),
        closingBalance: roundCurrency(closingBalance),
        remainingCash: roundCurrency(remainingCash),
        balanceDate: activeDailyBalance?.date ?? null,
        isTodayBalance: Boolean(exactTodayBalance),
        dailyStatus: activeDailyBalance?.status ?? null,
        openedAt: activeDailyBalance?.createdAt ?? null,
        closedAt:
          activeDailyBalance?.status === 'closed' ? activeDailyBalance.updatedAt : null,
      },
      'Dashboard summary fetched successfully',
    );
  }),
);

router.get(
  '/daily-income',
  asyncHandler(async (req: Request, res: Response) => {
    const rawDays = Number(req.query.days ?? 7);
    const days = rawDays === 14 || rawDays === 30 ? rawDays : 7;

    const now = new Date();
    const startDate = new Date(now);
    startDate.setDate(now.getDate() - (days - 1));
    startDate.setHours(0, 0, 0, 0);

    const dateKeys: string[] = [];
    for (let i = 0; i < days; i++) {
      const cursor = new Date(startDate);
      cursor.setDate(startDate.getDate() + i);
      dateKeys.push(formatLocalDateKey(cursor));
    }

    const startKey = dateKeys[0];
    const endKey = dateKeys[dateKeys.length - 1];

    const [products, currentBalances, dailyBalances, expenses, movementsAfterStart] =
      await Promise.all([
        ProductModel.find({ status: { $ne: 'archived' } }).lean(),
        StockBalanceModel.find().lean(),
        DailyBalanceModel.find({ date: { $gte: startKey, $lte: endKey } }).lean(),
        ExpenseModel.find({ createdAt: { $gte: startDate } }).lean(),
        StockMovementModel.find({ createdAt: { $gte: startDate } }).lean({ getters: true }),
      ]);

    const productMap = new Map(products.map((p) => [p._id.toString(), p]));

    const sellByDate = new Map<string, number>();
    for (const db of dailyBalances) {
      const currentSell = sellByDate.get(db.date) ?? 0;
      sellByDate.set(db.date, currentSell + Number(db.totalSell ?? 0));
    }

    const otherExpenseByDate = new Map<string, number>();
    for (const exp of expenses) {
      const key = formatLocalDateKey(new Date(exp.createdAt));
      const expRecord = exp as { referenceType?: string; source?: string };
      const isAutoStockPurchase =
        expRecord.referenceType === 'auto_stock_purchase' ||
        expRecord.source === 'auto_stock_purchase';
      if (isAutoStockPurchase) continue;
      otherExpenseByDate.set(key, (otherExpenseByDate.get(key) ?? 0) + Number(exp.amount ?? 0));
    }

    const stockOutCostByDate = new Map<string, number>();
    // Track net movement delta per product+unit from startDate onward so we can replay backwards to end-of-day stock
    const deltaByProductUnit = new Map<string, number>();

    for (const m of movementsAfterStart) {
      const prodId = String(m.productId);
      const unitId = String(m.unitId);
      const key = `${prodId}::${unitId}`;
      const qty = fromDecimal(m.quantity);
      const prod = productMap.get(prodId);
      const price = Number(prod?.purchasePrice ?? 0);
      const dayKey = formatLocalDateKey(new Date(m.createdAt));

      if (COGS_MOVEMENT_TYPES.has(m.movementType)) {
        stockOutCostByDate.set(dayKey, (stockOutCostByDate.get(dayKey) ?? 0) + qty * price);
      }

      if (IN_MOVEMENT_TYPES.has(m.movementType)) {
        deltaByProductUnit.set(key, (deltaByProductUnit.get(key) ?? 0) + qty);
      } else if (OUT_MOVEMENT_TYPES.has(m.movementType)) {
        deltaByProductUnit.set(key, (deltaByProductUnit.get(key) ?? 0) - qty);
      }
    }

    // Current stock map per `${productId}::${unitId}`
    const currentQtyByProductUnit = new Map<string, number>();
    for (const bal of currentBalances) {
      const prodId = String(bal.productId);
      const prod = productMap.get(prodId);
      if (!prod) continue;
      const primaryUnitId = String(prod.unitId);
      currentQtyByProductUnit.set(`${prodId}::${primaryUnitId}`, fromDecimal(bal.quantity));

      for (const addBal of bal.additionalBalances ?? []) {
        const addUnitId = String(
          addBal.unitId && typeof addBal.unitId === 'object' && '_id' in addBal.unitId
            ? addBal.unitId._id
            : addBal.unitId,
        );
        currentQtyByProductUnit.set(`${prodId}::${addUnitId}`, fromDecimal(addBal.quantity));
      }
    }

    // Stock at the exact start of `startDate` (before movementsAfterStart)
    const openingQtyByProductUnit = new Map<string, number>();
    const allProductUnitKeys = new Set<string>([
      ...currentQtyByProductUnit.keys(),
      ...deltaByProductUnit.keys(),
    ]);
    for (const k of allProductUnitKeys) {
      const curr = currentQtyByProductUnit.get(k) ?? 0;
      const delta = deltaByProductUnit.get(k) ?? 0;
      openingQtyByProductUnit.set(k, Math.max(0, curr - delta));
    }

    // Group movements per dayKey -> `${productId}::${unitId}` delta
    const dayNetDelta = new Map<string, Map<string, number>>();
    for (const m of movementsAfterStart) {
      const dayKey = formatLocalDateKey(new Date(m.createdAt));
      if (!dayNetDelta.has(dayKey)) dayNetDelta.set(dayKey, new Map());
      const dayMap = dayNetDelta.get(dayKey)!;
      const key = `${String(m.productId)}::${String(m.unitId)}`;
      const qty = fromDecimal(m.quantity);
      if (IN_MOVEMENT_TYPES.has(m.movementType)) {
        dayMap.set(key, (dayMap.get(key) ?? 0) + qty);
      } else if (OUT_MOVEMENT_TYPES.has(m.movementType)) {
        dayMap.set(key, (dayMap.get(key) ?? 0) - qty);
      }
    }

    const runningQtyByProductUnit = new Map<string, number>(openingQtyByProductUnit);

    const series = dateKeys.map((dateKey) => {
      const dayDeltaMap = dayNetDelta.get(dateKey);
      if (dayDeltaMap) {
        for (const [k, dQty] of dayDeltaMap.entries()) {
          const nextQty = Math.max(0, (runningQtyByProductUnit.get(k) ?? 0) + dQty);
          runningQtyByProductUnit.set(k, nextQty);
        }
      }

      let stockValue = 0;
      for (const [k, qty] of runningQtyByProductUnit.entries()) {
        if (qty <= 0) continue;
        const [prodId, unitId] = k.split('::');
        const prod = productMap.get(prodId);
        if (!prod) continue;
        const isPrimary = String(prod.unitId) === unitId;
        const unitPrice = isPrimary ? Number(prod.purchasePrice ?? 0) : 0;
        stockValue += qty * unitPrice;
      }

      const income = roundCurrency(sellByDate.get(dateKey) ?? 0);
      const stockOutCost = roundCurrency(stockOutCostByDate.get(dateKey) ?? 0);
      const otherExpenses = roundCurrency(otherExpenseByDate.get(dateKey) ?? 0);
      const netIncome = roundCurrency(income - stockOutCost - otherExpenses);

      return {
        date: dateKey,
        label: parseDateKeyToLocalDate(dateKey).toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
        }),
        income,
        netIncome,
        stockOutCost,
        otherExpenses,
        stockValue: roundCurrency(stockValue),
      };
    });

    sendSuccess(res, series, 'Daily income, net income, and stock value fetched');
  }),
);

router.get(
  '/low-stock',
  asyncHandler(async (_req: Request, res: Response) => {
    const items = await stockService.listLowStockProducts();
    sendSuccess(res, items, 'Low-stock products fetched');
  }),
);

router.get(
  '/recent-movements',
  asyncHandler(async (_req: Request, res: Response) => {
    const movements = await StockMovementModel.find()
      .populate('productId', 'sku name')
      .populate('unitId', 'symbol')
      .populate('createdBy', 'fullName')
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();
    const formatted = movements.map((m) => ({
      ...m,
      quantity: fromDecimal(m.quantity),
    }));
    sendSuccess(res, formatted, 'Recent movements fetched');
  }),
);

router.get(
  '/recent-purchases',
  asyncHandler(async (_req: Request, res: Response) => {
    const purchases = await PurchaseModel.find()
      .populate('supplierId', 'name')
      .populate('createdBy', 'fullName')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean({ getters: true });
    sendSuccess(res, purchases, 'Recent purchases fetched');
  }),
);

router.get(
  '/pending-approvals',
  asyncHandler(async (_req: Request, res: Response) => {
    const [adjustments, stockCounts] = await Promise.all([
      StockAdjustmentModel.find({ status: 'pending' })
        .populate('productId', 'sku name')
        .populate('requestedBy', 'fullName')
        .sort({ createdAt: -1 })
        .limit(10)
        .lean({ getters: true }),
      StockCountModel.find({ status: 'submitted' })
        .populate('createdBy', 'fullName')
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
    ]);

    sendSuccess(res, { adjustments, stockCounts }, 'Pending approvals fetched');
  }),
);

export default router;
