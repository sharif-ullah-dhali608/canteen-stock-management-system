const COLOR_MAP: Record<string, string> = {
  active: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  approved: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  received: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  in_stock: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  closed: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  open: 'border-sky-200 bg-sky-50 text-sky-700',
  submitted: 'border-sky-200 bg-sky-50 text-sky-700',
  pending: 'border-amber-200 bg-amber-50 text-amber-700',
  low_stock: 'border-amber-200 bg-amber-50 text-amber-700',
  draft: 'border-slate-200 bg-slate-100 text-slate-600',
  inactive: 'border-rose-200 bg-rose-50 text-rose-700',
  archived: 'border-slate-200 bg-slate-100 text-slate-500',
  rejected: 'border-rose-200 bg-rose-50 text-rose-700',
  cancelled: 'border-rose-200 bg-rose-50 text-rose-700',
  out_of_stock: 'border-rose-200 bg-rose-50 text-rose-700',
  purchase_in: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  stock_in: 'border-teal-200 bg-teal-50 text-teal-700',
  opening_stock: 'border-sky-200 bg-sky-50 text-sky-700',
  adjustment_in: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  stock_out: 'border-amber-200 bg-amber-50 text-amber-700',
  adjustment_out: 'border-orange-200 bg-orange-50 text-orange-700',
  damaged_out: 'border-rose-200 bg-rose-50 text-rose-700',
  expired_out: 'border-rose-200 bg-rose-50 text-rose-700',
};

export function StatusBadge({ status }: { status: string }) {
  const color = COLOR_MAP[status] || 'border-slate-200 bg-slate-100 text-slate-600';
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${color}`}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
}
