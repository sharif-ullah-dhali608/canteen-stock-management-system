import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { env } from './config/env';
import { errorHandler } from './middleware/error.middleware';
import { requestIdMiddleware } from './middleware/requestId.middleware';
import adjustmentRoutes from './modules/adjustments/adjustment.routes';
import auditLogRoutes from './modules/audit-logs/auditLog.routes';
import authRoutes from './modules/auth/auth.routes';
import categoryRoutes from './modules/categories/category.routes';
import dailyBalanceRoutes from './modules/daily-balances/dailyBalance.routes';
import dashboardRoutes from './modules/dashboard/dashboard.routes';
import expenseRoutes from './modules/expenses/expense.routes';
import productRoutes from './modules/products/product.routes';
import purchaseRoutes from './modules/purchases/purchase.routes';
import reportRoutes from './modules/reports/report.routes';
import roleRoutes from './modules/roles/role.routes';
import stockCountRoutes from './modules/stock-counts/stockCount.routes';
import stockRoutes from './modules/stock/stock.routes';
import supplierRoutes from './modules/suppliers/supplier.routes';
import unitRoutes from './modules/units/unit.routes';
import userGroupRoutes from './modules/user-groups/userGroup.routes';
import userRoutes from './modules/users/user.routes';
import { sendError, sendSuccess } from './utils/apiResponse';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.FRONTEND_URL.split(',').map((s) => s.trim()),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(cookieParser());
  app.use(requestIdMiddleware);

  if (env.NODE_ENV !== 'test') {
    app.use(
      '/api/v1',
      rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 1000,
        standardHeaders: true,
        legacyHeaders: false,
      }),
    );
  }

  app.get('/api/v1/health', (_req, res) => {
    sendSuccess(res, { status: 'ok', timestamp: new Date().toISOString() }, 'API is healthy');
  });

  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/users', userRoutes);
  app.use('/api/v1/user-groups', userGroupRoutes);
  app.use('/api/v1/roles', roleRoutes);
  app.use('/api/v1/dashboard', dashboardRoutes);
  app.use('/api/v1/products', productRoutes);
  app.use('/api/v1/categories', categoryRoutes);
  app.use('/api/v1/expenses', expenseRoutes);
  app.use('/api/v1/daily-balances', dailyBalanceRoutes);
  app.use('/api/v1/units', unitRoutes);
  app.use('/api/v1/suppliers', supplierRoutes);
  app.use('/api/v1/purchases', purchaseRoutes);
  app.use('/api/v1/stock', stockRoutes);
  app.use('/api/v1/adjustments', adjustmentRoutes);
  app.use('/api/v1/stock-counts', stockCountRoutes);
  app.use('/api/v1/reports', reportRoutes);
  app.use('/api/v1/audit-logs', auditLogRoutes);

  app.use((_req, res) => {
    sendError(res, 404, 'Endpoint not found', 'NOT_FOUND');
  });

  app.use(errorHandler);

  return app;
}
