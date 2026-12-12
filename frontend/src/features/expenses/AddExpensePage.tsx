import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, RefreshCw } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom'; // ১. এটি ইমপোর্ট করুন
import { api, getErrorMessage } from '@/lib/api';
import { ExpenseCategory, PaginatedResponse } from '@/types';

function createReferenceNo() {
  return `EXP-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

export function AddExpensePage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate(); // ২. navigate ইনিশিয়ালাইজ করুন

  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [amount, setAmount] = useState('');
  const [referenceNo, setReferenceNo] = useState(createReferenceNo);
  const [entryDate, setEntryDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [note, setNote] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const {
    data: categoriesData,
    isLoading: categoriesLoading,
    isError: categoriesError,
    error: categoriesErrorDetails,
  } = useQuery({
    queryKey: ['expense-categories', 'active'],
    queryFn: async () =>
      (await api.get<PaginatedResponse<ExpenseCategory>>('/expenses/categories', {
        params: { status: 'active', limit: 100 },
      })).data,
  });
  const categories = categoriesData?.data ?? [];

  const createMutation = useMutation({
    mutationFn: () =>
      api.post('/expenses', {
        title,
        categoryId,
        amount: Number(amount),
        referenceNo,
        note,
        entryDate: entryDate || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
      queryClient.invalidateQueries({ queryKey: ['expense-monthly-report'] });
      setErrorMessage('');
      setSuccessMessage('Expense recorded successfully.');

      navigate('/expenses');
    },
    onError: (error) => {
      setSuccessMessage('');
      setErrorMessage(getErrorMessage(error));
    },
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    createMutation.mutate();
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-700">Expenditure</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Add Expense</h1>
      </div>

      <form
        onSubmit={submit}
        className="card rounded-2xl border border-slate-200 border-l-4 border-l-teal-500 bg-white p-5 shadow-sm sm:p-7"
      >
        <div className="mb-6 flex items-center gap-3">
          <div className="rounded-xl bg-teal-50 p-2.5 text-teal-700">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Expense Data</h2>
            <p className="text-sm text-slate-500">Record a canteen expense with its category and reference.</p>
          </div>
        </div>

        {errorMessage && <div role="alert" className="alert alert-error mb-4 py-2 text-sm">{errorMessage}</div>}
        {successMessage && <div role="status" className="alert alert-success mb-4 py-2 text-sm">{successMessage}</div>}
        {categoriesError && (
          <div role="alert" className="alert alert-error mb-4 py-2 text-sm">
            Could not load expense categories: {getErrorMessage(categoriesErrorDetails)}
          </div>
        )}

        <div className="space-y-5">
          <label className="form-control">
            <span className="label pb-1 text-xs font-bold uppercase tracking-wide text-slate-600">
              Expense Date
            </span>
            <input
              type="date"
              className="input input-bordered w-full"
              value={entryDate}
              onChange={(event) => setEntryDate(event.target.value)}
            />
          </label>

          <label className="form-control">
            <span className="label pb-1 text-xs font-bold uppercase tracking-wide text-slate-600">
              Expense Title <span className="text-error">*</span>
            </span>
            <input
              className="input input-bordered w-full"
              maxLength={150}
              placeholder="e.g. Office Rent"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
            />
          </label>

          <label className="form-control">
            <span className="label pb-1 text-xs font-bold uppercase tracking-wide text-slate-600">
              Category <span className="text-error">*</span>
            </span>
            <select
              className="select select-bordered w-full"
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
              required
              disabled={categoriesLoading || categories.length === 0}
            >
              <option value="">
                {categoriesLoading ? 'Loading categories...' : '-- Select Category --'}
              </option>
              {categories.map((category) => (
                <option key={category._id} value={category._id}>{category.name}</option>
              ))}
            </select>
            {!categoriesLoading && categories.length === 0 && (
              <span className="mt-2 text-sm text-amber-700">Add an active expense category first.</span>
            )}
          </label>

          <label className="form-control">
            <span className="label pb-1 text-xs font-bold uppercase tracking-wide text-slate-600">
              Amount (Tk) <span className="text-error">*</span>
            </span>
            <input
              type="number"
              min="0.01"
              step="0.01"
              className="input input-bordered w-full"
              placeholder="0.00"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              required
            />
          </label>

          <div className="form-control">
            <label htmlFor="expense-reference" className="label pb-1 text-sm font-semibold text-slate-700">
              Reference No <span className="text-error">*</span>
            </label>
            <div className="join w-full">
              <input
                id="expense-reference"
                className="input input-bordered join-item min-w-0 flex-1 font-mono"
                maxLength={60}
                value={referenceNo}
                onChange={(event) => setReferenceNo(event.target.value)}
                required
              />
              <button
                type="button"
                className="btn btn-primary join-item"
                aria-label="Generate new reference number"
                title="Generate new reference number"
                onClick={() => setReferenceNo(createReferenceNo())}
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>
            <span className="mt-1 text-xs text-slate-400">Click the icon to auto-generate a reference.</span>
          </div>

          <label className="form-control">
            <span className="label pb-1 text-xs font-bold uppercase tracking-wide text-slate-600">
              Note / Description
            </span>
            <textarea
              className="textarea textarea-bordered min-h-28 w-full"
              maxLength={1000}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </label>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="submit"
            className="btn btn-primary min-w-36"
            disabled={!title.trim() || !categoryId || !amount || Number(amount) <= 0 || !referenceNo.trim() || createMutation.isPending}
          >
            {createMutation.isPending ? <span className="loading loading-spinner loading-sm" /> : 'Save Expense'}
          </button>
        </div>
      </form>
    </div>
  );
}