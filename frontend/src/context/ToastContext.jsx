import React, { createContext, useCallback, useContext, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (message, type = 'info', duration = 4200) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-4), { id, message, type }]);
      if (duration > 0) {
        setTimeout(() => dismiss(id), duration);
      }
    },
    [dismiss]
  );

  const styleMap = {
    success: 'border-[#00FF88]/45 bg-[#050D09]/95 text-[#F0FFF5]',
    error: 'border-[#FF1744]/55 bg-[#050D09]/95 text-[#F0FFF5]',
    warning: 'border-[#FFB020]/55 bg-[#050D09]/95 text-[#F0FFF5]',
    info: 'border-[#64FFDA]/45 bg-[#050D09]/95 text-[#F0FFF5]',
  };

  const iconMap = {
    success: <CheckCircle2 className="w-4 h-4 text-[#00FF88] shrink-0" />,
    error: <XCircle className="w-4 h-4 text-[#FF1744] shrink-0" />,
    warning: <AlertTriangle className="w-4 h-4 text-[#FFB020] shrink-0" />,
    info: <Info className="w-4 h-4 text-[#64FFDA] shrink-0" />,
  };

  return (
    <ToastContext.Provider value={{ addToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full px-4 sm:px-0 pointer-events-none"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-lg border shadow-panel backdrop-blur-md text-sm ${
              styleMap[t.type] || styleMap.info
            }`}
          >
            {iconMap[t.type] || iconMap.info}
            <span className="flex-1 leading-snug">{t.message}</span>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Close notification"
              className="text-[#8FAF9D] hover:text-[#F0FFF5] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
