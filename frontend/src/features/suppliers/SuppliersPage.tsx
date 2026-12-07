import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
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

  const { data } = useQuery({
    queryKey: ['suppliers'],
    queryFn: async () =>
      (await api.get<PaginatedResponse<Supplier>>('/suppliers', { params: { limit: 100 } })).data,
  });

  const createMutation = useMutation({
    mutationFn: () => api.post('/suppliers', { name, contactPerson, phone, email, address }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      setName('');
      setContactPerson('');
      setPhone('');
      setEmail('');
      setAddress('');
      setErrorMsg('');
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  });

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Suppliers</h1>
      {errorMsg && <div className="alert alert-error text-sm py-2">{errorMsg}</div>}

      {canEdit && (
        <div className="card bg-base-100 shadow-sm border border-base-300 p-4">
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <input className="input input-bordered input-sm" placeholder="Supplier name *" value={name} onChange={(e) => setName(e.target.value)} />
            <input className="input input-bordered input-sm" placeholder="Contact person" value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} />
            <input className="input input-bordered input-sm" placeholder="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <input className="input input-bordered input-sm" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <button
              onClick={() => createMutation.mutate()}
              disabled={!name.trim() || createMutation.isPending}
              className="btn btn-primary btn-sm gap-1"
            >
              <Plus className="w-4 h-4" /> Add Supplier
            </button>
          </div>
        </div>
      )}

      <div className="card bg-base-100 shadow-sm border border-base-300">
        <div className="overflow-x-auto">
          <table className="table table-sm">
            <thead>
              <tr>
                <th>Name</th>
                <th>Contact</th>
                <th>Phone</th>
                <th>Email</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data?.data.map((s) => (
                <tr key={s._id}>
                  <td className="font-medium">{s.name}</td>
                  <td>{s.contactPerson}</td>
                  <td>{s.phone}</td>
                  <td>{s.email}</td>
                  <td><StatusBadge status={s.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
