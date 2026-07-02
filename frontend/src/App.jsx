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
import { Loader2, LogOut } from 'lucide-react';

function Topbar({ title }) {
  const { user, logout } = useAuth();
  return (
    <div className="h-[60px] bg-white border-b-[2.5px] border-black flex items-center justify-between px-7 sticky top-0 z-50">
      <h1 className="text-base font-extrabold text-[#0d0d0d] tracking-tight">{title}</h1>
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2 px-3 py-1.5 bg-[#84cc16] border-[2px] border-black rounded-md shadow-[2px_2px_0_#000] text-xs font-bold text-[#0d0d0d]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#0d0d0d] animate-live-pulse" />
          Server Online
        </div>
        <button
          onClick={logout}
          className="nb-btn nb-btn-white py-2 px-3 text-xs"
        >
          <LogOut size={14} />
          Keluar
        </button>
      </div>
    </div>
  );
}

function Layout({ title, children }) {
  return (
    <div className="flex min-h-screen bg-[#f2ede4]" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
      <Sidebar />
      <div className="flex-1 ml-64 flex flex-col min-h-screen">
        <Topbar title={title} />
        <div className="flex-1 p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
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
      <Route path="/" element={<ProtectedRoute title="Dashboard Presensi"><DashboardPage /></ProtectedRoute>} />
      <Route path="/attendance" element={<ProtectedRoute title="Data Absensi"><AttendancePage /></ProtectedRoute>} />
      <Route path="/students" element={<ProtectedRoute title="Manajemen Siswa"><StudentsPage /></ProtectedRoute>} />
      <Route path="/ai-analytics" element={<ProtectedRoute title="Analitik AI"><AiAnalyticsPage /></ProtectedRoute>} />
      <Route path="/devices" element={<ProtectedRoute title="Perangkat IoT"><PlaceholderPage title="Manajemen Perangkat IoT" /></ProtectedRoute>} />
      <Route path="/settings" element={<ProtectedRoute title="Pengaturan"><PlaceholderPage title="Pengaturan Sistem" /></ProtectedRoute>} />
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
