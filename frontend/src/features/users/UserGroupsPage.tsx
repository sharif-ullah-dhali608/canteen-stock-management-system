import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Copy,
  Plus,
  RotateCcw,
  Save,
  Search,
  Shield,
  Trash2,
  UserCog,
  X,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { api, getErrorMessage } from '@/lib/api';
import { ApiResponse } from '@/types';

interface UserGroup {
  _id: string;
  name: string;
  slug: string;
  permissions: string[];
  isSystem: boolean;
  totalUsers: number;
}

interface PermissionGroup {
  module: string;
  items: { key: string; label: string }[];
}

const PERMISSION_MODULES: PermissionGroup[] = [
  {
    module: 'DASHBOARD',
    items: [
      { key: 'dashboard.view', label: 'View Dashboard' },
      { key: 'dashboard.financial', label: 'View Opening & Closing Balance' },
      { key: 'dashboard.low_stock', label: 'View Low Stock Widget' },
    ],
  },
  {
    module: 'PRODUCT',
    items: [
      { key: 'product.view', label: 'Read Product List' },
      { key: 'product.create', label: 'Create Product' },
      { key: 'product.update', label: 'Update Product' },
      { key: 'product.delete', label: 'Archive Product' },
    ],
  },
  {
    module: 'CATEGORY & UNIT',
    items: [
      { key: 'category.view', label: 'Read Category List' },
      { key: 'category.manage', label: 'Manage Categories' },
      { key: 'unit.view', label: 'Read Unit List' },
      { key: 'unit.manage', label: 'Manage Units' },
    ],
  },
  {
    module: 'SUPPLIER & PURCHASE',
    items: [
      { key: 'supplier.view', label: 'Read Supplier List' },
      { key: 'supplier.manage', label: 'Manage Suppliers' },
      { key: 'purchase.view', label: 'Read Purchase List' },
      { key: 'purchase.create', label: 'Create Purchase' },
      { key: 'purchase.receive', label: 'Receive Purchase' },
    ],
  },
  {
    module: 'STOCK & MOVEMENTS',
    items: [
      { key: 'stock.view', label: 'View Stock & Ledger' },
      { key: 'stock.in', label: 'Record Stock-In' },
      { key: 'stock.out', label: 'Record Stock-Out' },
    ],
  },
  {
    module: 'ADJUSTMENT & COUNT',
    items: [
      { key: 'adjustment.view', label: 'View Adjustments' },
      { key: 'adjustment.create', label: 'Request Adjustment' },
      { key: 'adjustment.approve', label: 'Approve / Reject Adjustment' },
      { key: 'stock_count.view', label: 'View Physical Counts' },
      { key: 'stock_count.create', label: 'Create Physical Count' },
      { key: 'stock_count.approve', label: 'Approve Physical Count' },
    ],
  },
  {
    module: 'EXPENSE & CASH',
    items: [
      { key: 'expense.view', label: 'View Expenses' },
      { key: 'expense.manage', label: 'Manage Expenses & Categories' },
      { key: 'cash_balance.view', label: 'View Daily Cash Balance' },
      { key: 'cash_balance.manage', label: 'Record Daily Cash Balance' },
    ],
  },
  {
    module: 'REPORT, USER & AUDIT',
    items: [
      { key: 'report.view', label: 'View & Export Reports' },
      { key: 'user.view', label: 'View Users' },
      { key: 'user.manage', label: 'Manage Users & Groups' },
      { key: 'audit.view', label: 'View Audit Logs' },
    ],
  },
];

function toSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function UserGroupsPage() {
  const queryClient = useQueryClient();
  const [groupName, setGroupName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Manage permissions modal state
  const [permTarget, setPermTarget] = useState<UserGroup | null>(null);
  const [selectedPerms, setSelectedPerms] = useState<string[]>([]);
  const [permSearch, setPermSearch] = useState('');

  // Copy permissions modal state
  const [copyTarget, setCopyTarget] = useState<UserGroup | null>(null);
  const [sourceGroupId, setSourceGroupId] = useState('');

  const { data: groups = [], isLoading } = useQuery({
    queryKey: ['user-groups'],
    queryFn: async () => (await api.get<ApiResponse<UserGroup[]>>('/user-groups')).data.data,
  });

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter(
      (g) => g.name.toLowerCase().includes(q) || g.slug.toLowerCase().includes(q),
    );
  }, [groups, searchQuery]);

  const showSuccess = (msg: string) => {
    setErrorMsg('');
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  const createMutation = useMutation({
    mutationFn: () => api.post('/user-groups', { name: groupName }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-groups'] });
      setGroupName('');
      showSuccess('User group created successfully.');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const updatePermsMutation = useMutation({
    mutationFn: () =>
      api.patch(`/user-groups/${permTarget?._id}/permissions`, { permissions: selectedPerms }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-groups'] });
      setPermTarget(null);
      showSuccess('Permissions updated successfully.');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const copyPermsMutation = useMutation({
    mutationFn: () =>
      api.post(`/user-groups/${copyTarget?._id}/copy-permissions`, { sourceGroupId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-groups'] });
      setCopyTarget(null);
      setSourceGroupId('');
      showSuccess('Permissions copied successfully.');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/user-groups/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-groups'] });
      showSuccess('User group deleted successfully.');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) return;
    createMutation.mutate();
  };

  const openPermModal = (group: UserGroup) => {
    setPermTarget(group);
    setSelectedPerms(group.permissions ?? []);
    setPermSearch('');
  };

  const togglePermission = (key: string) => {
    setSelectedPerms((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  };

  const toggleModule = (mod: PermissionGroup) => {
    const keys = mod.items.map((item) => item.key);
    const allSelected = keys.every((k) => selectedPerms.includes(k));
    if (allSelected) {
      setSelectedPerms((prev) => prev.filter((k) => !keys.includes(k)));
    } else {
      setSelectedPerms((prev) => Array.from(new Set([...prev, ...keys])));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-600">
          Access Control
        </p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">User Group Management</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          Create and manage access roles and module permissions for system users.
        </p>
      </div>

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

      {/* Add New User Group Card */}
      <form
        onSubmit={handleCreate}
        className="rounded-2xl border border-slate-200/90 border-l-4 border-l-teal-500 bg-white p-5 shadow-sm sm:p-6"
      >
        <div className="mb-4 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
          <Plus className="h-4 w-4 text-teal-600" />
          <span>Add New User Group</span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">
              Group Name
            </label>
            <input
              type="text"
              required
              placeholder="e.g., Senior Cashier"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              className="input input-bordered input-sm h-10 w-full rounded-xl text-sm focus:border-teal-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">
              Slug (Auto-Generated)
            </label>
            <input
              type="text"
              readOnly
              value={toSlug(groupName)}
              placeholder="auto_generated_slug"
              className="input input-bordered input-sm h-10 w-full rounded-xl bg-slate-50 font-mono text-sm text-slate-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="submit"
            disabled={!groupName.trim() || createMutation.isPending}
            className="btn h-10 gap-1.5 rounded-xl border-none bg-teal-600 px-5 text-sm font-semibold text-white shadow-sm hover:bg-teal-700 disabled:bg-slate-200 disabled:text-slate-400"
          >
            <Save className="h-4 w-4" />
            Save Group
          </button>
          <button
            type="button"
            onClick={() => setGroupName('')}
            className="btn btn-ghost h-10 gap-1.5 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-600"
          >
            <RotateCcw className="h-4 w-4" />
            Reset
          </button>
        </div>
      </form>

      {/* User Group List Table Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 border-l-4 border-l-teal-500 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-slate-800">User Group List</h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
              {filteredGroups.length}
            </span>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search groups..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="input input-bordered input-sm h-9 w-full rounded-xl pl-9 text-sm sm:w-64 focus:border-teal-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="table w-full">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 pl-6">#</th>
                <th className="py-3.5">Group Name</th>
                <th className="py-3.5">Total Users</th>
                <th className="py-3.5">Edit Permission</th>
                <th className="py-3.5 pr-6 text-right">Delete</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center">
                    <span className="loading loading-spinner loading-md text-teal-600" />
                  </td>
                </tr>
              ) : filteredGroups.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm text-slate-400">
                    No user groups found.
                  </td>
                </tr>
              ) : (
                filteredGroups.map((group, idx) => (
                  <tr key={group._id} className="transition-colors hover:bg-slate-50/80">
                    <td className="py-3.5 pl-6 font-mono text-xs text-slate-400">{idx + 1}</td>
                    <td className="py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-800">{group.name}</span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] text-slate-500">
                          {group.slug}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5">
                      <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-full bg-indigo-50 px-2 text-xs font-bold text-indigo-700">
                        {group.totalUsers}
                      </span>
                    </td>
                    <td className="py-3.5">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openPermModal(group)}
                          title="Manage Permissions"
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100"
                        >
                          <UserCog className="h-3.5 w-3.5" />
                          <span>Permissions ({group.permissions?.length ?? 0})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCopyTarget(group);
                            setSourceGroupId('');
                          }}
                          title="Copy Permissions"
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copy</span>
                        </button>
                      </div>
                    </td>
                    <td className="py-3.5 pr-6 text-right">
                      <button
                        type="button"
                        disabled={group.isSystem || deleteMutation.isPending}
                        onClick={() => deleteMutation.mutate(group._id)}
                        title={group.isSystem ? 'System group cannot be deleted' : 'Delete group'}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 transition-colors hover:bg-rose-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Manage Permissions Modal */}
      {permTarget && (
        <dialog className="modal modal-open">
          <div className="modal-box max-w-5xl p-0 overflow-hidden rounded-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-indigo-600 px-5 py-4 text-white">
              <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide">
                <Shield className="h-4 w-4" />
                <span>Manage Permissions: {permTarget.name}</span>
              </div>

              <div className="flex flex-1 items-center justify-end gap-2.5">
                <div className="relative w-full max-w-xs">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-indigo-200" />
                  <input
                    type="text"
                    placeholder="Global search permissions..."
                    value={permSearch}
                    onChange={(e) => setPermSearch(e.target.value)}
                    className="input input-sm h-8 w-full rounded-lg border-none bg-indigo-500/80 pl-8 text-xs text-white placeholder:text-indigo-200 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  disabled={updatePermsMutation.isPending}
                  onClick={() => updatePermsMutation.mutate()}
                  className="btn btn-sm h-8 rounded-lg border-none bg-white px-4 text-xs font-bold text-indigo-700 hover:bg-indigo-50"
                >
                  {updatePermsMutation.isPending ? 'Saving...' : 'Update Permissions'}
                </button>
                <button
                  type="button"
                  onClick={() => setPermTarget(null)}
                  className="btn btn-circle btn-ghost btn-xs text-white hover:bg-indigo-500"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="max-h-[70vh] overflow-y-auto bg-slate-50 p-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {PERMISSION_MODULES.map((mod) => {
                  const q = permSearch.trim().toLowerCase();
                  const visibleItems = q
                    ? mod.items.filter(
                        (it) =>
                          it.label.toLowerCase().includes(q) ||
                          mod.module.toLowerCase().includes(q),
                      )
                    : mod.items;
                  if (visibleItems.length === 0) return null;

                  const allChecked = mod.items.every((it) => selectedPerms.includes(it.key));

                  return (
                    <div
                      key={mod.module}
                      className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                    >
                      <label className="mb-3 flex cursor-pointer items-center justify-between border-b border-slate-100 pb-2">
                        <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-700">
                          <input
                            type="checkbox"
                            checked={allChecked}
                            onChange={() => toggleModule(mod)}
                            className="checkbox checkbox-xs checkbox-primary"
                          />
                          {mod.module}
                        </span>
                        <Shield className="h-3.5 w-3.5 text-slate-300" />
                      </label>

                      <div className="space-y-2">
                        {visibleItems.map((it) => (
                          <label
                            key={it.key}
                            className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 hover:text-slate-900"
                          >
                            <input
                              type="checkbox"
                              checked={selectedPerms.includes(it.key)}
                              onChange={() => togglePermission(it.key)}
                              className="checkbox checkbox-xs checkbox-primary"
                            />
                            <span>{it.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </dialog>
      )}

      {/* Copy Permissions Modal */}
      {copyTarget && (
        <dialog className="modal modal-open">
          <div className="modal-box max-w-md overflow-hidden rounded-2xl p-0">
            <div className="flex items-center justify-between bg-teal-600 px-5 py-3.5 text-white">
              <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide">
                <Copy className="h-4 w-4" />
                <span>Copy Permissions</span>
              </div>
              <button
                type="button"
                onClick={() => setCopyTarget(null)}
                className="btn btn-circle btn-ghost btn-xs text-white hover:bg-teal-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">
                  Target Group (To)
                </label>
                <input
                  type="text"
                  readOnly
                  value={copyTarget.name}
                  className="input input-bordered input-sm h-10 w-full rounded-xl bg-slate-100 text-sm font-semibold text-slate-700"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">
                  Source Group (From)
                </label>
                <select
                  value={sourceGroupId}
                  onChange={(e) => setSourceGroupId(e.target.value)}
                  className="select select-bordered select-sm h-10 w-full rounded-xl text-sm"
                >
                  <option value="">Select Source Group...</option>
                  {groups
                    .filter((g) => g._id !== copyTarget._id)
                    .map((g) => (
                      <option key={g._id} value={g._id}>
                        {g.name} ({g.permissions?.length ?? 0} permissions)
                      </option>
                    ))}
                </select>
                <p className="mt-1.5 text-[11px] italic text-slate-400">
                  * Permissions will be copied FROM this group TO the target group.
                </p>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  disabled={!sourceGroupId || copyPermsMutation.isPending}
                  onClick={() => copyPermsMutation.mutate()}
                  className="btn btn-sm h-9 rounded-xl border-none bg-teal-600 px-5 text-xs font-bold text-white hover:bg-teal-700"
                >
                  {copyPermsMutation.isPending ? 'Copying...' : 'Copy Now'}
                </button>
              </div>
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
}
