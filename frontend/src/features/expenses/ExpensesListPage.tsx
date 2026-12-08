import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { api, getErrorMessage } from '@/lib/api';
import { Expense, PaginatedResponse } from '@/types';

function displayName(value: Expense['categoryId'] | Expense['createdBy']) {
  if (typeof value === 'string') return value;
  if (!value) return '-';
  if ('name' in value) return value.name;
  return value.fullName;
}

export function ExpensesListPage() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['expenses', search, page],
    queryFn: async () =>
      (await api.get<PaginatedResponse<Expense>>('/expenses', {
        params: { search: search || undefined, page, limit: 50 },
      })).data,
  });
  const expenses = data?.data ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-700">Expenditure</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Expense List</h1>
          <p className="mt-1 text-sm text-slate-500">Review recorded expenses and their references.</p>
        </div>
        <label className="input input-bordered flex w-full max-w-sm items-center gap-2 bg-white">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            type="search"
            className="grow"
            placeholder="Search title or reference"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </label>
      </div>

      {isError && <div role="alert" className="alert alert-error py-2 text-sm">{getErrorMessage(error)}</div>}
      <div className="card overflow-hidden rounded-2xl border border-slate-200 border-l-4 border-l-teal-500 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="table table-sm">
            <thead>
              <tr><th>Date</th><th>Reference</th><th>Expense</th><th>Category</th><th>Recorded By</th><th className="text-right">Amount</th></tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={6} className="py-8 text-center"><span className="loading loading-spinner" /></td></tr>
              ) : expenses.length ? (
                expenses.map((expense) => (
                  <tr key={expense._id}>
                    <td className="whitespace-nowrap">{new Date(expense.createdAt).toLocaleDateString()}</td>
                    <td className="font-mono text-xs">{expense.referenceNo}</td>
                    <td>
                      <div className="font-semibold">{expense.title}</div>
                      {expense.note && <div className="max-w-xs truncate text-xs text-slate-500">{expense.note}</div>}
                    </td>
                    <td>{displayName(expense.categoryId)}</td>
                    <td>{displayName(expense.createdBy)}</td>
                    <td className="text-right font-semibold">Tk {expense.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan={6} className="py-8 text-center text-slate-500">No expenses found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {data && data.pagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm">
            <span className="text-slate-500">
              Page {data.pagination.page} of {data.pagination.totalPages} · {data.pagination.total} expenses
            </span>
            <div className="join">
              <button
                type="button"
                className="btn btn-sm join-item"
                disabled={page <= 1}
                onClick={() => setPage((current) => current - 1)}
              >
                Previous
              </button>
              <button
                type="button"
                className="btn btn-sm join-item"
                disabled={page >= data.pagination.totalPages}
                onClick={() => setPage((current) => current + 1)}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
