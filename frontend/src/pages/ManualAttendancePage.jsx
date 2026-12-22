import React, { useState, useEffect, useMemo } from 'react';
import {
  Bell, Calendar, ClipboardCheck, Edit3, Users, UserCheck, UserX,
  Search, X, Send, CheckCircle2, Clock, Layers, Download, FileText, FileSpreadsheet,
  ArrowUpDown, ArrowUp, ArrowDown, AlertTriangle, Stethoscope, TrendingUp
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import api from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import ConfirmModal from '../components/ConfirmModal';
import Skeleton from '../components/Skeleton';

const MANUAL_STATUS_OPTIONS = [
  { value: 'present', label: 'Hadir' },
  { value: 'sick', label: 'Sakit' },
  { value: 'excused', label: 'Izin' },
  { value: 'absent', label: 'Alpa' },
  { value: 'late', label: 'Terlambat' },
  { value: 'remote_learning', label: 'Pembelajaran Jarak Jauh (PJJ)' },
];

const MASS_STATUS_OPTIONS_IN = [
  { value: 'present', label: 'Hadir' },
  { value: 'sick', label: 'Sakit' },
  { value: 'excused', label: 'Izin' },
  { value: 'absent', label: 'Alpa' },
  { value: 'late', label: 'Terlambat' },
  { value: 'remote_learning', label: 'Pembelajaran Jarak Jauh (PJJ)' },
];

const MASS_STATUS_OPTIONS_OUT = [
  { value: 'present', label: 'Hadir' },
  { value: 'early_leave', label: 'Pulang Cepat' },
  { value: 'remote_learning', label: 'Pembelajaran Jarak Jauh (PJJ)' },
];

const STATUS_BADGE_MAP = {
  present:         { label: 'HADIR', cls: 'bg-green-200 border-green-800 text-green-900' },
  late:            { label: 'TERLAMBAT', cls: 'bg-yellow-200 border-yellow-800 text-yellow-900' },
  sick:            { label: 'SAKIT', cls: 'bg-orange-200 border-orange-800 text-orange-900' },
  excused:         { label: 'IZIN', cls: 'bg-cyan-200 border-cyan-800 text-cyan-900' },
  early_leave:     { label: 'PULANG CEPAT', cls: 'bg-purple-200 border-purple-800 text-purple-900' },
  school_duty:     { label: 'TUGAS SEKOLAH', cls: 'bg-blue-200 border-blue-800 text-blue-900' },
  remote_learning: { label: 'PJJ', cls: 'bg-indigo-200 border-indigo-800 text-indigo-900' },
  policy_exempt:   { label: 'KEBIJAKAN SEKOLAH', cls: 'bg-teal-200 border-teal-800 text-teal-900' },
  absent:          { label: 'ALPA', cls: 'bg-rose-200 border-rose-800 text-rose-900' },
  holiday:         { label: 'LIBUR', cls: 'bg-gray-200 border-gray-700 text-gray-800' },
  unrecorded:      { label: 'BELUM PRESENSI', cls: 'bg-rose-200 border-rose-800 text-rose-900' },
};

const WA_STATUS_BADGE = {
  sent:    { label: 'WA Terkirim', cls: 'bg-green-100 text-green-800 border-green-700' },
  failed:  { label: 'WA Gagal', cls: 'bg-rose-100 text-rose-800 border-rose-700' },
  skipped: { label: 'WA Dilewati', cls: 'bg-gray-100 text-gray-700 border-gray-500' },
  pending: { label: 'Menunggu', cls: 'bg-yellow-100 text-yellow-800 border-yellow-700' },
};

const todayYMD = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const currentHM = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const formatDMY = (ymd) => {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}/.test(ymd)) return ymd || '-';
  const [y, m, d] = ymd.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
};

export default function ManualAttendancePage() {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [selectedDate, setSelectedDate] = useState(todayYMD);
  const [search, setSearch] = useState('');
  const [selectedGrade, setSelectedGrade] = useState('all');
  const [selectedClass, setSelectedClass] = useState('all');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState({
    hadir: 0,
    terlambat: 0,
    belum_presensi: 0,
    belum_presensi_pulang: 0,
    sakit: 0,
    izin: 0,
    alpa: 0,
    tidak_hadir: 0,
    total_students: 0,
    attendance_rate: 0,
  });
  const [rows, setRows] = useState([]);
  const [classes, setClasses] = useState([]);
  const [recentLogs, setRecentLogs] = useState([]);
  const [holidayInfo, setHolidayInfo] = useState({ is_holiday: false, holiday_name: null });
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, total: 0 });

  // Popover in page header
  const [notifOpen, setNotifOpen] = useState(false);
  const [lastSeenLogId, setLastSeenLogId] = useState(() => {
    const saved = localStorage.getItem('manual_attendance_last_seen_log_id');
    return saved ? Number(saved) || 0 : 0;
  });

  const unreadNotifCount = useMemo(
    () => recentLogs.filter((l) => Number(l.id) > lastSeenLogId).length,
    [recentLogs, lastSeenLogId]
  );

  const handleToggleNotif = () => {
    setNotifOpen((prev) => {
      const next = !prev;
      if (next && recentLogs.length > 0) {
        const maxId = Math.max(...recentLogs.map((l) => Number(l.id) || 0));
        if (maxId > lastSeenLogId) {
          setLastSeenLogId(maxId);
          localStorage.setItem('manual_attendance_last_seen_log_id', String(maxId));
        }
      }
      return next;
    });
  };

  const filteredClasses = useMemo(() => {
    if (selectedGrade === 'all') return classes;
    const g = selectedGrade.toUpperCase();
    return classes.filter((cls) => {
      const upper = String(cls).toUpperCase().trim();
      if (g === 'LULUS') return upper === 'LULUS';
      return upper === g || upper.startsWith(`${g}-`) || upper.startsWith(`${g} `) || upper.startsWith(`${g}/`);
    });
  }, [classes, selectedGrade]);

  // Single correction modal (never open with mass modal)
  const [editModal, setEditModal] = useState({
    isOpen: false,
    submitting: false,
    student: null,
    attendance_type: 'in',
    status: 'sick',
    officer_name: '',
    notes: '',
    actual_time: currentHM(),
  });

  // Mass attendance modal
  const [massModal, setMassModal] = useState({
    isOpen: false,
    submitting: false,
    attendance_type: 'in',
    status: 'present',
    officer_name: '',
    notes: '',
    actual_time: currentHM(),
  });
  const [massConfirmOpen, setMassConfirmOpen] = useState(false);

  const [sortField, setSortField] = useState(null);
  const [sortDir, setSortDir] = useState('asc');

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
    setPage(1);
  };

  const renderSortIcon = (field) => {
    if (sortField !== field) return <ArrowUpDown size={12} className="inline ml-1 opacity-50" />;
    return sortDir === 'asc'
      ? <ArrowUp size={12} className="inline ml-1 text-[#ffed4a]" />
      : <ArrowDown size={12} className="inline ml-1 text-[#ffed4a]" />;
  };

  const fetchManualAttendance = (targetPage = page) => {
    setLoading(true);
    api.get('/manual-attendance', {
      params: {
        date: selectedDate,
        search,
        grade: selectedGrade,
        class_name: selectedClass,
        page: targetPage,
        ...(sortField ? { sort: sortField, dir: sortDir } : {}),
      },
    })
      .then((res) => {
        setSummary(res.data.summary ?? { hadir: 0, tidak_hadir: 0, total_students: 0 });
        setHolidayInfo({ is_holiday: Boolean(res.data.is_holiday), holiday_name: res.data.holiday_name || null });
        setRows(res.data.data ?? []);
        setClasses(res.data.classes ?? []);
        setRecentLogs(res.data.recent_logs ?? []);
        setPagination({
          current_page: res.data.current_page ?? 1,
          last_page: res.data.last_page ?? 1,
          total: res.data.total ?? 0,
        });
      })
      .catch(() => {
        setRows([]);
        addToast({ type: 'error', title: 'Gagal Memuat', message: 'Tidak dapat memuat data presensi manual.' });
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    setPage(1);
    fetchManualAttendance(1);
  }, [selectedDate, selectedGrade, selectedClass, sortField, sortDir]);

  const handleExport = async (fmt) => {
    if (fmt === 'csv' || fmt === 'xlsx') {
      try {
        const mime = fmt === 'xlsx'
          ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          : 'text/csv;charset=utf-8;';
        const res = await api.get('/manual-attendance/export', {
          params: { date: selectedDate, search, grade: selectedGrade, class_name: selectedClass, format: fmt },
          responseType: 'blob',
        });
        const blob = new Blob([res.data], { type: mime });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `presensi_manual_${selectedDate}.${fmt}`);
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);
      } catch {
        addToast({ type: 'error', title: 'Gagal Export', message: 'Gagal mengunduh berkas presensi manual.' });
      }
      return;
    }

    try {
      const res = await api.get('/manual-attendance', {
        params: { date: selectedDate, search, grade: selectedGrade, class_name: selectedClass, page: 1 },
      });
      const exportRows = res.data.data ?? rows;
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      doc.setFontSize(14);
      doc.text('Laporan Presensi Manual Harian', 14, 14);
      doc.setFontSize(9);
      doc.text(`Tanggal: ${formatDMY(selectedDate)} | Tingkat: ${selectedGrade === 'all' ? 'Semua' : selectedGrade} | Kelas: ${selectedClass === 'all' ? 'Semua' : selectedClass}`, 14, 20);

      autoTable(doc, {
        startY: 25,
        head: [['No.', 'Nama Murid', 'NISN', 'Kelas', 'Jam Masuk', 'Jam Pulang', 'Status', 'Sumber', 'Petugas', 'Keterangan']],
        body: exportRows.map((r, i) => [
          i + 1,
          r.name,
          r.nisn,
          r.class_name,
          r.check_in_at ? `${r.check_in_at} WIB` : '-',
          r.check_out_at ? `${r.check_out_at} WIB` : '-',
          (STATUS_BADGE_MAP[r.status] || STATUS_BADGE_MAP.unrecorded).label,
          r.source ? (r.source === 'iot' ? 'RFID/IoT' : 'Manual') : '-',
          r.officer_name || '-',
          r.notes || '-',
        ]),
        styles: { fontSize: 8 },
        headStyles: { fillColor: [109, 40, 217] },
      });
      doc.save(`presensi_manual_${selectedDate}.pdf`);
    } catch {
      addToast({ type: 'error', title: 'Gagal Export PDF', message: 'Gagal membuat dokumen PDF.' });
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    fetchManualAttendance(1);
  };

  const openEditModal = (row) => {
    setMassModal(prev => ({ ...prev, isOpen: false }));
    const defaultStatus = MANUAL_STATUS_OPTIONS.some(o => o.value === row.status) ? row.status : 'sick';
    setEditModal({
      isOpen: true,
      submitting: false,
      student: row,
      attendance_type: defaultStatus === 'early_leave' ? 'out' : 'in',
      status: defaultStatus,
      officer_name: row.officer_name || user?.name || '',
      notes: row.notes || '',
      actual_time: currentHM(),
    });
  };

  const openMassModal = () => {
    setEditModal(prev => ({ ...prev, isOpen: false }));
    setMassModal({
      isOpen: true,
      submitting: false,
      attendance_type: 'in',
      status: 'present',
      officer_name: user?.name || '',
      notes: '',
      actual_time: currentHM(),
    });
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editModal.student) return;
    setEditModal(prev => ({ ...prev, submitting: true }));
    try {
      const payload = {
        student_id: editModal.student.student_id,
        date: selectedDate,
        attendance_type: editModal.attendance_type,
        status: editModal.status,
        officer_name: editModal.officer_name,
        notes: editModal.notes,
        actual_time: editModal.actual_time,
      };
      const res = await api.post('/manual-attendance/correct', payload);
      addToast({ type: 'success', title: 'Koreksi Tersimpan', message: res.data.message });
      setEditModal(prev => ({ ...prev, isOpen: false, submitting: false }));
      fetchManualAttendance(pagination.current_page);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Gagal Menyimpan',
        message: err.response?.data?.message || 'Periksa kembali isian koreksi presensi.',
      });
      setEditModal(prev => ({ ...prev, submitting: false }));
    }
  };

  const handleMassRequestSubmit = (e) => {
    e.preventDefault();
    setMassConfirmOpen(true);
  };

  const executeMassUpdate = async () => {
    setMassModal(prev => ({ ...prev, submitting: true }));
    try {
      const payload = {
        date: selectedDate,
        attendance_type: massModal.attendance_type,
        status: massModal.status,
        officer_name: massModal.officer_name,
        notes: massModal.notes,
        actual_time: massModal.actual_time,
      };
      const res = await api.post('/manual-attendance/mass', payload);
      addToast({ type: 'success', title: 'Presensi Massal Berhasil', message: res.data.message });
      setMassModal(prev => ({ ...prev, isOpen: false, submitting: false }));
      fetchManualAttendance(1);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Gagal Presensi Massal',
        message: err.response?.data?.message || 'Gagal menerapkan presensi massal.',
      });
      setMassModal(prev => ({ ...prev, submitting: false }));
    }
  };

  const selectedMassLabel = (massModal.attendance_type === 'in' ? MASS_STATUS_OPTIONS_IN : MASS_STATUS_OPTIONS_OUT)
    .find(o => o.value === massModal.status)?.label || massModal.status;
  const massExcludedCount = massModal.attendance_type === 'out'
    ? (summary.sakit ?? 0) + (summary.izin ?? 0) + (summary.alpa ?? 0)
    : 0;
  const massTargetCount = Math.max(0, (summary.total_students ?? 0) - massExcludedCount);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-[#0d0d0d] tracking-tight">Presensi Manual</h2>
          <p className="text-sm font-semibold text-gray-500 mt-0.5">
            Pengelolaan dan koreksi data kehadiran murid.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Date Picker */}
          <div className="flex items-center gap-2 bg-white border-[2.5px] border-black rounded-lg px-3 h-10 shadow-[3px_3px_0_#0d0d0d]">
            <Calendar size={15} className="text-[#6d28d9] flex-shrink-0" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="text-xs font-extrabold text-[#0d0d0d] bg-transparent focus:outline-none cursor-pointer"
              aria-label="Pilih Tanggal Presensi"
            />
          </div>

          {/* Notification Bell Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={handleToggleNotif}
              className="relative w-10 h-10 bg-white border-[2.5px] border-black rounded-lg shadow-[3px_3px_0_#0d0d0d] flex items-center justify-center hover:bg-[#ffed4a] transition-colors cursor-pointer"
              aria-label="Riwayat Notifikasi Presensi Manual"
            >
              <Bell size={17} className="text-[#0d0d0d]" />
              {unreadNotifCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#6d28d9] border-2 border-black text-[10px] font-black text-white flex items-center justify-center">
                  {unreadNotifCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 bg-white border-[2.5px] border-black rounded-xl shadow-[5px_5px_0_#0d0d0d] z-40 overflow-hidden">
                <div className="px-4 py-3 bg-[#facc15] border-b-[2px] border-black flex items-center justify-between">
                  <span className="text-xs font-black text-[#0d0d0d] uppercase tracking-wider">Audit &amp; Status WA</span>
                  <button type="button" onClick={() => setNotifOpen(false)} className="text-black hover:opacity-70">
                    <X size={14} />
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-gray-200">
                  {recentLogs.length === 0 ? (
                    <div className="p-4 text-xs font-bold text-gray-400 text-center">Belum ada riwayat koreksi manual.</div>
                  ) : recentLogs.map(log => {
                    const waBadge = WA_STATUS_BADGE[log.wa_status] || WA_STATUS_BADGE.pending;
                    const stBadge = STATUS_BADGE_MAP[log.new_status] || STATUS_BADGE_MAP.present;
                    return (
                      <div key={log.id} className="p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-[#0d0d0d] truncate">{log.student?.name ?? '-'}</span>
                          <span className={`px-1.5 py-0.5 rounded border text-[9px] font-black ${waBadge.cls}`}>
                            {waBadge.label}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-gray-500 font-semibold">
                          <span>{stBadge.label} · {log.officer_name}</span>
                          <span>{formatDMY(log.attendance_date)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Banner Hari Libur */}
      {holidayInfo.is_holiday && (
        <div className="nb-card p-4 bg-[#fef3c7] border-[2.5px] border-black flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#facc15] border-2 border-black flex items-center justify-center flex-shrink-0">
            <Calendar size={18} className="text-black" />
          </div>
          <div>
            <div className="text-xs font-black uppercase tracking-wider text-amber-900">
              Hari Libur — Tidak Ada Presensi Digital
            </div>
            <div className="text-xs font-semibold text-amber-800">
              Tanggal {formatDMY(selectedDate)} tercatat sebagai hari libur{holidayInfo.holiday_name ? ` (${holidayInfo.holiday_name})` : ''}. Status murid otomatis ditandai LIBUR (tidak dihitung Belum Presensi / Alpa).
            </div>
          </div>
        </div>
      )}

      {/* 9 Ringkasan Presensi Harian (3x3 Simetris, sinkron dengan Dashboard) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="nb-card p-5 flex items-center justify-between bg-white">
          <div>
            <div className="text-xs font-black text-gray-500 uppercase tracking-wider">Total Murid</div>
            <div className="text-3xl font-black text-[#0d0d0d] mt-1">{summary.total_students ?? 0}</div>
            <div className="text-[11px] font-bold text-[#6d28d9] mt-1">Murid aktif terdaftar</div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[#6d28d9] border-[2.5px] border-black shadow-[3px_3px_0_#000] flex items-center justify-center">
            <Users size={22} className="text-white" />
          </div>
        </div>

        <div className="nb-card p-5 flex items-center justify-between bg-white">
          <div>
            <div className="text-xs font-black text-gray-500 uppercase tracking-wider">Hadir</div>
            <div className="text-3xl font-black text-[#0d0d0d] mt-1">{summary.hadir ?? 0}</div>
            <div className="text-[11px] font-bold text-green-700 mt-1">Tanggal {formatDMY(selectedDate)}</div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[#84cc16] border-[2.5px] border-black shadow-[3px_3px_0_#000] flex items-center justify-center">
            <UserCheck size={22} className="text-black" />
          </div>
        </div>

        <div className="nb-card p-5 flex items-center justify-between bg-white">
          <div>
            <div className="text-xs font-black text-gray-500 uppercase tracking-wider">Terlambat</div>
            <div className="text-3xl font-black text-[#0d0d0d] mt-1">{summary.terlambat ?? 0}</div>
            <div className="text-[11px] font-bold text-amber-700 mt-1">Kedisiplinan waktu</div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[#facc15] border-[2.5px] border-black shadow-[3px_3px_0_#000] flex items-center justify-center">
            <AlertTriangle size={22} className="text-black" />
          </div>
        </div>

        <div className="nb-card p-5 flex items-center justify-between bg-white">
          <div>
            <div className="text-xs font-black text-gray-500 uppercase tracking-wider">Belum Presensi Masuk</div>
            <div className="text-3xl font-black text-[#0d0d0d] mt-1">{summary.belum_presensi ?? 0}</div>
            <div className="text-[11px] font-bold text-orange-700 mt-1">Perlu tindak lanjut piket</div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[#fb923c] border-[2.5px] border-black shadow-[3px_3px_0_#000] flex items-center justify-center">
            <Clock size={22} className="text-black" />
          </div>
        </div>

        <div className="nb-card p-5 flex items-center justify-between bg-white">
          <div>
            <div className="text-xs font-black text-gray-500 uppercase tracking-wider">Belum Presensi Pulang</div>
            <div className="text-3xl font-black text-[#0d0d0d] mt-1">{summary.belum_presensi_pulang ?? 0}</div>
            <div className="text-[11px] font-bold text-indigo-700 mt-1">Murid hadir belum pulang</div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[#a78bfa] border-[2.5px] border-black shadow-[3px_3px_0_#000] flex items-center justify-center">
            <Clock size={22} className="text-black" />
          </div>
        </div>

        <div className="nb-card p-5 flex items-center justify-between bg-white">
          <div>
            <div className="text-xs font-black text-gray-500 uppercase tracking-wider">Persentase Hadir</div>
            <div className="text-3xl font-black text-[#0d0d0d] mt-1">{summary.attendance_rate ?? 0}%</div>
            <div className="text-[11px] font-bold text-gray-600 mt-1">Tingkat kehadiran</div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[#ffed4a] border-[2.5px] border-black shadow-[3px_3px_0_#000] flex items-center justify-center">
            <TrendingUp size={22} className="text-black" />
          </div>
        </div>

        <div className="nb-card p-5 flex items-center justify-between bg-white">
          <div>
            <div className="text-xs font-black text-gray-500 uppercase tracking-wider">Sakit</div>
            <div className="text-3xl font-black text-[#0d0d0d] mt-1">{summary.sakit ?? 0}</div>
            <div className="text-[11px] font-bold text-sky-700 mt-1">Ketidakhadiran sakit</div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[#38bdf8] border-[2.5px] border-black shadow-[3px_3px_0_#000] flex items-center justify-center">
            <Stethoscope size={22} className="text-black" />
          </div>
        </div>

        <div className="nb-card p-5 flex items-center justify-between bg-white">
          <div>
            <div className="text-xs font-black text-gray-500 uppercase tracking-wider">Izin</div>
            <div className="text-3xl font-black text-[#0d0d0d] mt-1">{summary.izin ?? 0}</div>
            <div className="text-[11px] font-bold text-cyan-700 mt-1">Ketidakhadiran izin</div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[#22d3ee] border-[2.5px] border-black shadow-[3px_3px_0_#000] flex items-center justify-center">
            <FileText size={22} className="text-black" />
          </div>
        </div>

        <div className="nb-card p-5 flex items-center justify-between bg-white">
          <div>
            <div className="text-xs font-black text-gray-500 uppercase tracking-wider">Alpa</div>
            <div className="text-3xl font-black text-[#0d0d0d] mt-1">{summary.alpa ?? 0}</div>
            <div className="text-[11px] font-bold text-rose-700 mt-1">Tanpa keterangan</div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[#f43f5e] border-[2.5px] border-black shadow-[3px_3px_0_#000] flex items-center justify-center">
            <UserX size={22} className="text-white" />
          </div>
        </div>
      </div>

      {/* Main Card: Data Presensi Harian */}
      <div className="nb-card overflow-hidden">
        <div className="px-6 py-4 border-b-[2.5px] border-black flex flex-col xl:flex-row xl:items-center justify-between gap-4 bg-[#faf6ef]">
          <div>
            <div className="text-base font-extrabold text-[#0d0d0d]">Data Presensi Harian</div>
            <div className="text-xs font-bold text-gray-500 mt-0.5">
              Menampilkan {rows.length} dari {pagination.total} murid · Tanggal {formatDMY(selectedDate)}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  className="nb-input !h-10 !pl-9 w-52 sm:w-60 text-xs"
                  placeholder="Cari nama murid / NISN..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <button type="submit" className="nb-btn nb-btn-white !h-10 !px-3 text-xs">
                Cari
              </button>
            </form>

            <select
              value={selectedGrade}
              onChange={(e) => { setSelectedGrade(e.target.value); setSelectedClass('all'); }}
              className="h-10 px-3 border-[2.5px] border-black rounded-lg text-xs font-bold bg-white text-[#0d0d0d] shadow-[2px_2px_0_#0d0d0d] cursor-pointer min-w-[155px]"
              aria-label="Filter Tingkat"
            >
              <option value="all">Semua Tingkat</option>
              <option value="X">Kelas X</option>
              <option value="XI">Kelas XI</option>
              <option value="XII">Kelas XII</option>
              <option value="LULUS">LULUS</option>
            </select>

            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="h-10 px-3 border-[2.5px] border-black rounded-lg text-xs font-bold bg-white text-[#0d0d0d] shadow-[2px_2px_0_#0d0d0d] cursor-pointer min-w-[155px]"
              aria-label="Filter Kelas"
            >
              <option value="all">Semua Kelas</option>
              {filteredClasses.map(cls => (
                <option key={cls} value={cls}>{cls}</option>
              ))}
            </select>

            <button type="button" onClick={() => handleExport('pdf')} className="nb-btn nb-btn-rose nb-btn-xs !h-10 !px-3">
              <FileText size={13} /> PDF
            </button>
            <button type="button" onClick={() => handleExport('csv')} className="nb-btn nb-btn-white nb-btn-xs !h-10 !px-3">
              <Download size={13} /> CSV
            </button>
            <button type="button" onClick={() => handleExport('xlsx')} className="nb-btn nb-btn-yellow nb-btn-xs !h-10 !px-3">
              <FileSpreadsheet size={13} /> Excel
            </button>

            <button
              type="button"
              onClick={openMassModal}
              className="nb-btn nb-btn-primary !h-10 !px-4 text-xs font-black whitespace-nowrap"
            >
              <Layers size={14} /> Set Presensi Massal
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="nb-table">
            <thead>
              <tr>
                <th className="w-12 text-center">No.</th>
                <th
                  onClick={() => handleSort('name')}
                  className="cursor-pointer select-none hover:bg-white/10 transition-colors"
                  title="Urutkan berdasarkan Nama Murid"
                >
                  Nama Murid {renderSortIcon('name')}
                </th>
                <th
                  onClick={() => handleSort('nisn')}
                  className="cursor-pointer select-none hover:bg-white/10 transition-colors"
                  title="Urutkan berdasarkan NISN"
                >
                  NISN {renderSortIcon('nisn')}
                </th>
                <th
                  onClick={() => handleSort('class_name')}
                  className="cursor-pointer select-none hover:bg-white/10 transition-colors"
                  title="Urutkan berdasarkan Kelas"
                >
                  Kelas {renderSortIcon('class_name')}
                </th>
                <th
                  onClick={() => handleSort('check_in_at')}
                  className="text-center cursor-pointer select-none hover:bg-white/10 transition-colors"
                  title="Urutkan berdasarkan Jam Presensi Masuk"
                >
                  Jam Presensi Masuk {renderSortIcon('check_in_at')}
                </th>
                <th
                  onClick={() => handleSort('check_out_at')}
                  className="text-center cursor-pointer select-none hover:bg-white/10 transition-colors"
                  title="Urutkan berdasarkan Jam Presensi Pulang"
                >
                  Jam Presensi Pulang {renderSortIcon('check_out_at')}
                </th>
                <th
                  onClick={() => handleSort('status')}
                  className="text-center cursor-pointer select-none hover:bg-white/10 transition-colors"
                  title="Urutkan berdasarkan Status"
                >
                  Status {renderSortIcon('status')}
                </th>
                <th className="text-center">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <Skeleton.Table cols={8} rows={6} />
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center text-sm font-bold text-gray-400">
                    Tidak ada data murid ditemukan untuk filter ini.
                  </td>
                </tr>
              ) : rows.map((row, idx) => {
                const st = STATUS_BADGE_MAP[row.status] || STATUS_BADGE_MAP.unrecorded;
                return (
                  <tr key={row.student_id}>
                    <td className="text-center font-mono text-xs font-bold text-gray-400">
                      {(pagination.current_page - 1) * 25 + idx + 1}
                    </td>
                    <td>
                      <div className="font-extrabold text-sm text-[#0d0d0d]">{row.name}</div>
                      {row.notes && (
                        <div className="text-[11px] font-semibold text-gray-500 truncate max-w-[220px]" title={row.notes}>
                          {row.notes}
                        </div>
                      )}
                    </td>
                    <td className="font-mono text-xs font-bold text-gray-600">{row.nisn}</td>
                    <td>
                      <span className="nb-badge nb-badge-violet text-[10px]">{row.class_name}</span>
                    </td>
                    <td className="text-center font-mono text-xs font-bold text-[#0d0d0d]">
                      {row.check_in_at ? `${row.check_in_at} WIB` : '-'}
                    </td>
                    <td className="text-center font-mono text-xs font-bold text-[#0d0d0d]">
                      {row.check_out_at ? `${row.check_out_at} WIB` : '-'}
                    </td>
                    <td className="text-center">
                      <div className="inline-flex flex-col items-center gap-1">
                        <span className={`inline-block px-2 py-0.5 rounded border text-[10px] font-black whitespace-nowrap ${st.cls}`}>
                          {st.label}
                        </span>
                        {row.source && (
                          <span className="text-[9px] font-bold uppercase tracking-wider text-gray-500">
                            {row.source === 'iot' ? 'RFID/IoT' : 'Manual'}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="text-center">
                      <button
                        type="button"
                        onClick={() => openEditModal(row)}
                        className="nb-btn nb-btn-white nb-btn-xs font-extrabold hover:bg-[#ffed4a]"
                      >
                        <Edit3 size={12} /> Edit
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="p-4 border-t-[2.5px] border-black flex justify-between items-center bg-white">
          <button
            type="button"
            disabled={pagination.current_page <= 1}
            onClick={() => {
              const p = pagination.current_page - 1;
              setPage(p);
              fetchManualAttendance(p);
            }}
            className="nb-btn nb-btn-white nb-btn-sm disabled:opacity-50"
          >
            Sebelumnya
          </button>
          <span className="font-black text-sm">
            Halaman {pagination.current_page} dari {pagination.last_page}
          </span>
          <button
            type="button"
            disabled={pagination.current_page >= pagination.last_page}
            onClick={() => {
              const p = pagination.current_page + 1;
              setPage(p);
              fetchManualAttendance(p);
            }}
            className="nb-btn nb-btn-white nb-btn-sm disabled:opacity-50"
          >
            Selanjutnya
          </button>
        </div>
      </div>

      {/* Modal 1: Koreksi Presensi Per Murid */}
      {editModal.isOpen && editModal.student && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="fixed inset-0" onClick={() => setEditModal(prev => ({ ...prev, isOpen: false }))} />
          <div className="bg-white w-full max-w-lg border-[3px] border-black rounded-2xl shadow-[8px_8px_0_#0d0d0d] relative z-10 overflow-hidden">
            <div className="px-6 py-4 bg-[#facc15] border-b-[2.5px] border-black flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ClipboardCheck size={20} className="text-[#0d0d0d]" />
                <h3 className="text-lg font-black text-[#0d0d0d]">Koreksi Presensi</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditModal(prev => ({ ...prev, isOpen: false }))}
                className="w-8 h-8 flex items-center justify-center rounded-md bg-white border-2 border-black hover:bg-gray-100"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="p-6 space-y-4">
              <div className="p-3.5 rounded-xl bg-[#faf6ef] border-2 border-black flex items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold text-gray-500 uppercase">Nama Murid</div>
                  <div className="text-sm font-black text-[#0d0d0d]">{editModal.student.name}</div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] font-bold text-gray-500 uppercase">NISN &amp; Kelas</div>
                  <div className="text-xs font-extrabold text-[#6d28d9]">
                    {editModal.student.nisn} · {editModal.student.class_name}
                  </div>
                </div>
              </div>

              <div>
                <label className="text-xs font-black text-[#0d0d0d] uppercase tracking-wider block mb-1.5">
                  Jenis Presensi
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setEditModal(prev => ({ ...prev, attendance_type: 'in' }))}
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
                    onClick={() => setEditModal(prev => ({ ...prev, attendance_type: 'out' }))}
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
                  onChange={(e) => {
                    const nextStatus = e.target.value;
                    setEditModal(prev => ({
                      ...prev,
                      status: nextStatus,
                      attendance_type: nextStatus === 'early_leave' ? 'out' : prev.attendance_type,
                    }));
                  }}
                  required
                >
                  {MANUAL_STATUS_OPTIONS.map(opt => (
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
                    ? 'Presensi masuk akan diperbarui dan notifikasi langsung dikirim ke WhatsApp orang tua.'
                    : 'Jam presensi masuk tetap dipertahankan, presensi pulang diperbarui, dan notifikasi langsung dikirim ke WhatsApp orang tua.'}
                </p>
              </div>

              <div>
                <label className="text-xs font-black text-[#0d0d0d] uppercase tracking-wider block mb-1.5">
                  Nama Petugas yang Memberikan Izin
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
                  rows={3}
                  className="nb-input w-full py-2.5"
                  placeholder="Tuliskan alasan koreksi atau izin..."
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

      {/* Modal 2: Set Presensi Massal */}
      {massModal.isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="fixed inset-0" onClick={() => setMassModal(prev => ({ ...prev, isOpen: false }))} />
          <div className="bg-white w-full max-w-lg border-[3px] border-black rounded-2xl shadow-[8px_8px_0_#0d0d0d] relative z-10 overflow-hidden">
            <div className="px-6 py-4 bg-[#6d28d9] border-b-[2.5px] border-black flex items-center justify-between text-white">
              <div className="flex items-center gap-2.5">
                <Layers size={20} />
                <div>
                  <h3 className="text-lg font-black">Set Presensi Massal</h3>
                  <p className="text-xs font-semibold text-white/80">
                    Atur status presensi untuk seluruh murid pada tanggal yang dipilih.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMassModal(prev => ({ ...prev, isOpen: false }))}
                className="w-8 h-8 flex items-center justify-center rounded-md bg-white text-black border-2 border-black hover:bg-gray-100"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleMassRequestSubmit} className="p-6 space-y-4">
              <div className="p-3 rounded-xl bg-[#faf6ef] border-2 border-black text-xs font-extrabold text-[#0d0d0d] flex items-center justify-between">
                <span>Tanggal Target</span>
                <span className="text-[#6d28d9] text-right">
                  {formatDMY(selectedDate)} ({massTargetCount} murid
                  {massModal.attendance_type === 'out' && massExcludedCount > 0
                    ? ` · ${massExcludedCount} Sakit/Izin/Alpa dilewati`
                    : ''})
                </span>
              </div>

              <div>
                <label className="text-xs font-black text-[#0d0d0d] uppercase tracking-wider block mb-1.5">
                  Pilihan Presensi Massal
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setMassModal(prev => {
                      const validValues = MASS_STATUS_OPTIONS_IN.map(o => o.value);
                      return {
                        ...prev,
                        attendance_type: 'in',
                        status: validValues.includes(prev.status) ? prev.status : 'present',
                      };
                    })}
                    className={`h-10 rounded-lg border-2 border-black text-xs font-black transition-all cursor-pointer ${
                      massModal.attendance_type === 'in'
                        ? 'bg-[#6d28d9] text-white shadow-[3px_3px_0_#000]'
                        : 'bg-white text-[#0d0d0d] hover:bg-[#facc15]'
                    }`}
                  >
                    Presensi Masuk
                  </button>
                  <button
                    type="button"
                    onClick={() => setMassModal(prev => {
                      const validValues = MASS_STATUS_OPTIONS_OUT.map(o => o.value);
                      return {
                        ...prev,
                        attendance_type: 'out',
                        status: validValues.includes(prev.status) ? prev.status : 'present',
                      };
                    })}
                    className={`h-10 rounded-lg border-2 border-black text-xs font-black transition-all cursor-pointer ${
                      massModal.attendance_type === 'out'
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
                  value={massModal.status}
                  onChange={(e) => {
                    const nextStatus = e.target.value;
                    setMassModal(prev => ({
                      ...prev,
                      status: nextStatus,
                      attendance_type: nextStatus === 'early_leave' ? 'out' : prev.attendance_type,
                    }));
                  }}
                  required
                >
                  {(massModal.attendance_type === 'in' ? MASS_STATUS_OPTIONS_IN : MASS_STATUS_OPTIONS_OUT).map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>

              <div className="p-3.5 rounded-xl bg-purple-50 border-2 border-purple-800 space-y-1.5">
                <label className="text-xs font-black text-[#0d0d0d] uppercase tracking-wider block">
                  {massModal.attendance_type === 'in'
                    ? 'Waktu Masuk Sebenarnya (WIB)'
                    : massModal.status === 'early_leave'
                      ? 'Waktu Pulang Cepat Sebenarnya (WIB)'
                      : 'Waktu Pulang Sebenarnya (WIB)'}
                </label>
                <div className="flex items-center gap-2">
                  <Clock size={16} className="text-[#6d28d9]" />
                  <input
                    type="time"
                    className="nb-input h-10 w-44 bg-white"
                    value={massModal.actual_time}
                    onChange={(e) => setMassModal(prev => ({ ...prev, actual_time: e.target.value }))}
                    required
                  />
                </div>
                <p className="text-[11px] font-semibold text-purple-900">
                  {massModal.attendance_type === 'in'
                    ? 'Waktu masuk seluruh murid dicatat sesuai jam ini dan notifikasi WA langsung dikirim ke orang tua.'
                    : 'Jam presensi masuk tetap dipertahankan, waktu pulang dicatat sesuai jam ini, dan notifikasi WA langsung dikirim ke orang tua (murid Sakit/Izin/Alpa otomatis dilewati).'}
                </p>
              </div>

              <div>
                <label className="text-xs font-black text-[#0d0d0d] uppercase tracking-wider block mb-1.5">
                  Keterangan
                </label>
                <textarea
                  rows={3}
                  className="nb-input w-full py-2.5"
                  placeholder="Contoh: Seluruh murid dipulangkan lebih awal karena kegiatan sekolah."
                  value={massModal.notes}
                  onChange={(e) => setMassModal(prev => ({ ...prev, notes: e.target.value }))}
                  required
                />
              </div>

              <div>
                <label className="text-xs font-black text-[#0d0d0d] uppercase tracking-wider block mb-1.5">
                  Nama Petugas
                </label>
                <input
                  type="text"
                  className="nb-input w-full h-11"
                  placeholder="Contoh: Kepala Sekolah / Waka Kesiswaan"
                  value={massModal.officer_name}
                  onChange={(e) => setMassModal(prev => ({ ...prev, officer_name: e.target.value }))}
                  required
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setMassModal(prev => ({ ...prev, isOpen: false }))}
                  className="nb-btn nb-btn-white nb-btn-sm"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={massModal.submitting}
                  className="nb-btn nb-btn-primary nb-btn-sm"
                >
                  <Send size={14} /> {massModal.submitting ? 'Memproses...' : 'Terapkan ke Semua'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Konfirmasi Presensi Massal */}
      <ConfirmModal
        isOpen={massConfirmOpen}
        onClose={() => setMassConfirmOpen(false)}
        onConfirm={executeMassUpdate}
        title="Konfirmasi Presensi Massal"
        message={`Anda akan menerapkan ${massModal.attendance_type === 'in' ? 'Presensi Masuk' : 'Presensi Pulang'} (${selectedMassLabel}, pukul ${massModal.actual_time} WIB) kepada ${massTargetCount} murid${massModal.attendance_type === 'out' && massExcludedCount > 0 ? ` (${massExcludedCount} murid Sakit/Izin/Alpa otomatis dilewati)` : ''} dan mengirim notifikasi ke WhatsApp orang tua. Lanjutkan?`}
        confirmText="Terapkan ke Semua"
        cancelText="Batal"
        type="warning"
      />
    </div>
  );
}
