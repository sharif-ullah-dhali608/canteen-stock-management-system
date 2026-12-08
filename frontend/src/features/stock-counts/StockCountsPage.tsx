import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  FileCheck2,
  Hash,
  Plus,
  Save,
  Search,
  Send,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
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
  const [successMsg, setSuccessMsg] = useState('');

  // Search & Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [itemSearchQuery, setItemSearchQuery] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['stock-counts'],
    queryFn: async () =>
      (await api.get<PaginatedResponse<StockCount>>('/stock-counts', { params: { limit: 50 } })).data,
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

  const { data: selectedCount, isLoading: isDetailLoading } = useQuery({
    queryKey: ['stock-count', selectedId],
    queryFn: async () =>
      (await api.get<ApiResponse<StockCount>>(`/stock-counts/${selectedId}`)).data.data,
    enabled: Boolean(selectedId),
  });

  const sessions = data?.data ?? [];

  const stats = useMemo(() => {
    const total = sessions.length;
    const pendingReview = sessions.filter((s) => s.status === 'submitted').length;
    const approved = sessions.filter((s) => s.status === 'approved').length;
    return { total, pendingReview, approved };
  }, [sessions]);

  const filteredSessions = useMemo(() => {
    return sessions.filter((c) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        c.countNumber.toLowerCase().includes(q) ||
        (c.createdBy?.fullName && c.createdBy.fullName.toLowerCase().includes(q));
      const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [sessions, searchQuery, statusFilter]);

  const showSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  const createMutation = useMutation({
    mutationFn: () =>
      api.post<ApiResponse<StockCount>>('/stock-counts', {
        notes: 'Scheduled physical stock count',
        productIds: products.map((p) => p._id),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['stock-counts'] });
      setSelectedId(res.data.data._id);
      setPhysicalMap({});
      setErrorMsg('');
      showSuccess('New physical stock count session created.');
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
      showSuccess('Counted quantities saved successfully.');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const actionMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'submit' | 'approve' | 'reject' }) =>
      api.post(`/stock-counts/${id}/${action}`, {}),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['stock-counts'] });
      queryClient.invalidateQueries({ queryKey: ['stock-count', selectedId] });
      queryClient.invalidateQueries({ queryKey: ['stock'] });
      setErrorMsg('');
      const label =
        variables.action === 'submit'
          ? 'submitted for approval'
          : variables.action === 'approve'
            ? 'approved and stock reconciled'
            : 'rejected';
      showSuccess(`Count session ${label}.`);
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const filteredItems = useMemo(() => {
    if (!selectedCount?.items) return [];
    const q = itemSearchQuery.toLowerCase();
    return selectedCount.items.filter((it) => {
      const pname =
        it.productId && typeof it.productId === 'object'
          ? it.productId.name
          : String(it.productId ?? '');
      return pname.toLowerCase().includes(q);
    });
  }, [selectedCount, itemSearchQuery]);

  return (
    <div className="space-y-6">
      {/* Page Header & Quick Stats + Action Button */}
      <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-600">
            Inventory Audit
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Physical Stock Counts</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Verify physical warehouse quantities against system balances and reconcile variances.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:flex-nowrap">
          {/* Summary Pills */}
          <div className="hidden items-center gap-2.5 md:flex">
            <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-2.5 shadow-sm">
              <div className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                <ClipboardCheck className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">Sessions</p>
                <p className="text-base font-bold text-slate-800">{stats.total}</p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 rounded-2xl border border-amber-200/80 bg-white px-3.5 py-2.5 shadow-sm">
              <div className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <Clock className="h-4 w-4" />
              </div>
              <div className="whitespace-nowrap">
                <p className="text-[10px] font-bold uppercase text-slate-400">Pending Review</p>
                <p className="text-base font-bold text-amber-600">{stats.pendingReview}</p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200/70 bg-white px-3.5 py-2.5 shadow-sm">
              <div className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <FileCheck2 className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">Approved</p>
                <p className="text-base font-bold text-emerald-600">{stats.approved}</p>
              </div>
            </div>
          </div>

          {canCreate && (
            <button
              type="button"
              onClick={() => createMutation.mutate()}
              disabled={products.length === 0 || createMutation.isPending}
              className="btn h-11 flex-none gap-2 whitespace-nowrap rounded-xl border-none bg-teal-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-teal-700 disabled:bg-slate-200 disabled:text-slate-400"
            >
              {createMutation.isPending ? (
                <span className="loading loading-spinner loading-xs" />
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  New Count Session
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Feedback Alerts */}
      {errorMsg && (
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

      {/* Count Sessions Table Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 border-l-4 border-l-teal-500 bg-white shadow-sm">
        {/* Toolbar */}
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-slate-800">Audit Sessions</h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
              {filteredSessions.length}
            </span>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search count # or creator..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="input input-bordered input-sm h-9 w-full rounded-xl pl-9 text-sm sm:w-60 focus:border-teal-500 focus:outline-none"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="select select-bordered select-sm h-9 rounded-xl text-xs font-semibold uppercase text-slate-600 focus:border-teal-500 focus:outline-none"
            >
              <option value="all">All Status</option>
              <option value="draft">Draft</option>
              <option value="submitted">Submitted</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="table w-full">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 pl-6">Count #</th>
                <th className="py-3.5">Created By</th>
                <th className="py-3.5">Status</th>
                <th className="py-3.5">Date</th>
                <th className="py-3.5 pr-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400">
                    <span className="loading loading-spinner loading-md text-teal-600" />
                  </td>
                </tr>
              ) : filteredSessions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                      <ClipboardCheck className="h-6 w-6" />
                    </div>
                    <p className="mt-3 text-sm font-bold text-slate-700">No count sessions found</p>
                    <p className="mt-1 text-xs text-slate-400">
                      {searchQuery || statusFilter !== 'all'
                        ? 'Try clearing your search or status filter.'
                        : 'Click "New Count Session" to start a physical inventory audit.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredSessions.map((c) => {
                  const isSelected = selectedId === c._id;
                  return (
                    <tr
                      key={c._id}
                      className={`transition-colors ${isSelected ? 'bg-teal-50/50' : 'hover:bg-slate-50/80'
                        }`}
                    >
                      <td className="py-3.5 pl-6">
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-bold text-slate-800">
                          <Hash className="h-3.5 w-3.5 text-teal-600" />
                          {c.countNumber}
                        </span>
                      </td>

                      <td className="py-3.5">
                        <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                          <UserIcon className="h-3.5 w-3.5 text-slate-400" />
                          {c.createdBy?.fullName || 'Unknown'}
                        </span>
                      </td>

                      <td className="py-3.5">
                        <StatusBadge status={c.status} />
                      </td>

                      <td className="py-3.5 text-xs font-medium text-slate-500">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          {new Date(c.createdAt).toLocaleDateString()}
                        </span>
                      </td>

                      <td className="py-3.5 pr-6">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedId(c._id);
                              setPhysicalMap({});
                              setItemSearchQuery('');
                            }}
                            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${isSelected
                                ? 'border-teal-600 bg-teal-600 text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700'
                              }`}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            {isSelected ? 'Viewing' : 'View'}
                          </button>

                          {c.status === 'draft' && canCreate && (
                            <button
                              type="button"
                              disabled={actionMutation.isPending}
                              onClick={() => actionMutation.mutate({ id: c._id, action: 'submit' })}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 text-xs font-semibold text-sky-700 transition-colors hover:bg-sky-100"
                            >
                              <Send className="h-3 w-3" />
                              Submit
                            </button>
                          )}

                          {c.status === 'submitted' && canApprove && c.createdBy?._id !== user?._id && (
                            <>
                              <button
                                type="button"
                                disabled={actionMutation.isPending}
                                onClick={() => actionMutation.mutate({ id: c._id, action: 'approve' })}
                                title="Approve count"
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100"
                              >
                                <Check className="h-3.5 w-3.5" />
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={actionMutation.isPending}
                                onClick={() => actionMutation.mutate({ id: c._id, action: 'reject' })}
                                title="Reject count"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-rose-50/70 text-rose-600 transition-colors hover:bg-rose-100"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected Session Detail & Quantity Entry Card */}
      {selectedId && (
        <div className="overflow-hidden rounded-2xl border border-slate-200/90 border-l-4 border-l-emerald-500 bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:px-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
                <ClipboardCheck className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-base font-bold text-slate-900">
                    Session {selectedCount?.countNumber ?? '...'}
                  </h2>
                  {selectedCount && <StatusBadge status={selectedCount.status} />}
                </div>
                <p className="text-xs text-slate-500">
                  {selectedCount?.status === 'draft'
                    ? 'Enter physical counted quantities below and save before submitting.'
                    : 'Review physical count variance against recorded system stock.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Item Search */}
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Filter product..."
                  value={itemSearchQuery}
                  onChange={(e) => setItemSearchQuery(e.target.value)}
                  className="input input-bordered input-sm h-9 w-48 rounded-xl pl-9 text-xs focus:border-teal-500 focus:outline-none"
                />
              </div>

              {selectedCount?.status === 'draft' && canCreate && (
                <button
                  type="button"
                  onClick={() => saveItemsMutation.mutate()}
                  disabled={saveItemsMutation.isPending}
                  className="btn btn-sm h-9 gap-1.5 rounded-xl border-none bg-teal-600 px-4 text-xs font-semibold text-white shadow-sm hover:bg-teal-700"
                >
                  {saveItemsMutation.isPending ? (
                    <span className="loading loading-spinner loading-xs" />
                  ) : (
                    <>
                      <Save className="h-3.5 w-3.5" />
                      Save Counted Quantities
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="btn btn-square btn-ghost btn-sm h-9 w-9 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                title="Close session details"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            {isDetailLoading || !selectedCount ? (
              <div className="flex justify-center py-12">
                <span className="loading loading-spinner loading-md text-teal-600" />
              </div>
            ) : (
              <table className="table w-full">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3.5 pl-6">Product</th>
                    <th className="py-3.5">System Qty</th>
                    <th className="py-3.5">Physical Qty</th>
                    <th className="py-3.5 pr-6 text-right">Variance / Difference</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredItems.map((it) => {
                    const toNum = (v: unknown) =>
                      typeof v === 'object' && v !== null && '$numberDecimal' in v
                        ? Number((v as { $numberDecimal: string }).$numberDecimal)
                        : Number(v ?? 0);
                    const sysQty = toNum(it.systemQuantity);
                    const physQty = toNum(it.physicalQuantity);
                    const pid =
                      it.productId && typeof it.productId === 'object'
                        ? it.productId._id
                        : (it.productId ?? '');
                    const pname =
                      it.productId && typeof it.productId === 'object'
                        ? it.productId.name
                        : pid || 'Unknown';
                    const phys = physicalMap[pid] ?? physQty;
                    const diff = Number((phys - sysQty).toFixed(4));

                    return (
                      <tr key={pid} className="transition-colors hover:bg-slate-50/80">
                        <td className="py-3.5 pl-6 font-bold text-slate-800">{pname}</td>
                        <td className="py-3.5 font-semibold text-slate-600">{sysQty}</td>
                        <td className="py-3.5">
                          {selectedCount.status === 'draft' && canCreate ? (
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              className="input input-bordered input-xs h-9 w-28 rounded-lg font-bold text-slate-800 focus:border-teal-500 focus:outline-none"
                              value={phys}
                              onChange={(e) =>
                                setPhysicalMap({ ...physicalMap, [pid]: Number(e.target.value) })
                              }
                            />
                          ) : (
                            <span className="font-bold text-slate-800">{physQty}</span>
                          )}
                        </td>
                        <td className="py-3.5 pr-6 text-right">
                          <span
                            className={`inline-flex items-center rounded-lg px-2.5 py-1 font-mono text-xs font-bold ${diff === 0
                                ? 'bg-slate-100 text-slate-500'
                                : diff > 0
                                  ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : 'border border-rose-200 bg-rose-50 text-rose-600'
                              }`}
                          >
                            {diff > 0 ? `+${diff}` : diff}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}