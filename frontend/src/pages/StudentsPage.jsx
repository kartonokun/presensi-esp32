import React, { useState, useEffect, useRef } from 'react';
import { Search, Plus, Edit2, Trash2, Phone, Users, Download, Upload, X, Loader2, Wifi, WifiOff, ScanLine, ScanFace, CheckCircle2 } from 'lucide-react';
import api from '../lib/api';
import echo from '../lib/echo';
import { useToast } from '../contexts/ToastContext';
import ConfirmModal from '../components/ConfirmModal';
import Skeleton from '../components/Skeleton';

export default function StudentsPage() {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const { addToast } = useToast();

  // Device selector for RFID scan registration
  const [devices, setDevices] = useState([]);
  const [scanDeviceId, setScanDeviceId] = useState(''); // '' = no filter (manual only)
  const [waitingForScan, setWaitingForScan] = useState(false);
  const scanDeviceIdRef = useRef('');

  // Form Modal state
  const [formModal, setFormModal] = useState({
    isOpen: false,
    mode: 'add', // 'add' or 'edit'
    studentId: null,
    formData: {
      name: '',
      nisn: '',
      class_name: '',
      rfid_uid: '',
      parent_whatsapp: '',
    },
    errors: {}
  });

  // Import CSV Modal state
  const [importModal, setImportModal] = useState({
    isOpen: false,
    file: null,
    importing: false,
    failedRows: []
  });

  // Confirm Modal state
  const [deleteModal, setDeleteModal] = useState({
    isOpen: false,
    studentId: null,
    studentName: ''
  });

  // Enroll Face Modal state
  const [enrollModal, setEnrollModal] = useState({
    isOpen: false,
    student: null,
    file: null,
    preview: null,
    enrolling: false,
    deleting: false,
  });

  const fetchStudents = () => {
    setLoading(true);
    api.get('/students', { params: { search } })
      .then(res => setStudents(res.data.data ?? []))
      .catch(() => setStudents([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchStudents(); }, []);

  // Fetch active devices when modal opens
  useEffect(() => {
    if (!formModal.isOpen) return;
    api.get('/devices').then(res => {
      const active = (res.data.devices ?? []).filter(d => d.is_online);
      setDevices(active);
    }).catch(() => setDevices([]));
    // Reset device selector on each open
    setScanDeviceId('');
    setWaitingForScan(false);
    scanDeviceIdRef.current = '';
  }, [formModal.isOpen]);

  // Keep ref in sync with state (ref is used inside WebSocket closure)
  useEffect(() => {
    scanDeviceIdRef.current = scanDeviceId;
    setWaitingForScan(scanDeviceId !== '');
  }, [scanDeviceId]);

  // Polling for latest scanned RFID card UID
  useEffect(() => {
    if (!formModal.isOpen) return;

    let lastProcessedRfid = ''; // Track last processed UID

    const interval = setInterval(async () => {
      if (!scanDeviceIdRef.current) return; // Only poll if device selected

      try {
        const res = await api.get(`/rfid/latest?device_id=${scanDeviceIdRef.current}`);
        if (res.data.rfid_uid && res.data.rfid_uid !== lastProcessedRfid) {
          lastProcessedRfid = res.data.rfid_uid; // Update tracker
          
          setFormModal(prev => ({
            ...prev,
            formData: { ...prev.formData, rfid_uid: res.data.rfid_uid }
          }));
          addToast({
            type: 'success',
            title: 'Kartu Terdeteksi!',
            message: `RFID UID: ${res.data.rfid_uid}`
          });
        }
      } catch (e) {
        // Silent failure
      }
    }, 2000);

    return () => clearInterval(interval);
  }, [formModal.isOpen]);

  const handleSearch = (e) => { e.preventDefault(); fetchStudents(); };

  // CRUD actions
  const openAddModal = () => {
    setFormModal({
      isOpen: true,
      mode: 'add',
      studentId: null,
      formData: { name: '', nisn: '', class_name: '', rfid_uid: '', parent_whatsapp: '' },
      errors: {}
    });
  };

  const openEditModal = (student) => {
    setFormModal({
      isOpen: true,
      mode: 'edit',
      studentId: student.id,
      formData: {
        name: student.name || '',
        nisn: student.nisn || '',
        class_name: student.class_name || '',
        rfid_uid: student.rfid_uid || '',
        parent_whatsapp: student.parent_whatsapp || '',
      },
      errors: {}
    });
  };

  const handleFormChange = (e) => {
    const { name, value } = e.target;
    setFormModal(prev => ({
      ...prev,
      formData: { ...prev.formData, [name]: value }
    }));
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    const { mode, studentId, formData } = formModal;

    try {
      if (mode === 'add') {
        await api.post('/students', formData);
        addToast({ type: 'success', title: 'Berhasil', message: `Data ${formData.name} berhasil ditambahkan.` });
      } else {
        await api.put(`/students/${studentId}`, formData);
        addToast({ type: 'success', title: 'Berhasil', message: `Data ${formData.name} berhasil diperbarui.` });
      }
      setFormModal(prev => ({ ...prev, isOpen: false }));
      fetchStudents();
    } catch (err) {
      if (err.response && err.response.data && err.response.data.errors) {
        setFormModal(prev => ({ ...prev, errors: err.response.data.errors }));
      } else {
        addToast({ type: 'error', title: 'Gagal', message: 'Terjadi kesalahan sistem.' });
      }
    }
  };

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

  // Face Enroll actions
  const openEnrollModal = (student) => {
    setEnrollModal({ isOpen: true, student, file: null, preview: null, enrolling: false, deleting: false });
  };

  const handleEnrollFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setEnrollModal(prev => ({ ...prev, file, preview: URL.createObjectURL(file) }));
  };

  const handleEnrollSubmit = async (e) => {
    e.preventDefault();
    if (!enrollModal.file) return;
    setEnrollModal(prev => ({ ...prev, enrolling: true }));
    const fd = new FormData();
    fd.append('photo', enrollModal.file);
    try {
      await api.post(`/students/${enrollModal.student.id}/enroll-face`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      addToast({ type: 'success', title: 'Berhasil', message: `Foto wajah ${enrollModal.student.name} berhasil disimpan` });
      setEnrollModal(prev => ({ ...prev, isOpen: false }));
      fetchStudents();
    } catch (err) {
      const msg = err.response?.data?.message || 'Gagal menyimpan foto wajah';
      addToast({ type: 'error', title: 'Gagal', message: msg });
    } finally {
      setEnrollModal(prev => ({ ...prev, enrolling: false }));
    }
  };

  const handleDeleteEnrolledFace = async () => {
    setEnrollModal(prev => ({ ...prev, deleting: true }));
    try {
      await api.delete(`/students/${enrollModal.student.id}/enroll-face`);
      addToast({ type: 'success', title: 'Berhasil', message: 'Foto referensi wajah dihapus' });
      setEnrollModal(prev => ({ ...prev, isOpen: false }));
      fetchStudents();
    } catch {
      addToast({ type: 'error', title: 'Gagal', message: 'Gagal menghapus foto referensi' });
    } finally {
      setEnrollModal(prev => ({ ...prev, deleting: false }));
    }
  };

  // CSV Import actions
  const downloadTemplate = () => {
    const baseURL = api.defaults.baseURL || 'http://localhost:8000/api';
    window.open(`${baseURL}/students/template/download`, '_blank');
  };

  const handleCsvImport = async (e) => {
    e.preventDefault();
    if (!importModal.file) return;

    setImportModal(prev => ({ ...prev, importing: true, failedRows: [] }));
    const formData = new FormData();
    formData.append('file', importModal.file);

    try {
      const res = await api.post('/students/import', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      addToast({ type: 'success', title: 'Berhasil', message: res.data.message });

      if (res.data.failed && res.data.failed.length > 0) {
        setImportModal(prev => ({ ...prev, failedRows: res.data.failed }));
      } else {
        setImportModal(prev => ({ ...prev, isOpen: false }));
      }
      fetchStudents();
    } catch (err) {
      const msg = err.response?.data?.message || 'Gagal mengimpor file CSV.';
      addToast({ type: 'error', title: 'Gagal', message: msg });
    } finally {
      setImportModal(prev => ({ ...prev, importing: false }));
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h2 className="text-2xl font-black text-[#0d0d0d] tracking-tight">Manajemen Siswa</h2>
          <p className="text-sm font-semibold text-gray-500 mt-0.5">Kelola data siswa, RFID UID, dan informasi orang tua</p>
        </div>

        <div className="flex gap-3 text-sm">
          <button
            onClick={downloadTemplate}
            className="nb-btn border-2 border-black bg-white hover:bg-gray-100 text-black flex items-center gap-2 px-4 py-2 font-black shadow-[3px_3px_0_#0d0d0d] active:translate-y-0.5 active:shadow-[1px_1px_0_#0d0d0d]"
          >
            <Download size={15} /> Unduh Template CSV
          </button>

          <button
            onClick={() => setImportModal({ isOpen: true, file: null, importing: false, failedRows: [] })}
            className="nb-btn border-2 border-black bg-[#ffed4a] hover:bg-[#ffe70f] text-black flex items-center gap-2 px-4 py-2 font-black shadow-[3px_3px_0_#0d0d0d] active:translate-y-0.5 active:shadow-[1px_1px_0_#0d0d0d]"
          >
            <Upload size={15} /> Import CSV
          </button>

          <button
            onClick={openAddModal}
            className="nb-btn nb-btn-primary nb-btn-md"
          >
            <Plus size={15} /> Tambah Siswa
          </button>
        </div>
      </div>

      {/* Search Card */}
      <div className="nb-card p-6">
        <form onSubmit={handleSearch} className="flex gap-4 items-end flex-wrap">
          <div className="flex-1 min-w-[280px]">
            <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-2">Cari Siswa</label>
            <div className="relative">
              <input className="nb-input pl-11 h-[44px] w-full" placeholder="Nama, NISN, atau kelas..." value={search} onChange={e => setSearch(e.target.value)} />
            </div>
          </div>
          <button type="submit" className="nb-btn nb-btn-white nb-btn-sm h-[44px]">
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
                <th className="w-20 text-center">Wajah</th>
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
                      <button onClick={openAddModal} className="nb-btn nb-btn-primary nb-btn-xl">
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
                  <td className="font-mono font-bold text-xs text-[#6d28d9]">{s.rfid_uid || '-'}</td>
                  <td>
                    <div className="flex items-center gap-1.5 font-bold text-sm">
                      <Phone size={13} className="text-gray-400" />
                      {s.parent_whatsapp ?? '-'}
                    </div>
                  </td>
                  <td>
                    <div className="flex gap-2 justify-center">
                      <button
                        onClick={() => openEnrollModal(s)}
                        className={`nb-btn nb-btn-icon-sm ${s.reference_photo_path ? 'bg-green-100 border-green-500 text-green-700' : 'nb-btn-white'}`}
                        title={s.reference_photo_path ? 'Wajah terdaftar — klik untuk ubah' : 'Enroll wajah'}
                      >
                        {s.reference_photo_path ? <CheckCircle2 size={13} /> : <ScanFace size={13} />}
                      </button>
                      <button onClick={() => openEditModal(s)} className="nb-btn nb-btn-white nb-btn-icon-sm" title="Edit"><Edit2 size={13} /></button>
                      <button className="nb-btn nb-btn-rose nb-btn-icon-sm" title="Hapus" onClick={() => openDeleteModal(s.id, s.name)}><Trash2 size={13} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Form Modal */}
      {formModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="fixed inset-0" onClick={() => setFormModal(prev => ({ ...prev, isOpen: false }))} />

          <div className="bg-[#f2ede4] w-full max-w-lg border-[4px] border-black rounded-2xl shadow-[8px_8px_0_#0d0d0d] overflow-hidden relative z-10 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between p-5 border-b-[3px] border-black bg-white">
              <h3 className="text-xl font-black text-[#0d0d0d]">
                {formModal.mode === 'add' ? 'Tambah Siswa Baru' : 'Edit Data Siswa'}
              </h3>
              <button
                onClick={() => setFormModal(prev => ({ ...prev, isOpen: false }))}
                className="w-8 h-8 flex items-center justify-center border-2 border-transparent hover:border-black hover:bg-gray-100 rounded-md transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="p-6 space-y-5">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-gray-600">Nama Lengkap</label>
                <input
                  type="text"
                  name="name"
                  value={formModal.formData.name}
                  onChange={handleFormChange}
                  className={`nb-input w-full ${formModal.errors.name ? 'border-[#ef4444]' : ''}`}
                  placeholder="Contoh: Budi Santoso"
                />
                {formModal.errors.name && <p className="text-xs font-bold text-[#ef4444]">{formModal.errors.name[0]}</p>}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-gray-600">NISN</label>
                  <input
                    type="text"
                    name="nisn"
                    value={formModal.formData.nisn}
                    onChange={handleFormChange}
                    className={`nb-input w-full ${formModal.errors.nisn ? 'border-[#ef4444]' : ''}`}
                    placeholder="10 digit angka"
                  />
                  {formModal.errors.nisn && <p className="text-xs font-bold text-[#ef4444]">{formModal.errors.nisn[0]}</p>}
                </div>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-gray-600">Kelas</label>
                  <input
                    type="text"
                    name="class_name"
                    value={formModal.formData.class_name}
                    onChange={handleFormChange}
                    className={`nb-input w-full ${formModal.errors.class_name ? 'border-[#ef4444]' : ''}`}
                    placeholder="Contoh: XII-RPL-1"
                  />
                  {formModal.errors.class_name && <p className="text-xs font-bold text-[#ef4444]">{formModal.errors.class_name[0]}</p>}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-gray-600 flex justify-between items-center">
                  <span>RFID UID (Opsional)</span>
                  <span className="text-[9px] font-black bg-[#84cc16] text-[#0d0d0d] px-1.5 py-0.5 rounded border border-black animate-pulse flex items-center gap-1">
                    <Wifi size={9} /> Polling Aktif
                  </span>
                </label>

                {/* Device selector for RFID scan */}
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Pilih Device Pendaftar</label>
                  <select
                    value={scanDeviceId}
                    onChange={e => setScanDeviceId(e.target.value)}
                    className="nb-input w-full text-sm"
                  >
                    <option value="">&mdash; Tidak pakai scan (isi manual) &mdash;</option>
                    {devices.map(d => (
                      <option key={d.id} value={d.id}>
                        ● Aktif · {d.name} — {d.location}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Waiting indicator */}
                {waitingForScan && (
                  <div className="flex items-center gap-2 bg-[#ffed4a] border-2 border-black rounded-lg px-3 py-2">
                    <ScanLine size={16} className="animate-pulse text-[#0d0d0d]" />
                    <span className="text-xs font-black text-[#0d0d0d]">
                      Menunggu tap kartu dari: <span className="text-[#6d28d9]">{devices.find(d => String(d.id) === String(scanDeviceId))?.name}</span>...
                    </span>
                  </div>
                )}

                <input
                  type="text"
                  name="rfid_uid"
                  value={formModal.formData.rfid_uid}
                  onChange={handleFormChange}
                  className={`nb-input w-full font-mono ${formModal.errors.rfid_uid ? 'border-[#ef4444]' : ''}`}
                  placeholder="Contoh: A1B2C3D4 (atau tap kartu ke alat)"
                />
                <p className="text-[10px] font-bold text-gray-500 mt-1">
                  💡 Pilih device di atas lalu tap kartu RFID yang belum terdaftar — UID otomatis terisi. Bisa juga diisi manual.
                </p>
                {formModal.errors.rfid_uid && <p className="text-xs font-bold text-[#ef4444]">{formModal.errors.rfid_uid[0]}</p>}
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-gray-600">WhatsApp Orang Tua (Opsional)</label>
                <input
                  type="text"
                  name="parent_whatsapp"
                  value={formModal.formData.parent_whatsapp}
                  onChange={handleFormChange}
                  className={`nb-input w-full ${formModal.errors.parent_whatsapp ? 'border-[#ef4444]' : ''}`}
                  placeholder="Contoh: 6281234567890"
                />
                {formModal.errors.parent_whatsapp && <p className="text-xs font-bold text-[#ef4444]">{formModal.errors.parent_whatsapp[0]}</p>}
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
                  Simpan Data
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import CSV Modal */}
      {importModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="fixed inset-0" onClick={() => !importModal.importing && setImportModal(prev => ({ ...prev, isOpen: false }))} />

          <div className="bg-[#f2ede4] w-full max-w-lg border-[4px] border-black rounded-2xl shadow-[8px_8px_0_#0d0d0d] overflow-hidden relative z-10 animate-in zoom-in-95 duration-200 flex flex-col max-h-[85vh]">
            <div className="flex items-center justify-between p-5 border-b-[3px] border-black bg-white flex-shrink-0">
              <h3 className="text-xl font-black text-[#0d0d0d]">Import Siswa dari CSV</h3>
              <button
                disabled={importModal.importing}
                onClick={() => setImportModal(prev => ({ ...prev, isOpen: false }))}
                className="w-8 h-8 flex items-center justify-center border-2 border-transparent hover:border-black hover:bg-gray-100 rounded-md transition-colors disabled:opacity-50"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCsvImport} className="p-6 flex-1 overflow-y-auto space-y-5 flex flex-col">
              <div className="p-4 bg-[#ffe70f]/20 border-[2px] border-black rounded-xl text-xs font-bold text-gray-700 leading-relaxed">
                💡 **Petunjuk:** Unduh template terlebih dahulu, isi dengan data siswa, pastikan kolom NISN tidak duplikat di database, lalu unggah kembali. Kolom RFID & No WA bersifat opsional.
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-bold uppercase tracking-wider text-gray-600 block">Pilih Berkas CSV</label>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  disabled={importModal.importing}
                  onChange={(e) => setImportModal(prev => ({ ...prev, file: e.target.files[0] }))}
                  className="w-full text-sm font-bold file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-2 file:border-black file:text-xs file:font-black file:bg-white file:hover:bg-gray-50 file:cursor-pointer"
                />
              </div>

              {importModal.failedRows.length > 0 && (
                <div className="space-y-2 flex-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#ef4444] block">Baris Gagal di-Import ({importModal.failedRows.length})</label>
                  <div className="bg-white border-2 border-black rounded-xl p-3 max-h-40 overflow-y-auto font-mono text-[11px] text-[#ef4444] space-y-1">
                    {importModal.failedRows.map((err, idx) => (
                      <div key={idx}>⚠️ {err}</div>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-4 border-t-[2.5px] border-black flex justify-end gap-3 flex-shrink-0">
                <button
                  type="button"
                  disabled={importModal.importing}
                  onClick={() => setImportModal(prev => ({ ...prev, isOpen: false }))}
                  className="nb-btn border-2 border-black bg-white hover:bg-gray-100 text-black text-sm px-4 py-2 font-black shadow-[3px_3px_0_#0d0d0d]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={importModal.importing || !importModal.file}
                  className="nb-btn nb-btn-primary text-sm px-4 py-2 font-black shadow-[3px_3px_0_#0d0d0d] flex items-center gap-2"
                >
                  {importModal.importing ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      Memproses...
                    </>
                  ) : 'Mulai Import'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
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

      {/* Face Enroll Modal */}
      {enrollModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="fixed inset-0" onClick={() => setEnrollModal(prev => ({ ...prev, isOpen: false }))} />
          <div className="bg-[#f2ede4] w-full max-w-md border-[4px] border-black rounded-2xl shadow-[8px_8px_0_#0d0d0d] overflow-hidden relative z-10 animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="flex items-center justify-between p-5 border-b-[3px] border-black bg-white">
              <div>
                <h3 className="text-xl font-black text-[#0d0d0d] flex items-center gap-2">
                  <ScanFace size={22} className="text-violet-600" />
                  Enroll Wajah Siswa
                </h3>
                <p className="text-xs font-bold text-gray-500 mt-0.5">{enrollModal.student?.name}</p>
              </div>
              <button onClick={() => setEnrollModal(prev => ({ ...prev, isOpen: false }))} className="nb-btn nb-btn-white nb-btn-icon-sm"><X size={16} /></button>
            </div>

            <form onSubmit={handleEnrollSubmit} className="p-6 space-y-5">
              {/* Current photo if exists */}
              {enrollModal.student?.reference_photo_path && !enrollModal.preview && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-green-700">Foto Referensi Tersimpan</p>
                  <div className="flex items-center gap-3">
                    <img
                      src={`${(import.meta.env.VITE_API_URL || 'http://localhost:8000').replace('/api', '')}/storage/${enrollModal.student.reference_photo_path}`}
                      alt="Referensi wajah"
                      className="w-20 h-20 object-cover border-[3px] border-black rounded-lg shadow-[3px_3px_0_#000]"
                    />
                    <div className="flex-1">
                      <p className="text-xs font-bold text-gray-600 mb-2">Upload foto baru untuk mengganti, atau</p>
                      <button
                        type="button"
                        onClick={handleDeleteEnrolledFace}
                        disabled={enrollModal.deleting}
                        className="nb-btn nb-btn-rose text-xs px-3 py-1.5 flex items-center gap-1.5"
                      >
                        {enrollModal.deleting ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                        Hapus Foto
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Preview new photo */}
              {enrollModal.preview && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider">Preview Foto Baru</p>
                  <img
                    src={enrollModal.preview}
                    alt="Preview"
                    className="w-32 h-32 object-cover border-[3px] border-black rounded-lg shadow-[3px_3px_0_#000] mx-auto"
                  />
                </div>
              )}

              {/* File input */}
              <div className="space-y-2">
                <label className="text-[11px] font-bold uppercase tracking-wider">
                  {enrollModal.student?.reference_photo_path ? 'Upload Foto Baru (Opsional)' : 'Upload Foto Wajah *'}
                </label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/jpg"
                  onChange={handleEnrollFileChange}
                  className="nb-input w-full text-sm py-2 cursor-pointer file:nb-btn file:nb-btn-white file:text-xs file:mr-3 file:py-1 file:px-3"
                />
                <p className="text-[11px] text-gray-500 font-bold">Format: JPG/PNG, maks 5MB. Gunakan foto wajah tampak depan yang jelas.</p>
              </div>

              <div className="pt-4 border-t-2 border-black flex gap-3 justify-end">
                <button type="button" onClick={() => setEnrollModal(prev => ({ ...prev, isOpen: false }))} className="nb-btn nb-btn-white">
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={enrollModal.enrolling || !enrollModal.file}
                  className="nb-btn nb-btn-primary flex items-center gap-2 disabled:opacity-50"
                >
                  {enrollModal.enrolling ? <Loader2 size={16} className="animate-spin" /> : <ScanFace size={16} />}
                  Simpan Wajah
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
