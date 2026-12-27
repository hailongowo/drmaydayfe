import { useEffect, useRef } from 'react';

type Props = {
  visible: boolean;
  summary: string;
  detail?: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * Animated confirmation dialog (scale 0.95 -> 1 + scrim fade, 180ms cubic-out).
 * Replaces native browser window.confirm() with mobile-parity UX.
 * Ported from mobile/src/shared/ui/ConfirmDialog.tsx.
 */
export function ConfirmDialog({
  visible,
  summary,
  detail,
  confirmLabel,
  cancelLabel = 'Hủy',
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: Props) {
  const confirmBtnRef = useRef<HTMLButtonElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!visible) return;
    const prevFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // Never auto-focus destructive actions (HIG Buttons > Role)
    const targetRef = danger ? cancelBtnRef : confirmBtnRef;
    const timer = window.setTimeout(() => targetRef.current?.focus(), 20);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey, true);
      if (prevFocused && document.contains(prevFocused)) {
        prevFocused.focus();
      }
    };
  }, [busy, danger, onCancel, visible]);

  if (!visible) return null;

  return (
    <div
      className="modal-bg confirm-bg"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div className="modal confirm-modal" onClick={e => e.stopPropagation()}>
        <h3 id="confirm-dialog-title">{summary}</h3>
        {detail && <p className="muted" style={{ margin: '8px 0 0', lineHeight: 1.5 }}>{detail}</p>}
        <div className="acts" style={{ marginTop: 20 }}>
          <button ref={cancelBtnRef} type="button" className="btn sec" disabled={busy} onClick={onCancel}>
            {cancelLabel}
          </button>
          <button
            ref={confirmBtnRef}
            type="button"
            className={`btn ${danger ? 'danger' : ''}`}
            disabled={busy}
            onClick={onConfirm}
          >
            {busy ? <span className="spinner" /> : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
