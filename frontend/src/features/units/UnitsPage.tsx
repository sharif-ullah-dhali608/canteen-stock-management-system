import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  CheckCircle2,
  Hash,
  Plus,
  RotateCcw,
  Ruler,
  Scale,
  Search,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { StatusBadge } from '@/components/common/StatusBadge';
import { api, getErrorMessage } from '@/lib/api';
import { PaginatedResponse, Unit } from '@/types';

export function UnitsPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Search & Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  const { data, isLoading } = useQuery({
    queryKey: ['units'],
    queryFn: async () =>
      (await api.get<PaginatedResponse<Unit>>('/units', { params: { limit: 100 } })).data,
  });

  const units = data?.data ?? [];

  const stats = useMemo(() => {
    const total = units.length;
    const active = units.filter((u) => u.status === 'active').length;
    return { total, active };
  }, [units]);

  const filteredUnits = useMemo(() => {
    return units.filter((u) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        u.name.toLowerCase().includes(q) || u.symbol.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'all' || u.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [units, searchQuery, statusFilter]);

  const createMutation = useMutation({
    mutationFn: () => api.post('/units', { name: name.trim(), symbol: symbol.trim() }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['units'] });
      setSuccessMsg(`Unit "${name.trim()}" (${symbol.trim()}) added successfully.`);
      setName('');
      setSymbol('');
      setErrorMsg('');
      setTimeout(() => setSuccessMsg(''), 4000);
    },
    onError: (err) => {
      setSuccessMsg('');
      setErrorMsg(getErrorMessage(err));
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/units/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['units'] });
      setErrorMsg('');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const restoreMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/units/${id}`, { status: 'active' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['units'] });
      setErrorMsg('');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !symbol.trim()) return;
    createMutation.mutate();
  };

  return (
    <div className="space-y-6">
      {/* Page Header & Quick Stats */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-600">
            Inventory Configuration
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Units of Measurement</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Define standard measurement units and short symbols for inventory products.
          </p>
        </div>

        {/* Stat Cards */}
        <div className="grid grid-cols-2 gap-3">
          <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-sm">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase text-slate-400">Total Units</p>
              <p className="text-lg font-bold text-slate-800">{stats.total}</p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-2xl border border-emerald-200/70 bg-white px-4 py-3 shadow-sm">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase text-slate-400">Active</p>
              <p className="text-lg font-bold text-emerald-600">{stats.active}</p>
            </div>
          </div>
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

      {/* Add New Unit Card */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200/90 border-l-4 border-l-teal-500 bg-white p-5 shadow-sm sm:p-6"
      >
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
            <Ruler className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Add Measurement Unit</h2>
            <p className="text-xs text-slate-500">
              Create a new unit such as Kilogram (kg), Piece (pcs), or Liter (L).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 sm:items-end">
          {/* Unit Name */}
          <div className="sm:col-span-5">
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
              Unit Name <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <Ruler className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                className="input input-bordered input-sm h-10 w-full rounded-xl pl-9 text-sm focus:border-teal-500 focus:outline-none"
                placeholder="e.g. Kilogram"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
          </div>

          {/* Unit Symbol */}
          <div className="sm:col-span-4">
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
              Short Symbol <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <Hash className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                className="input input-bordered input-sm h-10 w-full rounded-xl pl-9 font-mono text-sm focus:border-teal-500 focus:outline-none"
                placeholder="e.g. kg"
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                required
              />
            </div>
          </div>

          {/* Submit Button */}
          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={!name.trim() || !symbol.trim() || createMutation.isPending}
              className="btn h-10 w-full gap-1.5 rounded-xl border-none bg-teal-600 text-sm font-semibold text-white shadow-sm hover:bg-teal-700 disabled:bg-slate-200 disabled:text-slate-400"
            >
              {createMutation.isPending ? (
                <span className="loading loading-spinner loading-xs" />
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  Add Unit
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      {/* Units Directory Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 border-l-4 border-l-teal-500 bg-white shadow-sm">
        {/* Toolbar: Search & Status Filter */}
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-slate-800">Units Directory</h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
              {filteredUnits.length}
            </span>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search unit or symbol..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="input input-bordered input-sm h-9 w-full rounded-xl pl-9 text-sm sm:w-60 focus:border-teal-500 focus:outline-none"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
              className="select select-bordered select-sm h-9 rounded-xl text-xs font-semibold uppercase text-slate-600 focus:border-teal-500 focus:outline-none"
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="inactive">Archived / Inactive</option>
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="table w-full">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 pl-6">Unit Name</th>
                <th className="py-3.5">Symbol</th>
                <th className="py-3.5">Status</th>
                <th className="py-3.5 pr-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {isLoading ? (
                <tr>
                  <td colSpan={4} className="py-12 text-center text-slate-400">
                    <span className="loading loading-spinner loading-md text-teal-600" />
                  </td>
                </tr>
              ) : filteredUnits.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-12 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                      <Ruler className="h-6 w-6" />
                    </div>
                    <p className="mt-3 text-sm font-bold text-slate-700">No units found</p>
                    <p className="mt-1 text-xs text-slate-400">
                      {searchQuery || statusFilter !== 'all'
                        ? 'Try clearing your search or filter.'
                        : 'Add your first unit of measurement using the form above.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredUnits.map((u) => (
                  <tr key={u._id} className="transition-colors hover:bg-slate-50/80">
                    {/* Unit Name + Icon */}
                    <td className="py-3.5 pl-6">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-teal-50 text-teal-600 ring-1 ring-teal-200/70">
                          <Ruler className="h-4 w-4" />
                        </div>
                        <span className="font-bold text-slate-800">{u.name}</span>
                      </div>
                    </td>

                    {/* Symbol Pill */}
                    <td className="py-3.5">
                      <span className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100/80 px-2.5 py-1 font-mono text-xs font-bold text-slate-700">
                        {u.symbol}
                      </span>
                    </td>

                    {/* Status Badge */}
                    <td className="py-3.5">
                      <StatusBadge status={u.status} />
                    </td>

                    {/* Archive / Reactivate Action */}
                    <td className="py-3.5 pr-6 text-right">
                      {u.status === 'active' ? (
                        <button
                          type="button"
                          onClick={() => archiveMutation.mutate(u._id)}
                          disabled={archiveMutation.isPending}
                          title="Archive"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/60 px-3 py-1.5 text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-100"
                        >
                          <Archive className="h-3.5 w-3.5" />
                          Archive
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => restoreMutation.mutate(u._id)}
                          disabled={restoreMutation.isPending}
                          title="Reactivate"
                          aria-label={`Reactivate ${u.name}`}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Reactivate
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
    </div>
  );
}