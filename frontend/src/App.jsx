import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ToastProvider } from './contexts/ToastContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Sidebar from './components/Sidebar';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import AttendancePage from './pages/AttendancePage';
import StudentsPage from './pages/StudentsPage';
import AiAnalyticsPage from './pages/AiAnalyticsPage';
import ManualAttendancePage from './pages/ManualAttendancePage';
import EvaluationPage from './pages/EvaluationPage';
import MessageLogsPage from './pages/MessageLogsPage';
import StorageManagementPage from './pages/StorageManagementPage';
import DevicesPage from './pages/DevicesPage';
import SettingsPage from './pages/SettingsPage';
import UsersPage from './pages/UsersPage';
import ConfirmModal from './components/ConfirmModal';
import { Loader2, LogOut, Menu } from 'lucide-react';
import DisplayPage from './pages/DisplayPage';

function Topbar({ onOpenSidebar }) {
  const { logout } = useAuth();
  const [showConfirm, setShowConfirm] = React.useState(false);
  const [now, setNow] = React.useState(() => new Date());

  React.useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="flex flex-col md:flex-row items-stretch gap-3">
      {/* Kotak Header Utama (Logo + Judul Besar Rata Tengah) */}
      <header className="flex-1 min-w-0 lg:h-[92px] bg-white border-[2.5px] border-black rounded-xl shadow-[5px_5px_0_#0d0d0d] flex items-center justify-between gap-3 px-4 sm:px-6 py-3 lg:py-0">
        <button
          type="button"
          onClick={onOpenSidebar}
          className="flex lg:hidden items-center justify-center p-2 rounded-md bg-white border-[2.5px] border-black shadow-[3px_3px_0_#0d0d0d] flex-shrink-0 cursor-pointer"
          aria-label="Buka menu"
        >
          <Menu size={18} />
        </button>

        <div className="flex-1 flex items-center justify-between gap-3 sm:gap-5 min-w-0">
          {/* Pojok Kiri: Tut Wuri Handayani & Provinsi Banten */}
          <div className="flex items-center gap-2.5 sm:gap-4 flex-shrink-0">
            <img
              src="/logo-tutwuri.png"
              alt="Logo Tut Wuri Handayani"
              className="h-14 sm:h-[72px] w-auto object-contain"
            />
            <img
              src="/logo-banten.png"
              alt="Logo Provinsi Banten"
              className="h-14 sm:h-[72px] w-auto object-contain"
            />
          </div>

          {/* Teks Judul Rata Tengah */}
          <div className="flex-1 text-center leading-tight min-w-0 px-2">
            <div className="text-base sm:text-xl lg:text-2xl font-black text-[#0d0d0d] tracking-tight">
              SISTEM PRESENSI DIGITAL
            </div>
            <div className="text-sm sm:text-base lg:text-lg font-extrabold text-[#6d28d9] tracking-tight">
              SMK NEGERI 3 PANDEGLANG
            </div>
            <div className="text-xs sm:text-sm font-bold text-gray-600 tracking-wider">
              PROVINSI BANTEN
            </div>
          </div>

          {/* Pojok Kanan: SMK Negeri 3 Pandeglang */}
          <img
            src="/logo-smkn3.png"
            alt="Logo SMK Negeri 3 Pandeglang"
            className="h-14 sm:h-[72px] w-auto object-contain flex-shrink-0"
          />
        </div>
      </header>

      {/* Kotak Terpisah: Server Online, Keluar, Tanggal & Jam */}
      <div className="lg:h-[92px] bg-white border-[2.5px] border-black rounded-xl shadow-[5px_5px_0_#0d0d0d] flex flex-col items-center justify-center gap-2 px-4 py-2.5 flex-shrink-0">
        <div className="grid grid-cols-2 gap-2.5 w-full">
          <div className="h-[34px] flex items-center justify-center gap-2 px-3 bg-[#84cc16] border-[2px] border-black rounded-md shadow-[2px_2px_0_#000] text-xs font-extrabold text-[#0d0d0d] whitespace-nowrap">
            <span className="w-2 h-2 rounded-full bg-[#0d0d0d] animate-live-pulse flex-shrink-0" />
            Server Online
          </div>
          <button
            onClick={() => setShowConfirm(true)}
            className="nb-btn nb-btn-white !h-[34px] !py-0 !px-3 !text-xs justify-center whitespace-nowrap"
          >
            <LogOut size={14} />
            <span>Keluar</span>
          </button>
        </div>
        <div className="text-xs sm:text-[13px] font-extrabold text-[#0d0d0d] text-center whitespace-nowrap tracking-tight">
          <span>
            {now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </span>
          <span className="mx-1.5 text-gray-400">•</span>
          <span className="font-mono font-black text-[#6d28d9]">
            Pukul {now.toLocaleTimeString('id-ID', { hour12: false, timeZone: 'Asia/Jakarta' }).replace(/\./g, ':')} WIB
          </span>
        </div>
      </div>

      <ConfirmModal
        isOpen={showConfirm}
        onClose={() => setShowConfirm(false)}
        onConfirm={logout}
        title="Konfirmasi Keluar"
        message="Apakah Anda yakin ingin keluar dari sistem? Anda harus memasukkan kembali email dan password untuk masuk."
        confirmText="Ya, Keluar"
        cancelText="Batal"
        type="warning"
      />
    </div>
  );
}

function Layout({ title, children }) {
  const [sidebarOpen, setSidebarOpen] = React.useState(false);

  return (
    <div className="min-h-screen w-full bg-[#f2ede4] overflow-x-clip lg:pl-[272px]" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="w-full min-w-0 flex flex-col min-h-screen">
        <div className="w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-2 bg-[#f2ede4]/95 backdrop-blur-xs sticky top-0 z-30">
          <Topbar title={title} onOpenSidebar={() => setSidebarOpen(true)} />
        </div>
        <div className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1400px] w-full mx-auto min-w-0">
          {children}
        </div>
      </div>
    </div>
  );
}

function PlaceholderPage({ title }) {
  return (
    <div className="flex flex-col items-center justify-center py-32 gap-4">
      <div className="nb-card p-10 text-center">
        <div className="text-5xl mb-4">🚧</div>
        <h4 className="text-lg font-black text-[#0d0d0d]">{title}</h4>
        <p className="text-sm font-medium text-gray-500 mt-1">Halaman ini sedang dalam pengembangan</p>
      </div>
    </div>
  );
}

function ProtectedRoute({ title, adminOnly = false, children }) {
  const { user, isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f2ede4] flex items-center justify-center">
        <Loader2 className="text-[#6d28d9] animate-spin-slow" size={36} />
      </div>
    );
  }

  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (adminOnly && (user?.role || 'admin') !== 'admin') return <Navigate to="/" replace />;

  return <Layout title={title}>{children}</Layout>;
}

function AppRoutes() {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f2ede4] flex items-center justify-center" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
        <Loader2 className="text-[#6d28d9] animate-spin-slow" size={36} />
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={isAuthenticated ? <Navigate to="/" replace /> : <LoginPage />} />
      <Route path="/display" element={<DisplayPage />} />
      <Route path="/" element={<ProtectedRoute title="Dashboard Presensi"><DashboardPage /></ProtectedRoute>} />
      <Route path="/attendance" element={<ProtectedRoute title="Data Absensi"><AttendancePage /></ProtectedRoute>} />
      <Route path="/students" element={<ProtectedRoute title="Manajemen Siswa"><StudentsPage /></ProtectedRoute>} />
      <Route path="/ai-analytics" element={<ProtectedRoute title="Analitik AI"><AiAnalyticsPage /></ProtectedRoute>} />
      <Route path="/manual-attendance" element={<ProtectedRoute title="Presensi Manual"><ManualAttendancePage /></ProtectedRoute>} />
      <Route path="/evaluation" element={<Navigate to="/evaluation/monthly" replace />} />
      <Route path="/evaluation/monthly" element={<ProtectedRoute title="Evaluasi Kehadiran Bulanan"><EvaluationPage periodType="monthly" /></ProtectedRoute>} />
      <Route path="/evaluation/quarterly" element={<ProtectedRoute title="Evaluasi Kehadiran Triwulan"><EvaluationPage periodType="quarterly" /></ProtectedRoute>} />
      <Route path="/evaluation/semester" element={<ProtectedRoute title="Evaluasi Kehadiran Semester"><EvaluationPage periodType="semester" /></ProtectedRoute>} />
      <Route path="/evaluation/yearly" element={<ProtectedRoute title="Evaluasi Kehadiran Tahunan"><EvaluationPage periodType="yearly" /></ProtectedRoute>} />
      <Route path="/message-logs" element={<ProtectedRoute title="Log Pengiriman Pesan"><MessageLogsPage /></ProtectedRoute>} />
      <Route path="/devices" element={<ProtectedRoute title="Perangkat IoT" adminOnly><DevicesPage /></ProtectedRoute>} />
      <Route path="/storage" element={<ProtectedRoute title="Manajemen Storage" adminOnly><StorageManagementPage /></ProtectedRoute>} />
      <Route path="/users" element={<ProtectedRoute title="Manajemen Pengguna" adminOnly><UsersPage /></ProtectedRoute>} />
      <Route path="/settings" element={<ProtectedRoute title="Pengaturan" adminOnly><SettingsPage /></ProtectedRoute>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}
