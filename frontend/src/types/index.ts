export type UserRole = 'admin' | 'manager' | 'stock_manager' | 'cashier';

export interface User {
  _id: string;
  fullName: string;
  email: string;
  profileImage?: string;
  role: UserRole;
  status: 'active' | 'inactive';
  createdAt?: string;
}

export interface Category {
  _id: string;
  name: string;
  description: string;
  status: 'active' | 'archived';
}

export interface ExpenseCategory {
  _id: string;
  name: string;
  description: string;
  status: 'active' | 'archived';
}

export interface Expense {
  _id: string;
  title: string;
  categoryId: { _id: string; name: string } | string;
  amount: number;
  referenceNo: string;
  note: string;
  createdBy?: { _id: string; fullName: string } | string;
  createdAt: string;
}

export interface Unit {
  _id: string;
  name: string;
  symbol: string;
  status: 'active' | 'archived';
}

export interface Product {
  _id: string;
  sku: string;
  name: string;
  description: string;
  categoryId: { _id: string; name: string } | string;
  unitId: { _id: string; name: string; symbol: string } | string;
  additionalUnitIds?: Array<{ _id: string; name: string; symbol: string } | string>;
  purchasePrice: number;
  minimumStock: number;
  reorderQuantity: number;
  imageUrl?: string;
  status: 'active' | 'inactive' | 'archived';
  currentStock?: number;
  balances?: Array<{
    unit: { _id: string; name?: string; symbol: string } | string | null;
    quantity: number;
  }>;
}

export interface Supplier {
  _id: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  status: 'active' | 'inactive';
}

export interface PurchaseItem {
  productId:
    | {
        _id: string;
        sku: string;
        name: string;
        unitId?: { symbol: string } | string;
      }
    | string;
  unitId?: { _id: string; name: string; symbol: string } | string | null;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface Purchase {
  _id: string;
  purchaseNumber: string;
  supplierId: { _id: string; name: string } | string;
  status: 'draft' | 'submitted' | 'approved' | 'received' | 'cancelled';
  items: PurchaseItem[];
  subtotal: number;
  discount: number;
  additionalCost: number;
  totalAmount: number;
  notes: string;
  createdBy?: { _id: string; fullName: string };
  receivedBy?: { _id: string; fullName: string } | null;
  receivedAt?: string | null;
  createdAt: string;
}

export interface StockItem {
  productId: string;
  sku: string;
  name: string;
  category: { _id: string; name: string } | null;
  unit: { _id: string; name: string; symbol: string } | null;
  allowedUnits?: Array<{ _id: string; name: string; symbol: string } | string>;
  purchasePrice: number;
  minimumStock: number;
  reorderQuantity: number;
  currentStock: number;
  balances?: Array<{
    unit: { _id: string; name: string; symbol: string } | string | null;
    quantity: number;
  }>;
  stockValue: number;
  isLowStock: boolean;
  isOutOfStock: boolean;
  status: string;
}

export interface StockMovement {
  _id: string;
  unitId?: { _id: string; name: string; symbol: string } | string | null;
  productId:
    | {
        _id: string;
        sku: string;
        name: string;
        unitId?: { symbol: string } | string;
      }
    | string;
  movementType: string;
  quantity: number;
  referenceType: string;
  reason: string;
  notes: string;
  createdBy?: { _id: string; fullName: string };
  createdAt: string;
}

export interface StockAdjustment {
  _id: string;
  productId: { _id: string; sku: string; name: string };
  currentQuantity: number;
  requestedQuantity: number;
  difference: number;
  reason: string;
  notes: string;
  status: 'pending' | 'approved' | 'rejected';
  requestedBy: { _id: string; fullName: string; role: UserRole };
  reviewedBy?: { _id: string; fullName: string } | null;
  reviewedAt?: string | null;
  reviewNotes?: string;
  createdAt: string;
}

export interface StockCountItem {
  _id?: string;
  productId: { _id: string; sku: string; name: string } | string;
  systemQuantity: number;
  physicalQuantity: number;
  difference: number;
  notes: string;
}

export interface StockCount {
  _id: string;
  countNumber: string;
  status: 'draft' | 'submitted' | 'approved' | 'rejected';
  notes: string;
  createdBy: { _id: string; fullName: string };
  reviewedBy?: { _id: string; fullName: string } | null;
  items?: StockCountItem[];
  createdAt: string;
}

export interface DashboardSummary {
  totalProducts: number;
  totalStockQuantity: number;
  totalInventoryValue: number;
  lowStockCount: number;
  outOfStockCount: number;
  todayStockIn: number;
  todayStockOut: number;
  pendingAdjustmentRequests: number;
  pendingStockCounts: number;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
}

export interface PaginatedResponse<T> {
  success: boolean;
  data: T[];
  pagination: PaginationMeta;
}
