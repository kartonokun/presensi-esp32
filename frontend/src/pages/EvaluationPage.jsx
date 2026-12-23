import React, { useState, useEffect, useCallback } from 'react';
import {
  Search, Printer, Download, FileSpreadsheet, Settings2, Brain, Eye, ClipboardEdit,
  TrendingDown, Award, AlertTriangle, Loader2, ChevronLeft, ChevronRight, RefreshCw, History, Users, Plus, X
} from 'lucide-react';
import {
  ResponsiveContainer, AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, CartesianGrid, Legend
} from 'recharts';
import api from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { exportEvaluationPdf } from '../lib/evaluationExport';
import {
  CATEGORY_BADGE, FOLLOW_UP_STATUSES,
  StudentDetailModal, FollowUpModal, EvaluationConfigModal
} from '../components/EvaluationModals';

const MONTH_OPTIONS = [
  { value: 7, label: 'Juli' }, { value: 8, label: 'Agustus' }, { value: 9, label: 'September' },
  { value: 10, label: 'Oktober' }, { value: 11, label: 'November' }, { value: 12, label: 'Desember' },
  { value: 1, label: 'Januari' }, { value: 2, label: 'Februari' }, { value: 3, label: 'Maret' },
  { value: 4, label: 'April' }, { value: 5, label: 'Mei' }, { value: 6, label: 'Juni' },
];

const PAGE_TITLES = {
  monthly: 'Evaluasi Kehadiran Bulanan',
  quarterly: 'Evaluasi Kehadiran Triwulan',
  semester: 'Evaluasi Kehadiran Semester',
  yearly: 'Evaluasi Kehadiran Tahunan',
};

function getDefaultAcademicYear() {
  const now = new Date();
  const start = now.getMonth() + 1 >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  return `${start}/${start + 1}`;
}

function getDefaultQuarter() {
  const m = new Date().getMonth() + 1;
  if (m >= 7 && m <= 9) return 1;
  if (m >= 10 && m <= 12) return 2;
  if (m >= 1 && m <= 3) return 3;
  return 4;
}

export default function EvaluationPage({ periodType = 'monthly' }) {
  const { user } = useAuth();
  const { addToast } = useToast();

  const defaultAy = getDefaultAcademicYear();
  const ayStart = parseInt(defaultAy.split('/')[0], 10);
  const defaultAcademicYears = [`${ayStart - 1}/${ayStart}`, defaultAy, `${ayStart + 1}/${ayStart + 2}`];

  const [filters, setFilters] = useState({
    academic_year: defaultAy,
    month: new Date().getMonth() + 1,
    quarter: getDefaultQuarter(),
    semester: new Date().getMonth() + 1 >= 7 ? 'ganjil' : 'genap',
    grade: 'all',
    class_name: 'all',
    category: 'all',
    search: '',
    sort: 'name_asc',
    page: 1,
  });

  const [evalData, setEvalData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('table'); // 'table' | 'followups'
  const [followUps, setFollowUps] = useState([]);
  const [followUpFilterStatus, setFollowUpFilterStatus] = useState('all');

  const [aiState, setAiState] = useState({ loading: false, narrative: '', source: '' });
  const [detailStudentId, setDetailStudentId] = useState(null);
  const [followUpStudent, setFollowUpStudent] = useState(null);
  const [configOpen, setConfigOpen] = useState(false);
  const [customAcademicYears, setCustomAcademicYears] = useState([]);
  const [addYearModal, setAddYearModal] = useState({ open: false, value: `${ayStart + 2}/${ayStart + 3}`, saving: false });

  const buildParams = useCallback((overrides = {}) => {
    const f = { ...filters, ...overrides };
    return {
      period_type: periodType,
      academic_year: f.academic_year,
      ...(periodType === 'monthly' ? { month: f.month } : {}),
      ...(periodType === 'quarterly' ? { quarter: f.quarter } : {}),
      ...(periodType === 'semester' ? { semester: f.semester } : {}),
      grade: f.grade,
      class_name: f.class_name,
      category: f.category,
      search: f.search,
      sort: f.sort,
      page: f.page,
      per_page: 100,
    };
  }, [filters, periodType]);

  const fetchEvaluation = useCallback(async (overrides = {}) => {
    setLoading(true);
    try {
      const res = await api.get('/evaluations', { params: buildParams(overrides) });
      setEvalData(res.data);
    } catch (err) {
      addToast({ type: 'error', title: 'Gagal', message: err.response?.data?.message || 'Gagal memuat evaluasi kehadiran' });
    } finally {
      setLoading(false);
    }
  }, [buildParams]);

  const fetchFollowUps = useCallback(async () => {
    try {
      const res = await api.get('/evaluations/follow-ups', {
        params: { status: followUpFilterStatus, period_type: 'all' },
      });
      setFollowUps(res.data?.data || []);
    } catch {
      setFollowUps([]);
    }
  }, [followUpFilterStatus]);

  useEffect(() => {
    setFilters((f) => ({ ...f, page: 1 }));
    setAiState({ loading: false, narrative: '', source: '' });
    fetchEvaluation({ page: 1 });
  }, [periodType]);

  useEffect(() => {
    if (activeTab === 'followups') {
      fetchFollowUps();
    }
  }, [activeTab, fetchFollowUps]);

  const handleApplyFilters = (e) => {
    e?.preventDefault();
    setFilters((f) => ({ ...f, page: 1 }));
    fetchEvaluation({ page: 1 });
  };

  const handlePageChange = (newPage) => {
    setFilters((f) => ({ ...f, page: newPage }));
    fetchEvaluation({ page: newPage });
  };

  const handleGenerateAi = async () => {
    setAiState((s) => ({ ...s, loading: true }));
    try {
      const res = await api.post('/evaluations/ai-analysis', buildParams());
      setAiState({ loading: false, narrative: res.data.narrative, source: res.data.source });
    } catch (err) {
      setAiState({ loading: false, narrative: '', source: '' });
      addToast({ type: 'error', title: 'AI Error', message: err.response?.data?.message || 'Gagal membuat analisis AI' });
    }
  };

  const handlePdfAction = async (mode) => {
    try {
      const res = await api.get('/evaluations/export', { params: { ...buildParams(), format: 'json' } });
      const scopeLabel = filters.class_name !== 'all'
        ? `Kelas ${filters.class_name}`
        : filters.grade !== 'all'
          ? `Tingkat ${filters.grade}`
          : 'Seluruh Sekolah (Sesuai Filter)';
      exportEvaluationPdf({ evalData: res.data, scopeLabel, mode });
    } catch {
      addToast({ type: 'error', title: 'Ekspor Gagal', message: 'Tidak dapat menyiapkan laporan PDF' });
    }
  };

  const handleExcelExport = async () => {
    try {
      const res = await api.get('/evaluations/export', {
        params: { ...buildParams(), format: 'xlsx' },
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `evaluasi_kehadiran_${periodType}_${filters.academic_year.replace('/', '-')}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      addToast({ type: 'error', title: 'Ekspor Gagal', message: 'Gagal mengunduh file Excel' });
    }
  };

  const handleUpdateFollowUpStatus = async (id, newStatus) => {
    try {
      await api.put(`/evaluations/follow-ups/${id}`, { status: newStatus });
      addToast({ type: 'success', title: 'Diperbarui', message: 'Status tindak lanjut diperbarui' });
      fetchFollowUps();
    } catch (err) {
      addToast({ type: 'error', title: 'Ditolak', message: err.response?.data?.message || 'Gagal memperbarui status' });
    }
  };

  const role = evalData?.user_role || user?.role || 'admin';
  const isWaliKelas = role === 'wali_kelas';
  const canEditFollowUp = role !== 'kepala_sekolah';
  const isAdmin = role === 'admin';
  const summary = evalData?.summary || {};
  const charts = evalData?.charts || {};
  const highlights = evalData?.highlights || {};
  const records = evalData?.data || [];
  const academicYears = Array.from(new Set([
    ...defaultAcademicYears,
    ...(evalData?.config?.academic_years || []),
    ...customAcademicYears,
  ])).sort();

  const handleAddAcademicYear = async (e) => {
    e.preventDefault();
    const val = addYearModal.value.trim();
    if (!/^\d{4}\/\d{4}$/.test(val)) {
      addToast({ type: 'error', title: 'Format Salah', message: 'Gunakan format YYYY/YYYY, contoh: 2027/2028' });
      return;
    }
    setAddYearModal((m) => ({ ...m, saving: true }));
    try {
      const res = await api.post('/evaluations/academic-years', { academic_year: val });
      const updatedYears = res.data?.academic_years || [val];
      setCustomAcademicYears(updatedYears);
      setFilters((f) => ({ ...f, academic_year: val, page: 1 }));
      setAddYearModal({ open: false, value: '', saving: false });
      addToast({ type: 'success', title: 'Berhasil', message: res.data?.message || `Tahun ajaran ${val} ditambahkan` });
      fetchEvaluation({ academic_year: val, page: 1 });
    } catch (err) {
      addToast({ type: 'error', title: 'Gagal', message: err.response?.data?.message || 'Gagal menambah tahun ajaran' });
      setAddYearModal((m) => ({ ...m, saving: false }));
    }
  };

  const quarters = evalData?.config?.quarters || {
    1: { label: 'Triwulan I (Jul - Sep)' },
    2: { label: 'Triwulan II (Okt - Des)' },
    3: { label: 'Triwulan III (Jan - Mar)' },
    4: { label: 'Triwulan IV (Apr - Jun)' },
  };

  return (
    <div className="space-y-6">
      {/* Header & Action Controls */}
      <div className="nb-card p-5 bg-white flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-black uppercase tracking-wider text-[#6d28d9]">
            SMK NEGERI 3 PANDEGLANG · PROVINSI BANTEN
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-[#0d0d0d] mt-0.5">{PAGE_TITLES[periodType]}</h1>
          <p className="text-xs font-semibold text-gray-600 mt-0.5">
            Periode: <span className="font-black text-[#0d0d0d]">{evalData?.period?.label || '-'}</span>
            {' · '}Hari Kerja Efektif: <span className="font-black text-[#6d28d9]">{evalData?.period?.effective_days ?? 0} hari</span>
            {isWaliKelas && evalData?.assigned_class && (
              <span className="ml-2 nb-badge bg-amber-100 border-amber-600 text-amber-900 text-[10px]">
                Wali Kelas: {evalData.assigned_class}
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => handlePdfAction('print')} className="nb-btn nb-btn-white !h-9 !py-0 !px-3 !text-xs">
            <Printer size={14} /> Cetak PDF
          </button>
          <button type="button" onClick={() => handlePdfAction('download')} className="nb-btn nb-btn-purple !h-9 !py-0 !px-3 !text-xs">
            <Download size={14} /> Unduh PDF
          </button>
          <button type="button" onClick={handleExcelExport} className="nb-btn nb-btn-yellow !h-9 !py-0 !px-3 !text-xs">
            <FileSpreadsheet size={14} /> Ekspor Excel
          </button>
          {isAdmin && (
            <button type="button" onClick={() => setConfigOpen(true)} className="nb-btn nb-btn-white !h-9 !py-0 !px-3 !text-xs">
              <Settings2 size={14} /> Konfigurasi SOP & Libur
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <form onSubmit={handleApplyFilters} className="nb-card p-4 bg-white">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <div>
            <label className="block text-[10px] font-black uppercase text-gray-600 mb-1">Tahun Ajaran</label>
            <div className="flex items-center gap-1.5">
              <select
                value={filters.academic_year}
                onChange={(e) => setFilters((f) => ({ ...f, academic_year: e.target.value }))}
                className="nb-input !h-10 !text-xs flex-1 min-w-0"
              >
                {academicYears.map((ay) => <option key={ay} value={ay}>{ay}</option>)}
              </select>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    const lastYear = academicYears[academicYears.length - 1] || defaultAy;
                    const nextStart = parseInt(lastYear.split('/')[1] || String(ayStart + 1), 10);
                    setAddYearModal({ open: true, value: `${nextStart}/${nextStart + 1}`, saving: false });
                  }}
                  className="nb-btn nb-btn-yellow !h-10 !w-10 !p-0 justify-center flex-shrink-0"
                  title="Tambah Tahun Ajaran"
                  aria-label="Tambah Tahun Ajaran"
                >
                  <Plus size={15} />
                </button>
              )}
            </div>
          </div>

          {periodType === 'monthly' && (
            <div>
              <label className="block text-[10px] font-black uppercase text-gray-600 mb-1">Pilih Bulan</label>
              <select
                value={filters.month}
                onChange={(e) => setFilters((f) => ({ ...f, month: Number(e.target.value) }))}
                className="nb-input !h-10 !text-xs"
              >
                {MONTH_OPTIONS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
            </div>
          )}

          {periodType === 'quarterly' && (
            <div>
              <label className="block text-[10px] font-black uppercase text-gray-600 mb-1">Pilih Triwulan</label>
              <select
                value={filters.quarter}
                onChange={(e) => setFilters((f) => ({ ...f, quarter: Number(e.target.value) }))}
                className="nb-input !h-10 !text-xs"
              >
                {[1, 2, 3, 4].map((q) => (
                  <option key={q} value={q}>{quarters[q]?.label || `Triwulan ${q}`}</option>
                ))}
              </select>
            </div>
          )}

          {periodType === 'semester' && (
            <div>
              <label className="block text-[10px] font-black uppercase text-gray-600 mb-1">Pilih Semester</label>
              <select
                value={filters.semester}
                onChange={(e) => setFilters((f) => ({ ...f, semester: e.target.value }))}
                className="nb-input !h-10 !text-xs"
              >
                <option value="ganjil">Semester Ganjil (Jul - Des)</option>
                <option value="genap">Semester Genap (Jan - Jun)</option>
              </select>
            </div>
          )}

          {!isWaliKelas && (
            <>
              <div>
                <label className="block text-[10px] font-black uppercase text-gray-600 mb-1">Tingkat Kelas</label>
                <select
                  value={filters.grade}
                  onChange={(e) => setFilters((f) => ({ ...f, grade: e.target.value, class_name: 'all' }))}
                  className="nb-input !h-10 !text-xs"
                >
                  <option value="all">Semua Tingkat</option>
                  <option value="X">Kelas X</option>
                  <option value="XI">Kelas XI</option>
                  <option value="XII">Kelas XII</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase text-gray-600 mb-1">Pilih Kelas / Rombel</label>
                <select
                  value={filters.class_name}
                  onChange={(e) => setFilters((f) => ({ ...f, class_name: e.target.value }))}
                  className="nb-input !h-10 !text-xs"
                >
                  <option value="all">Semua Kelas</option>
                  {(evalData?.classes || []).map((cls) => <option key={cls} value={cls}>{cls}</option>)}
                </select>
              </div>
            </>
          )}

          <div className="lg:col-span-2 flex gap-2">
            <div className="flex-1">
              <label className="block text-[10px] font-black uppercase text-gray-600 mb-1">Cari Nama / NISN</label>
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={filters.search}
                  onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
                  placeholder="Nama murid atau NISN..."
                  className="nb-input !h-10 !pl-8 !text-xs"
                />
              </div>
            </div>
            <button type="submit" className="nb-btn nb-btn-purple !h-10 self-end whitespace-nowrap">
              Tampilkan
            </button>
          </div>
        </div>
      </form>

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="nb-card p-5 bg-white">
          <div className="text-xs font-black uppercase text-gray-500">Rata-rata Kehadiran</div>
          <div className="text-3xl font-black text-[#6d28d9] mt-1">{summary.avg_rate ?? 0}%</div>
          <div className="text-[11px] font-semibold text-gray-500 mt-1">Seluruh murid terfilter</div>
        </div>
        <div className="nb-card p-5 bg-white">
          <div className="text-xs font-black uppercase text-gray-500">Total Murid</div>
          <div className="text-3xl font-black text-[#0d0d0d] mt-1">{summary.total_students ?? 0}</div>
          <div className="text-[11px] font-semibold text-gray-500 mt-1">Data murid aktual</div>
        </div>
        <div className="nb-card p-5 bg-emerald-50">
          <div className="text-xs font-black uppercase text-emerald-700">Kategori Sangat Baik</div>
          <div className="text-3xl font-black text-emerald-700 mt-1">{summary.sangat_baik_count ?? 0}</div>
          <div className="text-[11px] font-bold text-emerald-700/80 mt-1">Apresiasi &amp; pertahankan kedisiplinan</div>
        </div>
        <div className="nb-card p-5 bg-rose-50">
          <div className="text-xs font-black uppercase text-rose-700">Kategori Perlu Pembinaan</div>
          <div className="text-3xl font-black text-rose-700 mt-1">{summary.perlu_pembinaan_count ?? 0}</div>
          <div className="text-[11px] font-bold text-rose-700/80 mt-1">Pemanggilan Orang Tua &amp; Pembinaan BK</div>
        </div>
      </div>

      {/* 3 Interactive Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="nb-card p-4 bg-white">
          <h3 className="text-xs font-black uppercase tracking-wider text-gray-700 mb-3">
            Perkembangan Persentase Kehadiran
          </h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.trend || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="label" tick={{ fontSize: 10, fontWeight: 700 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10, fontWeight: 700 }} />
                <Tooltip formatter={(val) => [`${val}%`, 'Kehadiran']} />
                <Area type="monotone" dataKey="rate" stroke="#6d28d9" strokeWidth={2.5} fill="#ddd6fe" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="nb-card p-4 bg-white">
          <h3 className="text-xs font-black uppercase tracking-wider text-gray-700 mb-3">
            Perbandingan Kehadiran Antarkelas
          </h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.class_comparison || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="class_name" tick={{ fontSize: 10, fontWeight: 700 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10, fontWeight: 700 }} />
                <Tooltip formatter={(val) => [`${val}%`, 'Rata-rata']} />
                <Bar dataKey="avg_rate" fill="#facc15" stroke="#0d0d0d" strokeWidth={1.5} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="nb-card p-4 bg-white">
          <h3 className="text-xs font-black uppercase tracking-wider text-gray-700 mb-3">
            Distribusi Kategori Kedisiplinan
          </h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={(charts.category_distribution || []).filter((d) => d.value > 0)}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={40}
                  outerRadius={72}
                  paddingAngle={2}
                >
                  {(charts.category_distribution || []).filter((d) => d.value > 0).map((entry) => (
                    <Cell key={entry.name} fill={entry.color} stroke="#0d0d0d" strokeWidth={1.5} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px', fontWeight: 700 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Period-Specific Highlights */}
      {periodType === 'quarterly' && (highlights.declining_students || []).length > 0 && (
        <div className="nb-card p-4 bg-amber-50">
          <h3 className="text-xs font-black uppercase tracking-wider text-amber-900 flex items-center gap-2 mb-3">
            <TrendingDown size={15} /> Murid dengan Penurunan Kehadiran di Triwulan Ini
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {highlights.declining_students.map((d) => (
              <div key={d.student_id} className="bg-white border-2 border-black rounded-lg p-3 flex items-center justify-between">
                <div>
                  <div className="text-xs font-black">{d.name}</div>
                  <div className="text-[11px] font-bold text-gray-500">{d.class_name} · {d.from_label} ({d.from_rate}%) → {d.to_label} ({d.to_rate}%)</div>
                </div>
                <span className="nb-badge bg-rose-100 border-rose-600 text-rose-800 text-[10px]">{d.delta}%</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {(periodType === 'semester' || periodType === 'yearly') && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {highlights.semester_comparison && (
            <div className="nb-card p-4 bg-white space-y-3">
              <h3 className="text-xs font-black uppercase tracking-wider text-gray-700">
                Perbandingan Semester Ganjil vs Genap
              </h3>
              {['ganjil', 'genap'].map((key) => {
                const s = highlights.semester_comparison[key];
                return (
                  <div key={key} className="p-3 rounded-lg border-2 border-black/15 bg-[#faf8f5] flex items-center justify-between">
                    <div>
                      <div className="text-xs font-black">{s?.label}</div>
                      <div className="text-[11px] font-semibold text-gray-500">
                        {s?.has_data ? `${s.effective_days} hari efektif` : 'Belum ada data presensi'}
                      </div>
                    </div>
                    <div className="text-lg font-black text-[#6d28d9]">{s?.has_data ? `${s.avg_rate}%` : '-'}</div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="nb-card p-4 bg-white">
            <h3 className="text-xs font-black uppercase tracking-wider text-emerald-700 flex items-center gap-1.5 mb-3">
              <Award size={15} /> Kehadiran Terbaik
            </h3>
            <div className="space-y-2">
              {(highlights.top_students || []).map((s, idx) => (
                <div key={s.student_id} className="flex items-center justify-between text-xs border-b border-black/10 pb-1.5">
                  <span className="font-bold">{idx + 1}. {s.name} <span className="text-gray-400">({s.class_name})</span></span>
                  <span className="font-black text-emerald-700">{s.attendance_rate}%</span>
                </div>
              ))}
            </div>
          </div>

          <div className="nb-card p-4 bg-white">
            <h3 className="text-xs font-black uppercase tracking-wider text-rose-700 flex items-center gap-1.5 mb-3">
              <AlertTriangle size={15} /> Membutuhkan Pembinaan
            </h3>
            <div className="space-y-2">
              {(highlights.needs_guidance || []).length === 0 ? (
                <p className="text-xs font-bold text-gray-400">Tidak ada murid di bawah standar Baik.</p>
              ) : (highlights.needs_guidance || []).slice(0, 5).map((s) => (
                <div key={s.student_id} className="flex items-center justify-between text-xs border-b border-black/10 pb-1.5">
                  <span className="font-bold">{s.name} <span className="text-gray-400">({s.class_name})</span></span>
                  <span className="font-black text-rose-700">{s.attendance_rate}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* AI Wrapper Narrative Card */}
      <div className="nb-card p-4 bg-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-md bg-[#6d28d9] border-2 border-black flex items-center justify-center text-white">
              <Brain size={16} />
            </div>
            <div>
              <h3 className="text-sm font-black text-[#0d0d0d]">Analisis & Narasi Evaluasi AI</h3>
              <p className="text-[11px] font-semibold text-gray-500">Berdasarkan data presensi aktual pada periode & filter yang dipilih</p>
            </div>
          </div>
          <button type="button" onClick={handleGenerateAi} disabled={aiState.loading} className="nb-btn nb-btn-purple !text-xs">
            {aiState.loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            Buat Narasi Evaluasi
          </button>
        </div>
        {aiState.narrative && (
          <div className="mt-3 p-3.5 rounded-lg bg-[#faf8f5] border-2 border-black/15 text-xs font-semibold leading-relaxed text-[#0d0d0d] whitespace-pre-line">
            {aiState.narrative}
          </div>
        )}
      </div>

      {/* Tab Switcher: Evaluation Table vs Follow-Up History */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('table')}
          className={`nb-btn !text-xs ${activeTab === 'table' ? 'nb-btn-purple' : 'nb-btn-white'}`}
        >
          <Users size={14} /> Tabel Evaluasi Kehadiran Murid ({evalData?.total ?? 0})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('followups')}
          className={`nb-btn !text-xs ${activeTab === 'followups' ? 'nb-btn-purple' : 'nb-btn-white'}`}
        >
          <History size={14} /> Riwayat Tindak Lanjut
        </button>
      </div>

      {activeTab === 'table' ? (
        <div className="nb-card overflow-hidden bg-white">
          <div className="p-4 border-b-[2.5px] border-black bg-[#faf8f5] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={filters.category}
                onChange={(e) => {
                  const val = e.target.value;
                  setFilters((f) => ({ ...f, category: val, page: 1 }));
                  fetchEvaluation({ category: val, page: 1 });
                }}
                className="nb-input !w-auto !h-10 !py-1.5 !px-3 !text-xs font-bold leading-normal"
              >
                <option value="all">Semua Kategori</option>
                <option value="Sangat Baik">Sangat Baik (90–100%)</option>
                <option value="Baik">Baik (81–89%)</option>
                <option value="Perlu Perhatian">Perlu Perhatian (75–80%)</option>
                <option value="Perlu Pembinaan">Perlu Pembinaan (&lt; 75%)</option>
              </select>

              <select
                value={filters.sort}
                onChange={(e) => {
                  const val = e.target.value;
                  setFilters((f) => ({ ...f, sort: val, page: 1 }));
                  fetchEvaluation({ sort: val, page: 1 });
                }}
                className="nb-input !w-auto !h-10 !py-1.5 !px-3 !text-xs font-bold leading-normal"
              >
                <option value="rate_desc">Persentase Tertinggi</option>
                <option value="rate_asc">Persentase Terendah</option>
                <option value="name_asc">Nama A - Z</option>
                <option value="class_asc">Kelas A - Z</option>
              </select>
            </div>
            <div className="text-xs font-bold text-gray-500">
              Menampilkan {records.length} dari {evalData?.total ?? 0} murid
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr className="border-b-[2.5px] border-black bg-[#e5dfd6] font-black text-[#0d0d0d] uppercase text-[10px] leading-tight">
                  <th className="px-1.5 py-2 text-center w-8">No</th>
                  <th className="px-2 py-2">Nama Murid</th>
                  <th className="px-1.5 py-2">NISN</th>
                  <th className="px-1.5 py-2">Kelas</th>
                  <th className="px-1 py-2 text-center">Hari<br />Efektif</th>
                  <th className="px-1 py-2 text-center">Hadir</th>
                  <th className="px-1 py-2 text-center">Telat</th>
                  <th className="px-1 py-2 text-center">Sakit</th>
                  <th className="px-1 py-2 text-center">Izin</th>
                  <th className="px-1 py-2 text-center">Alpa</th>
                  <th className="px-1 py-2 text-center">Plg<br />Cepat</th>
                  <th className="px-1 py-2 text-center">%</th>
                  <th className="px-1.5 py-2">Kategori</th>
                  <th className="px-1.5 py-2 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10">
                {loading ? (
                  <tr>
                    <td colSpan={14} className="p-10 text-center font-bold text-gray-500">
                      <Loader2 className="animate-spin inline mr-2" size={16} /> Menghitung evaluasi kehadiran...
                    </td>
                  </tr>
                ) : records.length === 0 ? (
                  <tr>
                    <td colSpan={14} className="p-10 text-center font-bold text-gray-400">
                      Tidak ada data murid sesuai filter.
                    </td>
                  </tr>
                ) : records.map((r, idx) => (
                  <tr key={r.student_id} className="hover:bg-gray-50">
                    <td className="px-1.5 py-2 text-center font-bold text-gray-500">
                      {((evalData?.current_page || 1) - 1) * (evalData?.per_page || 100) + idx + 1}
                    </td>
                    <td className="px-2 py-2 font-black text-[#0d0d0d] max-w-[140px] leading-tight">{r.name}</td>
                    <td className="px-1.5 py-2 font-mono text-[10px] text-gray-600 whitespace-nowrap">{r.nisn || '-'}</td>
                    <td className="px-1.5 py-2 font-bold text-[10px] whitespace-nowrap">{r.class_name || '-'}</td>
                    <td className="px-1 py-2 text-center font-bold">{r.effective_days}</td>
                    <td className="px-1 py-2 text-center font-bold text-emerald-700">{r.hadir}</td>
                    <td className="px-1 py-2 text-center font-bold text-amber-700">{r.terlambat}</td>
                    <td className="px-1 py-2 text-center font-bold">{r.sakit}</td>
                    <td className="px-1 py-2 text-center font-bold">{r.izin}</td>
                    <td className="px-1 py-2 text-center font-bold text-rose-700">{r.alpa}</td>
                    <td className="px-1 py-2 text-center font-bold">{r.pulang_cepat}</td>
                    <td className="px-1 py-2 text-center font-black text-[#6d28d9] whitespace-nowrap">{r.attendance_rate}%</td>
                    <td className="px-1.5 py-2 max-w-[135px]">
                      <span className={`nb-badge !text-[9px] !px-1.5 !py-0.5 ${CATEGORY_BADGE[r.category] || ''}`}>
                        {r.category}
                      </span>
                      <div className="text-[9px] font-semibold text-gray-500 mt-0.5 leading-tight">{r.recommendation}</div>
                    </td>
                    <td className="px-1.5 py-2 whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailStudentId(r.student_id)}
                          className="nb-btn nb-btn-white !py-1 !px-1.5 !text-[10px]"
                        >
                          <Eye size={11} /> Detail
                        </button>
                        {canEditFollowUp && (
                          <button
                            type="button"
                            onClick={() => setFollowUpStudent(r)}
                            className="nb-btn nb-btn-yellow !py-1 !px-1.5 !text-[10px]"
                          >
                            <ClipboardEdit size={11} /> Tindakan
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {(evalData?.last_page || 1) > 1 && (
            <div className="p-3 border-t-2 border-black flex items-center justify-between bg-[#faf8f5] text-xs font-bold">
              <span>Halaman {evalData.current_page} dari {evalData.last_page}</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={evalData.current_page <= 1}
                  onClick={() => handlePageChange(evalData.current_page - 1)}
                  className="nb-btn nb-btn-white !py-1 !px-2.5 disabled:opacity-40"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  disabled={evalData.current_page >= evalData.last_page}
                  onClick={() => handlePageChange(evalData.current_page + 1)}
                  className="nb-btn nb-btn-white !py-1 !px-2.5 disabled:opacity-40"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="nb-card overflow-hidden bg-white">
          <div className="p-4 border-b-[2.5px] border-black bg-[#faf8f5] flex items-center justify-between">
            <h3 className="text-sm font-black">Riwayat Tindak Lanjut Kedisiplinan</h3>
            <select
              value={followUpFilterStatus}
              onChange={(e) => setFollowUpFilterStatus(e.target.value)}
              className="nb-input !w-auto !h-9 !text-xs font-bold"
            >
              <option value="all">Semua Status</option>
              {FOLLOW_UP_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b-[2.5px] border-black bg-[#e5dfd6] font-black uppercase">
                  <th className="p-3">Tanggal</th>
                  <th className="p-3">Nama Murid</th>
                  <th className="p-3">Kelas</th>
                  <th className="p-3">Jenis Tindakan</th>
                  <th className="p-3">Petugas</th>
                  <th className="p-3">Catatan Pembinaan</th>
                  <th className="p-3">Status Tindak Lanjut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10">
                {followUps.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center font-bold text-gray-400">
                      Belum ada riwayat tindak lanjut tercatat.
                    </td>
                  </tr>
                ) : followUps.map((f) => (
                  <tr key={f.id} className="hover:bg-gray-50">
                    <td className="p-3 font-mono font-bold whitespace-nowrap">{f.action_date}</td>
                    <td className="p-3 font-black">{f.student?.name || '-'}</td>
                    <td className="p-3 font-bold">{f.student?.class_name || '-'}</td>
                    <td className="p-3 font-bold">{f.action_type}</td>
                    <td className="p-3 font-semibold">{f.officer_name}</td>
                    <td className="p-3 max-w-xs">{f.notes}</td>
                    <td className="p-3">
                      {canEditFollowUp ? (
                        <select
                          value={f.status}
                          onChange={(e) => handleUpdateFollowUpStatus(f.id, e.target.value)}
                          className="nb-input !h-8 !text-[11px] font-bold"
                        >
                          {FOLLOW_UP_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      ) : (
                        <span className="nb-badge bg-purple-100 border-purple-600 text-purple-800 text-[10px]">
                          {f.status}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modals */}
      <StudentDetailModal
        isOpen={!!detailStudentId}
        onClose={() => setDetailStudentId(null)}
        studentId={detailStudentId}
        periodParams={buildParams()}
      />
      <FollowUpModal
        isOpen={!!followUpStudent}
        onClose={() => setFollowUpStudent(null)}
        studentRow={followUpStudent}
        period={evalData?.period}
        currentUser={user}
        onSaved={() => {
          addToast({ type: 'success', title: 'Tersimpan', message: 'Tindak lanjut berhasil dicatat' });
          fetchEvaluation();
          if (activeTab === 'followups') fetchFollowUps();
        }}
      />
      <EvaluationConfigModal
        isOpen={configOpen}
        onClose={() => setConfigOpen(false)}
        config={evalData?.config}
        academicYear={filters.academic_year}
        onSaved={() => fetchEvaluation()}
      />

      {addYearModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="fixed inset-0" onClick={() => setAddYearModal((m) => ({ ...m, open: false }))} />
          <form
            onSubmit={handleAddAcademicYear}
            className="bg-white w-full max-w-sm border-[3px] border-black rounded-2xl shadow-[8px_8px_0_#0d0d0d] relative z-10 overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b-[2.5px] border-black bg-[#facc15]">
              <h3 className="text-sm font-black text-[#0d0d0d]">Tambah Tahun Ajaran</h3>
              <button
                type="button"
                onClick={() => setAddYearModal((m) => ({ ...m, open: false }))}
                className="p-1 rounded-md border-2 border-black bg-white"
              >
                <X size={14} />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-black uppercase text-gray-700 mb-1.5">
                  Tahun Ajaran (Format: YYYY/YYYY)
                </label>
                <input
                  type="text"
                  required
                  pattern="\d{4}/\d{4}"
                  value={addYearModal.value}
                  onChange={(e) => setAddYearModal((m) => ({ ...m, value: e.target.value }))}
                  className="nb-input w-full"
                  placeholder="Contoh: 2027/2028"
                />
                <p className="text-[11px] font-semibold text-gray-500 mt-1">
                  Tahun ajaran baru akan langsung tersedia di Evaluasi Bulanan, Triwulan, Semester, dan Tahunan.
                </p>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAddYearModal((m) => ({ ...m, open: false }))}
                  className="nb-btn nb-btn-white nb-btn-sm"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={addYearModal.saving}
                  className="nb-btn nb-btn-purple nb-btn-sm"
                >
                  {addYearModal.saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                  Simpan
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
