import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useCallStore, type ToastItem } from '@/store/useCallStore';

const iconMap: Record<NonNullable<ToastItem['variant']>, React.ReactNode> = {
  info: <Info className="h-4 w-4 text-accent" aria-hidden="true" />,
  success: <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />,
  warning: <AlertCircle className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />,
  error: <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />,
};

export const ToastContainer: React.FC = () => {
  const toasts = useCallStore((s) => s.toasts);
  const removeToast = useCallStore((s) => s.removeToast);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 right-4 z-50 flex w-full max-w-sm flex-col gap-2 md:bottom-4"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-subtle bg-surface p-3.5 shadow-soft"
        >
          <div className="mt-0.5 shrink-0">{iconMap[toast.variant ?? 'info']}</div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-ink-primary">{toast.title}</p>
            {toast.description && (
              <p className="mt-0.5 text-xs text-ink-secondary">{toast.description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => removeToast(toast.id)}
            aria-label="Dismiss notification"
            className="rounded-lg p-1 text-ink-muted hover:bg-elevated hover:text-ink-primary"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
};
