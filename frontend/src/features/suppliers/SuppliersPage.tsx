import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  CheckCircle2,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  Truck,
  User as UserIcon,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { StatusBadge } from '@/components/common/StatusBadge';
import { useAuth } from '@/features/auth/AuthContext';
import { api, getErrorMessage } from '@/lib/api';
import { PaginatedResponse, Supplier } from '@/types';

export function SuppliersPage() {
  const { hasRole } = useAuth();
  const canEdit = hasRole('admin', 'manager');
  const queryClient = useQueryClient();

  const [name, setName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Search & Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  const { data, isLoading } = useQuery({
    queryKey: ['suppliers'],
    queryFn: async () =>
      (await api.get<PaginatedResponse<Supplier>>('/suppliers', { params: { limit: 100 } })).data,
  });

  const suppliers = data?.data ?? [];

  const stats = useMemo(() => {
    const total = suppliers.length;
    const active = suppliers.filter((s) => s.status === 'active').length;
    return { total, active };
  }, [suppliers]);

  const filteredSuppliers = useMemo(() => {
    return suppliers.filter((s) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        s.name.toLowerCase().includes(q) ||
        (s.contactPerson && s.contactPerson.toLowerCase().includes(q)) ||
        (s.phone && s.phone.toLowerCase().includes(q)) ||
        (s.email && s.email.toLowerCase().includes(q));
      const matchesStatus = statusFilter === 'all' || s.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [suppliers, searchQuery, statusFilter]);

  const createMutation = useMutation({
    mutationFn: () => api.post('/suppliers', { name, contactPerson, phone, email, address }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      setSuccessMsg(`Supplier "${name}" added successfully.`);
      setName('');
      setContactPerson('');
      setPhone('');
      setEmail('');
      setAddress('');
      setErrorMsg('');
      setTimeout(() => setSuccessMsg(''), 4000);
    },
    onError: (err) => {
      setSuccessMsg('');
      setErrorMsg(getErrorMessage(err));
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    createMutation.mutate();
  };

  const getInitials = (supplierName: string) =>
    supplierName
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || 'S';

  return (
    <div className="space-y-6">
      {/* Page Header & Quick Stats */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-600">
            Purchasing & Vendors
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Suppliers</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Manage vendor directory, contact details, and active supply partners.
          </p>
        </div>

        {/* Stat Cards */}
        <div className="grid grid-cols-2 gap-3">
          <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-sm">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <Truck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase text-slate-400">Total Vendors</p>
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

      {/* Add New Supplier Card */}
      {canEdit && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200/90 border-l-4 border-l-teal-500 bg-white p-5 shadow-sm sm:p-6"
        >
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Add New Supplier</h2>
              <p className="text-xs text-slate-500">
                Register a new vendor or wholesale supplier for canteen purchases.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
            {/* Supplier Name */}
            <div className="lg:col-span-3">
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                Supplier Name <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  className="input input-bordered input-sm h-10 w-full rounded-xl pl-9 text-sm focus:border-teal-500 focus:outline-none"
                  placeholder="e.g. Fresh Foods Ltd."
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
            </div>

            {/* Contact Person */}
            <div className="lg:col-span-2">
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                Contact Person
              </label>
              <div className="relative">
                <UserIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  className="input input-bordered input-sm h-10 w-full rounded-xl pl-9 text-sm focus:border-teal-500 focus:outline-none"
                  placeholder="Manager name"
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                />
              </div>
            </div>

            {/* Phone */}
            <div className="lg:col-span-2">
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                Phone
              </label>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  className="input input-bordered input-sm h-10 w-full rounded-xl pl-9 text-sm focus:border-teal-500 focus:outline-none"
                  placeholder="017XXXXXXXX"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
            </div>

            {/* Email */}
            <div className="lg:col-span-2">
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  className="input input-bordered input-sm h-10 w-full rounded-xl pl-9 text-sm focus:border-teal-500 focus:outline-none"
                  placeholder="vendor@mail.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            {/* Address */}
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                Address
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    className="input input-bordered input-sm h-10 w-full rounded-xl pl-9 text-sm focus:border-teal-500 focus:outline-none"
                    placeholder="Market / Area"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                  />
                </div>

                <button
                  type="submit"
                  disabled={!name.trim() || createMutation.isPending}
                  className="btn h-10 flex-none gap-1.5 rounded-xl border-none bg-teal-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-teal-700 disabled:bg-slate-200 disabled:text-slate-400"
                >
                  {createMutation.isPending ? (
                    <span className="loading loading-spinner loading-xs" />
                  ) : (
                    <>
                      <Plus className="h-4 w-4" />
                      Add
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Suppliers Directory Table Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 border-l-4 border-l-teal-500 bg-white shadow-sm">
        {/* Toolbar: Search & Status Filter */}
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-slate-800">Supplier Directory</h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
              {filteredSuppliers.length}
            </span>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search supplier, contact, phone..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="input input-bordered input-sm h-9 w-full rounded-xl pl-9 text-sm sm:w-64 focus:border-teal-500 focus:outline-none"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
              className="select select-bordered select-sm h-9 rounded-xl text-xs font-semibold uppercase text-slate-600 focus:border-teal-500 focus:outline-none"
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="table w-full">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 pl-6">Supplier</th>
                <th className="py-3.5">Contact Person</th>
                <th className="py-3.5">Phone</th>
                <th className="py-3.5">Email</th>
                <th className="py-3.5 pr-6 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400">
                    <span className="loading loading-spinner loading-md text-teal-600" />
                  </td>
                </tr>
              ) : filteredSuppliers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                      <Truck className="h-6 w-6" />
                    </div>
                    <p className="mt-3 text-sm font-bold text-slate-700">No suppliers found</p>
                    <p className="mt-1 text-xs text-slate-400">
                      {searchQuery || statusFilter !== 'all'
                        ? 'Try clearing your search or filter.'
                        : 'Add your first supplier using the form above.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredSuppliers.map((s) => (
                  <tr key={s._id} className="transition-colors hover:bg-slate-50/80">
                    {/* Supplier Avatar + Name + Address */}
                    <td className="py-3.5 pl-6">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-teal-50 text-xs font-bold text-teal-700 ring-1 ring-teal-200/70">
                          {getInitials(s.name)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-bold text-slate-800">{s.name}</p>
                          {s.address && (
                            <p className="flex items-center gap-1 truncate text-xs text-slate-400">
                              <MapPin className="h-3 w-3 flex-none" />
                              <span className="truncate">{s.address}</span>
                            </p>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Contact Person */}
                    <td className="py-3.5 font-medium text-slate-700">
                      {s.contactPerson || <span className="text-slate-400">-</span>}
                    </td>

                    {/* Phone */}
                    <td className="py-3.5 text-slate-600">
                      {s.phone ? (
                        <a
                          href={`tel:${s.phone}`}
                          className="inline-flex items-center gap-1.5 font-medium text-slate-700 hover:text-teal-600"
                        >
                          <Phone className="h-3.5 w-3.5 text-slate-400" />
                          {s.phone}
                        </a>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>

                    {/* Email */}
                    <td className="py-3.5 text-slate-600">
                      {s.email ? (
                        <a
                          href={`mailto:${s.email}`}
                          className="inline-flex items-center gap-1.5 text-slate-600 hover:text-teal-600"
                        >
                          <Mail className="h-3.5 w-3.5 text-slate-400" />
                          {s.email}
                        </a>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>

                    {/* Status */}
                    <td className="py-3.5 pr-6 text-right">
                      <StatusBadge status={s.status} />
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