import React, { useState, useEffect, useCallback } from 'react';
import {
  Calendar, CalendarDays, CalendarCheck2, CalendarOff, Sparkles, Plus, Edit2, Trash2,
  Eye, CheckCircle2, RotateCcw, Save, ChevronLeft, ChevronRight, Search, Loader2, X, Info
} from 'lucide-react';
import api from '../lib/api';
import { useToast } from '../contexts/ToastContext';
import ConfirmModal from './ConfirmModal';

const SPECIAL_TYPES = [
  'Hari Libur Nasional', 'Cuti Bersama', 'Libur Keagamaan',
  'Libur Semester', 'Libur Akhir Tahun Ajaran', 'Libur Khusus Sekolah',
];

const EVENT_TYPES = [
  'Hari Pertama Masuk Sekolah', 'Awal Semester Ganjil', 'Awal Semester Genap',
  'Pelaksanaan Asesmen', 'Ujian Sekolah', 'Pembagian Rapor',
  'Kegiatan Sekolah', 'Akhir Tahun Ajaran',
];

const MONTHS_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const WEEKDAYS_HEADER = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

function nbTabClass(active) {
  return `flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-black border-2 border-black shadow-[3px_3px_0px_#000000] transition-all cursor-pointer ${
    active ? 'bg-[#7C3AED] text-white' : 'bg-white text-black hover:bg-[#FACC15]'
  }`;
}

export default function AcademicCalendarTab() {
  const toast = useToast();
  const now = new Date();

  const [subTab, setSubTab] = useState('periods'); // 'periods' | 'weekly' | 'special' | 'events'
  const [calMonth, setCalMonth] = useState(now.getMonth() + 1);
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [overview, setOverview] = useState(null);
  const [loadingOverview, setLoadingOverview] = useState(true);

  // Tab 1: Periods
  const [periods, setPeriods] = useState([]);
  const [periodModal, setPeriodModal] = useState({ open: false, item: null });
  const [periodForm, setPeriodForm] = useState({ academic_year: '2026/2027', semester: 'Ganjil', start_date: '', end_date: '', is_active: true });

  // Tab 2: Weekly holidays
  const [weeklyDays, setWeeklyDays] = useState([]);
  const [savingWeekly, setSavingWeekly] = useState(false);

  // Tab 3: Special holidays
  const [specialData, setSpecialData] = useState({ data: [], current_page: 1, last_page: 1, total: 0 });
  const [specialFilter, setSpecialFilter] = useState({ search: '', type: 'all', month: 'all', year: String(now.getFullYear()), page: 1 });
  const [specialModal, setSpecialModal] = useState({ open: false, mode: 'add', item: null });
  const [specialForm, setSpecialForm] = useState({ name: '', type: SPECIAL_TYPES[0], start_date: '', end_date: '', notes: '', is_active: true });

  // Tab 4: Academic events
  const [eventData, setEventData] = useState({ data: [], current_page: 1, last_page: 1, total: 0 });
  const [eventFilter, setEventFilter] = useState({ search: '', type: 'all', month: 'all', year: String(now.getFullYear()), page: 1 });
  const [eventModal, setEventModal] = useState({ open: false, mode: 'add', item: null });
  const [eventForm, setEventForm] = useState({ name: '', type: EVENT_TYPES[0], start_date: '', end_date: '', notes: '', is_active: true });

  // Confirm delete modal & Date detail modal
  const [confirmState, setConfirmState] = useState({ open: false, title: '', message: '', onConfirm: null });
  const [dateDetailModal, setDateDetailModal] = useState({ open: false, loading: false, data: null });
  const [submitting, setSubmitting] = useState(false);

  const fetchOverview = useCallback(async () => {
    setLoadingOverview(true);
    try {
      const res = await api.get('/calendar/overview', { params: { year: calYear, month: calMonth } });
      setOverview(res.data);
    } catch {
      toast.error('Gagal memuat ringkasan kalender akademik');
    } finally {
      setLoadingOverview(false);
    }
  }, [calYear, calMonth]);

  const fetchPeriods = useCallback(async () => {
    try {
      const res = await api.get('/calendar/periods');
      setPeriods(res.data || []);
    } catch { /* ignore */ }
  }, []);

  const fetchWeekly = useCallback(async () => {
    try {
      const res = await api.get('/calendar/weekly-holidays');
      setWeeklyDays(res.data || []);
    } catch { /* ignore */ }
  }, []);

  const fetchSpecials = useCallback(async () => {
    try {
      const res = await api.get('/calendar/special-holidays', { params: specialFilter });
      setSpecialData(res.data);
    } catch { /* ignore */ }
  }, [specialFilter]);

  const fetchEvents = useCallback(async () => {
    try {
      const res = await api.get('/calendar/academic-events', { params: eventFilter });
      setEventData(res.data);
    } catch { /* ignore */ }
  }, [eventFilter]);

  useEffect(() => { fetchOverview(); }, [fetchOverview]);
  useEffect(() => { fetchPeriods(); fetchWeekly(); }, [fetchPeriods, fetchWeekly]);
  useEffect(() => { fetchSpecials(); }, [fetchSpecials]);
  useEffect(() => { fetchEvents(); }, [fetchEvents]);

  const refreshAll = () => {
    fetchOverview();
    fetchPeriods();
    fetchWeekly();
    fetchSpecials();
    fetchEvents();
  };

  // ── Period Handlers ────────────────────────────────────────────────────────
  const openPeriodModal = (item = null) => {
    setPeriodForm(item ? {
      academic_year: item.academic_year,
      semester: item.semester,
      start_date: item.start_date,
      end_date: item.end_date,
      is_active: !!item.is_active,
    } : { academic_year: '2026/2027', semester: 'Ganjil', start_date: '', end_date: '', is_active: true });
    setPeriodModal({ open: true, item });
  };

  const handleSavePeriod = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (periodModal.item) {
        await api.put(`/calendar/periods/${periodModal.item.id}`, periodForm);
        toast.success('Periode akademik diperbarui');
      } else {
        await api.post('/calendar/periods', periodForm);
        toast.success('Periode akademik ditambahkan');
      }
      setPeriodModal({ open: false, item: null });
      refreshAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal menyimpan periode akademik');
    } finally {
      setSubmitting(false);
    }
  };

  const handleActivatePeriod = async (p) => {
    try {
      await api.post(`/calendar/periods/${p.id}/activate`);
      toast.success(`Periode ${p.academic_year} - ${p.semester} diaktifkan`);
      refreshAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal mengaktifkan periode');
    }
  };

  // ── Weekly Holiday Handlers ────────────────────────────────────────────────
  const toggleWeeklyDay = (dayOfWeek) => {
    setWeeklyDays((prev) => prev.map((d) => d.day_of_week === dayOfWeek ? { ...d, is_holiday: !d.is_holiday } : d));
  };

  const handleSaveWeekly = async () => {
    setSavingWeekly(true);
    try {
      await api.post('/calendar/weekly-holidays', {
        days: weeklyDays.map((d) => ({ day_of_week: d.day_of_week, is_holiday: !!d.is_holiday })),
      });
      toast.success('Hari libur mingguan berhasil disimpan');
      refreshAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal menyimpan hari libur mingguan');
    } finally {
      setSavingWeekly(false);
    }
  };

  const handleResetWeekly = async () => {
    setSavingWeekly(true);
    try {
      const res = await api.post('/calendar/weekly-holidays/reset');
      setWeeklyDays(res.data.days || []);
      toast.success('Hari libur mingguan direset ke Sabtu & Minggu');
      refreshAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal mereset pengaturan');
    } finally {
      setSavingWeekly(false);
    }
  };

  // ── Special Holiday Handlers ───────────────────────────────────────────────
  const openSpecialModal = (mode, item = null) => {
    setSpecialForm(item ? {
      name: item.name, type: item.type, start_date: item.start_date,
      end_date: item.end_date, notes: item.notes || '', is_active: !!item.is_active,
    } : { name: '', type: SPECIAL_TYPES[0], start_date: '', end_date: '', notes: '', is_active: true });
    setSpecialModal({ open: true, mode, item });
  };

  const handleSaveSpecial = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (specialModal.mode === 'edit' && specialModal.item) {
        await api.put(`/calendar/special-holidays/${specialModal.item.id}`, specialForm);
        toast.success('Hari libur khusus diperbarui');
      } else {
        await api.post('/calendar/special-holidays', specialForm);
        toast.success('Hari libur khusus ditambahkan');
      }
      setSpecialModal({ open: false, mode: 'add', item: null });
      refreshAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal menyimpan hari libur khusus');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Academic Event Handlers ────────────────────────────────────────────────
  const openEventModal = (mode, item = null) => {
    setEventForm(item ? {
      name: item.name, type: item.type, start_date: item.start_date,
      end_date: item.end_date, notes: item.notes || '', is_active: !!item.is_active,
    } : { name: '', type: EVENT_TYPES[0], start_date: '', end_date: '', notes: '', is_active: true });
    setEventModal({ open: true, mode, item });
  };

  const handleSaveEvent = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (eventModal.mode === 'edit' && eventModal.item) {
        await api.put(`/calendar/academic-events/${eventModal.item.id}`, eventForm);
        toast.success('Kegiatan akademik diperbarui');
      } else {
        await api.post('/calendar/academic-events', eventForm);
        toast.success('Kegiatan akademik ditambahkan');
      }
      setEventModal({ open: false, mode: 'add', item: null });
      refreshAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal menyimpan kegiatan akademik');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Calendar Date Click ────────────────────────────────────────────────────
  const handleDateClick = async (dateStr) => {
    setDateDetailModal({ open: true, loading: true, data: null });
    try {
      const res = await api.get('/calendar/date', { params: { date: dateStr } });
      setDateDetailModal({ open: true, loading: false, data: res.data });
    } catch {
      setDateDetailModal({ open: false, loading: false, data: null });
      toast.error('Gagal memuat detail tanggal');
    }
  };

  const prevMonth = () => {
    if (calMonth === 1) { setCalMonth(12); setCalYear((y) => y - 1); }
    else setCalMonth((m) => m - 1);
  };
  const nextMonth = () => {
    if (calMonth === 12) { setCalMonth(1); setCalYear((y) => y + 1); }
    else setCalMonth((m) => m + 1);
  };
  const goToday = () => { setCalMonth(now.getMonth() + 1); setCalYear(now.getFullYear()); };

  const kpi = overview?.kpi || {};
  const leadingEmptyDays = Math.max(0, (overview?.first_weekday || 1) - 1);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Section Header */}
      <div className="bg-white border-2 border-black rounded-xl shadow-[4px_4px_0px_#000000] p-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#7C3AED] border-2 border-black shadow-[2px_2px_0px_#000000] flex items-center justify-center text-white">
            <Calendar size={20} />
          </div>
          <div>
            <h3 className="text-xl font-black text-black">Kalender Akademik &amp; Hari Libur</h3>
            <p className="text-xs sm:text-sm font-semibold text-gray-600">
              Kelola periode akademik, hari libur mingguan, hari libur khusus, serta kegiatan akademik sekolah sebagai acuan operasional sistem presensi.
            </p>
          </div>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border-2 border-black rounded-xl shadow-[4px_4px_0px_#000000] p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase text-gray-500">Tahun Ajaran Aktif</span>
            <CalendarDays size={16} className="text-[#7C3AED]" />
          </div>
          <div className="text-lg font-black text-black mt-1.5">{kpi.active_period_label || '-'}</div>
          <div className="text-[11px] font-bold text-gray-500 mt-0.5">
            {overview?.active_period?.is_configured ? 'Terjadwal aktif di sistem' : 'Default kalender berjalan'}
          </div>
        </div>

        <div className="bg-white border-2 border-black rounded-xl shadow-[4px_4px_0px_#000000] p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase text-gray-500">Total Hari Libur</span>
            <CalendarOff size={16} className="text-rose-600" />
          </div>
          <div className="text-2xl font-black text-rose-600 mt-1.5">{kpi.total_holidays ?? 0} Hari</div>
          <div className="text-[11px] font-bold text-gray-500 mt-0.5">Mingguan + khusus (tanpa dobel)</div>
        </div>

        <div className="bg-white border-2 border-black rounded-xl shadow-[4px_4px_0px_#000000] p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase text-gray-500">Total Hari Efektif</span>
            <CalendarCheck2 size={16} className="text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-emerald-700 mt-1.5">{kpi.total_effective_days ?? 0} Hari</div>
          <div className="text-[11px] font-bold text-gray-500 mt-0.5">Acuan perhitungan presensi</div>
        </div>

        <div className="bg-white border-2 border-black rounded-xl shadow-[4px_4px_0px_#000000] p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase text-gray-500">Total Kegiatan Akademik</span>
            <Sparkles size={16} className="text-[#7C3AED]" />
          </div>
          <div className="text-2xl font-black text-[#7C3AED] mt-1.5">{kpi.total_academic_events ?? 0} Agenda</div>
          <div className="text-[11px] font-bold text-gray-500 mt-0.5">Agenda aktif periode berjalan</div>
        </div>
      </div>

      {/* 4 Sub-Tabs */}
      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={() => setSubTab('periods')} className={nbTabClass(subTab === 'periods')}>
          <CalendarDays size={15} /> Periode Akademik
        </button>
        <button type="button" onClick={() => setSubTab('weekly')} className={nbTabClass(subTab === 'weekly')}>
          <CalendarOff size={15} /> Hari Libur Mingguan
        </button>
        <button type="button" onClick={() => setSubTab('special')} className={nbTabClass(subTab === 'special')}>
          <Calendar size={15} /> Hari Libur Khusus
        </button>
        <button type="button" onClick={() => setSubTab('events')} className={nbTabClass(subTab === 'events')}>
          <Sparkles size={15} /> Kegiatan Akademik
        </button>
      </div>

      {/* SUB-TAB 1: PERIODE AKADEMIK */}
      {subTab === 'periods' && (
        <div className="bg-white border-2 border-black rounded-xl shadow-[4px_4px_0px_#000000] overflow-hidden">
          <div className="p-4 border-b-2 border-black bg-[#FACC15] flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-black text-black">Daftar Periode Akademik</h4>
            <button type="button" onClick={() => openPeriodModal(null)} className="px-3 py-1.5 rounded-lg bg-[#7C3AED] text-white text-xs font-black border-2 border-black shadow-[2px_2px_0px_#000000] flex items-center gap-1.5 cursor-pointer">
              <Plus size={14} /> Tambah Periode
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#e5dfd6] border-b-2 border-black font-black uppercase">
                  <th className="p-3">Tahun Ajaran</th>
                  <th className="p-3">Semester</th>
                  <th className="p-3">Tanggal Mulai</th>
                  <th className="p-3">Tanggal Selesai</th>
                  <th className="p-3 text-center">Status</th>
                  <th className="p-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/15">
                {periods.length === 0 ? (
                  <tr><td colSpan={6} className="p-8 text-center font-bold text-gray-400">Belum ada periode akademik. Tambahkan periode pertama Anda.</td></tr>
                ) : periods.map((p) => (
                  <tr key={p.id} className="hover:bg-gray-50">
                    <td className="p-3 font-black">{p.academic_year}</td>
                    <td className="p-3 font-bold">{p.semester}</td>
                    <td className="p-3 font-mono font-bold">{p.start_date}</td>
                    <td className="p-3 font-mono font-bold">{p.end_date}</td>
                    <td className="p-3 text-center">
                      <span className={`px-2 py-0.5 rounded border-2 border-black text-[10px] font-black ${p.is_active ? 'bg-emerald-300 text-black' : 'bg-gray-100 text-gray-600'}`}>
                        {p.is_active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="p-3">
                      <div className="flex items-center justify-center gap-1.5">
                        {!p.is_active && (
                          <button type="button" onClick={() => handleActivatePeriod(p)} className="px-2 py-1 rounded bg-[#7C3AED] text-white border-2 border-black text-[10px] font-black cursor-pointer">
                            Tetapkan sebagai Aktif
                          </button>
                        )}
                        <button type="button" onClick={() => openPeriodModal(p)} className="p-1.5 rounded bg-white border-2 border-black hover:bg-[#FACC15] cursor-pointer" title="Edit">
                          <Edit2 size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmState({
                            open: true,
                            title: 'Hapus Periode Akademik',
                            message: `Hapus periode ${p.academic_year} - ${p.semester}?`,
                            onConfirm: async () => {
                              await api.delete(`/calendar/periods/${p.id}`);
                              toast.success('Periode akademik dihapus');
                              refreshAll();
                            },
                          })}
                          className="p-1.5 rounded bg-white border-2 border-black hover:bg-rose-500 hover:text-white cursor-pointer"
                          title="Hapus"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: HARI LIBUR MINGGUAN */}
      {subTab === 'weekly' && (
        <div className="bg-white border-2 border-black rounded-xl shadow-[4px_4px_0px_#000000] p-5 space-y-4">
          <div>
            <h4 className="text-sm font-black text-black">Pengaturan Hari Libur Mingguan Rutin</h4>
            <p className="text-xs font-semibold text-gray-600 mt-0.5">
              Centang hari yang ditetapkan sebagai hari libur rutin mingguan. Perubahan langsung memperbarui perhitungan hari efektif.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {weeklyDays.map((d) => (
              <label
                key={d.day_of_week}
                className={`flex items-center gap-2.5 p-3 rounded-lg border-2 border-black shadow-[2px_2px_0px_#000000] cursor-pointer select-none ${
                  d.is_holiday ? 'bg-gray-200 font-black' : 'bg-white font-bold'
                }`}
              >
                <input
                  type="checkbox"
                  checked={!!d.is_holiday}
                  onChange={() => toggleWeeklyDay(d.day_of_week)}
                  className="w-4 h-4 accent-[#7C3AED]"
                />
                <span className="text-xs">{d.day_name}</span>
              </label>
            ))}
          </div>
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={handleSaveWeekly}
              disabled={savingWeekly}
              className="px-4 py-2 rounded-lg bg-[#7C3AED] text-white text-xs font-black border-2 border-black shadow-[3px_3px_0px_#000000] flex items-center gap-1.5 cursor-pointer"
            >
              {savingWeekly ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              Simpan Pengaturan
            </button>
            <button
              type="button"
              onClick={handleResetWeekly}
              disabled={savingWeekly}
              className="px-4 py-2 rounded-lg bg-white text-black text-xs font-black border-2 border-black shadow-[3px_3px_0px_#000000] flex items-center gap-1.5 cursor-pointer hover:bg-gray-100"
            >
              <RotateCcw size={14} /> Reset Default
            </button>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: HARI LIBUR KHUSUS */}
      {subTab === 'special' && (
        <div className="bg-white border-2 border-black rounded-xl shadow-[4px_4px_0px_#000000] overflow-hidden">
          <div className="p-4 border-b-2 border-black bg-[#FACC15] flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-black text-black">Daftar Hari Libur Khusus</h4>
            <button type="button" onClick={() => openSpecialModal('add')} className="px-3 py-1.5 rounded-lg bg-[#7C3AED] text-white text-xs font-black border-2 border-black shadow-[2px_2px_0px_#000000] flex items-center gap-1.5 cursor-pointer">
              <Plus size={14} /> Tambah Hari Libur
            </button>
          </div>

          <div className="p-4 border-b-2 border-black bg-[#F5F2EB] grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                type="text"
                value={specialFilter.search}
                onChange={(e) => setSpecialFilter((f) => ({ ...f, search: e.target.value, page: 1 }))}
                placeholder="Cari nama hari libur..."
                className="w-full h-9 pl-8 pr-3 rounded-lg bg-white border-2 border-black text-xs font-bold"
              />
            </div>
            <select
              value={specialFilter.type}
              onChange={(e) => setSpecialFilter((f) => ({ ...f, type: e.target.value, page: 1 }))}
              className="h-9 px-2.5 rounded-lg bg-white border-2 border-black text-xs font-bold"
            >
              <option value="all">Semua Jenis Libur</option>
              {SPECIAL_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <select
              value={specialFilter.month}
              onChange={(e) => setSpecialFilter((f) => ({ ...f, month: e.target.value, page: 1 }))}
              className="h-9 px-2.5 rounded-lg bg-white border-2 border-black text-xs font-bold"
            >
              <option value="all">Semua Bulan</option>
              {MONTHS_ID.map((m, idx) => <option key={m} value={idx + 1}>{m}</option>)}
            </select>
            <select
              value={specialFilter.year}
              onChange={(e) => setSpecialFilter((f) => ({ ...f, year: e.target.value, page: 1 }))}
              className="h-9 px-2.5 rounded-lg bg-white border-2 border-black text-xs font-bold"
            >
              <option value="all">Semua Tahun</option>
              {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#e5dfd6] border-b-2 border-black font-black uppercase">
                  <th className="p-3 text-center">No</th>
                  <th className="p-3">Nama Hari Libur</th>
                  <th className="p-3">Jenis</th>
                  <th className="p-3">Tanggal Mulai</th>
                  <th className="p-3">Tanggal Selesai</th>
                  <th className="p-3 text-center">Durasi (Hari)</th>
                  <th className="p-3 text-center">Status</th>
                  <th className="p-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/15">
                {(specialData.data || []).length === 0 ? (
                  <tr><td colSpan={8} className="p-8 text-center font-bold text-gray-400">Tidak ada data hari libur khusus.</td></tr>
                ) : specialData.data.map((h, idx) => (
                  <tr key={h.id} className="hover:bg-gray-50">
                    <td className="p-3 text-center font-bold">{((specialData.current_page - 1) * 10) + idx + 1}</td>
                    <td className="p-3 font-black">{h.name}</td>
                    <td className="p-3 font-bold">{h.type}</td>
                    <td className="p-3 font-mono font-bold">{h.start_date}</td>
                    <td className="p-3 font-mono font-bold">{h.end_date}</td>
                    <td className="p-3 text-center font-black">{h.duration_days}</td>
                    <td className="p-3 text-center">
                      <span className={`px-2 py-0.5 rounded border-2 border-black text-[10px] font-black ${h.is_active ? 'bg-rose-200 text-black' : 'bg-gray-100 text-gray-500'}`}>
                        {h.is_active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="p-3">
                      <div className="flex items-center justify-center gap-1.5">
                        <button type="button" onClick={() => openSpecialModal('view', h)} className="p-1.5 rounded bg-white border-2 border-black hover:bg-gray-100 cursor-pointer" title="Detail"><Eye size={13} /></button>
                        <button type="button" onClick={() => openSpecialModal('edit', h)} className="p-1.5 rounded bg-white border-2 border-black hover:bg-[#FACC15] cursor-pointer" title="Edit"><Edit2 size={13} /></button>
                        <button
                          type="button"
                          onClick={() => setConfirmState({
                            open: true,
                            title: 'Hapus Hari Libur Khusus',
                            message: `Hapus "${h.name}"? Perhitungan hari efektif akan disesuaikan otomatis.`,
                            onConfirm: async () => {
                              await api.delete(`/calendar/special-holidays/${h.id}`);
                              toast.success('Hari libur khusus dihapus');
                              refreshAll();
                            },
                          })}
                          className="p-1.5 rounded bg-white border-2 border-black hover:bg-rose-500 hover:text-white cursor-pointer"
                          title="Hapus"
                        ><Trash2 size={13} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {specialData.last_page > 1 && (
            <div className="p-3 border-t-2 border-black flex items-center justify-between text-xs font-bold bg-[#F5F2EB]">
              <span>Halaman {specialData.current_page} / {specialData.last_page}</span>
              <div className="flex gap-1.5">
                <button type="button" disabled={specialData.current_page <= 1} onClick={() => setSpecialFilter((f) => ({ ...f, page: f.page - 1 }))} className="px-2.5 py-1 bg-white border-2 border-black rounded disabled:opacity-40"><ChevronLeft size={14} /></button>
                <button type="button" disabled={specialData.current_page >= specialData.last_page} onClick={() => setSpecialFilter((f) => ({ ...f, page: f.page + 1 }))} className="px-2.5 py-1 bg-white border-2 border-black rounded disabled:opacity-40"><ChevronRight size={14} /></button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 4: KEGIATAN AKADEMIK */}
      {subTab === 'events' && (
        <div className="bg-white border-2 border-black rounded-xl shadow-[4px_4px_0px_#000000] overflow-hidden">
          <div className="p-4 border-b-2 border-black bg-[#FACC15] flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-black text-black">Daftar Kegiatan Akademik Sekolah</h4>
            <button type="button" onClick={() => openEventModal('add')} className="px-3 py-1.5 rounded-lg bg-[#7C3AED] text-white text-xs font-black border-2 border-black shadow-[2px_2px_0px_#000000] flex items-center gap-1.5 cursor-pointer">
              <Plus size={14} /> Tambah Kegiatan
            </button>
          </div>

          <div className="px-4 py-2.5 bg-purple-50 border-b-2 border-black flex items-center gap-2 text-xs font-bold text-[#6D28D9]">
            <Info size={15} className="flex-shrink-0" />
            <span>Catatan: Kegiatan akademik (seperti Asesmen/Ujian) tetap terhitung sebagai Hari Efektif kecuali tanggal tersebut juga ditambahkan pada Hari Libur Khusus.</span>
          </div>

          <div className="p-4 border-b-2 border-black bg-[#F5F2EB] grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                type="text"
                value={eventFilter.search}
                onChange={(e) => setEventFilter((f) => ({ ...f, search: e.target.value, page: 1 }))}
                placeholder="Cari nama kegiatan..."
                className="w-full h-9 pl-8 pr-3 rounded-lg bg-white border-2 border-black text-xs font-bold"
              />
            </div>
            <select
              value={eventFilter.type}
              onChange={(e) => setEventFilter((f) => ({ ...f, type: e.target.value, page: 1 }))}
              className="h-9 px-2.5 rounded-lg bg-white border-2 border-black text-xs font-bold"
            >
              <option value="all">Semua Jenis Kegiatan</option>
              {EVENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <select
              value={eventFilter.month}
              onChange={(e) => setEventFilter((f) => ({ ...f, month: e.target.value, page: 1 }))}
              className="h-9 px-2.5 rounded-lg bg-white border-2 border-black text-xs font-bold"
            >
              <option value="all">Semua Bulan</option>
              {MONTHS_ID.map((m, idx) => <option key={m} value={idx + 1}>{m}</option>)}
            </select>
            <select
              value={eventFilter.year}
              onChange={(e) => setEventFilter((f) => ({ ...f, year: e.target.value, page: 1 }))}
              className="h-9 px-2.5 rounded-lg bg-white border-2 border-black text-xs font-bold"
            >
              <option value="all">Semua Tahun</option>
              {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#e5dfd6] border-b-2 border-black font-black uppercase">
                  <th className="p-3 text-center">No</th>
                  <th className="p-3">Nama Kegiatan</th>
                  <th className="p-3">Jenis Kegiatan</th>
                  <th className="p-3">Tanggal Mulai</th>
                  <th className="p-3">Tanggal Selesai</th>
                  <th className="p-3 text-center">Status</th>
                  <th className="p-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/15">
                {(eventData.data || []).length === 0 ? (
                  <tr><td colSpan={7} className="p-8 text-center font-bold text-gray-400">Belum ada kegiatan akademik terdaftar.</td></tr>
                ) : eventData.data.map((ev, idx) => (
                  <tr key={ev.id} className="hover:bg-gray-50">
                    <td className="p-3 text-center font-bold">{((eventData.current_page - 1) * 10) + idx + 1}</td>
                    <td className="p-3 font-black">{ev.name}</td>
                    <td className="p-3 font-bold text-[#7C3AED]">{ev.type}</td>
                    <td className="p-3 font-mono font-bold">{ev.start_date}</td>
                    <td className="p-3 font-mono font-bold">{ev.end_date}</td>
                    <td className="p-3 text-center">
                      <span className={`px-2 py-0.5 rounded border-2 border-black text-[10px] font-black ${ev.is_active ? 'bg-purple-200 text-black' : 'bg-gray-100 text-gray-500'}`}>
                        {ev.is_active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="p-3">
                      <div className="flex items-center justify-center gap-1.5">
                        <button type="button" onClick={() => openEventModal('edit', ev)} className="p-1.5 rounded bg-white border-2 border-black hover:bg-[#FACC15] cursor-pointer" title="Edit"><Edit2 size={13} /></button>
                        <button
                          type="button"
                          onClick={() => setConfirmState({
                            open: true,
                            title: 'Hapus Kegiatan Akademik',
                            message: `Hapus kegiatan "${ev.name}"?`,
                            onConfirm: async () => {
                              await api.delete(`/calendar/academic-events/${ev.id}`);
                              toast.success('Kegiatan akademik dihapus');
                              refreshAll();
                            },
                          })}
                          className="p-1.5 rounded bg-white border-2 border-black hover:bg-rose-500 hover:text-white cursor-pointer"
                          title="Hapus"
                        ><Trash2 size={13} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* KALENDER BULANAN INTERAKTIF */}
      <div className="bg-white border-2 border-black rounded-xl shadow-[4px_4px_0px_#000000] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="text-base font-black text-black">Kalender Bulanan Interaktif</h4>
            <p className="text-xs font-semibold text-gray-500">Klik tanggal untuk melihat detail status operasional, hari libur, dan agenda akademik.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={prevMonth} className="p-2 rounded-lg bg-white border-2 border-black shadow-[2px_2px_0px_#000000] hover:bg-[#FACC15] cursor-pointer">
              <ChevronLeft size={16} />
            </button>
            <select value={calMonth} onChange={(e) => setCalMonth(Number(e.target.value))} className="h-9 px-2.5 rounded-lg bg-white border-2 border-black text-xs font-black">
              {MONTHS_ID.map((m, idx) => <option key={m} value={idx + 1}>{m}</option>)}
            </select>
            <select value={calYear} onChange={(e) => setCalYear(Number(e.target.value))} className="h-9 px-2.5 rounded-lg bg-white border-2 border-black text-xs font-black">
              {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1, now.getFullYear() + 2].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
            <button type="button" onClick={nextMonth} className="p-2 rounded-lg bg-white border-2 border-black shadow-[2px_2px_0px_#000000] hover:bg-[#FACC15] cursor-pointer">
              <ChevronRight size={16} />
            </button>
            <button type="button" onClick={goToday} className="px-3 py-1.5 rounded-lg bg-[#7C3AED] text-white text-xs font-black border-2 border-black shadow-[2px_2px_0px_#000000] cursor-pointer">
              Hari Ini
            </button>
          </div>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap gap-3 text-[11px] font-bold">
          <span className="flex items-center gap-1.5"><span className="w-3.5 h-3.5 rounded bg-white border-2 border-black inline-block" /> Hari Efektif</span>
          <span className="flex items-center gap-1.5"><span className="w-3.5 h-3.5 rounded bg-gray-200 border-2 border-black inline-block" /> Libur Mingguan</span>
          <span className="flex items-center gap-1.5"><span className="w-3.5 h-3.5 rounded bg-rose-100 border-2 border-black inline-block" /> Libur Khusus</span>
          <span className="flex items-center gap-1.5"><span className="w-3.5 h-3.5 rounded bg-[#7C3AED] border-2 border-black inline-block" /> Kegiatan Akademik</span>
          <span className="flex items-center gap-1.5"><span className="w-3.5 h-3.5 rounded bg-[#FACC15] border-2 border-[#7C3AED] inline-block" /> Hari Ini</span>
        </div>

        {loadingOverview ? (
          <div className="py-16 flex items-center justify-center gap-2 font-bold text-gray-500">
            <Loader2 size={18} className="animate-spin" /> Memuat kalender...
          </div>
        ) : (
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {WEEKDAYS_HEADER.map((w) => (
              <div key={w} className="text-center text-[11px] font-black uppercase py-1.5 bg-[#e5dfd6] border-2 border-black rounded-md">
                {w}
              </div>
            ))}
            {Array.from({ length: leadingEmptyDays }).map((_, i) => (
              <div key={`empty-${i}`} className="min-h-[72px] rounded-lg bg-gray-50/50 border border-dashed border-black/15" />
            ))}
            {(overview?.days || []).map((d) => {
              const bgClass = d.has_special
                ? 'bg-rose-100'
                : d.is_weekly_holiday
                  ? 'bg-gray-200'
                  : 'bg-white';
              const todayBorder = d.is_today
                ? 'ring-3 ring-[#FACC15] border-[#7C3AED]'
                : 'border-black';

              return (
                <button
                  key={d.date}
                  type="button"
                  onClick={() => handleDateClick(d.date)}
                  className={`min-h-[76px] p-1.5 sm:p-2 rounded-lg border-2 ${todayBorder} ${bgClass} text-left flex flex-col justify-between hover:shadow-[3px_3px_0px_#000000] transition-all cursor-pointer`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className={`text-xs sm:text-sm font-black ${d.is_today ? 'text-[#7C3AED]' : 'text-black'}`}>
                      {d.day}
                    </span>
                    {d.item_count > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-black text-white text-[9px] font-black">
                        {d.item_count}
                      </span>
                    )}
                  </div>
                  <div className="space-y-0.5 w-full overflow-hidden">
                    {d.special_holidays?.slice(0, 1).map((sp) => (
                      <div key={sp.id} className="text-[9px] font-black bg-rose-500 text-white px-1 py-0.5 rounded truncate">
                        {sp.name}
                      </div>
                    ))}
                    {d.academic_events?.slice(0, 1).map((ev) => (
                      <div key={ev.id} className="text-[9px] font-black bg-[#7C3AED] text-white px-1 py-0.5 rounded truncate">
                        {ev.name}
                      </div>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* MODAL: PERIODE AKADEMIK */}
      {periodModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <div className="bg-white w-full max-w-md border-2 border-black rounded-xl shadow-[6px_6px_0px_#000000] overflow-hidden">
            <div className="p-4 border-b-2 border-black bg-[#FACC15] flex items-center justify-between">
              <h4 className="font-black text-sm">{periodModal.item ? 'Edit Periode Akademik' : 'Tambah Periode Akademik'}</h4>
              <button type="button" onClick={() => setPeriodModal({ open: false, item: null })}><X size={16} /></button>
            </div>
            <form onSubmit={handleSavePeriod} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-black uppercase mb-1">Tahun Ajaran</label>
                <input type="text" required value={periodForm.academic_year} onChange={(e) => setPeriodForm((f) => ({ ...f, academic_year: e.target.value }))} placeholder="2026/2027" className="w-full h-10 px-3 rounded-lg border-2 border-black font-bold" />
              </div>
              <div>
                <label className="block font-black uppercase mb-1">Semester</label>
                <select value={periodForm.semester} onChange={(e) => setPeriodForm((f) => ({ ...f, semester: e.target.value }))} className="w-full h-10 px-3 rounded-lg border-2 border-black font-bold">
                  <option value="Ganjil">Ganjil</option>
                  <option value="Genap">Genap</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-black uppercase mb-1">Tanggal Mulai</label>
                  <input type="date" required value={periodForm.start_date} onChange={(e) => setPeriodForm((f) => ({ ...f, start_date: e.target.value }))} className="w-full h-10 px-3 rounded-lg border-2 border-black font-bold" />
                </div>
                <div>
                  <label className="block font-black uppercase mb-1">Tanggal Selesai</label>
                  <input type="date" required value={periodForm.end_date} onChange={(e) => setPeriodForm((f) => ({ ...f, end_date: e.target.value }))} className="w-full h-10 px-3 rounded-lg border-2 border-black font-bold" />
                </div>
              </div>
              <label className="flex items-center gap-2 font-bold cursor-pointer pt-1">
                <input type="checkbox" checked={periodForm.is_active} onChange={(e) => setPeriodForm((f) => ({ ...f, is_active: e.target.checked }))} className="w-4 h-4 accent-[#7C3AED]" />
                Tetapkan sebagai periode aktif
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPeriodModal({ open: false, item: null })} className="px-4 py-2 rounded-lg bg-white border-2 border-black font-black">Batal</button>
                <button type="submit" disabled={submitting} className="px-4 py-2 rounded-lg bg-[#7C3AED] text-white border-2 border-black shadow-[2px_2px_0px_#000000] font-black">Simpan</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: HARI LIBUR KHUSUS */}
      {specialModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <div className="bg-white w-full max-w-md border-2 border-black rounded-xl shadow-[6px_6px_0px_#000000] overflow-hidden">
            <div className="p-4 border-b-2 border-black bg-[#FACC15] flex items-center justify-between">
              <h4 className="font-black text-sm">
                {specialModal.mode === 'view' ? 'Detail Hari Libur Khusus' : specialModal.mode === 'edit' ? 'Edit Hari Libur Khusus' : 'Tambah Hari Libur Khusus'}
              </h4>
              <button type="button" onClick={() => setSpecialModal({ open: false, mode: 'add', item: null })}><X size={16} /></button>
            </div>
            <form onSubmit={handleSaveSpecial} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-black uppercase mb-1">Nama Hari Libur</label>
                <input type="text" required disabled={specialModal.mode === 'view'} value={specialForm.name} onChange={(e) => setSpecialForm((f) => ({ ...f, name: e.target.value }))} className="w-full h-10 px-3 rounded-lg border-2 border-black font-bold disabled:bg-gray-100" />
              </div>
              <div>
                <label className="block font-black uppercase mb-1">Jenis Hari Libur</label>
                <select disabled={specialModal.mode === 'view'} value={specialForm.type} onChange={(e) => setSpecialForm((f) => ({ ...f, type: e.target.value }))} className="w-full h-10 px-3 rounded-lg border-2 border-black font-bold disabled:bg-gray-100">
                  {SPECIAL_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-black uppercase mb-1">Tanggal Mulai</label>
                  <input type="date" required disabled={specialModal.mode === 'view'} value={specialForm.start_date} onChange={(e) => setSpecialForm((f) => ({ ...f, start_date: e.target.value, end_date: f.end_date || e.target.value }))} className="w-full h-10 px-3 rounded-lg border-2 border-black font-bold disabled:bg-gray-100" />
                </div>
                <div>
                  <label className="block font-black uppercase mb-1">Tanggal Selesai</label>
                  <input type="date" required disabled={specialModal.mode === 'view'} value={specialForm.end_date} onChange={(e) => setSpecialForm((f) => ({ ...f, end_date: e.target.value }))} className="w-full h-10 px-3 rounded-lg border-2 border-black font-bold disabled:bg-gray-100" />
                </div>
              </div>
              <div>
                <label className="block font-black uppercase mb-1">Keterangan</label>
                <textarea rows={2} disabled={specialModal.mode === 'view'} value={specialForm.notes} onChange={(e) => setSpecialForm((f) => ({ ...f, notes: e.target.value }))} className="w-full p-2.5 rounded-lg border-2 border-black font-bold disabled:bg-gray-100" />
              </div>
              <label className="flex items-center gap-2 font-bold cursor-pointer">
                <input type="checkbox" disabled={specialModal.mode === 'view'} checked={specialForm.is_active} onChange={(e) => setSpecialForm((f) => ({ ...f, is_active: e.target.checked }))} className="w-4 h-4 accent-[#7C3AED]" />
                Status Aktif
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setSpecialModal({ open: false, mode: 'add', item: null })} className="px-4 py-2 rounded-lg bg-white border-2 border-black font-black">Tutup</button>
                {specialModal.mode !== 'view' && (
                  <button type="submit" disabled={submitting} className="px-4 py-2 rounded-lg bg-[#7C3AED] text-white border-2 border-black shadow-[2px_2px_0px_#000000] font-black">Simpan</button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: KEGIATAN AKADEMIK */}
      {eventModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <div className="bg-white w-full max-w-md border-2 border-black rounded-xl shadow-[6px_6px_0px_#000000] overflow-hidden">
            <div className="p-4 border-b-2 border-black bg-[#FACC15] flex items-center justify-between">
              <h4 className="font-black text-sm">{eventModal.mode === 'edit' ? 'Edit Kegiatan Akademik' : 'Tambah Kegiatan Akademik'}</h4>
              <button type="button" onClick={() => setEventModal({ open: false, mode: 'add', item: null })}><X size={16} /></button>
            </div>
            <form onSubmit={handleSaveEvent} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-black uppercase mb-1">Nama Kegiatan</label>
                <input type="text" required value={eventForm.name} onChange={(e) => setEventForm((f) => ({ ...f, name: e.target.value }))} className="w-full h-10 px-3 rounded-lg border-2 border-black font-bold" />
              </div>
              <div>
                <label className="block font-black uppercase mb-1">Jenis Kegiatan</label>
                <select value={eventForm.type} onChange={(e) => setEventForm((f) => ({ ...f, type: e.target.value }))} className="w-full h-10 px-3 rounded-lg border-2 border-black font-bold">
                  {EVENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-black uppercase mb-1">Tanggal Mulai</label>
                  <input type="date" required value={eventForm.start_date} onChange={(e) => setEventForm((f) => ({ ...f, start_date: e.target.value, end_date: f.end_date || e.target.value }))} className="w-full h-10 px-3 rounded-lg border-2 border-black font-bold" />
                </div>
                <div>
                  <label className="block font-black uppercase mb-1">Tanggal Selesai</label>
                  <input type="date" required value={eventForm.end_date} onChange={(e) => setEventForm((f) => ({ ...f, end_date: e.target.value }))} className="w-full h-10 px-3 rounded-lg border-2 border-black font-bold" />
                </div>
              </div>
              <div>
                <label className="block font-black uppercase mb-1">Keterangan</label>
                <textarea rows={2} value={eventForm.notes} onChange={(e) => setEventForm((f) => ({ ...f, notes: e.target.value }))} className="w-full p-2.5 rounded-lg border-2 border-black font-bold" />
              </div>
              <label className="flex items-center gap-2 font-bold cursor-pointer">
                <input type="checkbox" checked={eventForm.is_active} onChange={(e) => setEventForm((f) => ({ ...f, is_active: e.target.checked }))} className="w-4 h-4 accent-[#7C3AED]" />
                Status Aktif
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEventModal({ open: false, mode: 'add', item: null })} className="px-4 py-2 rounded-lg bg-white border-2 border-black font-black">Batal</button>
                <button type="submit" disabled={submitting} className="px-4 py-2 rounded-lg bg-[#7C3AED] text-white border-2 border-black shadow-[2px_2px_0px_#000000] font-black">Simpan</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: DETAIL TANGGAL */}
      {dateDetailModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <div className="bg-white w-full max-w-md border-2 border-black rounded-xl shadow-[6px_6px_0px_#000000] overflow-hidden">
            <div className="p-4 border-b-2 border-black bg-[#7C3AED] text-white flex items-center justify-between">
              <h4 className="font-black text-sm">Detail Tanggal Kalender</h4>
              <button type="button" onClick={() => setDateDetailModal({ open: false, loading: false, data: null })}><X size={16} /></button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              {dateDetailModal.loading || !dateDetailModal.data ? (
                <div className="py-8 text-center font-bold text-gray-500"><Loader2 className="animate-spin inline mr-1.5" size={16} /> Memuat...</div>
              ) : (
                <>
                  <div className="flex items-center justify-between border-b-2 border-black/15 pb-3">
                    <div>
                      <div className="text-sm font-black text-black capitalize">{dateDetailModal.data.formatted_date}</div>
                      <div className="font-mono text-gray-500 font-bold">{dateDetailModal.data.date}</div>
                    </div>
                    <span className={`px-2.5 py-1 rounded-lg border-2 border-black font-black ${dateDetailModal.data.is_holiday ? 'bg-rose-200 text-rose-900' : 'bg-emerald-200 text-emerald-900'}`}>
                      {dateDetailModal.data.operational_status}
                    </span>
                  </div>

                  <div>
                    <div className="font-black uppercase text-gray-500 mb-1">Informasi Hari Libur</div>
                    {!dateDetailModal.data.is_holiday ? (
                      <p className="font-bold text-gray-500">Tidak ada hari libur pada tanggal ini.</p>
                    ) : (
                      <ul className="space-y-1">
                        {dateDetailModal.data.is_weekly_holiday && (
                          <li className="p-2 rounded bg-gray-100 border border-black font-bold">{dateDetailModal.data.weekly_holiday_name}</li>
                        )}
                        {dateDetailModal.data.special_holidays?.map((sp) => (
                          <li key={sp.id} className="p-2 rounded bg-rose-100 border border-black">
                            <div className="font-black">{sp.name}</div>
                            <div className="text-[11px] font-bold text-rose-800">{sp.type}</div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div>
                    <div className="font-black uppercase text-gray-500 mb-1">Kegiatan Akademik</div>
                    {(dateDetailModal.data.academic_events || []).length === 0 ? (
                      <p className="font-bold text-gray-500">Tidak ada agenda kegiatan akademik.</p>
                    ) : (
                      <ul className="space-y-1">
                        {dateDetailModal.data.academic_events.map((ev) => (
                          <li key={ev.id} className="p-2 rounded bg-purple-100 border border-black">
                            <div className="font-black text-[#6D28D9]">{ev.name}</div>
                            <div className="text-[11px] font-bold">{ev.type}</div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={confirmState.open}
        onClose={() => setConfirmState((s) => ({ ...s, open: false }))}
        onConfirm={async () => {
          await confirmState.onConfirm?.();
          setConfirmState((s) => ({ ...s, open: false }));
        }}
        title={confirmState.title}
        message={confirmState.message}
        confirmText="Ya, Hapus"
        cancelText="Batal"
        type="danger"
      />
    </div>
  );
}
