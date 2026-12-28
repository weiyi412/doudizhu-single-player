import { useEffect } from 'react';
import type { ActionError } from '../store/gameStore';

interface ToastRegionProps {
  error: ActionError | null;
  notice: string | null;
  onDismissError: () => void;
  onDismissNotice: () => void;
}

export function ToastRegion({
  error,
  notice,
  onDismissError,
  onDismissNotice,
}: ToastRegionProps) {
  const current = error
    ? { kind: 'error' as const, message: error.message, code: error.code, dismiss: onDismissError }
    : notice
      ? { kind: 'info' as const, message: notice, code: undefined, dismiss: onDismissNotice }
      : null;

  useEffect(() => {
    if (!current) return;
    const timer = window.setTimeout(() => {
      if (current.kind === 'error') onDismissError();
      else onDismissNotice();
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [current?.kind, current?.message, current?.code, onDismissError, onDismissNotice]);

  return (
    <div className="toast-region" aria-live="polite" aria-atomic="true">
      {current && (
        <div
          className={`toast toast--${current.kind}`}
          role={current.kind === 'error' ? 'alert' : 'status'}
        >
          <span className="toast__icon" aria-hidden="true">
            {current.kind === 'error' ? '!' : 'i'}
          </span>
          <div className="toast__content">
            <span className="toast__message">{current.message}</span>
            {current.code && <span className="toast__code">{current.code}</span>}
          </div>
          <button
            type="button"
            className="toast__close"
            aria-label="关闭提示"
            onClick={current.dismiss}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
