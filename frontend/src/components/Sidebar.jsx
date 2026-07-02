import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard, Users, ClipboardList, Brain, Settings, Wifi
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
      end={to === '/'}
      className={({ isActive }) =>
        `flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 ${
          isActive
            ? 'bg-gradient-to-r from-violet-600/20 to-indigo-600/15 text-violet-400 border border-violet-600/15'
            : 'text-slate-400 hover:bg-[#1c1c35] hover:text-white'
        }`
      }
    >
      <Icon size={17} className="flex-shrink-0" />
      <span>{label}</span>
    </NavLink>
  );
}

export default function Sidebar() {
  return (
    <aside className="w-64 min-h-screen bg-[#111120] border-r border-white/[0.06] flex flex-col fixed top-0 left-0 z-[100]">
      {/* Logo */}
      <div className="px-5 py-6 border-b border-white/[0.06]">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center shadow-[0_0_20px_rgba(124,58,237,0.35)] flex-shrink-0">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          <div>
            <div className="text-sm font-bold text-white">PresensiIoT</div>
            <div className="text-[11px] text-slate-500 mt-0.5">Sistem Absensi Cerdas</div>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 flex flex-col gap-1">
        <span className="text-[10px] font-semibold text-slate-600 uppercase tracking-widest px-2 py-1 mb-1">Menu Utama</span>
        {navItems.map(item => <NavItem key={item.to} {...item} />)}

        <span className="text-[10px] font-semibold text-slate-600 uppercase tracking-widest px-2 py-1 mb-1 mt-5">Sistem</span>
        {navBottom.map(item => <NavItem key={item.to} {...item} />)}
      </nav>

      {/* User info */}
      <div className="px-3 py-4 border-t border-white/[0.06]">
        <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-white/[0.06] bg-[#0a0a12]/50">
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center text-xs font-bold text-white flex-shrink-0">A</div>
          <div className="flex-1 min-w-0">
            <div className="text-xs font-semibold text-white truncate">Administrator</div>
            <div className="text-[11px] text-slate-500 truncate">admin@sekolah.id</div>
          </div>
        </div>
      </div>
    </aside>
  );
}
