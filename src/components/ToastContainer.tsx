import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import type { ToastMessage } from '../types';

interface ToastContainerProps {
  toasts: ToastMessage[];
}

export function ToastContainer({ toasts }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  const styles = {
    success: 'bg-emerald-950/95 border-emerald-400/40 text-emerald-100',
    error: 'bg-rose-950/95 border-rose-400/40 text-rose-100',
    warning: 'bg-amber-950/95 border-amber-400/40 text-amber-100',
    info: 'bg-obsidian-800/95 border-indigo-400/40 text-indigo-100',
  };

  return (
    <div
      aria-live="polite"
      className="fixed bottom-5 left-4 right-4 sm:left-auto sm:right-6 sm:w-80 z-50 flex flex-col gap-2 pointer-events-none"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.type === 'success'
            ? CheckCircle2
            : toast.type === 'error'
              ? AlertCircle
              : toast.type === 'warning'
                ? AlertTriangle
                : Info;

        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto p-3.5 rounded-2xl border shadow-2xl backdrop-blur-xl flex items-center gap-2.5 text-xs font-bold animate-fade-in ${styles[toast.type]}`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span className="leading-relaxed">{toast.message}</span>
          </div>
        );
      })}
    </div>
  );
}
