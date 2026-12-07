const COLOR_MAP: Record<string, string> = {
  active: 'badge-success',
  approved: 'badge-success',
  received: 'badge-success',
  in_stock: 'badge-success',
  submitted: 'badge-info',
  pending: 'badge-warning',
  low_stock: 'badge-warning',
  draft: 'badge-ghost',
  inactive: 'badge-error',
  archived: 'badge-neutral',
  rejected: 'badge-error',
  cancelled: 'badge-error',
  out_of_stock: 'badge-error',
  purchase_in: 'badge-success',
  stock_in: 'badge-success',
  opening_stock: 'badge-info',
  adjustment_in: 'badge-info',
  stock_out: 'badge-warning',
  adjustment_out: 'badge-warning',
  damaged_out: 'badge-error',
  expired_out: 'badge-error',
};

export function StatusBadge({ status }: { status: string }) {
  const color = COLOR_MAP[status] || 'badge-ghost';
  return (
    <span className={`badge badge-sm ${color} uppercase font-medium`}>
      {status.replace(/_/g, ' ')}
    </span>
  );
}
