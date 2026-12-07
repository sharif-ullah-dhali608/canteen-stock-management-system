import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { UserModel } from '../modules/users/user.model';
import { UserRole } from '../types/api.types';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';

interface AccessTokenPayload {
  sub: string;
  email: string;
  role: UserRole;
}

export const authenticate = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
    }

    let decoded: AccessTokenPayload;
    try {
      decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
    } catch {
      throw new AppError(401, 'Invalid or expired access token', 'INVALID_TOKEN');
    }

    const user = await UserModel.findById(decoded.sub).lean();
    if (!user) {
      throw new AppError(401, 'User account not found', 'UNAUTHORIZED');
    }

    if (user.status !== 'active') {
      throw new AppError(403, 'User account is inactive', 'ACCOUNT_INACTIVE');
    }

    req.user = {
      id: user._id.toString(),
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    };

    next();
  },
);
