import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpCircle,
  Boxes,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Coins,
  Layers,
  PackageX,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '@/components/common/StatusBadge';
import { api } from '@/lib/api';
import { ApiResponse, DashboardSummary, Product, StockMovement } from '@/types';

type DashboardExtendedSummary = DashboardSummary & {
  openingBalance?: number;
  totalSell?: number;
  totalExpense?: number;
  cashTaken?: number;
  closingBalance?: number;
  remainingCash?: number;
  balanceDate?: string | null;
  isTodayBalance?: boolean;
  dailyStatus?: 'open' | 'closed' | null;
  openedAt?: string | null;
  closedAt?: string | null;
};

export function DashboardPage() {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const { data: summary, isLoading } = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: async () =>
      (await api.get<ApiResponse<DashboardExtendedSummary>>('/dashboard/summary')).data.data,
  });

  const { data: lowStock = [] } = useQuery({
    queryKey: ['dashboard-low-stock'],
    queryFn: async () => (await api.get<ApiResponse<Product[]>>('/dashboard/low-stock')).data.data,
  });

  const { data: recentMovements = [] } = useQuery({
    queryKey: ['dashboard-recent-movements'],
    queryFn: async () =>
      (await api.get<ApiResponse<StockMovement[]>>('/dashboard/recent-movements')).data.data,
  });

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <span className="loading loading-spinner loading-lg text-teal-600" />
      </div>
    );
  }

  const totalPending =
    (summary?.pendingAdjustmentRequests ?? 0) + (summary?.pendingStockCounts ?? 0);

  const weekdayName = now.toLocaleDateString('en-US', { weekday: 'long' });
  const dayNumber = now.toLocaleDateString('en-US', { day: '2-digit' });
  const monthName = now.toLocaleDateString('en-US', { month: 'long' });
  const liveClockText = now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });

  const STOCK_IN_TYPES = ['opening_stock', 'purchase_in', 'stock_in', 'adjustment_in'];
  const recentStockIn = recentMovements
    .filter((m) => STOCK_IN_TYPES.includes(m.movementType))
    .slice(0, 5);
  const recentStockOut = recentMovements
    .filter((m) => !STOCK_IN_TYPES.includes(m.movementType))
    .slice(0, 5);

  const renderMiniMovementTable = (items: StockMovement[], emptyText: string) => {
    if (items.length === 0) {
      return (
        <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
            <Layers className="h-5 w-5" />
          </div>
          <p className="mt-2.5 text-sm font-bold text-slate-700">{emptyText}</p>
        </div>
      );
    }
    return (
      <div className="flex-1 overflow-x-auto">
        <table className="table w-full">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <th className="py-3 pl-5">Product</th>
              <th className="py-3">Type</th>
              <th className="py-3">Quantity</th>
              <th className="py-3 pr-5 text-right">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {items.map((m) => {
              const qty =
                typeof m.quantity === 'object' &&
                m.quantity !== null &&
                '$numberDecimal' in m.quantity
                  ? Number((m.quantity as { $numberDecimal: string }).$numberDecimal)
                  : m.quantity;
              const productName =
                m.productId && typeof m.productId === 'object'
                  ? m.productId.name
                  : (m.productId ?? 'Unknown');
              const unitSymbol =
                m.unitId && typeof m.unitId === 'object' ? m.unitId.symbol : '';
              return (
                <tr key={m._id} className="transition-colors hover:bg-slate-50/80">
                  <td className="py-2 pl-5 font-semibold text-slate-800">{productName}</td>
                  <td className="py-2">
                    <StatusBadge status={m.movementType} />
                  </td>
                  <td className="py-2 font-bold text-slate-800">
                    {qty}{' '}
                    <span className="font-mono text-[11px] text-slate-500">{unitSymbol}</span>
                  </td>
                  <td className="py-2 pr-5 text-right text-xs font-medium text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3 w-3 text-slate-400" />
                      {new Date(m.createdAt).toLocaleDateString()}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Page Header & Quick Navigation */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-600">
            Canteen Operations
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Dashboard Overview</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Real-time canteen inventory health, stock valuation, and daily movement activity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/purchases"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 shadow-sm transition-colors hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700"
          >
            New Purchase
          </Link>
          <Link
            to="/stock"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-teal-600 px-4 text-xs font-bold text-white shadow-sm transition-colors hover:bg-teal-700"
          >
            Stock & Movements
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Calendar + Daily Financial Summary (4 Columns) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/90 border-l-4 border-l-emerald-500 bg-white p-5 shadow-sm transition hover:shadow-md">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Calendar
            </p>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
              {liveClockText}
            </span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-800">
            {dayNumber} {monthName}
          </p>
          <p className="mt-1 text-xs font-medium text-emerald-600">{weekdayName}</p>
        </div>
        <div className="rounded-2xl border border-slate-200/90 border-l-4 border-l-slate-500 bg-white p-5 shadow-sm transition hover:shadow-md">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Opening Balance
            </p>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
              {summary?.balanceDate ? `As of ${summary.balanceDate}` : 'Start'}
            </span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-800">
            Tk {(summary?.openingBalance ?? 0).toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500">Starting cash / balance for today</p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 border-l-4 border-l-teal-500 bg-white p-5 shadow-sm transition hover:shadow-md">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Total Sell
            </p>
            <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-700">
              Sales
            </span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-teal-700">
            Tk {(summary?.totalSell ?? 0).toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500">Total sales revenue recorded today</p>
        </div>

        <div className="rounded-2xl border border-slate-200/90 border-l-4 border-l-emerald-500 bg-white p-5 shadow-sm transition hover:shadow-md">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Closing Balance
            </p>
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
              Net
            </span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-emerald-700">
            Tk {(summary?.closingBalance ?? 0).toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Opening + Total Sell − Expenses
            {typeof summary?.cashTaken === 'number' && summary.cashTaken > 0
              ? ` · Taken: Tk ${summary.cashTaken.toLocaleString()}`
              : ''}
          </p>
        </div>
      </div>

      {/* Primary KPI Cards (4 Columns) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Total Products */}
        <div className="rounded-2xl border border-slate-200/90 border-l-4 border-l-teal-500 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Total Products
              </p>
              <p className="mt-2 text-2xl font-extrabold text-slate-900">
                {summary?.totalProducts ?? 0}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
              <Boxes className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-xs font-medium text-slate-500">
            Total Units in Stock:{' '}
            <span className="font-bold text-slate-700">
              {(summary?.totalStockQuantity ?? 0).toLocaleString()}
            </span>
          </p>
        </div>

        {/* Inventory Value */}
        <div className="rounded-2xl border border-slate-200/90 border-l-4 border-l-emerald-500 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Inventory Value
              </p>
              <p className="mt-2 text-2xl font-extrabold text-emerald-700">
                Tk {(summary?.totalInventoryValue ?? 0).toLocaleString()}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Coins className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-xs font-medium text-slate-500">
            Calculated on purchase price
          </p>
        </div>

        {/* Low Stock Alerts */}
        <div className="rounded-2xl border border-slate-200/90 border-l-4 border-l-amber-500 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Low Stock Alerts
              </p>
              <p className="mt-2 text-2xl font-extrabold text-amber-600">
                {summary?.lowStockCount ?? 0}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <AlertTriangle className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-xs font-medium text-slate-500">
            Out of Stock:{' '}
            <span className="font-bold text-rose-600">{summary?.outOfStockCount ?? 0} items</span>
          </p>
        </div>

        {/* Pending Approvals */}
        <div className="rounded-2xl border border-slate-200/90 border-l-4 border-l-sky-500 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Pending Approvals
              </p>
              <p className="mt-2 text-2xl font-extrabold text-sky-700">{totalPending}</p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <ClipboardCheck className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-xs font-medium text-slate-500">
            Adj:{' '}
            <span className="font-bold text-slate-700">
              {summary?.pendingAdjustmentRequests ?? 0}
            </span>{' '}
            - Counts:{' '}
            <span className="font-bold text-slate-700">{summary?.pendingStockCounts ?? 0}</span>
          </p>
        </div>
      </div>

      {/* Today's Movement Activity Banner Cards (2 Columns - Equal Height) */}
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-2">
        <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 border-l-4 border-l-emerald-500 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <ArrowDownCircle className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-800">
                  Today&apos;s Stock-In ({summary?.todayStockIn ?? 0})
                </h2>
                <p className="text-[11px] text-slate-400">Recent 5 stock-in entries</p>
              </div>
            </div>
            <Link
              to="/stock"
              className="inline-flex items-center gap-1 text-xs font-bold text-teal-600 hover:text-teal-700"
            >
              View Stock
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {renderMiniMovementTable(recentStockIn, 'No stock-in movements yet.')}
        </div>

        <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 border-l-4 border-l-rose-500 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                <ArrowUpCircle className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-800">
                  Today&apos;s Stock-Out ({summary?.todayStockOut ?? 0})
                </h2>
                <p className="text-[11px] text-slate-400">Recent 5 stock-out entries</p>
              </div>
            </div>
            <Link
              to="/reports"
              className="inline-flex items-center gap-1 text-xs font-bold text-teal-600 hover:text-teal-700"
            >
              Reports
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {renderMiniMovementTable(recentStockOut, 'No stock-out movements yet.')}
        </div>
      </div>

      {/* Bottom Data Tables Grid (2 Columns - Equal Height) */}
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-2">
        {/* Low-Stock Products Table */}
        <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 border-l-4 border-l-amber-500 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <PackageX className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-800">Low-Stock Products</h2>
                <p className="text-[11px] text-slate-400">Items at or below minimum threshold</p>
              </div>
            </div>
            <Link
              to="/stock"
              className="inline-flex items-center gap-1 text-xs font-bold text-teal-600 hover:text-teal-700"
            >
              All Stock
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {lowStock.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center px-4 py-8 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <p className="mt-2.5 text-sm font-bold text-slate-700">All stock levels healthy</p>
              <p className="mt-0.5 text-xs text-slate-400">No low-stock items right now.</p>
            </div>
          ) : (
            <div className="max-h-[300px] flex-1 overflow-y-auto">
              <table className="table w-full">
                <thead className="sticky top-0 z-10 bg-slate-100">
                  <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 pl-5">SKU</th>
                    <th className="py-2.5">Product</th>
                    <th className="py-2.5">Available</th>
                    <th className="py-2.5 pr-5 text-right">Min Level</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {lowStock.map((p) => (
                    <tr key={p._id} className="transition-colors hover:bg-slate-50/80">
                      <td className="py-2 pl-5">
                        <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700">
                          {p.sku}
                        </span>
                      </td>
                      <td className="py-2 font-semibold text-slate-800">{p.name}</td>
                      <td className="py-2">
                        <span className="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-700">
                          {p.currentStock ?? 0}
                        </span>
                      </td>
                      <td className="py-2 pr-5 text-right font-semibold text-slate-500">
                        {p.minimumStock}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Recent Stock Movements Table */}
        <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 border-l-4 border-l-teal-500 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
                <ArrowLeftRight className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-800">Recent Stock Movements</h2>
                <p className="text-[11px] text-slate-400">Latest stock-in & stock-out ledger entries</p>
              </div>
            </div>
            <Link
              to="/stock"
              className="inline-flex items-center gap-1 text-xs font-bold text-teal-600 hover:text-teal-700"
            >
              Full Ledger
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {recentMovements.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center px-4 py-8 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                <Layers className="h-5 w-5" />
              </div>
              <p className="mt-2.5 text-sm font-bold text-slate-700">No recent movements</p>
              <p className="mt-0.5 text-xs text-slate-400">No stock movements recorded yet.</p>
            </div>
          ) : (
            <div className="max-h-[300px] flex-1 overflow-y-auto">
              <table className="table w-full">
                <thead className="sticky top-0 z-10 bg-slate-100">
                  <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 pl-5">Product</th>
                    <th className="py-2.5">Type</th>
                    <th className="py-2.5">Quantity</th>
                    <th className="py-2.5 pr-5 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {recentMovements.slice(0, 10).map((m) => {
                    const qty =
                      typeof m.quantity === 'object' &&
                        m.quantity !== null &&
                        '$numberDecimal' in m.quantity
                        ? Number((m.quantity as { $numberDecimal: string }).$numberDecimal)
                        : m.quantity;
                    const productName =
                      m.productId && typeof m.productId === 'object'
                        ? m.productId.name
                        : (m.productId ?? 'Unknown');
                    const unitSymbol =
                      m.unitId && typeof m.unitId === 'object' ? m.unitId.symbol : '';
                    return (
                      <tr key={m._id} className="transition-colors hover:bg-slate-50/80">
                        <td className="py-2 pl-5 font-semibold text-slate-800">{productName}</td>
                        <td className="py-2">
                          <StatusBadge status={m.movementType} />
                        </td>
                        <td className="py-2 font-bold text-slate-800">
                          {qty}{' '}
                          <span className="font-mono text-[11px] text-slate-500">{unitSymbol}</span>
                        </td>
                        <td className="py-2 pr-5 text-right text-xs font-medium text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3 w-3 text-slate-400" />
                            {new Date(m.createdAt).toLocaleDateString()}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}