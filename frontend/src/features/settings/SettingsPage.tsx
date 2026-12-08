import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { History, Mail, Shield, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { ImageDropzone } from '@/components/common/ImageDropzone';
import { StatusBadge } from '@/components/common/StatusBadge';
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

  const handleProfileImageSelect = async (file: File) => {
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

  const userInitials =
    user?.fullName
      ?.split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || 'AD';

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-600">
          Account &amp; Security
        </p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Settings &amp; Profile</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          Manage your profile photo, account details, and review recent system activity.
        </p>
      </div>

      {/* My Account Card */}
      <div className="rounded-2xl border border-slate-200/90 border-l-4 border-l-teal-500 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 flex-none items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-teal-500 to-emerald-600 text-sm font-bold text-white shadow-sm ring-2 ring-teal-100">
              {user?.profileImage ? (
                <img src={user.profileImage} alt={user.fullName} className="h-full w-full object-cover" />
              ) : (
                <span>{userInitials}</span>
              )}
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">My Account</h2>
              <p className="text-xs text-slate-500">Update your avatar and view role info</p>
            </div>
          </div>

          <StatusBadge status={user?.status ?? 'active'} />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-6">
            <ImageDropzone
              imageUrl={user?.profileImage}
              fallbackText={userInitials}
              title="Click to upload profile photo"
              subtitle={
                profileImageMutation.isPending
                  ? 'Saving profile photo...'
                  : 'PNG, JPG or WebP (max 10 MB)'
              }
              disabled={profileImageMutation.isPending}
              onFileSelect={handleProfileImageSelect}
              onRemove={user?.profileImage ? () => profileImageMutation.mutate('') : undefined}
            />
            {profileImageError && (
              <div className="alert alert-error mt-3 rounded-xl py-2 text-xs">{profileImageError}</div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:col-span-6 lg:grid-cols-1">
            <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 px-4 py-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-600">
                <UserCheck className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Full Name
                </p>
                <p className="truncate text-sm font-bold text-slate-800">{user?.fullName}</p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 px-4 py-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
                <Mail className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Email Address
                </p>
                <p className="truncate text-sm font-semibold text-slate-700">{user?.email}</p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 px-4 py-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-purple-50 text-purple-600">
                <Shield className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Assigned Role
                </p>
                <p className="truncate text-sm font-bold uppercase text-purple-700">
                  {user?.role.replace('_', ' ')}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Audit Logs Card */}
      {isAdmin && (
        <div className="overflow-hidden rounded-2xl border border-slate-200/90 border-l-4 border-l-teal-500 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
                <History className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-800">Recent Audit Logs</h2>
                <p className="text-xs text-slate-400">Latest 30 system actions &amp; changes</p>
              </div>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
              {auditData?.data.length ?? 0}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="table w-full">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 pl-6">Time</th>
                  <th className="py-3.5">User</th>
                  <th className="py-3.5">Action</th>
                  <th className="py-3.5 pr-6 text-right">Entity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {auditData?.data.map((log) => (
                  <tr key={log._id} className="transition-colors hover:bg-slate-50/80">
                    <td className="py-3 pl-6 text-xs text-slate-500">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="py-3 font-semibold text-slate-800">
                      {log.userId?.fullName || 'System'}
                    </td>
                    <td className="py-3">
                      <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                        {log.action}
                      </span>
                    </td>
                    <td className="py-3 pr-6 text-right">
                      <span className="inline-flex items-center rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-700">
                        {log.entityType}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
