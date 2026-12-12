import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowLeftRight,
  ArrowUpCircle,
  Calendar,
  Check,
  CheckCircle2,
  Coins,
  FileText,
  Layers,
  Package,
  PackageX,
  Search,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { SearchableSelect } from '@/components/common/SearchableSelect';
import { StatusBadge } from '@/components/common/StatusBadge';
import { useAuth } from '@/features/auth/AuthContext';
import { api, getErrorMessage } from '@/lib/api';
import { Category, PaginatedResponse, StockItem, StockMovement, Unit } from '@/types';

const STOCK_IN_REASONS = [
  'Opening stock',
  'Return to inventory',
  'Purchase received',
  'Prepared / cut product',
  'Approved adjustment',
  'Other authorized addition',
];

const STOCK_OUT_REASONS = [
  'Internal consumption',
  'Damaged stock',
  'Expired stock',
  'Authorized disposal',
  'Other approved removal',
];

export function StockPage() {
  const { hasRole } = useAuth();
  const canOperate = hasRole('admin', 'stock_manager');
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'balances' | 'movements'>('balances');
  const [modalMode, setModalMode] = useState<'in' | 'out' | null>(null);
  const [productId, setProductId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [unitPrice, setUnitPrice] = useState(0);
  const [entryDate, setEntryDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Search & Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [stockStateFilter, setStockStateFilter] = useState<'all' | 'in_stock' | 'low_stock' | 'out_of_stock'>('all');
  const [movementTypeFilter, setMovementTypeFilter] = useState<string>('all');

  const { data: stockData, isLoading } = useQuery({
    queryKey: ['stock'],
    queryFn: async () =>
      (await api.get<PaginatedResponse<StockItem>>('/stock', { params: { limit: 100 } })).data,
  });

  const { data: movementsData, isLoading: movementsLoading } = useQuery({
    queryKey: ['stock-movements'],
    queryFn: async () =>
      (await api.get<PaginatedResponse<StockMovement>>('/stock/movements', { params: { limit: 50 } }))
        .data,
    enabled: tab === 'movements',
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

  const { data: categories = [] } = useQuery({
    queryKey: ['categories-active'],
    queryFn: async () =>
      (
        await api.get<PaginatedResponse<Category>>('/categories', {
          params: { status: 'active', limit: 100 },
        })
      ).data.data,
  });

  const stockItems = stockData?.data ?? [];
  const movements = movementsData?.data ?? [];

  const stats = useMemo(() => {
    const totalItems = stockItems.length;
    const lowOrOut = stockItems.filter((item) => item.isLowStock || item.isOutOfStock).length;
    const totalValuation = stockItems.reduce((sum, item) => sum + (item.stockValue || 0), 0);
    return { totalItems, lowOrOut, totalValuation };
  }, [stockItems]);

  const filteredStock = useMemo(() => {
    return stockItems.filter((item) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        (item.category?.name && item.category.name.toLowerCase().includes(q));

      const itemState = item.isOutOfStock
        ? 'out_of_stock'
        : item.isLowStock
          ? 'low_stock'
          : 'in_stock';
      const matchesCategory =
        categoryFilter === 'all' || item.category?._id === categoryFilter;
      const matchesState = stockStateFilter === 'all' || itemState === stockStateFilter;
      return matchesSearch && matchesCategory && matchesState;
    });
  }, [stockItems, searchQuery, categoryFilter, stockStateFilter]);

  const filteredMovements = useMemo(() => {
    return movements.filter((m) => {
      const q = searchQuery.toLowerCase();
      const productName =
        m.productId && typeof m.productId === 'object' ? m.productId.name : '';
      const matchesSearch =
        productName.toLowerCase().includes(q) ||
        (m.reason && m.reason.toLowerCase().includes(q)) ||
        (m.createdBy?.fullName && m.createdBy.fullName.toLowerCase().includes(q));
      const matchesType = movementTypeFilter === 'all' || m.movementType === movementTypeFilter;
      return matchesSearch && matchesType;
    });
  }, [movements, searchQuery, movementTypeFilter]);

  const selectedStockItem = stockItems.find((item) => item.productId === productId);
  const allowedUnitIds = selectedStockItem?.allowedUnits?.map((unit) =>
    typeof unit === 'object' ? unit._id : unit,
  );
  const availableUnits =
    modalMode === 'in'
      ? units
      : units.filter((unit) =>
          allowedUnitIds
            ? allowedUnitIds.includes(unit._id)
            : unit._id ===
              (selectedStockItem?.unit && typeof selectedStockItem.unit === 'object'
                ? selectedStockItem.unit._id
                : ''),
        );
  const selectedUnit = availableUnits.find((unit) => unit._id === unitId)?.symbol ?? '';

  const submitMutation = useMutation({
    mutationFn: () => {
      const endpoint = modalMode === 'in' ? '/stock/in' : '/stock/out';
      const movementType =
        reason.toLowerCase().includes('damaged')
          ? 'damaged_out'
          : reason.toLowerCase().includes('expired')
            ? 'expired_out'
            : 'stock_out';
      return api.post(endpoint, {
        productId,
        unitId,
        quantity,
        ...(modalMode === 'in' ? { unitPrice } : {}),
        reason,
        notes,
        entryDate: entryDate || undefined,
        ...(modalMode === 'out' ? { movementType } : {}),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['stock'] });
      queryClient.invalidateQueries({ queryKey: ['stock-movements'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      setSuccessMsg(
        modalMode === 'in'
          ? 'Stock-in movement recorded successfully.'
          : 'Stock-out / loss recorded successfully.',
      );
      setModalMode(null);
      setErrorMsg('');
      setTimeout(() => setSuccessMsg(''), 4000);
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const openModal = (mode: 'in' | 'out', defaultProductId?: string) => {
    setErrorMsg('');
    setModalMode(mode);
    const initialProductId = defaultProductId || stockItems[0]?.productId || '';
    const initialProduct = stockItems.find((item) => item.productId === initialProductId);
    setProductId(initialProductId);
    setUnitId(
      typeof initialProduct?.unit === 'object' && initialProduct.unit
        ? initialProduct.unit._id
        : '',
    );
    setQuantity(1);
    setUnitPrice(initialProduct?.purchasePrice ?? 0);
    setEntryDate(new Date().toISOString().split('T')[0]);
    setReason(mode === 'in' ? STOCK_IN_REASONS[0] : STOCK_OUT_REASONS[0]);
    setNotes('');
  };

  return (
    <div className="space-y-6">
      {/* Page Header & Quick Stats + Action Buttons */}
      <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-600">
            Inventory Control
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Stock & Movements</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Monitor live stock balances, stock-in, stock-out, damaged, and expired logs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:flex-nowrap">
          {/* Summary Pills */}
          <div className="hidden items-center gap-2.5 md:flex">
            <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-2.5 shadow-sm">
              <div className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                <Layers className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">Tracked</p>
                <p className="text-base font-bold text-slate-800">{stats.totalItems}</p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 rounded-2xl border border-amber-200/80 bg-white px-3.5 py-2.5 shadow-sm">
              <div className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div className="whitespace-nowrap">
                <p className="text-[10px] font-bold uppercase text-slate-400">Low / Out</p>
                <p className="text-base font-bold text-amber-600">{stats.lowOrOut}</p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 rounded-2xl border border-teal-200/70 bg-white px-3.5 py-2.5 shadow-sm">
              <div className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-teal-50 text-teal-600">
                <Coins className="h-4 w-4" />
              </div>
              <div className="whitespace-nowrap">
                <p className="text-[10px] font-bold uppercase text-slate-400">Stock Value</p>
                <p className="text-base font-bold text-teal-700">
                  Tk {stats.totalValuation.toLocaleString()}
                </p>
              </div>
            </div>
          </div>

          {canOperate && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openModal('in')}
                className="btn h-11 flex-none gap-1.5 whitespace-nowrap rounded-xl border-none bg-teal-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-teal-700"
              >
                <ArrowDownCircle className="h-4 w-4" />
                Stock-In
              </button>
              <button
                type="button"
                onClick={() => openModal('out')}
                className="btn h-11 flex-none gap-1.5 whitespace-nowrap rounded-xl border border-amber-200 bg-amber-50 px-4 text-sm font-semibold text-amber-800 shadow-sm hover:bg-amber-100"
              >
                <ArrowUpCircle className="h-4 w-4 text-amber-600" />
                Stock-Out / Loss
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Feedback Alerts */}
      {errorMsg && !modalMode && (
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

      {/* Segmented View Switcher */}
      <div className="inline-flex rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-sm">
        <button
          type="button"
          onClick={() => {
            setTab('balances');
            setSearchQuery('');
          }}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-wide transition-all ${tab === 'balances'
              ? 'bg-teal-600 text-white shadow-sm'
              : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
            }`}
        >
          <Package className="h-4 w-4" />
          Current Stock
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('movements');
            setSearchQuery('');
          }}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-wide transition-all ${tab === 'movements'
              ? 'bg-teal-600 text-white shadow-sm'
              : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
            }`}
        >
          <ArrowLeftRight className="h-4 w-4" />
          Movement Ledger
        </button>
      </div>

      {/* Tab 1: Current Stock Balances */}
      {tab === 'balances' ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200/90 border-l-4 border-l-teal-500 bg-white shadow-sm">
          {/* Toolbar */}
          <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:px-6">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-800">Live Stock Balances</h2>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
                {filteredStock.length}
              </span>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search SKU, product, category..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="input input-bordered input-sm h-9 w-full rounded-xl pl-9 text-sm sm:w-64 focus:border-teal-500 focus:outline-none"
                />
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="select select-bordered select-sm h-9 rounded-xl text-xs font-semibold uppercase text-slate-600 focus:border-teal-500 focus:outline-none"
              >
                <option value="all">All Categories</option>
                {categories.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>

              <select
                value={stockStateFilter}
                onChange={(e) =>
                  setStockStateFilter(
                    e.target.value as 'all' | 'in_stock' | 'low_stock' | 'out_of_stock',
                  )
                }
                className="select select-bordered select-sm h-9 rounded-xl text-xs font-semibold uppercase text-slate-600 focus:border-teal-500 focus:outline-none"
              >
                <option value="all">All States</option>
                <option value="in_stock">In Stock</option>
                <option value="low_stock">Low Stock</option>
                <option value="out_of_stock">Out of Stock</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="table w-full">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 pl-6">SKU</th>
                  <th className="py-3.5">Product</th>
                  <th className="py-3.5">Category</th>
                  <th className="py-3.5">Available</th>
                  <th className="py-3.5">Min Level</th>
                  <th className="py-3.5">Stock Value</th>
                  <th className="py-3.5">State</th>
                  {canOperate && <th className="py-3.5 pr-6 text-right">Quick Adjust</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {isLoading ? (
                  <tr>
                    <td colSpan={canOperate ? 8 : 7} className="py-12 text-center text-slate-400">
                      <span className="loading loading-spinner loading-md text-teal-600" />
                    </td>
                  </tr>
                ) : filteredStock.length === 0 ? (
                  <tr>
                    <td colSpan={canOperate ? 8 : 7} className="py-12 text-center">
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                        <PackageX className="h-6 w-6" />
                      </div>
                      <p className="mt-3 text-sm font-bold text-slate-700">No stock items found</p>
                      <p className="mt-1 text-xs text-slate-400">
                        Try clearing your search or stock state filter.
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredStock.map((item) => (
                    <tr key={item.productId} className="transition-colors hover:bg-slate-50/80">
                      <td className="py-3.5 pl-6">
                        <span className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-xs font-bold text-slate-700">
                          {item.sku}
                        </span>
                      </td>
                      <td className="py-3.5 font-bold text-slate-800">{item.name}</td>
                      <td className="py-3.5 text-slate-600">
                        {item.category?.name || <span className="text-slate-400">-</span>}
                      </td>
                      <td className="py-3.5 font-bold text-teal-700">
                        {(item.balances ?? [])
                          .map((balance) => {
                            const symbol =
                              balance.unit && typeof balance.unit === 'object'
                                ? balance.unit.symbol
                                : '';
                            return `${balance.quantity} ${symbol}`;
                          })
                          .join(' / ')}
                      </td>
                      <td className="py-3.5 text-slate-500">
                        {item.minimumStock}{' '}
                        <span className="font-mono text-xs">{item.unit?.symbol}</span>
                      </td>
                      <td className="py-3.5 font-semibold text-slate-800">
                        Tk {item.stockValue.toFixed(2)}
                      </td>
                      <td className="py-3.5">
                        <StatusBadge
                          status={
                            item.isOutOfStock
                              ? 'out_of_stock'
                              : item.isLowStock
                                ? 'low_stock'
                                : 'in_stock'
                          }
                        />
                      </td>
                      {canOperate && (
                        <td className="py-3.5 pr-6 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openModal('in', item.productId)}
                              title="Quick Stock-In"
                              className="inline-flex h-7 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100"
                            >
                              + In
                            </button>
                            <button
                              type="button"
                              onClick={() => openModal('out', item.productId)}
                              title="Quick Stock-Out"
                              className="inline-flex h-7 items-center gap-1 rounded-lg border border-amber-200 bg-amber-50/70 px-2 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100"
                            >
                              - Out
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Tab 2: Movement Ledger */
        <div className="overflow-hidden rounded-2xl border border-slate-200/90 border-l-4 border-l-teal-500 bg-white shadow-sm">
          {/* Toolbar */}
          <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:px-6">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-800">Movement Ledger</h2>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
                {filteredMovements.length}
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
                value={movementTypeFilter}
                onChange={(e) => setMovementTypeFilter(e.target.value)}
                className="select select-bordered select-sm h-9 rounded-xl text-xs font-semibold uppercase text-slate-600 focus:border-teal-500 focus:outline-none"
              >
                <option value="all">All Types</option>
                <option value="stock_in">Stock In</option>
                <option value="opening_stock">Opening Stock</option>
                <option value="stock_out">Stock Out</option>
                <option value="damaged_out">Damaged Out</option>
                <option value="expired_out">Expired Out</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="table w-full">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 pl-6">Date & Time</th>
                  <th className="py-3.5">Product</th>
                  <th className="py-3.5">Movement Type</th>
                  <th className="py-3.5">Quantity</th>
                  <th className="py-3.5">Reason</th>
                  <th className="py-3.5 pr-6 text-right">Recorded By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {movementsLoading ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400">
                      <span className="loading loading-spinner loading-md text-teal-600" />
                    </td>
                  </tr>
                ) : filteredMovements.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center">
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                        <ArrowLeftRight className="h-6 w-6" />
                      </div>
                      <p className="mt-3 text-sm font-bold text-slate-700">No movements found</p>
                      <p className="mt-1 text-xs text-slate-400">
                        No stock movement entries matched your search or filter.
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredMovements.map((m) => {
                    const qty =
                      typeof m.quantity === 'object' &&
                        m.quantity !== null &&
                        '$numberDecimal' in m.quantity
                        ? Number((m.quantity as { $numberDecimal: string }).$numberDecimal)
                        : m.quantity;
                    const productName =
                      m.productId && typeof m.productId === 'object'
                        ? m.productId.name
                        : (m.productId ?? 'Unknown');
                    const unit =
                      m.unitId && typeof m.unitId === 'object'
                        ? m.unitId.symbol
                        : m.productId &&
                          typeof m.productId === 'object' &&
                          m.productId.unitId &&
                          typeof m.productId.unitId === 'object'
                          ? m.productId.unitId.symbol
                          : '';
                    return (
                      <tr key={m._id} className="transition-colors hover:bg-slate-50/80">
                        <td className="py-3.5 pl-6 text-xs font-medium text-slate-500">
                          <span className="inline-flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-slate-400" />
                            {new Date(m.createdAt).toLocaleString()}
                          </span>
                        </td>
                        <td className="py-3.5 font-bold text-slate-800">{productName}</td>
                        <td className="py-3.5">
                          <StatusBadge status={m.movementType} />
                        </td>
                        <td className="py-3.5 font-bold text-slate-800">
                          {qty} <span className="font-mono text-xs text-slate-500">{unit}</span>
                        </td>
                        <td className="py-3.5 text-slate-600">{m.reason}</td>
                        <td className="py-3.5 pr-6 text-right">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                            <UserIcon className="h-3.5 w-3.5 text-slate-400" />
                            {m.createdBy?.fullName || 'System'}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Stock-In / Stock-Out Modal */}
      {modalMode && (
        <dialog className="modal modal-open">
          <div className="modal-box max-w-lg rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${modalMode === 'in'
                      ? 'bg-teal-50 text-teal-600'
                      : 'bg-amber-50 text-amber-600'
                    }`}
                >
                  {modalMode === 'in' ? (
                    <ArrowDownCircle className="h-5 w-5" />
                  ) : (
                    <ArrowUpCircle className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    {modalMode === 'in' ? 'Record Stock-In' : 'Record Stock-Out / Loss'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {modalMode === 'in'
                      ? 'Add inventory quantity to an existing product'
                      : 'Deduct used, damaged, or expired stock quantity'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalMode(null)}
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
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                  Product <span className="text-rose-500">*</span>
                </label>
                <SearchableSelect
                  value={productId}
                  buttonClassName="h-10 rounded-xl text-sm"
                  placeholder="Select product..."
                  searchPlaceholder="Search product by name, SKU, or category..."
                  options={stockItems.map((item) => {
                    const avail = (item.balances ?? [])
                      .map((balance) => {
                        const symbol =
                          balance.unit && typeof balance.unit === 'object'
                            ? balance.unit.symbol
                            : '';
                        return `${balance.quantity} ${symbol}`;
                      })
                      .join(' / ');
                    return {
                      value: item.productId,
                      label: `${item.sku} - ${item.name} (Avail: ${avail})`,
                      searchText: `${item.sku} ${item.name} ${item.category?.name ?? ''}`,
                    };
                  })}
                  onChange={(selectedId) => {
                    const selectedProduct = stockItems.find(
                      (item) => item.productId === selectedId,
                    );
                    setProductId(selectedId);
                    setUnitId(
                      typeof selectedProduct?.unit === 'object' && selectedProduct.unit
                        ? selectedProduct.unit._id
                        : '',
                    );
                    setUnitPrice(selectedProduct?.purchasePrice ?? 0);
                  }}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                    Unit <span className="text-rose-500">*</span>
                  </label>
                  <select
                    className="select select-bordered select-sm h-10 w-full rounded-xl text-sm font-medium focus:border-teal-500 focus:outline-none"
                    value={unitId}
                    onChange={(event) => setUnitId(event.target.value)}
                  >
                    {availableUnits.map((unit) => (
                      <option key={unit._id} value={unit._id}>
                        {unit.name} ({unit.symbol})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                    Quantity ({modalMode === 'in' ? 'Add' : 'Deduct'}){' '}
                    {selectedUnit && <span className="font-mono text-teal-600">[{selectedUnit}]</span>}{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    className="input input-bordered input-sm h-10 w-full rounded-xl text-sm font-bold focus:border-teal-500 focus:outline-none"
                    value={quantity}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                  />
                </div>
              </div>

              {modalMode === 'in' && (
                <div className="grid grid-cols-1 gap-4 rounded-xl border border-teal-100 bg-teal-50/50 p-3.5 sm:grid-cols-2 sm:items-end">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                      Rate (Tk / {selectedUnit || 'unit'})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="input input-bordered input-sm h-10 w-full rounded-xl bg-white text-sm font-bold focus:border-teal-500 focus:outline-none"
                      value={unitPrice}
                      onChange={(e) => setUnitPrice(Number(e.target.value))}
                    />
                  </div>
                  <div className="rounded-xl border border-teal-200 bg-white px-3.5 py-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Calculated Value ({quantity || 0} {selectedUnit || 'unit'})
                    </p>
                    <p className="text-base font-extrabold text-teal-700">
                      Tk {((quantity || 0) * (unitPrice || 0)).toFixed(2)}
                    </p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                    Reason <span className="text-rose-500">*</span>
                  </label>
                  <select
                    className="select select-bordered select-sm h-10 w-full rounded-xl text-sm font-medium focus:border-teal-500 focus:outline-none"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  >
                    {(modalMode === 'in' ? STOCK_IN_REASONS : STOCK_OUT_REASONS).map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                    Entry Date
                  </label>
                  <input
                    type="date"
                    className="input input-bordered input-sm h-10 w-full rounded-xl text-sm font-medium focus:border-teal-500 focus:outline-none"
                    value={entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                  <FileText className="h-3.5 w-3.5 text-slate-400" />
                  Notes (Optional)
                </label>
                <textarea
                  rows={3}
                  placeholder="Additional remarks or batch reference..."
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
                onClick={() => setModalMode(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => submitMutation.mutate()}
                disabled={!productId || !unitId || quantity <= 0 || submitMutation.isPending}
                className={`btn btn-sm h-10 gap-1.5 rounded-xl border-none px-5 text-sm font-semibold text-white shadow-sm disabled:bg-slate-200 disabled:text-slate-400 ${modalMode === 'in'
                    ? 'bg-teal-600 hover:bg-teal-700'
                    : 'bg-amber-600 hover:bg-amber-700'
                  }`}
              >
                {submitMutation.isPending ? (
                  <span className="loading loading-spinner loading-xs" />
                ) : (
                  <>
                    <Check className="h-4 w-4" />
                    {modalMode === 'in' ? 'Confirm Stock-In' : 'Confirm Stock-Out'}
                  </>
                )}
              </button>
            </div>
          </div>
          <form method="dialog" className="modal-backdrop bg-slate-900/40 backdrop-blur-[1px]">
            <button onClick={() => setModalMode(null)}>close</button>
          </form>
        </dialog>
      )}
    </div>
  );
}