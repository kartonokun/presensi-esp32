import React, { useState, useEffect } from 'react';
import { RefreshCw, Sparkles, AlertCircle } from 'lucide-react';
import api from '../lib/api';

export default function AiRecommendationCard() {
  const [recommendation, setRecommendation] = useState(null);
  const [loading, setLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  const fetchRecommendation = async () => {
    setLoading(true);
    try {
      const res = await api.get('/ai/recommendation');
      setRecommendation(res.data.recommendation);
      setLastUpdated(new Date());
    } catch (err) {
      setRecommendation('Gagal memuat rekomendasi AI. Pastikan GEMINI_API_KEY sudah dikonfigurasi di file .env.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecommendation();
  }, []);

  return (
    <div className="nb-card p-6 bg-[#6d28d9] text-white shadow-[6px_6px_0_#0d0d0d] border-[2.5px] border-black">
      <div className="flex items-center justify-between mb-4 pb-3 border-b-2 border-black/30">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-[#facc15] border-[2.5px] border-black shadow-[3px_3px_0_#0d0d0d] flex items-center justify-center rounded-md">
            <Sparkles size={20} color="#0d0d0d" />
          </div>
          <div>
            <div className="text-base font-extrabold text-white">Analisis & Rekomendasi AI</div>
            <div className="text-xs font-bold text-violet-200">
              {lastUpdated ? `Diperbarui ${lastUpdated.toLocaleTimeString('id-ID')}` : 'Membuat analisis kesiswaan...'}
            </div>
          </div>
        </div>
        <button
          className="nb-btn nb-btn-white py-2 px-3 text-xs"
          onClick={fetchRecommendation}
          disabled={loading}
          title="Refresh"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin-slow' : ''} />
          {loading ? 'Memuat...' : 'Refresh'}
        </button>
      </div>

      {loading ? (
        <div className="flex items-center gap-3 py-4">
          <div className="w-5 h-5 border-[3px] border-white/30 border-t-white rounded-full animate-spin-slow" />
          <span className="text-sm font-semibold text-violet-100">Gemini AI sedang menganalisis data kehadiran...</span>
        </div>
      ) : (
        <div className="text-sm font-bold text-white leading-relaxed whitespace-pre-wrap bg-black/10 border-[2px] border-black p-4 rounded-md">
          {recommendation ?? 'Belum ada data yang cukup untuk dianalisis.'}
        </div>
      )}
    </div>
  );
}
