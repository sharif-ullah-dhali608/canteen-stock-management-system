import { Request, Response, Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { sendSuccess } from '../../utils/apiResponse';

const router = Router();

const ROLES_CATALOG = [
  {
    key: 'admin',
    name: 'Admin',
    description: 'Full application access including user, role, catalog, and system management.',
    permissions: [
      'manage_users',
      'assign_roles',
      'manage_products',
      'manage_categories',
      'manage_units',
      'manage_suppliers',
      'manage_purchases',
      'stock_operations',
      'approve_adjustments',
      'approve_stock_counts',
      'view_reports',
      'view_audit_logs',
    ],
  },
  {
    key: 'manager',
    name: 'Manager',
    description: 'Operational management: suppliers, purchases, adjustment/count approvals, reports.',
    permissions: [
      'view_dashboard',
      'view_products',
      'manage_suppliers',
      'manage_purchases',
      'approve_adjustments',
      'approve_stock_counts',
      'view_reports',
      'view_stock_history',
    ],
  },
  {
    key: 'stock_manager',
    name: 'Stock Manager',
    description: 'Inventory operations: stock-in, stock-out, damaged/expired, adjustment requests, counts.',
    permissions: [
      'view_products',
      'record_stock_in',
      'record_stock_out',
      'record_damaged_expired',
      'submit_adjustments',
      'perform_stock_counts',
      'view_stock_history',
    ],
  },
  {
    key: 'cashier',
    name: 'Cashier',
    description: 'Read-only inventory access to view products and available stock.',
    permissions: ['view_products', 'view_available_stock'],
  },
];

router.get('/', authenticate, (_req: Request, res: Response) => {
  sendSuccess(res, ROLES_CATALOG, 'Roles fetched successfully');
});

export default router;
