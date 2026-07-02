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
    { label: 'Total Siswa', value: stats.total_students, icon: Users, color: 'violet', change: 'Terdaftar aktif' },
    { label: 'Hadir Hari Ini', value: stats.present_today, icon: ClipboardCheck, color: 'emerald', change: 'Dari total siswa' },
    { label: 'Terlambat', value: stats.late_today, icon: AlertTriangle, color: 'amber', change: 'Hari ini' },
    { label: 'Tingkat Hadir', value: `${stats.attendance_rate ?? 0}%`, icon: TrendingUp, color: 'rose', change: '7 hari terakhir' },
  ];

  return (
    <div className="page-content">
      {/* Stats */}
      <div className="stats-grid">
        {statCards.map((card) => (
          <div key={card.label} className={`stat-card ${card.color}`}>
            <div className="stat-info">
              <h3>{card.label}</h3>
              <div className="stat-value">{card.value}</div>
              <div className="stat-change">{card.change}</div>
            </div>
            <div className={`stat-icon-wrapper ${card.color}`}>
              <card.icon size={22} />
            </div>
          </div>
        ))}
      </div>

      {/* AI Recommendation */}
      <div style={{ marginBottom: 24 }}>
        <AiRecommendationCard />
      </div>

      {/* Main Grid */}
      <div className="dashboard-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <AttendanceChart data={chartData} />
        </div>
        <LiveFeed initialFeed={recentFeed} />
      </div>
    </div>
  );
}
