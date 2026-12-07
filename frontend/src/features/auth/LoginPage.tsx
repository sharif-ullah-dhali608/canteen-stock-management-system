import { zodResolver } from '@hookform/resolvers/zod';
import { Boxes } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from '@/features/auth/AuthContext';
import { api, getErrorMessage } from '@/lib/api';

const loginSchema = z.object({
  email: z.string().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

type LoginForm = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState('');
  const [authMode, setAuthMode] = useState<'login' | 'forgot' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [notice, setNotice] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (data: LoginForm) => {
    setServerError('');
    try {
      await login(data.email, data.password);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setServerError(getErrorMessage(err));
    }
  };

  const requestReset = async () => {
    setServerError('');
    setNotice('');
    try {
      const res = await api.post('/auth/forgot-password', { email });
      setNotice(res.data.data.resetToken
        ? `Development reset token: ${res.data.data.resetToken}`
        : res.data.message);
      setAuthMode('reset');
    } catch (err) {
      setServerError(getErrorMessage(err));
    }
  };

  const performReset = async () => {
    setServerError('');
    setNotice('');
    try {
      await api.post('/auth/reset-password', { token: resetToken, newPassword });
      setNotice('Password reset successfully. You can now sign in.');
      setAuthMode('login');
      setNewPassword('');
      setResetToken('');
    } catch (err) {
      setServerError(getErrorMessage(err));
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-base-200 p-4">
      <div className="card w-full max-w-md bg-base-100 shadow-lg border border-base-300">
        <div className="card-body">
          <div className="flex flex-col items-center text-center mb-4">
            <div className="p-3 rounded-xl bg-primary/10 text-primary mb-2">
              <Boxes className="w-8 h-8" />
            </div>
            <h1 className="text-2xl font-bold">Canteen Stock Management</h1>
            <p className="text-sm text-base-content/60">Sign in to manage canteen inventory</p>
          </div>

          {serverError && (
            <div className="alert alert-error text-sm py-2">
              <span>{serverError}</span>
            </div>
          )}

          {notice && (
            <div className="alert alert-success text-sm py-2">
              <span>{notice}</span>
            </div>
          )}

          {authMode === 'login' ? (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="form-control">
              <label className="label">
                <span className="label-text font-medium">Email</span>
              </label>
              <input
                type="email"
                placeholder="admin@canteen.local"
                className="input input-bordered w-full"
                {...register('email')}
              />
              {errors.email && (
                <span className="text-error text-xs mt-1">{errors.email.message}</span>
              )}
            </div>

            <div className="form-control">
              <label className="label">
                <span className="label-text font-medium">Password</span>
              </label>
              <input
                type="password"
                placeholder="••••••••"
                className="input input-bordered w-full"
                {...register('password')}
              />
              {errors.password && (
                <span className="text-error text-xs mt-1">{errors.password.message}</span>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="btn btn-primary w-full"
            >
              {isSubmitting ? <span className="loading loading-spinner loading-sm" /> : 'Sign In'}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm w-full"
              onClick={() => {
                setServerError('');
                setNotice('');
                setAuthMode('forgot');
              }}
            >
              Forgot password?
            </button>
          </form>
          ) : authMode === 'forgot' ? (
            <div className="space-y-4">
              <div className="form-control">
                <label className="label"><span className="label-text font-medium">Email</span></label>
                <input
                  type="email"
                  className="input input-bordered w-full"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <button className="btn btn-primary w-full" disabled={!email} onClick={requestReset}>
                Generate Reset Token
              </button>
              <button className="btn btn-ghost btn-sm w-full" onClick={() => setAuthMode('login')}>
                Back to sign in
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <input
                className="input input-bordered w-full"
                placeholder="Reset token"
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
              />
              <input
                type="password"
                className="input input-bordered w-full"
                placeholder="New password (8+ characters)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <button
                className="btn btn-primary w-full"
                disabled={!resetToken || newPassword.length < 8}
                onClick={performReset}
              >
                Reset Password
              </button>
              <button className="btn btn-ghost btn-sm w-full" onClick={() => setAuthMode('login')}>
                Back to sign in
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
