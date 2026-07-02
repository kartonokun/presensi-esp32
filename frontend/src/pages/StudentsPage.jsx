import React, { useState, useEffect } from 'react';
import { Search, Plus, Edit2, Trash2, Phone, Users } from 'lucide-react';
import api from '../lib/api';
import { useToast } from '../contexts/ToastContext';
import ConfirmModal from '../components/ConfirmModal';
import Skeleton from '../components/Skeleton';

export default function StudentsPage() {
  const [students, setStudents] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [search, setSearch]     = useState('');
  const { addToast }            = useToast();

  // Confirm Modal state
  const [deleteModal, setDeleteModal] = useState({
    isOpen: false,
    studentId: null,
    studentName: ''
  });

  const fetchStudents = () => {
    setLoading(true);
    api.get('/students', { params: { search } })
      .then(res => setStudents(res.data.data ?? []))
      .catch(() => setStudents([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchStudents(); }, []);

  const handleSearch = (e) => { e.preventDefault(); fetchStudents(); };

  const openDeleteModal = (id, name) => {
    setDeleteModal({
      isOpen: true,
      studentId: id,
      studentName: name
    });
  };

  const handleDeleteConfirm = async () => {
    const id = deleteModal.studentId;
    const name = deleteModal.studentName;
    try {
      await api.delete(`/students/${id}`);
      addToast({ type: 'success', title: 'Berhasil', message: `Data ${name} berhasil dihapus.` });
      fetchStudents();
    } catch {
      addToast({ type: 'error', title: 'Gagal', message: 'Tidak dapat menghapus data siswa.' });
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-black text-[#0d0d0d] tracking-tight">Manajemen Siswa</h2>
          <p className="text-sm font-semibold text-gray-500 mt-0.5">Kelola data siswa, RFID UID, dan informasi orang tua</p>
        </div>
        <button className="nb-btn nb-btn-primary nb-btn-md">
          <Plus size={15} /> Tambah Siswa
        </button>
      </div>

      {/* Search Card */}
      <div className="nb-card p-6">
        <form onSubmit={handleSearch} className="flex gap-5 items-end">
          <div className="flex-1 min-w-[280px]">
            <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-2">Cari Siswa</label>
            <div className="relative">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input className="nb-input pl-10 h-[44px]" placeholder="Nama, NISN, atau kelas..." value={search} onChange={e => setSearch(e.target.value)} />
            </div>
          </div>
          <button type="submit" className="nb-btn nb-btn-white nb-btn-sm">
            <Search size={14} /> Cari
          </button>
        </form>
      </div>

      {/* Table Card */}
      <div className="nb-card overflow-hidden">
        <div className="px-6 py-5 border-b-[2.5px] border-black flex justify-between items-center bg-[#faf6ef]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-[#6d28d9] border-[2px] border-black shadow-[2px_2px_0_#000] rounded-md flex items-center justify-center">
              <Users size={16} className="text-white" />
            </div>
            <div>
              <div className="text-base font-extrabold text-[#0d0d0d]">Daftar Siswa</div>
              <div className="text-xs font-bold text-gray-500">{students.length} siswa terdaftar</div>
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="nb-table">
            <thead>
              <tr>
                <th className="w-14 text-center">#</th>
                <th>Nama Siswa</th>
                <th>NISN</th>
                <th>Kelas</th>
                <th>RFID UID</th>
                <th>No. WA Orang Tua</th>
                <th className="w-28 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <Skeleton.Table cols={7} rows={5} />
              ) : students.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-0">
                    <div className="flex flex-col items-center text-center justify-center min-h-[300px] p-8">
                      <div className="w-20 h-20 bg-[#ffed4a] border-[3px] border-black shadow-[4px_4px_0_#000] rounded-2xl flex items-center justify-center mb-5">
                        <Users size={36} className="text-[#0d0d0d]" />
                      </div>
                      <h3 className="text-xl font-black text-[#0d0d0d] mb-2">Belum Ada Data Siswa</h3>
                      <p className="text-gray-500 font-bold text-sm max-w-sm mb-6">
                        Data siswa masih kosong. Silakan tambah data siswa untuk mulai merekam absensi menggunakan kartu RFID.
                      </p>
                      <button className="nb-btn nb-btn-primary nb-btn-xl">
                        <Plus size={18} /> Tambah Data Siswa
                      </button>
                    </div>
                  </td>
                </tr>
              ) : students.map((s, i) => (
                <tr key={s.id}>
                  <td className="font-mono font-bold text-gray-400 text-xs text-center">{i + 1}</td>
                  <td>
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-md bg-[#6d28d9] border-[2px] border-black flex items-center justify-center text-xs font-black text-white shadow-[2px_2px_0_#000] flex-shrink-0">
                        {s.name?.charAt(0).toUpperCase()}
                      </div>
                      <span className="font-extrabold text-[#0d0d0d] text-sm">{s.name}</span>
                    </div>
                  </td>
                  <td className="font-mono font-bold text-xs">{s.nisn}</td>
                  <td><span className="nb-badge nb-badge-violet text-[10px]">{s.class_name}</span></td>
                  <td className="font-mono font-bold text-xs text-[#6d28d9]">{s.rfid_uid}</td>
                  <td>
                    <div className="flex items-center gap-1.5 font-bold text-sm">
                      <Phone size={13} className="text-gray-400" />
                      {s.parent_whatsapp ?? '-'}
                    </div>
                  </td>
                  <td>
                    <div className="flex gap-2 justify-center">
                      <button className="nb-btn nb-btn-white nb-btn-icon-sm" title="Edit"><Edit2 size={13} /></button>
                      <button className="nb-btn nb-btn-rose nb-btn-icon-sm" title="Hapus" onClick={() => openDeleteModal(s.id, s.name)}><Trash2 size={13} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        isOpen={deleteModal.isOpen}
        onClose={() => setDeleteModal({ ...deleteModal, isOpen: false })}
        onConfirm={handleDeleteConfirm}
        title="Hapus Siswa"
        message={`Apakah Anda yakin ingin menghapus data siswa "${deleteModal.studentName}"? Riwayat absensi siswa ini juga akan ikut terhapus.`}
        confirmText="Ya, Hapus"
        cancelText="Batal"
        type="danger"
      />
    </div>
  );
}
