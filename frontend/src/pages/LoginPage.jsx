import React, { useState } from 'react';
import { Shield, Eye, EyeOff, Loader2, AlertTriangle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export default function LoginPage() {
  const { login } = useAuth();
  const [form, setForm]     = useState({ email: 'admin@sekolah.id', password: '' });
  const [error, setError]   = useState('');
  const [loading, setLoading] = useState(false);
  const [showPwd, setShowPwd] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(form.email, form.password);
    } catch (err) {
      setError(
        err.response?.data?.errors?.email?.[0] ??
        err.response?.data?.message ??
        'Gagal masuk. Periksa koneksi ke server.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f2ede4] flex" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
      {/* Left panel */}
      <div className="hidden lg:flex flex-col justify-between w-[45%] bg-[#6d28d9] border-r-[2.5px] border-black p-10">
        <div>
          <div className="flex items-center gap-3 mb-12">
            <div className="w-10 h-10 bg-[#facc15] border-[2.5px] border-black flex items-center justify-center rounded-md shadow-[3px_3px_0_#000]">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" stroke="#0d0d0d" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
            <span className="text-white text-lg font-extrabold tracking-tight">PresensiIoT</span>
          </div>
          <h2 className="text-4xl font-extrabold text-white leading-tight mb-4">
            Pantau Absensi<br />Secara Real-time
          </h2>
          <p className="text-violet-200 text-base font-medium leading-relaxed">
            Sistem absensi pintar berbasis IoT dengan ESP32 RFID, analitik AI Gemini, dan notifikasi orang tua otomatis.
          </p>
        </div>

        {/* Feature badges */}
        <div className="flex flex-col gap-3">
          {['📡 Real-time WebSocket via Reverb','🤖 Analitik AI powered by Gemini','📲 Notifikasi WA & Telegram Otomatis','🔑 RFID MFRC522 Authentication'].map(f => (
            <div key={f} className="flex items-center gap-3 bg-white/10 border border-white/20 rounded-lg px-4 py-3">
              <span className="text-sm font-semibold text-white">{f}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Right panel - Login form */}
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md animate-fade-in-up">
          {/* Logo (mobile) */}
          <div className="flex items-center gap-3 mb-8 lg:hidden">
            <div className="w-10 h-10 bg-[#6d28d9] border-[2.5px] border-black flex items-center justify-center rounded-md shadow-[3px_3px_0_#000]">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
            <span className="text-[#0d0d0d] text-lg font-extrabold">PresensiIoT</span>
          </div>

          {/* Heading */}
          <h1 className="text-3xl font-extrabold text-[#0d0d0d] mb-1 tracking-tight">
            Masuk ke Dashboard
          </h1>
          <p className="text-sm font-medium text-gray-500 mb-8">
            Masukkan kredensial akun administrator Anda.
          </p>

          {/* Error box */}
          {error && (
            <div className="flex items-center gap-3 bg-[#f43f5e] border-[2.5px] border-black rounded-lg px-4 py-3 mb-5 shadow-[3px_3px_0_#000]">
              <AlertTriangle size={16} className="flex-shrink-0 text-white" />
              <span className="text-sm font-bold text-white">{error}</span>
            </div>
          )}

          {/* Form card */}
          <div className="nb-card p-7">
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Email */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-[#0d0d0d] uppercase tracking-wider block" htmlFor="email">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={form.email}
                  onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                  className="nb-input"
                  placeholder="admin@sekolah.id"
                />
              </div>

              {/* Password */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-[#0d0d0d] uppercase tracking-wider block" htmlFor="password">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="password"
                    type={showPwd ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={form.password}
                    onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                    className="nb-input pr-12"
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd(s => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#0d0d0d] transition-colors p-1"
                    tabIndex={-1}
                  >
                    {showPwd ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              {/* Submit */}
              <button
                id="btn-login"
                type="submit"
                disabled={loading}
                className="nb-btn nb-btn-primary w-full py-3 px-6 text-sm mt-2 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <><Loader2 size={16} className="animate-spin-slow" /> Memverifikasi...</>
                ) : (
                  <><Shield size={16} /> Masuk ke Dashboard</>
                )}
              </button>
            </form>
          </div>

          {/* Hint */}
          <p className="text-center text-xs font-medium text-gray-400 mt-5">
            Default:{' '}
            <span className="font-mono font-bold text-[#0d0d0d]">admin@sekolah.id</span>{' '}
            /{' '}
            <span className="font-mono font-bold text-[#0d0d0d]">admin123</span>
          </p>
        </div>
      </div>
    </div>
  );
}
