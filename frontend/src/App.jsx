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
import DevicesPage from './pages/DevicesPage';
import SettingsPage from './pages/SettingsPage';
import UsersPage from './pages/UsersPage';
import ConfirmModal from './components/ConfirmModal';
import { Loader2, LogOut } from 'lucide-react';
import DisplayPage from './pages/DisplayPage';

function Topbar({ title }) {
  const { user, logout } = useAuth();
  const [showConfirm, setShowConfirm] = React.useState(false);

  return (
    <header className="h-[60px] bg-white border-[2.5px] border-black rounded-xl shadow-[5px_5px_0_#0d0d0d] flex items-center justify-between px-6">
      <h1 className="text-base font-extrabold text-[#0d0d0d] tracking-tight">{title}</h1>
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2 px-3 py-1.5 bg-[#84cc16] border-[2px] border-black rounded-md shadow-[2px_2px_0_#000] text-xs font-bold text-[#0d0d0d]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#0d0d0d] animate-live-pulse" />
          Server Online
        </div>
        <button
          onClick={() => setShowConfirm(true)}
          className="nb-btn nb-btn-white nb-btn-sm"
        >
          <LogOut size={14} />
          Keluar
        </button>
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
    </header>
  );
}

function Layout({ title, children }) {
  return (
    <div className="flex min-h-screen bg-[#f2ede4]" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
      <Sidebar />
      <div className="flex-1 ml-[272px] flex flex-col min-h-screen">
        <div className="w-full max-w-[1400px] mx-auto px-6 lg:px-8 pt-4 sticky top-0 z-40">
          <Topbar title={title} />
        </div>
        <div className="flex-1 px-6 lg:px-8 py-6 max-w-[1400px] w-full mx-auto">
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

function ProtectedRoute({ title, children }) {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f2ede4] flex items-center justify-center">
        <Loader2 className="text-[#6d28d9] animate-spin-slow" size={36} />
      </div>
    );
  }

  if (!isAuthenticated) return <Navigate to="/login" replace />;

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
      <Route path="/devices" element={<ProtectedRoute title="Perangkat IoT"><DevicesPage /></ProtectedRoute>} />
      <Route path="/users" element={<ProtectedRoute title="Manajemen Pengguna"><UsersPage /></ProtectedRoute>} />
      <Route path="/settings" element={<ProtectedRoute title="Pengaturan"><SettingsPage /></ProtectedRoute>} />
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
