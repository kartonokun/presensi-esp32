import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, NavLink } from 'react-router-dom';
import { ToastProvider } from './contexts/ToastContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Sidebar from './components/Sidebar';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import AttendancePage from './pages/AttendancePage';
import StudentsPage from './pages/StudentsPage';
import AiAnalyticsPage from './pages/AiAnalyticsPage';
import { Loader2 } from 'lucide-react';

function Topbar({ title }) {
  const { user, logout } = useAuth();
  return (
    <div className="h-16 bg-[#111120] border-b border-white/[0.06] flex items-center justify-between px-7 sticky top-0 z-50">
      <h1 className="text-base font-bold text-white tracking-tight">{title}</h1>
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-1.5 text-xs text-slate-400">
          <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.7)]" />
          Server Online
        </div>
        <button
          onClick={logout}
          className="text-xs font-semibold text-slate-400 hover:text-rose-400 transition-colors px-3 py-1.5 rounded-lg hover:bg-rose-500/10"
        >
          Keluar
        </button>
      </div>
    </div>
  );
}

function Layout({ title, children }) {
  return (
    <div className="flex min-h-screen bg-[#0a0a12]">
      <Sidebar />
      <div className="flex-1 ml-64 flex flex-col min-h-screen">
        <Topbar title={title} />
        <div className="flex-1 p-7 max-w-screen-xl w-full">
          {children}
        </div>
      </div>
    </div>
  );
}

function PlaceholderPage({ title }) {
  return (
    <div className="flex flex-col items-center justify-center py-32 text-slate-500 gap-3 text-center">
      <div className="text-4xl">🚧</div>
      <h4 className="text-sm font-semibold text-slate-400">{title}</h4>
      <p className="text-xs max-w-xs">Halaman ini sedang dalam pengembangan</p>
    </div>
  );
}

function ProtectedRoute({ title, children }) {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0a12] flex items-center justify-center">
        <Loader2 className="text-violet-500 animate-spin-slow" size={36} />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <Layout title={title}>{children}</Layout>;
}

function AppRoutes() {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0a12] flex items-center justify-center">
        <Loader2 className="text-violet-500 animate-spin-slow" size={36} />
      </div>
    );
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={isAuthenticated ? <Navigate to="/" replace /> : <LoginPage />}
      />
      <Route path="/" element={
        <ProtectedRoute title="Dashboard Presensi">
          <DashboardPage />
        </ProtectedRoute>
      } />
      <Route path="/attendance" element={
        <ProtectedRoute title="Data Absensi">
          <AttendancePage />
        </ProtectedRoute>
      } />
      <Route path="/students" element={
        <ProtectedRoute title="Manajemen Siswa">
          <StudentsPage />
        </ProtectedRoute>
      } />
      <Route path="/ai-analytics" element={
        <ProtectedRoute title="Analitik AI">
          <AiAnalyticsPage />
        </ProtectedRoute>
      } />
      <Route path="/devices" element={
        <ProtectedRoute title="Perangkat IoT">
          <PlaceholderPage title="Manajemen Perangkat IoT" />
        </ProtectedRoute>
      } />
      <Route path="/settings" element={
        <ProtectedRoute title="Pengaturan">
          <PlaceholderPage title="Pengaturan Sistem" />
        </ProtectedRoute>
      } />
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
