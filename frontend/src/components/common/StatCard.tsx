import React from 'react';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon?: React.ReactNode;
  accentClass?: string;
}

export function StatCard({ title, value, subtitle, icon, accentClass = 'text-primary' }: StatCardProps) {
  return (
    <div className="card bg-base-100 shadow-sm border border-base-300">
      <div className="card-body p-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-base-content/60">
            {title}
          </span>
          {icon && <span className={accentClass}>{icon}</span>}
        </div>
        <div className={`text-2xl font-bold mt-1 ${accentClass}`}>{value}</div>
        {subtitle && <div className="text-xs text-base-content/60">{subtitle}</div>}
      </div>
    </div>
  );
}
