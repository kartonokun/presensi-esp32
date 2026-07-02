import React, { useState, useEffect } from 'react';
import { Search, Plus, Edit2, Trash2, Phone, UserCheck } from 'lucide-react';
import api from '../lib/api';
import { useToast } from '../contexts/ToastContext';

export default function StudentsPage() {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const { addToast } = useToast();

  const fetchStudents = () => {
    setLoading(true);
    api.get('/students', { params: { search } })
      .then(res => setStudents(res.data.data ?? []))
      .catch(() => setStudents([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchStudents(); }, []);

  const handleSearch = (e) => { e.preventDefault(); fetchStudents(); };

  const handleDelete = async (id, name) => {
    if (!confirm(`Hapus data siswa "${name}"?`)) return;
    try {
      await api.delete(`/students/${id}`);
      addToast({ type: 'success', title: 'Berhasil', message: `Data ${name} dihapus.` });
      fetchStudents();
    } catch {
      addToast({ type: 'error', title: 'Gagal', message: 'Tidak dapat menghapus data siswa.' });
    }
  };

  return (
    <div className="page-content">
      <div className="card" style={{ marginBottom: 24 }}>
        <form onSubmit={handleSearch} style={{ display: 'flex', gap: 12, alignItems: 'flex-end' }}>
          <div className="input-group" style={{ flex: 1 }}>
            <label className="input-label">Cari Siswa</label>
            <div style={{ position: 'relative' }}>
              <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input className="input" style={{ paddingLeft: 38 }} placeholder="Nama, NISN, atau kelas..." value={search} onChange={e => setSearch(e.target.value)} />
            </div>
          </div>
          <button type="submit" className="btn btn-secondary" style={{ alignSelf: 'flex-end' }}>
            <Search size={14} /> Cari
          </button>
          <button type="button" className="btn btn-primary" style={{ alignSelf: 'flex-end' }}>
            <Plus size={14} /> Tambah Siswa
          </button>
        </form>
      </div>

      <div className="card" style={{ padding: 0 }}>
        <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border-subtle)' }}>
          <div className="section-title">Daftar Siswa</div>
          <div className="section-subtitle">{students.length} siswa terdaftar</div>
        </div>
        <div className="table-wrapper" style={{ border: 'none', borderRadius: 0 }}>
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Nama Siswa</th>
                <th>NISN</th>
                <th>Kelas</th>
                <th>RFID UID</th>
                <th>No. WA Orang Tua</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>Memuat data...</td></tr>
              ) : students.length === 0 ? (
                <tr><td colSpan={7} style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>Belum ada data siswa. Tambahkan data pertama!</td></tr>
              ) : students.map((s, i) => (
                <tr key={s.id}>
                  <td style={{ color: 'var(--text-muted)', fontFamily: 'JetBrains Mono, monospace', fontSize: 12 }}>{i + 1}</td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{ width: 32, height: 32, borderRadius: 'var(--radius-sm)', background: 'linear-gradient(135deg, var(--accent-violet), var(--accent-indigo))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, color: 'white', flexShrink: 0 }}>
                        {s.name?.charAt(0).toUpperCase()}
                      </div>
                      <span className="td-primary">{s.name}</span>
                    </div>
                  </td>
                  <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 12 }}>{s.nisn}</td>
                  <td><span className="badge" style={{ background: 'rgba(79, 70, 229, 0.1)', color: '#818cf8', border: '1px solid rgba(79, 70, 229, 0.2)' }}>{s.class_name}</span></td>
                  <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 12, color: 'var(--accent-cyan)' }}>{s.rfid_uid}</td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13 }}>
                      <Phone size={12} color="var(--text-muted)" />
                      {s.parent_whatsapp ?? '-'}
                    </div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button className="btn btn-secondary btn-sm btn-icon" title="Edit">
                        <Edit2 size={14} />
                      </button>
                      <button className="btn btn-sm btn-icon" style={{ background: 'rgba(244, 63, 94, 0.1)', color: 'var(--accent-rose)', border: '1px solid rgba(244, 63, 94, 0.2)' }} title="Hapus" onClick={() => handleDelete(s.id, s.name)}>
                        <Trash2 size={14} />
                      </button>
                    </div>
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
