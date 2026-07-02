import React from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white border-[2.5px] border-black p-3 rounded-md shadow-[3px_3px_0_#000] text-xs font-bold">
        <div className="text-gray-500 mb-1">{label}</div>
        {payload.map((p) => (
          <div key={p.dataKey} style={{ color: p.stroke }} className="flex justify-between gap-4">
            <span>{p.name}:</span>
            <span>{p.value} Siswa</span>
          </div>
        ))}
      </div>
    );
  }
  return null;
};

export default function AttendanceChart({ data = [] }) {
  return (
    <div className="nb-card p-5">
      <div className="flex items-center justify-between mb-4">
        <div>
          <div className="text-base font-extrabold text-[#0d0d0d]">Tren Kehadiran (7 Hari)</div>
          <div className="text-xs font-semibold text-gray-500">Statistik absensi harian</div>
        </div>
      </div>
      <div className="h-[240px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e5dfd6" />
            <XAxis dataKey="date" tick={{ fill: '#0d0d0d', fontSize: 11, fontWeight: 'bold' }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fill: '#0d0d0d', fontSize: 11, fontWeight: 'bold' }} tickLine={false} axisLine={false} />
            <Tooltip content={<CustomTooltip />} />
            <Area
              type="monotone"
              dataKey="present"
              name="Hadir"
              stroke="#10b981"
              strokeWidth={3}
              fill="#10b981"
              fillOpacity={0.15}
              dot={{ stroke: '#0d0d0d', strokeWidth: 2, r: 4, fill: '#10b981' }}
              activeDot={{ stroke: '#0d0d0d', strokeWidth: 2, r: 6, fill: '#10b981' }}
            />
            <Area
              type="monotone"
              dataKey="late"
              name="Terlambat"
              stroke="#f59e0b"
              strokeWidth={3}
              fill="#f59e0b"
              fillOpacity={0.15}
              dot={{ stroke: '#0d0d0d', strokeWidth: 2, r: 4, fill: '#f59e0b' }}
              activeDot={{ stroke: '#0d0d0d', strokeWidth: 2, r: 6, fill: '#f59e0b' }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
