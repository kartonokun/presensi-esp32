import React, { useState, useEffect } from 'react';
import { Settings, Save, Clock, MapPin, Loader2, KeyRound, Eye, EyeOff, ShieldCheck, AlertCircle, ScanFace, PlugZap, CheckCircle2, XCircle } from 'lucide-react';
import api from '../lib/api';
import { useToast } from '../contexts/ToastContext';
import Skeleton from '../components/Skeleton';

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState('general'); // 'general' | 'apikeys'
  const toast = useToast();

  // General Settings State
  const [settings, setSettings] = useState({
    school_name: '',
    time_in: '',
    time_out: '',
    late_tolerance: '',
    timezone: 'Asia/Jakarta',
    ai_enabled: '0'
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // API Keys State
  const [apiKeys, setApiKeys] = useState({});
  const [keyInputValues, setKeyInputValues] = useState({});
  const [visibleKeys, setVisibleKeys] = useState({}); // toggle visibility for passwords/keys
  const [groupEnabled, setGroupEnabled] = useState({});
  const [togglingGroup, setTogglingGroup] = useState(null);
  const [testingGroup, setTestingGroup] = useState(null);
  const [testResults, setTestResults] = useState({});
  const [loadingKeys, setLoadingKeys] = useState(true);
  const [savingKeys, setSavingKeys] = useState(false);

  useEffect(() => {
    fetchSettings();
    fetchApiKeys();
  }, []);

  const fetchSettings = async () => {
    try {
      const response = await api.get('/settings');
      setSettings(response.data);
    } catch (error) {
      toast.error('Gagal memuat pengaturan umum');
    } finally {
      setLoading(false);
    }
  };

  const fetchApiKeys = async () => {
    try {
      const response = await api.get('/settings/api-keys');
      setApiKeys(response.data);
      
      // Initialize inputs with masked values & group ON/OFF states
      const initialInputs = {};
      const initialEnabled = {};
      Object.keys(response.data).forEach(key => {
        initialInputs[key] = response.data[key].masked || '';
        const grp = response.data[key].group;
        if (grp && initialEnabled[grp] === undefined) {
          initialEnabled[grp] = response.data[key].group_enabled ?? true;
        }
      });
      setKeyInputValues(initialInputs);
      setGroupEnabled(initialEnabled);
    } catch (error) {
      toast.error('Gagal memuat API keys');
    } finally {
      setLoadingKeys(false);
    }
  };

  const handleSaveGeneral = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/settings', settings);
      toast.success('Pengaturan umum berhasil disimpan');
    } catch (error) {
      toast.error('Gagal menyimpan pengaturan umum');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveApiKeys = async (e) => {
    e.preventDefault();
    setSavingKeys(true);
    try {
      const payload = {};
      // Only send values that have been changed (don't send placeholders starting with •)
      Object.keys(keyInputValues).forEach(key => {
        const val = keyInputValues[key];
        if (val && !val.startsWith('•')) {
          payload[key] = val;
        }
      });
      
      await api.post('/settings/api-keys', payload);
      toast.success('Kunci API berhasil disimpan dan dienkripsi');
      // Refresh to get updated masked values
      await fetchApiKeys();
    } catch (error) {
      toast.error('Gagal menyimpan kunci API');
    } finally {
      setSavingKeys(false);
    }
  };

  const toggleVisibility = (key) => {
    setVisibleKeys(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const handleToggleGroup = async (group) => {
    const nextEnabled = !(groupEnabled[group] ?? true);
    setTogglingGroup(group);
    try {
      const res = await api.post('/settings/toggle-group', { group, enabled: nextEnabled });
      setGroupEnabled(prev => ({ ...prev, [group]: nextEnabled }));
      if (group === 'face') {
        setKeyInputValues(prev => ({ ...prev, face_recognition_enabled: nextEnabled ? '1' : '0' }));
      }
      toast.success(res.data.message);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal mengubah status API Key.');
    } finally {
      setTogglingGroup(null);
    }
  };

  const handleTestConnection = async (group) => {
    setTestingGroup(group);
    try {
      const res = await api.post('/settings/test-connection', { group });
      setTestResults(prev => ({ ...prev, [group]: { ok: true, message: res.data.message } }));
      toast.success(res.data.message);
    } catch (err) {
      const msg = err.response?.data?.message || 'Gagal menguji koneksi API.';
      setTestResults(prev => ({ ...prev, [group]: { ok: false, message: msg } }));
      toast.error(msg);
    } finally {
      setTestingGroup(null);
    }
  };

  // Group API Keys for UI
  const groupedKeys = Object.entries(apiKeys).reduce((acc, [key, data]) => {
    if (!acc[data.group]) acc[data.group] = [];
    acc[data.group].push({ key, ...data });
    return acc;
  }, {});

  if (loading || loadingKeys) {
    return (
      <div className="space-y-8 animate-fade-in max-w-4xl mx-auto">
        <div className="space-y-2">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-72" />
        </div>
        <div className="flex gap-4">
          <Skeleton className="h-10 w-32" />
          <Skeleton className="h-10 w-32" />
        </div>
        <div className="nb-card p-0 bg-white overflow-hidden">
          <div className="p-6 border-b-[2.5px] border-black bg-[#e5dfd6]">
            <Skeleton className="h-6 w-40" />
          </div>
          <div className="p-8 space-y-8">
            <Skeleton.Field />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <Skeleton.Field />
              <Skeleton.Field />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <Skeleton.Field />
              <Skeleton.Field />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-fade-in max-w-4xl mx-auto pb-12">
      <div>
        <h2 className="text-3xl font-black text-[#0d0d0d] tracking-tight">Pengaturan Sistem</h2>
        <p className="text-sm font-bold text-gray-500 mt-1">Konfigurasi operasional dan integrasi sistem absensi</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-3 border-b-[3px] border-black pb-3">
        <button
          onClick={() => setActiveTab('general')}
          className={`nb-btn nb-btn-md ${activeTab === 'general' ? 'nb-btn-primary scale-105' : 'nb-btn-white'}`}
        >
          <Settings size={16} /> Umum
        </button>
        <button
          onClick={() => setActiveTab('apikeys')}
          className={`nb-btn nb-btn-md ${activeTab === 'apikeys' ? 'bg-[#ffed4a] text-black scale-105 border-[2.5px] border-black' : 'nb-btn-white'}`}
        >
          <KeyRound size={16} /> Kunci API Integrasi
        </button>
      </div>

      {/* General Settings Tab */}
      {activeTab === 'general' && (
        <div className="nb-card p-0 bg-white overflow-hidden animate-fade-in">
          <div className="p-6 border-b-[2.5px] border-black bg-[#84cc16] flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Settings size={24} className="text-[#0d0d0d]" />
              <h3 className="text-xl font-black text-[#0d0d0d]">Konfigurasi Umum</h3>
            </div>
          </div>
          
          <form onSubmit={handleSaveGeneral} className="p-8 space-y-8">
            <div className="space-y-3">
              <label className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-2">
                <MapPin size={14} /> Nama Institusi / Sekolah
              </label>
              <input 
                type="text" 
                required
                className="nb-input w-full text-lg font-bold" 
                placeholder="Contoh: SMK Negeri 1 Nusantara"
                value={settings.school_name}
                onChange={(e) => setSettings({...settings, school_name: e.target.value})}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-3">
                <label className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-2 text-[#3b82f6]">
                  <Clock size={14} /> Jam Masuk
                </label>
                <input 
                  type="time" 
                  required
                  className="nb-input w-full font-mono text-lg font-bold" 
                  value={settings.time_in}
                  onChange={(e) => setSettings({...settings, time_in: e.target.value})}
                />
              </div>
              <div className="space-y-3">
                <label className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-2 text-[#ef4444]">
                  <Clock size={14} /> Jam Pulang
                </label>
                <input 
                  type="time" 
                  required
                  className="nb-input w-full font-mono text-lg font-bold" 
                  value={settings.time_out}
                  onChange={(e) => setSettings({...settings, time_out: e.target.value})}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-3">
                <label className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-2 text-[#f97316]">
                  Toleransi Keterlambatan (Menit)
                </label>
                <div className="relative">
                  <input 
                    type="number" 
                    min="0"
                    required
                    className="nb-input w-full font-mono text-lg font-bold pl-4 pr-16" 
                    value={settings.late_tolerance}
                    onChange={(e) => setSettings({...settings, late_tolerance: e.target.value})}
                  />
                  <div className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-bold text-gray-400">
                    MENIT
                  </div>
                </div>
              </div>
              
              <div className="space-y-3">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input 
                    type="checkbox" 
                    className="nb-checkbox w-6 h-6 border-2 border-black rounded"
                    checked={settings.ai_enabled === '1'}
                    onChange={(e) => setSettings({...settings, ai_enabled: e.target.checked ? '1' : '0'})}
                  />
                  <span className="text-sm font-black uppercase tracking-wider">Aktifkan Analisis AI</span>
                </label>
                <p className="text-[11px] font-bold text-gray-500 pl-9">Gunakan AI untuk rekomendasi kehadiran</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-3">
                <label className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-2">
                  Zona Waktu Server
                </label>
                <select 
                  className="nb-input w-full font-bold bg-white"
                  value={settings.timezone}
                  onChange={(e) => setSettings({...settings, timezone: e.target.value})}
                >
                  <option value="Asia/Jakarta">WIB (Asia/Jakarta)</option>
                  <option value="Asia/Makassar">WITA (Asia/Makassar)</option>
                  <option value="Asia/Jayapura">WIT (Asia/Jayapura)</option>
                </select>
              </div>
            </div>

            <div className="pt-6 border-t-[2.5px] border-black flex justify-end">
              <button 
                type="submit" 
                disabled={saving}
                className="nb-btn nb-btn-primary flex items-center gap-2 text-lg px-8 py-3"
              >
                {saving ? <Loader2 size={24} className="animate-spin" /> : <Save size={24} />}
                Simpan Pengaturan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* API Keys Tab */}
      {activeTab === 'apikeys' && (
        <div className="nb-card p-0 bg-white overflow-hidden animate-fade-in">
          <div className="p-6 border-b-[2.5px] border-black bg-[#ffed4a] flex items-center justify-between">
            <div className="flex items-center gap-3">
              <KeyRound size={24} className="text-[#0d0d0d]" />
              <h3 className="text-xl font-black text-[#0d0d0d]">Manajemen Kunci API & Integrasi</h3>
            </div>
            <div className="hidden sm:flex items-center gap-1.5 bg-white border-2 border-black rounded px-3 py-1 text-[11px] font-bold">
              <ShieldCheck size={14} className="text-green-600" /> Disimpan Terenkripsi
            </div>
          </div>
          
          <form onSubmit={handleSaveApiKeys} className="p-8 space-y-10">
            <div className="bg-[#e5dfd6] border-[2px] border-black p-4 rounded-lg flex gap-3 text-sm font-bold text-[#0d0d0d]">
              <AlertCircle size={20} className="text-black flex-shrink-0" />
              <p>Data sensitif dienkripsi secara aman di database. Kolom hanya menampilkan beberapa karakter terakhir. Untuk mengubah kunci, langsung ketik kunci baru dan tekan simpan.</p>
            </div>

            {/* Loop through groups */}
            {Object.entries(groupedKeys).map(([group, keys]) => {
              const groupInfo = {
                whatsapp: {
                  title: '📱 WhatsApp Integrasi',
                  desc: 'Digunakan untuk mengirim notifikasi kehadiran otomatis (tap RFID/IoT, Presensi Manual, dan Presensi Massal) ke WhatsApp orang tua/wali melalui Fonnte atau WhatsApp Official Cloud API.',
                },
                telegram: {
                  title: '✈️ Telegram Bot',
                  desc: 'Digunakan untuk mengirim notifikasi presensi murid ke Telegram orang tua/wali melalui Bot API (buat bot dan ambil token dari @BotFather).',
                },
                ai: {
                  title: '🤖 Gemini AI',
                  desc: 'Digunakan oleh menu Analitik AI untuk menganalisis tren kehadiran murid dan menyusun rekomendasi pembinaan untuk Walikelas/Kesiswaan/BK (dapatkan API key di aistudio.google.com).',
                },
                email: {
                  title: '📧 Email Layanan',
                  desc: 'Digunakan untuk pengiriman email notifikasi sistem dan laporan melalui server SMTP atau layanan Resend API.',
                },
                security: {
                  title: '🛡️ Keamanan (CAPTCHA)',
                  desc: 'Melindungi halaman login dari akses bot otomatis menggunakan Google reCAPTCHA atau Cloudflare Turnstile.',
                },
                face: {
                  title: '👤 Face Recognition (Pengenalan Wajah)',
                  desc: 'Memvalidasi kecocokan wajah murid pada foto dari ESP32-CAM menggunakan Face++ atau AWS Rekognition. Jika nonaktif, presensi RFID tetap berjalan dan foto tetap tersimpan sebagai bukti.',
                },
              }[group] || { title: group, desc: null };

              const result = testResults[group];
              const isEnabled = groupEnabled[group] ?? true;

              return (
              <div key={group} className="space-y-4">
                <div className="border-b-2 border-black pb-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <h4 className="text-sm font-black uppercase tracking-wider text-[#0d0d0d]">
                        {groupInfo.title}
                      </h4>
                      <span className={`px-2 py-0.5 rounded border border-black text-[10px] font-black uppercase ${
                        isEnabled ? 'bg-[#84cc16] text-black' : 'bg-gray-200 text-gray-600'
                      }`}>
                        {isEnabled ? 'AKTIF (ON)' : 'NONAKTIF (OFF)'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleGroup(group)}
                        disabled={togglingGroup === group}
                        className={`nb-btn nb-btn-xs font-black whitespace-nowrap ${
                          isEnabled
                            ? 'bg-[#84cc16] hover:bg-lime-400 text-black'
                            : 'bg-gray-200 hover:bg-gray-300 text-gray-700'
                        }`}
                        title="Klik untuk mengaktifkan / menonaktifkan integrasi API ini"
                      >
                        {togglingGroup === group ? <Loader2 size={13} className="animate-spin" /> : null}
                        {isEnabled ? 'ON' : 'OFF'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTestConnection(group)}
                        disabled={testingGroup === group}
                        className="nb-btn nb-btn-white nb-btn-xs font-extrabold hover:bg-[#ffed4a] whitespace-nowrap"
                      >
                        {testingGroup === group ? <Loader2 size={13} className="animate-spin" /> : <PlugZap size={13} />}
                        {testingGroup === group ? 'Menguji...' : 'Tes Koneksi API'}
                      </button>
                    </div>
                  </div>
                  {groupInfo.desc && (
                    <p className="text-xs font-semibold text-gray-600 leading-relaxed">
                      <span className="font-black text-[#6d28d9]">Keterangan Integrasi:</span> {groupInfo.desc}
                    </p>
                  )}
                  {result && (
                    <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-bold ${
                      result.ok
                        ? 'bg-green-100 border-green-700 text-green-900'
                        : 'bg-rose-100 border-rose-700 text-rose-900'
                    }`}>
                      {result.ok ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                      <span>{result.message}</span>
                    </div>
                  )}
                </div>
                <div className={`grid grid-cols-1 lg:grid-cols-2 gap-6 transition-opacity ${isEnabled ? 'opacity-100' : 'opacity-50'}`}>
                  {keys.map((item) => {
                    // Logic to hide/show fields based on selected provider
                    if (item.group === 'whatsapp' && item.key !== 'wa_provider') {
                      const provider = keyInputValues['wa_provider'] || 'fonnte';
                      if (item.provider && item.provider !== provider) return null;
                    }
                    if (item.group === 'email') {
                      const provider = keyInputValues['mail_provider'] || 'smtp';
                      // Always show provider dropdown, and the 'from' fields
                      if (item.key !== 'mail_provider' && item.key !== 'mail_from_address' && item.key !== 'mail_from_name') {
                        if (provider === 'resend' && !item.key.startsWith('resend_')) return null;
                        if (provider === 'smtp' && item.key.startsWith('resend_')) return null;
                      }
                    }
                    if (item.group === 'security' && item.key !== 'captcha_provider') {
                      const provider = keyInputValues['captcha_provider'] || 'none';
                      if (provider === 'none') return null;
                    }
                    if (item.group === 'face' && item.key !== 'face_recognition_enabled') {
                      const enabled = keyInputValues['face_recognition_enabled'] || '0';
                      if (enabled === '0') return null;
                      const provider = keyInputValues['face_recognition_provider'] || 'facepp';
                      if (item.provider && item.provider !== provider) return null;
                    }
                    
                    return (
                    <div key={item.key} className="space-y-2">
                      <div className="flex justify-between items-end">
                        <label className="text-[11px] font-bold uppercase tracking-wider">{item.label}</label>
                        {item.is_set ? (
                          <span className="text-[10px] font-black text-green-600 bg-green-100 border border-green-600 px-1.5 py-0.5 rounded">Tersimpan ✓</span>
                        ) : (
                          <span className="text-[10px] font-black text-yellow-600 bg-yellow-100 border border-yellow-600 px-1.5 py-0.5 rounded">Kosong ⚠</span>
                        )}
                      </div>
                      
                      <div className="relative">
                        {item.type === 'select' ? (
                          <select
                            className="nb-input w-full font-bold text-sm bg-white"
                            value={keyInputValues[item.key] || ''}
                            onChange={(e) => setKeyInputValues({...keyInputValues, [item.key]: e.target.value})}
                          >
                            <option value="" disabled>Pilih opsi...</option>
                            {item.options && Object.entries(item.options).map(([val, text]) => (
                              <option key={val} value={val}>{text}</option>
                            ))}
                          </select>
                        ) : (
                          <>
                            <input
                              type={item.is_secret && !visibleKeys[item.key] && !keyInputValues[item.key]?.startsWith('•') ? "password" : "text"}
                              className="nb-input w-full font-mono text-sm pr-10"
                              placeholder={`Masukkan ${item.label} baru...`}
                              value={keyInputValues[item.key] || ''}
                              onChange={(e) => setKeyInputValues({...keyInputValues, [item.key]: e.target.value})}
                              onFocus={() => {
                                if (keyInputValues[item.key]?.startsWith('•')) {
                                  setKeyInputValues({...keyInputValues, [item.key]: ''});
                                }
                              }}
                            />
                            {item.is_secret && (
                              <button
                                type="button"
                                onClick={() => toggleVisibility(item.key)}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-black transition-colors"
                              >
                                {visibleKeys[item.key] ? <EyeOff size={18} /> : <Eye size={18} />}
                              </button>
                            )}
                          </>
                        )}
                      </div>
                      
                      {item.desc && (
                        <p className="text-[11px] font-bold text-gray-500 mt-1.5 leading-tight">{item.desc}</p>
                      )}
                    </div>
                    );
                  })}
                </div>
              </div>
              );
            })}

            <div className="pt-6 border-t-[2.5px] border-black flex justify-end">
              <button 
                type="submit" 
                disabled={savingKeys}
                className="nb-btn border-[2.5px] border-black bg-white hover:bg-gray-50 text-black flex items-center gap-2 text-lg px-8 py-3 font-black shadow-[4px_4px_0_#0d0d0d] active:shadow-[1px_1px_0_#0d0d0d]"
              >
                {savingKeys ? <Loader2 size={24} className="animate-spin" /> : <Save size={24} />}
                Simpan & Enkripsi Kunci
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
