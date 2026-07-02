import React, { createContext, useContext, useState, useCallback } from 'react';
import { CheckCircle, AlertTriangle, X, Info } from 'lucide-react';

const ToastContext = createContext(null);

const TOAST_STYLES = {
  success: { bg: 'bg-[#84cc16]', icon: CheckCircle, text: 'text-[#0d0d0d]' },
  error:   { bg: 'bg-[#f43f5e]', icon: AlertTriangle, text: 'text-white' },
  info:    { bg: 'bg-[#3b82f6]', icon: Info, text: 'text-white' },
  warning: { bg: 'bg-[#facc15]', icon: AlertTriangle, text: 'text-[#0d0d0d]' },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const addToast = useCallback((toast) => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev, { id, ...toast }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4000);
  }, []);

  const removeToast = useCallback((id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const success = useCallback((message, title = 'Berhasil') => {
    addToast({ type: 'success', title, message });
  }, [addToast]);

  const error = useCallback((message, title = 'Gagal') => {
    addToast({ type: 'error', title, message });
  }, [addToast]);

  const info = useCallback((message, title = 'Informasi') => {
    addToast({ type: 'info', title, message });
  }, [addToast]);

  const warning = useCallback((message, title = 'Peringatan') => {
    addToast({ type: 'warning', title, message });
  }, [addToast]);

  return (
    <ToastContext.Provider value={{ addToast, success, error, info, warning }}>
      {children}
      {/* Toast Container — fixed bottom-right */}
      <div className="fixed bottom-6 right-6 z-[9999] flex flex-col gap-3 pointer-events-none" style={{ maxWidth: 380 }}>
        {toasts.map(toast => {
          const style = TOAST_STYLES[toast.type] ?? TOAST_STYLES.info;
          const Icon = style.icon;
          return (
            <div
              key={toast.id}
              className={`pointer-events-auto animate-toast-in flex items-start gap-3 px-4 py-3.5 border-[2.5px] border-black rounded-lg shadow-[4px_4px_0_#000] ${style.bg} ${style.text}`}
            >
              <Icon size={18} className="flex-shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-extrabold leading-tight">{toast.title}</div>
                {toast.message && (
                  <div className="text-xs font-bold opacity-85 mt-0.5">{toast.message}</div>
                )}
              </div>
              <button
                onClick={() => removeToast(toast.id)}
                className="flex-shrink-0 opacity-70 hover:opacity-100 transition-opacity cursor-pointer bg-transparent border-none p-0.5"
              >
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
