import React, { useState, useEffect } from 'react';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { Search, Filter, Download, ArrowUpRight, ArrowDownLeft, Calendar, Camera, X } from 'lucide-react';
import api from '../lib/api';
import Skeleton from '../components/Skeleton';

const STATUS_LABELS = { present: 'HADIR', late: 'TERLAMBAT', excused: 'IZIN' };
const STATUS_BADGES = { present: 'nb-badge-green', late: 'nb-badge-yellow', excused: 'nb-badge-cyan' };

export default function AttendancePage() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1 });
  const [photoModal, setPhotoModal] = useState({ isOpen: false, url: '', title: '' });

  const fetchData = (page = 1) => {
    setLoading(true);
    api.get('/attendance', { params: { search, date: dateFilter, type: typeFilter, page } })
      .then(res => {
        setRecords(res.data.data ?? []);
        setPagination({ current_page: res.data.current_page, last_page: res.data.last_page });
      })
      .catch(() => { setRecords([]); setPagination({ current_page: 1, last_page: 1 }); })
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchData(1); }, [dateFilter, typeFilter]);


  const handleSearch = (e) => { e.preventDefault(); fetchData(); };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div>
        <h2 className="text-2xl font-black text-[#0d0d0d] tracking-tight">Data Absensi</h2>
        <p className="text-sm font-semibold text-gray-500 mt-0.5">Riwayat pemindaian RFID kehadiran siswa</p>
      </div>

      {/* Filter Card */}
      <div className="nb-card p-6">
        <div className="text-xs font-black text-[#0d0d0d] uppercase tracking-wider mb-4">🔍 Filter & Pencarian</div>
        <form onSubmit={handleSearch} className="flex gap-4 flex-wrap items-end">
          <div className="flex-1 min-w-[260px]">
            <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-2">Cari Siswa</label>
            <div className="relative">
              <input className="nb-input pl-11 h-[44px] w-full" placeholder="Nama atau NISN..." value={search} onChange={e => setSearch(e.target.value)} />
            </div>
          </div>
          <div className="w-[180px]">
            <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-2">Tanggal</label>
            <div className="relative">
              <input type="date" className="nb-input pl-11 h-[44px] w-full" value={dateFilter} onChange={e => setDateFilter(e.target.value)} />
            </div>
          </div>
          <div className="w-[150px]">
            <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-2">Jenis</label>
            <select className="nb-input h-[44px] cursor-pointer w-full" value={typeFilter} onChange={e => setTypeFilter(e.target.value)}>
              <option value="">Semua</option>
              <option value="in">Masuk</option>
              <option value="out">Pulang</option>
            </select>
          </div>
          <button type="submit" className="nb-btn nb-btn-primary nb-btn-sm h-[44px]">
            <Filter size={14} /> Filter
          </button>
        </form>
      </div>

      {/* Table Card */}
      <div className="nb-card overflow-hidden">
        <div className="px-6 py-5 border-b-[2.5px] border-black flex justify-between items-center bg-[#faf6ef]">
          <div>
            <div className="text-base font-extrabold text-[#0d0d0d]">Log Kehadiran</div>
            <div className="text-xs font-bold text-gray-500">{records.length} record ditemukan</div>
          </div>
          <button className="nb-btn nb-btn-white nb-btn-sm">
            <Download size={14} /> Export CSV
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="nb-table">
            <thead>
              <tr>
                <th className="w-14 text-center">#</th>
                <th>Nama Siswa</th>
                <th>Kelas</th>
                <th>Jenis</th>
                <th>Status</th>
                <th>Foto</th>
                <th>Perangkat</th>
                <th>Waktu Scan</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <Skeleton.Table cols={8} rows={6} />
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-0">
                    <div className="flex flex-col items-center text-center justify-center min-h-[300px] p-8">
                      <div className="w-20 h-20 bg-[#6d28d9] border-[3px] border-black shadow-[4px_4px_0_#000] rounded-2xl flex items-center justify-center mb-5">
                        <Calendar size={36} className="text-white" />
                      </div>
                      <h3 className="text-xl font-black text-[#0d0d0d] mb-2">Belum Ada Log Absensi</h3>
                      <p className="text-gray-500 font-bold text-sm max-w-sm mb-6">
                        Belum ada riwayat pemindaian RFID pada tanggal atau filter pencarian yang Anda pilih.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : records.map((r, i) => (
                <tr key={r.id}>
                  <td className="font-mono font-bold text-gray-400 text-xs text-center">{(pagination.current_page - 1) * 10 + i + 1}</td>
                  <td>
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-md bg-[#6d28d9] border-[2px] border-black flex items-center justify-center text-[10px] font-black text-white shadow-[2px_2px_0_#000] flex-shrink-0">
                        {r.student?.name?.charAt(0).toUpperCase() ?? '?'}
                      </div>
                      <span className="font-extrabold text-[#0d0d0d] text-sm">{r.student?.name ?? '-'}</span>
                    </div>
                  </td>
                  <td><span className="nb-badge nb-badge-violet text-[10px]">{r.student?.class_name ?? '-'}</span></td>
                  <td>
                    <span className={`nb-badge text-[10px] ${r.type === 'in' ? 'nb-badge-green' : 'nb-badge-blue'}`}>
                      {r.type === 'in' ? <><ArrowUpRight size={10} /> Masuk</> : <><ArrowDownLeft size={10} /> Pulang</>}
                    </span>
                  </td>
                  <td><span className={`nb-badge text-[10px] ${STATUS_BADGES[r.status]}`}>{STATUS_LABELS[r.status]}</span></td>
                  <td>
                    {r.photo_url ? (
                      <button
                        onClick={() => setPhotoModal({ isOpen: true, url: r.photo_url, title: `Foto ${r.student?.name} (${r.type === 'in' ? 'Masuk' : 'Pulang'})` })}
                        className="w-8 h-8 rounded border-2 border-black bg-white hover:bg-[#ffed4a] hover:-translate-y-0.5 hover:shadow-[2px_2px_0_#0d0d0d] transition-all flex items-center justify-center text-black"
                        title="Lihat Foto Absen"
                      >
                        <Camera size={14} />
                      </button>
                    ) : (
                      <span className="text-gray-300 font-bold text-xs">-</span>
                    )}
                  </td>
                  <td className="font-bold text-sm">{r.device?.location ?? '-'}</td>
                  <td className="font-mono font-bold text-xs text-gray-500">
                    {r.scanned_at ? format(new Date(r.scanned_at), 'dd MMM yyyy, HH:mm:ss', { locale: idLocale }) : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        
        {/* Pagination Controls */}
        <div className="p-4 border-t-[2.5px] border-black flex justify-between items-center bg-white">
          <button 
            disabled={pagination.current_page === 1}
            onClick={() => fetchData(pagination.current_page - 1)}
            className="nb-btn nb-btn-white nb-btn-sm"
          >Sebelumnya</button>
          <span className="font-black text-sm">Halaman {pagination.current_page} dari {pagination.last_page}</span>
          <button 
            disabled={pagination.current_page === pagination.last_page}
            onClick={() => fetchData(pagination.current_page + 1)}
            className="nb-btn nb-btn-white nb-btn-sm"
          >Selanjutnya</button>
        </div>
      </div>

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
