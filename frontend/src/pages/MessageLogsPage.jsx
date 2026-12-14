import React, { useState, useEffect } from 'react';
import { format } from 'date-fns';
import {
  MessageSquareText, Search, RefreshCw, CheckCircle2, XCircle, AlertTriangle,
  Smartphone, Send, Camera, X
} from 'lucide-react';
import api from '../lib/api';
import Skeleton from '../components/Skeleton';

const STATUS_BADGE = {
  sent:    { label: 'Terkirim ✓', cls: 'bg-green-200 border-green-800 text-green-900' },
  failed:  { label: 'Gagal ✗', cls: 'bg-rose-200 border-rose-800 text-rose-900' },
  skipped: { label: 'Dilewati', cls: 'bg-yellow-200 border-yellow-800 text-yellow-900' },
  pending: { label: 'Menunggu', cls: 'bg-gray-200 border-gray-600 text-gray-800' },
};

const ATT_STATUS_LABEL = {
  present:         'HADIR',
  late:            'TERLAMBAT',
  sick:            'SAKIT',
  excused:         'IZIN',
  early_leave:     'PULANG CEPAT',
  school_duty:     'TUGAS SEKOLAH',
  remote_learning: 'PJJ',
  policy_exempt:   'KEBIJAKAN SEKOLAH',
  absent:          'ALPA',
};

export default function MessageLogsPage() {
  const [logs, setLogs] = useState([]);
  const [summary, setSummary] = useState({ sent: 0, failed: 0, skipped: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [channelFilter, setChannelFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, total: 0 });
  const [photoModal, setPhotoModal] = useState({ isOpen: false, url: '', title: '' });

  const fetchLogs = (page = 1) => {
    setLoading(true);
    api.get('/message-logs', {
      params: { search, status: statusFilter, channel: channelFilter, date: dateFilter, page },
    })
      .then((res) => {
        setLogs(res.data.data ?? []);
        setSummary(res.data.summary ?? { sent: 0, failed: 0, skipped: 0 });
        setPagination({
          current_page: res.data.current_page ?? 1,
          last_page: res.data.last_page ?? 1,
          total: res.data.total ?? 0,
        });
      })
      .catch(() => setLogs([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchLogs(1);
  }, [statusFilter, channelFilter, dateFilter]);

  const handleSearch = (e) => {
    e.preventDefault();
    fetchLogs(1);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-[#0d0d0d] tracking-tight">Log Pengiriman Pesan Presensi</h2>
          <p className="text-sm font-semibold text-gray-500 mt-0.5">
            Pantau status pengiriman notifikasi WhatsApp &amp; Telegram ke orang tua murid
          </p>
        </div>

        <button
          type="button"
          onClick={() => fetchLogs(pagination.current_page)}
          className="nb-btn nb-btn-white nb-btn-sm self-start sm:self-auto"
          disabled={loading}
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      {/* 3 Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="nb-card p-5 flex items-center justify-between bg-white">
          <div>
            <div className="text-xs font-black text-gray-500 uppercase tracking-wider">Pesan Terkirim</div>
            <div className="text-3xl font-black text-[#0d0d0d] mt-1">{summary.sent}</div>
            <div className="text-[11px] font-bold text-green-700 mt-1">Berhasil masuk ke gateway</div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[#84cc16] border-[2.5px] border-black shadow-[3px_3px_0_#000] flex items-center justify-center">
            <CheckCircle2 size={22} className="text-black" />
          </div>
        </div>

        <div className="nb-card p-5 flex items-center justify-between bg-white">
          <div>
            <div className="text-xs font-black text-gray-500 uppercase tracking-wider">Pesan Gagal</div>
            <div className="text-3xl font-black text-[#0d0d0d] mt-1">{summary.failed}</div>
            <div className="text-[11px] font-bold text-rose-700 mt-1">Perlu cek token / perangkat WA</div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-rose-300 border-[2.5px] border-black shadow-[3px_3px_0_#000] flex items-center justify-center">
            <XCircle size={22} className="text-black" />
          </div>
        </div>

        <div className="nb-card p-5 flex items-center justify-between bg-white">
          <div>
            <div className="text-xs font-black text-gray-500 uppercase tracking-wider">Dilewati</div>
            <div className="text-3xl font-black text-[#0d0d0d] mt-1">{summary.skipped}</div>
            <div className="text-[11px] font-bold text-yellow-700 mt-1">Nomor WA orang tua kosong</div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[#facc15] border-[2.5px] border-black shadow-[3px_3px_0_#000] flex items-center justify-center">
            <AlertTriangle size={22} className="text-black" />
          </div>
        </div>
      </div>

      {/* Filter Card */}
      <div className="nb-card p-5">
        <form onSubmit={handleSearch} className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[210px]">
            <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-1.5">Cari Murid / Tujuan</label>
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                className="nb-input h-10 w-full !pl-9 text-xs"
                placeholder="Nama murid, kelas, atau nomor WA..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="w-[155px]">
            <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-1.5">Tanggal</label>
            <input
              type="date"
              className="nb-input h-10 w-full text-xs"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
            />
          </div>

          <div className="w-[150px]">
            <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-1.5">Channel</label>
            <select
              className="nb-input h-10 w-full text-xs cursor-pointer"
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
            >
              <option value="all">Semua Channel</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="telegram">Telegram</option>
            </select>
          </div>

          <div className="w-[150px]">
            <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-1.5">Status Kirim</label>
            <select
              className="nb-input h-10 w-full text-xs cursor-pointer"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">Semua Status</option>
              <option value="sent">Terkirim</option>
              <option value="failed">Gagal</option>
              <option value="skipped">Dilewati</option>
            </select>
          </div>

          <button type="submit" className="nb-btn nb-btn-primary h-10 px-4 text-xs">
            <Search size={14} /> Cari
          </button>
        </form>
      </div>

      {/* Table */}
      <div className="nb-card overflow-hidden">
        <div className="px-6 py-4 border-b-[2.5px] border-black bg-[#faf6ef] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <MessageSquareText size={18} className="text-[#6d28d9]" />
            <span className="text-base font-extrabold text-[#0d0d0d]">Riwayat Pengiriman ({pagination.total})</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="nb-table">
            <thead>
              <tr>
                <th className="w-12 text-center">No.</th>
                <th>Waktu Kirim</th>
                <th>Murid &amp; Kelas</th>
                <th>Tujuan</th>
                <th>Presensi</th>
                <th className="text-center">Foto</th>
                <th className="text-center">Channel</th>
                <th className="text-center">Status Kirim</th>
                <th>Keterangan</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <Skeleton.Table cols={9} rows={6} />
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-10 text-center text-sm font-bold text-gray-400">
                    Belum ada log pengiriman pesan presensi.
                  </td>
                </tr>
              ) : logs.map((log, i) => {
                const badge = STATUS_BADGE[log.status] || STATUS_BADGE.pending;
                const sentTime = log.sent_at ? format(new Date(log.sent_at), 'dd/MM/yyyy HH:mm:ss') : '-';
                return (
                  <tr key={log.id}>
                    <td className="text-center font-mono text-xs font-bold text-gray-400">
                      {(pagination.current_page - 1) * 25 + i + 1}
                    </td>
                    <td className="font-mono text-xs font-bold text-gray-600 whitespace-nowrap">{sentTime}</td>
                    <td>
                      <div className="font-extrabold text-sm text-[#0d0d0d]">{log.student_name}</div>
                      <div className="text-[11px] font-bold text-[#6d28d9]">{log.class_name || '-'}</div>
                    </td>
                    <td className="font-mono text-xs font-bold text-[#0d0d0d]">{log.recipient || '-'}</td>
                    <td>
                      <div className="text-xs font-black text-[#0d0d0d]">
                        {ATT_STATUS_LABEL[log.attendance_status] || log.attendance_status || '-'}
                      </div>
                      <div className="text-[10px] font-bold uppercase text-gray-500">
                        {log.source === 'manual' ? 'Manual' : 'RFID/IoT'}
                      </div>
                    </td>
                    <td className="text-center">
                      {log.attendance?.photo_url ? (
                        <button
                          type="button"
                          onClick={() => setPhotoModal({
                            isOpen: true,
                            url: log.attendance.photo_url,
                            title: `Foto Bukti ${log.student_name}`,
                          })}
                          className="w-9 h-9 rounded-md border-2 border-black overflow-hidden bg-white hover:scale-105 transition-transform inline-flex items-center justify-center"
                          title="Lihat Foto Bukti Presensi"
                        >
                          <img src={log.attendance.photo_url} alt={log.student_name} className="w-full h-full object-cover" />
                        </button>
                      ) : (
                        <span className="text-xs font-bold text-gray-300">-</span>
                      )}
                    </td>
                    <td className="text-center">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-black bg-white text-[10px] font-black uppercase">
                        {log.channel === 'telegram' ? <Send size={10} /> : <Smartphone size={10} />}
                        {log.provider || log.channel}
                      </span>
                    </td>
                    <td className="text-center">
                      <span className={`inline-block px-2 py-0.5 rounded border text-[10px] font-black whitespace-nowrap ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </td>
                    <td className="text-xs font-semibold text-gray-600 max-w-[260px]">
                      {log.response_detail || '-'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="p-4 border-t-[2.5px] border-black flex justify-between items-center bg-white">
          <button
            type="button"
            disabled={pagination.current_page <= 1}
            onClick={() => fetchLogs(pagination.current_page - 1)}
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
            onClick={() => fetchLogs(pagination.current_page + 1)}
            className="nb-btn nb-btn-white nb-btn-sm disabled:opacity-50"
          >
            Selanjutnya
          </button>
        </div>
      </div>
      {photoModal.isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="fixed inset-0" onClick={() => setPhotoModal({ isOpen: false, url: '', title: '' })} />
          <div className="bg-[#f2ede4] w-full max-w-lg border-[4px] border-black rounded-2xl shadow-[8px_8px_0_#0d0d0d] overflow-hidden relative z-10">
            <div className="flex items-center justify-between p-4 border-b-[3px] border-black bg-white">
              <h3 className="text-base font-black text-[#0d0d0d]">{photoModal.title}</h3>
              <button
                type="button"
                onClick={() => setPhotoModal({ isOpen: false, url: '', title: '' })}
                className="w-8 h-8 flex items-center justify-center border-2 border-black rounded-md hover:bg-gray-100"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-4 bg-[#e5dfd6]">
              <img
                src={photoModal.url}
                alt={photoModal.title}
                className="w-full h-auto max-h-[60vh] object-contain rounded-xl border-[3px] border-black bg-black"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
