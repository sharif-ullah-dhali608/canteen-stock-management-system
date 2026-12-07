import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { StatusBadge } from '@/components/common/StatusBadge';
import { useAuth } from '@/features/auth/AuthContext';
import { api, getErrorMessage } from '@/lib/api';
import { PaginatedResponse, Product, StockAdjustment } from '@/types';

export function AdjustmentsPage() {
  const { user, hasRole } = useAuth();
  const canRequest = hasRole('admin', 'stock_manager');
  const canApprove = hasRole('admin', 'manager');
  const queryClient = useQueryClient();

  const [modalOpen, setModalOpen] = useState(false);
  const [productId, setProductId] = useState('');
  const [requestedQuantity, setRequestedQuantity] = useState(0);
  const [reason, setReason] = useState('Physical mismatch');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const { data } = useQuery({
    queryKey: ['adjustments'],
    queryFn: async () =>
      (await api.get<PaginatedResponse<StockAdjustment>>('/adjustments', { params: { limit: 50 } })).data,
  });

  const { data: products = [] } = useQuery({
    queryKey: ['products-active'],
    queryFn: async () =>
      (await api.get<PaginatedResponse<Product>>('/products', { params: { status: 'active', limit: 200 } }))
        .data.data,
  });

  const createMutation = useMutation({
    mutationFn: () => api.post('/adjustments', { productId, requestedQuantity, reason, notes }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adjustments'] });
      setModalOpen(false);
      setErrorMsg('');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const reviewMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'reject' }) =>
      api.post(`/adjustments/${id}/${action}`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adjustments'] });
      queryClient.invalidateQueries({ queryKey: ['stock'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Stock Adjustments</h1>
          <p className="text-sm text-base-content/60">Request and approve inventory corrections</p>
        </div>
        {canRequest && (
          <button
            onClick={() => {
              setErrorMsg('');
              setProductId(products[0]?._id ?? '');
              setRequestedQuantity(products[0]?.currentStock ?? 0);
              setModalOpen(true);
            }}
            className="btn btn-primary btn-sm gap-1"
          >
            <Plus className="w-4 h-4" /> Request Adjustment
          </button>
        )}
      </div>

      {errorMsg && <div className="alert alert-error text-sm py-2">{errorMsg}</div>}

      <div className="card bg-base-100 shadow-sm border border-base-300">
        <div className="overflow-x-auto">
          <table className="table table-sm">
            <thead>
              <tr>
                <th>Product</th>
                <th>Current</th>
                <th>Requested</th>
                <th>Diff</th>
                <th>Reason</th>
                <th>Requested By</th>
                <th>Status</th>
                {canApprove && <th>Review</th>}
              </tr>
            </thead>
            <tbody>
              {data?.data.map((a) => (
                <tr key={a._id}>
                  <td className="font-medium">{a.productId?.name}</td>
                  <td>{a.currentQuantity}</td>
                  <td>{a.requestedQuantity}</td>
                  <td className={a.difference >= 0 ? 'text-success font-semibold' : 'text-error font-semibold'}>
                    {a.difference > 0 ? `+${a.difference}` : a.difference}
                  </td>
                  <td>{a.reason}</td>
                  <td>{a.requestedBy?.fullName}</td>
                  <td><StatusBadge status={a.status} /></td>
                  {canApprove && (
                    <td className="flex gap-1">
                      {a.status === 'pending' && a.requestedBy?._id !== user?._id && (
                        <>
                          <button
                            onClick={() => reviewMutation.mutate({ id: a._id, action: 'approve' })}
                            className="btn btn-success btn-xs"
                            title="Approve"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => reviewMutation.mutate({ id: a._id, action: 'reject' })}
                            className="btn btn-error btn-xs"
                            title="Reject"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <dialog className="modal modal-open">
          <div className="modal-box max-w-md">
            <h3 className="font-bold text-lg mb-3">Submit Stock Adjustment</h3>
            {errorMsg && <div className="alert alert-error text-sm py-2 mb-3">{errorMsg}</div>}
            <div className="space-y-3">
              <div className="form-control">
                <label className="label py-1"><span className="label-text text-xs">Product</span></label>
                <select
                  className="select select-bordered select-sm"
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                >
                  {products.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.sku} - {p.name} (System: {p.currentStock ?? 0})
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-control">
                <label className="label py-1"><span className="label-text text-xs">New Physical Quantity</span></label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="input input-bordered input-sm"
                  value={requestedQuantity}
                  onChange={(e) => setRequestedQuantity(Number(e.target.value))}
                />
              </div>
              <div className="form-control">
                <label className="label py-1"><span className="label-text text-xs">Reason</span></label>
                <input
                  className="input input-bordered input-sm"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
              <div className="form-control">
                <label className="label py-1"><span className="label-text text-xs">Notes</span></label>
                <textarea
                  className="textarea textarea-bordered textarea-sm"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>
            <div className="modal-action">
              <button className="btn btn-ghost btn-sm" onClick={() => setModalOpen(false)}>Cancel</button>
              <button
                onClick={() => createMutation.mutate()}
                disabled={!productId || !reason.trim() || createMutation.isPending}
                className="btn btn-primary btn-sm"
              >
                Submit Request
              </button>
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
}
