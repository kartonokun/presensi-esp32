import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Search, Plus, Edit2, Trash2, Phone, Users, Download, Upload, X, Loader2, Wifi, WifiOff, ScanLine, ScanFace, CheckCircle2, GraduationCap, ArrowUpDown, FileText, FileSpreadsheet } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import api from '../lib/api';
import echo from '../lib/echo';
import { useToast } from '../contexts/ToastContext';
import ConfirmModal from '../components/ConfirmModal';
import FaceEnrollModal from '../components/FaceEnrollModal';
import Skeleton from '../components/Skeleton';

export default function StudentsPage() {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('name_asc');
  const [grade, setGrade] = useState('all');
  const [studentClass, setStudentClass] = useState('all');
  const [classOptions, setClassOptions] = useState([]);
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
  const [enrollStudent, setEnrollStudent] = useState(null);

  // Kenaikan Kelas Modal state
  const [promoteModal, setPromoteModal] = useState({
    isOpen: false,
    loading: false,
    promoting: false,
    counts: { x_to_xi: 0, xi_to_xii: 0, xii_to_graduated: 0 },
    selectedGrades: { X: true, XI: true, XII: true },
  });

  const filteredClassOptions = useMemo(() => {
    if (grade === 'all') return classOptions;
    const g = grade.toUpperCase();
    return classOptions.filter((cls) => {
      const upper = String(cls).toUpperCase().trim();
      if (g === 'LULUS') return upper === 'LULUS';
      return upper === g || upper.startsWith(`${g}-`) || upper.startsWith(`${g} `) || upper.startsWith(`${g}/`);
    });
  }, [classOptions, grade]);

  const fetchStudents = () => {
    setLoading(true);
    api.get('/students', { params: { search, sort, grade, class_name: studentClass } })
      .then(res => {
        setStudents(res.data.data ?? []);
        if (Array.isArray(res.data.classes)) setClassOptions(res.data.classes);
      })
      .catch(() => setStudents([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchStudents(); }, [sort, grade, studentClass]);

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

  // Keep ref in sync with state & activate register-card mode on backend
  useEffect(() => {
    scanDeviceIdRef.current = scanDeviceId;
    setWaitingForScan(scanDeviceId !== '');
    if (!formModal.isOpen || !scanDeviceId) return;

    const activateScanMode = () => {
      api.post('/students/register-card-request', { device_id: scanDeviceId }).catch(() => {});
    };
    activateScanMode();
    const keepAlive = setInterval(activateScanMode, 45000);
    return () => clearInterval(keepAlive);
  }, [formModal.isOpen, scanDeviceId]);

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
    }, 1500);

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
  const openEnrollModal = (student) => setEnrollStudent(student);

  const handleExportStudents = async (fmt) => {
    try {
      if (fmt === 'xlsx') {
        const res = await api.get('/students/export', {
          params: { search, grade, class_name: studentClass, sort, format: 'xlsx' },
          responseType: 'blob',
        });
        const blob = new Blob([res.data], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', 'data_siswa.xlsx');
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);
        return;
      }

      const res = await api.get('/students/export', {
        params: { search, grade, class_name: studentClass, sort, format: 'json' },
      });
      const list = Array.isArray(res.data) ? res.data : students;
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      doc.setFontSize(14);
      doc.text('Daftar Data Siswa', 14, 14);
      doc.setFontSize(9);
      const classFilterLabel = studentClass !== 'all' ? studentClass : (grade === 'all' ? 'Semua' : grade);
      doc.text(`Filter Kelas: ${classFilterLabel} | Total: ${list.length} siswa | Dicetak: ${new Date().toLocaleString('id-ID')}`, 14, 20);

      autoTable(doc, {
        startY: 25,
        head: [['No', 'Nama Siswa', 'NISN', 'Kelas', 'RFID UID', 'No. WA Orang Tua', 'Sampel Wajah']],
        body: list.map((s, i) => {
          const poseCount = ['front', 'left', 'right'].filter(k => Boolean(s.reference_photos?.[k])).length
            || (s.reference_photo_path ? 1 : 0);
          return [
            i + 1,
            s.name,
            s.nisn,
            s.class_name,
            s.rfid_uid || '-',
            s.parent_whatsapp || '-',
            `${poseCount}/3`,
          ];
        }),
        styles: { fontSize: 8 },
        headStyles: { fillColor: [109, 40, 217] },
      });
      doc.save('data_siswa.pdf');
    } catch {
      addToast({ type: 'error', title: 'Gagal', message: 'Gagal mengunduh data siswa.' });
    }
  };

  // Excel / CSV Import actions
  const downloadTemplate = async () => {
    try {
      const res = await api.get('/students/template/download', { responseType: 'blob' });
      const blob = new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'template_siswa.xlsx');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      addToast({ type: 'error', title: 'Gagal', message: 'Gagal mengunduh template Excel.' });
    }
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
      const msg = err.response?.data?.message || 'Gagal mengimpor file Excel.';
      addToast({ type: 'error', title: 'Gagal', message: msg });
    } finally {
      setImportModal(prev => ({ ...prev, importing: false }));
    }
  };

  const openPromoteModal = async () => {
    setPromoteModal({
      isOpen: true,
      loading: true,
      promoting: false,
      counts: { x_to_xi: 0, xi_to_xii: 0, xii_to_graduated: 0 },
      selectedGrades: { X: true, XI: true, XII: true },
    });
    try {
      const res = await api.get('/students/promote/preview');
      setPromoteModal(prev => ({
        ...prev,
        loading: false,
        counts: res.data,
        selectedGrades: {
          X: (res.data.x_to_xi ?? 0) > 0,
          XI: (res.data.xi_to_xii ?? 0) > 0,
          XII: (res.data.xii_to_graduated ?? 0) > 0,
        },
      }));
    } catch {
      setPromoteModal(prev => ({ ...prev, loading: false }));
      addToast({ type: 'error', title: 'Gagal', message: 'Gagal memuat ringkasan kenaikan kelas.' });
    }
  };

  const handlePromoteConfirm = async () => {
    const grades = Object.keys(promoteModal.selectedGrades).filter(g => promoteModal.selectedGrades[g]);
    if (grades.length === 0) return;

    setPromoteModal(prev => ({ ...prev, promoting: true }));
    try {
      const res = await api.post('/students/promote', { grades });
      addToast({ type: 'success', title: 'Kenaikan Kelas Berhasil', message: res.data.message });
      setPromoteModal(prev => ({ ...prev, isOpen: false, promoting: false }));
      fetchStudents();
    } catch (err) {
      addToast({ type: 'error', title: 'Gagal', message: err.response?.data?.message || 'Gagal menaikkan kelas.' });
      setPromoteModal(prev => ({ ...prev, promoting: false }));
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

        <div className="flex flex-wrap gap-3 text-sm">
          <button
            onClick={openPromoteModal}
            className="nb-btn border-2 border-black bg-[#84cc16] hover:bg-lime-400 text-black flex items-center gap-2 px-4 py-2 font-black shadow-[3px_3px_0_#0d0d0d] active:translate-y-0.5 active:shadow-[1px_1px_0_#0d0d0d]"
          >
            <GraduationCap size={16} /> Naikkan Kelas
          </button>
          <button
            onClick={downloadTemplate}
            className="nb-btn border-2 border-black bg-white hover:bg-gray-100 text-black flex items-center gap-2 px-4 py-2 font-black shadow-[3px_3px_0_#0d0d0d] active:translate-y-0.5 active:shadow-[1px_1px_0_#0d0d0d]"
          >
            <Download size={15} /> Unduh Template Excel
          </button>

          <button
            onClick={() => setImportModal({ isOpen: true, file: null, importing: false, failedRows: [] })}
            className="nb-btn border-2 border-black bg-[#ffed4a] hover:bg-[#ffe70f] text-black flex items-center gap-2 px-4 py-2 font-black shadow-[3px_3px_0_#0d0d0d] active:translate-y-0.5 active:shadow-[1px_1px_0_#0d0d0d]"
          >
            <Upload size={15} /> Import Excel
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
        <div className="px-6 py-5 border-b-[2.5px] border-black flex flex-col md:flex-row md:justify-between md:items-center gap-4 bg-[#faf6ef]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-[#6d28d9] border-[2px] border-black shadow-[2px_2px_0_#000] rounded-md flex items-center justify-center">
              <Users size={16} className="text-white" />
            </div>
            <div>
              <div className="text-base font-extrabold text-[#0d0d0d]">Daftar Siswa</div>
              <div className="text-xs font-bold text-gray-500">{students.length} siswa ditampilkan</div>
            </div>
          </div>

          {/* Filter Tingkat, Pilih Kelas & Urutan A-Z / Z-A */}
          <div className="flex flex-wrap lg:flex-nowrap items-center gap-3">
            <select
              value={grade}
              onChange={(e) => { setGrade(e.target.value); setStudentClass('all'); }}
              className="w-full sm:w-auto min-w-[155px] h-10 px-3 border-[2.5px] border-black rounded-lg text-xs font-bold bg-white text-[#0d0d0d] shadow-[2px_2px_0_#0d0d0d] focus:outline-none cursor-pointer"
              aria-label="Filter Tingkat Kelas"
            >
              <option value="all">Semua Tingkat</option>
              <option value="X">Kelas X</option>
              <option value="XI">Kelas XI</option>
              <option value="XII">Kelas XII</option>
              <option value="LULUS">LULUS</option>
            </select>

            <select
              value={studentClass}
              onChange={(e) => setStudentClass(e.target.value)}
              className="w-full sm:w-auto min-w-[155px] h-10 px-3 border-[2.5px] border-black rounded-lg text-xs font-bold bg-white text-[#0d0d0d] shadow-[2px_2px_0_#0d0d0d] focus:outline-none cursor-pointer"
              aria-label="Pilih Kelas Siswa"
            >
              <option value="all">Semua Kelas</option>
              {filteredClassOptions.map(cls => (
                <option key={cls} value={cls}>{cls}</option>
              ))}
            </select>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <ArrowUpDown size={15} className="text-[#0d0d0d] flex-shrink-0" />
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                className="w-full sm:w-auto min-w-[175px] h-10 px-3 border-[2.5px] border-black rounded-lg text-xs font-bold bg-white text-[#0d0d0d] shadow-[2px_2px_0_#0d0d0d] focus:outline-none cursor-pointer"
                aria-label="Urutkan Data Siswa"
              >
                <option value="name_asc">Nama: A → Z</option>
                <option value="name_desc">Nama: Z → A</option>
                <option value="class_asc">Kelas: A → Z</option>
                <option value="class_desc">Kelas: Z → A</option>
                <option value="newest">Terbaru Ditambahkan</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => handleExportStudents('pdf')}
              className="nb-btn nb-btn-rose nb-btn-xs h-10 px-3"
              title="Unduh Data Siswa (PDF)"
            >
              <FileText size={14} /> PDF
            </button>
            <button
              type="button"
              onClick={() => handleExportStudents('xlsx')}
              className="nb-btn nb-btn-yellow nb-btn-xs h-10 px-3"
              title="Unduh Data Siswa (Excel)"
            >
              <FileSpreadsheet size={14} /> Excel
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="nb-table">
            <thead>
              <tr>
                <th className="w-14 text-center">#</th>
                <th
                  onClick={() => setSort(prev => prev === 'name_asc' ? 'name_desc' : 'name_asc')}
                  className="cursor-pointer select-none hover:underline"
                  title="Klik untuk urutkan A-Z / Z-A"
                >
                  Nama Siswa {sort === 'name_asc' ? '↑' : sort === 'name_desc' ? '↓' : ''}
                </th>
                <th>NISN</th>
                <th
                  onClick={() => setSort(prev => prev === 'class_asc' ? 'class_desc' : 'class_asc')}
                  className="cursor-pointer select-none hover:underline"
                  title="Klik untuk urutkan Kelas A-Z / Z-A"
                >
                  Kelas {sort === 'class_asc' ? '↑' : sort === 'class_desc' ? '↓' : ''}
                </th>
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
                  <td className="text-center">
                    {(() => {
                      const count = s.reference_photos
                        ? Object.values(s.reference_photos).filter(Boolean).length
                        : (s.reference_photo_path ? 1 : 0);
                      return (
                        <button
                          onClick={() => openEnrollModal(s)}
                          className={`nb-btn nb-btn-xs mx-auto ${
                            count === 3
                              ? 'bg-[#84cc16] text-black'
                              : count > 0
                                ? 'bg-[#facc15] text-black'
                                : 'nb-btn-white'
                          }`}
                          title={count > 0 ? `${count}/3 sampel wajah terdaftar — klik untuk kelola` : 'Daftarkan wajah (3 sampel)'}
                        >
                          {count === 3 ? <CheckCircle2 size={12} /> : <ScanFace size={12} />}
                          <span>{count}/3</span>
                        </button>
                      );
                    })()}
                  </td>
                  <td>
                    <div className="flex gap-2 justify-center">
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
              <h3 className="text-xl font-black text-[#0d0d0d]">Import Siswa dari Excel</h3>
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
                💡 <strong>Petunjuk:</strong> Unduh template Excel (<code>.xlsx</code>) terlebih dahulu, isi data siswa, lalu unggah kembali. Jika <strong>NISN</strong> sudah terdaftar, data siswa lama akan otomatis diperbarui/ditimpa. Kolom RFID &amp; No WA bersifat opsional.
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-bold uppercase tracking-wider text-gray-600 block">Pilih Berkas Excel (.xlsx / .csv)</label>
                <input
                  type="file"
                  accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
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

      {/* Kenaikan Kelas Modal */}
      {promoteModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="fixed inset-0" onClick={() => !promoteModal.promoting && setPromoteModal(prev => ({ ...prev, isOpen: false }))} />

          <div className="bg-[#f2ede4] w-full max-w-md border-[4px] border-black rounded-2xl shadow-[8px_8px_0_#0d0d0d] overflow-hidden relative z-10">
            <div className="flex items-center justify-between p-5 border-b-[3px] border-black bg-white">
              <div className="flex items-center gap-2.5">
                <GraduationCap size={22} className="text-[#6d28d9]" />
                <h3 className="text-xl font-black text-[#0d0d0d]">Kenaikan Kelas Otomatis</h3>
              </div>
              <button
                disabled={promoteModal.promoting}
                onClick={() => setPromoteModal(prev => ({ ...prev, isOpen: false }))}
                className="w-8 h-8 flex items-center justify-center border-2 border-transparent hover:border-black hover:bg-gray-100 rounded-md"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-xs font-bold text-gray-600 leading-relaxed">
                Centang tingkat kelas yang ingin dinaikkan untuk pergantian semester/tahun ajaran:
              </p>

              {promoteModal.loading ? (
                <div className="py-6 flex items-center justify-center gap-2 text-sm font-bold text-gray-500">
                  <Loader2 size={18} className="animate-spin" /> Menghitung data siswa...
                </div>
              ) : (
                <div className="space-y-2.5">
                  {[
                    { key: 'X', label: 'Kelas X → XI', count: promoteModal.counts.x_to_xi, badge: 'bg-[#facc15] text-black' },
                    { key: 'XI', label: 'Kelas XI → XII', count: promoteModal.counts.xi_to_xii, badge: 'bg-[#84cc16] text-black' },
                    { key: 'XII', label: 'Kelas XII → LULUS', count: promoteModal.counts.xii_to_graduated, badge: 'bg-[#6d28d9] text-white' },
                  ].map((item) => {
                    const checked = promoteModal.selectedGrades[item.key];
                    return (
                      <label
                        key={item.key}
                        className={`flex items-center justify-between border-2 border-black rounded-lg px-4 py-2.5 cursor-pointer transition-colors ${
                          checked ? 'bg-white shadow-[2px_2px_0_#0d0d0d]' : 'bg-gray-100 opacity-70'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={promoteModal.promoting}
                            onChange={(e) => setPromoteModal(prev => ({
                              ...prev,
                              selectedGrades: { ...prev.selectedGrades, [item.key]: e.target.checked }
                            }))}
                            className="w-4 h-4 accent-[#6d28d9] cursor-pointer"
                          />
                          <span className="text-sm font-black text-[#0d0d0d]">{item.label}</span>
                        </span>
                        <span className={`nb-badge border-black ${item.badge}`}>{item.count} siswa</span>
                      </label>
                    );
                  })}
                </div>
              )}

              <div className="pt-4 border-t-[2.5px] border-black flex justify-end gap-3">
                <button
                  type="button"
                  disabled={promoteModal.promoting}
                  onClick={() => setPromoteModal(prev => ({ ...prev, isOpen: false }))}
                  className="nb-btn border-2 border-black bg-white hover:bg-gray-100 text-black text-sm px-4 py-2 font-black shadow-[3px_3px_0_#0d0d0d]"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={
                    promoteModal.loading ||
                    promoteModal.promoting ||
                    (
                      (promoteModal.selectedGrades.X ? promoteModal.counts.x_to_xi : 0) +
                      (promoteModal.selectedGrades.XI ? promoteModal.counts.xi_to_xii : 0) +
                      (promoteModal.selectedGrades.XII ? promoteModal.counts.xii_to_graduated : 0)
                    ) === 0
                  }
                  onClick={handlePromoteConfirm}
                  className="nb-btn nb-btn-primary text-sm px-4 py-2 font-black shadow-[3px_3px_0_#0d0d0d] flex items-center gap-2 disabled:opacity-50"
                >
                  {promoteModal.promoting ? <><Loader2 size={16} className="animate-spin" /> Memproses...</> : 'Ya, Naikkan Kelas'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Face Enroll Modal (3-Stage Interactive) */}
      <FaceEnrollModal
        isOpen={Boolean(enrollStudent)}
        student={enrollStudent}
        onClose={() => setEnrollStudent(null)}
        onUpdated={fetchStudents}
      />
    </div>
  );
}
