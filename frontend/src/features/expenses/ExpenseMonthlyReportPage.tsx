import { useQuery } from '@tanstack/react-query';
import { CalendarDays } from 'lucide-react';
import { useState } from 'react';
import { api, getErrorMessage } from '@/lib/api';

interface MonthlyExpenseReport {
  year: number;
  months: Array<{ month: number; amount: number; count: number }>;
  totalAmount: number;
  totalCount: number;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function ExpenseMonthlyReportPage() {
  const [year, setYear] = useState(new Date().getFullYear());
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['expense-monthly-report', year],
    queryFn: async () =>
      (await api.get<{ data: MonthlyExpenseReport }>('/expenses/monthly-report', {
        params: { year },
      })).data.data,
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-700">Expenditure</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Monthwise Expense Report</h1>
          <p className="mt-1 text-sm text-slate-500">Compare expense totals for each month of a year.</p>
        </div>
        <label className="form-control w-36">
          <span className="label pb-1 text-xs font-semibold text-slate-600">Report Year</span>
          <input
            type="number"
            min="2000"
            max="2100"
            className="input input-bordered bg-white"
            value={year}
            onChange={(event) => setYear(Number(event.target.value))}
          />
        </label>
      </div>

      {isError && <div role="alert" className="alert alert-error py-2 text-sm">{getErrorMessage(error)}</div>}
      {data && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="card rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="text-sm text-slate-500">Total expenses · {data.year}</div>
            <div className="mt-1 text-2xl font-bold text-teal-700">Tk {data.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
          </div>
          <div className="card rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="text-sm text-slate-500">Number of records</div>
            <div className="mt-1 text-2xl font-bold text-slate-900">{data.totalCount}</div>
          </div>
        </div>
      )}

      <div className="card overflow-hidden rounded-2xl border border-slate-200 border-l-4 border-l-teal-500 bg-white shadow-sm">
        <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3 font-semibold text-slate-800">
          <CalendarDays className="h-4 w-4 text-teal-700" />
          Monthly totals
        </div>
        <div className="overflow-x-auto">
          <table className="table table-sm">
            <thead><tr><th>Month</th><th className="text-right">Expense Records</th><th className="text-right">Total Amount</th></tr></thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={3} className="py-8 text-center"><span className="loading loading-spinner" /></td></tr>
              ) : data?.months.map((month) => (
                <tr key={month.month}>
                  <td className="font-medium">{MONTH_NAMES[month.month - 1]}</td>
                  <td className="text-right">{month.count}</td>
                  <td className="text-right font-semibold">Tk {month.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
              ))}
            </tbody>
            {data && (
              <tfoot>
                <tr><th>Year Total</th><th className="text-right">{data.totalCount}</th><th className="text-right">Tk {data.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</th></tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}
