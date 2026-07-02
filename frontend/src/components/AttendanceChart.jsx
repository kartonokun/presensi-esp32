import React from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { TrendingUp } from 'lucide-react';

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white border-[2.5px] border-black p-3.5 rounded-md shadow-[3px_3px_0_#000]">
        <div className="text-xs font-black text-[#0d0d0d] mb-1.5">{label}</div>
        {payload.map((p) => (
          <div key={p.dataKey} className="flex justify-between gap-6 text-xs font-bold" style={{ color: p.stroke }}>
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
    <div className="nb-card p-6 h-full">
      <div className="flex items-center justify-between mb-5 pb-3 border-b-2 border-[#e5dfd6]">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-[#84cc16] border-[2px] border-black shadow-[2px_2px_0_#000] rounded-md flex items-center justify-center">
            <TrendingUp size={16} className="text-[#0d0d0d]" />
          </div>
          <div>
            <div className="text-base font-extrabold text-[#0d0d0d]">Tren Kehadiran (7 Hari)</div>
            <div className="text-xs font-semibold text-gray-500">Statistik absensi harian</div>
          </div>
        </div>
        {/* Legend */}
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#10b981] border border-black" />
            <span className="text-[11px] font-bold text-gray-500">Hadir</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#f59e0b] border border-black" />
            <span className="text-[11px] font-bold text-gray-500">Terlambat</span>
          </div>
        </div>
      </div>
      <div className="h-[260px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="4 4" stroke="#e0dbd2" />
            <XAxis dataKey="date" tick={{ fill: '#0d0d0d', fontSize: 11, fontWeight: 700, fontFamily: 'Space Grotesk' }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fill: '#0d0d0d', fontSize: 11, fontWeight: 700, fontFamily: 'Space Grotesk' }} tickLine={false} axisLine={false} />
            <Tooltip content={<CustomTooltip />} />
            <Area
              type="monotone"
              dataKey="present"
              name="Hadir"
              stroke="#10b981"
              strokeWidth={3}
              fill="#10b981"
              fillOpacity={0.12}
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
              fillOpacity={0.12}
              dot={{ stroke: '#0d0d0d', strokeWidth: 2, r: 4, fill: '#f59e0b' }}
              activeDot={{ stroke: '#0d0d0d', strokeWidth: 2, r: 6, fill: '#f59e0b' }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
