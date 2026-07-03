import React, { useState, useEffect } from 'react';
import { Cpu, Plus, Trash2, Signal, Eye, EyeOff, Copy, Check } from 'lucide-react';
import api from '../lib/api';
import echo from '../lib/echo';
import { useToast } from '../contexts/ToastContext';
import ConfirmModal from '../components/ConfirmModal';
import Skeleton from '../components/Skeleton';

export default function DevicesPage() {
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const toast = useToast();
  
  const [showAddForm, setShowAddForm] = useState(false);
  const [formData, setFormData] = useState({ name: '', type: 'esp32_cam', location: '' });
  
  // Visibility toggling for tokens
  const [visibleTokens, setVisibleTokens] = useState({});
  const [copiedTokenId, setCopiedTokenId] = useState(null);

  // Copy token to clipboard
  const copyTokenToClipboard = (token, deviceId) => {
    navigator.clipboard.writeText(token).then(() => {
      setCopiedTokenId(deviceId);
      toast.success('Token copied to clipboard!');
      setTimeout(() => setCopiedTokenId(null), 2000);
    }).catch(() => {
      toast.error('Failed to copy token');
    });
  };

  // Toggle token visibility
  const toggleTokenVisibility = (id) => {
    setVisibleTokens(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const [editingDevice, setEditingDevice] = useState(null);

  const handleUpdateDevice = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/devices/${editingDevice.id}`, editingDevice);
      toast.success('Perangkat berhasil diperbarui');
      setEditingDevice(null);
      fetchDevices();
    } catch (error) {
      toast.error('Gagal memperbarui perangkat');
    }
  };

  const handleGenerateNewToken = async (id) => {
    try {
      const response = await api.post(`/devices/${id}/generate-token`);
      toast.success('Token API perangkat berhasil diperbarui');
      fetchDevices();
    } catch (error) {
      toast.error('Gagal memperbarui token API perangkat');
    }
  };


  // Confirmation Modal state
  const [deleteModal, setDeleteModal] = useState({
    isOpen: false,
    deviceId: null,
    deviceName: ''
  });

  useEffect(() => {
    fetchDevices();
  }, []);

  const fetchDevices = async () => {
    try {
      const response = await api.get('/devices');
      setDevices(response.data.devices);
    } catch (error) {
      toast.error('Gagal mengambil data perangkat');
    } finally {
      setLoading(false);
    }
  };

  // Listen for device status changes via WebSocket
  useEffect(() => {
    const channel = echo.channel('devices');

    channel
      .listen('.device.connected', (event) => {
        // Update device status to online
        setDevices(prev => prev.map(device => 
          device.id === event.device_id 
            ? { ...device, is_online: true }
            : device
        ));
      })
      .listen('.device.disconnected', (event) => {
        // Update device status to offline
        setDevices(prev => prev.map(device => 
          device.id === event.device_id 
            ? { ...device, is_online: false }
            : device
        ));
      });

    return () => {
      echo.leaveChannel('devices');
    };
  }, []);

  const handleAddDevice = async (e) => {
    e.preventDefault();
    try {
      await api.post('/devices', formData);
      toast.success('Perangkat berhasil ditambahkan');
      setFormData({ name: '', type: 'esp32_cam', location: '' });
      setShowAddForm(false);
      fetchDevices();
    } catch (error) {
      toast.error('Gagal menambahkan perangkat');
    }
  };

  const openDeleteModal = (id, name) => {
    setDeleteModal({
      isOpen: true,
      deviceId: id,
      deviceName: name
    });
  };

  const handleDeleteConfirm = async () => {
    const id = deleteModal.deviceId;
    try {
      await api.delete(`/devices/${id}`);
      toast.success('Perangkat berhasil dihapus');
      fetchDevices();
    } catch (error) {
      toast.error('Gagal menghapus perangkat');
    }
  };

  if (loading) {
    return (
      <div className="space-y-8 animate-fade-in">
        <div className="flex justify-between items-center">
          <div className="space-y-2">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-4 w-64" />
          </div>
          <Skeleton className="h-10 w-40 rounded-md" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 3 }).map((_, i) => <Skeleton.DeviceCard key={i} />)}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-3xl font-black text-[#0d0d0d] tracking-tight">Perangkat IoT</h2>
          <p className="text-sm font-bold text-gray-500 mt-1">Kelola scanner ESP32 RFID Anda</p>
        </div>
        {!showAddForm && (
          <button 
            onClick={() => setShowAddForm(true)}
            className="nb-btn nb-btn-primary nb-btn-md"
          >
            <Plus size={16} />
            Tambah Perangkat
          </button>
        )}
      </div>

      {showAddForm && (
        <div className="nb-card p-6 bg-[#f4f4f5]">
          <h3 className="text-lg font-black mb-4">Tambah Perangkat Baru</h3>
          <form onSubmit={handleAddDevice} className="flex gap-4 items-end">
            <div className="flex-1 space-y-2">
              <label className="text-[11px] font-bold uppercase tracking-wider">Nama Perangkat</label>
              <input 
                type="text" 
                required
                className="nb-input w-full" 
                placeholder="Contoh: Scanner Gerbang Depan"
                value={formData.name}
                onChange={(e) => setFormData({...formData, name: e.target.value})}
              />
            </div>
            <div className="flex-1 space-y-2">
              <label className="text-[11px] font-bold uppercase tracking-wider">Tipe Perangkat</label>
              <select 
                className="nb-input w-full bg-white"
                value={formData.type}
                onChange={(e) => setFormData({...formData, type: e.target.value})}
              >
                <option value="esp32_cam">ESP32-CAM (Kamera)</option>
                <option value="esp32">ESP32 Biasa (Tanpa Kamera)</option>
                <option value="esp8266">NodeMCU ESP8266 (Tanpa Kamera)</option>
              </select>
            </div>
            <div className="flex-1 space-y-2">
              <label className="text-[11px] font-bold uppercase tracking-wider">Lokasi</label>
              <input 
                type="text" 
                required
                className="nb-input w-full" 
                placeholder="Contoh: Lobi Utama"
                value={formData.location}
                onChange={(e) => setFormData({...formData, location: e.target.value})}
              />
            </div>
            <div className="flex gap-2">
              <button type="submit" className="nb-btn nb-btn-primary nb-btn-md">Simpan</button>
              <button 
                type="button" 
                onClick={() => setShowAddForm(false)} 
                className="nb-btn nb-btn-white nb-btn-md"
              >
                Batal
              </button>
            </div>
          </form>
        </div>
      )}

      {devices.length === 0 ? (
        <div className="nb-card p-12 bg-white flex flex-col items-center text-center justify-center min-h-[400px]">
          <div className="w-24 h-24 bg-[#ffed4a] border-[3px] border-black shadow-[4px_4px_0_#000] rounded-2xl flex items-center justify-center mb-6">
            <Cpu size={48} className="text-[#0d0d0d]" />
          </div>
          <h3 className="text-2xl font-black text-[#0d0d0d] mb-2">Belum Ada Perangkat</h3>
          <p className="text-gray-600 font-medium max-w-md mb-8">
            Anda belum mendaftarkan satupun perangkat ESP32 ke dalam sistem. Tambahkan perangkat sekarang untuk mendapatkan Token API agar ESP32 bisa terhubung.
          </p>
          <button 
            onClick={() => setShowAddForm(true)}
            className="nb-btn nb-btn-primary nb-btn-xl"
          >
            <Plus size={20} />
            Mulai Registrasi Perangkat
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {devices.map((device) => (
            <div key={device.id} className="nb-card bg-white overflow-hidden group">
              <div className="p-6 border-b-[2.5px] border-black bg-[#e0e7ff] flex justify-between items-start">
                <div className="w-12 h-12 bg-white border-[2.5px] border-black shadow-[2px_2px_0_#000] rounded-xl flex items-center justify-center">
                  <Cpu size={24} className="text-[#4f46e5]" />
                </div>
                <div className={`px-3 py-1 text-xs font-black uppercase tracking-wider border-[2.5px] border-black shadow-[2px_2px_0_#000] rounded-md ${device.is_online ? 'bg-[#84cc16]' : 'bg-[#ef4444] text-white'}`}>
                  {device.is_online ? 'Online' : 'Offline'}
                </div>
              </div>
              <div className="p-6 space-y-4">
                <div>
                  <h3 className="text-xl font-black text-[#0d0d0d] truncate">{device.name}</h3>
                  <div className="flex flex-wrap gap-3 mt-2">
                    <p className="text-sm font-bold text-gray-500 flex items-center gap-1">
                      <Signal size={14} /> {device.location}
                    </p>
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-gray-200 border border-gray-400 text-gray-700">
                      {device.type === 'esp32_cam' ? 'ESP32-CAM' : device.type === 'esp8266' ? 'ESP8266' : 'ESP32'}
                    </span>
                  </div>
                </div>
                
                <div className="bg-[#f4f4f5] border-[2px] border-black rounded-lg p-3 flex justify-between items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">API Token (Rahasia)</p>
                    <code className="text-xs font-mono font-bold break-all text-[#d946ef]">
                      {visibleTokens[device.id] ? device.device_token : '••••••••••••••••••••••••••••••••'}
                    </code>
                  </div>
                  <div className="flex gap-1 flex-shrink-0">
                    <button 
                      onClick={() => copyTokenToClipboard(device.device_token, device.id)}
                      className="p-1.5 hover:bg-[#d946ef] hover:text-white rounded-md border-none cursor-pointer text-gray-500 transition-colors"
                      title="Copy token"
                    >
                      {copiedTokenId === device.id ? <Check size={16} className="text-green-500" /> : <Copy size={16} />}
                    </button>
                    <button 
                      onClick={() => toggleTokenVisibility(device.id)}
                      className="p-1.5 hover:bg-gray-300 rounded-md border-none cursor-pointer text-gray-500 transition-colors"
                      title={visibleTokens[device.id] ? "Sembunyikan" : "Tampilkan"}
                    >
                      {visibleTokens[device.id] ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div className="flex gap-2 pt-2">
                  <button 
                    onClick={() => setEditingDevice(device)}
                    className="nb-btn nb-btn-white nb-btn-sm flex-1 justify-center hover:bg-[#4f46e5] hover:text-white"
                  >
                    Edit
                  </button>
                  <button 
                    onClick={() => openDeleteModal(device.id, device.name)} 
                    className="nb-btn nb-btn-white nb-btn-sm flex-1 justify-center hover:bg-[#ef4444] hover:text-white"
                  >
                    <Trash2 size={14} /> Hapus
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Edit Modal */}
      {editingDevice && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="nb-card bg-white w-full max-w-lg p-6">
            <h3 className="text-xl font-black mb-4">Edit Perangkat</h3>
            <form onSubmit={handleUpdateDevice} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase mb-1">Nama</label>
                <input className="nb-input w-full" value={editingDevice.name} onChange={(e) => setEditingDevice({...editingDevice, name: e.target.value})} />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase mb-1">Tipe Perangkat</label>
                <select className="nb-input w-full" value={editingDevice.type} onChange={(e) => setEditingDevice({...editingDevice, type: e.target.value})}>
                  <option value="esp32_cam">ESP32-CAM (Kamera)</option>
                  <option value="esp32">ESP32 Biasa (Tanpa Kamera)</option>
                  <option value="esp8266">NodeMCU ESP8266 (Tanpa Kamera)</option>
                </select>
              </div>
              <div className="flex justify-between items-center bg-[#f4f4f5] border-[2px] border-black rounded-lg p-3 gap-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">API Token (Klik untuk rubah)</p>
                  <button type="button" onClick={() => handleGenerateNewToken(editingDevice.id)} className="nb-btn nb-btn-white nb-btn-sm">Rubah API Token</button>
              </div>
              <div className="flex gap-2 pt-4">
                <button type="submit" className="nb-btn nb-btn-primary flex-1">Simpan</button>
                <button type="button" onClick={() => setEditingDevice(null)} className="nb-btn nb-btn-white flex-1">Batal</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reusable Confirm Modal for Deleting Devices */}
      <ConfirmModal
        isOpen={deleteModal.isOpen}
        onClose={() => setDeleteModal({ ...deleteModal, isOpen: false })}
        onConfirm={handleDeleteConfirm}
        title="Hapus Perangkat"
        message={`Apakah Anda yakin ingin menghapus perangkat "${deleteModal.deviceName}"? ESP32 yang terhubung dengan perangkat ini tidak akan bisa melakukan pemindaian absensi.`}
        confirmText="Ya, Hapus"
        cancelText="Batal"
        type="danger"
      />
    </div>
  );
}
