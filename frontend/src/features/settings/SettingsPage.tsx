import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthContext';
import { api } from '@/lib/api';
import { PaginatedResponse } from '@/types';

interface AuditLog {
  _id: string;
  action: string;
  entityType: string;
  userId?: { fullName: string; email: string } | null;
  createdAt: string;
}

export function SettingsPage() {
  const { user, hasRole } = useAuth();
  const isAdmin = hasRole('admin');

  const { data: auditData } = useQuery({
    queryKey: ['audit-logs'],
    queryFn: async () =>
      (await api.get<PaginatedResponse<AuditLog>>('/audit-logs', { params: { limit: 30 } })).data,
    enabled: isAdmin,
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Settings & Profile</h1>

      <div className="card bg-base-100 shadow-sm border border-base-300 p-4 max-w-lg">
        <h2 className="font-bold text-base mb-2">My Account</h2>
        <div className="text-sm space-y-1">
          <div><span className="font-semibold">Name:</span> {user?.fullName}</div>
          <div><span className="font-semibold">Email:</span> {user?.email}</div>
          <div><span className="font-semibold">Role:</span> {user?.role.replace('_', ' ').toUpperCase()}</div>
        </div>
      </div>

      {isAdmin && (
        <div className="card bg-base-100 shadow-sm border border-base-300">
          <div className="card-body p-4">
            <h2 className="card-title text-base">Recent Audit Logs</h2>
            <div className="overflow-x-auto">
              <table className="table table-xs">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>User</th>
                    <th>Action</th>
                    <th>Entity</th>
                  </tr>
                </thead>
                <tbody>
                  {auditData?.data.map((log) => (
                    <tr key={log._id}>
                      <td>{new Date(log.createdAt).toLocaleString()}</td>
                      <td>{log.userId?.fullName || 'System'}</td>
                      <td className="font-mono">{log.action}</td>
                      <td>{log.entityType}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
