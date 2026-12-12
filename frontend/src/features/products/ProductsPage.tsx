import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  Barcode,
  Check,
  CheckCircle2,
  Edit2,
  FolderTree,
  Layers,
  Package,
  Plus,
  Ruler,
  Search,
  Tag,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { StatusBadge } from '@/components/common/StatusBadge';
import { useAuth } from '@/features/auth/AuthContext';
import { api, getErrorMessage } from '@/lib/api';
import { Category, PaginatedResponse, Product, Unit } from '@/types';

const productSchema = z.object({
  sku: z.string().min(1, 'SKU is required'),
  name: z.string().min(1, 'Name is required'),
  description: z.string().optional(),
  categoryId: z.string().min(1, 'Category is required'),
  unitId: z.string().min(1, 'Unit is required'),
  additionalUnitIds: z.array(z.string()).default([]),
  purchasePrice: z.coerce.number().min(0),
  minimumStock: z.coerce.number().min(0),
  reorderQuantity: z.coerce.number().min(0),
  openingStock: z.coerce.number().min(0).optional(),
});

type ProductForm = z.infer<typeof productSchema>;

export function ProductsPage() {
  const { hasRole } = useAuth();
  const isAdmin = hasRole('admin');
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [primaryAddQty, setPrimaryAddQty] = useState<number>(0);
  const [additionalQuantities, setAdditionalQuantities] = useState<Record<string, number>>({});
  const [dirtyStockUnits, setDirtyStockUnits] = useState<Record<string, boolean>>({});

  const { data: productsData, isLoading } = useQuery({
    queryKey: ['products', search, categoryId],
    queryFn: async () =>
      (
        await api.get<PaginatedResponse<Product>>('/products', {
          params: { search: search || undefined, categoryId: categoryId || undefined, limit: 50 },
        })
      ).data,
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

  const { data: units = [] } = useQuery({
    queryKey: ['units-active'],
    queryFn: async () =>
      (
        await api.get<PaginatedResponse<Unit>>('/units', {
          params: { status: 'active', limit: 100 },
        })
      ).data.data,
  });

  const products = productsData?.data ?? [];

  const stats = useMemo(() => {
    const total = products.length;
    const active = products.filter((p) => p.status === 'active').length;
    return { total, active };
  }, [products]);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ProductForm>({
    resolver: zodResolver(productSchema),
  });

  const showSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  const getAdditionalStockEntries = (unitIds: string[]) =>
    unitIds
      .map((unitId) => ({ unitId, quantity: additionalQuantities[unitId] ?? 0 }))
      .filter((entry) => entry.quantity > 0);

  const saveMutation = useMutation({
    mutationFn: async (values: ProductForm) => {
      if (editing) {
        const result = await api.patch(`/products/${editing._id}`, values);
        const getCurrentUnitQty = (uId: string) => {
          const found = editing.balances?.find((b) => {
            const bid = b.unit && typeof b.unit === 'object' ? b.unit._id : b.unit;
            return bid === uId;
          });
          if (found) return found.quantity;
          const primaryId = typeof editing.unitId === 'object' ? editing.unitId._id : editing.unitId;
          return uId === primaryId ? (editing.currentStock ?? 0) : 0;
        };

        const unitTargets = [
          { unitId: values.unitId, targetQty: primaryAddQty },
          ...values.additionalUnitIds.map((uId) => ({
            unitId: uId,
            targetQty: additionalQuantities[uId] ?? 0,
          })),
        ];

        let completedEntries = 0;
        for (const entry of unitTargets) {
          if (!dirtyStockUnits[entry.unitId]) continue;
          const currentQty = getCurrentUnitQty(entry.unitId);
          const diff = Number((entry.targetQty - currentQty).toFixed(4));
          if (diff === 0) continue;
          try {
            if (diff > 0) {
              await api.post('/stock/in', {
                productId: editing._id,
                unitId: entry.unitId,
                quantity: diff,
                reason: 'Other authorized addition',
                notes: 'Updated from product edit form',
              });
            } else {
              await api.post('/stock/out', {
                productId: editing._id,
                unitId: entry.unitId,
                quantity: Math.abs(diff),
                movementType: 'stock_out',
                reason: 'Other approved removal',
                notes: 'Updated from product edit form',
              });
            }
            completedEntries += 1;
          } catch (error) {
            const partialMessage =
              completedEntries > 0
                ? `${completedEntries} unit stock update(s) succeeded before the next update failed. `
                : '';
            throw new Error(
              `Product details were saved. ${partialMessage}Stock update failed: ${getErrorMessage(error)}`,
            );
          }
        }
        return result;
      }
      return api.post('/products', {
        ...values,
        additionalOpeningStock: getAdditionalStockEntries(values.additionalUnitIds),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['stock'] });
      queryClient.invalidateQueries({ queryKey: ['stock-movements'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      showSuccess(editing ? 'Product updated successfully.' : 'New product added successfully.');
      setModalOpen(false);
      setEditing(null);
      setPrimaryAddQty(0);
      setAdditionalQuantities({});
      setDirtyStockUnits({});
      setErrorMsg('');
      reset();
    },
    onError: (err) => {
      setErrorMsg(getErrorMessage(err));
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['stock'] });
      queryClient.invalidateQueries({ queryKey: ['stock-movements'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/products/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      showSuccess('Product archived.');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const openCreate = () => {
    setEditing(null);
    setErrorMsg('');
    setPrimaryAddQty(0);
    setAdditionalQuantities({});
    setDirtyStockUnits({});
    reset({
      sku: '',
      name: '',
      description: '',
      categoryId: categories[0]?._id ?? '',
      unitId: units[0]?._id ?? '',
      additionalUnitIds: [],
      purchasePrice: 0,
      minimumStock: 5,
      reorderQuantity: 10,
      openingStock: 0,
    });
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setErrorMsg('');
    const primaryUnitId = typeof p.unitId === 'object' ? p.unitId._id : p.unitId;
    const initialAdditionalQuantities: Record<string, number> = {};
    let initialPrimaryQty = p.currentStock ?? 0;

    for (const balance of p.balances ?? []) {
      const bUnitId =
        balance.unit && typeof balance.unit === 'object' ? balance.unit._id : balance.unit;
      if (!bUnitId) continue;
      if (bUnitId === primaryUnitId) {
        initialPrimaryQty = balance.quantity;
      } else {
        initialAdditionalQuantities[bUnitId] = balance.quantity;
      }
    }

    setPrimaryAddQty(initialPrimaryQty);
    setAdditionalQuantities(initialAdditionalQuantities);
    setDirtyStockUnits({});
    reset({
      sku: p.sku,
      name: p.name,
      description: p.description,
      categoryId: typeof p.categoryId === 'object' ? p.categoryId._id : p.categoryId,
      unitId: primaryUnitId,
      additionalUnitIds: [
        ...(p.additionalUnitIds ?? []).map((unit) => (typeof unit === 'object' ? unit._id : unit)),
        ...(p.balances ?? []).map((balance) =>
          balance.unit && typeof balance.unit === 'object' ? balance.unit._id : balance.unit,
        ),
      ].filter((unitId, index, all) => {
        const primaryUnitId = typeof p.unitId === 'object' ? p.unitId._id : p.unitId;
        return Boolean(unitId) && unitId !== primaryUnitId && all.indexOf(unitId) === index;
      }) as string[],
      purchasePrice: p.purchasePrice,
      minimumStock: p.minimumStock,
      reorderQuantity: p.reorderQuantity,
    });
    setModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Page Header & Quick Stats + Action Button */}
      <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-600">
            Inventory Catalog
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Products</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Manage canteen inventory items, SKUs, pricing, and multi-unit stock rules.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:flex-nowrap">
          {/* Stat Cards */}
          <div className="hidden items-center gap-2.5 sm:flex">
            <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-2.5 shadow-sm">
              <div className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                <Layers className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">Listed</p>
                <p className="text-base font-bold text-slate-800">{stats.total}</p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200/70 bg-white px-3.5 py-2.5 shadow-sm">
              <div className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">Active</p>
                <p className="text-base font-bold text-emerald-600">{stats.active}</p>
              </div>
            </div>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={openCreate}
              className="btn h-11 flex-none gap-2 whitespace-nowrap rounded-xl border-none bg-teal-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-teal-700"
            >
              <Plus className="h-4 w-4" />
              Add Product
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

      {/* Products Directory Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 border-l-4 border-l-teal-500 bg-white shadow-sm">
        {/* Toolbar: Search & Category Filter */}
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-slate-800">Product Catalog</h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
              {products.length}
            </span>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search by name or SKU..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="input input-bordered input-sm h-9 w-full rounded-xl pl-9 text-sm sm:w-64 focus:border-teal-500 focus:outline-none"
              />
            </div>

            <select
              className="select select-bordered select-sm h-9 rounded-xl text-xs font-semibold uppercase text-slate-600 focus:border-teal-500 focus:outline-none"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="table w-full">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 pl-6">SKU</th>
                <th className="py-3.5">Product</th>
                <th className="py-3.5">Category</th>
                <th className="py-3.5">Units</th>
                <th className="py-3.5">Purchase Price</th>
                <th className="py-3.5">Current Stock</th>
                <th className="py-3.5">Total Value</th>
                <th className="py-3.5">Min Level</th>
                <th className="py-3.5">Status</th>
                {isAdmin && <th className="py-3.5 pr-6 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {isLoading ? (
                <tr>
                  <td colSpan={isAdmin ? 10 : 9} className="py-12 text-center text-slate-400">
                    <span className="loading loading-spinner loading-md text-teal-600" />
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 10 : 9} className="py-12 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                      <Package className="h-6 w-6" />
                    </div>
                    <p className="mt-3 text-sm font-bold text-slate-700">No products found</p>
                    <p className="mt-1 text-xs text-slate-400">
                      {search || categoryId
                        ? 'Try clearing your search or category filter.'
                        : 'Click "Add Product" to register your first inventory item.'}
                    </p>
                  </td>
                </tr>
              ) : (
                products.map((p) => (
                  <tr key={p._id} className="transition-colors hover:bg-slate-50/80">
                    <td className="py-3.5 pl-6">
                      <span className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-xs font-bold text-slate-700">
                        {p.sku}
                      </span>
                    </td>

                    <td className="py-3.5">
                      <div className="min-w-0">
                        <p className="font-bold text-slate-800">{p.name}</p>
                        {p.description && (
                          <p className="max-w-xs truncate text-xs text-slate-400">{p.description}</p>
                        )}
                      </div>
                    </td>

                    <td className="py-3.5 text-slate-600">
                      {typeof p.categoryId === 'object' ? (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                          {p.categoryId?.name}
                        </span>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>

                    <td className="py-3.5 font-mono text-xs font-semibold text-slate-600">
                      {[
                        typeof p.unitId === 'object' ? p.unitId?.symbol : '',
                        ...(p.additionalUnitIds ?? []).map((unit) =>
                          typeof unit === 'object'
                            ? unit.symbol
                            : (units.find((item) => item._id === unit)?.symbol ?? ''),
                        ),
                      ]
                        .filter(Boolean)
                        .join(' / ')}
                    </td>

                    <td className="py-3.5 font-semibold text-slate-800">
                      Tk {p.purchasePrice.toFixed(2)}
                    </td>

                    <td className="py-3.5 font-bold text-teal-700">
                      {(p.balances ?? [])
                        .map((balance) => {
                          const symbol =
                            balance.unit && typeof balance.unit === 'object'
                              ? balance.unit.symbol
                              : '';
                          return `${balance.quantity} ${symbol}`;
                        })
                        .join(' / ') || `${p.currentStock ?? 0}`}
                    </td>

                    <td className="py-3.5 font-bold text-emerald-700">
                      Tk{' '}
                      {(
                        ((p.currentStock ?? 0) > 0
                          ? (p.currentStock ?? 0)
                          : (p.balances?.find((b) => b.quantity > 0)?.quantity ?? 0)) *
                        p.purchasePrice
                      ).toFixed(2)}
                    </td>

                    <td className="py-3.5 text-slate-500">{p.minimumStock}</td>

                    <td className="py-3.5">
                      <StatusBadge status={p.status} />
                    </td>

                    {isAdmin && (
                      <td className="py-3.5 pr-6 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            title="Edit product"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => archiveMutation.mutate(p._id)}
                            disabled={archiveMutation.isPending}
                            title="Archive product"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-rose-50/70 text-rose-600 transition-colors hover:bg-rose-100"
                          >
                            <Archive className="h-3.5 w-3.5" />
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

      {/* Create / Edit Product Modal */}
      {modalOpen && (
        <dialog className="modal modal-open">
          <div className="modal-box max-w-2xl rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
                  <Package className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    {editing ? 'Edit Product' : 'Add New Product'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {editing
                      ? 'Update product specifications, units, or add stock.'
                      : 'Register a new inventory item with SKU, pricing, and opening stock.'}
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

            {/* Modal Form */}
            <form onSubmit={handleSubmit((v) => saveMutation.mutate(v))}>
              <div className="max-h-[75vh] space-y-5 overflow-y-auto p-6">
                {errorMsg && (
                  <div role="alert" className="alert alert-error rounded-xl py-2.5 text-sm">
                    {errorMsg}
                  </div>
                )}

                {/* SKU & Name */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                      <Barcode className="h-3.5 w-3.5 text-teal-600" />
                      SKU Code <span className="text-rose-500">*</span>
                    </label>
                    <input
                      className="input input-bordered input-sm h-10 w-full rounded-xl font-mono text-sm focus:border-teal-500 focus:outline-none"
                      placeholder="e.g. PRD-001"
                      {...register('sku')}
                    />
                    {errors.sku && (
                      <span className="mt-1 block text-xs text-rose-500">{errors.sku.message}</span>
                    )}
                  </div>

                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                      <Tag className="h-3.5 w-3.5 text-teal-600" />
                      Product Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      className="input input-bordered input-sm h-10 w-full rounded-xl text-sm focus:border-teal-500 focus:outline-none"
                      placeholder="e.g. Miniket Rice"
                      {...register('name')}
                    />
                    {errors.name && (
                      <span className="mt-1 block text-xs text-rose-500">{errors.name.message}</span>
                    )}
                  </div>
                </div>

                {/* Category & Primary Unit */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                      <FolderTree className="h-3.5 w-3.5 text-slate-400" />
                      Category <span className="text-rose-500">*</span>
                    </label>
                    <select
                      className="select select-bordered select-sm h-10 w-full rounded-xl text-sm font-medium focus:border-teal-500 focus:outline-none"
                      {...register('categoryId')}
                    >
                      {categories.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                      <Ruler className="h-3.5 w-3.5 text-slate-400" />
                      Primary Unit <span className="text-rose-500">*</span>
                    </label>
                    <select
                      className="select select-bordered select-sm h-10 w-full rounded-xl text-sm font-medium focus:border-teal-500 focus:outline-none"
                      {...register('unitId', {
                        onChange: (event) => {
                          const newPrimaryId = event.target.value;
                          setValue(
                            'additionalUnitIds',
                            (watch('additionalUnitIds') ?? []).filter(
                              (id) => id !== newPrimaryId,
                            ),
                          );
                          if (editing) {
                            const existingBal = editing.balances?.find((b) => {
                              const bid =
                                b.unit && typeof b.unit === 'object' ? b.unit._id : b.unit;
                              return bid === newPrimaryId;
                            });
                            setPrimaryAddQty(existingBal?.quantity ?? 0);
                          }
                        },
                      })}
                    >
                      {units.map((u) => (
                        <option key={u._id} value={u._id}>
                          {u.name} ({u.symbol})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Additional Stock Units Box */}
                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
                  <label className="block text-xs font-bold uppercase tracking-wide text-slate-700">
                    Additional Stock Units (Optional)
                  </label>
                  <p className="mt-0.5 mb-3 text-xs text-slate-500">
                    Choose only if this product is also tracked in another unit, such as fish in kg and pcs.
                  </p>

                  <div className="flex flex-wrap gap-2.5">
                    {units
                      .filter((unit) => unit._id !== watch('unitId'))
                      .map((unit) => (
                        <label
                          key={unit._id}
                          className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-teal-300"
                        >
                          <input
                            type="checkbox"
                            className="checkbox checkbox-xs checkbox-primary"
                            value={unit._id}
                            {...register('additionalUnitIds')}
                          />
                          <span>
                            {unit.name} ({unit.symbol})
                          </span>
                        </label>
                      ))}
                  </div>

                  {(editing || (watch('additionalUnitIds') ?? []).length > 0) && (
                    <div className="mt-3 grid grid-cols-1 gap-3 border-t border-slate-200/80 pt-3 sm:grid-cols-2">
                      {editing && (() => {
                        const primaryUnit = units.find((item) => item._id === watch('unitId'));
                        if (!primaryUnit) return null;
                        return (
                          <div>
                            <label className="mb-1 block text-xs font-bold text-slate-600">
                              {primaryUnit.symbol} Stock (Primary)
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              className="input input-bordered input-sm h-9 w-full rounded-xl bg-white text-sm font-semibold focus:border-teal-500 focus:outline-none"
                              value={primaryAddQty}
                              onChange={(event) => {
                                setPrimaryAddQty(Number(event.target.value));
                                setDirtyStockUnits((prev) => ({
                                  ...prev,
                                  [primaryUnit._id]: true,
                                }));
                              }}
                            />
                          </div>
                        );
                      })()}
                      {(watch('additionalUnitIds') ?? []).map((unitId) => {
                        const unit = units.find((item) => item._id === unitId);
                        if (!unit) return null;
                        return (
                          <div key={unitId}>
                            <label className="mb-1 block text-xs font-bold text-slate-600">
                              {editing ? `${unit.symbol} Stock` : `Opening stock (${unit.symbol})`}
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              className="input input-bordered input-sm h-9 w-full rounded-xl bg-white text-sm font-semibold focus:border-teal-500 focus:outline-none"
                              value={additionalQuantities[unitId] ?? 0}
                              onChange={(event) => {
                                setAdditionalQuantities({
                                  ...additionalQuantities,
                                  [unitId]: Number(event.target.value),
                                });
                                setDirtyStockUnits((prev) => ({
                                  ...prev,
                                  [unitId]: true,
                                }));
                              }}
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {editing && (
                    <p className="mt-2 text-xs text-teal-700">
                      Editing a quantity updates the stock directly to that exact value.
                    </p>
                  )}
                </div>

                {/* Pricing & Stock Thresholds */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                      Purchase Price (Tk)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      className="input input-bordered input-sm h-10 w-full rounded-xl text-sm font-semibold focus:border-teal-500 focus:outline-none"
                      {...register('purchasePrice')}
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                      Min Stock Alert
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      className="input input-bordered input-sm h-10 w-full rounded-xl text-sm font-semibold focus:border-teal-500 focus:outline-none"
                      {...register('minimumStock')}
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                      Reorder Qty
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      className="input input-bordered input-sm h-10 w-full rounded-xl text-sm font-semibold focus:border-teal-500 focus:outline-none"
                      {...register('reorderQuantity')}
                    />
                  </div>
                </div>

                {/* Opening Stock (Create only) */}
                {!editing && (
                  <div className="rounded-2xl border border-teal-200/70 bg-teal-50/40 p-4">
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-teal-800">
                      Opening Stock (
                      {units.find((unit) => unit._id === watch('unitId'))?.symbol ?? ''})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      className="input input-bordered input-sm h-10 w-full rounded-xl bg-white text-sm font-bold focus:border-teal-500 focus:outline-none"
                      {...register('openingStock')}
                    />
                    <p className="mt-1.5 text-xs text-slate-500">
                      This applies to the primary unit only. Opening quantities for additional units can be entered above.
                    </p>
                  </div>
                )}

                {/* Description */}
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                    Description (Optional)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Notes about brand, packaging, or storage..."
                    className="textarea textarea-bordered w-full rounded-xl text-sm focus:border-teal-500 focus:outline-none"
                    {...register('description')}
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
                  type="submit"
                  disabled={isSubmitting || saveMutation.isPending}
                  className="btn btn-sm h-10 gap-1.5 rounded-xl border-none bg-teal-600 px-5 text-sm font-semibold text-white shadow-sm hover:bg-teal-700 disabled:bg-slate-200 disabled:text-slate-400"
                >
                  {isSubmitting || saveMutation.isPending ? (
                    <span className="loading loading-spinner loading-xs" />
                  ) : (
                    <>
                      <Check className="h-4 w-4" />
                      {editing ? 'Update Product' : 'Save Product'}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
          <form method="dialog" className="modal-backdrop bg-slate-900/40 backdrop-blur-[1px]">
            <button onClick={() => setModalOpen(false)}>close</button>
          </form>
        </dialog>
      )}
    </div>
  );
} 