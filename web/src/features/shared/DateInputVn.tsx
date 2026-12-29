import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { Icon } from '@/features/shared/Icon';

const WEEKDAYS_VN = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;
const MONTHS_VN = [
  'Tháng 1',
  'Tháng 2',
  'Tháng 3',
  'Tháng 4',
  'Tháng 5',
  'Tháng 6',
  'Tháng 7',
  'Tháng 8',
  'Tháng 9',
  'Tháng 10',
  'Tháng 11',
  'Tháng 12',
] as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(year, month - 1, day);
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day;
}

export function formatIsoToVnDateInput(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec((isoDate ?? '').trim());
  if (!m) return '';
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export function parseVnDateInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  // Accept dd/mm/yyyy or dd-mm-yyyy
  const vn = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(trimmed);
  if (vn) {
    const day = Number(vn[1]);
    const month = Number(vn[2]);
    const year = Number(vn[3]);
    if (!isValidCalendarDate(year, month, day)) return null;
    return `${year}-${pad2(month)}-${pad2(day)}`;
  }
  // Also accept YYYY-MM-DD paste
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    if (!isValidCalendarDate(year, month, day)) return null;
    return `${year}-${pad2(month)}-${pad2(day)}`;
  }
  return null;
}

export function formatIsoToVnDateTimeInput(isoLocal: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec((isoLocal ?? '').trim());
  if (!m) return '';
  return `${m[4]}:${m[5]} ${m[3]}/${m[2]}/${m[1]}`;
}

export function parseVnDateTimeInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  // HH:mm dd/mm/yyyy
  const hmDmy = /^(\d{1,2}):(\d{2})\s+(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(trimmed);
  if (hmDmy) {
    const hour = Number(hmDmy[1]);
    const min = Number(hmDmy[2]);
    const day = Number(hmDmy[3]);
    const month = Number(hmDmy[4]);
    const year = Number(hmDmy[5]);
    if (hour > 23 || min > 59 || !isValidCalendarDate(year, month, day)) return null;
    return `${year}-${pad2(month)}-${pad2(day)}T${pad2(hour)}:${pad2(min)}`;
  }
  // dd/mm/yyyy HH:mm
  const dmyHm = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})\s+(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (dmyHm) {
    const day = Number(dmyHm[1]);
    const month = Number(dmyHm[2]);
    const year = Number(dmyHm[3]);
    const hour = Number(dmyHm[4]);
    const min = Number(dmyHm[5]);
    if (hour > 23 || min > 59 || !isValidCalendarDate(year, month, day)) return null;
    return `${year}-${pad2(month)}-${pad2(day)}T${pad2(hour)}:${pad2(min)}`;
  }
  // YYYY-MM-DDTHH:mm paste
  const iso = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(trimmed);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    const hour = Number(iso[4]);
    const min = Number(iso[5]);
    if (hour > 23 || min > 59 || !isValidCalendarDate(year, month, day)) return null;
    return `${year}-${pad2(month)}-${pad2(day)}T${pad2(hour)}:${pad2(min)}`;
  }
  return null;
}

type CalendarCell = {
  year: number;
  month: number; // 1-12
  day: number;
  outside: boolean;
};

function buildCalendarGrid(year: number, month: number): CalendarCell[] {
  // Monday-first grid (0 = Mon ... 6 = Sun)
  const firstDayJs = new Date(year, month - 1, 1).getDay();
  const lead = (firstDayJs + 6) % 7;
  const daysInMonth = new Date(year, month, 0).getDate();
  const prevMonthDate = new Date(year, month - 2, 1);
  const prevYear = prevMonthDate.getFullYear();
  const prevMonth = prevMonthDate.getMonth() + 1;
  const daysInPrev = new Date(prevYear, prevMonth, 0).getDate();

  const cells: CalendarCell[] = [];
  for (let i = lead - 1; i >= 0; i--) {
    cells.push({ year: prevYear, month: prevMonth, day: daysInPrev - i, outside: true });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ year, month, day: d, outside: false });
  }
  const nextMonthDate = new Date(year, month, 1);
  const nextYear = nextMonthDate.getFullYear();
  const nextMonth = nextMonthDate.getMonth() + 1;
  let nextDay = 1;
  while (cells.length < 42) {
    cells.push({ year: nextYear, month: nextMonth, day: nextDay++, outside: true });
  }
  return cells;
}

function usePopoverPosition(
  open: boolean,
  anchorRef: React.RefObject<HTMLElement | null>,
  popoverRef: React.RefObject<HTMLDivElement | null>,
) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    function update() {
      const anchor = anchorRef.current;
      if (!anchor) return;
      const rect = anchor.getBoundingClientRect();
      const popWidth = popoverRef.current?.offsetWidth || 296;
      const popHeight = popoverRef.current?.offsetHeight || 380;
      let left = rect.left;
      if (left + popWidth > window.innerWidth - 12) {
        left = Math.max(12, window.innerWidth - popWidth - 12);
      }
      let top = rect.bottom + 6;
      if (top + popHeight > window.innerHeight - 12 && rect.top - popHeight - 6 > 12) {
        top = rect.top - popHeight - 6;
      }
      setPos({ top, left });
    }
    update();
    const rafId = requestAnimationFrame(update);
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, anchorRef, popoverRef]);

  return pos;
}

type BaseProps = {
  id?: string;
  value: string;
  onChange: (nextValue: string) => void;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  style?: CSSProperties;
  'aria-label'?: string;
};

export function DateInputVn({
  id,
  value,
  onChange,
  disabled,
  placeholder = 'dd/mm/yyyy',
  className,
  style,
  'aria-label': ariaLabel,
}: BaseProps) {
  const [text, setText] = useState(() => formatIsoToVnDateInput(value));
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const pos = usePopoverPosition(open, anchorRef, popoverRef);

  const now = new Date();
  const parsedVal = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '');
  const selYear = parsedVal ? Number(parsedVal[1]) : null;
  const selMonth = parsedVal ? Number(parsedVal[2]) : null;
  const selDay = parsedVal ? Number(parsedVal[3]) : null;

  const [viewYear, setViewYear] = useState(() => selYear ?? now.getFullYear());
  const [viewMonth, setViewMonth] = useState(() => selMonth ?? now.getMonth() + 1);

  useEffect(() => {
    setText(formatIsoToVnDateInput(value));
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '');
    if (m) {
      setViewYear(Number(m[1]));
      setViewMonth(Number(m[2]));
    }
  }, [value]);

  useEffect(() => {
    if (!open) return;
    function onDocMouseDown(e: MouseEvent) {
      const target = e.target as Node;
      if (anchorRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
      setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDocMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  function commitText(raw: string) {
    const parsed = parseVnDateInput(raw);
    if (parsed !== null) {
      onChange(parsed);
      setText(formatIsoToVnDateInput(parsed));
    } else {
      setText(formatIsoToVnDateInput(value));
    }
  }

  function shiftMonth(delta: number) {
    const dt = new Date(viewYear, viewMonth - 1 + delta, 1);
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth() + 1);
  }

  function pickCell(cell: CalendarCell) {
    const next = `${cell.year}-${pad2(cell.month)}-${pad2(cell.day)}`;
    onChange(next);
    setText(formatIsoToVnDateInput(next));
    setOpen(false);
  }

  const cells = open ? buildCalendarGrid(viewYear, viewMonth) : [];
  const todayY = now.getFullYear();
  const todayM = now.getMonth() + 1;
  const todayD = now.getDate();

  const yearOptions: number[] = [];
  for (let y = 1920; y <= todayY + 10; y++) yearOptions.push(y);

  return (
    <div ref={anchorRef} className={`ig vn-date-ig ${className ?? ''}`} style={style}>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        disabled={disabled}
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={text}
        onChange={e => {
          const nextRaw = e.target.value;
          setText(nextRaw);
          if (nextRaw.trim() === '') {
            onChange('');
          } else if (nextRaw.trim().length === 10) {
            const parsed = parseVnDateInput(nextRaw);
            if (parsed) onChange(parsed);
          }
        }}
        onBlur={() => commitText(text)}
        onKeyDown={e => {
          if (e.key === 'Enter') {
            commitText(text);
          }
        }}
      />
      <button
        type="button"
        className="sfx"
        disabled={disabled}
        aria-label="Chọn ngày từ lịch"
        title="Chọn ngày"
        onClick={() => {
          if (!disabled) setOpen(prev => !prev);
        }}
      >
        <Icon name="calendar" size={16} />
      </button>

      {open &&
        pos &&
        createPortal(
          <div
            ref={popoverRef}
            className="vn-cal-pop"
            role="dialog"
            aria-label="Chọn ngày"
            style={{ top: pos.top, left: pos.left }}
          >
            <div className="vn-cal-head">
              <button type="button" className="vn-cal-nav" aria-label="Tháng trước" onClick={() => shiftMonth(-1)}>
                <Icon name="chevron-left" size={16} />
              </button>
              <div className="vn-cal-ym">
                <select
                  aria-label="Chọn tháng"
                  value={viewMonth}
                  onChange={e => setViewMonth(Number(e.target.value))}
                >
                  {MONTHS_VN.map((label, idx) => (
                    <option key={label} value={idx + 1}>
                      {label}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Chọn năm"
                  value={viewYear}
                  onChange={e => setViewYear(Number(e.target.value))}
                >
                  {yearOptions.map(y => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
              <button type="button" className="vn-cal-nav" aria-label="Tháng sau" onClick={() => shiftMonth(1)}>
                <Icon name="chevron-right" size={16} />
              </button>
            </div>

            <div className="vn-cal-weekdays">
              {WEEKDAYS_VN.map(w => (
                <span key={w}>{w}</span>
              ))}
            </div>

            <div className="vn-cal-grid">
              {cells.map(cell => {
                const isSelected = cell.year === selYear && cell.month === selMonth && cell.day === selDay;
                const isToday = cell.year === todayY && cell.month === todayM && cell.day === todayD;
                return (
                  <button
                    key={`${cell.year}-${cell.month}-${cell.day}`}
                    type="button"
                    className={`vn-cal-day ${cell.outside ? 'out' : ''} ${isToday ? 'today' : ''} ${isSelected ? 'sel' : ''}`}
                    onClick={() => pickCell(cell)}
                  >
                    {cell.day}
                  </button>
                );
              })}
            </div>

            <div className="vn-cal-foot">
              <button
                type="button"
                className="btn ghost sm"
                onClick={() => {
                  onChange('');
                  setText('');
                  setOpen(false);
                }}
              >
                Xóa
              </button>
              <button
                type="button"
                className="btn sec sm"
                onClick={() => {
                  const next = `${todayY}-${pad2(todayM)}-${pad2(todayD)}`;
                  onChange(next);
                  setText(formatIsoToVnDateInput(next));
                  setOpen(false);
                }}
              >
                Hôm nay
              </button>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

export function DateTimeInputVn({
  id,
  value,
  onChange,
  disabled,
  placeholder = 'HH:mm dd/mm/yyyy',
  className,
  style,
  'aria-label': ariaLabel,
}: BaseProps) {
  const [text, setText] = useState(() => formatIsoToVnDateTimeInput(value));
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const pos = usePopoverPosition(open, anchorRef, popoverRef);

  const now = new Date();
  const parsedVal = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value || '');
  const selYear = parsedVal ? Number(parsedVal[1]) : null;
  const selMonth = parsedVal ? Number(parsedVal[2]) : null;
  const selDay = parsedVal ? Number(parsedVal[3]) : null;
  const selHour = parsedVal ? Number(parsedVal[4]) : now.getHours();
  const selMin = parsedVal ? Number(parsedVal[5]) : now.getMinutes();

  const [viewYear, setViewYear] = useState(() => selYear ?? now.getFullYear());
  const [viewMonth, setViewMonth] = useState(() => selMonth ?? now.getMonth() + 1);

  useEffect(() => {
    setText(formatIsoToVnDateTimeInput(value));
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value || '');
    if (m) {
      setViewYear(Number(m[1]));
      setViewMonth(Number(m[2]));
    }
  }, [value]);

  useEffect(() => {
    if (!open) return;
    function onDocMouseDown(e: MouseEvent) {
      const target = e.target as Node;
      if (anchorRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
      setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDocMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  function commitText(raw: string) {
    const parsed = parseVnDateTimeInput(raw);
    if (parsed !== null) {
      onChange(parsed);
      setText(formatIsoToVnDateTimeInput(parsed));
    } else {
      setText(formatIsoToVnDateTimeInput(value));
    }
  }

  function shiftMonth(delta: number) {
    const dt = new Date(viewYear, viewMonth - 1 + delta, 1);
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth() + 1);
  }

  function updateParts(year: number, month: number, day: number, hour: number, min: number) {
    const next = `${year}-${pad2(month)}-${pad2(day)}T${pad2(hour)}:${pad2(min)}`;
    onChange(next);
    setText(formatIsoToVnDateTimeInput(next));
  }

  const cells = open ? buildCalendarGrid(viewYear, viewMonth) : [];
  const todayY = now.getFullYear();
  const todayM = now.getMonth() + 1;
  const todayD = now.getDate();

  const yearOptions: number[] = [];
  for (let y = 1920; y <= todayY + 10; y++) yearOptions.push(y);

  return (
    <div ref={anchorRef} className={`ig vn-date-ig ${className ?? ''}`} style={style}>
      <input
        id={id}
        type="text"
        autoComplete="off"
        disabled={disabled}
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={text}
        onChange={e => {
          const nextRaw = e.target.value;
          setText(nextRaw);
          if (nextRaw.trim() === '') {
            onChange('');
          } else {
            const parsed = parseVnDateTimeInput(nextRaw);
            if (parsed) onChange(parsed);
          }
        }}
        onBlur={() => commitText(text)}
        onKeyDown={e => {
          if (e.key === 'Enter') {
            commitText(text);
          }
        }}
      />
      <button
        type="button"
        className="sfx"
        disabled={disabled}
        aria-label="Chọn ngày và giờ"
        title="Chọn ngày giờ"
        onClick={() => {
          if (!disabled) setOpen(prev => !prev);
        }}
      >
        <Icon name="calendar" size={16} />
      </button>

      {open &&
        pos &&
        createPortal(
          <div
            ref={popoverRef}
            className="vn-cal-pop"
            role="dialog"
            aria-label="Chọn ngày và giờ"
            style={{ top: pos.top, left: pos.left }}
          >
            <div className="vn-cal-head">
              <button type="button" className="vn-cal-nav" aria-label="Tháng trước" onClick={() => shiftMonth(-1)}>
                <Icon name="chevron-left" size={16} />
              </button>
              <div className="vn-cal-ym">
                <select
                  aria-label="Chọn tháng"
                  value={viewMonth}
                  onChange={e => setViewMonth(Number(e.target.value))}
                >
                  {MONTHS_VN.map((label, idx) => (
                    <option key={label} value={idx + 1}>
                      {label}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Chọn năm"
                  value={viewYear}
                  onChange={e => setViewYear(Number(e.target.value))}
                >
                  {yearOptions.map(y => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
              <button type="button" className="vn-cal-nav" aria-label="Tháng sau" onClick={() => shiftMonth(1)}>
                <Icon name="chevron-right" size={16} />
              </button>
            </div>

            <div className="vn-cal-weekdays">
              {WEEKDAYS_VN.map(w => (
                <span key={w}>{w}</span>
              ))}
            </div>

            <div className="vn-cal-grid">
              {cells.map(cell => {
                const isSelected = cell.year === selYear && cell.month === selMonth && cell.day === selDay;
                const isToday = cell.year === todayY && cell.month === todayM && cell.day === todayD;
                return (
                  <button
                    key={`${cell.year}-${cell.month}-${cell.day}`}
                    type="button"
                    className={`vn-cal-day ${cell.outside ? 'out' : ''} ${isToday ? 'today' : ''} ${isSelected ? 'sel' : ''}`}
                    onClick={() => updateParts(cell.year, cell.month, cell.day, selHour, selMin)}
                  >
                    {cell.day}
                  </button>
                );
              })}
            </div>

            <div className="vn-cal-time">
              <span>Giờ (24h):</span>
              <select
                aria-label="Giờ"
                value={selHour}
                onChange={e =>
                  updateParts(selYear ?? todayY, selMonth ?? todayM, selDay ?? todayD, Number(e.target.value), selMin)
                }
              >
                {Array.from({ length: 24 }, (_, h) => (
                  <option key={h} value={h}>
                    {pad2(h)}
                  </option>
                ))}
              </select>
              <b>:</b>
              <select
                aria-label="Phút"
                value={selMin}
                onChange={e =>
                  updateParts(selYear ?? todayY, selMonth ?? todayM, selDay ?? todayD, selHour, Number(e.target.value))
                }
              >
                {Array.from({ length: 60 }, (_, m) => (
                  <option key={m} value={m}>
                    {pad2(m)}
                  </option>
                ))}
              </select>
            </div>

            <div className="vn-cal-foot">
              <button
                type="button"
                className="btn ghost sm"
                onClick={() => {
                  onChange('');
                  setText('');
                  setOpen(false);
                }}
              >
                Xóa
              </button>
              <div className="row" style={{ gap: 6 }}>
                <button
                  type="button"
                  className="btn sec sm"
                  onClick={() => {
                    const n = new Date();
                    updateParts(n.getFullYear(), n.getMonth() + 1, n.getDate(), n.getHours(), n.getMinutes());
                    setOpen(false);
                  }}
                >
                  Bây giờ
                </button>
                <button type="button" className="btn sm" onClick={() => setOpen(false)}>
                  Xong
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
