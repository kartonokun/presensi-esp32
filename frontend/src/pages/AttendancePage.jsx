import React, { useState, useEffect } from 'react';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { Search, Filter, Download, ArrowUpRight, ArrowDownLeft, Calendar } from 'lucide-react';
import api from '../lib/api';

const STATUS_LABELS = { present: 'HADIR', late: 'TERLAMBAT', excused: 'IZIN' };
const STATUS_BADGES = { present: 'nb-badge-green', late: 'nb-badge-yellow', excused: 'nb-badge-cyan' };

export default function AttendancePage() {
  const [records, setRecords]       = useState([]);
  const [loading, setLoading]       = useState(true);
  const [search, setSearch]         = useState('');
  const [dateFilter, setDateFilter] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [typeFilter, setTypeFilter] = useState('');

  const fetchData = () => {
    setLoading(true);
    api.get('/attendance', { params: { search, date: dateFilter, type: typeFilter } })
      .then(res => setRecords(res.data.data ?? []))
      .catch(() => setRecords([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchData(); }, [dateFilter, typeFilter]);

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
        <form onSubmit={handleSearch} className="flex gap-5 flex-wrap items-end">
          <div className="flex-1 min-w-[260px]">
            <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-2">Cari Siswa</label>
            <div className="relative">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input className="nb-input pl-10 h-[44px]" placeholder="Nama atau NISN..." value={search} onChange={e => setSearch(e.target.value)} />
            </div>
          </div>
          <div className="w-[180px]">
            <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-2">Tanggal</label>
            <div className="relative">
              <Calendar size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
              <input type="date" className="nb-input pl-10 h-[44px]" value={dateFilter} onChange={e => setDateFilter(e.target.value)} />
            </div>
          </div>
          <div className="w-[150px]">
            <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-2">Jenis</label>
            <select className="nb-input h-[44px] cursor-pointer" value={typeFilter} onChange={e => setTypeFilter(e.target.value)}>
              <option value="">Semua</option>
              <option value="in">Masuk</option>
              <option value="out">Pulang</option>
            </select>
          </div>
          <button type="submit" className="nb-btn nb-btn-primary h-[44px] px-6 text-sm">
            <Filter size={15} /> Filter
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
          <button className="nb-btn nb-btn-white py-2 px-4 text-xs">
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
                <th>Perangkat</th>
                <th>Waktu Scan</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="text-center py-16 text-gray-400 font-bold text-sm">Memuat data absensi...</td></tr>
              ) : records.length === 0 ? (
                <tr><td colSpan={7} className="text-center py-16 text-gray-400 font-bold text-sm">Tidak ada log absensi ditemukan untuk filter ini</td></tr>
              ) : records.map((r, i) => (
                <tr key={r.id}>
                  <td className="font-mono font-bold text-gray-400 text-xs text-center">{i + 1}</td>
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
                  <td className="font-bold text-sm">{r.device?.location ?? '-'}</td>
                  <td className="font-mono font-bold text-xs text-gray-500">
                    {r.scanned_at ? format(new Date(r.scanned_at), 'dd MMM yyyy, HH:mm:ss', { locale: idLocale }) : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
