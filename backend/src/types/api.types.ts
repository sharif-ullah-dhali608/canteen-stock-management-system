export type UserRole = 'admin' | 'manager' | 'stock_manager' | 'cashier';

export const USER_ROLES: readonly UserRole[] = [
  'admin',
  'manager',
  'stock_manager',
  'cashier',
] as const;

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthenticatedUser;
    requestId?: string;
  }
}
