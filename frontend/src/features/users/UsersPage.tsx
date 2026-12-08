import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Plus,
  Search,
  Shield,
  User as UserIcon,
  UserCheck,
  UserPlus,
  Users,
  UserX,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { StatusBadge } from '@/components/common/StatusBadge';
import { api, getErrorMessage } from '@/lib/api';
import { ApiResponse, PaginatedResponse, User, UserRole } from '@/types';

const ROLES: UserRole[] = ['admin', 'manager', 'stock_manager', 'cashier'];

const ROLE_STYLES: Record<UserRole, string> = {
  admin: 'border-purple-200 bg-purple-50 text-purple-700',
  manager: 'border-teal-200 bg-teal-50 text-teal-700',
  stock_manager: 'border-amber-200 bg-amber-50 text-amber-700',
  cashier: 'border-sky-200 bg-sky-50 text-sky-700',
};

export function UsersPage() {
  const queryClient = useQueryClient();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<UserRole>('stock_manager');
  const [profileImage, setProfileImage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Search & Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');

  const { data, isLoading } = useQuery({
    queryKey: ['users'],
    queryFn: async () =>
      (await api.get<PaginatedResponse<User>>('/users', { params: { limit: 100 } })).data,
  });

  const users = data?.data ?? [];

  const stats = useMemo(() => {
    const total = users.length;
    const active = users.filter((u) => u.status === 'active').length;
    const privileged = users.filter((u) => u.role === 'admin' || u.role === 'manager').length;
    return { total, active, privileged };
  }, [users]);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const matchesSearch =
        u.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.email.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesRole = roleFilter === 'all' || u.role === roleFilter;
      return matchesSearch && matchesRole;
    });
  }, [users, searchQuery, roleFilter]);

  const createMutation = useMutation({
    mutationFn: () =>
      api.post<ApiResponse<User>>('/users', {
        fullName,
        email,
        password,
        role,
        profileImage: profileImage || undefined,
      }),
    onSuccess: async (response) => {
      const createdUser = response.data.data;
      queryClient.setQueryData<PaginatedResponse<User>>(['users'], (current) => {
        if (!current) return current;

        const alreadyPresent = current.data.some((user) => user._id === createdUser._id);
        if (alreadyPresent) return current;

        return {
          ...current,
          data: [createdUser, ...current.data],
          pagination: {
            ...current.pagination,
            total: current.pagination.total + 1,
          },
        };
      });
      await queryClient.invalidateQueries({ queryKey: ['users'] });
      setFullName('');
      setEmail('');
      setPassword('');
      setProfileImage('');
      setErrorMsg('');
      setSuccessMsg(`User "${createdUser.fullName}" created successfully.`);
      setTimeout(() => setSuccessMsg(''), 4000);
    },
    onError: (err) => {
      setSuccessMsg('');
      setErrorMsg(getErrorMessage(err));
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'active' | 'inactive' }) =>
      api.patch(`/users/${id}/status`, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setErrorMsg('');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const roleMutation = useMutation({
    mutationFn: ({ id, newRole }: { id: string; newRole: UserRole }) =>
      api.patch(`/users/${id}/role`, { role: newRole }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setErrorMsg('');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim() || password.length < 8) return;
    createMutation.mutate();
  };

  const getInitials = (name: string) =>
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || 'U';

  return (
    <div className="space-y-6">
      {/* Page Header & Quick Stats */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-600">
            Access Control
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">User Management</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Create staff accounts, assign workspace roles, and manage access permissions.
          </p>
        </div>

        {/* Stat Pills */}
        <div className="grid grid-cols-3 gap-3">
          <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-sm">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <Users className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase text-slate-400">Total Staff</p>
              <p className="text-lg font-bold text-slate-800">{stats.total}</p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-2xl border border-emerald-200/70 bg-white px-4 py-3 shadow-sm">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <UserCheck className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase text-slate-400">Active</p>
              <p className="text-lg font-bold text-emerald-600">{stats.active}</p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-2xl border border-teal-200/70 bg-white px-4 py-3 shadow-sm">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
              <Shield className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase text-slate-400">Admins/Mgr</p>
              <p className="text-lg font-bold text-teal-700">{stats.privileged}</p>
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

      {/* Add New User Card */}
      <form
        onSubmit={handleCreateSubmit}
        className="rounded-2xl border border-slate-200/90 border-l-4 border-l-teal-500 bg-white p-5 shadow-sm sm:p-6"
      >
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
            <UserPlus className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Add New Team Member</h2>
            <p className="text-xs text-slate-500">
              Fill in the details below to grant system access to a new user.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
          {/* Full Name */}
          <div className="lg:col-span-3">
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
              Full Name <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <UserIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                className="input input-bordered input-sm h-10 w-full rounded-xl pl-9 text-sm focus:border-teal-500 focus:outline-none"
                placeholder="e.g. Rahim Uddin"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>
          </div>

          {/* Email */}
          <div className="lg:col-span-3">
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
              Email Address <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="email"
                className="input input-bordered input-sm h-10 w-full rounded-xl pl-9 text-sm focus:border-teal-500 focus:outline-none"
                placeholder="staff@canteen.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </div>

          {/* Password */}
          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
              Password <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type={showPassword ? 'text' : 'password'}
                className="input input-bordered input-sm h-10 w-full rounded-xl pl-9 pr-9 text-sm focus:border-teal-500 focus:outline-none"
                placeholder="8+ chars"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={8}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                tabIndex={-1}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Role */}
          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
              Assign Role
            </label>
            <select
              className="select select-bordered select-sm h-10 w-full rounded-xl text-sm font-medium focus:border-teal-500 focus:outline-none"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r.replace('_', ' ').toUpperCase()}
                </option>
              ))}
            </select>
          </div>

          {/* Submit Button */}
          <div className="lg:col-span-2">
            <button
              type="submit"
              disabled={!fullName.trim() || !email.trim() || password.length < 8 || createMutation.isPending}
              className="btn h-10 w-full gap-1.5 rounded-xl border-none bg-teal-600 text-sm font-semibold text-white shadow-sm hover:bg-teal-700 disabled:bg-slate-200 disabled:text-slate-400"
            >
              {createMutation.isPending ? (
                <span className="loading loading-spinner loading-xs" />
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  Create User
                </>
              )}
            </button>
          </div>

          {/* Profile Image Upload + Live Preview */}
          <div className="sm:col-span-2 lg:col-span-12">
            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-3">
              <div className="flex h-12 w-12 flex-none items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-teal-500 to-emerald-600 text-xs font-bold text-white shadow-sm ring-2 ring-white">
                {profileImage ? (
                  <img src={profileImage} alt="Preview" className="h-full w-full object-cover" />
                ) : (
                  <span>{fullName.trim() ? fullName.trim().slice(0, 2).toUpperCase() : 'IMG'}</span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-600">
                  Profile Photo (Optional)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  className="file-input file-input-bordered file-input-xs mt-1 w-full max-w-xs rounded-lg"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (file.size > 1_000_000) {
                      setErrorMsg('Image must be smaller than 1 MB');
                      return;
                    }
                    const reader = new FileReader();
                    reader.onload = () => {
                      if (typeof reader.result === 'string') {
                        setProfileImage(reader.result);
                        setErrorMsg('');
                      }
                    };
                    reader.readAsDataURL(file);
                  }}
                />
              </div>
              {profileImage && (
                <button
                  type="button"
                  onClick={() => setProfileImage('')}
                  className="btn btn-ghost btn-xs text-rose-500"
                >
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>
      </form>

      {/* Users Directory Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 border-l-4 border-l-teal-500 bg-white shadow-sm">
        {/* Table Toolbar: Search & Filter */}
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-slate-800">Staff Directory</h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
              {filteredUsers.length}
            </span>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            {/* Search Input */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search name or email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="input input-bordered input-sm h-9 w-full rounded-xl pl-9 text-sm sm:w-60 focus:border-teal-500 focus:outline-none"
              />
            </div>

            {/* Role Filter */}
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="select select-bordered select-sm h-9 rounded-xl text-xs font-semibold uppercase text-slate-600 focus:border-teal-500 focus:outline-none"
            >
              <option value="all">All Roles</option>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r.replace('_', ' ')}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="table w-full">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 pl-6">User</th>
                <th className="py-3.5">Role</th>
                <th className="py-3.5">Status</th>
                <th className="py-3.5 pr-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {isLoading ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-slate-400">
                    <span className="loading loading-spinner loading-md text-teal-600" />
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-sm text-slate-400">
                    No users found matching your filter.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => (
                  <tr key={u._id} className="transition-colors hover:bg-slate-50/80">
                    {/* User Avatar + Name + Email */}
                    <td className="py-3.5 pl-6">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-gradient-to-br from-teal-500 to-emerald-600 text-xs font-bold text-white shadow-sm">
                          {u.profileImage ? (
                            <img
                              src={u.profileImage}
                              alt={u.fullName}
                              className="h-full w-full rounded-full object-cover"
                            />
                          ) : (
                            getInitials(u.fullName)
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-bold text-slate-800">{u.fullName}</p>
                          <p className="truncate text-xs text-slate-500">{u.email}</p>
                        </div>
                      </div>
                    </td>

                    {/* Role Selector */}
                    <td className="py-3.5">
                      <select
                        className={`select select-bordered select-xs h-8 rounded-lg border font-bold uppercase tracking-wide focus:outline-none ${ROLE_STYLES[u.role]}`}
                        value={u.role}
                        disabled={roleMutation.isPending}
                        onChange={(e) =>
                          roleMutation.mutate({ id: u._id, newRole: e.target.value as UserRole })
                        }
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r} className="bg-white text-slate-800">
                            {r.replace('_', ' ')}
                          </option>
                        ))}
                      </select>
                    </td>

                    {/* Status Badge */}
                    <td className="py-3.5">
                      <StatusBadge status={u.status} />
                    </td>

                    {/* Activate / Deactivate Action */}
                    <td className="py-3.5 pr-6 text-right">
                      <button
                        type="button"
                        disabled={statusMutation.isPending}
                        onClick={() =>
                          statusMutation.mutate({
                            id: u._id,
                            status: u.status === 'active' ? 'inactive' : 'active',
                          })
                        }
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${u.status === 'active'
                            ? 'border-rose-200 bg-rose-50/60 text-rose-600 hover:bg-rose-100'
                            : 'border-emerald-200 bg-emerald-50/60 text-emerald-700 hover:bg-emerald-100'
                          }`}
                      >
                        {u.status === 'active' ? (
                          <>
                            <UserX className="h-3.5 w-3.5" />
                            Deactivate
                          </>
                        ) : (
                          <>
                            <UserCheck className="h-3.5 w-3.5" />
                            Activate
                          </>
                        )}
                      </button>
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