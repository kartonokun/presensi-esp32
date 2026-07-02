import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Users, ClipboardList, Brain, Settings, Wifi, LogOut
} from 'lucide-react';

const navItems = [
  { to: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/attendance', icon: ClipboardList, label: 'Data Absensi' },
  { to: '/students', icon: Users, label: 'Data Siswa' },
  { to: '/ai-analytics', icon: Brain, label: 'Analitik AI' },
];

const navBottom = [
  { to: '/devices', icon: Wifi, label: 'Perangkat IoT' },
  { to: '/settings', icon: Settings, label: 'Pengaturan' },
];

function NavItem({ to, icon: Icon, label }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
      end={to === '/'}
    >
      <Icon className="nav-icon" />
      <span>{label}</span>
    </NavLink>
  );
}

export default function Sidebar() {
  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <div className="sidebar-logo">
          <div className="sidebar-logo-icon">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          <div className="sidebar-logo-text">
            <h2>PresensiIoT</h2>
            <p>Sistem Absensi Cerdas</p>
          </div>
        </div>
      </div>

      <nav className="sidebar-nav">
        <span className="nav-section-label">Menu Utama</span>
        {navItems.map(item => (
          <NavItem key={item.to} {...item} />
        ))}

        <span className="nav-section-label" style={{ marginTop: '16px' }}>Sistem</span>
        {navBottom.map(item => (
          <NavItem key={item.to} {...item} />
        ))}
      </nav>

      <div className="sidebar-footer">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
          <div style={{ width: 32, height: 32, borderRadius: '50%', background: 'linear-gradient(135deg, var(--accent-violet), var(--accent-indigo))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, color: 'white', flexShrink: 0 }}>A</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Administrator</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>admin@sekolah.id</div>
          </div>
        </div>
      </div>
    </aside>
  );
}
