import { Request, Response } from 'express';
import { env } from '../../config/env';
import { AppError } from '../../utils/AppError';
import { sendSuccess } from '../../utils/apiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import * as authService from './auth.service';

const REFRESH_COOKIE_NAME = 'refreshToken';

function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: env.NODE_ENV === 'production' ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export const register = asyncHandler(async (req: Request, res: Response) => {
  const user = await authService.registerUser(req.body);
  sendSuccess(res, user, 'User registered successfully', 201);
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.loginUser(req.body, req.requestId);
  setRefreshCookie(res, result.refreshToken);
  sendSuccess(res, result, 'Login successful');
});

export const refresh = asyncHandler(async (req: Request, res: Response) => {
  const token =
    (req.body?.refreshToken as string | undefined) ||
    (req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined);
  if (!token) {
    throw new AppError(401, 'Refresh token is required', 'MISSING_REFRESH_TOKEN');
  }
  const result = await authService.refreshAccessToken(token);
  setRefreshCookie(res, result.refreshToken);
  sendSuccess(res, result, 'Token refreshed successfully');
});

export const logout = asyncHandler(async (req: Request, res: Response) => {
  const token =
    (req.body?.refreshToken as string | undefined) ||
    (req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined);
  await authService.logoutUser(token);
  res.clearCookie(REFRESH_COOKIE_NAME);
  sendSuccess(res, null, 'Logged out successfully');
});

export const forgotPassword = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.requestPasswordReset(req.body.email);
  sendSuccess(res, result, result.message);
});

export const resetPassword = asyncHandler(async (req: Request, res: Response) => {
  await authService.resetPassword(req.body.token, req.body.newPassword);
  sendSuccess(res, null, 'Password reset successfully');
});

export const me = asyncHandler(async (req: Request, res: Response) => {
  const user = await authService.getCurrentUser(req.user!.id);
  sendSuccess(res, user, 'Current user profile');
});

export const updateProfileImage = asyncHandler(async (req: Request, res: Response) => {
  const user = await authService.updateProfileImage(
    req.user!.id,
    req.body.profileImage,
    req.requestId,
  );
  sendSuccess(res, user, 'Profile image updated successfully');
});
