import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  Package,
  Plus,
  Search,
  SlidersHorizontal,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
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
  const [successMsg, setSuccessMsg] = useState('');

  // Search & Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const { data, isLoading } = useQuery({
    queryKey: ['adjustments'],
    queryFn: async () =>
      (await api.get<PaginatedResponse<StockAdjustment>>('/adjustments', { params: { limit: 50 } })).data,
  });

  const { data: products = [] } = useQuery({
    queryKey: ['products-active'],
    queryFn: async () =>
      (
        await api.get<PaginatedResponse<Product>>('/products', {
          params: { status: 'active', limit: 200 },
        })
      ).data.data,
  });

  const adjustments = data?.data ?? [];

  const stats = useMemo(() => {
    const total = adjustments.length;
    const pending = adjustments.filter((a) => a.status === 'pending').length;
    const approved = adjustments.filter((a) => a.status === 'approved').length;
    return { total, pending, approved };
  }, [adjustments]);

  const filteredAdjustments = useMemo(() => {
    return adjustments.filter((a) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        (a.productId?.name && a.productId.name.toLowerCase().includes(q)) ||
        (a.reason && a.reason.toLowerCase().includes(q)) ||
        (a.requestedBy?.fullName && a.requestedBy.fullName.toLowerCase().includes(q));
      const matchesStatus = statusFilter === 'all' || a.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [adjustments, searchQuery, statusFilter]);

  const selectedProduct = products.find((p) => p._id === productId);
  const currentSystemQty = selectedProduct?.currentStock ?? 0;
  const previewDiff = Number((requestedQuantity - currentSystemQty).toFixed(4));

  const showSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  const createMutation = useMutation({
    mutationFn: () =>
      api.post('/adjustments', {
        productId,
        requestedQuantity,
        reason: reason.trim(),
        notes: notes.trim(),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adjustments'] });
      setModalOpen(false);
      setErrorMsg('');
      showSuccess('Stock adjustment request submitted for review.');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const reviewMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'reject' }) =>
      api.post(`/adjustments/${id}/${action}`, {}),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['adjustments'] });
      queryClient.invalidateQueries({ queryKey: ['stock'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      setErrorMsg('');
      showSuccess(
        variables.action === 'approve'
          ? 'Adjustment approved and stock balance updated.'
          : 'Adjustment request rejected.',
      );
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const openRequestModal = () => {
    setErrorMsg('');
    const defaultProd = products[0];
    setProductId(defaultProd?._id ?? '');
    setRequestedQuantity(defaultProd?.currentStock ?? 0);
    setReason('Physical mismatch');
    setNotes('');
    setModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Page Header & Quick Stats + Action Button */}
      <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-600">
            Inventory Reconciliation
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Stock Adjustments</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Request and approve manual inventory corrections with full audit accountability.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:flex-nowrap">
          {/* Summary Pills */}
          <div className="hidden items-center gap-2.5 md:flex">
            <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-2.5 shadow-sm">
              <div className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                <ClipboardList className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">Requests</p>
                <p className="text-base font-bold text-slate-800">{stats.total}</p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 rounded-2xl border border-amber-200/80 bg-white px-3.5 py-2.5 shadow-sm">
              <div className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <Clock className="h-4 w-4" />
              </div>
              <div className="whitespace-nowrap">
                <p className="text-[10px] font-bold uppercase text-slate-400">Pending</p>
                <p className="text-base font-bold text-amber-600">{stats.pending}</p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200/70 bg-white px-3.5 py-2.5 shadow-sm">
              <div className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">Approved</p>
                <p className="text-base font-bold text-emerald-600">{stats.approved}</p>
              </div>
            </div>
          </div>

          {canRequest && (
            <button
              type="button"
              onClick={openRequestModal}
              className="btn h-11 flex-none gap-2 whitespace-nowrap rounded-xl border-none bg-teal-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-teal-700"
            >
              <Plus className="h-4 w-4" />
              Request Adjustment
            </button>
          )}
        </div>
      </div>

      {/* Feedback Alerts */}
      {errorMsg && !modalOpen && (
        <div role="alert" className="alert alert-error rounded-2xl py-3 text-sm shadow-sm">
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div role="status" className="alert alert-success rounded-2xl py-3 text-sm shadow-sm">
          <CheckCircle2 className="h-4 w-4" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Adjustments Table Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 border-l-4 border-l-teal-500 bg-white shadow-sm">
        {/* Toolbar: Search & Filter */}
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-slate-800">Adjustment Requests</h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
              {filteredAdjustments.length}
            </span>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search product, reason, user..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="input input-bordered input-sm h-9 w-full rounded-xl pl-9 text-sm sm:w-64 focus:border-teal-500 focus:outline-none"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="select select-bordered select-sm h-9 rounded-xl text-xs font-semibold uppercase text-slate-600 focus:border-teal-500 focus:outline-none"
            >
              <option value="all">All Status</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="table w-full">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 pl-6">Product</th>
                <th className="py-3.5">System Qty</th>
                <th className="py-3.5">Requested Qty</th>
                <th className="py-3.5">Variance</th>
                <th className="py-3.5">Reason</th>
                <th className="py-3.5">Requested By</th>
                <th className="py-3.5">Status</th>
                {canApprove && <th className="py-3.5 pr-6 text-right">Review</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {isLoading ? (
                <tr>
                  <td colSpan={canApprove ? 8 : 7} className="py-12 text-center text-slate-400">
                    <span className="loading loading-spinner loading-md text-teal-600" />
                  </td>
                </tr>
              ) : filteredAdjustments.length === 0 ? (
                <tr>
                  <td colSpan={canApprove ? 8 : 7} className="py-12 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                      <SlidersHorizontal className="h-6 w-6" />
                    </div>
                    <p className="mt-3 text-sm font-bold text-slate-700">
                      No adjustment requests found
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      {searchQuery || statusFilter !== 'all'
                        ? 'Try clearing your search or status filter.'
                        : 'Click "Request Adjustment" to submit a stock quantity correction.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredAdjustments.map((a) => (
                  <tr key={a._id} className="transition-colors hover:bg-slate-50/80">
                    <td className="py-3.5 pl-6 font-bold text-slate-800">
                      {a.productId?.name || 'Unknown Product'}
                    </td>

                    <td className="py-3.5 font-medium text-slate-600">{a.currentQuantity}</td>

                    <td className="py-3.5 font-bold text-slate-800">{a.requestedQuantity}</td>

                    <td className="py-3.5">
                      <span
                        className={`inline-flex items-center rounded-lg px-2.5 py-1 font-mono text-xs font-bold ${a.difference === 0
                            ? 'bg-slate-100 text-slate-500'
                            : a.difference > 0
                              ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                              : 'border border-rose-200 bg-rose-50 text-rose-600'
                          }`}
                      >
                        {a.difference > 0 ? `+${a.difference}` : a.difference}
                      </span>
                    </td>

                    <td className="py-3.5 text-slate-600">{a.reason}</td>

                    <td className="py-3.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                        <UserIcon className="h-3.5 w-3.5 text-slate-400" />
                        {a.requestedBy?.fullName || 'System'}
                      </span>
                    </td>

                    <td className="py-3.5">
                      <StatusBadge status={a.status} />
                    </td>

                    {canApprove && (
                      <td className="py-3.5 pr-6 text-right">
                        {a.status === 'pending' && a.requestedBy?._id !== user?._id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={reviewMutation.isPending}
                              onClick={() => reviewMutation.mutate({ id: a._id, action: 'approve' })}
                              title="Approve adjustment"
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={reviewMutation.isPending}
                              onClick={() => reviewMutation.mutate({ id: a._id, action: 'reject' })}
                              title="Reject adjustment"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-rose-50/70 text-rose-600 transition-colors hover:bg-rose-100"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">-</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Submit Stock Adjustment Modal */}
      {modalOpen && (
        <dialog className="modal modal-open">
          <div className="modal-box max-w-lg rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
                  <SlidersHorizontal className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Submit Stock Adjustment</h3>
                  <p className="text-xs text-slate-500">
                    Request a stock balance correction for manager approval
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="btn btn-square btn-ghost btn-sm text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="space-y-4 p-6">
              {errorMsg && (
                <div role="alert" className="alert alert-error rounded-xl py-2.5 text-sm">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                  <Package className="h-3.5 w-3.5 text-teal-600" />
                  Select Product <span className="text-rose-500">*</span>
                </label>
                <select
                  className="select select-bordered select-sm h-10 w-full rounded-xl text-sm font-medium focus:border-teal-500 focus:outline-none"
                  value={productId}
                  onChange={(e) => {
                    const nextProd = products.find((p) => p._id === e.target.value);
                    setProductId(e.target.value);
                    if (nextProd) {
                      setRequestedQuantity(nextProd.currentStock ?? 0);
                    }
                  }}
                >
                  {products.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.sku} - {p.name} (System: {p.currentStock ?? 0})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                    New Physical Quantity <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="input input-bordered input-sm h-10 w-full rounded-xl text-sm font-bold focus:border-teal-500 focus:outline-none"
                    value={requestedQuantity}
                    onChange={(e) => setRequestedQuantity(Number(e.target.value))}
                  />
                </div>

                {/* Live Variance Preview */}
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                    Calculated Variance
                  </label>
                  <div className="flex h-10 items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-600">
                    <span>Sys: {currentSystemQty}</span>
                    <span
                      className={`font-mono text-sm font-extrabold ${previewDiff === 0
                          ? 'text-slate-500'
                          : previewDiff > 0
                            ? 'text-emerald-600'
                            : 'text-rose-600'
                        }`}
                    >
                      {previewDiff > 0 ? `+${previewDiff}` : previewDiff}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                  Adjustment Reason <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Physical mismatch, Weighing error"
                  className="input input-bordered input-sm h-10 w-full rounded-xl text-sm focus:border-teal-500 focus:outline-none"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                  <FileText className="h-3.5 w-3.5 text-slate-400" />
                  Notes (Optional)
                </label>
                <textarea
                  rows={3}
                  placeholder="Provide context or reference for the approver..."
                  className="textarea textarea-bordered w-full rounded-xl text-sm focus:border-teal-500 focus:outline-none"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50/70 px-6 py-4">
              <button
                type="button"
                className="btn btn-ghost btn-sm h-10 rounded-xl px-4 text-slate-600"
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => createMutation.mutate()}
                disabled={!productId || !reason.trim() || createMutation.isPending}
                className="btn btn-sm h-10 gap-1.5 rounded-xl border-none bg-teal-600 px-5 text-sm font-semibold text-white shadow-sm hover:bg-teal-700 disabled:bg-slate-200 disabled:text-slate-400"
              >
                {createMutation.isPending ? (
                  <span className="loading loading-spinner loading-xs" />
                ) : (
                  <>
                    <Check className="h-4 w-4" />
                    Submit Request
                  </>
                )}
              </button>
            </div>
          </div>
          <form method="dialog" className="modal-backdrop bg-slate-900/40 backdrop-blur-[1px]">
            <button onClick={() => setModalOpen(false)}>close</button>
          </form>
        </dialog>
      )}
    </div>
  );
}