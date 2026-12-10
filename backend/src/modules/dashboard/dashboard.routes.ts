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
      if (['opening_stock', 'purchase_in', 'stock_in', 'adjustment_in'].includes(m.movementType)) {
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