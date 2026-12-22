import React, { useState, useEffect } from 'react';
import { Users, ClipboardCheck, AlertTriangle, UserX, FileText, TrendingUp, RefreshCw, Stethoscope, Clock, Calendar } from 'lucide-react';
import AttendanceChart from '../components/AttendanceChart';
import LiveFeed from '../components/LiveFeed';
import AiRecommendationCard from '../components/AiRecommendationCard';
import Skeleton from '../components/Skeleton';
import api from '../lib/api';

function StatCard({ label, value, subtext, icon: Icon, bgColor, iconBg }) {
  return (
    <div className={`border-[2.5px] border-black rounded-lg shadow-[5px_5px_0_#0d0d0d] p-5 flex items-start justify-between gap-4 ${bgColor}`}>
      <div className="flex-1 min-w-0">
        <div className="text-[11px] font-black uppercase tracking-wider opacity-85 leading-none">{label}</div>
        <div className="text-4xl font-extrabold tracking-tighter mt-2 mb-1.5 leading-none">{value}</div>
        <div className="text-xs font-bold opacity-80">{subtext}</div>
      </div>
      <div className={`w-12 h-12 border-[2px] border-black shadow-[2px_2px_0_#0d0d0d] rounded-lg flex items-center justify-center flex-shrink-0 ${iconBg}`}>
        <Icon size={22} />
      </div>
    </div>
  );
}

const todayYMD = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const formatDMY = (ymd) => {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}/.test(ymd)) return ymd || '-';
  const [y, m, d] = ymd.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
};

export default function DashboardPage() {
  const [selectedDate, setSelectedDate] = useState(todayYMD);
  const [stats, setStats] = useState({
    total_students: 0,
    present_today: 0,
    late_today: 0,
    not_attended_today: 0,
    not_checked_out_today: 0,
    sick_today: 0,
    excused_today: 0,
    absent_today: 0,
    excused_sick_today: 0,
    attendance_rate: 0,
    class_attendance: [],
  });
  const [recentFeed, setRecentFeed] = useState([]);
  const [loadingStats, setLoadingStats] = useState(true);

  const fetchDashboard = (targetDate = selectedDate) => {
    setLoadingStats(true);
    Promise.all([
      api.get('/dashboard/stats', { params: { date: targetDate } }).catch(() => ({ data: {} })),
      api.get('/attendance/today', { params: { date: targetDate } }).catch(() => ({ data: [] })),
    ]).then(([statsRes, feedRes]) => {
      setStats(statsRes.data || {});
      const feedData = Array.isArray(feedRes.data) ? feedRes.data : (feedRes.data?.data ?? []);
      setRecentFeed(feedData);
    }).finally(() => setLoadingStats(false));
  };

  useEffect(() => {
    fetchDashboard(selectedDate);
  }, [selectedDate]);

  const statCards = [
    { label: 'Total Murid', value: stats.total_students ?? 0, subtext: 'Murid aktif terdaftar', icon: Users, bgColor: 'bg-[#6d28d9] text-white', iconBg: 'bg-white/20 text-white' },
    { label: 'Hadir Hari Ini', value: stats.present_today ?? 0, subtext: 'Sudah melakukan presensi', icon: ClipboardCheck, bgColor: 'bg-[#84cc16] text-[#0d0d0d]', iconBg: 'bg-black/10 text-[#0d0d0d]' },
    { label: 'Terlambat', value: stats.late_today ?? 0, subtext: 'Kedisiplinan waktu hari ini', icon: AlertTriangle, bgColor: 'bg-[#facc15] text-[#0d0d0d]', iconBg: 'bg-black/10 text-[#0d0d0d]' },
    { label: 'Belum Presensi Masuk', value: stats.not_attended_today ?? 0, subtext: 'Perlu tindak lanjut piket', icon: Clock, bgColor: 'bg-[#fb923c] text-[#0d0d0d]', iconBg: 'bg-black/10 text-[#0d0d0d]' },
    { label: 'Belum Presensi Pulang', value: stats.not_checked_out_today ?? 0, subtext: 'Murid hadir belum pulang', icon: Clock, bgColor: 'bg-[#a78bfa] text-[#0d0d0d]', iconBg: 'bg-black/10 text-[#0d0d0d]' },
    { label: 'Persentase Hadir', value: `${stats.attendance_rate ?? 0}%`, subtext: 'Tingkat kehadiran hari ini', icon: TrendingUp, bgColor: 'bg-white text-[#0d0d0d]', iconBg: 'bg-[#facc15] text-[#0d0d0d]' },
    { label: 'Sakit', value: stats.sick_today ?? 0, subtext: 'Ketidakhadiran sakit', icon: Stethoscope, bgColor: 'bg-[#38bdf8] text-[#0d0d0d]', iconBg: 'bg-black/10 text-[#0d0d0d]' },
    { label: 'Izin', value: stats.excused_today ?? 0, subtext: 'Ketidakhadiran izin', icon: FileText, bgColor: 'bg-[#22d3ee] text-[#0d0d0d]', iconBg: 'bg-black/10 text-[#0d0d0d]' },
    { label: 'Alpa', value: stats.absent_today ?? 0, subtext: 'Tanpa keterangan', icon: UserX, bgColor: 'bg-[#f43f5e] text-white', iconBg: 'bg-white/20 text-white' },
  ];

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black text-[#0d0d0d] tracking-tight">
            {selectedDate === todayYMD() ? 'Ringkasan Hari Ini' : `Ringkasan Tanggal ${formatDMY(selectedDate)}`}
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 bg-white border-[2.5px] border-black rounded-lg px-3 h-10 shadow-[3px_3px_0_#0d0d0d]">
            <Calendar size={15} className="text-[#6d28d9] flex-shrink-0" />
            <span className="text-[11px] font-black uppercase text-gray-500 hidden sm:inline">Pilih Tanggal:</span>
            <input
              type="date"
              value={selectedDate}
              max={todayYMD()}
              onChange={(e) => setSelectedDate(e.target.value || todayYMD())}
              className="text-xs font-extrabold text-[#0d0d0d] bg-transparent focus:outline-none cursor-pointer"
              aria-label="Pilih Tanggal Dashboard"
            />
          </div>
          {selectedDate !== todayYMD() && (
            <button
              type="button"
              onClick={() => setSelectedDate(todayYMD())}
              className="nb-btn nb-btn-yellow py-2 px-3 text-xs h-10"
            >
              Hari Ini
            </button>
          )}
          <button
            onClick={() => fetchDashboard(selectedDate)}
            className="nb-btn nb-btn-white py-2.5 px-4 text-xs h-10"
            disabled={loadingStats}
          >
            <RefreshCw size={14} className={loadingStats ? 'animate-spin-slow' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {stats.is_today_holiday && (
        <div className="nb-card p-4 bg-[#fef3c7] border-[2.5px] border-black flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#facc15] border-2 border-black flex items-center justify-center flex-shrink-0">
            <Calendar size={18} className="text-black" />
          </div>
          <div>
            <div className="text-xs font-black uppercase tracking-wider text-amber-900">
              Hari Libur — Tidak Ada Presensi Digital
            </div>
            <div className="text-xs font-semibold text-amber-800">
              Tanggal {formatDMY(selectedDate)} tercatat sebagai hari libur{stats.holiday_name ? ` (${stats.holiday_name})` : ''} pada Kalender Akademik, sehingga murid tidak dihitung Belum Presensi / Alpa.
            </div>
          </div>
        </div>
      )}

      {/* 9 Main Stat Cards (3x3 Symmetrical Grid) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {loadingStats
          ? Array.from({ length: 9 }).map((_, i) => <Skeleton.StatCard key={i} />)
          : statCards.map(card => <StatCard key={card.label} {...card} />)
        }
      </div>

      {/* AI Recommendation */}
      <AiRecommendationCard selectedDate={selectedDate} />

      {/* Chart + Feed Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        <div className="xl:col-span-3">
          <AttendanceChart data={stats.class_attendance ?? []} />
        </div>
        <div className="xl:col-span-2">
          <LiveFeed initialFeed={recentFeed} />
        </div>
      </div>
    </div>
  );
}
