import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, FolderPlus, RotateCcw } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { StatusBadge } from '@/components/common/StatusBadge';
import { api, getErrorMessage } from '@/lib/api';
import { ExpenseCategory, PaginatedResponse } from '@/types';

export function AddExpenseCategoryPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const createMutation = useMutation({
    mutationFn: () => api.post('/expenses/categories', { name, description }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expense-categories'] });
      setName('');
      setDescription('');
      setErrorMessage('');
      setSuccessMessage('Expense category added successfully.');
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
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Add Expense Category</h1>
      </div>
      <form
        onSubmit={submit}
        className="card rounded-2xl border border-slate-200 border-l-4 border-l-teal-500 bg-white p-5 shadow-sm sm:p-7"
      >
        <div className="mb-6 flex items-center gap-3">
          <div className="rounded-xl bg-teal-50 p-2.5 text-teal-700">
            <FolderPlus className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Category Data</h2>
            <p className="text-sm text-slate-500">Create a category to organize expenses.</p>
          </div>
        </div>

        {errorMessage && <div role="alert" className="alert alert-error mb-4 py-2 text-sm">{errorMessage}</div>}
        {successMessage && <div role="status" className="alert alert-success mb-4 py-2 text-sm">{successMessage}</div>}

        <div className="space-y-5">
          <label className="form-control">
            <span className="label pb-1 text-xs font-bold uppercase tracking-wide text-slate-600">
              Category Name <span className="text-error">*</span>
            </span>
            <input
              className="input input-bordered w-full"
              maxLength={100}
              placeholder="e.g. Office Rent"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
          </label>
          <label className="form-control">
            <span className="label pb-1 text-xs font-bold uppercase tracking-wide text-slate-600">
              Description
            </span>
            <textarea
              className="textarea textarea-bordered min-h-24 w-full"
              maxLength={500}
              placeholder="Optional details about this category"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="submit"
            className="btn btn-primary gap-2"
            disabled={!name.trim() || createMutation.isPending}
          >
            {createMutation.isPending ? <span className="loading loading-spinner loading-sm" /> : <FolderPlus className="h-4 w-4" />}
            Add Category
          </button>
        </div>
      </form>
    </div>
  );
}

export function ExpenseCategoryListPage() {
  const queryClient = useQueryClient();
  const [errorMessage, setErrorMessage] = useState('');
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['expense-categories'],
    queryFn: async () =>
      (await api.get<PaginatedResponse<ExpenseCategory>>('/expenses/categories', {
        params: { limit: 100 },
      })).data,
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'active' | 'archived' }) =>
      api.patch(`/expenses/categories/${id}`, { status }),
    onSuccess: () => {
      setErrorMessage('');
      queryClient.invalidateQueries({ queryKey: ['expense-categories'] });
    },
    onError: (mutationError) => setErrorMessage(getErrorMessage(mutationError)),
  });

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-700">Expenditure</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Expense Categories</h1>
      </div>
      {errorMessage && <div role="alert" className="alert alert-error py-2 text-sm">{errorMessage}</div>}
      {isError && <div role="alert" className="alert alert-error py-2 text-sm">{getErrorMessage(error)}</div>}
      <div className="card overflow-hidden rounded-2xl border border-slate-200 border-l-4 border-l-teal-500 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="table table-sm">
            <thead>
              <tr><th>Category</th><th>Description</th><th>Status</th><th>Action</th></tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={4} className="py-8 text-center"><span className="loading loading-spinner" /></td></tr>
              ) : data?.data.length ? (
                data.data.map((category) => (
                  <tr key={category._id}>
                    <td className="font-semibold">{category.name}</td>
                    <td>{category.description || '-'}</td>
                    <td><StatusBadge status={category.status} /></td>
                    <td>
                      {category.status === 'active' ? (
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs text-error"
                          title="Archive category"
                          aria-label={`Archive ${category.name}`}
                          disabled={statusMutation.isPending}
                          onClick={() => statusMutation.mutate({ id: category._id, status: 'archived' })}
                        >
                          <Archive className="h-4 w-4" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs text-success"
                          title="Reactivate category"
                          aria-label={`Reactivate ${category.name}`}
                          disabled={statusMutation.isPending}
                          onClick={() => statusMutation.mutate({ id: category._id, status: 'active' })}
                        >
                          <RotateCcw className="h-4 w-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan={4} className="py-8 text-center text-slate-500">No expense categories found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
