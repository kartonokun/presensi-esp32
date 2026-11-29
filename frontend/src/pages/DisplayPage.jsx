import React, { useState, useEffect, useRef } from 'react';
import { Clock } from 'lucide-react';
import api from '../lib/api';

export default function DisplayPage() {
  const [attendances, setAttendances] = useState([]);
  const [latestScan, setLatestScan] = useState(null);
  const [time, setTime] = useState(new Date());
  const [devices, setDevices] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState(localStorage.getItem('display_device_id') || '');
  const connectedRef = useRef(false);
  const timerRef = useRef(null);

  // Digital clock
  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Fetch initial data, devices list, and start polling for new scans
  useEffect(() => {
    fetchDevices();
    fetchLatest(selectedDeviceId);

    // Polling setiap 2 detik untuk menangkap absensi baru
    const interval = setInterval(() => {
      fetchLatest(selectedDeviceId);
    }, 2000);

    return () => clearInterval(interval);
  }, [selectedDeviceId]);

  const fetchDevices = async () => {
    try {
      const response = await api.get('/public/devices');
      setDevices(response.data);
    } catch (error) {
      console.error('Failed to fetch devices', error);
    }
  };

  const fetchLatest = async (deviceId) => {
    try {
      const response = await api.get('/public/attendances/latest', {
        params: { device_id: deviceId }
      });
      setAttendances(response.data);
    } catch (error) {
      console.error('Failed to fetch latest attendances', error);
    }
  };

  const handleNewScan = (scan) => {
    // Show large view for 15 seconds, then clear
    setLatestScan(scan);
    if (timerRef.current) clearTimeout(timerRef.current);
    
    timerRef.current = setTimeout(() => {
      setLatestScan(null);
    }, 15000);

    setAttendances(prev => {
      // Pastikan data baru tidak duplikat di sidebar
      if (prev.length > 0 && prev[0].id === scan.id) return prev;
      const newArr = [scan, ...prev];
      return newArr.slice(0, 5); // Keep only last 5 in sidebar
    });
  };

  // Compare old attendances with new ones to detect new scans for handleNewScan
  useEffect(() => {
    if (attendances.length > 0) {
       // Cek apakah data terbaru berbeda dengan data yang terakhir diproses di latestScan
       if (!latestScan || (attendances[0].id !== latestScan.id)) {
           handleNewScan(attendances[0]);
       }
    }
  }, [attendances]);

  const handleDeviceChange = (e) => {
    const val = e.target.value;
    setSelectedDeviceId(val);
    if (val) {
      localStorage.setItem('display_device_id', val);
    } else {
      localStorage.removeItem('display_device_id');
    }
    fetchLatest(val);
  };

  const formatTime = (dateStr) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  return (
    <div className="min-h-screen bg-[#f2ede4] flex flex-col font-['Space_Grotesk'] overflow-hidden">
      {/* Header */}
      <div className="h-20 bg-white border-b-4 border-black flex items-center justify-between px-8 shadow-[0_4px_0_#0d0d0d] z-10">
        <div className="flex items-center gap-6">
          <h1 className="text-3xl font-black tracking-tight uppercase flex-shrink-0">Sistem Absensi Cerdas</h1>
          <select 
            value={selectedDeviceId}
            onChange={handleDeviceChange}
            className="nb-input py-1.5 px-4 font-bold text-sm bg-white border-2 border-black rounded shadow-[2px_2px_0_#000] cursor-pointer focus:outline-none"
          >
            <option value="">Semua Perangkat (Global)</option>
            {devices.map(dev => (
              <option key={dev.id} value={dev.id}>{dev.location} ({dev.name})</option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-4 text-3xl font-black bg-[#ffed4a] px-6 py-2 border-2 border-black rounded-lg shadow-[4px_4px_0_#0d0d0d]">
          <Clock size={32} />
          {time.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} WIB
        </div>
      </div>

      <div className="flex-1 flex p-8 gap-8">
        {/* Left Side: BIG Display */}
        <div className="flex-1 flex items-center justify-center">
          {latestScan ? (
            <div className="w-full max-w-4xl bg-white border-[4px] border-black rounded-3xl shadow-[12px_12px_0_#0d0d0d] p-12 animate-in zoom-in duration-300 flex gap-12 items-center">
              {/* Photo Area */}
              <div className="w-80 h-80 flex-shrink-0 bg-gray-100 border-[4px] border-black rounded-2xl overflow-hidden relative shadow-[8px_8px_0_#0d0d0d]">
                {latestScan.photo_url ? (
                  <img src={latestScan.photo_url} alt="Foto Absen" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-gray-400">
                    <span className="text-6xl mb-2">📸</span>
                    <span className="font-bold">Tanpa Foto</span>
                  </div>
                )}
              </div>
              
              {/* Info Area */}
              <div className="flex-1 space-y-6">
                <div>
                  <h2 className="text-6xl font-black leading-none mb-2 break-words">
                    {typeof latestScan.student === 'object' ? latestScan.student?.name : latestScan.student}
                  </h2>
                  <p className="text-3xl font-bold text-gray-500 uppercase tracking-widest">
                    {typeof latestScan.student === 'object' ? latestScan.student?.class_name : (latestScan.class || '-')}
                  </p>
                </div>

                <div className="flex gap-4">
                  <div className={`px-6 py-3 border-[3px] border-black text-2xl font-black shadow-[4px_4px_0_#0d0d0d] ${
                    latestScan.type === 'in' ? 'bg-[#84cc16]' : 'bg-[#f97316] text-white'
                  }`}>
                    {latestScan.type === 'in' ? 'MASUK' : 'PULANG'}
                  </div>
                  
                  <div className={`px-6 py-3 border-[3px] border-black text-2xl font-black shadow-[4px_4px_0_#0d0d0d] ${
                    latestScan.status === 'late' ? 'bg-[#ef4444] text-white' : 'bg-white'
                  }`}>
                    {latestScan.status === 'late' ? 'TERLAMBAT' : 'TEPAT WAKTU'}
                  </div>
                </div>

                <div className="text-5xl font-mono font-black mt-8 text-[#6d28d9]">
                  {formatTime(latestScan.scanned_at)}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center space-y-8 animate-pulse">
              <div className="text-8xl">👋</div>
              <h2 className="text-5xl font-black text-gray-400 uppercase tracking-widest">Silakan Tap Kartu Anda</h2>
            </div>
          )}
        </div>

        {/* Right Side: Sidebar recent scans */}
        <div className="w-[400px] flex flex-col bg-white border-[4px] border-black shadow-[8px_8px_0_#0d0d0d] rounded-2xl overflow-hidden">
          <div className="bg-[#0d0d0d] text-white p-6 border-b-[4px] border-black">
            <h3 className="text-2xl font-black uppercase tracking-wider">Histori Absen</h3>
          </div>
          <div className="p-4 flex flex-col gap-4 overflow-y-auto flex-1">
            {attendances.length === 0 ? (
              <div className="text-center text-gray-400 py-10 font-bold">Belum ada data hari ini</div>
            ) : (
              attendances.map((att, idx) => {
                const name = att.student?.name || att.student;
                const className = att.student?.class_name || att.class;
                const photoUrl = att.photo_url || (att.student && att.student.photo_url); // Fallback logic
                
                return (
                  <div key={att.id || idx} className="flex gap-4 p-4 border-[2px] border-black rounded-xl bg-[#f8f9fa] shadow-[4px_4px_0_#000] items-center">
                    <div className="w-16 h-16 rounded-full border-2 border-black overflow-hidden bg-white flex-shrink-0">
                      {photoUrl ? (
                        <img src={photoUrl} alt="Thumb" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full bg-gray-200 flex items-center justify-center text-2xl">👤</div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-black text-lg truncate">{name}</div>
                      <div className="text-sm font-bold text-gray-500">{className}</div>
                      <div className="flex gap-2 mt-1">
                        <span className={`text-[10px] px-2 py-0.5 rounded font-black border border-black ${att.type === 'in' ? 'bg-[#84cc16]' : 'bg-[#f97316] text-white'}`}>
                          {att.type === 'in' ? 'MASUK' : 'PULANG'}
                        </span>
                        <span className="text-xs font-mono font-bold text-gray-600">
                          {formatTime(att.scanned_at)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
