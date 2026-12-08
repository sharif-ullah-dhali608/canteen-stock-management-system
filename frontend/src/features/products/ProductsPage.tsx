import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Edit2, Plus, Search } from 'lucide-react';
import { useState } from 'react';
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
  const [additionalQuantities, setAdditionalQuantities] = useState<Record<string, number>>({});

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
      (await api.get<PaginatedResponse<Category>>('/categories', { params: { status: 'active', limit: 100 } }))
        .data.data,
  });

  const { data: units = [] } = useQuery({
    queryKey: ['units-active'],
    queryFn: async () =>
      (await api.get<PaginatedResponse<Unit>>('/units', { params: { status: 'active', limit: 100 } }))
        .data.data,
  });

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

  const getAdditionalStockEntries = (unitIds: string[]) =>
    unitIds
      .map((unitId) => ({ unitId, quantity: additionalQuantities[unitId] ?? 0 }))
      .filter((entry) => entry.quantity > 0);

  const saveMutation = useMutation({
    mutationFn: async (values: ProductForm) => {
      if (editing) {
        const result = await api.patch(`/products/${editing._id}`, values);
        const entries = getAdditionalStockEntries(values.additionalUnitIds);
        let completedEntries = 0;
        for (const entry of entries) {
          try {
            await api.post('/stock/in', {
              productId: editing._id,
              ...entry,
              reason: 'Other authorized addition',
              notes: 'Added from product edit form',
            });
            completedEntries += 1;
          } catch (error) {
            const partialMessage =
              completedEntries > 0
                ? `${completedEntries} unit stock addition(s) succeeded before the next addition failed. `
                : '';
            throw new Error(
              `Product details were saved. ${partialMessage}Stock addition failed: ${getErrorMessage(error)}`,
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
      setModalOpen(false);
      setEditing(null);
      setAdditionalQuantities({});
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
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['products'] }),
  });

  const openCreate = () => {
    setEditing(null);
    setErrorMsg('');
    setAdditionalQuantities({});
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
    setAdditionalQuantities({});
    reset({
      sku: p.sku,
      name: p.name,
      description: p.description,
      categoryId: typeof p.categoryId === 'object' ? p.categoryId._id : p.categoryId,
      unitId: typeof p.unitId === 'object' ? p.unitId._id : p.unitId,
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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Products</h1>
          <p className="text-sm text-base-content/60">Manage canteen inventory items and SKUs</p>
        </div>
        {isAdmin && (
          <button onClick={openCreate} className="btn btn-primary btn-sm gap-1">
            <Plus className="w-4 h-4" /> Add Product
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        <label className="input input-bordered input-sm flex items-center gap-2 w-full sm:w-72">
          <Search className="w-4 h-4 opacity-60" />
          <input
            type="text"
            placeholder="Search by name or SKU..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="grow"
          />
        </label>
        <select
          className="select select-bordered select-sm"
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

      <div className="card bg-base-100 shadow-sm border border-base-300">
        <div className="overflow-x-auto">
          <table className="table table-sm">
            <thead>
              <tr>
                <th>SKU</th>
                <th>Name</th>
                <th>Category</th>
                <th>Unit</th>
                <th>Price</th>
                <th>Stock</th>
                <th>Min</th>
                <th>Status</th>
                {isAdmin && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={9} className="text-center py-6">
                    <span className="loading loading-spinner" />
                  </td>
                </tr>
              ) : (
                productsData?.data.map((p) => (
                  <tr key={p._id}>
                    <td className="font-mono text-xs">{p.sku}</td>
                    <td className="font-medium">{p.name}</td>
                    <td>{typeof p.categoryId === 'object' ? p.categoryId?.name : ''}</td>
                    <td>
                      {[
                        typeof p.unitId === 'object' ? p.unitId?.symbol : '',
                        ...(p.additionalUnitIds ?? []).map((unit) =>
                          typeof unit === 'object' ? unit.symbol : units.find((item) => item._id === unit)?.symbol ?? '',
                        ),
                      ].filter(Boolean).join(' / ')}
                    </td>
                    <td>Tk {p.purchasePrice.toFixed(2)}</td>
                    <td className="font-semibold">
                      {(p.balances ?? []).map((balance) => {
                        const symbol =
                          balance.unit && typeof balance.unit === 'object'
                            ? balance.unit.symbol
                            : '';
                        return `${balance.quantity} ${symbol}`;
                      }).join(' / ') || `${p.currentStock ?? 0}`}
                    </td>
                    <td>{p.minimumStock}</td>
                    <td>
                      <StatusBadge status={p.status} />
                    </td>
                    {isAdmin && (
                      <td className="flex gap-1">
                        <button onClick={() => openEdit(p)} className="btn btn-ghost btn-xs" title="Edit">
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => archiveMutation.mutate(p._id)}
                          className="btn btn-ghost btn-xs text-error"
                          title="Archive"
                        >
                          <Archive className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <dialog className="modal modal-open">
          <div className="modal-box max-w-lg">
            <h3 className="font-bold text-lg mb-3">
              {editing ? 'Edit Product' : 'New Product'}
            </h3>
            {errorMsg && <div className="alert alert-error text-sm py-2 mb-3">{errorMsg}</div>}
            <form onSubmit={handleSubmit((v) => saveMutation.mutate(v))} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="form-control">
                  <label className="label py-1"><span className="label-text text-xs">SKU</span></label>
                  <input className="input input-bordered input-sm" {...register('sku')} />
                  {errors.sku && <span className="text-error text-xs">{errors.sku.message}</span>}
                </div>
                <div className="form-control">
                  <label className="label py-1"><span className="label-text text-xs">Name</span></label>
                  <input className="input input-bordered input-sm" {...register('name')} />
                  {errors.name && <span className="text-error text-xs">{errors.name.message}</span>}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="form-control">
                  <label className="label py-1"><span className="label-text text-xs">Category</span></label>
                  <select className="select select-bordered select-sm" {...register('categoryId')}>
                    {categories.map((c) => (
                      <option key={c._id} value={c._id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div className="form-control">
                  <label className="label py-1"><span className="label-text text-xs">Unit</span></label>
                  <select
                    className="select select-bordered select-sm"
                    {...register('unitId', {
                      onChange: (event) => {
                        setValue(
                          'additionalUnitIds',
                          (watch('additionalUnitIds') ?? []).filter((id) => id !== event.target.value),
                        );
                      },
                    })}
                  >
                    {units.map((u) => (
                      <option key={u._id} value={u._id}>{u.name} ({u.symbol})</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="form-control">
                <label className="label py-1">
                  <span className="label-text text-xs">Additional Stock Units (optional)</span>
                </label>
                <p className="text-xs text-base-content/60 mb-2">
                  Choose only if this product is also tracked in another unit, such as fish in kg and pcs.
                </p>
                <div className="flex flex-wrap gap-x-4 gap-y-2">
                  {units
                    .filter((unit) => unit._id !== watch('unitId'))
                    .map((unit) => (
                      <label key={unit._id} className="label cursor-pointer gap-2 py-0">
                        <input
                          type="checkbox"
                          className="checkbox checkbox-sm"
                          value={unit._id}
                          {...register('additionalUnitIds')}
                        />
                        <span className="label-text text-sm">{unit.name} ({unit.symbol})</span>
                      </label>
                    ))}
                </div>
                {(watch('additionalUnitIds') ?? []).map((unitId) => {
                  const unit = units.find((item) => item._id === unitId);
                  if (!unit) return null;
                  return (
                    <div key={unitId} className="form-control mt-2">
                      <label className="label py-1">
                        <span className="label-text text-xs">
                          {editing ? `Add ${unit.symbol} stock now` : `Opening stock (${unit.symbol})`}
                        </span>
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        className="input input-bordered input-sm"
                        value={additionalQuantities[unitId] ?? 0}
                        onChange={(event) =>
                          setAdditionalQuantities({
                            ...additionalQuantities,
                            [unitId]: Number(event.target.value),
                          })
                        }
                      />
                    </div>
                  );
                })}
                {editing && (watch('additionalUnitIds') ?? []).length > 0 && (
                  <p className="text-xs text-base-content/60 mt-1">
                    Entering a quantity adds it to the current stock; it does not replace the balance.
                  </p>
                )}
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="form-control">
                  <label className="label py-1"><span className="label-text text-xs">Purchase Price</span></label>
                  <input type="number" step="0.01" className="input input-bordered input-sm" {...register('purchasePrice')} />
                </div>
                <div className="form-control">
                  <label className="label py-1"><span className="label-text text-xs">Min Stock</span></label>
                  <input type="number" step="0.01" className="input input-bordered input-sm" {...register('minimumStock')} />
                </div>
                <div className="form-control">
                  <label className="label py-1"><span className="label-text text-xs">Reorder Qty</span></label>
                  <input type="number" step="0.01" className="input input-bordered input-sm" {...register('reorderQuantity')} />
                </div>
              </div>
              {!editing && (
                <div className="form-control">
                  <label className="label py-1">
                    <span className="label-text text-xs">
                      Opening Stock ({units.find((unit) => unit._id === watch('unitId'))?.symbol ?? ''})
                    </span>
                  </label>
                  <input type="number" step="0.01" className="input input-bordered input-sm" {...register('openingStock')} />
                  <p className="text-xs text-base-content/60 mt-1">
                    This is for the default unit only. Opening quantities for additional units can be entered above.
                  </p>
                </div>
              )}
              <div className="form-control">
                <label className="label py-1"><span className="label-text text-xs">Description</span></label>
                <textarea className="textarea textarea-bordered textarea-sm" {...register('description')} />
              </div>
              <div className="modal-action">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" disabled={isSubmitting || saveMutation.isPending} className="btn btn-primary btn-sm">
                  Save
                </button>
              </div>
            </form>
          </div>
        </dialog>
      )}
    </div>
  );
}
