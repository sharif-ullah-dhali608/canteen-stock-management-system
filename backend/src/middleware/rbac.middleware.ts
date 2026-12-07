import { NextFunction, Request, Response } from 'express';
import { UserRole } from '../types/api.types';
import { AppError } from '../utils/AppError';

export function requireRoles(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
    }
    if (!allowedRoles.includes(req.user.role)) {
      throw new AppError(403, 'Insufficient permissions for this operation', 'FORBIDDEN');
    }
    next();
  };
}
