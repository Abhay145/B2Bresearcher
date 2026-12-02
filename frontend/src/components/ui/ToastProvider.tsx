import React, { createContext, useCallback, useContext, useState } from 'react';
import { X } from 'lucide-react';

type ToastVariant = 'success' | 'error' | 'info';

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { ...toast, id }]);
      window.setTimeout(() => {
        dismiss(id);
      }, 4500);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        className="fixed bottom-16 lg:bottom-4 right-4 z-50 flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
        aria-live="polite"
      >
        {toasts.map((toast) => {
          const accentBar =
            toast.variant === 'success'
              ? 'bg-moss'
              : toast.variant === 'error'
                ? 'bg-crimson'
                : 'bg-signal';
          const tagLabel =
            toast.variant === 'success'
              ? 'Filed'
              : toast.variant === 'error'
                ? 'Alert'
                : 'Note';
          const tagColor =
            toast.variant === 'success'
              ? 'text-moss'
              : toast.variant === 'error'
                ? 'text-crimson'
                : 'text-signal';

          return (
            <div
              key={toast.id}
              className="pointer-events-auto relative overflow-hidden rounded-sm border border-rule-strong bg-paper-elevated shadow-folio animate-dossier-enter"
            >
              <div className="flex items-start gap-3 px-3.5 py-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-mono text-[10px] uppercase tracking-[0.14em] font-semibold ${tagColor}`}
                    >
                      {tagLabel}
                    </span>
                    <span className="font-mono text-[10px] text-ink-faint">·</span>
                    <p className="text-xs font-semibold text-ink truncate">{toast.title}</p>
                  </div>
                  {toast.description && (
                    <p className="mt-1 text-xs text-ink-muted leading-relaxed">
                      {toast.description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(toast.id)}
                  className="text-ink-faint hover:text-ink p-0.5 rounded-xs cursor-pointer"
                  aria-label="Dismiss note"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
              </div>
              <div className="h-0.5 w-full bg-paper-sunken">
                <div className={`h-full w-full ${accentBar} animate-toast-drain`} />
              </div>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
