import { Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '@/components/common/ProtectedRoute';
import { AppLayout } from '@/components/layout/AppLayout';
import { AdjustmentsPage } from '@/features/adjustments/AdjustmentsPage';
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage';
import { CategoriesPage } from '@/features/categories/CategoriesPage';
import { CashBalancePage } from '@/features/CashBalancePage/cashBalancePage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { AddExpensePage } from '@/features/expenses/AddExpensePage';
import {
  AddExpenseCategoryPage,
  ExpenseCategoryListPage,
} from '@/features/expenses/ExpenseCategoriesPage';
import { ExpenseMonthlyReportPage } from '@/features/expenses/ExpenseMonthlyReportPage';
import { ExpensesListPage } from '@/features/expenses/ExpensesListPage';
import { ProductsPage } from '@/features/products/ProductsPage';
import { PurchasesPage } from '@/features/purchases/PurchasesPage';
import { ReportsPage } from '@/features/reports/ReportsPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { StockCountsPage } from '@/features/stock-counts/StockCountsPage';
import { StockPage } from '@/features/stock/StockPage';
import { SuppliersPage } from '@/features/suppliers/SuppliersPage';
import { UnitsPage } from '@/features/units/UnitsPage';
import { UserGroupsPage } from '@/features/users/UserGroupsPage';
import { UsersPage } from '@/features/users/UsersPage';

export function AppRouter() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/products" element={<ProductsPage />} />
          <Route path="/stock" element={<StockPage />} />
          <Route path="/settings" element={<SettingsPage />} />

          <Route element={<ProtectedRoute allowedRoles={['admin', 'manager', 'stock_manager']} />}>
            <Route path="/adjustments" element={<AdjustmentsPage />} />
            <Route path="/stock-counts" element={<StockCountsPage />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['admin', 'manager']} />}>
            <Route path="/suppliers" element={<SuppliersPage />} />
            <Route path="/purchases" element={<PurchasesPage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/expense-categories/add" element={<AddExpenseCategoryPage />} />
            <Route path="/expense-categories" element={<ExpenseCategoryListPage />} />
            <Route path="/expenses/add" element={<AddExpensePage />} />
            <Route path="/expenses" element={<ExpensesListPage />} />
            <Route path="/expenses/monthly-report" element={<ExpenseMonthlyReportPage />} />
            <Route path="/cash-balance" element={<CashBalancePage />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
            <Route path="/categories" element={<CategoriesPage />} />
            <Route path="/units" element={<UnitsPage />} />
            <Route path="/users" element={<UsersPage />} />
            <Route path="/user-groups" element={<UserGroupsPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
