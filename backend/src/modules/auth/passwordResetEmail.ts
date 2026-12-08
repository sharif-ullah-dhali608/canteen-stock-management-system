import { env } from '../../config/env';
import { AppError } from '../../utils/AppError';

export async function sendPasswordResetEmail(email: string, resetUrl: string): Promise<void> {
  if (!env.RESEND_API_KEY || !env.PASSWORD_RESET_FROM_EMAIL) {
    throw new AppError(
      503,
      'Password reset email is not configured. Contact the administrator.',
      'EMAIL_NOT_CONFIGURED',
    );
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env.PASSWORD_RESET_FROM_EMAIL,
      to: [email],
      subject: 'Reset your Canteen Stock password',
      text: `Use this link to reset your password. It expires in 30 minutes:\n\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    throw new AppError(
      502,
      'Password reset email could not be sent. Please try again later.',
      'EMAIL_DELIVERY_FAILED',
    );
  }
}
