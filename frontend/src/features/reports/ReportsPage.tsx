import { useQuery } from '@tanstack/react-query';
import { Download, Printer } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/lib/api';

const REPORT_TYPES = [
  { key: 'current-stock', label: 'Current Stock' },
  { key: 'inventory-valuation', label: 'Inventory Valuation' },
  { key: 'stock-in', label: 'Stock-In History' },
  { key: 'stock-out', label: 'Stock-Out History' },
  { key: 'damaged-stock', label: 'Damaged Stock' },
  { key: 'expired-stock', label: 'Expired Stock' },
  { key: 'purchases', label: 'Purchase History' },
  { key: 'adjustments', label: 'Adjustment History' },
  { key: 'movements', label: 'All Stock Movements' },
];

export function ReportsPage() {
  const [reportType, setReportType] = useState('current-stock');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['report', reportType, startDate, endDate],
    queryFn: async () =>
      (
        await api.get(`/reports/${reportType}`, {
          params: {
            startDate: startDate || undefined,
            endDate: endDate || undefined,
          },
        })
      ).data.data,
  });

  const downloadCsv = async () => {
    const res = await api.get(`/reports/${reportType}`, {
      params: {
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        format: 'csv',
      },
      responseType: 'blob',
    });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${reportType}-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const rows: Record<string, unknown>[] = Array.isArray(data)
    ? data
    : Array.isArray(data?.items)
      ? data.items
      : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Inventory Reports</h1>
          <p className="text-sm text-base-content/60">Analyze stock, movements, purchases, and valuation</p>
        </div>
        <div className="flex gap-2 no-print">
          <button onClick={downloadCsv} className="btn btn-outline btn-sm gap-1">
            <Download className="w-4 h-4" /> Export CSV
          </button>
          <button onClick={() => window.print()} className="btn btn-outline btn-sm gap-1">
            <Printer className="w-4 h-4" /> Print / PDF
          </button>
        </div>
      </div>

      <div className="card bg-base-100 shadow-sm border border-base-300 p-4 no-print">
        <div className="flex flex-wrap gap-3 items-end">
          <div className="form-control">
            <label className="label py-1"><span className="label-text text-xs">Report Type</span></label>
            <select
              className="select select-bordered select-sm"
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
            >
              {REPORT_TYPES.map((r) => (
                <option key={r.key} value={r.key}>{r.label}</option>
              ))}
            </select>
          </div>
          <div className="form-control">
            <label className="label py-1"><span className="label-text text-xs">Start Date</span></label>
            <input
              type="date"
              className="input input-bordered input-sm"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div className="form-control">
            <label className="label py-1"><span className="label-text text-xs">End Date</span></label>
            <input
              type="date"
              className="input input-bordered input-sm"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
        </div>
      </div>

      {reportType === 'inventory-valuation' && data && !Array.isArray(data) && (
        <div className="stats shadow-sm border border-base-300 bg-base-100 w-full">
          <div className="stat">
            <div className="stat-title">Total Products</div>
            <div className="stat-value text-lg">{data.totalProducts}</div>
          </div>
          <div className="stat">
            <div className="stat-title">Total Quantity</div>
            <div className="stat-value text-lg">{data.totalQuantity}</div>
          </div>
          <div className="stat">
            <div className="stat-title">Total Valuation</div>
            <div className="stat-value text-lg text-success">Tk {data.totalValue?.toLocaleString()}</div>
          </div>
        </div>
      )}

      <div className="card bg-base-100 shadow-sm border border-base-300">
        <div className="overflow-x-auto">
          {isLoading ? (
            <div className="flex justify-center py-8"><span className="loading loading-spinner" /></div>
          ) : rows.length === 0 ? (
            <p className="text-sm text-base-content/60 p-6">No data found for selected report criteria.</p>
          ) : (
            <table className="table table-xs">
              <thead>
                <tr>
                  {Object.keys(rows[0])
                    .filter((k) => k !== '_id' && k !== 'productId' && k !== '__v')
                    .slice(0, 8)
                    .map((col) => (
                      <th key={col} className="uppercase">{col}</th>
                    ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, idx) => (
                  <tr key={idx}>
                    {Object.keys(rows[0])
                      .filter((k) => k !== '_id' && k !== 'productId' && k !== '__v')
                      .slice(0, 8)
                      .map((col) => {
                        const val = row[col];
                        const display =
                          val === null || val === undefined
                            ? '-'
                            : typeof val === 'object'
                              ? ((val as { name?: string; fullName?: string }).name ||
                                (val as { fullName?: string }).fullName ||
                                JSON.stringify(val))
                              : String(val);
                        return <td key={col}>{display}</td>;
                      })}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
