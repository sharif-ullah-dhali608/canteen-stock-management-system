import { ArrowLeft, ArrowRight, Mail } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { api, getErrorMessage } from '@/lib/api';
import { ApiResponse } from '@/types';

interface ResetRequestData {
  message: string;
  resetToken?: string;
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const requestReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setResetToken('');
    setIsSubmitting(true);

    try {
      const response = await api.post<ApiResponse<ResetRequestData>>('/auth/forgot-password', {
        email,
      });
      setNotice(response.data.data.message || response.data.message);
      setResetToken(response.data.data.resetToken ?? '');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout>
      <div>
        <Link
          to="/login"
          className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-emerald-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to sign in
        </Link>
        <p className="text-sm font-semibold uppercase tracking-[0.15em] text-emerald-700">
          Account recovery
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
          Forgot your password?
        </h1>
        <p className="mt-3 text-sm leading-6 text-slate-500">
          Enter your work email to request a password reset token.
        </p>

        {error && (
          <div role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}
        {notice && (
          <div role="status" className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <p>{notice}</p>
            {resetToken && (
              <p className="mt-3 break-all rounded-lg bg-white px-3 py-2 font-mono text-xs">
                Development reset token: {resetToken}
              </p>
            )}
          </div>
        )}

        <form onSubmit={requestReset} className="mt-8 space-y-5">
          <div>
            <label htmlFor="reset-email" className="text-sm font-semibold text-slate-700">
              Work email
            </label>
            <div className="relative mt-2">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="reset-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@canteen.com"
                className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-11 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:ring-4 focus:ring-emerald-600/10"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={isSubmitting}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white shadow-lg shadow-emerald-900/15 transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? 'Sending request…' : 'Request reset token'}
            {!isSubmitting && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>

        <div className="mt-6 rounded-xl bg-slate-50 px-4 py-3 text-xs leading-5 text-slate-500">
          Reset links expire after 30 minutes. In local development, use the reset token shown
          after submitting your email.
        </div>
        <p className="mt-6 text-center text-sm text-slate-500">
          Already have a token?{' '}
          <Link to="/reset-password" className="font-semibold text-emerald-700 hover:text-emerald-800">
            Reset password
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
