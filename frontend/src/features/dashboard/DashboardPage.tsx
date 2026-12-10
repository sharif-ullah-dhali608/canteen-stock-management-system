import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpCircle,
  BarChart3,
  Boxes,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Coins,
  Layers,
  PackageX,
  TrendingUp,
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

interface DailyIncomePoint {
  date: string; // YYYY-MM-DD
  label: string; // e.g. 11 Dec
  income: number;
  netIncome: number;
  stockOutCost?: number;
  otherExpenses?: number;
  stockValue: number;
}

function formatLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatShortLabel(date: Date): string {
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
}

export function DashboardPage() {
  const [now, setNow] = useState<Date>(() => new Date());
  const [rangeDays, setRangeDays] = useState<7 | 14 | 30>(7);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [hoveredStockIndex, setHoveredStockIndex] = useState<number | null>(null);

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

  const { data: dailyIncomeApi } = useQuery({
    queryKey: ['dashboard-daily-income', rangeDays],
    queryFn: async () => {
      try {
        const res = await api.get<ApiResponse<DailyIncomePoint[]>>(
          `/dashboard/daily-income?days=${rangeDays}`,
        );
        return res.data.data ?? [];
      } catch {
        return [];
      }
    },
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

  const chartData = useMemo<DailyIncomePoint[]>(() => {
    const todayKey = formatLocalDateKey(new Date());
    const todaySell = Number(summary?.totalSell ?? 0);
    const currentInvVal = Number(summary?.totalInventoryValue ?? 0);

    const apiMap = new Map<string, DailyIncomePoint>();
    if (Array.isArray(dailyIncomeApi)) {
      for (const item of dailyIncomeApi) {
        if (item?.date) {
          apiMap.set(item.date, item);
        }
      }
    }

    const points: DailyIncomePoint[] = [];
    for (let i = rangeDays - 1; i >= 0; i--) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const key = formatLocalDateKey(d);
      const matched = apiMap.get(key);

      let income = matched ? Number(matched.income ?? 0) : 0;
      if (!matched && key === todayKey) {
        income = todaySell;
      }

      const netIncome = matched ? Number(matched.netIncome ?? income) : income;
      const stockValue = matched
        ? Number(matched.stockValue ?? 0)
        : key === todayKey
          ? currentInvVal
          : 0;

      points.push({
        date: key,
        label: formatShortLabel(d),
        income: Number(Math.max(0, income).toFixed(2)),
        netIncome: Number(netIncome.toFixed(2)),
        stockOutCost: matched ? Number(matched.stockOutCost ?? 0) : 0,
        otherExpenses: matched ? Number(matched.otherExpenses ?? 0) : 0,
        stockValue: Number(Math.max(0, stockValue).toFixed(2)),
      });
    }
    return points;
  }, [dailyIncomeApi, rangeDays, summary?.totalSell, summary?.totalInventoryValue]);

  const maxIncomeOrNet = useMemo(() => {
    const highest = Math.max(
      ...chartData.flatMap((p) => [p.income, Math.abs(p.netIncome)]),
      0,
    );
    return highest > 0 ? highest * 1.15 : 1000;
  }, [chartData]);

  const maxStockValue = useMemo(() => {
    const highest = Math.max(...chartData.map((p) => p.stockValue), 0);
    return highest > 0 ? highest * 1.15 : 1000;
  }, [chartData]);

  const totalPeriodIncome = useMemo(
    () => chartData.reduce((acc, item) => acc + item.income, 0),
    [chartData],
  );

  const totalPeriodNetIncome = useMemo(
    () => chartData.reduce((acc, item) => acc + item.netIncome, 0),
    [chartData],
  );

  const avgDailyIncome = useMemo(
    () => (chartData.length > 0 ? totalPeriodIncome / chartData.length : 0),
    [chartData.length, totalPeriodIncome],
  );

  const avgDailyNetIncome = useMemo(
    () => (chartData.length > 0 ? totalPeriodNetIncome / chartData.length : 0),
    [chartData.length, totalPeriodNetIncome],
  );

  const latestStockValue = useMemo(
    () => (chartData.length > 0 ? chartData[chartData.length - 1].stockValue : 0),
    [chartData],
  );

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

  const activePoint = hoveredIndex !== null ? chartData[hoveredIndex] : null;
  const activeStockPoint = hoveredStockIndex !== null ? chartData[hoveredStockIndex] : null;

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

      {/* Day-wise Trends (2 Columns) */}
      <div className="grid grid-cols-1 items-stretch gap-6 xl:grid-cols-2">
        {/* Column 1: Day-wise Income & Net Income Trend */}
        <div className="flex flex-col rounded-2xl border border-slate-200/90 border-l-4 border-l-teal-500 bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
                <BarChart3 className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <h2 className="text-sm font-bold text-slate-800">
                    Day-wise Income &amp; Net Income
                  </h2>
                  <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-700">
                    Income
                  </span>
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                    Net
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  {activePoint ? (
                    <>
                      <span className="font-semibold text-slate-700">{activePoint.date}</span> ·
                      Inc:{' '}
                      <span className="font-bold text-teal-700">
                        Tk {activePoint.income.toLocaleString()}
                      </span>{' '}
                      · Net:{' '}
                      <span
                        className={`font-bold ${activePoint.netIncome >= 0 ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                      >
                        Tk {activePoint.netIncome.toLocaleString()}
                      </span>
                    </>
                  ) : (
                    <>
                      Inc:{' '}
                      <span className="font-semibold text-teal-700">
                        Tk {totalPeriodIncome.toLocaleString()}
                      </span>{' '}
                      | Net:{' '}
                      <span
                        className={`font-semibold ${totalPeriodNetIncome >= 0 ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                      >
                        Tk {totalPeriodNetIncome.toLocaleString()}
                      </span>
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="inline-flex shrink-0 rounded-xl border border-slate-200 bg-slate-50 p-1">
              {([7, 14, 30] as const).map((days) => {
                const active = rangeDays === days;
                return (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setRangeDays(days)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${active
                        ? 'bg-teal-600 text-white shadow-xs'
                        : 'text-slate-600 hover:bg-white hover:text-slate-900'
                      }`}
                  >
                    {days}D
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex-1 px-5 py-5">
            <div className="relative flex h-52 items-end gap-1.5 pt-6 sm:gap-2">
              <div className="pointer-events-none absolute inset-x-0 top-6 bottom-7 flex flex-col justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-14 shrink-0 text-right font-mono text-[10px] text-slate-400">
                    Tk {Math.round(maxIncomeOrNet).toLocaleString()}
                  </span>
                  <div className="h-px flex-1 border-t border-dashed border-slate-200/80" />
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-14 shrink-0 text-right font-mono text-[10px] text-slate-400">
                    Tk {Math.round(maxIncomeOrNet / 2).toLocaleString()}
                  </span>
                  <div className="h-px flex-1 border-t border-dashed border-slate-200/80" />
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-14 shrink-0 text-right font-mono text-[10px] text-slate-400">
                    Tk 0
                  </span>
                  <div className="h-px flex-1 border-t border-slate-200" />
                </div>
              </div>

              <div className="relative z-10 ml-16 flex h-full flex-1 items-end justify-between gap-1">
                {chartData.map((point, idx) => {
                  const incPct =
                    maxIncomeOrNet > 0
                      ? Math.min(100, Math.max(2, (point.income / maxIncomeOrNet) * 100))
                      : 2;
                  const netPositive = Math.max(0, point.netIncome);
                  const netPct =
                    maxIncomeOrNet > 0
                      ? Math.min(100, Math.max(2, (netPositive / maxIncomeOrNet) * 100))
                      : 2;
                  const isHovered = hoveredIndex === idx;
                  const isNearRight = idx >= chartData.length - 2;
                  const isNearLeft = idx <= 1;
                  const showLabel =
                    rangeDays <= 7 ||
                    idx % Math.ceil(rangeDays / 7) === 0 ||
                    idx === chartData.length - 1;

                  return (
                    <div
                      key={point.date}
                      onMouseEnter={() => setHoveredIndex(idx)}
                      onMouseLeave={() => setHoveredIndex(null)}
                      className="group relative flex h-full flex-1 flex-col items-center justify-end"
                    >
                      {isHovered && (
                        <div
                          className={`pointer-events-none absolute -top-10 z-30 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] font-bold text-white shadow-md ${isNearRight
                              ? 'right-0'
                              : isNearLeft
                                ? 'left-0'
                                : 'left-1/2 -translate-x-1/2'
                            }`}
                        >
                          {point.label} · Inc: Tk {point.income.toLocaleString()} · Net: Tk{' '}
                          {point.netIncome.toLocaleString()}
                        </div>
                      )}

                      <div className="flex w-full flex-1 items-end justify-center gap-0.5 pb-7">
                        <div
                          style={{ height: `${point.income > 0 ? incPct : 2}%` }}
                          className={`w-1/2 max-w-[14px] rounded-t-md transition-all duration-200 ${point.income > 0
                              ? isHovered
                                ? 'bg-teal-700'
                                : 'bg-teal-400/90'
                              : 'bg-slate-100'
                            }`}
                        />
                        <div
                          style={{ height: `${netPositive > 0 ? netPct : 2}%` }}
                          className={`w-1/2 max-w-[14px] rounded-t-md transition-all duration-200 ${point.netIncome > 0
                              ? isHovered
                                ? 'bg-emerald-700'
                                : 'bg-emerald-500'
                              : point.netIncome < 0
                                ? 'bg-rose-400'
                                : 'bg-slate-100'
                            }`}
                        />
                      </div>

                      <span
                        className={`absolute bottom-0 text-[10px] font-semibold transition ${isHovered ? 'text-teal-700' : 'text-slate-400'
                          } ${showLabel ? 'opacity-100' : 'opacity-0'}`}
                      >
                        {showLabel ? point.label : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Column 2: Day-wise Stock Value */}
        <div className="flex flex-col rounded-2xl border border-slate-200/90 border-l-4 border-l-emerald-500 bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <Coins className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-800">Day-wise Stock Value</h2>
                <p className="text-xs text-slate-500">
                  {activeStockPoint ? (
                    <>
                      <span className="font-semibold text-slate-700">{activeStockPoint.date}</span>{' '}
                      · Stock Value:{' '}
                      <span className="font-bold text-emerald-700">
                        Tk {activeStockPoint.stockValue.toLocaleString()}
                      </span>
                    </>
                  ) : (
                    `End-of-day inventory valuation (${rangeDays} days)`
                  )}
                </p>
              </div>
            </div>

            <div className="shrink-0 rounded-xl border border-emerald-200/80 bg-emerald-50/50 px-3 py-1 text-right">
              <p className="text-[9px] font-bold uppercase tracking-wider text-emerald-700">
                Latest Value
              </p>
              <p className="text-xs font-extrabold text-emerald-800">
                Tk {latestStockValue.toLocaleString()}
              </p>
            </div>
          </div>

          <div className="flex-1 px-5 py-5">
            <div className="relative flex h-52 items-end gap-1.5 pt-6 sm:gap-2">
              <div className="pointer-events-none absolute inset-x-0 top-6 bottom-7 flex flex-col justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-14 shrink-0 text-right font-mono text-[10px] text-slate-400">
                    Tk {Math.round(maxStockValue).toLocaleString()}
                  </span>
                  <div className="h-px flex-1 border-t border-dashed border-slate-200/80" />
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-14 shrink-0 text-right font-mono text-[10px] text-slate-400">
                    Tk {Math.round(maxStockValue / 2).toLocaleString()}
                  </span>
                  <div className="h-px flex-1 border-t border-dashed border-slate-200/80" />
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-14 shrink-0 text-right font-mono text-[10px] text-slate-400">
                    Tk 0
                  </span>
                  <div className="h-px flex-1 border-t border-slate-200" />
                </div>
              </div>

              <div className="relative z-10 ml-16 flex h-full flex-1 items-end justify-between gap-1">
                {chartData.map((point, idx) => {
                  const pct =
                    maxStockValue > 0
                      ? Math.min(100, Math.max(2, (point.stockValue / maxStockValue) * 100))
                      : 2;
                  const isHovered = hoveredStockIndex === idx;
                  const isNearRight = idx >= chartData.length - 2;
                  const isNearLeft = idx <= 1;
                  const showLabel =
                    rangeDays <= 7 ||
                    idx % Math.ceil(rangeDays / 7) === 0 ||
                    idx === chartData.length - 1;

                  return (
                    <div
                      key={point.date}
                      onMouseEnter={() => setHoveredStockIndex(idx)}
                      onMouseLeave={() => setHoveredStockIndex(null)}
                      className="group relative flex h-full flex-1 flex-col items-center justify-end"
                    >
                      {isHovered && (
                        <div
                          className={`pointer-events-none absolute -top-9 z-30 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] font-bold text-white shadow-md ${isNearRight
                              ? 'right-0'
                              : isNearLeft
                                ? 'left-0'
                                : 'left-1/2 -translate-x-1/2'
                            }`}
                        >
                          {point.label}: Tk {point.stockValue.toLocaleString()}
                        </div>
                      )}

                      <div className="flex w-full flex-1 items-end justify-center pb-7">
                        <div
                          style={{ height: `${point.stockValue > 0 ? pct : 2}%` }}
                          className={`w-full max-w-[26px] rounded-t-lg transition-all duration-200 ${point.stockValue > 0
                              ? isHovered
                                ? 'bg-emerald-700'
                                : 'bg-gradient-to-t from-emerald-600 to-emerald-400'
                              : 'bg-slate-100'
                            }`}
                        />
                      </div>

                      <span
                        className={`absolute bottom-0 text-[10px] font-semibold transition ${isHovered ? 'text-emerald-700' : 'text-slate-400'
                          } ${showLabel ? 'opacity-100' : 'opacity-0'}`}
                      >
                        {showLabel ? point.label : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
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

        <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 border-l-4 border-l-teal-500 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
                <ArrowLeftRight className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-800">Recent Stock Movements</h2>
                <p className="text-[11px] text-slate-400">Latest stock-in &amp; stock-out ledger entries</p>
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