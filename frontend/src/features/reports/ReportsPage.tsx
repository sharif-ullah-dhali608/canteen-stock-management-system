import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Calendar,
  Clock,
  Coins,
  Download,
  FileBarChart2,
  FileSpreadsheet,
  Filter,
  Layers,
  Package,
  Printer,
  RotateCcw,
  ShoppingCart,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { api } from '@/lib/api';

const REPORT_TYPES = [
  { key: 'income-summary', label: 'Income & Net Income', icon: TrendingUp },
  { key: 'current-stock', label: 'Current Stock', icon: Package },
  { key: 'inventory-valuation', label: 'Inventory Valuation', icon: Coins },
  { key: 'stock-in', label: 'Stock-In History', icon: ArrowDownLeft },
  { key: 'stock-out', label: 'Stock-Out History', icon: ArrowUpRight },
  { key: 'damaged-stock', label: 'Damaged Stock', icon: AlertTriangle },
  { key: 'expired-stock', label: 'Expired Stock', icon: Clock },
  { key: 'purchases', label: 'Purchase History', icon: ShoppingCart },
  { key: 'adjustments', label: 'Adjustment History', icon: SlidersHorizontal },
  { key: 'movements', label: 'All Stock Movements', icon: ArrowLeftRight },
];

function formatColumnHeader(key: string) {
  if (key === 'unitId') return 'Unit';
  if (key === 'categoryId') return 'Category';
  if (key === 'supplierId') return 'Supplier';
  if (key === 'userId' || key === 'createdBy') return 'User';
  if (key === 'stockOutCost') return 'Stock-Out Cost (COGS)';
  if (key === 'stockInExpenses') return 'Stock-In Expenses';
  if (key === 'otherExpenses') return 'Other Expenses';
  if (key === 'netIncome') return 'Net Income';
  if (key === 'stockValue') return 'Stock Value';
  return key
    .replace(/([A-Z])/g, ' $1')
    .replace(/[_-]/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
    .trim();
}

export function ReportsPage() {
  const [reportType, setReportType] = useState('income-summary');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isExporting, setIsExporting] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['report', reportType, startDate, endDate],
    queryFn: async () =>
      (
        await api.get(`/reports/${reportType}`, {
          params: {
            startDate: startDate || undefined,
            endDate: endDate || undefined,
          },
        })
      ).data.data,
  });

  const downloadCsv = async () => {
    try {
      setIsExporting(true);
      const res = await api.get(`/reports/${reportType}`, {
        params: {
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          format: 'csv',
        },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${reportType}-report.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setIsExporting(false);
    }
  };

  const rows: Record<string, unknown>[] = Array.isArray(data)
    ? data
    : Array.isArray(data?.rows)
      ? data.rows
      : Array.isArray(data?.items)
        ? data.items
        : [];

  const columns = useMemo(() => {
    if (rows.length === 0) return [];
    const hiddenKeys = new Set(['_id', 'productId', '__v', 'label']);
    return Object.keys(rows[0])
      .filter((k) => !hiddenKeys.has(k))
      .slice(0, 8);
  }, [rows]);

  const activeReportInfo =
    REPORT_TYPES.find((r) => r.key === reportType) ?? REPORT_TYPES[0];
  const ActiveIcon = activeReportInfo.icon;
  const incomeSummary =
    reportType === 'income-summary' && data && !Array.isArray(data) ? data.summary : null;

  return (
    <div className="space-y-6">
      {/* Page Header & Action Buttons */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-600">
            Analytics &amp; Exports
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Inventory Reports</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Analyze stock levels, movements, purchases, net income, and inventory valuation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 no-print">
          <button
            type="button"
            onClick={downloadCsv}
            disabled={isExporting || isLoading}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition-colors hover:border-teal-300 hover:bg-teal-50/50 hover:text-teal-700 disabled:opacity-50"
          >
            <Download className="h-4 w-4 text-teal-600" />
            {isExporting ? 'Exporting...' : 'Export CSV'}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-teal-600 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-700"
          >
            <Printer className="h-4 w-4" />
            Print / PDF
          </button>
        </div>
      </div>

      {/* Report Type Selector & Date Filter Card */}
      <div className="rounded-2xl border border-slate-200/90 border-l-4 border-l-teal-500 bg-white p-5 shadow-sm no-print">
        {/* Quick Report Type Pills */}
        <div className="mb-5">
          <div className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500">
            <FileBarChart2 className="h-3.5 w-3.5 text-teal-600" />
            <span>Select Report Category</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {REPORT_TYPES.map((r) => {
              const Icon = r.icon;
              const isSelected = reportType === r.key;
              return (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => setReportType(r.key)}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all ${isSelected
                      ? 'border-teal-600 bg-teal-600 text-white shadow-sm shadow-teal-900/15'
                      : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:border-teal-200 hover:bg-teal-50/50 hover:text-teal-700'
                    }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 ${isSelected ? 'text-white' : 'text-slate-400'}`}
                  />
                  {r.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Date Range Filters */}
        <div className="flex flex-wrap items-end gap-4 border-t border-slate-100 pt-4">
          <div className="w-full sm:w-48">
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              Start Date
            </label>
            <input
              type="date"
              className="input input-bordered input-sm h-10 w-full rounded-xl text-sm focus:border-teal-500 focus:outline-none"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>

          <div className="w-full sm:w-48">
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              End Date
            </label>
            <input
              type="date"
              className="input input-bordered input-sm h-10 w-full rounded-xl text-sm focus:border-teal-500 focus:outline-none"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>

          {(startDate || endDate) && (
            <button
              type="button"
              onClick={() => {
                setStartDate('');
                setEndDate('');
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Dates
            </button>
          )}
        </div>
      </div>

      {/* Income, Net Income & Stock Value Summary Cards */}
      {incomeSummary && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="flex items-center gap-4 rounded-2xl border border-teal-200/80 bg-white p-5 shadow-sm">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-600">
              <TrendingUp className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                Total Income
              </p>
              <p className="mt-0.5 text-2xl font-extrabold text-teal-700">
                Tk {Number(incomeSummary.totalIncome ?? 0).toLocaleString()}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 rounded-2xl border border-amber-200/80 bg-white p-5 shadow-sm">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
              <ArrowUpRight className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                Stock-Out Cost (COGS)
              </p>
              <p className="mt-0.5 text-2xl font-extrabold text-amber-700">
                Tk {Number(incomeSummary.totalStockOutCost ?? 0).toLocaleString()}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 rounded-2xl border border-emerald-200/80 bg-white p-5 shadow-sm">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <Coins className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                Total Net Income
              </p>
              <p
                className={`mt-0.5 text-2xl font-extrabold ${Number(incomeSummary.totalNetIncome ?? 0) >= 0
                    ? 'text-emerald-600'
                    : 'text-rose-600'
                  }`}
              >
                Tk {Number(incomeSummary.totalNetIncome ?? 0).toLocaleString()}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
              <Package className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                Ending Stock Value
              </p>
              <p className="mt-0.5 text-2xl font-extrabold text-slate-900">
                Tk {Number(incomeSummary.endingStockValue ?? 0).toLocaleString()}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Inventory Valuation Summary Cards */}
      {reportType === 'inventory-valuation' && data && !Array.isArray(data) && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="flex items-center gap-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
              <Package className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                Total Products
              </p>
              <p className="mt-0.5 text-2xl font-extrabold text-slate-900">
                {data.totalProducts ?? 0}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 rounded-2xl border border-teal-200/80 bg-white p-5 shadow-sm">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-600">
              <Layers className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                Total Quantity
              </p>
              <p className="mt-0.5 text-2xl font-extrabold text-teal-700">
                {data.totalQuantity?.toLocaleString() ?? 0}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 rounded-2xl border border-emerald-200/80 bg-white p-5 shadow-sm">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <Coins className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                Total Valuation
              </p>
              <p className="mt-0.5 text-2xl font-extrabold text-emerald-600">
                Tk {data.totalValue?.toLocaleString() ?? 0}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Report Data Table Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
        {/* Table Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
              <ActiveIcon className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-800">{activeReportInfo.label}</h2>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
                  {rows.length} {rows.length === 1 ? 'record' : 'records'}
                </span>
              </div>
              {(startDate || endDate) && (
                <p className="text-xs text-slate-400">
                  Showing period: {startDate || 'Beginning'} to {endDate || 'Present'}
                </p>
              )}
            </div>
          </div>

          <div className="hidden items-center gap-1.5 text-xs font-medium text-slate-400 sm:flex no-print">
            <Filter className="h-3.5 w-3.5" />
            <span>Showing up to 8 columns</span>
          </div>
        </div>

        {/* Table Content */}
        <div className="overflow-x-auto">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center gap-2 py-14 text-slate-400">
              <span className="loading loading-spinner loading-md text-teal-600" />
              <p className="text-xs font-medium">Generating report data...</p>
            </div>
          ) : rows.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                <FileSpreadsheet className="h-6 w-6" />
              </div>
              <p className="mt-3 text-sm font-bold text-slate-700">No records found</p>
              <p className="mt-1 max-w-sm text-xs text-slate-400">
                No data matched your selected report category or date range. Try adjusting or resetting the dates.
              </p>
            </div>
          ) : (
            <table className="table w-full">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="w-12 py-3.5 pl-6 text-center">#</th>
                  {columns.map((col) => (
                    <th key={col} className="py-3.5">
                      {formatColumnHeader(col)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {rows.map((row, idx) => (
                  <tr key={idx} className="transition-colors hover:bg-slate-50/80">
                    <td className="py-3 pl-6 text-center text-xs font-semibold text-slate-400">
                      {idx + 1}
                    </td>
                    {columns.map((col, colIdx) => {
                      const val = row[col];
                      const objVal = val as {
                        symbol?: string;
                        name?: string;
                        fullName?: string;
                        title?: string;
                        code?: string;
                      };

                      const display =
                        val === null || val === undefined
                          ? '-'
                          : typeof val === 'object'
                            ? objVal.symbol ||
                            objVal.name ||
                            objVal.fullName ||
                            objVal.title ||
                            objVal.code ||
                            '-'
                            : String(val);

                      return (
                        <td
                          key={col}
                          className={`py-3 ${colIdx === 0
                              ? 'font-semibold text-slate-800'
                              : col === 'netIncome'
                                ? Number(val ?? 0) >= 0
                                  ? 'font-bold text-emerald-700'
                                  : 'font-bold text-rose-600'
                                : 'text-slate-600'
                            }`}
                        >
                          {display}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}