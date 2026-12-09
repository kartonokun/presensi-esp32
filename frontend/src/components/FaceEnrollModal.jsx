import React, { useState, useEffect, useRef } from 'react';
import {
  ScanFace, X, Camera, Upload, Wifi, Loader2, Trash2,
  RotateCcw, CheckCircle2, ArrowLeft, ArrowRight, Sun, Moon, AlertTriangle, Sparkles
} from 'lucide-react';
import api from '../lib/api';
import { useToast } from '../contexts/ToastContext';

const POSE_STAGES = [
  {
    key: 'front',
    step: 1,
    label: 'Hadap Depan',
    instruction: 'Tatap lurus ke kamera dan posisikan wajah di dalam bingkai oval.',
    hint: 'Depan',
  },
  {
    key: 'left',
    step: 2,
    label: 'Toleh Kiri',
    instruction: 'Tolehkan wajah sedikit ke kiri (±15–25°) agar sudut samping terekam.',
    hint: 'Kiri',
  },
  {
    key: 'right',
    step: 3,
    label: 'Toleh Kanan',
    instruction: 'Tolehkan wajah sedikit ke kanan (±15–25°) untuk melengkapi sampel.',
    hint: 'Kanan',
  },
];

const storageBaseUrl = () => (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace('/api', '');

export default function FaceEnrollModal({ isOpen, student, onClose, onUpdated }) {
  const { addToast } = useToast();

  const [activePose, setActivePose] = useState('front');
  const [sourceMode, setSourceMode] = useState('camera'); // 'camera' | 'upload' | 'esp32cam'
  const [photos, setPhotos] = useState({}); // { front: '...', left: '...', right: '...' }

  const [file, setFile] = useState(null);
  const [capturedPath, setCapturedPath] = useState(null);
  const [preview, setPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Webcam state
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [brightness, setBrightness] = useState(null); // 0..255
  const [countdown, setCountdown] = useState(null); // null | 3 | 2 | 1

  // ESP32-CAM state
  const [camDevices, setCamDevices] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [selectedDeviceIp, setSelectedDeviceIp] = useState('');
  const [waitingCam, setWaitingCam] = useState(false);
  const [espStreamEnabled, setEspStreamEnabled] = useState(false);
  const [streamError, setStreamError] = useState(false);
  const streamImgRef = useRef(null);

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const countdownTimerRef = useRef(null);

  const stopCamera = () => {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setCountdown(null);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setBrightness(null);
  };

  // Sync initial photos when modal opens
  useEffect(() => {
    if (!isOpen || !student) {
      stopCamera();
      setWaitingCam(false);
      return;
    }

    const initialPhotos = { ...(student.reference_photos || {}) };
    if (student.reference_photo_path && !initialPhotos.front) {
      initialPhotos.front = student.reference_photo_path;
    }
    setPhotos(initialPhotos);

    // Pick first missing pose, or 'front' if all exist
    const firstMissing = POSE_STAGES.find(s => !initialPhotos[s.key])?.key || 'front';
    setActivePose(firstMissing);
    setFile(null);
    setCapturedPath(null);
    setPreview(null);
    setSourceMode('camera');
    setWaitingCam(false);
    setStreamError(false);
    setSelectedDeviceIp('');

    api.get('/devices').then(res => {
      const list = (res.data.devices ?? []).filter(d => d.is_online);
      setCamDevices(list);
      const espCam = list.find(d => d.type === 'esp32_cam') || list[0];
      if (espCam) {
        setSelectedDeviceId(String(espCam.id));
        setSelectedDeviceIp(espCam.ip_address || '');
      }
    }).catch(() => setCamDevices([]));

    return () => stopCamera();
  }, [isOpen, student?.id]);

  // Start webcam automatically when in 'camera' mode and no preview is held
  const startCamera = async () => {
    stopCamera();
    setCameraError('');
    setFile(null);
    setCapturedPath(null);
    setPreview(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Kamera web tidak didukung di browser ini atau memerlukan koneksi HTTPS / localhost.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError('Gagal mengakses kamera. Pastikan izin kamera di browser sudah diizinkan.');
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    if (sourceMode === 'camera' && !preview) {
      startCamera();
    } else {
      stopCamera();
    }
  }, [isOpen, sourceMode, activePose]);

  // Real-time brightness check every 500ms while camera is active
  useEffect(() => {
    if (!cameraActive) return;
    const canvas = document.createElement('canvas');
    canvas.width = 48;
    canvas.height = 36;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const interval = setInterval(() => {
      const video = videoRef.current;
      if (!video || video.readyState < 2) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let sum = 0;
      for (let i = 0; i < data.length; i += 4) {
        sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      }
      setBrightness(Math.round(sum / (data.length / 4)));
    }, 500);

    return () => clearInterval(interval);
  }, [cameraActive]);

  // Poll ESP32-CAM capture when waitingCam is true
  useEffect(() => {
    if (!isOpen || sourceMode !== 'esp32cam' || !waitingCam || !selectedDeviceId) return;

    const interval = setInterval(async () => {
      try {
        const res = await api.get(`/students/enroll-cam-latest?device_id=${selectedDeviceId}`);
        const cap = res.data.capture;
        if (cap && cap.path) {
          setCapturedPath(cap.path);
          setPreview(cap.url);
          setWaitingCam(false);
          addToast({ type: 'success', title: 'Foto Diterima!', message: 'Foto dari ESP32-CAM siap disimpan.' });
        }
      } catch {
        // Silent polling error
      }
    }, 2000);

    return () => clearInterval(interval);
  }, [isOpen, sourceMode, waitingCam, selectedDeviceId]);

  const captureFromCamera = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    // Mirror horizontally to match preview
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const capturedFile = new File([blob], `${activePose}.jpg`, { type: 'image/jpeg' });
      setFile(capturedFile);
      setCapturedPath(null);
      setPreview(URL.createObjectURL(blob));
      stopCamera();
    }, 'image/jpeg', 0.92);
  };

  const startCountdownCapture = () => {
    if (!cameraActive || countdown !== null) return;
    let count = 3;
    setCountdown(count);
    countdownTimerRef.current = setInterval(() => {
      count -= 1;
      if (count <= 0) {
        clearInterval(countdownTimerRef.current);
        countdownTimerRef.current = null;
        setCountdown(null);
        captureFromCamera();
      } else {
        setCountdown(count);
      }
    }, 1000);
  };

  const handleRequestEsp32Cam = async () => {
    if (!selectedDeviceId) return;
    setPreview(null);
    setCapturedPath(null);
    setFile(null);
    try {
      await api.post('/students/enroll-cam-request', { device_id: selectedDeviceId });
      setWaitingCam(true);
      addToast({ type: 'info', title: 'ESP32-CAM Siap', message: 'Silakan tempelkan kartu di ESP32-CAM untuk mengambil foto.' });
    } catch {
      addToast({ type: 'error', title: 'Gagal', message: 'Gagal mengaktifkan mode tangkap ESP32-CAM.' });
    }
  };

  // Ambil snapshot JPEG dari endpoint /capture ESP32-CAM (bukan canvas – hindari tainted CORS)
  const captureFromStream = async () => {
    if (!selectedDeviceIp) return;
    try {
      addToast({ type: 'info', title: 'Mengambil...', message: 'Mengambil snapshot dari ESP32-CAM.' });
      const res = await fetch(`http://${selectedDeviceIp}:81/capture`, { mode: 'no-cors' });
      // mode: no-cors → kita tidak bisa baca body, gunakan blob via URL langsung
      // Gunakan fetch biasa via proxy jika CORS tidak tersedia, fallback ke direct URL
      throw new Error('no-cors'); // selalu fallback ke metode blob URL
    } catch {
      // Fallback: buat blob langsung dari URL dengan XMLHttpRequest (bypass no-cors)
      try {
        const blob = await new Promise((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open('GET', `http://${selectedDeviceIp}:81/capture`, true);
          xhr.responseType = 'blob';
          xhr.timeout = 5000;
          xhr.onload = () => xhr.status === 200 ? resolve(xhr.response) : reject(new Error(`HTTP ${xhr.status}`));
          xhr.onerror = reject;
          xhr.ontimeout = reject;
          xhr.send();
        });
        const capturedFile = new File([blob], `${activePose}_esp32.jpg`, { type: 'image/jpeg' });
        setFile(capturedFile);
        setCapturedPath(null);
        setPreview(URL.createObjectURL(blob));
        addToast({ type: 'success', title: 'Snapshot Diambil!', message: 'Foto dari ESP32-CAM berhasil. Klik Simpan untuk menyimpan.' });
      } catch (err) {
        addToast({ type: 'error', title: 'Gagal Snapshot', message: 'Tidak dapat terhubung ke ESP32-CAM. Pastikan firmware sudah di-flash ulang dengan endpoint /capture.' });
      }
    }
  };

  const handleFileChange = (e) => {
    const selected = e.target.files[0];
    if (!selected) return;
    setFile(selected);
    setCapturedPath(null);
    setPreview(URL.createObjectURL(selected));
  };

  const handleSavePose = async (e) => {
    e.preventDefault();
    if (!file && !capturedPath) return;

    setSaving(true);
    try {
      let res;
      if (file) {
        const fd = new FormData();
        fd.append('pose', activePose);
        fd.append('photo', file);
        res = await api.post(`/students/${student.id}/enroll-face`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      } else {
        res = await api.post(`/students/${student.id}/enroll-face`, {
          pose: activePose,
          captured_path: capturedPath,
        });
      }

      const updatedPhotos = res.data.reference_photos || { ...photos, [activePose]: true };
      setPhotos(updatedPhotos);
      onUpdated();

      const nextMissing = POSE_STAGES.find(s => s.key !== activePose && !updatedPhotos[s.key]);
      if (nextMissing) {
        addToast({ type: 'success', title: 'Tersimpan!', message: `Sampel "${POSE_STAGES.find(p => p.key === activePose)?.label}" disimpan. Lanjut ke ${nextMissing.label}.` });
        setFile(null);
        setCapturedPath(null);
        setPreview(null);
        setActivePose(nextMissing.key);
      } else {
        addToast({ type: 'success', title: 'Pendaftaran Lengkap!', message: `Seluruh sampel wajah ${student.name} berhasil disimpan.` });
        setFile(null);
        setCapturedPath(null);
        setPreview(null);
      }
    } catch (err) {
      addToast({ type: 'error', title: 'Gagal', message: err.response?.data?.message || 'Gagal menyimpan foto wajah.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePose = async (poseKey) => {
    setDeleting(true);
    try {
      const res = await api.delete(`/students/${student.id}/enroll-face?pose=${poseKey}`);
      setPhotos(res.data.reference_photos || {});
      onUpdated();
      addToast({ type: 'success', title: 'Dihapus', message: `Foto ${poseKey} dihapus.` });
    } catch {
      addToast({ type: 'error', title: 'Gagal', message: 'Gagal menghapus foto referensi.' });
    } finally {
      setDeleting(false);
    }
  };

  if (!isOpen || !student) return null;

  const currentStage = POSE_STAGES.find(s => s.key === activePose) || POSE_STAGES[0];
  const savedCount = POSE_STAGES.filter(s => Boolean(photos[s.key])).length;

  const brightnessBadge = brightness === null ? null : (
    brightness < 55
      ? { icon: Moon, text: 'Terlalu Gelap — tambah cahaya', cls: 'bg-rose-500 text-white' }
      : brightness > 215
        ? { icon: AlertTriangle, text: 'Terlalu Terang / Silau', cls: 'bg-[#facc15] text-black' }
        : { icon: Sun, text: 'Pencahayaan Bagus', cls: 'bg-[#84cc16] text-black' }
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="fixed inset-0" onClick={() => { stopCamera(); onClose(); }} />

      <div className="bg-[#f2ede4] w-full max-w-xl border-[4px] border-black rounded-2xl shadow-[8px_8px_0_#0d0d0d] overflow-hidden relative z-10 max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b-[3px] border-black bg-white">
          <div>
            <div className="flex items-center gap-2">
              <ScanFace size={22} className="text-[#6d28d9]" />
              <h3 className="text-xl font-black text-[#0d0d0d]">Pendaftaran Wajah (3 Sampel)</h3>
              <span className={`text-[11px] font-black px-2 py-0.5 rounded border-2 border-black ${savedCount === 3 ? 'bg-[#84cc16]' : 'bg-[#facc15]'}`}>
                {savedCount}/3
              </span>
            </div>
            <p className="text-xs font-bold text-gray-500 mt-0.5">{student.name} · {student.class_name}</p>
          </div>
          <button onClick={() => { stopCamera(); onClose(); }} className="nb-btn nb-btn-white nb-btn-icon-sm">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSavePose} className="p-5 space-y-4 overflow-y-auto">
          {/* 3-Step Stage Selector */}
          <div className="grid grid-cols-3 gap-2">
            {POSE_STAGES.map((stage) => {
              const isSaved = Boolean(photos[stage.key]);
              const isActive = activePose === stage.key;
              return (
                <button
                  key={stage.key}
                  type="button"
                  onClick={() => {
                    setActivePose(stage.key);
                    setPreview(null);
                    setFile(null);
                    setCapturedPath(null);
                  }}
                  className={`p-2.5 rounded-lg border-[2.5px] border-black text-left transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#6d28d9] text-white shadow-[3px_3px_0_#0d0d0d]'
                      : isSaved
                        ? 'bg-[#dcfce7] text-[#0d0d0d] hover:bg-[#bbf7d0]'
                        : 'bg-white text-[#0d0d0d] hover:bg-gray-50'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-black uppercase tracking-wider opacity-80">Tahap {stage.step}</span>
                    {isSaved && <CheckCircle2 size={14} className={isActive ? 'text-[#84cc16]' : 'text-green-600'} />}
                  </div>
                  <div className="text-xs font-black truncate">{stage.label}</div>
                </button>
              );
            })}
          </div>

          {/* Stage Instruction Banner */}
          <div className="bg-white border-[2px] border-black rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {activePose === 'left' && <ArrowLeft size={18} className="text-[#6d28d9] flex-shrink-0" />}
              {activePose === 'right' && <ArrowRight size={18} className="text-[#6d28d9] flex-shrink-0" />}
              {activePose === 'front' && <Sparkles size={18} className="text-[#6d28d9] flex-shrink-0" />}
              <p className="text-xs font-bold text-[#0d0d0d]">{currentStage.instruction}</p>
            </div>
            {photos[activePose] && (
              <div className="flex items-center gap-2 flex-shrink-0">
                <img
                  src={`${storageBaseUrl()}/storage/${photos[activePose]}?t=${Date.now()}`}
                  alt={activePose}
                  className="w-9 h-9 object-cover rounded border-2 border-black"
                />
                <button
                  type="button"
                  onClick={() => handleDeletePose(activePose)}
                  disabled={deleting}
                  title="Hapus sampel ini"
                  className="nb-btn nb-btn-rose nb-btn-icon-sm"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            )}
          </div>

          {/* Source Mode Tabs */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => { setSourceMode('camera'); setPreview(null); setFile(null); setCapturedPath(null); setWaitingCam(false); }}
              className={`nb-btn nb-btn-xs justify-center py-2 ${sourceMode === 'camera' ? 'nb-btn-yellow' : 'nb-btn-white'}`}
            >
              <Camera size={14} /> Kamera Web
            </button>
            <button
              type="button"
              onClick={() => { setSourceMode('esp32cam'); setPreview(null); setFile(null); setCapturedPath(null); }}
              className={`nb-btn nb-btn-xs justify-center py-2 ${sourceMode === 'esp32cam' ? 'nb-btn-yellow' : 'nb-btn-white'}`}
            >
              <Wifi size={14} /> ESP32-CAM
            </button>
            <button
              type="button"
              onClick={() => { setSourceMode('upload'); setPreview(null); setFile(null); setCapturedPath(null); setWaitingCam(false); }}
              className={`nb-btn nb-btn-xs justify-center py-2 ${sourceMode === 'upload' ? 'nb-btn-yellow' : 'nb-btn-white'}`}
            >
              <Upload size={14} /> Upload File
            </button>
          </div>

          {/* Preview captured/uploaded photo */}
          {preview ? (
            <div className="bg-white border-[2.5px] border-black rounded-xl p-4 text-center space-y-3 shadow-[4px_4px_0_#0d0d0d]">
              <p className="text-[11px] font-black uppercase tracking-wider text-[#6d28d9]">
                Preview Sampel: {currentStage.label}
              </p>
              <img
                src={preview}
                alt="Preview"
                className="w-48 h-48 object-cover border-[3px] border-black rounded-xl shadow-[3px_3px_0_#000] mx-auto"
              />
              <div className="flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPreview(null);
                    setFile(null);
                    setCapturedPath(null);
                    if (sourceMode === 'camera') startCamera();
                  }}
                  className="nb-btn nb-btn-white nb-btn-xs"
                >
                  <RotateCcw size={13} /> Ambil Ulang
                </button>
              </div>
            </div>
          ) : sourceMode === 'camera' ? (
            /* Interactive Webcam Feed */
            <div className="space-y-3">
              {cameraError ? (
                <div className="p-4 bg-rose-100 border-2 border-black rounded-lg text-xs font-bold text-rose-700">
                  {cameraError}
                </div>
              ) : (
                <>
                  <div className="relative bg-black border-[3px] border-black rounded-xl overflow-hidden shadow-[4px_4px_0_#0d0d0d]">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-64 object-cover scale-x-[-1]"
                    />

                    {/* Oval Face Guide Overlay */}
                    <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 320 240" preserveAspectRatio="none">
                      <ellipse
                        cx={activePose === 'left' ? 148 : activePose === 'right' ? 172 : 160}
                        cy="115"
                        rx="64"
                        ry="84"
                        fill="none"
                        stroke="#facc15"
                        strokeWidth="3"
                        strokeDasharray="8 6"
                      />
                    </svg>

                    {/* Brightness Indicator */}
                    {brightnessBadge && (
                      <div className={`absolute top-2.5 left-2.5 px-2.5 py-1 rounded-md border-2 border-black text-[11px] font-black flex items-center gap-1.5 shadow-[2px_2px_0_#000] ${brightnessBadge.cls}`}>
                        <brightnessBadge.icon size={13} />
                        {brightnessBadge.text}
                      </div>
                    )}

                    {/* Pose Label Pill */}
                    <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-md border-2 border-black bg-white text-[11px] font-black text-[#0d0d0d] shadow-[2px_2px_0_#000]">
                      {currentStage.step}/3 · {currentStage.label}
                    </div>

                    {/* Countdown Overlay */}
                    {countdown !== null && (
                      <div className="absolute inset-0 bg-black/45 flex items-center justify-center">
                        <span className="text-7xl font-black text-[#facc15] drop-shadow-[4px_4px_0_#000]">
                          {countdown}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={captureFromCamera}
                      disabled={!cameraActive || countdown !== null}
                      className="nb-btn nb-btn-yellow justify-center py-2.5 text-xs disabled:opacity-50"
                    >
                      <Camera size={15} /> Jepret Sekarang
                    </button>
                    <button
                      type="button"
                      onClick={startCountdownCapture}
                      disabled={!cameraActive || countdown !== null}
                      className="nb-btn nb-btn-white justify-center py-2.5 text-xs disabled:opacity-50"
                    >
                      <Loader2 size={15} className={countdown !== null ? 'animate-spin' : 'hidden'} />
                      {countdown !== null ? `Bersiap (${countdown})...` : 'Timer 3 Detik'}
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : sourceMode === 'esp32cam' ? (
            /* ESP32-CAM Live Stream + Capture Mode */
            <div className="bg-white border-[2.5px] border-black rounded-xl p-4 space-y-3 shadow-[4px_4px_0_#0d0d0d]">
              {camDevices.length === 0 ? (
                <div className="p-4 bg-rose-100 border-2 border-black rounded-lg text-xs font-bold text-rose-700 flex items-center gap-2">
                  <Wifi size={16} />
                  Tidak ada perangkat ESP32-CAM yang online. Pastikan ESP32-CAM menyala dan terhubung WiFi.
                </div>
              ) : (
                <>
                  {/* Device selector */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-gray-600">Pilih Perangkat ESP32-CAM</label>
                    <select
                      className="nb-input w-full text-sm font-bold bg-white"
                      value={selectedDeviceId}
                      onChange={e => {
                        setSelectedDeviceId(e.target.value);
                        const dev = camDevices.find(d => String(d.id) === e.target.value);
                        setSelectedDeviceIp(dev?.ip_address || '');
                        setStreamError(false);
                      }}
                    >
                      {camDevices.map(d => (
                        <option key={d.id} value={d.id}>
                          {d.name} {d.ip_address ? `· ${d.ip_address}` : ''} ({d.location || 'Online'})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Live MJPEG Stream Preview (On-Demand Toggle) */}
                  {selectedDeviceIp ? (
                    <div className="relative bg-black border-[3px] border-black rounded-xl overflow-hidden shadow-[4px_4px_0_#0d0d0d]">
                      {/* Pose label pill */}
                      <div className="absolute top-2.5 right-2.5 z-10 px-2.5 py-1 rounded-md border-2 border-black bg-white text-[11px] font-black text-[#0d0d0d] shadow-[2px_2px_0_#000]">
                        {currentStage.step}/3 · {currentStage.label}
                      </div>
                      {/* Toggle Live Stream Button */}
                      <button
                        type="button"
                        onClick={() => {
                          setEspStreamEnabled(v => !v);
                          setStreamError(false);
                        }}
                        className={`absolute top-2.5 left-2.5 z-10 flex items-center gap-1.5 px-2.5 py-1 rounded-md border-2 border-black text-[11px] font-black shadow-[2px_2px_0_#000] cursor-pointer ${
                          espStreamEnabled ? 'bg-[#f43f5e] text-white' : 'bg-[#84cc16] text-black'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${espStreamEnabled ? 'bg-white animate-pulse' : 'bg-black'}`} />
                        {espStreamEnabled ? 'Matikan Stream' : 'Aktifkan Stream'}
                      </button>

                      {!espStreamEnabled ? (
                        <div className="w-full h-52 flex flex-col items-center justify-center gap-2 bg-gray-900 text-white px-4 text-center">
                          <Wifi size={26} className="opacity-60" />
                          <p className="text-xs font-bold">Live stream dimatikan agar ESP32-CAM ringan</p>
                          <p className="text-[11px] text-gray-300">
                            Klik <strong>Aktifkan Stream</strong> jika butuh pratinjau langsung, atau langsung gunakan <strong>Ambil Snapshot</strong> / <strong>Tap Kartu RFID</strong>.
                          </p>
                        </div>
                      ) : streamError ? (
                        <div className="w-full h-52 flex flex-col items-center justify-center gap-2 bg-gray-900 text-white">
                          <Wifi size={28} className="opacity-50" />
                          <p className="text-xs font-bold opacity-70">Stream tidak tersedia</p>
                          <button
                            type="button"
                            onClick={() => setStreamError(false)}
                            className="nb-btn nb-btn-white nb-btn-xs mt-1"
                          >
                            <RotateCcw size={12} /> Coba Lagi
                          </button>
                        </div>
                      ) : (
                        <img
                          ref={streamImgRef}
                          src={`http://${selectedDeviceIp}:81/stream`}
                          alt="ESP32-CAM Live"
                          className="w-full h-52 object-cover"
                          onError={() => setStreamError(true)}
                        />
                      )}
                    </div>
                  ) : (
                    <div className="w-full h-52 flex items-center justify-center bg-gray-100 border-[2px] border-black rounded-xl text-xs font-bold text-gray-500">
                      IP perangkat tidak diketahui. Pastikan ESP32-CAM sudah kirim heartbeat.
                    </div>
                  )}

                  {/* Action buttons */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={captureFromStream}
                      disabled={!selectedDeviceIp || streamError}
                      className="nb-btn nb-btn-yellow justify-center py-2.5 text-xs disabled:opacity-50"
                    >
                      <Camera size={14} /> Ambil Snapshot
                    </button>
                    <button
                      type="button"
                      onClick={handleRequestEsp32Cam}
                      disabled={waitingCam}
                      className="nb-btn nb-btn-white justify-center py-2.5 text-xs disabled:opacity-50"
                    >
                      {waitingCam ? <Loader2 size={14} className="animate-spin" /> : <Wifi size={14} />}
                      {waitingCam ? 'Tunggu tap kartu...' : 'Tap Kartu RFID'}
                    </button>
                  </div>
                  <p className="text-[11px] font-semibold text-gray-500 leading-relaxed">
                    <strong>Ambil Snapshot</strong> — tangkap langsung dari live stream. <br />
                    <strong>Tap Kartu RFID</strong> — tempelkan kartu di ESP32-CAM, foto otomatis dikirim ke server.
                  </p>
                </>
              )}
            </div>
          ) : (
            /* Upload File Mode */
            <div className="bg-white border-[2.5px] border-black rounded-xl p-4 space-y-2">
              <label className="text-[11px] font-bold uppercase tracking-wider">
                Upload Foto ({currentStage.label})
              </label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/jpg"
                onChange={handleFileChange}
                className="nb-input w-full text-sm py-2 cursor-pointer file:nb-btn file:nb-btn-white file:text-xs file:mr-3 file:py-1 file:px-3"
              />
              <p className="text-[11px] text-gray-500 font-bold">Format: JPG/PNG, maks 5MB.</p>
            </div>
          )}

          {/* Footer */}
          <div className="pt-3 border-t-2 border-black flex gap-3 justify-end">
            <button type="button" onClick={() => { stopCamera(); onClose(); }} className="nb-btn nb-btn-white">
              Tutup
            </button>
            <button
              type="submit"
              disabled={saving || (!file && !capturedPath)}
              className="nb-btn nb-btn-primary flex items-center gap-2 disabled:opacity-50"
            >
              {saving ? <Loader2 size={16} className="animate-spin" /> : <ScanFace size={16} />}
              Simpan Sampel ({currentStage.hint})
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
