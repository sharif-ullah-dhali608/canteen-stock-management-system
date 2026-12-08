import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Plus, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { StatusBadge } from '@/components/common/StatusBadge';
import { api, getErrorMessage } from '@/lib/api';
import { PaginatedResponse, Unit } from '@/types';

export function UnitsPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const { data } = useQuery({
    queryKey: ['units'],
    queryFn: async () =>
      (await api.get<PaginatedResponse<Unit>>('/units', { params: { limit: 100 } })).data,
  });

  const createMutation = useMutation({
    mutationFn: () => api.post('/units', { name, symbol }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['units'] });
      setName('');
      setSymbol('');
      setErrorMsg('');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/units/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['units'] }),
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const restoreMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/units/${id}`, { status: 'active' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['units'] }),
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Units of Measurement</h1>
      {errorMsg && <div className="alert alert-error text-sm py-2">{errorMsg}</div>}

      <div className="card bg-base-100 shadow-sm border border-base-300 p-4">
        <div className="flex flex-wrap gap-2">
          <input
            className="input input-bordered input-sm flex-1 min-w-[160px]"
            placeholder="Unit name (e.g. Kilogram)"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <input
            className="input input-bordered input-sm w-36"
            placeholder="Symbol (e.g. kg)"
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
          />
          <button
            onClick={() => createMutation.mutate()}
            disabled={!name.trim() || !symbol.trim() || createMutation.isPending}
            className="btn btn-primary btn-sm gap-1"
          >
            <Plus className="w-4 h-4" /> Add Unit
          </button>
        </div>
      </div>

      <div className="card bg-base-100 shadow-sm border border-base-300">
        <div className="overflow-x-auto">
          <table className="table table-sm">
            <thead>
              <tr>
                <th>Name</th>
                <th>Symbol</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data?.data.map((u) => (
                <tr key={u._id}>
                  <td className="font-medium">{u.name}</td>
                  <td className="font-mono">{u.symbol}</td>
                  <td><StatusBadge status={u.status} /></td>
                  <td>
                    {u.status === 'active' ? (
                      <button
                        onClick={() => archiveMutation.mutate(u._id)}
                        className="btn btn-ghost btn-xs text-error"
                        title="Archive"
                      >
                        <Archive className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <button
                        onClick={() => restoreMutation.mutate(u._id)}
                        className="btn btn-ghost btn-xs text-success"
                        title="Reactivate"
                        aria-label={`Reactivate ${u.name}`}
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
