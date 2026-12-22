import React, { useState, useEffect } from 'react';
import { Brain, RefreshCw, Sparkles, TrendingDown, UserX, AlertTriangle, Calendar } from 'lucide-react';
import Skeleton from '../components/Skeleton';
import MarkdownRenderer from '../components/MarkdownRenderer';
import api from '../lib/api';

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

function InsightCard({ icon: Icon, bgClass, label, value, subtext }) {
  return (
    <div className={`border-[2.5px] border-black rounded-lg shadow-[5px_5px_0_#0d0d0d] p-6 flex items-start justify-between gap-4 ${bgClass}`}>
      <div className="flex-1 min-w-0">
        <div className="text-[11px] font-black uppercase tracking-wider opacity-85 leading-none">{label}</div>
        <div className="text-4xl font-extrabold tracking-tighter mt-2 mb-1.5 leading-none">{value}</div>
        <div className="text-xs font-bold opacity-70">{subtext}</div>
      </div>
      <div className="w-12 h-12 border-[2px] border-black shadow-[2px_2px_0_#0d0d0d] bg-black/10 rounded-lg flex items-center justify-center flex-shrink-0">
        <Icon size={20} />
      </div>
    </div>
  );
}

export default function AiAnalyticsPage() {
  const [selectedDate, setSelectedDate] = useState(todayYMD);
  const [recommendation, setRecommendation] = useState('');
  const [insights, setInsights] = useState({});
  const [aiDisabled, setAiDisabled] = useState(false);
  const [loading, setLoading]   = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  const fetchRecommendation = async (force = false, targetDate = selectedDate) => {
    setLoading(true);
    try {
      const params = { detailed: true, date: targetDate };
      if (force) params.force = 1;
      const res = await api.get('/ai/recommendation', { params });
      setAiDisabled(res.data.status === 'disabled');
      setRecommendation(res.data.recommendation);
      setInsights(res.data.insights ?? {});
      setLastUpdated(res.data.generated_at ? new Date(res.data.generated_at) : new Date());
    } catch {
      setAiDisabled(false);
      setRecommendation('Gagal memuat analisis. Silakan periksa atau isi kembali Kunci API Gemini Anda di menu Pengaturan > Kunci API.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchRecommendation(false, selectedDate); }, [selectedDate]);

  const insightCards = [
    { icon: TrendingDown, bgClass: 'bg-[#f43f5e] text-white', label: 'Kehadiran Rendah', key: 'low_attendance', subtext: 'Murid terdeteksi' },
    { icon: UserX, bgClass: 'bg-[#facc15] text-[#0d0d0d]', label: 'Sering Terlambat', key: 'frequently_late', subtext: 'Murid terdeteksi' },
    { icon: AlertTriangle, bgClass: 'bg-[#22d3ee] text-[#0d0d0d]', label: 'Perlu Perhatian', key: 'needs_attention', subtext: 'Murid terdeteksi' },
  ];

  return (
    <div className="space-y-8">
      {/* Header Card */}
      <div className="nb-card p-7 !bg-[#6d28d9] text-white border-[2.5px] border-black shadow-[6px_6px_0_#0d0d0d]">
        <div className="flex items-center justify-between gap-6 flex-wrap">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-[#facc15] border-[2.5px] border-black shadow-[3px_3px_0_#0d0d0d] flex items-center justify-center rounded-lg flex-shrink-0">
              <Sparkles size={26} color="#0d0d0d" />
            </div>
            <div>
              <h2 className="text-2xl font-black tracking-tight">Analitik AI</h2>
              <p className="text-xs font-bold text-violet-200 mt-1">
                {aiDisabled
                  ? 'Analisis AI sedang dinonaktifkan · Aktifkan di menu Pengaturan > Umum'
                  : `Powered by Gemini AI · Tanggal ${formatDMY(selectedDate)} · ${lastUpdated ? `Diperbarui ${lastUpdated.toLocaleTimeString('id-ID')}` : 'Belum diperbarui'}`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 bg-white text-[#0d0d0d] border-[2.5px] border-black rounded-lg px-3 h-10 shadow-[3px_3px_0_#0d0d0d]">
              <Calendar size={15} className="text-[#6d28d9] flex-shrink-0" />
              <span className="text-[11px] font-black uppercase text-gray-500 hidden sm:inline">Pilih Tanggal:</span>
              <input
                type="date"
                value={selectedDate}
                max={todayYMD()}
                onChange={(e) => setSelectedDate(e.target.value || todayYMD())}
                className="text-xs font-extrabold text-[#0d0d0d] bg-transparent focus:outline-none cursor-pointer"
                aria-label="Pilih Tanggal Riwayat Analitik AI"
              />
            </div>
            {selectedDate !== todayYMD() && (
              <button
                type="button"
                onClick={() => setSelectedDate(todayYMD())}
                className="nb-btn nb-btn-white py-2 px-3 text-xs h-10"
              >
                Hari Ini
              </button>
            )}
            <button className="nb-btn nb-btn-yellow py-2.5 px-5 text-sm h-10" onClick={() => fetchRecommendation(true, selectedDate)} disabled={loading}>
              <RefreshCw size={15} className={loading ? 'animate-spin-slow' : ''} />
              {loading ? 'Menganalisis...' : 'Perbarui Analisis'}
            </button>
          </div>
        </div>
      </div>

      {/* Insight Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        {loading
          ? Array.from({ length: 3 }).map((_, i) => <Skeleton.StatCard key={i} />)
          : insightCards.map(card => (
            <InsightCard key={card.key} {...card} value={insights[card.key] ?? '0'} />
          ))
        }
      </div>

      {/* AI Recommendation Details */}
      <div className="nb-card p-7">
        <div className="flex items-center gap-4 mb-5 pb-4 border-b-[2.5px] border-[#e5dfd6]">
          <div className="w-11 h-11 bg-[#84cc16] border-[2.5px] border-black shadow-[3px_3px_0_#0d0d0d] flex items-center justify-center rounded-lg flex-shrink-0">
            <Brain size={20} color="#0d0d0d" />
          </div>
          <div>
            <div className="text-lg font-extrabold text-[#0d0d0d]">Analisis & Rekomendasi Tindakan</div>
            <div className="text-xs font-semibold text-gray-500">Evaluasi pola kehadiran 30 hari terakhir oleh AI</div>
          </div>
        </div>

        {loading ? (
          <div className="space-y-3 py-4">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-5 h-5 border-[3px] border-[#6d28d9]/30 border-t-[#6d28d9] rounded-full animate-spin-slow" />
              <span className="text-sm font-bold text-gray-500">Gemini AI sedang menyusun rekomendasi...</span>
            </div>
            <Skeleton.Text lines={6} />
          </div>
        ) : (
          <div className="bg-[#faf6ef] text-[#0d0d0d] border-[2.5px] border-black p-6 rounded-lg shadow-[3px_3px_0_#0d0d0d]">
            {recommendation ? (
              <MarkdownRenderer content={recommendation} />
            ) : (
              <p className="text-sm font-bold text-gray-500">Klik "Perbarui Analisis" untuk memicu analisis AI kehadiran murid.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
