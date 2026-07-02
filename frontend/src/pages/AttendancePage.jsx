import React, { useState, useEffect } from 'react';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { Search, Filter, Download, ArrowUpRight, ArrowDownLeft } from 'lucide-react';
import api from '../lib/api';

const STATUS_LABELS = { present: '✅ Hadir', late: '⚠️ Terlambat', excused: '📝 Izin' };
const STATUS_CLASS = { present: 'badge-present', late: 'badge-late', excused: 'badge-excused' };

export default function AttendancePage() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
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
    <div className="page-content">
      {/* Filter Bar */}
      <div className="card" style={{ marginBottom: 24 }}>
        <form onSubmit={handleSearch} style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div className="input-group" style={{ flex: '2 1 220px' }}>
            <label className="input-label">Cari Siswa</label>
            <div style={{ position: 'relative' }}>
              <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                className="input"
                style={{ paddingLeft: 38 }}
                placeholder="Nama atau NISN..."
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
          </div>
          <div className="input-group" style={{ flex: '1 1 160px' }}>
            <label className="input-label">Tanggal</label>
            <input
              type="date"
              className="input"
              value={dateFilter}
              onChange={e => setDateFilter(e.target.value)}
            />
          </div>
          <div className="input-group" style={{ flex: '1 1 140px' }}>
            <label className="input-label">Jenis</label>
            <select className="input" value={typeFilter} onChange={e => setTypeFilter(e.target.value)}>
              <option value="">Semua</option>
              <option value="in">Masuk</option>
              <option value="out">Pulang</option>
            </select>
          </div>
          <button type="submit" className="btn btn-primary" style={{ alignSelf: 'flex-end' }}>
            <Filter size={15} /> Filter
          </button>
        </form>
      </div>

      {/* Table */}
      <div className="card" style={{ padding: 0 }}>
        <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div className="section-title">Data Absensi</div>
            <div className="section-subtitle">{records.length} record ditemukan</div>
          </div>
          <button className="btn btn-secondary btn-sm">
            <Download size={14} /> Export
          </button>
        </div>
        <div className="table-wrapper" style={{ border: 'none', borderRadius: 0 }}>
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Siswa</th>
                <th>Kelas</th>
                <th>Jenis</th>
                <th>Status</th>
                <th>Perangkat</th>
                <th>Waktu Scan</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>Memuat data...</td></tr>
              ) : records.length === 0 ? (
                <tr><td colSpan={7} style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>Tidak ada data absensi</td></tr>
              ) : records.map((r, i) => (
                <tr key={r.id}>
                  <td style={{ color: 'var(--text-muted)', fontFamily: 'JetBrains Mono, monospace', fontSize: 12 }}>{i + 1}</td>
                  <td className="td-primary">{r.student?.name ?? '-'}</td>
                  <td>{r.student?.class_name ?? '-'}</td>
                  <td>
                    <span className={`badge ${r.type === 'in' ? 'badge-in' : 'badge-out'}`}>
                      {r.type === 'in' ? <ArrowUpRight size={11} /> : <ArrowDownLeft size={11} />}
                      {r.type === 'in' ? 'Masuk' : 'Pulang'}
                    </span>
                  </td>
                  <td>
                    <span className={`badge ${STATUS_CLASS[r.status]}`}>
                      {STATUS_LABELS[r.status]}
                    </span>
                  </td>
                  <td>{r.device?.location ?? '-'}</td>
                  <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 12 }}>
                    {r.scanned_at ? format(new Date(r.scanned_at), 'dd MMM, HH:mm:ss', { locale: idLocale }) : '-'}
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
