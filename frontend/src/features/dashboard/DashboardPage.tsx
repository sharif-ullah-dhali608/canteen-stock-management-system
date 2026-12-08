import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  Boxes,
  DollarSign,
  PackageX,
} from 'lucide-react';
import { StatCard } from '@/components/common/StatCard';
import { StatusBadge } from '@/components/common/StatusBadge';
import { api } from '@/lib/api';
import { ApiResponse, DashboardSummary, Product, StockMovement } from '@/types';

export function DashboardPage() {
  const { data: summary, isLoading } = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: async () => (await api.get<ApiResponse<DashboardSummary>>('/dashboard/summary')).data.data,
  });

  const { data: lowStock = [] } = useQuery({
    queryKey: ['dashboard-low-stock'],
    queryFn: async () => (await api.get<ApiResponse<Product[]>>('/dashboard/low-stock')).data.data,
  });

  const { data: recentMovements = [] } = useQuery({
    queryKey: ['dashboard-recent-movements'],
    queryFn: async () =>
      (await api.get<ApiResponse<StockMovement[]>>('/dashboard/recent-movements')).data.data,
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <span className="loading loading-spinner loading-lg text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-sm text-base-content/60">Real-time canteen inventory overview</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Products"
          value={summary?.totalProducts ?? 0}
          subtitle={`Total Qty: ${summary?.totalStockQuantity ?? 0}`}
          icon={<Boxes className="w-5 h-5" />}
        />
        <StatCard
          title="Inventory Value"
          value={`Tk ${(summary?.totalInventoryValue ?? 0).toLocaleString()}`}
          subtitle="Based on purchase price"
          icon={<DollarSign className="w-5 h-5" />}
          accentClass="text-success"
        />
        <StatCard
          title="Low Stock Alerts"
          value={summary?.lowStockCount ?? 0}
          subtitle={`Out of stock: ${summary?.outOfStockCount ?? 0}`}
          icon={<AlertTriangle className="w-5 h-5" />}
          accentClass="text-warning"
        />
        <StatCard
          title="Pending Approvals"
          value={(summary?.pendingAdjustmentRequests ?? 0) + (summary?.pendingStockCounts ?? 0)}
          subtitle={`Adj: ${summary?.pendingAdjustmentRequests ?? 0} | Counts: ${summary?.pendingStockCounts ?? 0}`}
          icon={<PackageX className="w-5 h-5" />}
          accentClass="text-info"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <StatCard
          title="Today's Stock-In"
          value={summary?.todayStockIn ?? 0}
          icon={<ArrowDownCircle className="w-5 h-5" />}
          accentClass="text-success"
        />
        <StatCard
          title="Today's Stock-Out"
          value={summary?.todayStockOut ?? 0}
          icon={<ArrowUpCircle className="w-5 h-5" />}
          accentClass="text-error"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card bg-base-100 shadow-sm border border-base-300">
          <div className="card-body p-4">
            <h2 className="card-title text-base">Low-Stock Products</h2>
            {lowStock.length === 0 ? (
              <p className="text-sm text-base-content/60 py-4">No low-stock items right now.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="table table-sm">
                  <thead>
                    <tr>
                      <th>SKU</th>
                      <th>Product</th>
                      <th>Stock</th>
                      <th>Min</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lowStock.slice(0, 8).map((p) => (
                      <tr key={p._id}>
                        <td className="font-mono text-xs">{p.sku}</td>
                        <td>{p.name}</td>
                        <td className="font-semibold text-warning">{p.currentStock ?? 0}</td>
                        <td>{p.minimumStock}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="card bg-base-100 shadow-sm border border-base-300">
          <div className="card-body p-4">
            <h2 className="card-title text-base">Recent Stock Movements</h2>
            {recentMovements.length === 0 ? (
              <p className="text-sm text-base-content/60 py-4">No movements recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="table table-sm">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Type</th>
                      <th>Qty</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentMovements.slice(0, 8).map((m) => {
                      const qty =
                        typeof m.quantity === 'object' && m.quantity !== null && '$numberDecimal' in m.quantity
                          ? Number((m.quantity as { $numberDecimal: string }).$numberDecimal)
                          : m.quantity;
                      const productName =
                        m.productId && typeof m.productId === 'object'
                          ? m.productId.name
                          : (m.productId ?? 'Unknown');
                      const unitSymbol =
                        m.unitId && typeof m.unitId === 'object' ? m.unitId.symbol : '';
                      return (
                        <tr key={m._id}>
                          <td>{productName}</td>
                          <td>
                            <StatusBadge status={m.movementType} />
                          </td>
                          <td className="font-semibold">{qty} {unitSymbol}</td>
                          <td className="text-xs text-base-content/60">
                            {new Date(m.createdAt).toLocaleDateString()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
