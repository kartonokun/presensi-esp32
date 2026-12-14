import React, { useState, useEffect } from 'react';
import { Plus, Search, Edit2, Trash2, Key, Users as UsersIcon, Loader2, ShieldAlert, Eye, EyeOff } from 'lucide-react';
import api from '../lib/api';
import { useToast } from '../contexts/ToastContext';
import Skeleton from '../components/Skeleton';
import { useAuth } from '../contexts/AuthContext';

export default function UsersPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const { addToast } = useToast();
  const { user: currentUser } = useAuth();

  const ROLE_LABELS = {
    admin: 'Administrator',
    wali_kelas: 'Wali Kelas',
    guru_bk: 'Guru BK',
    guru_piket: 'Guru Piket',
  };

  const ROLE_BADGE_CLASSES = {
    admin: 'bg-blue-100 border-blue-600 text-blue-800',
    wali_kelas: 'bg-amber-100 border-amber-600 text-amber-800',
    guru_bk: 'bg-emerald-100 border-emerald-600 text-emerald-800',
    guru_piket: 'bg-cyan-100 border-cyan-600 text-cyan-800',
  };

  const [formModal, setFormModal] = useState({
    isOpen: false,
    mode: 'add',
    userId: null,
    formData: { name: '', email: '', password: '', role: 'admin', assigned_class: '' }
  });

  const fetchUsers = async () => {
    try {
      const res = await api.get('/users');
      setUsers(res.data);
    } catch (err) {
      addToast({ type: 'error', title: 'Gagal', message: 'Gagal memuat data pengguna' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const openAddModal = () => {
    setFormModal({
      isOpen: true,
      mode: 'add',
      userId: null,
      formData: { name: '', email: '', password: '', role: 'admin', assigned_class: '' }
    });
  };

  const openEditModal = (user) => {
    setFormModal({
      isOpen: true,
      mode: 'edit',
      userId: user.id,
      formData: {
        name: user.name,
        email: user.email,
        password: '',
        role: user.role || 'admin',
        assigned_class: user.assigned_class || '',
      }
    });
  };

  const handleFormChange = (e) => {
    setFormModal(prev => ({
      ...prev,
      formData: { ...prev.formData, [e.target.name]: e.target.value }
    }));
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    const { mode, userId, formData } = formModal;

    try {
      if (mode === 'add') {
        await api.post('/users', formData);
        addToast({ type: 'success', title: 'Berhasil', message: 'Pengguna ditambahkan' });
      } else {
        await api.put(`/users/${userId}`, formData);
        addToast({ type: 'success', title: 'Berhasil', message: 'Data pengguna diperbarui' });
      }
      setFormModal(prev => ({ ...prev, isOpen: false }));
      fetchUsers();
    } catch (err) {
      addToast({ type: 'error', title: 'Gagal', message: err.response?.data?.message || 'Gagal menyimpan data' });
    }
  };

  const handleDelete = async (id) => {
    if (id === currentUser.id) {
      addToast({ type: 'error', title: 'Ditolak', message: 'Anda tidak dapat menghapus akun Anda sendiri' });
      return;
    }

    if (!window.confirm('Yakin ingin menghapus admin ini?')) return;
    try {
      await api.delete(`/users/${id}`);
      addToast({ type: 'success', title: 'Terhapus', message: 'Pengguna berhasil dihapus' });
      fetchUsers();
    } catch (err) {
      addToast({ type: 'error', title: 'Gagal', message: err.response?.data?.message || 'Gagal menghapus pengguna' });
    }
  };

  const filteredUsers = users.filter(u => 
    u.name.toLowerCase().includes(search.toLowerCase()) || 
    u.email.toLowerCase().includes(search.toLowerCase())
  );

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex justify-between">
          <div className="space-y-2">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-4 w-64" />
          </div>
          <Skeleton className="h-10 w-32" />
        </div>
        <div className="nb-card p-6"><Skeleton className="h-10 w-full" /></div>
        <div className="nb-card overflow-hidden">
          <table className="w-full">
            <tbody>
              <Skeleton.Table rows={5} />
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-[#0d0d0d] tracking-tight">Manajemen Pengguna</h2>
          <p className="text-sm font-semibold text-gray-500 mt-0.5">Kelola akun administrator untuk dashboard ini</p>
        </div>
        
        <button onClick={openAddModal} className="nb-btn nb-btn-primary nb-btn-md">
          <Plus size={15} /> Tambah Admin
        </button>
      </div>

      {/* Warning Box */}
      <div className="bg-[#facc15] border-[2.5px] border-black p-4 rounded-lg flex gap-3 text-sm font-bold text-[#0d0d0d] shadow-[4px_4px_0_#0d0d0d]">
        <ShieldAlert size={20} className="text-black flex-shrink-0" />
        <p>Hanya berikan akses kepada guru atau staf tata usaha yang berwenang. Admin memiliki kontrol penuh atas sistem presensi.</p>
      </div>

      {/* Search Card */}
      <div className="nb-card p-4 sm:p-6">
        <div className="flex gap-4 items-end flex-wrap">
          <div className="flex-1 min-w-0 w-full">
            <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-2">Cari Admin</label>
            <div className="relative">
              <input className="nb-input pl-4 h-[44px] w-full" placeholder="Cari berdasarkan nama atau email..." value={search} onChange={e => setSearch(e.target.value)} />
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Cards (< md) */}
      <div className="md:hidden space-y-3">
        {filteredUsers.length > 0 ? (
          filteredUsers.map((u) => (
            <div key={u.id} className="nb-card p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-black text-sm text-[#0d0d0d] break-words">{u.name}</span>
                    {u.id === currentUser.id && (
                      <span className="nb-badge bg-green-200 border-green-700 text-green-800 text-[9px]">ANDA</span>
                    )}
                  </div>
                  <div className="text-xs font-semibold text-gray-600 break-all mt-0.5">{u.email}</div>
                </div>
                <span className={`nb-badge flex-shrink-0 ${ROLE_BADGE_CLASSES[u.role || 'admin'] || ROLE_BADGE_CLASSES.admin}`}>
                  {ROLE_LABELS[u.role || 'admin'] || 'Administrator'}
                  {u.role === 'wali_kelas' && u.assigned_class ? ` (${u.assigned_class})` : ''}
                </span>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-black/10">
                <button onClick={() => openEditModal(u)} className="nb-btn nb-btn-white nb-btn-xs">
                  <Edit2 size={13} /> Edit
                </button>
                {u.id !== currentUser.id && (
                  <button onClick={() => handleDelete(u.id)} className="nb-btn nb-btn-rose nb-btn-xs">
                    <Trash2 size={13} /> Hapus
                  </button>
                )}
              </div>
            </div>
          ))
        ) : (
          <div className="nb-card p-8 text-center text-sm font-bold text-gray-400">
            Tidak ada data pengguna ditemukan.
          </div>
        )}
      </div>

      {/* Desktop Table (>= md) */}
      <div className="nb-card overflow-hidden hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b-[2.5px] border-black bg-[#e5dfd6]">
                <th className="p-4 text-xs font-black text-[#0d0d0d] uppercase tracking-wider w-16 text-center">No</th>
                <th className="p-4 text-xs font-black text-[#0d0d0d] uppercase tracking-wider">Nama Lengkap</th>
                <th className="p-4 text-xs font-black text-[#0d0d0d] uppercase tracking-wider">Email</th>
                <th className="p-4 text-xs font-black text-[#0d0d0d] uppercase tracking-wider text-center w-28">Status</th>
                <th className="p-4 text-xs font-black text-[#0d0d0d] uppercase tracking-wider text-center w-28">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y-[2px] divide-black/10 bg-white">
              {filteredUsers.length > 0 ? (
                filteredUsers.map((u, i) => (
                  <tr key={u.id} className="hover:bg-gray-50 transition-colors group">
                    <td className="p-4 text-sm font-bold text-gray-500 text-center">{i + 1}</td>
                    <td className="p-4 text-sm font-bold text-[#0d0d0d]">
                      <div className="flex items-center gap-2">
                        {u.id === currentUser.id && <span className="nb-badge bg-green-200 border-green-700 text-green-800 text-[9px]">ANDA</span>}
                        <span>{u.name}</span>
                      </div>
                    </td>
                    <td className="p-4 text-sm font-semibold text-gray-600 break-all">{u.email}</td>
                    <td className="p-4 text-center">
                      <span className={`nb-badge ${ROLE_BADGE_CLASSES[u.role || 'admin'] || ROLE_BADGE_CLASSES.admin}`}>
                        {ROLE_LABELS[u.role || 'admin'] || 'Administrator'}
                        {u.role === 'wali_kelas' && u.assigned_class ? ` · ${u.assigned_class}` : ''}
                      </span>
                    </td>
                    <td className="p-4">
                      <div className="flex items-center justify-center gap-2 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                        <button onClick={() => openEditModal(u)} className="p-1.5 rounded bg-white border-[2px] border-black hover:bg-[#ffed4a] hover:-translate-y-0.5 hover:shadow-[2px_2px_0_#0d0d0d] transition-all text-black">
                          <Edit2 size={14} />
                        </button>
                        {u.id !== currentUser.id && (
                          <button onClick={() => handleDelete(u.id)} className="p-1.5 rounded bg-white border-[2px] border-black hover:bg-[#f43f5e] hover:text-white hover:-translate-y-0.5 hover:shadow-[2px_2px_0_#0d0d0d] transition-all text-black">
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5" className="p-8 text-center text-sm font-bold text-gray-400">
                    Tidak ada data pengguna ditemukan.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Form Modal */}
      {formModal.isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="fixed inset-0" onClick={() => setFormModal(prev => ({ ...prev, isOpen: false }))} />
          
          <div className="bg-[#f2ede4] w-full max-w-md max-h-[90vh] flex flex-col border-[4px] border-black rounded-2xl shadow-[8px_8px_0_#0d0d0d] overflow-hidden relative z-10 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between p-5 border-b-[3px] border-black bg-white flex-shrink-0">
              <h3 className="text-xl font-black text-[#0d0d0d]">
                {formModal.mode === 'add' ? 'Tambah Pengguna Baru' : 'Edit Data Pengguna'}
              </h3>
            </div>
            
            <form onSubmit={handleFormSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-gray-600">Nama Lengkap</label>
                <input 
                  type="text" 
                  name="name"
                  value={formModal.formData.name}
                  onChange={handleFormChange}
                  required
                  className="nb-input"
                  placeholder="Budi Santoso"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-gray-600">Alamat Email</label>
                <input 
                  type="email" 
                  name="email"
                  value={formModal.formData.email}
                  onChange={handleFormChange}
                  required
                  className="nb-input"
                  placeholder="admin@sekolah.id"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-gray-600">Hak Akses / Peran</label>
                <select
                  name="role"
                  value={formModal.formData.role}
                  onChange={handleFormChange}
                  className="nb-input"
                >
                  <option value="admin">Administrator</option>
                  <option value="wali_kelas">Wali Kelas</option>
                  <option value="guru_bk">Guru BK</option>
                  <option value="guru_piket">Guru Piket</option>
                </select>
              </div>

              {formModal.formData.role === 'wali_kelas' && (
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-gray-600">Kelas Binaan (Wali Kelas)</label>
                  <input
                    type="text"
                    name="assigned_class"
                    value={formModal.formData.assigned_class}
                    onChange={handleFormChange}
                    required
                    className="nb-input"
                    placeholder="Contoh: XI TKJ 1"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-gray-600">
                  Password {formModal.mode === 'edit' && <span className="text-gray-400">(Kosongkan jika tidak ingin diubah)</span>}
                </label>
                <div className="relative flex items-center">
                  <Key size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 z-10" />
                  <input 
                    type={showPwd ? 'text' : 'password'} 
                    name="password"
                    id="user-password-input"
                    value={formModal.formData.password}
                    onChange={handleFormChange}
                    required={formModal.mode === 'add'}
                    minLength={8}
                    pattern="^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$"
                    title="Minimal 8 karakter, harus mengandung huruf besar, huruf kecil, angka, dan simbol (@$!%*?&)"
                    className="nb-input !pl-9 pr-[100px]"
                    placeholder="Min 8 kar (A-Z, a-z, 0-9, simbol)"
                  />
                  <div className="absolute right-2 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setShowPwd(!showPwd)}
                      className="p-1.5 rounded-md hover:bg-gray-100 text-gray-500 hover:text-black transition-colors"
                      title={showPwd ? "Sembunyikan Password" : "Lihat Password"}
                    >
                      {showPwd ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789@$!%*?&';
                        let pass = '';
                        // Ensure at least one of each required type
                        pass += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[Math.floor(Math.random() * 26)];
                        pass += 'abcdefghijklmnopqrstuvwxyz'[Math.floor(Math.random() * 26)];
                        pass += '0123456789'[Math.floor(Math.random() * 10)];
                        pass += '@$!%*?&'[Math.floor(Math.random() * 7)];
                        // Fill the rest
                        for(let i = 0; i < 8; i++) pass += chars[Math.floor(Math.random() * chars.length)];
                        // Shuffle it
                        pass = pass.split('').sort(() => 0.5 - Math.random()).join('');
                        setFormModal(prev => ({ ...prev, formData: { ...prev.formData, password: pass } }));
                        
                        // Briefly change type to text to show generated password
                        const input = document.getElementById('user-password-input');
                        if (input) {
                          input.type = 'text';
                          setTimeout(() => { if(input) input.type = 'password'; }, 3000);
                        }
                      }}
                      className="p-1.5 rounded-md hover:bg-gray-100 text-gray-500 hover:text-black transition-colors"
                      title="Generate Password Kuat"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (formModal.formData.password) {
                          navigator.clipboard.writeText(formModal.formData.password);
                          addToast({ type: 'success', title: 'Tersalin', message: 'Password disalin ke clipboard' });
                        }
                      }}
                      className="p-1.5 rounded-md hover:bg-gray-100 text-gray-500 hover:text-black transition-colors"
                      title="Copy Password"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
                    </button>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t-[2.5px] border-black flex justify-end gap-3">
                <button 
                  type="button"
                  onClick={() => setFormModal(prev => ({ ...prev, isOpen: false }))}
                  className="nb-btn border-2 border-black bg-white hover:bg-gray-100 text-black text-sm px-4 py-2 font-black shadow-[3px_3px_0_#0d0d0d]"
                >
                  Batal
                </button>
                <button 
                  type="submit"
                  className="nb-btn nb-btn-primary text-sm px-4 py-2 font-black shadow-[3px_3px_0_#0d0d0d]"
                >
                  {formModal.mode === 'add' ? 'Simpan' : 'Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
