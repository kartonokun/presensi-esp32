import React, { useState, useEffect } from 'react';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { Search, Filter, Download, ArrowUpRight, ArrowDownLeft } from 'lucide-react';
import api from '../lib/api';

const STATUS_LABELS = { present: 'HADIR', late: 'TERLAMBAT', excused: 'IZIN' };
const STATUS_BADGES = { present: 'nb-badge-green', late: 'nb-badge-yellow', excused: 'nb-badge-cyan' };

export default function AttendancePage() {
  const [records, setRecords]     = useState([]);
  const [loading, setLoading]     = useState(true);
  const [search, setSearch]       = useState('');
  const [dateFilter, setDateFilter] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [typeFilter, setTypeFilter] = useState('');

  const fetchData = () => {
    setLoading(true);
    api.get('/attendance', { params: { search, date: dateFilter, type: typeFilter } })
      .then(res => setRecords(res.data.data ?? []))
      .catch(() => setRecords([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchData();
  }, [dateFilter, typeFilter]);

  const handleSearch = (e) => {
    e.preventDefault();
    fetchData();
  };

  return (
    <div className="space-y-6">
      {/* Filter Card */}
      <div className="nb-card p-5">
        <form onSubmit={handleSearch} className="flex gap-4 flex-wrap items-end">
          <div className="flex-1 min-w-[240px]">
            <label className="text-xs font-black text-[#0d0d0d] uppercase tracking-wider block mb-1.5">Cari Siswa</label>
            <div className="relative">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                className="nb-input pl-10"
                placeholder="Nama atau NISN..."
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
          </div>
          <div className="w-[160px]">
            <label className="text-xs font-black text-[#0d0d0d] uppercase tracking-wider block mb-1.5">Tanggal</label>
            <input
              type="date"
              className="nb-input"
              value={dateFilter}
              onChange={e => setDateFilter(e.target.value)}
            />
          </div>
          <div className="w-[140px]">
            <label className="text-xs font-black text-[#0d0d0d] uppercase tracking-wider block mb-1.5">Jenis</label>
            <select className="nb-input cursor-pointer" value={typeFilter} onChange={e => setTypeFilter(e.target.value)}>
              <option value="">Semua</option>
              <option value="in">Masuk</option>
              <option value="out">Pulang</option>
            </select>
          </div>
          <button type="submit" className="nb-btn nb-btn-primary py-2.5 px-5 text-sm h-[44.5px]">
            <Filter size={15} /> Filter
          </button>
        </form>
      </div>

      {/* Table Card */}
      <div className="nb-card overflow-hidden">
        <div className="p-5 border-b-[2.5px] border-black flex justify-between items-center bg-[#faf6ef]">
          <div>
            <div className="text-base font-extrabold text-[#0d0d0d]">Data Absensi</div>
            <div className="text-xs font-bold text-gray-500">{records.length} record ditemukan</div>
          </div>
          <button className="nb-btn nb-btn-white py-2 px-3 text-xs">
            <Download size={14} /> Export CSV
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="nb-table">
            <thead>
              <tr>
                <th className="w-16">No</th>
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
                <tr>
                  <td colSpan={7} className="text-center py-12 text-gray-400 font-bold">
                    Memuat data kesiswaan...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-gray-400 font-bold">
                    Tidak ada log absensi terdeteksi
                  </td>
                </tr>
              ) : (
                records.map((r, i) => (
                  <tr key={r.id}>
                    <td className="font-mono font-bold text-gray-400 text-xs">{i + 1}</td>
                    <td className="font-extrabold text-[#0d0d0d]">{r.student?.name ?? '-'}</td>
                    <td className="font-bold">{r.student?.class_name ?? '-'}</td>
                    <td>
                      <span className={`nb-badge ${r.type === 'in' ? 'nb-badge-green' : 'nb-badge-blue'}`}>
                        {r.type === 'in' ? <ArrowUpRight size={10} /> : <ArrowDownLeft size={10} />}
                        {r.type === 'in' ? 'Masuk' : 'Pulang'}
                      </span>
                    </td>
                    <td>
                      <span className={`nb-badge ${STATUS_BADGES[r.status]}`}>
                        {STATUS_LABELS[r.status]}
                      </span>
                    </td>
                    <td className="font-bold">{r.device?.location ?? '-'}</td>
                    <td className="font-mono font-bold text-xs text-gray-500">
                      {r.scanned_at ? format(new Date(r.scanned_at), 'dd MMM yyyy, HH:mm:ss', { locale: idLocale }) : '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
