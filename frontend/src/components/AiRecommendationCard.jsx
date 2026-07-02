import React, { useState, useEffect } from 'react';
import { Brain, RefreshCw, Sparkles } from 'lucide-react';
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
      setRecommendation('Gagal memuat rekomendasi AI. Pastikan GEMINI_API_KEY sudah dikonfigurasi.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecommendation();
  }, []);

  return (
    <div className="ai-card">
      <div className="ai-card-header">
        <div className="ai-icon">
          <Sparkles size={20} color="white" />
        </div>
        <div style={{ flex: 1 }}>
          <div className="ai-card-title">Rekomendasi AI</div>
          <div className="ai-card-sub">
            {lastUpdated ? `Diperbarui ${lastUpdated.toLocaleTimeString('id-ID')}` : 'Memuat analisis...'}
          </div>
        </div>
        <button
          className="btn btn-secondary btn-sm btn-icon"
          onClick={fetchRecommendation}
          disabled={loading}
          title="Refresh"
          style={{ flexShrink: 0 }}
        >
          <RefreshCw size={15} style={loading ? { animation: 'spin 0.8s linear infinite' } : {}} />
        </button>
      </div>

      {loading ? (
        <div className="ai-loading">
          <div className="ai-spinner" />
          <span>Gemini AI sedang menganalisis data kehadiran...</span>
        </div>
      ) : (
        <div className="ai-recommendation-text">
          {recommendation ?? 'Belum ada data yang cukup untuk dianalisis.'}
        </div>
      )}
    </div>
  );
}
