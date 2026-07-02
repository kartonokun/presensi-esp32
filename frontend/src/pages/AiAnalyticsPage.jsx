import React, { useState, useEffect } from 'react';
import { Brain, RefreshCw, Sparkles, TrendingDown, UserX, AlertTriangle } from 'lucide-react';
import api from '../lib/api';

const INSIGHT_CARDS = [
  { icon: TrendingDown, color: 'rose', label: 'Kehadiran Rendah', key: 'low_attendance' },
  { icon: UserX, color: 'amber', label: 'Sering Terlambat', key: 'frequently_late' },
  { icon: AlertTriangle, color: 'violet', label: 'Perlu Perhatian', key: 'needs_attention' },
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
    <div className="page-content">
      {/* Header Card */}
      <div className="card" style={{ marginBottom: 24, background: 'linear-gradient(135deg, rgba(124, 58, 237, 0.15), rgba(79, 70, 229, 0.1))', borderColor: 'rgba(124, 58, 237, 0.25)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div className="ai-icon" style={{ width: 48, height: 48 }}>
              <Sparkles size={24} color="white" />
            </div>
            <div>
              <h2 style={{ fontSize: 20, fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>Analitik Kehadiran Berbasis AI</h2>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 3 }}>
                Didukung oleh Gemini AI · {lastUpdated ? `Diperbarui ${lastUpdated.toLocaleTimeString('id-ID')}` : 'Belum diperbarui'}
              </p>
            </div>
          </div>
          <button className="btn btn-primary" onClick={fetchRecommendation} disabled={loading}>
            <RefreshCw size={15} style={loading ? { animation: 'spin 0.8s linear infinite' } : {}} />
            {loading ? 'Menganalisis...' : 'Perbarui Analisis'}
          </button>
        </div>
      </div>

      {/* Insight Summary Cards */}
      <div className="stats-grid" style={{ marginBottom: 24 }}>
        {INSIGHT_CARDS.map(({ icon: Icon, color, label, key }) => (
          <div key={key} className={`stat-card ${color}`}>
            <div className="stat-info">
              <h3>{label}</h3>
              <div className="stat-value">{insights[key] ?? '—'}</div>
              <div className="stat-change">Siswa terdeteksi</div>
            </div>
            <div className={`stat-icon-wrapper ${color}`}>
              <Icon size={22} />
            </div>
          </div>
        ))}
      </div>

      {/* AI Text Recommendation */}
      <div className="ai-card">
        <div className="ai-card-header">
          <div className="ai-icon">
            <Brain size={20} color="white" />
          </div>
          <div>
            <div className="ai-card-title">Analisis & Rekomendasi Tindakan</div>
            <div className="ai-card-sub">Berdasarkan data kehadiran 30 hari terakhir</div>
          </div>
        </div>

        {loading ? (
          <div className="ai-loading">
            <div className="ai-spinner" />
            <span>Gemini AI sedang menganalisis pola kehadiran dan menyusun rekomendasi...</span>
          </div>
        ) : (
          <div className="ai-recommendation-text">
            {recommendation || 'Klik "Perbarui Analisis" untuk mendapatkan rekomendasi AI berdasarkan data kehadiran.'}
          </div>
        )}
      </div>
    </div>
  );
}
