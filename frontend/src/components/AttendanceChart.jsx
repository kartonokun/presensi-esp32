import React from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell } from 'recharts';
import { BarChart3 } from 'lucide-react';

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    const row = payload[0]?.payload || {};
    return (
      <div className="bg-white border-[2.5px] border-black p-3.5 rounded-md shadow-[3px_3px_0_#000]">
        <div className="text-xs font-black text-[#0d0d0d] mb-1">{label}</div>
        <div className="text-xs font-bold text-[#6d28d9]">
          Kehadiran: {row.attendance_rate ?? 0}%
        </div>
        <div className="text-[11px] font-semibold text-gray-600">
          {row.present_today ?? 0} dari {row.total_students ?? 0} siswa hadir
        </div>
      </div>
    );
  }
  return null;
};

export default function AttendanceChart({ data = [] }) {
  return (
    <div className="nb-card p-6 h-full">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-3 border-b-2 border-[#e5dfd6]">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-[#facc15] border-[2px] border-black shadow-[2px_2px_0_#000] rounded-md flex items-center justify-center">
            <BarChart3 size={16} className="text-[#0d0d0d]" />
          </div>
          <div>
            <div className="text-base font-extrabold text-[#0d0d0d]">Persentase Kehadiran Per Kelas</div>
            <div className="text-xs font-semibold text-gray-500">
              Memantau kelas dengan tingkat kehadiran tertinggi maupun terendah hari ini
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-bold text-gray-600">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#84cc16] border border-black" /> 90–100% (Sangat Baik)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#3b82f6] border border-black" /> 81–89% (Baik)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#facc15] border border-black" /> 75–80% (Perlu Perhatian)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#f43f5e] border border-black" /> &lt; 75% (Perlu Pembinaan)
          </span>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="h-[260px] flex items-center justify-center text-sm font-bold text-gray-400">
          Belum ada data kelas terdaftar.
        </div>
      ) : (
        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 10, right: 12, left: -16, bottom: 4 }}>
              <CartesianGrid strokeDasharray="4 4" stroke="#e0dbd2" />
              <XAxis
                dataKey="class_name"
                tick={{ fill: '#0d0d0d', fontSize: 11, fontWeight: 700, fontFamily: 'Space Grotesk' }}
                tickLine={false}
                axisLine={{ stroke: '#0d0d0d', strokeWidth: 2 }}
              />
              <YAxis
                domain={[0, 100]}
                unit="%"
                tick={{ fill: '#0d0d0d', fontSize: 11, fontWeight: 700, fontFamily: 'Space Grotesk' }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(109, 40, 217, 0.08)' }} />
              <Bar dataKey="attendance_rate" name="Persentase Hadir" stroke="#0d0d0d" strokeWidth={2} radius={[6, 6, 0, 0]} maxBarSize={52}>
                {data.map((entry) => {
                  const rate = Number(entry.attendance_rate ?? 0);
                  const fill = rate >= 90 ? '#84cc16' : rate >= 81 ? '#3b82f6' : rate >= 75 ? '#facc15' : '#f43f5e';
                  return <Cell key={entry.class_name} fill={fill} />;
                })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
