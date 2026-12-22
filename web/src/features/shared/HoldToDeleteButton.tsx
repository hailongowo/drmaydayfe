import { type KeyboardEvent, useEffect, useRef, useState } from 'react';

import { Icon } from '@/features/shared/Icon';

type Props = {
  onDeleteAll: () => Promise<void> | void;
  disabled?: boolean;
  busy?: boolean;
  durationMs?: number;
};

/**
 * Press-and-hold (2s) destructive action button with a dual-layer clipped red
 * progress fill sweeping left-to-right and smooth reverse on early release.
 * Supports pointer hold and keyboard (Space / Enter) hold.
 * Ported from mobile/src/features/notifications/HoldToDeleteButton.tsx.
 */
export function HoldToDeleteButton({
  onDeleteAll,
  disabled = false,
  busy = false,
  durationMs = 2000,
}: Props) {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0); // 0..100
  const [reversing, setReversing] = useState(false);
  const timerRef = useRef<number | null>(null);
  const completedRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const locked = disabled || busy;

  function clearTimer() {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  function resetToInitial() {
    clearTimer();
    completedRef.current = false;
    setHolding(false);
    setReversing(false);
    setProgress(0);
  }

  function startHold() {
    if (locked || holding) return;
    clearTimer();
    completedRef.current = false;
    setReversing(false);
    setHolding(true);
    // Trigger CSS width transition from 0% -> 100% over durationMs
    window.requestAnimationFrame(() => {
      if (mountedRef.current) setProgress(100);
    });

    timerRef.current = window.setTimeout(() => {
      if (!mountedRef.current) return;
      completedRef.current = true;
      setHolding(false);
      void Promise.resolve(onDeleteAll()).finally(() => {
        if (mountedRef.current) {
          resetToInitial();
        }
      });
    }, durationMs);
  }

  function cancelHold() {
    if (completedRef.current || !holding) return;
    clearTimer();
    setHolding(false);
    setReversing(true);
    setProgress(0);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
      e.preventDefault();
      startHold();
    }
  }

  function handleKeyUp(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      cancelHold();
    }
  }

  const label = busy
    ? 'Đang xóa tất cả thông báo…'
    : holding
      ? 'Tiếp tục giữ để xóa tất cả…'
      : 'Giữ 2 giây để xóa tất cả thông báo';

  const transitionStyle = holding
    ? `clip-path ${durationMs}ms linear`
    : reversing
      ? 'clip-path 180ms cubic-bezier(0.22, 1, 0.36, 1)'
      : 'none';

  return (
    <button
      type="button"
      className={`hold-delete-btn ${locked && !busy ? 'is-disabled' : ''}`}
      disabled={locked}
      aria-busy={busy}
      aria-label="Giữ 2 giây để xóa tất cả thông báo"
      onPointerDown={e => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        startHold();
      }}
      onPointerUp={cancelHold}
      onPointerCancel={cancelHold}
      onPointerLeave={e => {
        if (e.pointerType === 'mouse' && holding) cancelHold();
      }}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onBlur={cancelHold}
    >
      <span className="hold-delete-layer base">
        <Icon name="trash" size={17} color="var(--err)" />
        <span>{label}</span>
      </span>

      <span
        aria-hidden="true"
        className="hold-delete-layer fill"
        style={{
          clipPath: `inset(0 ${100 - progress}% 0 0)`,
          transition: transitionStyle,
        }}
      >
        <Icon name="trash" size={17} color="#fff" />
        <span>{label}</span>
      </span>
    </button>
  );
}
