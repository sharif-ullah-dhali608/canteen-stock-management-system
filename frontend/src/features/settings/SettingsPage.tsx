import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChangeEvent, useState } from 'react';
import { useAuth } from '@/features/auth/AuthContext';
import { api, getErrorMessage } from '@/lib/api';
import { ApiResponse, PaginatedResponse, User } from '@/types';

async function prepareProfileImage(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Choose a JPEG, PNG, or WebP image.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Image file must be smaller than 10 MB.');
  }

  const image = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) {
    image.close();
    throw new Error('Could not process this image in your browser.');
  }

  let scale = Math.min(1, 512 / Math.max(image.width, image.height));
  try {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/webp', Math.max(0.35, 0.85 - attempt * 0.08));
      if (dataUrl.length <= 700_000) return dataUrl;
      scale *= 0.8;
    }
  } finally {
    image.close();
  }

  throw new Error('Could not reduce this image to the upload size limit.');
}

interface AuditLog {
  _id: string;
  action: string;
  entityType: string;
  userId?: { fullName: string; email: string } | null;
  createdAt: string;
}

export function SettingsPage() {
  const { user, hasRole, updateUser } = useAuth();
  const queryClient = useQueryClient();
  const [profileImageError, setProfileImageError] = useState('');
  const isAdmin = hasRole('admin');

  const profileImageMutation = useMutation({
    mutationFn: async (profileImage: string) =>
      (
        await api.patch<ApiResponse<User>>('/auth/profile-image', { profileImage })
      ).data.data,
    onSuccess: (updatedUser) => {
      updateUser(updatedUser);
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setProfileImageError('');
    },
    onError: (error) => setProfileImageError(getErrorMessage(error)),
  });

  const handleProfileImageChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      setProfileImageError('');
      const profileImage = await prepareProfileImage(file);
      profileImageMutation.mutate(profileImage);
    } catch (error) {
      setProfileImageError(getErrorMessage(error));
    }
  };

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
        <div className="flex flex-wrap items-center gap-4 mb-4">
          <div className="avatar">
            <div className="w-16 rounded-full bg-primary text-primary-content">
              {user?.profileImage ? (
                <img src={user.profileImage} alt={`${user.fullName} profile`} />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-lg font-bold">
                  {user?.fullName
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((part) => part[0]?.toUpperCase())
                    .join('')}
                </span>
              )}
            </div>
          </div>
          <div className="form-control">
            <label className="label py-1">
              <span className="label-text text-xs">Profile photo</span>
            </label>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="file-input file-input-bordered file-input-sm w-full max-w-xs"
              onChange={handleProfileImageChange}
              disabled={profileImageMutation.isPending}
            />
            {profileImageMutation.isPending && (
              <span className="text-xs text-base-content/60 mt-1">Saving profile photo…</span>
            )}
          </div>
          {user?.profileImage && (
            <button
              type="button"
              className="btn btn-ghost btn-sm text-error"
              onClick={() => profileImageMutation.mutate('')}
              disabled={profileImageMutation.isPending}
            >
              Remove photo
            </button>
          )}
        </div>
        {profileImageError && (
          <div className="alert alert-error text-sm py-2 mb-3">{profileImageError}</div>
        )}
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
