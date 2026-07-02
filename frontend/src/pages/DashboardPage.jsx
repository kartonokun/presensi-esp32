import React, { useState, useEffect } from 'react';
import { Users, ClipboardCheck, AlertTriangle, TrendingUp, RefreshCw } from 'lucide-react';
import AttendanceChart from '../components/AttendanceChart';
import LiveFeed from '../components/LiveFeed';
import AiRecommendationCard from '../components/AiRecommendationCard';
import Skeleton from '../components/Skeleton';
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

function StatCard({ label, value, subtext, icon: Icon, bgColor, iconBg }) {
  return (
    <div className={`border-[2.5px] border-black rounded-lg shadow-[5px_5px_0_#0d0d0d] p-6 flex items-start justify-between gap-4 ${bgColor}`}>
      <div className="flex-1 min-w-0">
        <div className="text-[11px] font-black uppercase tracking-wider opacity-80 leading-none">{label}</div>
        <div className="text-4xl font-extrabold tracking-tighter mt-2 mb-1.5 leading-none">{value}</div>
        <div className="text-xs font-bold opacity-70">{subtext}</div>
      </div>
      <div className={`w-12 h-12 border-[2px] border-black shadow-[2px_2px_0_#0d0d0d] rounded-lg flex items-center justify-center flex-shrink-0 ${iconBg}`}>
        <Icon size={22} />
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const [stats, setStats] = useState({ total_students: 0, present_today: 0, late_today: 0, attendance_rate: 0 });
  const [recentFeed, setRecentFeed] = useState([]);
  const [chartData, setChartData] = useState(CHART_PLACEHOLDER);
  const [loadingStats, setLoadingStats] = useState(true);

  const fetchDashboard = () => {
    setLoadingStats(true);
    Promise.all([
      api.get('/dashboard/stats').catch(() => ({ data: {} })),
      api.get('/attendance/today').catch(() => ({ data: { data: [] } })),
    ]).then(([statsRes, feedRes]) => {
      setStats(statsRes.data);
      setRecentFeed(feedRes.data.data ?? []);
    }).finally(() => setLoadingStats(false));
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  const statCards = [
    { label: 'Total Siswa', value: stats.total_students, subtext: 'Terdaftar aktif', icon: Users, bgColor: 'bg-[#6d28d9] text-white', iconBg: 'bg-white/20 text-white' },
    { label: 'Hadir Hari Ini', value: stats.present_today, subtext: 'Dari total siswa', icon: ClipboardCheck, bgColor: 'bg-[#84cc16] text-[#0d0d0d]', iconBg: 'bg-black/10 text-[#0d0d0d]' },
    { label: 'Terlambat', value: stats.late_today, subtext: 'Hari ini', icon: AlertTriangle, bgColor: 'bg-[#facc15] text-[#0d0d0d]', iconBg: 'bg-black/10 text-[#0d0d0d]' },
    { label: 'Kehadiran', value: `${stats.attendance_rate ?? 0}%`, subtext: 'Rata-rata 7 hari', icon: TrendingUp, bgColor: 'bg-[#f43f5e] text-white', iconBg: 'bg-white/20 text-white' },
  ];

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-black text-[#0d0d0d] tracking-tight">Ringkasan Hari Ini</h2>
          <p className="text-sm font-semibold text-gray-500 mt-0.5">
            {new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
        </div>
        <button
          onClick={fetchDashboard}
          className="nb-btn nb-btn-white py-2.5 px-4 text-xs"
          disabled={loadingStats}
        >
          <RefreshCw size={14} className={loadingStats ? 'animate-spin-slow' : ''} />
          Refresh
        </button>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6">
        {loadingStats
          ? Array.from({ length: 4 }).map((_, i) => <Skeleton.StatCard key={i} />)
          : statCards.map(card => <StatCard key={card.label} {...card} />)
        }
      </div>

      {/* AI Recommendation */}
      <AiRecommendationCard />

      {/* Chart + Feed Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        <div className="xl:col-span-3">
          <AttendanceChart data={chartData} />
        </div>
        <div className="xl:col-span-2">
          <LiveFeed initialFeed={recentFeed} />
        </div>
      </div>
    </div>
  );
}
