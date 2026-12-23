import React, { useState, useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { LayoutDashboard, Users, ClipboardList, ClipboardCheck, MessageSquareText, Brain, Settings, Wifi, Shield, HardDrive, ChartNoAxesCombined, ChevronDown, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const navBeforeEval = [
  { to: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/attendance', icon: ClipboardList, label: 'Data Presensi' },
  { to: '/students', icon: Users, label: 'Data Murid' },
  { to: '/manual-attendance', icon: ClipboardCheck, label: 'Presensi Manual' },
];

const evalSubItems = [
  { to: '/evaluation/monthly', label: 'Evaluasi Bulanan' },
  { to: '/evaluation/quarterly', label: 'Evaluasi Triwulan' },
  { to: '/evaluation/semester', label: 'Evaluasi Semester' },
  { to: '/evaluation/yearly', label: 'Evaluasi Tahunan' },
];

const navAfterEval = [
  { to: '/ai-analytics', icon: Brain, label: 'Analitik AI' },
  { to: '/message-logs', icon: MessageSquareText, label: 'Log Pengiriman Pesan' },
];

const navBottom = [
  { to: '/users', icon: Shield, label: 'Manajemen Pengguna' },
  { to: '/devices', icon: Wifi, label: 'Perangkat IoT' },
  { to: '/storage', icon: HardDrive, label: 'Manajemen Storage' },
  { to: '/settings', icon: Settings, label: 'Pengaturan' },
];

function NavItem({ to, icon: Icon, label, onClick }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      onClick={onClick}
      className={({ isActive }) =>
        `flex items-center gap-2.5 px-3 py-2.5 rounded-md text-sm font-bold border-[2px] transition-all duration-100 ${
          isActive
            ? 'bg-[#6d28d9] text-white border-black shadow-[3px_3px_0_#000]'
            : 'border-transparent text-[#0d0d0d] hover:bg-white hover:border-black hover:shadow-[3px_3px_0_#000]'
        }`
      }
    >
      <Icon size={17} className="flex-shrink-0" />
      <span>{label}</span>
    </NavLink>
  );
}

export default function Sidebar({ isOpen = false, onClose = () => {} }) {
  const { user } = useAuth();
  const location = useLocation();
  const isEvalRoute = location.pathname.startsWith('/evaluation');
  const [evalOpen, setEvalOpen] = useState(isEvalRoute);
  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    if (isEvalRoute) setEvalOpen(true);
  }, [isEvalRoute]);
  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-xs z-40 lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`w-64 bg-[#facc15] border-[2.5px] border-black rounded-xl shadow-[5px_5px_0_#0d0d0d] flex flex-col fixed top-4 left-4 bottom-4 z-50 lg:z-30 transition-transform duration-200 ${
          isOpen ? 'translate-x-0' : '-translate-x-[120%] lg:translate-x-0'
        }`}
      >
        {/* Logo */}
        <div className="px-5 py-3.5 lg:py-0 lg:h-[82px] border-b-[2.5px] border-black flex items-center justify-between gap-2 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-[#6d28d9] border-[2.5px] border-black shadow-[3px_3px_0_#000] flex items-center justify-center flex-shrink-0">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none">
                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
            <div>
              <div className="text-sm font-extrabold text-[#0d0d0d]">SIPEDI</div>
              <div className="text-[11px] font-semibold text-[#0d0d0d]/60 leading-tight">SISTEM PRESENSI DIGITAL</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="lg:hidden p-1.5 rounded-md bg-white border-2 border-black text-black"
            aria-label="Tutup menu"
          >
            <X size={16} />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 py-3 flex flex-col gap-1 overflow-y-auto sidebar-scroll">
          <span className="text-[10px] font-black text-[#0d0d0d]/50 uppercase tracking-widest px-2 pb-1 mb-1">
            Menu Utama
          </span>
          {navBeforeEval.map(item => <NavItem key={item.to} {...item} onClick={onClose} />)}

          {/* Evaluasi Kehadiran (dengan 4 submenu) */}
          <div className="flex flex-col gap-1">
            <button
              type="button"
              onClick={() => setEvalOpen(o => !o)}
              className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-md text-sm font-bold border-[2px] transition-all duration-100 cursor-pointer ${
                isEvalRoute
                  ? 'bg-[#6d28d9] text-white border-black shadow-[3px_3px_0_#000]'
                  : 'border-transparent text-[#0d0d0d] hover:bg-white hover:border-black hover:shadow-[3px_3px_0_#000]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <ChartNoAxesCombined size={17} className="flex-shrink-0" />
                <span>Evaluasi Kehadiran</span>
              </span>
              <ChevronDown size={15} className={`transition-transform duration-150 ${evalOpen ? 'rotate-180' : ''}`} />
            </button>
            {evalOpen && (
              <div className="ml-4 pl-2.5 border-l-[2px] border-black/30 flex flex-col gap-1 my-0.5">
                {evalSubItems.map(sub => (
                  <NavLink
                    key={sub.to}
                    to={sub.to}
                    onClick={onClose}
                    className={({ isActive }) =>
                      `px-2.5 py-2 rounded-md text-xs font-bold border-[2px] transition-all duration-100 ${
                        isActive
                          ? 'bg-[#6d28d9] text-white border-black shadow-[2px_2px_0_#000]'
                          : 'border-transparent text-[#0d0d0d]/85 hover:bg-white hover:border-black hover:shadow-[2px_2px_0_#000]'
                      }`
                    }
                  >
                    {sub.label}
                  </NavLink>
                ))}
              </div>
            )}
          </div>

          {navAfterEval.map(item => <NavItem key={item.to} {...item} onClick={onClose} />)}

          {isAdmin && (
            <>
              <span className="text-[10px] font-black text-[#0d0d0d]/50 uppercase tracking-widest px-2 pb-1 mb-0.5 mt-3">
                Sistem
              </span>
              {navBottom.map(item => <NavItem key={item.to} {...item} onClick={onClose} />)}
            </>
          )}
        </nav>

        {/* User info */}
        <div className="px-3 py-3 border-t-[2.5px] border-black flex-shrink-0">
          <div className="flex items-center gap-3 px-3 py-2.5 rounded-md bg-white border-[2px] border-black shadow-[3px_3px_0_#000]">
            <div className="w-8 h-8 rounded-md bg-[#6d28d9] border-[2px] border-black flex items-center justify-center text-xs font-black text-white flex-shrink-0">
              {user?.name?.charAt(0).toUpperCase() ?? 'A'}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-extrabold text-[#0d0d0d] truncate">{user?.name ?? 'Administrator'}</div>
              <div className="text-[11px] font-medium text-[#0d0d0d]/50 truncate">{user?.email ?? 'admin@sekolah.id'}</div>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
