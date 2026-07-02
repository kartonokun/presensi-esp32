import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { ToastProvider } from './contexts/ToastContext';
import Sidebar from './components/Sidebar';
import DashboardPage from './pages/DashboardPage';
import AttendancePage from './pages/AttendancePage';
import StudentsPage from './pages/StudentsPage';
import AiAnalyticsPage from './pages/AiAnalyticsPage';

function Topbar({ title }) {
  return (
    <div className="topbar">
      <div className="topbar-title">{title}</div>
      <div className="topbar-actions">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--text-muted)' }}>
          <span className="status-dot online" />
          Server Online
        </div>
      </div>
    </div>
  );
}

function Layout({ title, children }) {
  return (
    <div className="app-wrapper">
      <Sidebar />
      <div className="main-content">
        <Topbar title={title} />
        {children}
      </div>
    </div>
  );
}

function PlaceholderPage({ title }) {
  return (
    <div className="page-content">
      <div className="empty-state" style={{ paddingTop: 100 }}>
        <h4>{title}</h4>
        <p>Halaman ini sedang dalam pengembangan</p>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={
            <Layout title="Dashboard Presensi">
              <DashboardPage />
            </Layout>
          } />
          <Route path="/attendance" element={
            <Layout title="Data Absensi">
              <AttendancePage />
            </Layout>
          } />
          <Route path="/students" element={
            <Layout title="Manajemen Siswa">
              <StudentsPage />
            </Layout>
          } />
          <Route path="/ai-analytics" element={
            <Layout title="Analitik AI">
              <AiAnalyticsPage />
            </Layout>
          } />
          <Route path="/devices" element={
            <Layout title="Perangkat IoT">
              <PlaceholderPage title="Manajemen Perangkat IoT" />
            </Layout>
          } />
          <Route path="/settings" element={
            <Layout title="Pengaturan">
              <PlaceholderPage title="Pengaturan Sistem" />
            </Layout>
          } />
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  );
}
