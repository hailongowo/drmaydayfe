import { type ReactNode, useEffect, useId, useRef } from 'react';

import { Icon } from '@/features/shared/Icon';

type Props = {
  title: ReactNode;
  ariaLabel?: string;
  maxWidth?: number;
  role?: 'dialog' | 'alertdialog';
  zIndexClass?: string;
  busy?: boolean;
  onClose: () => void;
  children: ReactNode;
};

/**
 * Shared accessible modal wrapper:
 * - Closes on Escape (unless busy)
 * - Closes on scrim click (unless busy)
 * - Restores focus to the triggering element on unmount
 * - Consistent header with clear title and close button
 */
export function Modal({
  title,
  ariaLabel,
  maxWidth = 560,
  role = 'dialog',
  zIndexClass = '',
  busy = false,
  onClose,
  children,
}: Props) {
  const titleId = useId();
  const modalRef = useRef<HTMLDivElement>(null);
  const busyRef = useRef(busy);
  const onCloseRef = useRef(onClose);
  busyRef.current = busy;
  onCloseRef.current = onClose;

  // Capture trigger focus on mount and restore only on unmount (never on parent re-renders)
  useEffect(() => {
    const prevFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => {
      if (prevFocused && document.contains(prevFocused)) {
        prevFocused.focus();
      }
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busyRef.current) {
        // Only dismiss if no higher alertdialog (e.g. ConfirmDialog) is currently open on top
        const dialogs = document.querySelectorAll('.modal-bg');
        const topDialog = dialogs[dialogs.length - 1];
        if (topDialog && modalRef.current && topDialog.contains(modalRef.current)) {
          e.stopPropagation();
          onCloseRef.current();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <div
      className={`modal-bg ${zIndexClass}`.trim()}
      role={role}
      aria-modal="true"
      aria-labelledby={ariaLabel ? undefined : titleId}
      aria-label={ariaLabel}
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        ref={modalRef}
        className="modal"
        style={{ maxWidth }}
        onClick={e => e.stopPropagation()}
      >
        <div className="modal-head">
          <h3 id={titleId}>{title}</h3>
          <button
            type="button"
            className="btn ghost sm icon-only"
            aria-label="Đóng hộp thoại"
            title="Đóng (Esc)"
            disabled={busy}
            onClick={onClose}
          >
            <Icon name="close" size={17} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
