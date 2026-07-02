import React, { useState, useEffect, useRef } from 'react';
import { Shield, Eye, EyeOff, Loader2, AlertTriangle, Key } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import api from '../lib/api';
import ReCAPTCHA from 'react-google-recaptcha';
import { Turnstile } from '@marsidev/react-turnstile';

export default function LoginPage() {
  const { login } = useAuth();
  const [form, setForm]       = useState({ email: '', password: '' });
  const [error, setError]     = useState('');
  const [loading, setLoading] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  
  // Captcha State
  const [captchaConfig, setCaptchaConfig] = useState({ provider: 'none', siteKey: '' });
  const [captchaToken, setCaptchaToken] = useState(null);
  const [fetchingConfig, setFetchingConfig] = useState(true);
  const recaptchaRef = useRef(null);

  useEffect(() => {
    api.get('/settings/public')
      .then(res => {
        setCaptchaConfig({
          provider: res.data.captcha_provider || 'none',
          siteKey: res.data.captcha_site_key || ''
        });
      })
      .catch(() => {})
      .finally(() => setFetchingConfig(false));
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (captchaConfig.provider !== 'none' && !captchaToken) {
      setError('Silakan selesaikan verifikasi CAPTCHA terlebih dahulu.');
      return;
    }
    
    setError('');
    setLoading(true);
    try {
      await login(form.email, form.password, captchaToken);
    } catch (err) {
      setError(
        err.response?.data?.errors?.captcha?.[0] ??
        err.response?.data?.errors?.email?.[0] ??
        err.response?.data?.message ??
        'Gagal masuk. Periksa koneksi ke server.'
      );
      if (captchaConfig.provider === 'recaptcha' && recaptchaRef.current) {
         recaptchaRef.current.reset();
      }
      setCaptchaToken(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        backgroundColor: '#f2ede4',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
        fontFamily: "'Space Grotesk', sans-serif",
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Decorative shapes */}
      <div style={{
        position: 'absolute', top: 40, left: 40, width: 96, height: 96,
        backgroundColor: '#facc15', border: '3px solid #0d0d0d',
        transform: 'rotate(-6deg)', zIndex: 0,
      }} />
      <div style={{
        position: 'absolute', bottom: 40, right: 48, width: 112, height: 112,
        backgroundColor: '#22d3ee', border: '3px solid #0d0d0d',
        boxShadow: '4px 4px 0 #0d0d0d', transform: 'rotate(8deg)', zIndex: 0,
      }} />
      <div style={{
        position: 'absolute', top: '50%', right: 80, width: 64, height: 64,
        backgroundColor: '#84cc16', border: '3px solid #0d0d0d',
        transform: 'rotate(12deg)', zIndex: 0,
      }} />

      <div style={{ width: '100%', maxWidth: 440, position: 'relative', zIndex: 1 }}>
        {/* Brand */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, marginBottom: 28 }}>
          <div style={{
            width: 48, height: 48, backgroundColor: '#6d28d9',
            border: '3px solid #0d0d0d', borderRadius: 10,
            boxShadow: '4px 4px 0 #0d0d0d',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          <div>
            <div style={{ fontSize: 24, fontWeight: 900, color: '#0d0d0d', letterSpacing: '-0.02em', lineHeight: 1 }}>
              PresensiIoT
            </div>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.1em', marginTop: 2 }}>
              Panel Administrator
            </div>
          </div>
        </div>

        {/* Login Card */}
        <div style={{
          backgroundColor: '#ffffff',
          border: '3px solid #0d0d0d',
          borderRadius: 10,
          boxShadow: '8px 8px 0 #0d0d0d',
          padding: 32,
        }}>
          {/* Card Header */}
          <div style={{ borderBottom: '2.5px solid #0d0d0d', paddingBottom: 16, marginBottom: 24 }}>
            <h2 style={{ fontSize: 22, fontWeight: 900, color: '#0d0d0d', margin: 0 }}>Selamat Datang</h2>
            <p style={{ fontSize: 13, fontWeight: 600, color: '#6b7280', margin: '6px 0 0 0' }}>
              Masukkan email & password untuk mengakses dashboard.
            </p>
          </div>

          {/* Error */}
          {error && (
            <div style={{
              display: 'flex', alignItems: 'flex-start', gap: 10,
              backgroundColor: '#f43f5e', border: '2.5px solid #0d0d0d',
              borderRadius: 8, padding: 14, marginBottom: 20,
              boxShadow: '3px 3px 0 #0d0d0d', color: 'white',
            }}>
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span style={{ fontSize: 13, fontWeight: 800 }}>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            {/* Email */}
            <div style={{ marginBottom: 20 }}>
              <label htmlFor="email" style={{
                display: 'block', fontSize: 11, fontWeight: 800,
                color: '#0d0d0d', textTransform: 'uppercase',
                letterSpacing: '0.06em', marginBottom: 8,
              }}>
                Alamat Email
              </label>
              <input
                id="email"
                type="email"
                required
                value={form.email}
                onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                placeholder="admin@sekolah.id"
                style={{
                  width: '100%', height: 46, padding: '0 14px',
                  border: '2.5px solid #0d0d0d', borderRadius: 6,
                  backgroundColor: '#ffffff', fontSize: 14, fontWeight: 600,
                  color: '#0d0d0d', outline: 'none', boxSizing: 'border-box',
                  fontFamily: "'Space Grotesk', sans-serif",
                }}
                onFocus={e => { e.target.style.boxShadow = '3px 3px 0 #6d28d9'; e.target.style.borderColor = '#6d28d9'; }}
                onBlur={e => { e.target.style.boxShadow = 'none'; e.target.style.borderColor = '#0d0d0d'; }}
              />
            </div>

            {/* Password */}
            <div style={{ marginBottom: 24 }}>
              <label htmlFor="password" style={{
                display: 'block', fontSize: 11, fontWeight: 800,
                color: '#0d0d0d', textTransform: 'uppercase',
                letterSpacing: '0.06em', marginBottom: 8,
              }}>
                Password
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  id="password"
                  type={showPwd ? 'text' : 'password'}
                  required
                  value={form.password}
                  onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                  placeholder="••••••••"
                  style={{
                    width: '100%', height: 46, padding: '0 48px 0 14px',
                    border: '2.5px solid #0d0d0d', borderRadius: 6,
                    backgroundColor: '#ffffff', fontSize: 14, fontWeight: 600,
                    color: '#0d0d0d', outline: 'none', boxSizing: 'border-box',
                    fontFamily: "'Space Grotesk', sans-serif",
                  }}
                  onFocus={e => { e.target.style.boxShadow = '3px 3px 0 #6d28d9'; e.target.style.borderColor = '#6d28d9'; }}
                  onBlur={e => { e.target.style.boxShadow = 'none'; e.target.style.borderColor = '#0d0d0d'; }}
                />
                <button
                  type="button"
                  onClick={() => setShowPwd(s => !s)}
                  tabIndex={-1}
                  style={{
                    position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)',
                    background: 'none', border: 'none', cursor: 'pointer',
                    color: '#9ca3af', padding: 4,
                  }}
                >
                  {showPwd ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            {/* CAPTCHA Widget */}
            {!fetchingConfig && captchaConfig.provider !== 'none' && captchaConfig.siteKey && (
              <div style={{ marginBottom: 24, display: 'flex', justifyContent: 'center' }}>
                {captchaConfig.provider === 'recaptcha' && (
                  <ReCAPTCHA
                    ref={recaptchaRef}
                    sitekey={captchaConfig.siteKey}
                    onChange={(token) => setCaptchaToken(token)}
                    onExpired={() => setCaptchaToken(null)}
                  />
                )}
                {captchaConfig.provider === 'turnstile' && (
                  <Turnstile
                    siteKey={captchaConfig.siteKey}
                    onSuccess={(token) => setCaptchaToken(token)}
                    onError={() => setCaptchaToken(null)}
                    onExpire={() => setCaptchaToken(null)}
                  />
                )}
              </div>
            )}

            {/* Submit */}
            <button
              id="btn-login"
              type="submit"
              disabled={loading}
              style={{
                width: '100%', height: 48, display: 'flex', alignItems: 'center',
                justifyContent: 'center', gap: 8,
                backgroundColor: '#6d28d9', color: 'white',
                border: '2.5px solid #0d0d0d', borderRadius: 6,
                boxShadow: '4px 4px 0 #0d0d0d',
                fontSize: 14, fontWeight: 800, cursor: loading ? 'not-allowed' : 'pointer',
                opacity: loading ? 0.6 : 1,
                transition: 'all 0.1s ease',
                fontFamily: "'Space Grotesk', sans-serif",
              }}
              onMouseDown={e => { if (!loading) { e.currentTarget.style.transform = 'translate(3px, 3px)'; e.currentTarget.style.boxShadow = '1px 1px 0 #0d0d0d'; } }}
              onMouseUp={e => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = '4px 4px 0 #0d0d0d'; }}
              onMouseLeave={e => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = '4px 4px 0 #0d0d0d'; }}
            >
              {loading ? (
                <><Loader2 size={16} className="animate-spin-slow" /> Memverifikasi...</>
              ) : (
                <><Shield size={16} /> Masuk ke Dashboard</>
              )}
            </button>
          </form>
        </div>

        {/* Demo Credentials Hint */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 12,
          backgroundColor: '#facc15', border: '2.5px solid #0d0d0d',
          borderRadius: 8, boxShadow: '4px 4px 0 #0d0d0d',
          padding: '12px 16px', marginTop: 20,
        }}>
          <div style={{
            width: 32, height: 32, backgroundColor: '#fff',
            border: '2px solid #0d0d0d', borderRadius: 6,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            flexShrink: 0,
          }}>
            <Key size={15} />
          </div>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#0d0d0d' }}>
            Demo: <code style={{ background: 'rgba(255,255,255,0.5)', padding: '1px 5px', borderRadius: 3, fontFamily: "'JetBrains Mono', monospace", fontSize: 11 }}>admin@sekolah.id</code> / <code style={{ background: 'rgba(255,255,255,0.5)', padding: '1px 5px', borderRadius: 3, fontFamily: "'JetBrains Mono', monospace", fontSize: 11 }}>admin123</code>
          </div>
        </div>
      </div>
    </div>
  );
}
