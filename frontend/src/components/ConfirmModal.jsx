import React from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, X } from 'lucide-react';

export default function ConfirmModal({ 
  isOpen, 
  onClose, 
  onConfirm, 
  title = 'Konfirmasi', 
  message = 'Apakah Anda yakin ingin melanjutkan tindakan ini?', 
  confirmText = 'Ya, Lanjutkan', 
  cancelText = 'Batal',
  type = 'danger'
}) {
  if (!isOpen) return null;

  const typeStyles = {
    danger: {
      headerBg: 'bg-[#ef4444]',
      headerText: 'text-white',
      btnBg: 'bg-[#ef4444] text-white hover:bg-[#dc2626]',
      iconColor: 'text-[#ef4444]'
    },
    warning: {
      headerBg: 'bg-[#facc15]',
      headerText: 'text-[#0d0d0d]',
      btnBg: 'bg-[#facc15] text-[#0d0d0d] hover:bg-[#eab308]',
      iconColor: 'text-[#eab308]'
    },
    primary: {
      headerBg: 'bg-[#6d28d9]',
      headerText: 'text-white',
      btnBg: 'bg-[#6d28d9] text-white hover:bg-[#5b21b6]',
      iconColor: 'text-[#6d28d9]'
    }
  };

  const style = typeStyles[type] || typeStyles.danger;

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={onClose}
      />
      
      {/* Modal Card */}
      <div className="nb-card bg-white w-full max-w-md relative z-10 animate-scale-in p-0 overflow-hidden">
        {/* Header */}
        <div className={`px-6 py-4 border-b-[2.5px] border-black flex justify-between items-center ${style.headerBg} ${style.headerText}`}>
          <div className="flex items-center gap-2 font-black text-sm uppercase tracking-wider">
            <AlertTriangle size={16} />
            {title}
          </div>
          <button 
            onClick={onClose}
            className="cursor-pointer p-1 rounded-md hover:bg-black/10 transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6">
          <p className="text-[#0d0d0d] text-sm font-bold leading-relaxed">
            {message}
          </p>
        </div>

        {/* Footer */}
        <div className="p-6 pt-0 flex gap-3 justify-end">
          <button 
            onClick={onClose}
            className="nb-btn nb-btn-white nb-btn-sm"
          >
            {cancelText}
          </button>
          <button 
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className={`nb-btn nb-btn-sm border-[2.5px] border-black shadow-[3px_3px_0_#000] font-black rounded-md flex items-center gap-1.5 transition-all active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0_#000] ${style.btnBg}`}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
