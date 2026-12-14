import React, { useState, useEffect } from 'react';
import {
  HardDrive, Camera, FileText, Trash2, RefreshCw, ShieldCheck, AlertTriangle,
  Sparkles, CheckCircle2, Save, FolderLock
} from 'lucide-react';
import api from '../lib/api';
import { useToast } from '../contexts/ToastContext';
import ConfirmModal from '../components/ConfirmModal';
import Skeleton from '../components/Skeleton';

const LEVEL_STYLES = {
  ok:      'bg-green-100 border-green-800 text-green-900',
  info:    'bg-cyan-100 border-cyan-800 text-cyan-900',
  warning: 'bg-yellow-100 border-yellow-800 text-yellow-900',
  danger:  'bg-rose-100 border-rose-800 text-rose-900',
};

export default function StorageManagementPage() {
  const { addToast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cleaningTarget, setCleaningTarget] = useState(null);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, target: null, title: '', message: '' });

  const [policy, setPolicy] = useState({ auto_clean_enabled: false, retention_days: 60 });
  const [savingPolicy, setSavingPolicy] = useState(false);

  const fetchStorage = () => {
    setLoading(true);
    api.get('/storage')
      .then((res) => {
        setData(res.data);
        if (res.data.policy) setPolicy(res.data.policy);
      })
      .catch(() => addToast({ type: 'error', title: 'Gagal', message: 'Tidak dapat memuat status storage.' }))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchStorage();
  }, []);

  const askCleanup = (target, title, message) => {
    setConfirmModal({ isOpen: true, target, title, message });
  };

  const executeCleanup = async () => {
    const target = confirmModal.target;
    if (!target) return;
    setCleaningTarget(target);
    try {
      const res = await api.post('/storage/cleanup', { target });
      addToast({ type: 'success', title: 'Pembersihan Selesai', message: res.data.message });
      fetchStorage();
    } catch (err) {
      addToast({ type: 'error', title: 'Gagal', message: err.response?.data?.message || 'Gagal membersihkan storage.' });
    } finally {
      setCleaningTarget(null);
    }
  };

  const handleSavePolicy = async (e) => {
    e.preventDefault();
    setSavingPolicy(true);
    try {
      const res = await api.post('/storage/settings', policy);
      addToast({ type: 'success', title: 'Kebijakan Disimpan', message: res.data.message });
    } catch {
      addToast({ type: 'error', title: 'Gagal', message: 'Gagal menyimpan kebijakan storage.' });
    } finally {
      setSavingPolicy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-[#0d0d0d] tracking-tight">Manajemen Storage Cerdas</h2>
          <p className="text-sm font-semibold text-gray-500 mt-0.5">
            Pantau kapasitas disk, foto bukti presensi ESP32-CAM, dan pembersihan otomatis yang aman
          </p>
        </div>

        <button
          type="button"
          onClick={fetchStorage}
          className="nb-btn nb-btn-white nb-btn-sm self-start sm:self-auto"
          disabled={loading}
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      {loading && !data ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Skeleton.StatCard />
          <Skeleton.StatCard />
          <Skeleton.StatCard />
        </div>
      ) : data && (
        <>
          {/* 3 Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="nb-card p-5 bg-white space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-black text-gray-500 uppercase tracking-wider">Kapasitas Disk</div>
                  <div className="text-2xl font-black text-[#0d0d0d] mt-1">{data.disk.used_percent}% Terpakai</div>
                </div>
                <div className="w-11 h-11 rounded-xl bg-[#6d28d9] border-[2.5px] border-black shadow-[3px_3px_0_#000] flex items-center justify-center text-white">
                  <HardDrive size={20} />
                </div>
              </div>
              <div className="w-full h-3 bg-gray-200 border-2 border-black rounded-full overflow-hidden">
                <div
                  className={`h-full ${data.disk.used_percent >= 85 ? 'bg-rose-500' : 'bg-[#84cc16]'}`}
                  style={{ width: `${Math.min(100, data.disk.used_percent)}%` }}
                />
              </div>
              <div className="text-[11px] font-bold text-gray-600">
                Tersisa <span className="text-[#0d0d0d]">{data.disk.free_human}</span> dari {data.disk.total_human}
              </div>
            </div>

            <div className="nb-card p-5 bg-white flex items-center justify-between">
              <div>
                <div className="text-xs font-black text-gray-500 uppercase tracking-wider">Foto Presensi (IoT)</div>
                <div className="text-2xl font-black text-[#0d0d0d] mt-1">{data.attendances.bytes_human}</div>
                <div className="text-[11px] font-bold text-[#6d28d9] mt-1">
                  {data.attendances.count} file foto · {data.attendances.older_30_count} file &gt; 30 hari
                </div>
              </div>
              <div className="w-11 h-11 rounded-xl bg-[#facc15] border-[2.5px] border-black shadow-[3px_3px_0_#000] flex items-center justify-center">
                <Camera size={20} className="text-black" />
              </div>
            </div>

            <div className="nb-card p-5 bg-white flex items-center justify-between">
              <div>
                <div className="text-xs font-black text-gray-500 uppercase tracking-wider">Log Sistem &amp; Symlink</div>
                <div className="text-2xl font-black text-[#0d0d0d] mt-1">{data.logs.bytes_human}</div>
                <div className="mt-1 flex items-center gap-1.5 text-[11px] font-bold">
                  {data.symlink_ok ? (
                    <span className="text-green-700 inline-flex items-center gap-1"><CheckCircle2 size={12} /> Symlink public/storage aktif</span>
                  ) : (
                    <span className="text-rose-700 inline-flex items-center gap-1"><AlertTriangle size={12} /> Symlink public/storage belum aktif</span>
                  )}
                </div>
              </div>
              <div className="w-11 h-11 rounded-xl bg-[#84cc16] border-[2.5px] border-black shadow-[3px_3px_0_#000] flex items-center justify-center">
                <FileText size={20} className="text-black" />
              </div>
            </div>
          </div>

          {/* Smart Recommendations */}
          <div className="nb-card overflow-hidden">
            <div className="px-6 py-4 border-b-[2.5px] border-black bg-[#ffed4a] flex items-center gap-2.5">
              <Sparkles size={18} className="text-[#0d0d0d]" />
              <h3 className="text-base font-black text-[#0d0d0d]">Analisis &amp; Rekomendasi Cerdas</h3>
            </div>
            <div className="p-6 space-y-3 bg-white">
              {data.recommendations.map((rec, idx) => (
                <div
                  key={idx}
                  className={`p-4 rounded-xl border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${LEVEL_STYLES[rec.level] || LEVEL_STYLES.info}`}
                >
                  <div>
                    <div className="text-sm font-black">{rec.title}</div>
                    <div className="text-xs font-semibold opacity-90 mt-0.5">{rec.desc}</div>
                  </div>
                  {rec.target && (
                    <button
                      type="button"
                      onClick={() => askCleanup(rec.target, 'Jalankan Rekomendasi Pembersihan', `${rec.title}. ${rec.desc}`)}
                      disabled={cleaningTarget === rec.target}
                      className="nb-btn nb-btn-white nb-btn-xs font-black self-start sm:self-auto whitespace-nowrap"
                    >
                      <Trash2 size={13} /> Bersihkan Sekarang
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Manual Cleanup + Retention Policy */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Cleanup Controls */}
            <div className="nb-card p-6 bg-white space-y-4">
              <div className="flex items-center justify-between border-b-2 border-black pb-3">
                <h3 className="text-base font-black text-[#0d0d0d]">Pembersihan Storage Aman</h3>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-black bg-[#faf6ef] text-[10px] font-black">
                  <FolderLock size={11} /> Foto Wajah Murid Dilindungi ({data.protected.count} file / {data.protected.bytes_human})
                </span>
              </div>

              <div className="space-y-3">
                {[
                  {
                    target: 'attendances_30',
                    label: 'Hapus Foto Presensi > 30 Hari',
                    info: `${data.attendances.older_30_count} file (${data.attendances.older_30_bytes_human})`,
                  },
                  {
                    target: 'attendances_60',
                    label: 'Hapus Foto Presensi > 60 Hari',
                    info: `${data.attendances.older_60_count} file (${data.attendances.older_60_bytes_human})`,
                  },
                  {
                    target: 'attendances_90',
                    label: 'Hapus Foto Presensi > 90 Hari',
                    info: `${data.attendances.older_90_count} file (${data.attendances.older_90_bytes_human})`,
                  },
                  {
                    target: 'attendances_all',
                    label: 'Hapus Semua Foto Bukti Presensi',
                    info: `${data.attendances.count} file (${data.attendances.bytes_human})`,
                  },
                  {
                    target: 'logs',
                    label: 'Bersihkan Log Sistem (laravel.log)',
                    info: `Ukuran saat ini: ${data.logs.bytes_human}`,
                  },
                ].map(item => (
                  <div key={item.target} className="p-3.5 rounded-xl border-2 border-black bg-[#faf6ef] flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-black text-[#0d0d0d]">{item.label}</div>
                      <div className="text-[11px] font-bold text-gray-500">{item.info}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => askCleanup(item.target, item.label, `Anda akan menjalankan "${item.label}" (${item.info}). Riwayat presensi di database dan foto referensi wajah murid tetap aman.`)}
                      disabled={cleaningTarget === item.target}
                      className="nb-btn nb-btn-rose nb-btn-xs whitespace-nowrap"
                    >
                      <Trash2 size={12} /> {cleaningTarget === item.target ? 'Menghapus...' : 'Bersihkan'}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Retention Policy */}
            <div className="nb-card p-6 bg-white space-y-4">
              <div className="flex items-center gap-2 border-b-2 border-black pb-3">
                <ShieldCheck size={18} className="text-[#6d28d9]" />
                <h3 className="text-base font-black text-[#0d0d0d]">Kebijakan Retensi Foto Otomatis</h3>
              </div>

              <form onSubmit={handleSavePolicy} className="space-y-4">
                <label className="flex items-center gap-3 p-3.5 rounded-xl border-2 border-black bg-[#faf6ef] cursor-pointer">
                  <input
                    type="checkbox"
                    className="w-5 h-5 border-2 border-black rounded"
                    checked={policy.auto_clean_enabled}
                    onChange={(e) => setPolicy(prev => ({ ...prev, auto_clean_enabled: e.target.checked }))}
                  />
                  <div>
                    <div className="text-xs font-black text-[#0d0d0d]">Aktifkan Rekomendasi Retensi Otomatis</div>
                    <div className="text-[11px] font-semibold text-gray-500">
                      Tandai foto bukti presensi yang melewati batas umur retensi
                    </div>
                  </div>
                </label>

                <div>
                  <label className="text-xs font-black text-[#0d0d0d] uppercase tracking-wider block mb-1.5">
                    Batas Umur Simpan Foto Presensi
                  </label>
                  <select
                    className="nb-input w-full h-11 cursor-pointer"
                    value={policy.retention_days}
                    onChange={(e) => setPolicy(prev => ({ ...prev, retention_days: Number(e.target.value) }))}
                  >
                    <option value={30}>30 Hari</option>
                    <option value={60}>60 Hari (Disarankan)</option>
                    <option value={90}>90 Hari</option>
                    <option value={180}>180 Hari</option>
                  </select>
                </div>

                <p className="text-[11px] font-semibold text-gray-500 leading-relaxed">
                  Catatan: Pembersihan hanya menghapus file foto bukti sementara di folder <code className="font-mono text-[#6d28d9]">attendances/</code>. Foto referensi wajah murid di <code className="font-mono text-[#6d28d9]">faces/</code> dan catatan database ({data.database?.students ?? 0} murid, {data.database?.attendances ?? 0} presensi, {data.database?.message_logs ?? 0} log pesan) tidak pernah dihapus.
                </p>

                <div className="flex justify-end pt-2">
                  <button type="submit" disabled={savingPolicy} className="nb-btn nb-btn-primary nb-btn-sm">
                    <Save size={14} /> {savingPolicy ? 'Menyimpan...' : 'Simpan Kebijakan'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </>
      )}

      <ConfirmModal
        isOpen={confirmModal.isOpen}
        onClose={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
        onConfirm={executeCleanup}
        title={confirmModal.title}
        message={confirmModal.message}
        confirmText="Ya, Bersihkan"
        cancelText="Batal"
        type="warning"
      />
    </div>
  );
}
