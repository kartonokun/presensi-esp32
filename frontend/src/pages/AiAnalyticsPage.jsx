import React, { useState, useEffect } from 'react';
import { Brain, RefreshCw, Sparkles, TrendingDown, UserX, AlertTriangle } from 'lucide-react';
import api from '../lib/api';

const INSIGHT_CARDS = [
  { icon: TrendingDown, bgClass: 'bg-[#f43f5e] text-white', label: 'Kehadiran Rendah', key: 'low_attendance' },
  { icon: UserX, bgClass: 'bg-[#facc15] text-[#0d0d0d]', label: 'Sering Terlambat', key: 'frequently_late' },
  { icon: AlertTriangle, bgClass: 'bg-[#22d3ee] text-[#0d0d0d]', label: 'Perlu Perhatian', key: 'needs_attention' },
];

export default function AiAnalyticsPage() {
  const [recommendation, setRecommendation] = useState('');
  const [insights, setInsights] = useState({});
  const [loading, setLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  const fetchRecommendation = async () => {
    setLoading(true);
    try {
      const res = await api.get('/ai/recommendation?detailed=true');
      setRecommendation(res.data.recommendation);
      setInsights(res.data.insights ?? {});
      setLastUpdated(new Date());
    } catch {
      setRecommendation('Gagal memuat analisis. Pastikan GEMINI_API_KEY sudah dikonfigurasi di file .env backend.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchRecommendation(); }, []);

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="nb-card p-6 bg-[#6d28d9] text-white">
        <div className="flex items-center justify-between gap-6 flex-wrap">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-[#facc15] border-[2.5px] border-black shadow-[3px_3px_0_#0d0d0d] flex items-center justify-center rounded-md flex-shrink-0">
              <Sparkles size={24} color="#0d0d0d" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold tracking-tight">Analitik Kehadiran Berbasis AI</h2>
              <p className="text-xs font-bold text-violet-200 mt-0.5">
                Didukung oleh Gemini AI · {lastUpdated ? `Diperbarui ${lastUpdated.toLocaleTimeString('id-ID')}` : 'Belum diperbarui'}
              </p>
            </div>
          </div>
          <button className="nb-btn nb-btn-yellow py-2.5 px-5 text-sm" onClick={fetchRecommendation} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'animate-spin-slow' : ''} />
            {loading ? 'Menganalisis...' : 'Perbarui Analisis'}
          </button>
        </div>
      </div>

      {/* Insight Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        {INSIGHT_CARDS.map(({ icon: Icon, bgClass, label, key }) => (
          <div key={key} className={`border-[2.5px] border-black p-5 rounded-lg shadow-[5px_5px_0_#0d0d0d] flex items-start justify-between gap-4 ${bgClass}`}>
            <div>
              <div className="text-[11px] font-black uppercase tracking-wider opacity-85">{label}</div>
              <div className="text-3xl font-extrabold tracking-tight mt-1 mb-1">{insights[key] ?? '0'}</div>
              <div className="text-xs font-bold opacity-75">Siswa terdeteksi</div>
            </div>
            <div className="w-10 h-10 border-[2px] border-black shadow-[2px_2px_0_#0d0d0d] bg-black/10 rounded-md flex items-center justify-center flex-shrink-0">
              <Icon size={18} />
            </div>
          </div>
        ))}
      </div>

      {/* AI Recommendation Details */}
      <div className="nb-card p-6">
        <div className="flex items-center gap-3 mb-4 pb-3 border-b-2 border-[#e5dfd6]">
          <div className="w-10 h-10 bg-[#84cc16] border-[2.5px] border-black shadow-[3px_3px_0_#0d0d0d] flex items-center justify-center rounded-md">
            <Brain size={20} color="#0d0d0d" />
          </div>
          <div>
            <div className="text-base font-extrabold text-[#0d0d0d]">Analisis & Rekomendasi Tindakan</div>
            <div className="text-xs font-semibold text-gray-500">Hasil evaluasi pola kehadiran 30 hari terakhir</div>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center gap-3 py-6">
            <div className="w-5 h-5 border-[3px] border-[#6d28d9]/30 border-t-[#6d28d9] rounded-full animate-spin-slow" />
            <span className="text-sm font-bold text-gray-500">Gemini AI sedang menyusun rekomendasi keputusan...</span>
          </div>
        ) : (
          <div className="text-sm font-bold text-[#0d0d0d] leading-relaxed whitespace-pre-wrap bg-[#faf6ef] border-[2.5px] border-black p-5 rounded-md shadow-[3px_3px_0_#0d0d0d]">
            {recommendation || 'Klik "Perbarui Analisis" untuk memicu analisis AI kesiswaan.'}
          </div>
        )}
      </div>
    </div>
  );
}
