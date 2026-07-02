import React from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    return (
      <div style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border-card)',
        borderRadius: 'var(--radius-md)',
        padding: '10px 14px',
        fontSize: 13
      }}>
        <div style={{ color: 'var(--text-muted)', marginBottom: 4, fontSize: 11 }}>{label}</div>
        {payload.map((p) => (
          <div key={p.dataKey} style={{ color: p.color, fontWeight: 600 }}>
            {p.name}: {p.value}
          </div>
        ))}
      </div>
    );
  }
  return null;
};

export default function AttendanceChart({ data = [] }) {
  return (
    <div className="card">
      <div className="section-header">
        <div>
          <div className="section-title">Tren Kehadiran (7 Hari)</div>
          <div className="section-subtitle">Grafik absensi harian</div>
        </div>
      </div>
      <div className="chart-wrapper">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="colorPresent" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--accent-emerald)" stopOpacity={0.25} />
                <stop offset="95%" stopColor="var(--accent-emerald)" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="colorLate" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--accent-amber)" stopOpacity={0.25} />
                <stop offset="95%" stopColor="var(--accent-amber)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
            <XAxis dataKey="date" tick={{ fill: 'var(--text-muted)', fontSize: 12 }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 12 }} tickLine={false} axisLine={false} />
            <Tooltip content={<CustomTooltip />} />
            <Area
              type="monotone"
              dataKey="present"
              name="Hadir"
              stroke="var(--accent-emerald)"
              strokeWidth={2}
              fill="url(#colorPresent)"
              dot={false}
              activeDot={{ r: 5, fill: 'var(--accent-emerald)' }}
            />
            <Area
              type="monotone"
              dataKey="late"
              name="Terlambat"
              stroke="var(--accent-amber)"
              strokeWidth={2}
              fill="url(#colorLate)"
              dot={false}
              activeDot={{ r: 5, fill: 'var(--accent-amber)' }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
