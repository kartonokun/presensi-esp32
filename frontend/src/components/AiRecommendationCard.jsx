import React, { useState, useEffect } from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';
import api from '../lib/api';
import MarkdownRenderer from './MarkdownRenderer';

export default function AiRecommendationCard({ selectedDate }) {
  const [recommendation, setRecommendation] = useState(null);
  const [aiDisabled, setAiDisabled] = useState(false);
  const [loading, setLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  const fetchRecommendation = async (force = false) => {
    setLoading(true);
    try {
      const params = {};
      if (selectedDate) params.date = selectedDate;
      if (force) params.force = 1;
      const res = await api.get('/ai/recommendation', { params });
      setAiDisabled(res.data.status === 'disabled');
      setRecommendation(res.data.recommendation);
      setLastUpdated(res.data.generated_at ? new Date(res.data.generated_at) : new Date());
    } catch (err) {
      setAiDisabled(false);
      setRecommendation('Gagal memuat rekomendasi AI. Pastikan GEMINI_API_KEY sudah dikonfigurasi di Pengaturan > Kunci API.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchRecommendation(false); }, [selectedDate]);

  return (
    <div className="nb-card p-7 !bg-[#6d28d9] text-white border-[2.5px] border-black shadow-[6px_6px_0_#0d0d0d]">
      <div className="flex items-center justify-between mb-5 pb-4 border-b-2 border-white/20">
        <div className="flex items-center gap-4">
          <div className="w-11 h-11 bg-[#facc15] border-[2.5px] border-black shadow-[3px_3px_0_#0d0d0d] flex items-center justify-center rounded-lg flex-shrink-0">
            <Sparkles size={22} color="#0d0d0d" />
          </div>
          <div>
            <div className="text-lg font-extrabold text-white">Rekomendasi AI</div>
            <div className="text-xs font-bold text-violet-200">
              {aiDisabled
                ? 'Analisis AI dinonaktifkan (aktifkan di Pengaturan)'
                : lastUpdated
                  ? `Diperbarui ${lastUpdated.toLocaleTimeString('id-ID')}`
                  : 'Membuat analisis...'}
            </div>
          </div>
        </div>
        <button className="nb-btn nb-btn-white py-2.5 px-4 text-xs" onClick={() => fetchRecommendation(true)} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'animate-spin-slow' : ''} />
          {loading ? 'Memuat...' : 'Refresh'}
        </button>
      </div>

      {loading ? (
        <div className="flex items-center gap-3 py-4">
          <div className="w-5 h-5 border-[3px] border-white/30 border-t-white rounded-full animate-spin-slow" />
          <span className="text-sm font-bold text-violet-100">Gemini AI sedang menganalisis data kehadiran...</span>
        </div>
      ) : (
        <div className="bg-[#faf6ef] text-[#0d0d0d] border-[2.5px] border-black p-5 rounded-lg shadow-[3px_3px_0_#0d0d0d] max-h-[420px] overflow-y-auto">
          {recommendation ? (
            <MarkdownRenderer content={recommendation} />
          ) : (
            <p className="text-sm font-bold text-gray-500">Belum ada data yang cukup untuk dianalisis.</p>
          )}
        </div>
      )}
    </div>
  );
}
