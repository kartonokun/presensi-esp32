import React, { useState } from 'react';
import { Shield, Eye, EyeOff, Loader2, AlertTriangle, Key } from 'lucide-react';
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
    <div className="min-h-screen bg-[#f2ede4] flex flex-col items-center justify-center p-4 select-none" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
      {/* Background decorative square */}
      <div className="absolute top-10 left-10 w-24 h-24 bg-[#facc15] border-[3px] border-black hidden md:block" style={{ transform: 'rotate(-6deg)' }} />
      <div className="absolute bottom-10 right-12 w-28 h-28 bg-[#22d3ee] border-[3px] border-black shadow-[4px_4px_0_#000] hidden md:block" style={{ transform: 'rotate(8deg)' }} />

      <div className="w-full max-w-[440px] relative animate-fade-in-up">
        {/* Brand Header */}
        <div className="flex items-center justify-center gap-3 mb-6">
          <div className="w-12 h-12 bg-[#6d28d9] border-[3px] border-black flex items-center justify-center rounded-lg shadow-[4px_4px_0_#000]">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          <div className="text-left">
            <h1 className="text-2xl font-black text-[#0d0d0d] tracking-tight leading-none">PresensiIoT</h1>
            <span className="text-[11px] font-bold text-gray-500 uppercase tracking-widest">Panel Administrator</span>
          </div>
        </div>

        {/* Login Card */}
        <div className="nb-card p-8 bg-white border-[3px] border-black shadow-[8px_8px_0_#000]">
          <div className="border-b-[2.5px] border-black pb-4 mb-6">
            <h2 className="text-xl font-black text-[#0d0d0d]">Selamat Datang</h2>
            <p className="text-xs font-bold text-gray-500 mt-1">Masukkan email & password untuk mengakses dashboard.</p>
          </div>

          {error && (
            <div className="flex items-start gap-3 bg-[#f43f5e] border-[2.5px] border-black rounded-lg p-3.5 mb-5 shadow-[3px_3px_0_#000] text-white">
              <AlertTriangle size={18} className="flex-shrink-0 mt-0.5" />
              <div className="text-xs font-black">{error}</div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Email */}
            <div className="space-y-1.5">
              <label className="text-xs font-black text-[#0d0d0d] uppercase tracking-wider block" htmlFor="email">
                Alamat Email
              </label>
              <input
                id="email"
                type="email"
                required
                value={form.email}
                onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                className="nb-input h-[45px] font-bold"
                placeholder="admin@sekolah.id"
              />
            </div>

            {/* Password */}
            <div className="space-y-1.5">
              <label className="text-xs font-black text-[#0d0d0d] uppercase tracking-wider block" htmlFor="password">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPwd ? 'text' : 'password'}
                  required
                  value={form.password}
                  onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                  className="nb-input h-[45px] pr-12 font-bold"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd(s => !s)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#0d0d0d] transition-colors p-1"
                  tabIndex={-1}
                >
                  {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Submit Button */}
            <button
              id="btn-login"
              type="submit"
              disabled={loading}
              className="nb-btn nb-btn-primary w-full py-3 text-sm font-black disabled:opacity-60 disabled:cursor-not-allowed mt-2 border-[2.5px]"
            >
              {loading ? (
                <><Loader2 size={16} className="animate-spin-slow" /> Memverifikasi...</>
              ) : (
                <><Shield size={16} /> Masuk ke Dashboard</>
              )}
            </button>
          </form>
        </div>

        {/* Demo Hint */}
        <div className="nb-card p-3.5 bg-[#facc15] border-[2.5px] border-black shadow-[4px_4px_0_#000] mt-6 flex items-center gap-3">
          <div className="w-8 h-8 bg-white border-[2px] border-black rounded-md flex items-center justify-center flex-shrink-0">
            <Key size={16} />
          </div>
          <div className="text-xs font-bold text-[#0d0d0d]">
            Kredensial Demo:{' '}
            <span className="font-mono bg-white/40 px-1 rounded">admin@sekolah.id</span> /{' '}
            <span className="font-mono bg-white/40 px-1 rounded">admin123</span>
          </div>
        </div>
      </div>
    </div>
  );
}
