import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Plus, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { StatusBadge } from '@/components/common/StatusBadge';
import { api, getErrorMessage } from '@/lib/api';
import { Category, PaginatedResponse } from '@/types';

export function CategoriesPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const { data } = useQuery({
    queryKey: ['categories'],
    queryFn: async () =>
      (await api.get<PaginatedResponse<Category>>('/categories', { params: { limit: 100 } })).data,
  });

  const createMutation = useMutation({
    mutationFn: () => api.post('/categories', { name, description }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      setName('');
      setDescription('');
      setErrorMsg('');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/categories/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['categories'] }),
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const restoreMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/categories/${id}`, { status: 'active' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['categories'] }),
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Categories</h1>
      {errorMsg && <div className="alert alert-error text-sm py-2">{errorMsg}</div>}

      <div className="card bg-base-100 shadow-sm border border-base-300 p-4">
        <div className="flex flex-wrap gap-2">
          <input
            className="input input-bordered input-sm flex-1 min-w-[180px]"
            placeholder="Category name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <input
            className="input input-bordered input-sm flex-1 min-w-[200px]"
            placeholder="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <button
            onClick={() => createMutation.mutate()}
            disabled={!name.trim() || createMutation.isPending}
            className="btn btn-primary btn-sm gap-1"
          >
            <Plus className="w-4 h-4" /> Add Category
          </button>
        </div>
      </div>

      <div className="card bg-base-100 shadow-sm border border-base-300">
        <div className="overflow-x-auto">
          <table className="table table-sm">
            <thead>
              <tr>
                <th>Name</th>
                <th>Description</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data?.data.map((c) => (
                <tr key={c._id}>
                  <td className="font-medium">{c.name}</td>
                  <td>{c.description}</td>
                  <td><StatusBadge status={c.status} /></td>
                  <td>
                    {c.status === 'active' ? (
                      <button
                        onClick={() => archiveMutation.mutate(c._id)}
                        className="btn btn-ghost btn-xs text-error"
                        title="Archive"
                      >
                        <Archive className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <button
                        onClick={() => restoreMutation.mutate(c._id)}
                        className="btn btn-ghost btn-xs text-success"
                        title="Reactivate"
                        aria-label={`Reactivate ${c.name}`}
                        disabled={restoreMutation.isPending}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
