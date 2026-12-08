import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Eye, PackageCheck, Plus, Send, Trash2, X } from 'lucide-react';
import { useState } from 'react';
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
  const [viewPurchaseId, setViewPurchaseId] = useState<string | null>(null);

  const { data: purchasesData, isLoading } = useQuery({
    queryKey: ['purchases'],
    queryFn: async () =>
      (await api.get<PaginatedResponse<Purchase>>('/purchases', { params: { limit: 50 } })).data,
  });

  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers-active'],
    queryFn: async () =>
      (await api.get<PaginatedResponse<Supplier>>('/suppliers', { params: { status: 'active', limit: 100 } }))
        .data.data,
  });

  const { data: products = [] } = useQuery({
    queryKey: ['products-active'],
    queryFn: async () =>
      (await api.get<PaginatedResponse<Product>>('/products', { params: { status: 'active', limit: 200 } }))
        .data.data,
  });

  const { data: units = [] } = useQuery({
    queryKey: ['units-active'],
    queryFn: async () =>
      (await api.get<PaginatedResponse<Unit>>('/units', { params: { status: 'active', limit: 100 } }))
        .data.data,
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
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const actionMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'submit' | 'receive' | 'cancel' }) =>
      api.post(`/purchases/${id}/${action}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['purchases'] });
      queryClient.invalidateQueries({ queryKey: ['stock'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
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
        ? [{
            productId: products[0]._id,
            unitId: typeof products[0].unitId === 'object' ? products[0].unitId._id : '',
            quantity: 1,
            unitPrice: products[0].purchasePrice,
          }]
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
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Purchases</h1>
          <p className="text-sm text-base-content/60">
            Create, submit, and receive supplier purchases. Showing the latest 50; use Reports → Purchase History for date filters.
          </p>
        </div>
        <button onClick={openModal} className="btn btn-primary btn-sm gap-1">
          <Plus className="w-4 h-4" /> New Purchase
        </button>
      </div>

      {errorMsg && <div className="alert alert-error text-sm py-2">{errorMsg}</div>}

      <div className="card bg-base-100 shadow-sm border border-base-300">
        <div className="overflow-x-auto">
          <table className="table table-sm">
            <thead>
              <tr>
                <th>PO #</th>
                <th>Supplier</th>
                <th>Items</th>
                <th>Total</th>
                <th>Status</th>
                <th>Date</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="text-center py-6">
                    <span className="loading loading-spinner" />
                  </td>
                </tr>
              ) : (
                purchasesData?.data.map((p) => (
                  <tr key={p._id}>
                    <td className="font-mono text-xs font-semibold">{p.purchaseNumber}</td>
                    <td>{typeof p.supplierId === 'object' ? p.supplierId?.name : ''}</td>
                    <td>{p.items.length}</td>
                    <td className="font-semibold">Tk {p.totalAmount.toFixed(2)}</td>
                    <td><StatusBadge status={p.status} /></td>
                    <td className="text-xs text-base-content/60">
                      {new Date(p.createdAt).toLocaleDateString()}
                    </td>
                    <td className="flex gap-1">
                      <button
                        onClick={() => setViewPurchaseId(p._id)}
                        className="btn btn-ghost btn-xs"
                        title="View purchase details"
                        aria-label={`View purchase ${p.purchaseNumber}`}
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      {p.status === 'draft' && (
                        <button
                          onClick={() => actionMutation.mutate({ id: p._id, action: 'submit' })}
                          className="btn btn-info btn-xs gap-1"
                        >
                          <Send className="w-3 h-3" /> Submit
                        </button>
                      )}
                      {(p.status === 'submitted' || p.status === 'approved') && (
                        <button
                          onClick={() => actionMutation.mutate({ id: p._id, action: 'receive' })}
                          className="btn btn-success btn-xs gap-1"
                        >
                          <PackageCheck className="w-3 h-3" /> Receive
                        </button>
                      )}
                      {['draft', 'submitted'].includes(p.status) && (
                        <button
                          onClick={() => actionMutation.mutate({ id: p._id, action: 'cancel' })}
                          className="btn btn-ghost btn-xs text-error"
                          title="Cancel"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <dialog className="modal modal-open">
          <div className="modal-box max-w-2xl">
            <h3 className="font-bold text-lg mb-3">Create Purchase Order (Draft)</h3>
            {errorMsg && <div className="alert alert-error text-sm py-2 mb-3">{errorMsg}</div>}
            <div className="space-y-3">
              <div className="form-control">
                <label className="label py-1"><span className="label-text text-xs">Supplier</span></label>
                <select
                  className="select select-bordered select-sm"
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                >
                  {suppliers.map((s) => (
                    <option key={s._id} value={s._id}>{s.name}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase">Items</span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs gap-1"
                    onClick={() =>
                      products[0] &&
                      setLines([
                        ...lines,
                        {
                          productId: products[0]._id,
                          unitId: typeof products[0].unitId === 'object' ? products[0].unitId._id : '',
                          quantity: 1,
                          unitPrice: products[0].purchasePrice,
                        },
                      ])
                    }
                  >
                    <Plus className="w-3 h-3" /> Add Item
                  </button>
                </div>

                {lines.map((line, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <select
                      className="select select-bordered select-xs col-span-4"
                      value={line.productId}
                      onChange={(e) => {
                        const prod = products.find((p) => p._id === e.target.value);
                        const copy = [...lines];
                        copy[idx] = {
                          ...copy[idx],
                          productId: e.target.value,
                          unitId:
                            prod && typeof prod.unitId === 'object' ? prod.unitId._id : '',
                          unitPrice: prod?.purchasePrice ?? copy[idx].unitPrice,
                        };
                        setLines(copy);
                      }}
                    >
                      {products.map((p) => {
                        const productUnits = getProductUnits(p).map((unit) => unit.symbol).join(' / ');
                        return (
                          <option key={p._id} value={p._id}>
                            {p.sku} - {p.name} ({productUnits})
                          </option>
                        );
                      })}
                    </select>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      aria-label={`Quantity in ${getUnitSymbol(line.unitId)}`}
                      className="input input-bordered input-xs col-span-2"
                      value={line.quantity}
                      onChange={(e) => {
                        const copy = [...lines];
                        copy[idx].quantity = Number(e.target.value);
                        setLines(copy);
                      }}
                    />
                    <select
                      className="select select-bordered select-xs col-span-2"
                      aria-label="Purchase unit"
                      value={line.unitId}
                      onChange={(e) => {
                        const copy = [...lines];
                        copy[idx].unitId = e.target.value;
                        setLines(copy);
                      }}
                    >
                      {getProductUnits(products.find((product) => product._id === line.productId)).map((unit) => (
                        <option key={unit._id} value={unit._id}>
                          {unit.symbol}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      aria-label={`Unit price per ${getUnitSymbol(line.unitId)}`}
                      className="input input-bordered input-xs col-span-3"
                      value={line.unitPrice}
                      onChange={(e) => {
                        const copy = [...lines];
                        copy[idx].unitPrice = Number(e.target.value);
                        setLines(copy);
                      }}
                    />
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs text-error col-span-1"
                      onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="form-control">
                  <label className="label py-1"><span className="label-text text-xs">Discount</span></label>
                  <input
                    type="number"
                    min="0"
                    className="input input-bordered input-sm"
                    value={discount}
                    onChange={(e) => setDiscount(Number(e.target.value))}
                  />
                </div>
                <div className="form-control">
                  <label className="label py-1"><span className="label-text text-xs">Additional Cost</span></label>
                  <input
                    type="number"
                    min="0"
                    className="input input-bordered input-sm"
                    value={additionalCost}
                    onChange={(e) => setAdditionalCost(Number(e.target.value))}
                  />
                </div>
              </div>

              <div className="flex justify-between items-center bg-base-200 p-3 rounded-lg text-sm">
                <span>Subtotal: Tk {subtotal.toFixed(2)}</span>
                <span className="font-bold text-base">Total: Tk {totalAmount.toFixed(2)}</span>
              </div>
            </div>

            <div className="modal-action">
              <button className="btn btn-ghost btn-sm" onClick={() => setModalOpen(false)}>Cancel</button>
              <button
                onClick={() => createMutation.mutate()}
                disabled={!supplierId || lines.length === 0 || createMutation.isPending}
                className="btn btn-primary btn-sm gap-1"
              >
                <Check className="w-4 h-4" /> Save Draft
              </button>
            </div>
          </div>
        </dialog>
      )}

      {viewPurchaseId && (
        <dialog className="modal modal-open">
          <div className="modal-box max-w-3xl">
            <h3 className="font-bold text-lg mb-3">Purchase Details</h3>
            {isPurchaseDetailsLoading ? (
              <div className="flex justify-center py-8">
                <span className="loading loading-spinner" />
              </div>
            ) : purchaseDetailsError ? (
              <div className="alert alert-error text-sm">
                {getErrorMessage(purchaseDetailsError)}
              </div>
            ) : !viewPurchase ? (
              <p className="text-sm text-base-content/60">Purchase details are unavailable.</p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 text-sm mb-4">
                  <p><span className="font-semibold">PO #:</span> {viewPurchase.purchaseNumber}</p>
                  <p><span className="font-semibold">Supplier:</span> {
                    typeof viewPurchase.supplierId === 'object' ? viewPurchase.supplierId.name : ''
                  }</p>
                  <p><span className="font-semibold">Status:</span> {viewPurchase.status}</p>
                  <p><span className="font-semibold">Date:</span> {new Date(viewPurchase.createdAt).toLocaleString()}</p>
                </div>
                <div className="overflow-x-auto">
                  <table className="table table-sm">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Quantity</th>
                        <th>Unit Price</th>
                        <th>Subtotal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {viewPurchase.items.map((item, index) => {
                        const product = typeof item.productId === 'object' ? item.productId : null;
                        const unitSymbol =
                          item.unitId && typeof item.unitId === 'object'
                            ? item.unitId.symbol
                            : product?.unitId && typeof product.unitId === 'object'
                              ? product.unitId.symbol
                              : '';
                        return (
                          <tr key={`${viewPurchase._id}-${index}`}>
                            <td>{product ? `${product.sku} - ${product.name}` : 'Product'}</td>
                            <td>{item.quantity} {unitSymbol}</td>
                            <td>Tk {item.unitPrice.toFixed(2)}</td>
                            <td>Tk {item.subtotal.toFixed(2)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-col items-end gap-1 mt-3 text-sm">
                  <p>Subtotal: Tk {viewPurchase.subtotal.toFixed(2)}</p>
                  <p>Discount: Tk {viewPurchase.discount.toFixed(2)}</p>
                  <p>Additional cost: Tk {viewPurchase.additionalCost.toFixed(2)}</p>
                  <p className="font-bold text-base">Total: Tk {viewPurchase.totalAmount.toFixed(2)}</p>
                </div>
                {viewPurchase.notes && <p className="mt-3 text-sm">Notes: {viewPurchase.notes}</p>}
              </>
            )}
            <div className="modal-action">
              <button className="btn btn-ghost btn-sm" onClick={() => setViewPurchaseId(null)}>
                Close
              </button>
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
}
