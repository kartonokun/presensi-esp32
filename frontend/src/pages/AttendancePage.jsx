import React, { useState, useEffect, useMemo } from 'react';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import {
  Filter, Download, ArrowUpRight, ArrowDownLeft, Calendar, Camera, X,
  ArrowUpDown, FileText, FileSpreadsheet, CalendarDays, CalendarRange, ClipboardList,
  Edit3, Clock, CheckCircle2
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import api from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import Skeleton from '../components/Skeleton';

const EDIT_STATUS_OPTIONS_IN = [
  { value: 'present', label: 'Hadir' },
  { value: 'sick', label: 'Sakit' },
  { value: 'excused', label: 'Izin' },
  { value: 'absent', label: 'Alpa' },
  { value: 'late', label: 'Terlambat' },
  { value: 'remote_learning', label: 'Pembelajaran Jarak Jauh (PJJ)' },
];

const EDIT_STATUS_OPTIONS_OUT = [
  { value: 'present', label: 'Hadir' },
  { value: 'early_leave', label: 'Pulang Cepat' },
  { value: 'remote_learning', label: 'Pembelajaran Jarak Jauh (PJJ)' },
  { value: 'policy_exempt', label: 'Presensi Digital Tidak Dilakukan (Kebijakan Sekolah)' },
];

const currentHM = () => {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
};

const STATUS_LABELS = {
  present: 'HADIR',
  late: 'TERLAMBAT',
  sick: 'SAKIT',
  excused: 'IZIN',
  early_leave: 'PULANG CEPAT',
  school_duty: 'TUGAS SEKOLAH',
  remote_learning: 'PJJ',
  policy_exempt: 'KEBIJAKAN SEKOLAH',
  absent: 'ALPA',
};
const STATUS_BADGES = {
  present: 'nb-badge-green',
  late: 'nb-badge-yellow',
  sick: 'nb-badge-yellow',
  excused: 'nb-badge-cyan',
  early_leave: 'nb-badge-violet',
  school_duty: 'nb-badge-blue',
  remote_learning: 'nb-badge-violet',
  policy_exempt: 'nb-badge-cyan',
  absent: 'nb-badge-rose',
};

const RECAP_BADGE_MAP = {
  HADIR: 'bg-green-200 border-green-800 text-green-900',
  TERLAMBAT: 'bg-yellow-200 border-yellow-800 text-yellow-900',
  SAKIT: 'bg-orange-200 border-orange-800 text-orange-900',
  IZIN: 'bg-cyan-200 border-cyan-800 text-cyan-900',
  'PULANG CEPAT': 'bg-purple-200 border-purple-800 text-purple-900',
  'TUGAS SEKOLAH': 'bg-blue-200 border-blue-800 text-blue-900',
  PJJ: 'bg-indigo-200 border-indigo-800 text-indigo-900',
  ALPA: 'bg-rose-200 border-rose-800 text-rose-900',
  LIBUR: 'bg-gray-200 border-gray-600 text-gray-700',
  '-': 'bg-white border-gray-300 text-gray-400',
};

const currentMonthStr = () => new Date().toISOString().slice(0, 7);

const getWeekBounds = () => {
  const now = new Date();
  const day = now.getDay(); // 0 = Sun .. 6 = Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(now);
  mon.setDate(now.getDate() + diffToMon);
  const sun = new Date(mon);
  sun.setDate(mon.getDate() + 6);
  const fmt = (d) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${dd}`;
  };
  return { start: fmt(mon), end: fmt(sun) };
};

const formatDMY = (dateStr) => {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}/.test(dateStr)) return dateStr || '-';
  const [y, m, d] = dateStr.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
};

const filterClassesByGrade = (classOptions, grade) => {
  if (grade === 'all') return classOptions;
  const g = grade.toUpperCase();
  return classOptions.filter((cls) => {
    const upper = String(cls).toUpperCase().trim();
    if (g === 'LULUS') return upper === 'LULUS';
    return upper === g || upper.startsWith(`${g}-`) || upper.startsWith(`${g} `) || upper.startsWith(`${g}/`);
  });
};

const RECAP_SORT_OPTIONS = [
  { value: 'name_asc', label: 'Nama: A → Z' },
  { value: 'name_desc', label: 'Nama: Z → A' },
  { value: 'class_asc', label: 'Kelas: A → Z' },
  { value: 'class_desc', label: 'Kelas: Z → A' },
  { value: 'rate_desc', label: 'Kehadiran: Tertinggi' },
  { value: 'rate_asc', label: 'Kehadiran: Terendah' },
  { value: 'hadir_desc', label: 'Hadir: Terbanyak' },
  { value: 'terlambat_desc', label: 'Terlambat: Terbanyak' },
  { value: 'sakit_desc', label: 'Sakit: Terbanyak' },
  { value: 'izin_desc', label: 'Izin: Terbanyak' },
  { value: 'alpa_desc', label: 'Alpa: Terbanyak' },
];

function SortHeader({ label, ascKey, descKey, currentSort, onSort, className = '' }) {
  const isAsc = currentSort === ascKey;
  const isDesc = currentSort === descKey;
  const indicator = isAsc ? '↑' : isDesc ? '↓' : '↕';
  return (
    <th
      onClick={() => onSort(isAsc ? descKey : ascKey)}
      className={`cursor-pointer select-none hover:underline whitespace-nowrap ${className}`}
      title={`Klik untuk urutkan ${label}`}
    >
      <span className="inline-flex items-center gap-1">
        <span>{label}</span>
        <span className={`text-[10px] ${isAsc || isDesc ? 'opacity-100 text-[#facc15]' : 'opacity-45'}`}>
          {indicator}
        </span>
      </span>
    </th>
  );
}

export default function AttendancePage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [activeTab, setActiveTab] = useState('daily'); // 'daily' | 'weekly' | 'monthly'

  // Daily log state
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [dailyGrade, setDailyGrade] = useState('all');
  const [dailyClass, setDailyClass] = useState('all');
  const [dailySort, setDailySort] = useState('newest');
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1 });
  const [photoModal, setPhotoModal] = useState({ isOpen: false, url: '', title: '' });
  const [editModal, setEditModal] = useState({
    isOpen: false,
    submitting: false,
    row: null,
    attendance_type: 'in',
    status: 'present',
    actual_time: currentHM(),
    officer_name: '',
    notes: '',
  });

  // Weekly & Monthly recap state
  const initialWeek = useMemo(() => getWeekBounds(), []);
  const [recapSearch, setRecapSearch] = useState('');
  const [recapGrade, setRecapGrade] = useState('all');
  const [recapClass, setRecapClass] = useState('all');
  const [classOptions, setClassOptions] = useState([]);
  const [recapSort, setRecapSort] = useState('name_asc');
  const [weekStart, setWeekStart] = useState(initialWeek.start);
  const [weekEnd, setWeekEnd] = useState(initialWeek.end);
  const [monthValue, setMonthValue] = useState(currentMonthStr);
  const [weeklyData, setWeeklyData] = useState({ start_date: '', end_date: '', classes: [], days: [], records: [] });
  const [monthlyData, setMonthlyData] = useState({ month: '', start_date: '', end_date: '', classes: [], days: [], records: [] });
  const [recapLoading, setRecapLoading] = useState(false);

  const filteredClassOptions = useMemo(
    () => filterClassesByGrade(classOptions, recapGrade),
    [classOptions, recapGrade]
  );

  const filteredDailyClassOptions = useMemo(
    () => filterClassesByGrade(classOptions, dailyGrade),
    [classOptions, dailyGrade]
  );

  const openEditModal = (row, defaultType = 'in') => {
    const type = defaultType === 'out' ? 'out' : 'in';
    const opts = type === 'in' ? EDIT_STATUS_OPTIONS_IN : EDIT_STATUS_OPTIONS_OUT;
    const rawStatus = type === 'in' ? row.check_in_status : row.check_out_status;
    const initialStatus = opts.some(o => o.value === rawStatus) ? rawStatus : opts[0].value;
    const rawTime = type === 'in' ? row.check_in_time : row.check_out_time;
    const initialTime = rawTime ? String(rawTime).slice(0, 5) : currentHM();
    setEditModal({
      isOpen: true,
      submitting: false,
      row,
      attendance_type: type,
      status: initialStatus,
      actual_time: initialTime,
      officer_name: user?.name || '',
      notes: '',
    });
  };

  const handleEditTypeChange = (nextType) => {
    setEditModal(prev => {
      if (!prev.row) return { ...prev, attendance_type: nextType };
      const opts = nextType === 'in' ? EDIT_STATUS_OPTIONS_IN : EDIT_STATUS_OPTIONS_OUT;
      const rawStatus = nextType === 'in' ? prev.row.check_in_status : prev.row.check_out_status;
      const nextStatus = opts.some(o => o.value === rawStatus) ? rawStatus : opts[0].value;
      const rawTime = nextType === 'in' ? prev.row.check_in_time : prev.row.check_out_time;
      const nextTime = rawTime ? String(rawTime).slice(0, 5) : currentHM();
      return {
        ...prev,
        attendance_type: nextType,
        status: nextStatus,
        actual_time: nextTime,
      };
    });
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editModal.row) return;
    setEditModal(prev => ({ ...prev, submitting: true }));
    try {
      const res = await api.post('/manual-attendance/correct', {
        student_id: editModal.row.student_id,
        date: editModal.row.date,
        attendance_type: editModal.attendance_type,
        status: editModal.status,
        actual_time: editModal.actual_time,
        officer_name: editModal.officer_name,
        notes: editModal.notes,
      });
      addToast({
        type: 'success',
        title: 'Presensi Diperbarui',
        message: res.data?.message || 'Data presensi berhasil diperbarui.',
      });
      setEditModal(prev => ({ ...prev, isOpen: false, submitting: false }));
      fetchData(pagination.current_page);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Gagal Menyimpan',
        message: err.response?.data?.message || 'Gagal memperbarui data presensi.',
      });
      setEditModal(prev => ({ ...prev, submitting: false }));
    }
  };

  const fetchData = (page = 1) => {
    setLoading(true);
    api.get('/attendance', {
      params: { search, date: dateFilter, type: typeFilter, grade: dailyGrade, class_name: dailyClass, sort: dailySort, page },
    })
      .then(res => {
        setRecords(res.data.data ?? []);
        setPagination({ current_page: res.data.current_page ?? 1, last_page: res.data.last_page ?? 1 });
        if (Array.isArray(res.data.classes)) setClassOptions(res.data.classes);
      })
      .catch(() => { setRecords([]); setPagination({ current_page: 1, last_page: 1 }); })
      .finally(() => setLoading(false));
  };

  const fetchWeeklyRecap = () => {
    setRecapLoading(true);
    api.get('/attendance/recap/weekly', {
      params: { start_date: weekStart, end_date: weekEnd, search: recapSearch, grade: recapGrade, class_name: recapClass, sort: recapSort },
    })
      .then(res => {
        setWeeklyData(res.data);
        if (Array.isArray(res.data.classes)) setClassOptions(res.data.classes);
      })
      .catch(() => setWeeklyData({ start_date: weekStart, end_date: weekEnd, classes: [], days: [], records: [] }))
      .finally(() => setRecapLoading(false));
  };

  const fetchMonthlyRecap = () => {
    setRecapLoading(true);
    api.get('/attendance/recap/monthly', {
      params: { month: monthValue, search: recapSearch, grade: recapGrade, class_name: recapClass, sort: recapSort },
    })
      .then(res => {
        setMonthlyData(res.data);
        if (Array.isArray(res.data.classes)) setClassOptions(res.data.classes);
      })
      .catch(() => setMonthlyData({ month: monthValue, start_date: '', end_date: '', classes: [], days: [], records: [] }))
      .finally(() => setRecapLoading(false));
  };

  useEffect(() => {
    if (activeTab === 'daily') fetchData(1);
  }, [activeTab, dateFilter, typeFilter, dailyGrade, dailyClass, dailySort]);

  useEffect(() => {
    if (activeTab === 'weekly') fetchWeeklyRecap();
    if (activeTab === 'monthly') fetchMonthlyRecap();
  }, [activeTab, weekStart, weekEnd, monthValue, recapGrade, recapClass, recapSort]);

  const handleSearch = (e) => {
    e.preventDefault();
    if (activeTab === 'daily') fetchData(1);
    else if (activeTab === 'weekly') fetchWeeklyRecap();
    else fetchMonthlyRecap();
  };

  // Helper: Download CSV / XLSX from backend with auth token
  const downloadFromBackend = async (endpoint, params, filename, mimeType) => {
    try {
      const res = await api.get(endpoint, { params, responseType: 'blob' });
      const blob = new Blob([res.data], { type: mimeType });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      addToast({ type: 'error', title: 'Gagal Export', message: 'Gagal mengunduh berkas laporan.' });
    }
  };

  // Export Daily (PDF / CSV / Excel)
  const handleExportDaily = async (fmt) => {
    if (fmt === 'csv' || fmt === 'xlsx') {
      const mime = fmt === 'xlsx'
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'text/csv;charset=utf-8;';
      await downloadFromBackend(
        '/attendance/export',
        { search, date: dateFilter, type: typeFilter, grade: dailyGrade, class_name: dailyClass, sort: dailySort, format: fmt },
        `log_kehadiran.${fmt}`,
        mime
      );
      return;
    }

    // PDF via jsPDF
    try {
      const res = await api.get('/attendance', {
        params: { search, date: dateFilter, type: typeFilter, grade: dailyGrade, class_name: dailyClass, sort: dailySort, page: 1 },
      });
      const rows = res.data.data ?? records;
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      doc.setFontSize(14);
      doc.text('Laporan Log Kehadiran Harian', 14, 14);
      doc.setFontSize(9);
      doc.text(`Tanggal filter: ${dateFilter || 'Semua'} | Dicetak: ${new Date().toLocaleString('id-ID')}`, 14, 20);

      autoTable(doc, {
        startY: 25,
        head: [['No', 'Tanggal', 'Nama Murid', 'NISN', 'Kelas', 'Presensi Masuk', 'Status Masuk', 'Presensi Pulang', 'Status Pulang', 'Perangkat']],
        body: rows.map((r, i) => [
          i + 1,
          r.date_formatted ?? '-',
          r.student?.name ?? '-',
          r.student?.nisn ?? '-',
          r.student?.class_name ?? '-',
          r.check_in_time ? `${r.check_in_time} WIB` : '-',
          r.check_in_status ? (STATUS_LABELS[r.check_in_status] ?? r.check_in_status) : '-',
          r.check_out_time ? `${r.check_out_time} WIB` : '-',
          r.check_out_status ? (STATUS_LABELS[r.check_out_status] ?? r.check_out_status) : '-',
          r.device_label ?? '-',
        ]),
        styles: { fontSize: 7.5 },
        headStyles: { fillColor: [109, 40, 217] },
      });
      doc.save('log_kehadiran.pdf');
    } catch {
      addToast({ type: 'error', title: 'Gagal Export PDF', message: 'Gagal membuat dokumen PDF.' });
    }
  };

  // Export Weekly (PDF / CSV / Excel)
  const handleExportWeekly = async (fmt) => {
    if (fmt === 'csv' || fmt === 'xlsx') {
      const mime = fmt === 'xlsx'
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'text/csv;charset=utf-8;';
      await downloadFromBackend(
        '/attendance/recap/weekly/export',
        { start_date: weekStart, end_date: weekEnd, search: recapSearch, grade: recapGrade, class_name: recapClass, sort: recapSort, format: fmt },
        `rekap_mingguan_${weeklyData.start_date || weekStart}_${weeklyData.end_date || weekEnd}.${fmt}`,
        mime
      );
      return;
    }

    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    doc.setFontSize(14);
    doc.text('Rekapitulasi Presensi Mingguan', 14, 14);
    doc.setFontSize(9);
    doc.text(`Periode: ${formatDMY(weeklyData.start_date || weekStart)} s/d ${formatDMY(weeklyData.end_date || weekEnd)} (Sabtu & Minggu = LIBUR)`, 14, 20);

    const head = [
      'No', 'Nama Murid', 'Kelas',
      ...weeklyData.days.map(d => `${d.day_short}\n${formatDMY(d.date)}${d.is_weekend ? '\n(Libur)' : ''}`),
      'Hadir', 'Terlambat', 'Sakit', 'Izin', 'Alpa', 'Libur', 'Kehadiran',
    ];
    const body = weeklyData.records.map((rec, i) => [
      i + 1,
      rec.name,
      rec.class_name,
      ...weeklyData.days.map(d => rec.daily?.[d.date] ?? '-'),
      rec.summary.hadir,
      rec.summary.terlambat,
      rec.summary.sakit,
      rec.summary.izin,
      rec.summary.alpa,
      rec.summary.libur,
      `${rec.attendance_rate}%`,
    ]);

    autoTable(doc, {
      startY: 25,
      head: [head],
      body,
      styles: { fontSize: 7.5, cellPadding: 1.5 },
      headStyles: { fillColor: [109, 40, 217] },
    });
    doc.save(`rekap_mingguan_${weeklyData.start_date || weekStart}.pdf`);
  };

  // Export Monthly (PDF / CSV / Excel)
  const handleExportMonthly = async (fmt) => {
    if (fmt === 'csv' || fmt === 'xlsx') {
      const mime = fmt === 'xlsx'
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'text/csv;charset=utf-8;';
      await downloadFromBackend(
        '/attendance/recap/monthly/export',
        { month: monthValue, search: recapSearch, grade: recapGrade, class_name: recapClass, sort: recapSort, format: fmt },
        `rekap_bulanan_${monthValue}.${fmt}`,
        mime
      );
      return;
    }

    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    doc.setFontSize(14);
    doc.text('Rekapitulasi Presensi Bulanan', 14, 14);
    doc.setFontSize(9);
    doc.text(`Periode: ${formatDMY(monthlyData.start_date)} s/d ${formatDMY(monthlyData.end_date)} (Sabtu & Minggu otomatis terdata LIBUR)`, 14, 20);

    autoTable(doc, {
      startY: 25,
      head: [['No', 'Nama Murid', 'NISN', 'Kelas', 'Hari Efektif', 'Hadir', 'Terlambat', 'Sakit', 'Izin', 'Alpa', 'Libur', 'Kehadiran']],
      body: monthlyData.records.map((rec, i) => [
        i + 1,
        rec.name,
        rec.nisn,
        rec.class_name,
        rec.summary.hari_kerja,
        rec.summary.hadir,
        rec.summary.terlambat,
        rec.summary.sakit,
        rec.summary.izin,
        rec.summary.alpa,
        rec.summary.libur,
        `${rec.attendance_rate}%`,
      ]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [109, 40, 217] },
    });
    doc.save(`rekap_bulanan_${monthValue}.pdf`);
  };

  return (
    <div className="space-y-6">
      {/* Page Header + Tab Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-[#0d0d0d] tracking-tight">Data Presensi</h2>
          <p className="text-sm font-semibold text-gray-500 mt-0.5">
            Log kehadiran harian, rekapitulasi mingguan, dan rekapitulasi bulanan
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { key: 'daily', label: 'Log Harian', icon: ClipboardList },
            { key: 'weekly', label: 'Rekap Mingguan', icon: CalendarRange },
            { key: 'monthly', label: 'Rekap Bulanan', icon: CalendarDays },
          ].map(tab => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`nb-btn nb-btn-sm font-black ${
                activeTab === tab.key ? 'nb-btn-primary' : 'nb-btn-white'
              }`}
            >
              <tab.icon size={14} /> {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Filter Card */}
      <div className="nb-card p-5 sm:p-6">
        <div className="text-xs font-black text-[#0d0d0d] uppercase tracking-wider mb-4">🔍 Filter &amp; Pencarian</div>
        {activeTab === 'daily' ? (
          <form onSubmit={handleSearch} className="flex gap-3 flex-wrap items-end">
            <div className="flex-1 min-w-[220px]">
              <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-2">Cari Murid</label>
              <input
                className="nb-input h-[42px] w-full"
                placeholder="Nama atau NISN..."
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
            <div className="w-[165px]">
              <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-2">Tanggal</label>
              <input
                type="date"
                className="nb-input h-[42px] w-full"
                value={dateFilter}
                onChange={e => setDateFilter(e.target.value)}
              />
            </div>
            <div className="w-[140px]">
              <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-2">Jenis</label>
              <select className="nb-input h-[42px] cursor-pointer w-full" value={typeFilter} onChange={e => setTypeFilter(e.target.value)}>
                <option value="">Semua</option>
                <option value="in">Masuk</option>
                <option value="out">Pulang</option>
              </select>
            </div>
            <div className="w-[165px]">
              <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-2">Tingkat</label>
              <select
                className="nb-input h-[42px] cursor-pointer w-full"
                value={dailyGrade}
                onChange={e => { setDailyGrade(e.target.value); setDailyClass('all'); }}
              >
                <option value="all">Semua Tingkat</option>
                <option value="X">Kelas X</option>
                <option value="XI">Kelas XI</option>
                <option value="XII">Kelas XII</option>
                <option value="LULUS">LULUS</option>
              </select>
            </div>
            <div className="w-[165px]">
              <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-2">Pilih Kelas</label>
              <select
                className="nb-input h-[42px] cursor-pointer w-full"
                value={dailyClass}
                onChange={e => setDailyClass(e.target.value)}
              >
                <option value="all">Semua Kelas</option>
                {filteredDailyClassOptions.map(cls => (
                  <option key={cls} value={cls}>{cls}</option>
                ))}
              </select>
            </div>
            <button type="submit" className="nb-btn nb-btn-primary nb-btn-sm h-[42px]">
              <Filter size={14} /> Filter
            </button>
          </form>
        ) : (
          <form onSubmit={handleSearch} className="flex gap-3 flex-wrap items-end">
            <div className="flex-1 min-w-[180px]">
              <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-2">Cari Murid</label>
              <input
                className="nb-input h-[42px] w-full"
                placeholder="Nama, NISN, atau kelas..."
                value={recapSearch}
                onChange={e => setRecapSearch(e.target.value)}
              />
            </div>
            {activeTab === 'weekly' ? (
              <>
                <div className="w-[165px]">
                  <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-2">Tanggal Mulai Rekap</label>
                  <input
                    type="date"
                    className="nb-input h-[42px] w-full"
                    value={weekStart}
                    onChange={e => setWeekStart(e.target.value)}
                  />
                </div>
                <div className="w-[165px]">
                  <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-2">Tanggal Selesai Rekap</label>
                  <input
                    type="date"
                    className="nb-input h-[42px] w-full"
                    value={weekEnd}
                    onChange={e => setWeekEnd(e.target.value)}
                  />
                </div>
              </>
            ) : (
              <div className="w-[175px]">
                <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-2">Pilih Bulan</label>
                <input
                  type="month"
                  className="nb-input h-[42px] w-full"
                  value={monthValue}
                  onChange={e => setMonthValue(e.target.value)}
                />
              </div>
            )}
            <div className="w-[165px]">
              <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-2">Tingkat</label>
              <select
                className="nb-input h-[42px] cursor-pointer w-full"
                value={recapGrade}
                onChange={e => { setRecapGrade(e.target.value); setRecapClass('all'); }}
              >
                <option value="all">Semua Tingkat</option>
                <option value="X">Kelas X</option>
                <option value="XI">Kelas XI</option>
                <option value="XII">Kelas XII</option>
                <option value="LULUS">LULUS</option>
              </select>
            </div>
            <div className="w-[165px]">
              <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-2">Pilih Kelas</label>
              <select
                className="nb-input h-[42px] cursor-pointer w-full"
                value={recapClass}
                onChange={e => setRecapClass(e.target.value)}
              >
                <option value="all">Semua Kelas</option>
                {filteredClassOptions.map(cls => (
                  <option key={cls} value={cls}>{cls}</option>
                ))}
              </select>
            </div>
            <button type="submit" className="nb-btn nb-btn-primary nb-btn-sm h-[42px]">
              <Filter size={14} /> Tampilkan
            </button>
          </form>
        )}
      </div>

      {/* TAB 1: LOG KEHADIRAN HARIAN */}
      {activeTab === 'daily' && (
        <div className="nb-card overflow-hidden">
          <div className="px-6 py-4 border-b-[2.5px] border-black flex flex-col lg:flex-row lg:justify-between lg:items-center gap-3 bg-[#faf6ef]">
            <div>
              <div className="text-base font-extrabold text-[#0d0d0d]">Log Kehadiran Harian</div>
              <div className="text-xs font-bold text-gray-500">{records.length} record ditemukan</div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Filter A-Z / Z-A */}
              <div className="flex items-center gap-1.5">
                <ArrowUpDown size={14} className="text-[#0d0d0d]" />
                <select
                  value={dailySort}
                  onChange={e => setDailySort(e.target.value)}
                  className="h-9 px-3 border-2 border-black rounded-lg text-xs font-bold bg-white shadow-[2px_2px_0_#0d0d0d] cursor-pointer"
                  aria-label="Urutkan Log Kehadiran"
                >
                  <option value="newest">Waktu: Terbaru</option>
                  <option value="oldest">Waktu: Terlama</option>
                  <option value="name_asc">Nama: A → Z</option>
                  <option value="name_desc">Nama: Z → A</option>
                  <option value="class_asc">Kelas: A → Z</option>
                  <option value="class_desc">Kelas: Z → A</option>
                </select>
              </div>

              {/* 3 Opsi Unduhan: PDF, CSV, Excel */}
              <button type="button" onClick={() => handleExportDaily('pdf')} className="nb-btn nb-btn-rose nb-btn-xs">
                <FileText size={13} /> PDF
              </button>
              <button type="button" onClick={() => handleExportDaily('csv')} className="nb-btn nb-btn-white nb-btn-xs">
                <Download size={13} /> CSV
              </button>
              <button type="button" onClick={() => handleExportDaily('xlsx')} className="nb-btn nb-btn-yellow nb-btn-xs">
                <FileSpreadsheet size={13} /> Excel
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="nb-table">
              <thead>
                <tr>
                  <th className="w-12 text-center">#</th>
                  <SortHeader label="Tanggal" ascKey="oldest" descKey="newest" currentSort={dailySort} onSort={setDailySort} />
                  <SortHeader label="Nama Murid" ascKey="name_asc" descKey="name_desc" currentSort={dailySort} onSort={setDailySort} />
                  <SortHeader label="Kelas" ascKey="class_asc" descKey="class_desc" currentSort={dailySort} onSort={setDailySort} />
                  <SortHeader label="Presensi Masuk" ascKey="status_asc" descKey="status_desc" currentSort={dailySort} onSort={setDailySort} />
                  <th className="text-center">Foto Masuk</th>
                  <th>Presensi Pulang</th>
                  <th className="text-center">Foto Pulang</th>
                  <SortHeader label="Perangkat" ascKey="device_asc" descKey="device_desc" currentSort={dailySort} onSort={setDailySort} />
                  <th className="text-center sticky right-0 z-10 bg-[#0d0d0d] border-l border-white/15">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <Skeleton.Table cols={10} rows={6} />
                ) : records.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="p-0">
                      <div className="flex flex-col items-center text-center justify-center min-h-[260px] p-8">
                        <div className="w-16 h-16 bg-[#6d28d9] border-[3px] border-black shadow-[4px_4px_0_#000] rounded-2xl flex items-center justify-center mb-4">
                          <Calendar size={30} className="text-white" />
                        </div>
                        <h3 className="text-lg font-black text-[#0d0d0d] mb-1">Belum Ada Log Presensi</h3>
                        <p className="text-gray-500 font-bold text-sm max-w-sm">
                          Belum ada riwayat pemindaian RFID pada tanggal atau filter pencarian yang Anda pilih.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : records.map((r, i) => (
                  <tr key={r.id}>
                    <td className="font-mono font-bold text-gray-400 text-xs text-center">{(pagination.current_page - 1) * 50 + i + 1}</td>
                    <td className="font-mono font-bold text-xs text-gray-600 whitespace-nowrap">{r.date_formatted ?? '-'}</td>
                    <td>
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-md bg-[#6d28d9] border-[2px] border-black flex items-center justify-center text-[10px] font-black text-white shadow-[2px_2px_0_#000] flex-shrink-0">
                          {r.student?.name?.charAt(0).toUpperCase() ?? '?'}
                        </div>
                        <span className="font-extrabold text-[#0d0d0d] text-sm whitespace-nowrap">{r.student?.name ?? '-'}</span>
                      </div>
                    </td>
                    <td><span className="nb-badge nb-badge-violet text-[10px] whitespace-nowrap">{r.student?.class_name ?? '-'}</span></td>
                    <td className="whitespace-nowrap">
                      {r.check_in_status ? (
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-xs text-[#0d0d0d]">{r.check_in_time ?? '-'}</span>
                          <span className={`nb-badge text-[10px] ${STATUS_BADGES[r.check_in_status] || 'nb-badge-green'}`}>
                            {STATUS_LABELS[r.check_in_status] || r.check_in_status}
                          </span>
                        </div>
                      ) : (
                        <span className="text-gray-300 font-bold text-xs">-</span>
                      )}
                    </td>
                    <td className="text-center">
                      {r.check_in_photo_url ? (
                        <button
                          onClick={() => setPhotoModal({ isOpen: true, url: r.check_in_photo_url, title: `Foto Masuk — ${r.student?.name}` })}
                          className="w-8 h-8 mx-auto rounded border-2 border-black bg-white hover:bg-[#ffed4a] hover:-translate-y-0.5 hover:shadow-[2px_2px_0_#0d0d0d] transition-all flex items-center justify-center text-black"
                          title="Lihat Foto Masuk"
                        >
                          <Camera size={14} />
                        </button>
                      ) : (
                        <span className="text-gray-300 font-bold text-xs">-</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap">
                      {r.check_out_status ? (
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-xs text-[#0d0d0d]">{r.check_out_time ?? '-'}</span>
                          <span className={`nb-badge text-[10px] ${STATUS_BADGES[r.check_out_status] || 'nb-badge-blue'}`}>
                            {STATUS_LABELS[r.check_out_status] || r.check_out_status}
                          </span>
                        </div>
                      ) : (
                        <span className="text-gray-300 font-bold text-xs">-</span>
                      )}
                    </td>
                    <td className="text-center">
                      {r.check_out_photo_url ? (
                        <button
                          onClick={() => setPhotoModal({ isOpen: true, url: r.check_out_photo_url, title: `Foto Pulang — ${r.student?.name}` })}
                          className="w-8 h-8 mx-auto rounded border-2 border-black bg-white hover:bg-[#ffed4a] hover:-translate-y-0.5 hover:shadow-[2px_2px_0_#0d0d0d] transition-all flex items-center justify-center text-black"
                          title="Lihat Foto Pulang"
                        >
                          <Camera size={14} />
                        </button>
                      ) : (
                        <span className="text-gray-300 font-bold text-xs">-</span>
                      )}
                    </td>
                    <td className="font-bold text-xs text-gray-700 whitespace-nowrap">{r.device_label ?? '-'}</td>
                    <td className="text-center sticky right-0 z-10 bg-white border-l-2 border-black/15">
                      <button
                        type="button"
                        onClick={() => openEditModal(r, 'in')}
                        className="nb-btn nb-btn-white !h-8 !px-2.5 text-[11px] font-black whitespace-nowrap"
                        title="Edit Presensi Masuk / Pulang"
                      >
                        <Edit3 size={12} /> Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="p-4 border-t-[2.5px] border-black flex justify-between items-center bg-white">
            <button
              disabled={pagination.current_page <= 1}
              onClick={() => fetchData(pagination.current_page - 1)}
              className="nb-btn nb-btn-white nb-btn-sm disabled:opacity-50"
            >Sebelumnya</button>
            <span className="font-black text-sm">Halaman {pagination.current_page} dari {pagination.last_page}</span>
            <button
              disabled={pagination.current_page >= pagination.last_page}
              onClick={() => fetchData(pagination.current_page + 1)}
              className="nb-btn nb-btn-white nb-btn-sm disabled:opacity-50"
            >Selanjutnya</button>
          </div>
        </div>
      )}

      {/* TAB 2: REKAPITULASI PRESENSI MINGGUAN */}
      {activeTab === 'weekly' && (
        <div className="nb-card overflow-hidden">
          <div className="px-6 py-4 border-b-[2.5px] border-black flex flex-col lg:flex-row lg:justify-between lg:items-center gap-3 bg-[#faf6ef]">
            <div>
              <div className="text-base font-extrabold text-[#0d0d0d]">Rekapitulasi Presensi Mingguan</div>
              <div className="text-xs font-bold text-gray-500 mt-0.5">
                Periode: <span className="text-[#0d0d0d]">{formatDMY(weeklyData.start_date || weekStart)}</span> s/d <span className="text-[#0d0d0d]">{formatDMY(weeklyData.end_date || weekEnd)}</span> · Sabtu &amp; Minggu otomatis terdata <span className="text-black underline">LIBUR</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1.5">
                <ArrowUpDown size={14} className="text-[#0d0d0d]" />
                <select
                  value={recapSort}
                  onChange={e => setRecapSort(e.target.value)}
                  className="h-9 px-3 border-2 border-black rounded-lg text-xs font-bold bg-white shadow-[2px_2px_0_#0d0d0d] cursor-pointer"
                  aria-label="Urutkan Rekap Mingguan"
                >
                  {RECAP_SORT_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
              <button type="button" onClick={() => handleExportWeekly('pdf')} className="nb-btn nb-btn-rose nb-btn-xs">
                <FileText size={13} /> PDF
              </button>
              <button type="button" onClick={() => handleExportWeekly('csv')} className="nb-btn nb-btn-white nb-btn-xs">
                <Download size={13} /> CSV
              </button>
              <button type="button" onClick={() => handleExportWeekly('xlsx')} className="nb-btn nb-btn-yellow nb-btn-xs">
                <FileSpreadsheet size={13} /> Excel
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="nb-table">
              <thead>
                <tr>
                  <th className="w-12 text-center">#</th>
                  <SortHeader label="Nama Murid" ascKey="name_asc" descKey="name_desc" currentSort={recapSort} onSort={setRecapSort} />
                  <SortHeader label="Kelas" ascKey="class_asc" descKey="class_desc" currentSort={recapSort} onSort={setRecapSort} />
                  {weeklyData.days.map(d => (
                    <th key={d.date} className={`text-center text-[11px] whitespace-nowrap ${d.is_weekend ? 'bg-gray-200 text-gray-700' : ''}`}>
                      <div>{d.day_short}</div>
                      <div className="text-[10px] opacity-80">{formatDMY(d.date)}</div>
                    </th>
                  ))}
                  <SortHeader label="Hadir" ascKey="hadir_asc" descKey="hadir_desc" currentSort={recapSort} onSort={setRecapSort} className="text-center" />
                  <SortHeader label="Terlambat" ascKey="terlambat_asc" descKey="terlambat_desc" currentSort={recapSort} onSort={setRecapSort} className="text-center" />
                  <SortHeader label="Sakit" ascKey="sakit_asc" descKey="sakit_desc" currentSort={recapSort} onSort={setRecapSort} className="text-center" />
                  <SortHeader label="Izin" ascKey="izin_asc" descKey="izin_desc" currentSort={recapSort} onSort={setRecapSort} className="text-center" />
                  <SortHeader label="Alpa" ascKey="alpa_asc" descKey="alpa_desc" currentSort={recapSort} onSort={setRecapSort} className="text-center" />
                  <SortHeader label="Libur" ascKey="libur_asc" descKey="libur_desc" currentSort={recapSort} onSort={setRecapSort} className="text-center" />
                  <SortHeader label="Kehadiran" ascKey="rate_asc" descKey="rate_desc" currentSort={recapSort} onSort={setRecapSort} className="text-center" />
                </tr>
              </thead>
              <tbody>
                {recapLoading ? (
                  <Skeleton.Table cols={10 + (weeklyData.days?.length || 7)} rows={6} />
                ) : weeklyData.records.length === 0 ? (
                  <tr>
                    <td colSpan={10 + (weeklyData.days?.length || 7)} className="p-10 text-center text-sm font-bold text-gray-400">
                      Tidak ada data murid ditemukan untuk periode ini.
                    </td>
                  </tr>
                ) : weeklyData.records.map((rec, i) => (
                  <tr key={rec.student_id}>
                    <td className="font-mono font-bold text-gray-400 text-xs text-center">{i + 1}</td>
                    <td className="font-extrabold text-sm text-[#0d0d0d]">{rec.name}</td>
                    <td><span className="nb-badge nb-badge-violet text-[10px]">{rec.class_name}</span></td>
                    {weeklyData.days.map(d => {
                      const val = rec.daily?.[d.date] ?? '-';
                      return (
                        <td key={d.date} className={`text-center ${d.is_weekend ? 'bg-gray-50' : ''}`}>
                          <span className={`inline-block px-1.5 py-0.5 rounded border text-[9px] font-black ${RECAP_BADGE_MAP[val] || ''}`}>
                            {val}
                          </span>
                        </td>
                      );
                    })}
                    <td className="text-center font-black text-green-700">{rec.summary.hadir}</td>
                    <td className="text-center font-black text-yellow-700">{rec.summary.terlambat}</td>
                    <td className="text-center font-black text-orange-700">{rec.summary.sakit}</td>
                    <td className="text-center font-black text-cyan-700">{rec.summary.izin}</td>
                    <td className="text-center font-black text-rose-700">{rec.summary.alpa}</td>
                    <td className="text-center font-black text-gray-600">{rec.summary.libur}</td>
                    <td className="text-center">
                      <span className={`nb-badge text-[10px] ${rec.attendance_rate >= 80 ? 'nb-badge-green' : rec.attendance_rate >= 60 ? 'nb-badge-yellow' : 'bg-rose-200 border-rose-700 text-rose-900'}`}>
                        {rec.attendance_rate}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: REKAPITULASI BULANAN */}
      {activeTab === 'monthly' && (
        <div className="nb-card overflow-hidden">
          <div className="px-6 py-4 border-b-[2.5px] border-black flex flex-col lg:flex-row lg:justify-between lg:items-center gap-3 bg-[#faf6ef]">
            <div>
              <div className="text-base font-extrabold text-[#0d0d0d]">Rekapitulasi Presensi Bulanan</div>
              <div className="text-xs font-bold text-gray-500 mt-0.5">
                Periode: <span className="text-[#0d0d0d]">{formatDMY(monthlyData.start_date)}</span> s/d <span className="text-[#0d0d0d]">{formatDMY(monthlyData.end_date)}</span> · Sabtu &amp; Minggu otomatis terdata <span className="text-black underline">LIBUR</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1.5">
                <ArrowUpDown size={14} className="text-[#0d0d0d]" />
                <select
                  value={recapSort}
                  onChange={e => setRecapSort(e.target.value)}
                  className="h-9 px-3 border-2 border-black rounded-lg text-xs font-bold bg-white shadow-[2px_2px_0_#0d0d0d] cursor-pointer"
                  aria-label="Urutkan Rekap Bulanan"
                >
                  {RECAP_SORT_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
              <button type="button" onClick={() => handleExportMonthly('pdf')} className="nb-btn nb-btn-rose nb-btn-xs">
                <FileText size={13} /> PDF
              </button>
              <button type="button" onClick={() => handleExportMonthly('csv')} className="nb-btn nb-btn-white nb-btn-xs">
                <Download size={13} /> CSV
              </button>
              <button type="button" onClick={() => handleExportMonthly('xlsx')} className="nb-btn nb-btn-yellow nb-btn-xs">
                <FileSpreadsheet size={13} /> Excel
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="nb-table">
              <thead>
                <tr>
                  <th className="w-12 text-center">#</th>
                  <SortHeader label="Nama Murid" ascKey="name_asc" descKey="name_desc" currentSort={recapSort} onSort={setRecapSort} />
                  <SortHeader label="NISN" ascKey="nisn_asc" descKey="nisn_desc" currentSort={recapSort} onSort={setRecapSort} />
                  <SortHeader label="Kelas" ascKey="class_asc" descKey="class_desc" currentSort={recapSort} onSort={setRecapSort} />
                  <SortHeader label="Hari Efektif" ascKey="work_asc" descKey="work_desc" currentSort={recapSort} onSort={setRecapSort} className="text-center" />
                  <SortHeader label="Hadir" ascKey="hadir_asc" descKey="hadir_desc" currentSort={recapSort} onSort={setRecapSort} className="text-center" />
                  <SortHeader label="Terlambat" ascKey="terlambat_asc" descKey="terlambat_desc" currentSort={recapSort} onSort={setRecapSort} className="text-center" />
                  <SortHeader label="Sakit" ascKey="sakit_asc" descKey="sakit_desc" currentSort={recapSort} onSort={setRecapSort} className="text-center" />
                  <SortHeader label="Izin" ascKey="izin_asc" descKey="izin_desc" currentSort={recapSort} onSort={setRecapSort} className="text-center" />
                  <SortHeader label="Alpa" ascKey="alpa_asc" descKey="alpa_desc" currentSort={recapSort} onSort={setRecapSort} className="text-center" />
                  <SortHeader label="Libur" ascKey="libur_asc" descKey="libur_desc" currentSort={recapSort} onSort={setRecapSort} className="text-center" />
                  <SortHeader label="Kehadiran" ascKey="rate_asc" descKey="rate_desc" currentSort={recapSort} onSort={setRecapSort} className="text-center" />
                </tr>
              </thead>
              <tbody>
                {recapLoading ? (
                  <Skeleton.Table cols={12} rows={6} />
                ) : monthlyData.records.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="p-10 text-center text-sm font-bold text-gray-400">
                      Tidak ada data murid ditemukan untuk bulan ini.
                    </td>
                  </tr>
                ) : monthlyData.records.map((rec, i) => (
                  <tr key={rec.student_id}>
                    <td className="font-mono font-bold text-gray-400 text-xs text-center">{i + 1}</td>
                    <td className="font-extrabold text-sm text-[#0d0d0d]">{rec.name}</td>
                    <td className="font-mono text-xs font-bold text-gray-600">{rec.nisn}</td>
                    <td><span className="nb-badge nb-badge-violet text-[10px]">{rec.class_name}</span></td>
                    <td className="text-center font-black">{rec.summary.hari_kerja}</td>
                    <td className="text-center font-black text-green-700">{rec.summary.hadir}</td>
                    <td className="text-center font-black text-yellow-700">{rec.summary.terlambat}</td>
                    <td className="text-center font-black text-orange-700">{rec.summary.sakit}</td>
                    <td className="text-center font-black text-cyan-700">{rec.summary.izin}</td>
                    <td className="text-center font-black text-rose-700">{rec.summary.alpa}</td>
                    <td className="text-center font-black text-gray-600">{rec.summary.libur}</td>
                    <td className="text-center">
                      <span className={`nb-badge text-[10px] ${rec.attendance_rate >= 80 ? 'nb-badge-green' : rec.attendance_rate >= 60 ? 'nb-badge-yellow' : 'bg-rose-200 border-rose-700 text-rose-900'}`}>
                        {rec.attendance_rate}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Edit Presensi Modal */}
      {editModal.isOpen && editModal.row && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="fixed inset-0" onClick={() => setEditModal(prev => ({ ...prev, isOpen: false }))} />
          <div className="bg-white w-full max-w-lg border-[3px] border-black rounded-2xl shadow-[8px_8px_0_#0d0d0d] relative z-10 overflow-hidden">
            <div className="px-6 py-4 bg-[#facc15] border-b-[2.5px] border-black flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Edit3 size={18} className="text-black" />
                <div>
                  <h3 className="text-lg font-black text-[#0d0d0d]">Edit Presensi Harian</h3>
                  <p className="text-xs font-bold text-black/70">
                    {editModal.row.student?.name ?? '-'} ({editModal.row.student?.class_name ?? '-'}) · {editModal.row.date_formatted}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditModal(prev => ({ ...prev, isOpen: false }))}
                className="w-8 h-8 flex items-center justify-center rounded-md bg-white text-black border-2 border-black hover:bg-gray-100"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="p-6 space-y-4">
              <div>
                <label className="text-xs font-black text-[#0d0d0d] uppercase tracking-wider block mb-1.5">
                  Jenis Presensi
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleEditTypeChange('in')}
                    className={`h-10 rounded-lg border-2 border-black text-xs font-black transition-all cursor-pointer ${
                      editModal.attendance_type === 'in'
                        ? 'bg-[#6d28d9] text-white shadow-[3px_3px_0_#000]'
                        : 'bg-white text-[#0d0d0d] hover:bg-[#facc15]'
                    }`}
                  >
                    Presensi Masuk
                  </button>
                  <button
                    type="button"
                    onClick={() => handleEditTypeChange('out')}
                    className={`h-10 rounded-lg border-2 border-black text-xs font-black transition-all cursor-pointer ${
                      editModal.attendance_type === 'out'
                        ? 'bg-[#6d28d9] text-white shadow-[3px_3px_0_#000]'
                        : 'bg-white text-[#0d0d0d] hover:bg-[#facc15]'
                    }`}
                  >
                    Presensi Pulang
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-black text-[#0d0d0d] uppercase tracking-wider block mb-1.5">
                  Status Kehadiran
                </label>
                <select
                  className="nb-input w-full h-11 cursor-pointer"
                  value={editModal.status}
                  onChange={(e) => setEditModal(prev => ({ ...prev, status: e.target.value }))}
                  required
                >
                  {(editModal.attendance_type === 'in' ? EDIT_STATUS_OPTIONS_IN : EDIT_STATUS_OPTIONS_OUT).map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>

              <div className="p-3.5 rounded-xl bg-purple-50 border-2 border-purple-800 space-y-1.5">
                <label className="text-xs font-black text-[#0d0d0d] uppercase tracking-wider block">
                  {editModal.attendance_type === 'in'
                    ? 'Waktu Masuk Sebenarnya (WIB)'
                    : editModal.status === 'early_leave'
                      ? 'Waktu Pulang Cepat Sebenarnya (WIB)'
                      : 'Waktu Pulang Sebenarnya (WIB)'}
                </label>
                <div className="flex items-center gap-2">
                  <Clock size={16} className="text-[#6d28d9]" />
                  <input
                    type="time"
                    className="nb-input h-10 w-44 bg-white"
                    value={editModal.actual_time}
                    onChange={(e) => setEditModal(prev => ({ ...prev, actual_time: e.target.value }))}
                    required
                  />
                </div>
                <p className="text-[11px] font-semibold text-purple-900">
                  {editModal.attendance_type === 'in'
                    ? 'Presensi masuk pada tanggal tersebut akan diperbarui dan notifikasi langsung dikirim ke WhatsApp orang tua.'
                    : 'Jam presensi masuk tetap dipertahankan, presensi pulang diperbarui, dan notifikasi langsung dikirim ke WhatsApp orang tua.'}
                </p>
              </div>

              <div>
                <label className="text-xs font-black text-[#0d0d0d] uppercase tracking-wider block mb-1.5">
                  Nama Petugas
                </label>
                <input
                  type="text"
                  className="nb-input w-full h-11"
                  placeholder="Contoh: Wali Kelas / Guru Piket / Admin"
                  value={editModal.officer_name}
                  onChange={(e) => setEditModal(prev => ({ ...prev, officer_name: e.target.value }))}
                  required
                />
              </div>

              <div>
                <label className="text-xs font-black text-[#0d0d0d] uppercase tracking-wider block mb-1.5">
                  Keterangan / Alasan
                </label>
                <textarea
                  rows={2}
                  className="nb-input w-full py-2.5"
                  placeholder="Tuliskan alasan koreksi..."
                  value={editModal.notes}
                  onChange={(e) => setEditModal(prev => ({ ...prev, notes: e.target.value }))}
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditModal(prev => ({ ...prev, isOpen: false }))}
                  className="nb-btn nb-btn-white nb-btn-sm"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={editModal.submitting}
                  className="nb-btn nb-btn-primary nb-btn-sm"
                >
                  <CheckCircle2 size={14} /> {editModal.submitting ? 'Menyimpan...' : 'Simpan Koreksi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Photo Modal */}
      {photoModal.isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div
            className="fixed inset-0"
            onClick={() => setPhotoModal({ ...photoModal, isOpen: false })}
          />

          <div className="bg-[#f2ede4] w-full max-w-xl border-[4px] border-black rounded-2xl shadow-[8px_8px_0_#0d0d0d] overflow-hidden relative z-10 animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between p-4 border-b-[3px] border-black bg-white flex-shrink-0">
              <h3 className="text-lg font-black text-[#0d0d0d]">{photoModal.title}</h3>
              <button
                onClick={() => setPhotoModal({ ...photoModal, isOpen: false })}
                className="w-8 h-8 flex items-center justify-center border-2 border-transparent hover:border-black hover:bg-gray-100 rounded-md transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 bg-[#e5dfd6]">
              <div className="w-full bg-black border-[3px] border-black rounded-xl overflow-hidden shadow-[4px_4px_0_#000]">
                <img
                  src={photoModal.url}
                  alt="Bukti Kehadiran"
                  className="w-full h-auto max-h-[60vh] object-contain"
                  onError={(e) => { e.target.src = 'https://placehold.co/600x400/eeeeee/999999?text=Gambar+Tidak+Ditemukan'; }}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
