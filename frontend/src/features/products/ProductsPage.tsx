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
    formState: { errors, isSubmitting },
  } = useForm<ProductForm>({
    resolver: zodResolver(productSchema),
  });

  const saveMutation = useMutation({
    mutationFn: async (values: ProductForm) => {
      if (editing) {
        return api.patch(`/products/${editing._id}`, values);
      }
      return api.post('/products', values);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      setModalOpen(false);
      setEditing(null);
      reset();
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/products/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['products'] }),
  });

  const openCreate = () => {
    setEditing(null);
    setErrorMsg('');
    reset({
      sku: '',
      name: '',
      description: '',
      categoryId: categories[0]?._id ?? '',
      unitId: units[0]?._id ?? '',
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
    reset({
      sku: p.sku,
      name: p.name,
      description: p.description,
      categoryId: typeof p.categoryId === 'object' ? p.categoryId._id : p.categoryId,
      unitId: typeof p.unitId === 'object' ? p.unitId._id : p.unitId,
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
                    <td>{typeof p.unitId === 'object' ? p.unitId?.symbol : ''}</td>
                    <td>Tk {p.purchasePrice.toFixed(2)}</td>
                    <td className="font-semibold">{p.currentStock ?? 0}</td>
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
                  <select className="select select-bordered select-sm" {...register('unitId')}>
                    {units.map((u) => (
                      <option key={u._id} value={u._id}>{u.name} ({u.symbol})</option>
                    ))}
                  </select>
                </div>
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
                  <label className="label py-1"><span className="label-text text-xs">Opening Stock</span></label>
                  <input type="number" step="0.01" className="input input-bordered input-sm" {...register('openingStock')} />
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
