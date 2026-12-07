import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { StatusBadge } from '@/components/common/StatusBadge';
import { api, getErrorMessage } from '@/lib/api';
import { ApiResponse, PaginatedResponse, User, UserRole } from '@/types';

const ROLES: UserRole[] = ['admin', 'manager', 'stock_manager', 'cashier'];

export function UsersPage() {
  const queryClient = useQueryClient();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('stock_manager');
  const [errorMsg, setErrorMsg] = useState('');

  const { data } = useQuery({
    queryKey: ['users'],
    queryFn: async () =>
      (await api.get<PaginatedResponse<User>>('/users', { params: { limit: 100 } })).data,
  });

  const createMutation = useMutation({
    mutationFn: () => api.post<ApiResponse<User>>('/users', { fullName, email, password, role }),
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
      setErrorMsg('');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'active' | 'inactive' }) =>
      api.patch(`/users/${id}/status`, { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users'] }),
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  const roleMutation = useMutation({
    mutationFn: ({ id, newRole }: { id: string; newRole: UserRole }) =>
      api.patch(`/users/${id}/role`, { role: newRole }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users'] }),
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">User Management</h1>
      {errorMsg && <div className="alert alert-error text-sm py-2">{errorMsg}</div>}

      <div className="card bg-base-100 shadow-sm border border-base-300 p-4">
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input className="input input-bordered input-sm" placeholder="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          <input className="input input-bordered input-sm" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input type="password" className="input input-bordered input-sm" placeholder="Password (8+ chars)" value={password} onChange={(e) => setPassword(e.target.value)} />
          <select className="select select-bordered select-sm" value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
            {ROLES.map((r) => (
              <option key={r} value={r}>{r.replace('_', ' ').toUpperCase()}</option>
            ))}
          </select>
          <button
            onClick={() => createMutation.mutate()}
            disabled={!fullName || !email || password.length < 8 || createMutation.isPending}
            className="btn btn-primary btn-sm gap-1"
          >
            <Plus className="w-4 h-4" /> Create User
          </button>
        </div>
      </div>

      <div className="card bg-base-100 shadow-sm border border-base-300">
        <div className="overflow-x-auto">
          <table className="table table-sm">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data?.data.map((u) => (
                <tr key={u._id}>
                  <td className="font-medium">{u.fullName}</td>
                  <td>{u.email}</td>
                  <td>
                    <select
                      className="select select-bordered select-xs"
                      value={u.role}
                      onChange={(e) =>
                        roleMutation.mutate({ id: u._id, newRole: e.target.value as UserRole })
                      }
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>{r.replace('_', ' ')}</option>
                      ))}
                    </select>
                  </td>
                  <td><StatusBadge status={u.status} /></td>
                  <td>
                    <button
                      onClick={() =>
                        statusMutation.mutate({
                          id: u._id,
                          status: u.status === 'active' ? 'inactive' : 'active',
                        })
                      }
                      className="btn btn-ghost btn-xs"
                    >
                      {u.status === 'active' ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
