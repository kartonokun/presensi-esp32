import React, { useState, useEffect } from 'react';
import { Users, ClipboardCheck, AlertTriangle, TrendingUp } from 'lucide-react';
import AttendanceChart from '../components/AttendanceChart';
import LiveFeed from '../components/LiveFeed';
import AiRecommendationCard from '../components/AiRecommendationCard';
import api from '../lib/api';

const CHART_PLACEHOLDER = [
  { date: 'Sen', present: 28, late: 4 },
  { date: 'Sel', present: 31, late: 2 },
  { date: 'Rab', present: 26, late: 6 },
  { date: 'Kam', present: 33, late: 1 },
  { date: 'Jum', present: 30, late: 3 },
  { date: 'Sab', present: 20, late: 2 },
  { date: 'Min', present: 0, late: 0 },
];

export default function DashboardPage() {
  const [stats, setStats] = useState({ total_students: 0, present_today: 0, late_today: 0, attendance_rate: 0 });
  const [recentFeed, setRecentFeed] = useState([]);
  const [chartData, setChartData] = useState(CHART_PLACEHOLDER);

  useEffect(() => {
    api.get('/dashboard/stats').then(res => setStats(res.data)).catch(() => {});
    api.get('/attendance/today').then(res => setRecentFeed(res.data.data ?? [])).catch(() => {});
  }, []);

  const statCards = [
    { label: 'Total Siswa', value: stats.total_students, icon: Users, cardClass: 'bg-[#6d28d9] text-white', iconBg: 'bg-white/20 text-white', change: 'Terdaftar aktif' },
    { label: 'Hadir Hari Ini', value: stats.present_today, icon: ClipboardCheck, cardClass: 'bg-[#84cc16] text-[#0d0d0d]', iconBg: 'bg-black/10 text-[#0d0d0d]', change: 'Dari total siswa' },
    { label: 'Terlambat', value: stats.late_today, icon: AlertTriangle, cardClass: 'bg-[#facc15] text-[#0d0d0d]', iconBg: 'bg-black/10 text-[#0d0d0d]', change: 'Hari ini' },
    { label: 'Tingkat Kehadiran', value: `${stats.attendance_rate ?? 0}%`, icon: TrendingUp, cardClass: 'bg-[#f43f5e] text-white', iconBg: 'bg-white/20 text-white', change: 'Rata-rata 7 hari' },
  ];

  return (
    <div className="space-y-6">
      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {statCards.map((card) => (
          <div key={card.label} className={`border-[2.5px] border-black p-5 rounded-lg shadow-[5px_5px_0_#0d0d0d] flex items-start justify-between gap-4 ${card.cardClass}`}>
            <div className="flex-1 min-w-0">
              <div className="text-[11px] font-black uppercase tracking-wider opacity-80">{card.label}</div>
              <div className="text-3xl font-extrabold tracking-tight mt-1 mb-1">{card.value}</div>
              <div className="text-xs font-bold opacity-75">{card.change}</div>
            </div>
            <div className={`w-11 h-11 border-[2px] border-black shadow-[2px_2px_0_#0d0d0d] rounded-md flex items-center justify-center flex-shrink-0 ${card.iconBg}`}>
              <card.icon size={20} />
            </div>
          </div>
        ))}
      </div>

      {/* AI Recommendation */}
      <AiRecommendationCard />

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <AttendanceChart data={chartData} />
        </div>
        <div>
          <LiveFeed initialFeed={recentFeed} />
        </div>
      </div>
    </div>
  );
}
