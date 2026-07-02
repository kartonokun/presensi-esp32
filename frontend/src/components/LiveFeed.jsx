import React, { useState, useEffect, useRef } from 'react';
import { format } from 'date-fns';
import { ArrowUpRight, ArrowDownLeft, Clock, MapPin } from 'lucide-react';
import echo from '../lib/echo';
import api from '../lib/api';
import { useToast } from '../contexts/ToastContext';

function getInitials(name) {
  return name?.split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase() || '?';
}

function FeedItem({ item }) {
  const isIn   = item.type === 'in';
  const isLate = item.status === 'late';
  const scannedAt = item.scanned_at ? new Date(item.scanned_at) : new Date();

  return (
    <div className="animate-feed-slide-in flex items-center gap-3.5 p-3.5 bg-white border-[2.5px] border-black rounded-lg shadow-[3px_3px_0_#000] hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-[1.5px_1.5px_0_#000] transition-all duration-100">
      <div className={`w-11 h-11 rounded-md border-[2px] border-black flex items-center justify-center text-sm font-black flex-shrink-0 ${isIn ? 'bg-[#84cc16]' : 'bg-[#3b82f6] text-white'}`}>
        {getInitials(item.student?.name ?? item.student)}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-extrabold text-[#0d0d0d] truncate">{item.student?.name ?? item.student}</div>
        <div className="text-xs font-semibold text-gray-500 flex items-center gap-1 mt-0.5">
          <MapPin size={11} className="text-[#0d0d0d]" />
          <span>{item.device?.location ?? item.device} · {item.student?.class_name ?? item.class}</span>
        </div>
      </div>
      <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
        <span className={`nb-badge text-[10px] ${isIn ? 'nb-badge-green' : 'nb-badge-blue'}`}>
          {isIn ? <ArrowUpRight size={10} /> : <ArrowDownLeft size={10} />}
          {isIn ? 'MASUK' : 'PULANG'}
        </span>
        {isLate
          ? <span className="nb-badge nb-badge-yellow text-[10px]">⚠ TERLAMBAT</span>
          : <span className="nb-badge nb-badge-green text-[10px]">✓ HADIR</span>
        }
        <span className="text-[10px] font-mono font-bold text-gray-400">
          {format(scannedAt, 'HH:mm:ss')}
        </span>
      </div>
    </div>
  );
}

export default function LiveFeed({ initialFeed = [] }) {
  const [feed, setFeed]           = useState(initialFeed);
  const [connected, setConnected] = useState(false);
  const { addToast }              = useToast();
  const pollIntervalRef           = useRef(null);

  // Fallback Polling Function if WebSockets fail
  const fetchLatestAttendance = async () => {
    try {
      const res = await api.get('/attendance/today');
      const latestData = res.data.data ?? [];
      setFeed(latestData);
    } catch (err) {
      console.error('Error polling attendance feed:', err);
    }
  };

  useEffect(() => {
    // Attempt WebSocket Connection
    const channel = echo.channel('attendance');
    
    channel
      .subscribed(() => {
        setConnected(true);
        // Clear polling interval if WebSocket is successfully connected
        if (pollIntervalRef.current) {
          clearInterval(pollIntervalRef.current);
          pollIntervalRef.current = null;
        }
      })
      .listen('.attendance.scanned', (event) => {
        setFeed(prev => {
          // Prevent duplicates
          if (prev.some(item => item.id === event.id)) return prev;
          return [event, ...prev.slice(0, 49)];
        });
        addToast({ 
          type: 'success', 
          title: event.type === 'in' ? '✅ Absen Masuk' : '🔵 Absen Pulang', 
          message: `${event.student} · ${event.class}` 
        });
      });

    // Start fallback polling if WebSocket is not connected/fails
    pollIntervalRef.current = setInterval(() => {
      if (!connected) {
        fetchLatestAttendance();
      }
    }, 5000);

    return () => {
      echo.leaveChannel('attendance');
      setConnected(false);
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
      }
    };
  }, [connected]);

  return (
    <div className="nb-card p-5 flex flex-col h-full min-h-[460px]">
      <div className="flex items-center justify-between mb-5 border-b-2 border-[#e5dfd6] pb-3">
        <div>
          <div className="text-base font-extrabold text-[#0d0d0d]">Live Tap Feed</div>
          <div className="text-xs font-semibold text-gray-500">Pemindaian RFID real-time</div>
        </div>
        <span className={`nb-badge ${connected ? 'nb-badge-green' : 'nb-badge-yellow'}`}>
          <span className={connected ? 'animate-live-pulse inline-block w-1.5 h-1.5 rounded-full bg-black' : 'w-1.5 h-1.5 rounded-full bg-black inline-block'} />
          {connected ? 'LIVE (WS)' : 'LIVE (POLLING)'}
        </span>
      </div>

      <div className="flex flex-col gap-3 overflow-y-auto pr-1 flex-1 max-h-[400px]">
        {feed.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-gray-400 gap-2 flex-1">
            <Clock size={32} strokeWidth={1.5} className="text-gray-400" />
            <div className="text-sm font-bold text-gray-600">Belum ada aktivitas</div>
            <div className="text-xs font-semibold text-gray-400">Data absensi hari ini akan muncul di sini</div>
          </div>
        ) : (
          feed.map((item, i) => <FeedItem key={item.id ?? i} item={item} />)
        )}
      </div>
    </div>
  );
}
