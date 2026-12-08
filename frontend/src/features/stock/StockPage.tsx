import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownCircle, ArrowUpCircle } from 'lucide-react';
import { useState } from 'react';
import { StatusBadge } from '@/components/common/StatusBadge';
import { useAuth } from '@/features/auth/AuthContext';
import { api, getErrorMessage } from '@/lib/api';
import { PaginatedResponse, StockItem, StockMovement, Unit } from '@/types';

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
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const { data: stockData, isLoading } = useQuery({
    queryKey: ['stock'],
    queryFn: async () =>
      (await api.get<PaginatedResponse<StockItem>>('/stock', { params: { limit: 100 } })).data,
  });

  const { data: movementsData } = useQuery({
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

  const selectedStockItem = stockData?.data.find((item) => item.productId === productId);
  const allowedUnitIds = selectedStockItem?.allowedUnits?.map((unit) =>
    typeof unit === 'object' ? unit._id : unit,
  );
  const availableUnits = units.filter((unit) =>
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
        reason,
        notes,
        ...(modalMode === 'out' ? { movementType } : {}),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['stock'] });
      queryClient.invalidateQueries({ queryKey: ['stock-movements'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      setModalMode(null);
      setErrorMsg('');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const openModal = (mode: 'in' | 'out', defaultProductId?: string) => {
    setErrorMsg('');
    setModalMode(mode);
    const initialProductId = defaultProductId || stockData?.data[0]?.productId || '';
    const initialProduct = stockData?.data.find((item) => item.productId === initialProductId);
    setProductId(initialProductId);
    setUnitId(
      typeof initialProduct?.unit === 'object' && initialProduct.unit
        ? initialProduct.unit._id
        : '',
    );
    setQuantity(1);
    setReason(mode === 'in' ? STOCK_IN_REASONS[0] : STOCK_OUT_REASONS[0]);
    setNotes('');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Stock & Movements</h1>
          <p className="text-sm text-base-content/60">Current balances, stock-in, stock-out, damaged & expired</p>
        </div>
        {canOperate && (
          <div className="flex gap-2">
            <button onClick={() => openModal('in')} className="btn btn-success btn-sm gap-1">
              <ArrowDownCircle className="w-4 h-4" /> Stock-In
            </button>
            <button onClick={() => openModal('out')} className="btn btn-warning btn-sm gap-1">
              <ArrowUpCircle className="w-4 h-4" /> Stock-Out / Damaged
            </button>
          </div>
        )}
      </div>

      <div className="tabs tabs-boxed w-fit bg-base-100 border border-base-300">
        <button className={`tab ${tab === 'balances' ? 'tab-active' : ''}`} onClick={() => setTab('balances')}>
          Current Stock
        </button>
        <button className={`tab ${tab === 'movements' ? 'tab-active' : ''}`} onClick={() => setTab('movements')}>
          Movement Ledger
        </button>
      </div>

      {tab === 'balances' ? (
        <div className="card bg-base-100 shadow-sm border border-base-300">
          <div className="overflow-x-auto">
            <table className="table table-sm">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Available</th>
                  <th>Min</th>
                  <th>Value</th>
                  <th>State</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr>
                    <td colSpan={7} className="text-center py-6"><span className="loading loading-spinner" /></td>
                  </tr>
                ) : (
                  stockData?.data.map((item) => (
                    <tr key={item.productId}>
                      <td className="font-mono text-xs">{item.sku}</td>
                      <td className="font-medium">{item.name}</td>
                      <td>{item.category?.name}</td>
                      <td className="font-bold">
                        {(item.balances ?? []).map((balance) => {
                          const symbol =
                            balance.unit && typeof balance.unit === 'object'
                              ? balance.unit.symbol
                              : '';
                          return `${balance.quantity} ${symbol}`;
                        }).join(' / ')}
                      </td>
                      <td>{item.minimumStock} {item.unit?.symbol}</td>
                      <td>Tk {item.stockValue.toFixed(2)}</td>
                      <td>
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
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="card bg-base-100 shadow-sm border border-base-300">
          <div className="overflow-x-auto">
            <table className="table table-sm">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Product</th>
                  <th>Type</th>
                  <th>Qty</th>
                  <th>Reason</th>
                  <th>By</th>
                </tr>
              </thead>
              <tbody>
                {movementsData?.data.map((m) => {
                  const qty =
                    typeof m.quantity === 'object' && m.quantity !== null && '$numberDecimal' in m.quantity
                      ? Number((m.quantity as { $numberDecimal: string }).$numberDecimal)
                      : m.quantity;
                  const productName =
                    m.productId && typeof m.productId === 'object'
                      ? m.productId.name
                      : (m.productId ?? 'Unknown');
                  const unit =
                    m.unitId && typeof m.unitId === 'object'
                      ? m.unitId.symbol
                      : m.productId && typeof m.productId === 'object' &&
                          m.productId.unitId && typeof m.productId.unitId === 'object'
                        ? m.productId.unitId.symbol
                        : '';
                  return (
                    <tr key={m._id}>
                      <td className="text-xs">{new Date(m.createdAt).toLocaleString()}</td>
                      <td>{productName}</td>
                      <td><StatusBadge status={m.movementType} /></td>
                      <td className="font-semibold">{qty} {unit}</td>
                      <td>{m.reason}</td>
                      <td>{m.createdBy?.fullName}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modalMode && (
        <dialog className="modal modal-open">
          <div className="modal-box max-w-md">
            <h3 className="font-bold text-lg mb-3">
              {modalMode === 'in' ? 'Record Stock-In' : 'Record Stock-Out / Loss'}
            </h3>
            {errorMsg && <div className="alert alert-error text-sm py-2 mb-3">{errorMsg}</div>}
            <div className="space-y-3">
              <div className="form-control">
                <label className="label py-1"><span className="label-text text-xs">Product</span></label>
                <select
                  className="select select-bordered select-sm"
                  value={productId}
                  onChange={(e) => {
                    const selectedProduct = stockData?.data.find(
                      (item) => item.productId === e.target.value,
                    );
                    setProductId(e.target.value);
                    setUnitId(
                      typeof selectedProduct?.unit === 'object' && selectedProduct.unit
                        ? selectedProduct.unit._id
                        : '',
                    );
                  }}
                >
                  {stockData?.data.map((item) => (
                    <option key={item.productId} value={item.productId}>
                      {item.sku} - {item.name} (Avail: {(item.balances ?? []).map((balance) => {
                        const symbol =
                          balance.unit && typeof balance.unit === 'object'
                            ? balance.unit.symbol
                            : '';
                        return `${balance.quantity} ${symbol}`;
                      }).join(' / ')})
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-control">
                <label className="label py-1"><span className="label-text text-xs">Unit</span></label>
                <select
                  className="select select-bordered select-sm"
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
              <div className="form-control">
                <label className="label py-1">
                  <span className="label-text text-xs">
                    Quantity ({modalMode === 'in' ? 'add' : 'use'}) {selectedUnit}
                  </span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  className="input input-bordered input-sm"
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                />
              </div>
              <div className="form-control">
                <label className="label py-1"><span className="label-text text-xs">Reason</span></label>
                <select
                  className="select select-bordered select-sm"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                >
                  {(modalMode === 'in' ? STOCK_IN_REASONS : STOCK_OUT_REASONS).map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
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
              <button className="btn btn-ghost btn-sm" onClick={() => setModalMode(null)}>Cancel</button>
              <button
                onClick={() => submitMutation.mutate()}
                disabled={!productId || !unitId || quantity <= 0 || submitMutation.isPending}
                className="btn btn-primary btn-sm"
              >
                Submit
              </button>
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
}
