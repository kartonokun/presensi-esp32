import React, { useState, useEffect } from 'react';
import { Search, Plus, Edit2, Trash2, Phone } from 'lucide-react';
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
      addToast({ type: 'success', title: 'Berhasil', message: `Data ${name} berhasil dihapus.` });
      fetchStudents();
    } catch {
      addToast({ type: 'error', title: 'Gagal', message: 'Tidak dapat menghapus data siswa.' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Search and Action Bar */}
      <div className="nb-card p-5">
        <form onSubmit={handleSearch} className="flex gap-4 items-end flex-wrap">
          <div className="flex-1 min-w-[240px]">
            <label className="text-xs font-black text-[#0d0d0d] uppercase tracking-wider block mb-1.5">Cari Siswa</label>
            <div className="relative">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                className="nb-input pl-10"
                placeholder="Nama, NISN, atau kelas..."
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
          </div>
          <button type="submit" className="nb-btn nb-btn-white py-2.5 px-5 text-sm h-[44.5px]">
            <Search size={14} /> Cari
          </button>
          <button type="button" className="nb-btn nb-btn-primary py-2.5 px-5 text-sm h-[44.5px]">
            <Plus size={14} /> Tambah Siswa
          </button>
        </form>
      </div>

      {/* Table Card */}
      <div className="nb-card overflow-hidden">
        <div className="p-5 border-b-[2.5px] border-black flex justify-between items-center bg-[#faf6ef]">
          <div>
            <div className="text-base font-extrabold text-[#0d0d0d]">Daftar Siswa</div>
            <div className="text-xs font-bold text-gray-500">{students.length} siswa terdaftar</div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="nb-table">
            <thead>
              <tr>
                <th className="w-16">No</th>
                <th>Nama Siswa</th>
                <th>NISN</th>
                <th>Kelas</th>
                <th>RFID UID</th>
                <th>No. WA Orang Tua</th>
                <th className="w-32">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="text-center py-12 text-gray-400 font-bold">Memuat data kesiswaan...</td></tr>
              ) : students.length === 0 ? (
                <tr><td colSpan={7} className="text-center py-12 text-gray-400 font-bold">Belum ada data siswa terdaftar.</td></tr>
              ) : students.map((s, i) => (
                <tr key={s.id}>
                  <td className="font-mono font-bold text-gray-400 text-xs">{i + 1}</td>
                  <td>
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-md bg-[#6d28d9] border-[2px] border-black flex items-center justify-center text-xs font-black text-white shadow-[2px_2px_0_#000] flex-shrink-0">
                        {s.name?.charAt(0).toUpperCase()}
                      </div>
                      <span className="font-extrabold text-[#0d0d0d]">{s.name}</span>
                    </div>
                  </td>
                  <td className="font-mono font-bold text-xs">{s.nisn}</td>
                  <td>
                    <span className="nb-badge nb-badge-violet">{s.class_name}</span>
                  </td>
                  <td className="font-mono font-bold text-xs text-[#6d28d9]">{s.rfid_uid}</td>
                  <td className="font-bold">
                    <div className="flex items-center gap-1.5 text-xs">
                      <Phone size={12} className="text-gray-400" />
                      {s.parent_whatsapp ?? '-'}
                    </div>
                  </td>
                  <td>
                    <div className="flex gap-2">
                      <button className="nb-btn nb-btn-white p-2 text-xs" title="Edit">
                        <Edit2 size={13} />
                      </button>
                      <button
                        className="nb-btn p-2 text-xs bg-[#f43f5e] text-white"
                        title="Hapus"
                        onClick={() => handleDelete(s.id, s.name)}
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
    </div>
  );
}
