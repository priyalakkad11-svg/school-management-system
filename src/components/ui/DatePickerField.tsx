"use client";

import React from "react";
import { createPortal } from "react-dom";
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

function getTodayIso(): string {
  const ist = new Date(Date.now() + 5.5 * 3_600_000);
  return ist.toISOString().slice(0, 10);
}

function parseIsoParts(iso: string): { year: number; month: number; day: number } | null {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  if (month < 0 || month > 11 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function formatReadableDate(iso: string): string {
  const parts = parseIsoParts(iso);
  if (!parts) return "";
  const dt = new Date(Date.UTC(parts.year, parts.month, parts.day));
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(dt);
}

function toIsoDate(year: number, month: number, day: number): string {
  const dt = new Date(Date.UTC(year, month, day));
  return dt.toISOString().slice(0, 10);
}

interface CalendarCell {
  iso: string;
  day: number;
  inCurrentMonth: boolean;
}

function buildMonthGrid(year: number, month: number): CalendarCell[] {
  const firstWeekday = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const prevMonthDays = new Date(Date.UTC(year, month, 0)).getUTCDate();

  const cells: CalendarCell[] = [];
  for (let i = firstWeekday - 1; i >= 0; i--) {
    const d = prevMonthDays - i;
    const prevDate = new Date(Date.UTC(year, month - 1, d));
    cells.push({
      iso: prevDate.toISOString().slice(0, 10),
      day: prevDate.getUTCDate(),
      inCurrentMonth: false,
    });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      iso: toIsoDate(year, month, d),
      day: d,
      inCurrentMonth: true,
    });
  }
  let nextDay = 1;
  while (cells.length < 42) {
    const nextDate = new Date(Date.UTC(year, month + 1, nextDay));
    cells.push({
      iso: nextDate.toISOString().slice(0, 10),
      day: nextDate.getUTCDate(),
      inCurrentMonth: false,
    });
    nextDay += 1;
  }
  return cells;
}

export interface DatePickerFieldProps {
  id: string;
  name?: string;
  value?: string | number | readonly string[];
  onChange?: React.ChangeEventHandler<HTMLInputElement>;
  placeholder?: string;
  min?: string | number;
  max?: string | number;
  disabled?: boolean;
  required?: boolean;
  error?: string;
  className?: string;
  ariaLabel?: string;
}

export function DatePickerField({
  id,
  name,
  value,
  onChange,
  placeholder = "Select date",
  min,
  max,
  disabled,
  required,
  error,
  className,
  ariaLabel,
}: DatePickerFieldProps) {
  const isoValue = typeof value === "string" ? value : "";
  const minIso = typeof min === "string" ? min : undefined;
  const maxIso = typeof max === "string" ? max : undefined;
  const todayIso = getTodayIso();

  const initialAnchor = parseIsoParts(isoValue) ?? parseIsoParts(todayIso) ?? { year: 2026, month: 11, day: 1 };
  const [open, setOpen] = React.useState(false);
  const [viewYear, setViewYear] = React.useState(initialAnchor.year);
  const [viewMonth, setViewMonth] = React.useState(initialAnchor.month);
  const [coords, setCoords] = React.useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const popoverRef = React.useRef<HTMLDivElement | null>(null);

  const computeCoords = React.useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popWidth = 312;
    const popHeight = 372;
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - popWidth - 8);
    const spaceBelow = window.innerHeight - rect.bottom;
    const top =
      spaceBelow >= popHeight + 8 || spaceBelow >= rect.top
        ? rect.bottom + 6
        : Math.max(8, rect.top - popHeight - 6);
    setCoords({ top, left });
  }, []);

  const handleToggle = () => {
    if (disabled) return;
    if (!open) {
      const target = parseIsoParts(isoValue) ?? parseIsoParts(todayIso);
      if (target) {
        setViewYear(target.year);
        setViewMonth(target.month);
      }
      computeCoords();
      setOpen(true);
      return;
    }
    setOpen(false);
  };

  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (ev: MouseEvent) => {
      const target = ev.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setOpen(false);
    };
    const onReposition = () => computeCoords();

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
    };
  }, [open, computeCoords]);

  const emitChange = (nextIso: string) => {
    if (!onChange) return;
    const synthetic = {
      target: { value: nextIso, name: name ?? "" },
      currentTarget: { value: nextIso, name: name ?? "" },
    } as unknown as React.ChangeEvent<HTMLInputElement>;
    onChange(synthetic);
  };

  const handlePickDate = (nextIso: string) => {
    emitChange(nextIso);
    setOpen(false);
  };

  const stepMonth = (delta: number) => {
    const dt = new Date(Date.UTC(viewYear, viewMonth + delta, 1));
    setViewYear(dt.getUTCFullYear());
    setViewMonth(dt.getUTCMonth());
  };

  const years = React.useMemo(() => {
    const baseYear = new Date().getUTCFullYear();
    const minY = Math.min(1985, viewYear - 5, baseYear - 35);
    const maxY = Math.max(baseYear + 10, viewYear + 5);
    const arr: number[] = [];
    for (let y = minY; y <= maxY; y++) arr.push(y);
    return arr;
  }, [viewYear]);

  const cells = buildMonthGrid(viewYear, viewMonth);
  const displayValue = formatReadableDate(isoValue);

  return (
    <>
      {name ? <input type="hidden" name={name} value={isoValue} /> : null}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={handleToggle}
        className={cn(
          "min-h-11 w-full rounded-md bg-surface border border-line px-3 py-2 text-sm flex items-center justify-between gap-2 text-left transition-colors cursor-pointer hover:border-brand/60 focus:outline-2 focus:outline-offset-0 focus:outline-line-focus disabled:bg-subtle disabled:text-ink-muted disabled:cursor-not-allowed",
          error && "border-danger",
          open && "border-brand ring-2 ring-brand/15",
          className,
        )}
      >
        <span className={cn("truncate", displayValue ? "text-ink font-medium" : "text-ink-muted")}>
          {displayValue || placeholder}
        </span>
        <span className="inline-flex items-center gap-1.5 shrink-0">
          {!required && isoValue && !disabled ? (
            <span
              role="button"
              tabIndex={0}
              aria-label="Clear date"
              onClick={(ev) => {
                ev.stopPropagation();
                emitChange("");
              }}
              onKeyDown={(ev) => {
                if (ev.key === "Enter" || ev.key === " ") {
                  ev.preventDefault();
                  ev.stopPropagation();
                  emitChange("");
                }
              }}
              className="p-0.5 rounded-full text-ink-muted hover:text-danger hover:bg-danger-soft transition-colors"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
          ) : null}
          <Calendar className="w-4 h-4 text-ink-secondary" aria-hidden="true" />
        </span>
      </button>

      {open && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={popoverRef}
              role="dialog"
              aria-label="Choose date"
              style={{ top: `${coords.top}px`, left: `${coords.left}px` }}
              className="fixed z-[80] w-[312px] rounded-xl border border-line bg-surface p-4 shadow-modal select-none"
            >
              <div className="flex items-center justify-between gap-2 pb-3.5 mb-2.5 border-b border-line">
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={() => stepMonth(-1)}
                  className="w-8 h-8 shrink-0 rounded-lg border border-line bg-subtle/60 hover:bg-brand-soft hover:text-brand text-ink-secondary inline-flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                </button>

                <div className="flex flex-1 items-center gap-2 min-w-0">
                  <div className="relative flex-1 min-w-0">
                    <select
                      aria-label="Month"
                      value={viewMonth}
                      onChange={(e) => setViewMonth(Number(e.target.value))}
                      className="appearance-none h-8 w-full rounded-lg border border-line bg-subtle/60 pl-3 pr-7 text-xs font-semibold text-ink hover:border-brand/50 focus:outline-none focus:ring-2 focus:ring-brand/20 cursor-pointer"
                    >
                      {MONTHS.map((mName, idx) => (
                        <option key={mName} value={idx}>
                          {mName.slice(0, 3)}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="w-3.5 h-3.5 text-ink-secondary pointer-events-none absolute right-2 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                  </div>
                  <div className="relative flex-1 min-w-0">
                    <select
                      aria-label="Year"
                      value={viewYear}
                      onChange={(e) => setViewYear(Number(e.target.value))}
                      className="appearance-none h-8 w-full rounded-lg border border-line bg-subtle/60 pl-3 pr-7 text-xs font-semibold text-ink hover:border-brand/50 focus:outline-none focus:ring-2 focus:ring-brand/20 cursor-pointer"
                    >
                      {years.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="w-3.5 h-3.5 text-ink-secondary pointer-events-none absolute right-2 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  aria-label="Next month"
                  onClick={() => stepMonth(1)}
                  className="w-8 h-8 shrink-0 rounded-lg border border-line bg-subtle/60 hover:bg-brand-soft hover:text-brand text-ink-secondary inline-flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1.5 pb-2 text-center">
                {WEEKDAYS.map((wd) => (
                  <span key={wd} className="text-[11px] font-semibold text-ink-muted py-0.5">
                    {wd}
                  </span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {cells.map((cell) => {
                  const isSelected = cell.iso === isoValue;
                  const isToday = cell.iso === todayIso;
                  const isDisabled =
                    (minIso !== undefined && cell.iso < minIso) ||
                    (maxIso !== undefined && cell.iso > maxIso);
                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      disabled={isDisabled}
                      onClick={() => handlePickDate(cell.iso)}
                      className={cn(
                        "h-8 w-full rounded-lg text-xs font-medium inline-flex items-center justify-center transition-colors cursor-pointer",
                        isSelected
                          ? "bg-brand text-ink-on-dark font-semibold shadow-card"
                          : isToday
                            ? "bg-brand-soft text-brand font-semibold ring-1 ring-brand/40"
                            : cell.inCurrentMonth
                              ? "text-ink hover:bg-brand-soft hover:text-brand"
                              : "text-ink-muted/45 hover:bg-subtle",
                        isDisabled && "opacity-35 pointer-events-none",
                      )}
                    >
                      {cell.day}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-3.5 mt-3 border-t border-line">
                {!required ? (
                  <button
                    type="button"
                    onClick={() => handlePickDate("")}
                    className="px-2.5 py-1 rounded-md text-xs font-medium text-ink-secondary hover:text-danger hover:bg-danger-soft transition-colors cursor-pointer"
                  >
                    Clear
                  </button>
                ) : (
                  <span className="text-[11px] text-ink-muted">DD MMM YYYY</span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const t = parseIsoParts(todayIso);
                    if (t) {
                      setViewYear(t.year);
                      setViewMonth(t.month);
                    }
                    handlePickDate(todayIso);
                  }}
                  className="px-3 py-1 rounded-md bg-brand-soft text-brand hover:bg-brand hover:text-ink-on-dark text-xs font-semibold transition-colors cursor-pointer"
                >
                  Today
                </button>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
