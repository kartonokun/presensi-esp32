import React, { useState, useEffect, useRef } from 'react';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { ArrowUpRight, ArrowDownLeft, Clock, MapPin, CheckCircle, AlertTriangle } from 'lucide-react';
import echo from '../lib/echo';
import { useToast } from '../contexts/ToastContext';

function getInitials(name) {
  return name?.split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase() || '??';
}

function FeedItem({ item }) {
  const isIn = item.type === 'in';
  const isLate = item.status === 'late';
  const scannedAt = new Date(item.scanned_at);

  return (
    <div className="feed-item">
      <div className={`feed-avatar ${isIn ? 'in' : 'out'}`}>
        {getInitials(item.student)}
      </div>
      <div className="feed-info">
        <div className="feed-name">{item.student}</div>
        <div className="feed-meta">
          <MapPin size={10} style={{ marginRight: 3, verticalAlign: 'middle' }} />
          {item.device} · {item.class}
        </div>
      </div>
      <div className="feed-badges">
        <span className={`badge badge-${isIn ? 'in' : 'out'}`}>
          {isIn ? <ArrowUpRight size={11} /> : <ArrowDownLeft size={11} />}
          {isIn ? 'MASUK' : 'PULANG'}
        </span>
        {isLate
          ? <span className="badge badge-late"><AlertTriangle size={10} /> Terlambat</span>
          : <span className="badge badge-present"><CheckCircle size={10} /> Hadir</span>
        }
        <span className="feed-time">
          <Clock size={10} style={{ marginRight: 3, verticalAlign: 'middle' }} />
          {format(scannedAt, 'HH:mm:ss')}
        </span>
      </div>
    </div>
  );
}

export default function LiveFeed({ initialFeed = [] }) {
  const [feed, setFeed] = useState(initialFeed);
  const [connected, setConnected] = useState(false);
  const listRef = useRef(null);
  const { addToast } = useToast();

  useEffect(() => {
    const channel = echo.channel('attendance');

    channel
      .subscribed(() => setConnected(true))
      .listen('.attendance.scanned', (event) => {
        setFeed(prev => [event, ...prev.slice(0, 49)]);
        addToast({
          type: 'success',
          title: `${event.type === 'in' ? '🟢 Absen Masuk' : '🔵 Absen Pulang'}`,
          message: `${event.student} · ${event.class}`,
        });
      });

    return () => {
      echo.leaveChannel('attendance');
      setConnected(false);
    };
  }, []);

  return (
    <div className="card" style={{ height: '100%' }}>
      <div className="section-header">
        <div>
          <div className="section-title">Live Tap Feed</div>
          <div className="section-subtitle">Pemindaian RFID real-time</div>
        </div>
        <span className={`live-badge`} style={!connected ? { color: 'var(--text-muted)', borderColor: 'transparent', background: 'transparent' } : {}}>
          <span className={connected ? 'live-dot' : ''} style={!connected ? { width: 7, height: 7, borderRadius: '50%', background: 'var(--text-muted)', display: 'inline-block', marginRight: 2 } : {}} />
          {connected ? 'Live' : 'Menghubungkan...'}
        </span>
      </div>

      <div className="feed-list" ref={listRef}>
        {feed.length === 0 ? (
          <div className="empty-state">
            <Clock size={32} strokeWidth={1.5} />
            <h4>Belum ada aktivitas hari ini</h4>
            <p>Data absensi akan muncul secara real-time di sini</p>
          </div>
        ) : (
          feed.map((item, i) => <FeedItem key={`${item.id}-${i}`} item={item} />)
        )}
      </div>
    </div>
  );
}
