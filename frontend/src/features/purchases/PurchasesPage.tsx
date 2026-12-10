import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Coins,
  Eye,
  FileText,
  PackageCheck,
  Plus,
  Receipt,
  Search,
  Send,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { SearchableSelect } from '@/components/common/SearchableSelect';
import { StatusBadge } from '@/components/common/StatusBadge';
import { api, getErrorMessage } from '@/lib/api';
import { PaginatedResponse, Product, Purchase, Supplier, Unit } from '@/types';

interface DraftLine {
  productId: string;
  unitId: string;
  quantity: number;
  unitPrice: number;
}

export function PurchasesPage() {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [discount, setDiscount] = useState(0);
  const [additionalCost, setAdditionalCost] = useState(0);
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [viewPurchaseId, setViewPurchaseId] = useState<string | null>(null);

  // Search & Status Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const { data: purchasesData, isLoading } = useQuery({
    queryKey: ['purchases'],
    queryFn: async () =>
      (await api.get<PaginatedResponse<Purchase>>('/purchases', { params: { limit: 50 } })).data,
  });

  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers-active'],
    queryFn: async () =>
      (
        await api.get<PaginatedResponse<Supplier>>('/suppliers', {
          params: { status: 'active', limit: 100 },
        })
      ).data.data,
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

  const { data: units = [] } = useQuery({
    queryKey: ['units-active'],
    queryFn: async () =>
      (
        await api.get<PaginatedResponse<Unit>>('/units', {
          params: { status: 'active', limit: 100 },
        })
      ).data.data,
  });

  const {
    data: viewPurchase,
    isLoading: isPurchaseDetailsLoading,
    error: purchaseDetailsError,
  } = useQuery({
    queryKey: ['purchase-detail', viewPurchaseId],
    queryFn: async () =>
      (await api.get<{ data: Purchase }>(`/purchases/${viewPurchaseId}`)).data.data,
    enabled: Boolean(viewPurchaseId),
  });

  const purchases = purchasesData?.data ?? [];

  const stats = useMemo(() => {
    const totalOrders = purchases.length;
    const receivedCount = purchases.filter((p) => p.status === 'received').length;
    const totalSpend = purchases
      .filter((p) => p.status === 'received')
      .reduce((sum, p) => sum + (p.totalAmount || 0), 0);
    return { totalOrders, receivedCount, totalSpend };
  }, [purchases]);

  const filteredPurchases = useMemo(() => {
    return purchases.filter((p) => {
      const q = searchQuery.toLowerCase();
      const supplierName = typeof p.supplierId === 'object' ? p.supplierId?.name ?? '' : '';
      const matchesSearch =
        p.purchaseNumber.toLowerCase().includes(q) || supplierName.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'all' || p.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [purchases, searchQuery, statusFilter]);

  const showSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  const createMutation = useMutation({
    mutationFn: () =>
      api.post('/purchases', {
        supplierId,
        items: lines,
        discount,
        additionalCost,
        notes,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['purchases'] });
      setModalOpen(false);
      setLines([]);
      setErrorMsg('');
      showSuccess('Purchase order draft created successfully.');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const actionMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'submit' | 'receive' | 'cancel' }) =>
      api.post(`/purchases/${id}/${action}`),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['purchases'] });
      queryClient.invalidateQueries({ queryKey: ['stock'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      setErrorMsg('');
      const label =
        variables.action === 'submit'
          ? 'submitted'
          : variables.action === 'receive'
            ? 'received into stock'
            : 'cancelled';
      showSuccess(`Purchase order ${label} successfully.`);
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const openModal = () => {
    setErrorMsg('');
    setSupplierId(suppliers[0]?._id ?? '');
    setDiscount(0);
    setAdditionalCost(0);
    setNotes('');
    setLines(
      products[0]
        ? [
          {
            productId: products[0]._id,
            unitId: typeof products[0].unitId === 'object' ? products[0].unitId._id : '',
            quantity: 1,
            unitPrice: products[0].purchasePrice,
          },
        ]
        : [],
    );
    setModalOpen(true);
  };

  const subtotal = lines.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0);
  const totalAmount = Math.max(0, subtotal - discount + additionalCost);
  const getUnitSymbol = (unitId: string) => units.find((unit) => unit._id === unitId)?.symbol ?? '';
  const getProductUnits = (product?: Product) => {
    if (!product) return [];
    const unitIds = [
      typeof product.unitId === 'object' ? product.unitId._id : product.unitId,
      ...(product.additionalUnitIds ?? []).map((unit) =>
        typeof unit === 'object' ? unit._id : unit,
      ),
    ];
    return units.filter((unit) => unitIds.includes(unit._id));
  };

  return (
    <div className="space-y-6">
      {/* Page Header & Quick Stats */}
      <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-600">
            Procurement & Stock-In
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Purchases</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Create, submit, and receive supplier purchase orders. Showing latest 50 records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:flex-nowrap">
          {/* Summary Pills */}
          <div className="hidden items-center gap-2.5 sm:flex">
            <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-2.5 shadow-sm">
              <div className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                <ShoppingBag className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">Orders</p>
                <p className="text-base font-bold text-slate-800">{stats.totalOrders}</p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200/70 bg-white px-3.5 py-2.5 shadow-sm">
              <div className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <PackageCheck className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">Received</p>
                <p className="text-base font-bold text-emerald-600">{stats.receivedCount}</p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 rounded-2xl border border-teal-200/70 bg-white px-3.5 py-2.5 shadow-sm">
              <div className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-teal-50 text-teal-600">
                <Coins className="h-4 w-4" />
              </div>
              <div className="whitespace-nowrap">
                <p className="text-[10px] font-bold uppercase text-slate-400">Received Spend</p>
                <p className="text-base font-bold text-teal-700">
                  Tk {stats.totalSpend.toLocaleString()}
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={openModal}
            className="btn h-11 flex-none gap-2 whitespace-nowrap rounded-xl border-none bg-teal-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-teal-700"
          >
            <Plus className="h-4 w-4" />
            New Purchase
          </button>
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

      {/* Purchases Table Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 border-l-4 border-l-teal-500 bg-white shadow-sm">
        {/* Toolbar: Search & Filter */}
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-slate-800">Purchase Orders</h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
              {filteredPurchases.length}
            </span>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search PO # or supplier..."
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
              <option value="draft">Draft</option>
              <option value="submitted">Submitted</option>
              <option value="approved">Approved</option>
              <option value="received">Received</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="table w-full">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 pl-6">PO Number</th>
                <th className="py-3.5">Supplier</th>
                <th className="py-3.5">Items</th>
                <th className="py-3.5">Total Amount</th>
                <th className="py-3.5">Status</th>
                <th className="py-3.5">Date</th>
                <th className="py-3.5 pr-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <span className="loading loading-spinner loading-md text-teal-600" />
                  </td>
                </tr>
              ) : filteredPurchases.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                      <ShoppingCart className="h-6 w-6" />
                    </div>
                    <p className="mt-3 text-sm font-bold text-slate-700">No purchase orders found</p>
                    <p className="mt-1 text-xs text-slate-400">
                      {searchQuery || statusFilter !== 'all'
                        ? 'Try clearing your search or status filter.'
                        : 'Click "New Purchase" to create your first supplier order.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredPurchases.map((p) => (
                  <tr key={p._id} className="transition-colors hover:bg-slate-50/80">
                    {/* PO # */}
                    <td className="py-3.5 pl-6">
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-bold text-slate-800">
                        <Receipt className="h-3.5 w-3.5 text-teal-600" />
                        {p.purchaseNumber}
                      </span>
                    </td>

                    {/* Supplier */}
                    <td className="py-3.5 font-semibold text-slate-800">
                      {typeof p.supplierId === 'object' ? p.supplierId?.name : '-'}
                    </td>

                    {/* Items count */}
                    <td className="py-3.5">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                        {p.items.length} {p.items.length === 1 ? 'item' : 'items'}
                      </span>
                    </td>

                    {/* Total Amount */}
                    <td className="py-3.5 font-bold text-slate-900">
                      Tk {p.totalAmount.toFixed(2)}
                    </td>

                    {/* Status */}
                    <td className="py-3.5">
                      <StatusBadge status={p.status} />
                    </td>

                    {/* Date */}
                    <td className="py-3.5 text-xs font-medium text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        {new Date(p.createdAt).toLocaleDateString()}
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 pr-6">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewPurchaseId(p._id)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700"
                          title="View purchase details"
                          aria-label={`View purchase ${p.purchaseNumber}`}
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>

                        {p.status === 'draft' && (
                          <button
                            type="button"
                            disabled={actionMutation.isPending}
                            onClick={() => actionMutation.mutate({ id: p._id, action: 'submit' })}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 text-xs font-semibold text-sky-700 transition-colors hover:bg-sky-100"
                          >
                            <Send className="h-3 w-3" />
                            Submit
                          </button>
                        )}

                        {(p.status === 'submitted' || p.status === 'approved') && (
                          <button
                            type="button"
                            disabled={actionMutation.isPending}
                            onClick={() => actionMutation.mutate({ id: p._id, action: 'receive' })}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100"
                          >
                            <PackageCheck className="h-3.5 w-3.5" />
                            Receive
                          </button>
                        )}

                        {['draft', 'submitted'].includes(p.status) && (
                          <button
                            type="button"
                            disabled={actionMutation.isPending}
                            onClick={() => actionMutation.mutate({ id: p._id, action: 'cancel' })}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-rose-50/70 text-rose-600 transition-colors hover:bg-rose-100"
                            title="Cancel order"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Purchase Order Modal */}
      {modalOpen && (
        <dialog className="modal modal-open">
          <div className="modal-box max-w-3xl rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
                  <ShoppingCart className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Create Purchase Order</h3>
                  <p className="text-xs text-slate-500">Save as a draft order before submitting</p>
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
            <div className="max-h-[75vh] space-y-5 overflow-y-auto p-6">
              {errorMsg && (
                <div role="alert" className="alert alert-error rounded-xl py-2.5 text-sm">
                  {errorMsg}
                </div>
              )}

              {/* Supplier Selection */}
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                  <Building2 className="h-3.5 w-3.5 text-teal-600" />
                  Select Supplier <span className="text-rose-500">*</span>
                </label>
                <select
                  className="select select-bordered select-sm h-10 w-full rounded-xl text-sm font-medium focus:border-teal-500 focus:outline-none"
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                >
                  {suppliers.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Line Items Section */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    Order Line Items ({lines.length})
                  </span>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-700 transition-colors hover:bg-teal-100"
                    onClick={() =>
                      products[0] &&
                      setLines([
                        ...lines,
                        {
                          productId: products[0]._id,
                          unitId:
                            typeof products[0].unitId === 'object' ? products[0].unitId._id : '',
                          quantity: 1,
                          unitPrice: products[0].purchasePrice,
                        },
                      ])
                    }
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Item
                  </button>
                </div>

                <div className="space-y-2.5">
                  {lines.map((line, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-2 items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 sm:grid-cols-12"
                    >
                      <div className="col-span-2 sm:col-span-5">
                        <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400 sm:hidden">
                          Product
                        </label>
                        <SearchableSelect
                          value={line.productId}
                          buttonClassName="h-9 rounded-lg text-xs"
                          placeholder="Select product..."
                          searchPlaceholder="Search product by name or SKU..."
                          options={products.map((p) => {
                            const productUnits = getProductUnits(p)
                              .map((unit) => unit.symbol)
                              .join(' / ');
                            return {
                              value: p._id,
                              label: `${p.sku} - ${p.name} (${productUnits})`,
                              searchText: `${p.sku} ${p.name}`,
                            };
                          })}
                          onChange={(selectedId) => {
                            const prod = products.find((p) => p._id === selectedId);
                            const copy = [...lines];
                            copy[idx] = {
                              ...copy[idx],
                              productId: selectedId,
                              unitId:
                                prod && typeof prod.unitId === 'object' ? prod.unitId._id : '',
                              unitPrice: prod?.purchasePrice ?? copy[idx].unitPrice,
                            };
                            setLines(copy);
                          }}
                        />
                      </div>

                      <div className="col-span-1 sm:col-span-2">
                        <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400 sm:hidden">
                          Qty
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          aria-label={`Quantity in ${getUnitSymbol(line.unitId)}`}
                          className="input input-bordered input-xs h-9 w-full rounded-lg bg-white text-xs font-semibold focus:border-teal-500 focus:outline-none"
                          value={line.quantity}
                          onChange={(e) => {
                            const copy = [...lines];
                            copy[idx].quantity = Number(e.target.value);
                            setLines(copy);
                          }}
                        />
                      </div>

                      <div className="col-span-1 sm:col-span-2">
                        <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400 sm:hidden">
                          Unit
                        </label>
                        <select
                          className="select select-bordered select-xs h-9 w-full rounded-lg bg-white font-mono text-xs font-bold focus:border-teal-500 focus:outline-none"
                          aria-label="Purchase unit"
                          value={line.unitId}
                          onChange={(e) => {
                            const copy = [...lines];
                            copy[idx].unitId = e.target.value;
                            setLines(copy);
                          }}
                        >
                          {getProductUnits(
                            products.find((product) => product._id === line.productId),
                          ).map((unit) => (
                            <option key={unit._id} value={unit._id}>
                              {unit.symbol}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="col-span-1 sm:col-span-2">
                        <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400 sm:hidden">
                          Unit Price
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          aria-label={`Unit price per ${getUnitSymbol(line.unitId)}`}
                          className="input input-bordered input-xs h-9 w-full rounded-lg bg-white text-xs font-semibold focus:border-teal-500 focus:outline-none"
                          value={line.unitPrice}
                          onChange={(e) => {
                            const copy = [...lines];
                            copy[idx].unitPrice = Number(e.target.value);
                            setLines(copy);
                          }}
                        />
                      </div>

                      <div className="col-span-1 flex justify-end sm:col-span-1">
                        <button
                          type="button"
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-500 transition-colors hover:bg-rose-50"
                          onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                          title="Remove item"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Discount, Additional Cost & Notes */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                    Discount (Tk)
                  </label>
                  <input
                    type="number"
                    min="0"
                    className="input input-bordered input-sm h-10 w-full rounded-xl text-sm focus:border-teal-500 focus:outline-none"
                    value={discount}
                    onChange={(e) => setDiscount(Number(e.target.value))}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                    Additional Cost (Tk)
                  </label>
                  <input
                    type="number"
                    min="0"
                    className="input input-bordered input-sm h-10 w-full rounded-xl text-sm focus:border-teal-500 focus:outline-none"
                    value={additionalCost}
                    onChange={(e) => setAdditionalCost(Number(e.target.value))}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                  <FileText className="h-3.5 w-3.5 text-slate-400" />
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  placeholder="Delivery instructions or invoice reference..."
                  className="input input-bordered input-sm h-10 w-full rounded-xl text-sm focus:border-teal-500 focus:outline-none"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              {/* Summary Box */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-teal-200/70 bg-teal-50/50 px-5 py-3.5 text-sm">
                <span className="font-medium text-slate-600">
                  Subtotal: <strong className="text-slate-800">Tk {subtotal.toFixed(2)}</strong>
                </span>
                <span className="text-base font-extrabold text-teal-700">
                  Total Payable: Tk {totalAmount.toFixed(2)}
                </span>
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
                disabled={!supplierId || lines.length === 0 || createMutation.isPending}
                className="btn btn-sm h-10 gap-1.5 rounded-xl border-none bg-teal-600 px-5 text-sm font-semibold text-white shadow-sm hover:bg-teal-700 disabled:bg-slate-200 disabled:text-slate-400"
              >
                {createMutation.isPending ? (
                  <span className="loading loading-spinner loading-xs" />
                ) : (
                  <>
                    <Check className="h-4 w-4" /> Save Draft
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

      {/* View Purchase Details Modal */}
      {viewPurchaseId && (
        <dialog className="modal modal-open">
          <div className="modal-box max-w-3xl rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
                  <Receipt className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Purchase Order Details</h3>
                  {viewPurchase && (
                    <p className="font-mono text-xs font-semibold text-teal-600">
                      {viewPurchase.purchaseNumber}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewPurchaseId(null)}
                className="btn btn-square btn-ghost btn-sm text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6">
              {isPurchaseDetailsLoading ? (
                <div className="flex justify-center py-10">
                  <span className="loading loading-spinner loading-md text-teal-600" />
                </div>
              ) : purchaseDetailsError ? (
                <div className="alert alert-error rounded-xl text-sm">
                  {getErrorMessage(purchaseDetailsError)}
                </div>
              ) : !viewPurchase ? (
                <p className="text-sm text-slate-500">Purchase details are unavailable.</p>
              ) : (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-4 text-sm sm:grid-cols-2">
                    <div>
                      <span className="text-xs font-bold uppercase text-slate-400">PO Number</span>
                      <p className="mt-0.5 font-mono font-bold text-slate-800">
                        {viewPurchase.purchaseNumber}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs font-bold uppercase text-slate-400">Supplier</span>
                      <p className="mt-0.5 font-bold text-slate-800">
                        {typeof viewPurchase.supplierId === 'object'
                          ? viewPurchase.supplierId.name
                          : '-'}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs font-bold uppercase text-slate-400">Status</span>
                      <div className="mt-1">
                        <StatusBadge status={viewPurchase.status} />
                      </div>
                    </div>
                    <div>
                      <span className="text-xs font-bold uppercase text-slate-400">Created Date</span>
                      <p className="mt-0.5 font-medium text-slate-700">
                        {new Date(viewPurchase.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-slate-200/80">
                    <table className="table table-sm w-full">
                      <thead>
                        <tr className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                          <th className="py-3">Product</th>
                          <th className="py-3">Quantity</th>
                          <th className="py-3">Unit Price</th>
                          <th className="py-3 text-right">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {viewPurchase.items.map((item, index) => {
                          const product =
                            typeof item.productId === 'object' ? item.productId : null;
                          const unitSymbol =
                            item.unitId && typeof item.unitId === 'object'
                              ? item.unitId.symbol
                              : product?.unitId && typeof product.unitId === 'object'
                                ? product.unitId.symbol
                                : '';
                          return (
                            <tr key={`${viewPurchase._id}-${index}`}>
                              <td className="font-semibold text-slate-800">
                                {product ? `${product.sku} - ${product.name}` : 'Product'}
                              </td>
                              <td className="font-medium text-slate-700">
                                {item.quantity}{' '}
                                <span className="font-mono text-xs text-slate-500">
                                  {unitSymbol}
                                </span>
                              </td>
                              <td className="text-slate-600">Tk {item.unitPrice.toFixed(2)}</td>
                              <td className="text-right font-bold text-slate-800">
                                Tk {item.subtotal.toFixed(2)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 rounded-2xl border border-slate-100 bg-slate-50/70 p-4 text-sm">
                    <p className="text-slate-600">
                      Subtotal: <strong className="text-slate-800">Tk {viewPurchase.subtotal.toFixed(2)}</strong>
                    </p>
                    <p className="text-slate-600">
                      Discount: <strong className="text-slate-800">Tk {viewPurchase.discount.toFixed(2)}</strong>
                    </p>
                    <p className="text-slate-600">
                      Additional Cost:{' '}
                      <strong className="text-slate-800">
                        Tk {viewPurchase.additionalCost.toFixed(2)}
                      </strong>
                    </p>
                    <div className="mt-1 border-t border-slate-200 pt-1.5 text-base font-extrabold text-teal-700">
                      Total: Tk {viewPurchase.totalAmount.toFixed(2)}
                    </div>
                  </div>

                  {viewPurchase.notes && (
                    <div className="rounded-xl border border-amber-200/70 bg-amber-50/50 px-4 py-3 text-xs text-slate-700">
                      <span className="font-bold uppercase text-amber-800">Notes: </span>
                      {viewPurchase.notes}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex justify-end border-t border-slate-100 bg-slate-50/70 px-6 py-3.5">
              <button
                type="button"
                className="btn btn-sm h-9 rounded-xl border-slate-200 bg-white px-5 text-slate-700 hover:bg-slate-100"
                onClick={() => setViewPurchaseId(null)}
              >
                Close
              </button>
            </div>
          </div>
          <form method="dialog" className="modal-backdrop bg-slate-900/40 backdrop-blur-[1px]">
            <button onClick={() => setViewPurchaseId(null)}>close</button>
          </form>
        </dialog>
      )}
    </div>
  );
}