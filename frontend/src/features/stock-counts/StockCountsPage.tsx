import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Eye, Plus, Send, X } from 'lucide-react';
import { useState } from 'react';
import { StatusBadge } from '@/components/common/StatusBadge';
import { useAuth } from '@/features/auth/AuthContext';
import { api, getErrorMessage } from '@/lib/api';
import { ApiResponse, PaginatedResponse, Product, StockCount } from '@/types';

export function StockCountsPage() {
  const { user, hasRole } = useAuth();
  const canCreate = hasRole('admin', 'stock_manager');
  const canApprove = hasRole('admin', 'manager');
  const queryClient = useQueryClient();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [physicalMap, setPhysicalMap] = useState<Record<string, number>>({});
  const [errorMsg, setErrorMsg] = useState('');

  const { data } = useQuery({
    queryKey: ['stock-counts'],
    queryFn: async () =>
      (await api.get<PaginatedResponse<StockCount>>('/stock-counts', { params: { limit: 50 } })).data,
  });

  const { data: products = [] } = useQuery({
    queryKey: ['products-active'],
    queryFn: async () =>
      (await api.get<PaginatedResponse<Product>>('/products', { params: { status: 'active', limit: 200 } }))
        .data.data,
  });

  const { data: selectedCount } = useQuery({
    queryKey: ['stock-count', selectedId],
    queryFn: async () =>
      (await api.get<ApiResponse<StockCount>>(`/stock-counts/${selectedId}`)).data.data,
    enabled: Boolean(selectedId),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      api.post<ApiResponse<StockCount>>('/stock-counts', {
        notes: 'Scheduled physical stock count',
        productIds: products.map((p) => p._id),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['stock-counts'] });
      setSelectedId(res.data.data._id);
      setErrorMsg('');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const saveItemsMutation = useMutation({
    mutationFn: () => {
      const items = (selectedCount?.items ?? []).map((it) => {
        const pid = typeof it.productId === 'object' ? it.productId._id : it.productId;
        return {
          productId: pid,
          physicalQuantity: physicalMap[pid] ?? it.physicalQuantity,
        };
      });
      return api.post(`/stock-counts/${selectedId}/items`, { items });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['stock-count', selectedId] });
      setErrorMsg('');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const actionMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'submit' | 'approve' | 'reject' }) =>
      api.post(`/stock-counts/${id}/${action}`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['stock-counts'] });
      queryClient.invalidateQueries({ queryKey: ['stock-count', selectedId] });
      queryClient.invalidateQueries({ queryKey: ['stock'] });
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Physical Stock Counts</h1>
          <p className="text-sm text-base-content/60">Compare physical counts against system stock</p>
        </div>
        {canCreate && (
          <button
            onClick={() => createMutation.mutate()}
            disabled={products.length === 0 || createMutation.isPending}
            className="btn btn-primary btn-sm gap-1"
          >
            <Plus className="w-4 h-4" /> New Count Session
          </button>
        )}
      </div>

      {errorMsg && <div className="alert alert-error text-sm py-2">{errorMsg}</div>}

      <div className="card bg-base-100 shadow-sm border border-base-300">
        <div className="overflow-x-auto">
          <table className="table table-sm">
            <thead>
              <tr>
                <th>Count #</th>
                <th>Created By</th>
                <th>Status</th>
                <th>Date</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data?.data.map((c) => (
                <tr key={c._id}>
                  <td className="font-mono text-xs font-semibold">{c.countNumber}</td>
                  <td>{c.createdBy?.fullName}</td>
                  <td><StatusBadge status={c.status} /></td>
                  <td className="text-xs">{new Date(c.createdAt).toLocaleDateString()}</td>
                  <td className="flex gap-1">
                    <button onClick={() => setSelectedId(c._id)} className="btn btn-ghost btn-xs gap-1">
                      <Eye className="w-3.5 h-3.5" /> View
                    </button>
                    {c.status === 'draft' && canCreate && (
                      <button
                        onClick={() => actionMutation.mutate({ id: c._id, action: 'submit' })}
                        className="btn btn-info btn-xs gap-1"
                      >
                        <Send className="w-3 h-3" /> Submit
                      </button>
                    )}
                    {c.status === 'submitted' && canApprove && c.createdBy?._id !== user?._id && (
                      <>
                        <button
                          onClick={() => actionMutation.mutate({ id: c._id, action: 'approve' })}
                          className="btn btn-success btn-xs"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => actionMutation.mutate({ id: c._id, action: 'reject' })}
                          className="btn btn-error btn-xs"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {selectedCount && (
        <div className="card bg-base-100 shadow-sm border border-base-300 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-base">
              Session {selectedCount.countNumber} <StatusBadge status={selectedCount.status} />
            </h2>
            {selectedCount.status === 'draft' && canCreate && (
              <button
                onClick={() => saveItemsMutation.mutate()}
                disabled={saveItemsMutation.isPending}
                className="btn btn-primary btn-xs"
              >
                Save Counted Quantities
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="table table-sm">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>System Qty</th>
                  <th>Physical Qty</th>
                  <th>Difference</th>
                </tr>
              </thead>
              <tbody>
                {selectedCount.items?.map((it) => {
                  const toNum = (v: unknown) =>
                    typeof v === 'object' && v !== null && '$numberDecimal' in v
                      ? Number((v as { $numberDecimal: string }).$numberDecimal)
                      : Number(v ?? 0);
                  const sysQty = toNum(it.systemQuantity);
                  const physQty = toNum(it.physicalQuantity);
                  const pid =
                    it.productId && typeof it.productId === 'object' ? it.productId._id : (it.productId ?? '');
                  const pname =
                    it.productId && typeof it.productId === 'object' ? it.productId.name : (pid || 'Unknown');
                  const phys = physicalMap[pid] ?? physQty;
                  const diff = Number((phys - sysQty).toFixed(4));
                  return (
                    <tr key={pid}>
                      <td>{pname}</td>
                      <td>{sysQty}</td>
                      <td>
                        {selectedCount.status === 'draft' && canCreate ? (
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            className="input input-bordered input-xs w-24"
                            value={phys}
                            onChange={(e) =>
                              setPhysicalMap({ ...physicalMap, [pid]: Number(e.target.value) })
                            }
                          />
                        ) : (
                          physQty
                        )}
                      </td>
                      <td className={diff === 0 ? '' : diff > 0 ? 'text-success font-semibold' : 'text-error font-semibold'}>
                        {diff > 0 ? `+${diff}` : diff}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
