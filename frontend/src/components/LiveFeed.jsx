import React, { useState, useEffect, useRef } from 'react';
import { format } from 'date-fns';
import { ArrowUpRight, ArrowDownLeft, Clock, MapPin, Zap } from 'lucide-react';
import echo from '../lib/echo';
import { useToast } from '../contexts/ToastContext';

function getInitials(name) {
  return name?.split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase() || '?';
}

function FeedItem({ item }) {
  const isIn   = item.type === 'in';
  const isLate = item.status === 'late';

  return (
    <div className="animate-feed-slide-in flex items-center gap-3 p-3 bg-white border-[2px] border-black rounded-lg shadow-[3px_3px_0_#000] hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-[1.5px_1.5px_0_#000] transition-all duration-100">
      <div className={`w-10 h-10 rounded-md border-[2px] border-black flex items-center justify-center text-sm font-black flex-shrink-0 ${isIn ? 'bg-[#84cc16]' : 'bg-[#3b82f6] text-white'}`}>
        {getInitials(item.student)}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-extrabold text-[#0d0d0d] truncate">{item.student}</div>
        <div className="text-xs font-medium text-gray-500 flex items-center gap-1 mt-0.5">
          <MapPin size={10} />
          {item.device} · {item.class}
        </div>
      </div>
      <div className="flex flex-col items-end gap-1.5">
        <span className={`nb-badge ${isIn ? 'nb-badge-green' : 'nb-badge-blue'}`}>
          {isIn ? <ArrowUpRight size={10} /> : <ArrowDownLeft size={10} />}
          {isIn ? 'MASUK' : 'PULANG'}
        </span>
        {isLate
          ? <span className="nb-badge nb-badge-yellow">⚠ TERLAMBAT</span>
          : <span className="nb-badge nb-badge-green">✓ HADIR</span>
        }
        <span className="text-[10px] font-mono font-bold text-gray-400">
          {format(new Date(item.scanned_at), 'HH:mm:ss')}
        </span>
      </div>
    </div>
  );
}

export default function LiveFeed({ initialFeed = [] }) {
  const [feed, setFeed]           = useState(initialFeed);
  const [connected, setConnected] = useState(false);
  const { addToast } = useToast();

  useEffect(() => {
    const channel = echo.channel('attendance');
    channel
      .subscribed(() => setConnected(true))
      .listen('.attendance.scanned', (event) => {
        setFeed(prev => [event, ...prev.slice(0, 49)]);
        addToast({ type: 'success', title: event.type === 'in' ? '✅ Absen Masuk' : '🔵 Absen Pulang', message: `${event.student} · ${event.class}` });
      });
    return () => { echo.leaveChannel('attendance'); setConnected(false); };
  }, []);

  return (
    <div className="nb-card p-5 flex flex-col" style={{ minHeight: 0 }}>
      <div className="flex items-center justify-between mb-4">
        <div>
          <div className="text-base font-extrabold text-[#0d0d0d]">Live Tap Feed</div>
          <div className="text-xs font-semibold text-gray-500">Pemindaian RFID real-time</div>
        </div>
        <span className={`nb-badge ${connected ? 'nb-badge-green' : 'nb-badge-yellow'}`}>
          <span className={connected ? 'animate-live-pulse inline-block w-1.5 h-1.5 rounded-full bg-black' : 'w-1.5 h-1.5 rounded-full bg-black inline-block'} />
          {connected ? 'LIVE' : 'Connecting...'}
        </span>
      </div>

      <div className="flex flex-col gap-2.5 overflow-y-auto" style={{ maxHeight: 400 }}>
        {feed.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-gray-400 gap-2">
            <Clock size={30} strokeWidth={1.5} />
            <div className="text-sm font-bold text-gray-500">Belum ada aktivitas</div>
            <div className="text-xs font-medium">Data real-time akan muncul di sini</div>
          </div>
        ) : (
          feed.map((item, i) => <FeedItem key={`${item.id}-${i}`} item={item} />)
        )}
      </div>
    </div>
  );
}
