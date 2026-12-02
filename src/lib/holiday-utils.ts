import type { PortalRole } from "@/lib/routes";
import type { HolidayType, SchoolHolidayItem, StatusTone } from "@/types/domain";

export const HOLIDAY_TYPES: readonly HolidayType[] = [
  "Gazetted",
  "Festival",
  "School Vacation",
  "Exam Break",
  "Optional",
] as const;

export const HOLIDAY_BADGE_TONES: Record<HolidayType, StatusTone> = {
  Gazetted: "success",
  Festival: "primary",
  "School Vacation": "info",
  "Exam Break": "warning",
  Optional: "neutral",
};

export interface HolidayScreenConfig {
  role: PortalRole;
  title: string;
  subtitle: string;
  canManage: boolean;
  secondaryHref: string;
  secondaryLabel: string;
}

export const HOLIDAY_SCREEN_CONFIGS: Record<
  "student" | "teacher" | "parent" | "admin",
  HolidayScreenConfig
> = {
  student: {
    role: "student",
    title: "School Holidays Calendar",
    subtitle: "Official gazetted holidays, festival breaks, exam breaks, and school vacations",
    canManage: false,
    secondaryHref: "/student/notices",
    secondaryLabel: "Notices & Events",
  },
  teacher: {
    role: "teacher",
    title: "School Holidays Calendar",
    subtitle: "Official academic calendar holidays, term vacations, and scheduled campus breaks",
    canManage: false,
    secondaryHref: "/teacher/timetable",
    secondaryLabel: "My Timetable",
  },
  parent: {
    role: "parent",
    title: "School Holidays Calendar",
    subtitle: "Upcoming and past school holidays synced with your ward's academic schedule",
    canManage: false,
    secondaryHref: "/parent/notices",
    secondaryLabel: "Notices & Events",
  },
  admin: {
    role: "admin",
    title: "Official Holiday List — AY 2026–27",
    subtitle: "Published gazetted holidays, vacations, and breaks synced across Teacher, Student, and Parent portals",
    canManage: true,
    secondaryHref: "/admin/communication/events",
    secondaryLabel: "Events & Calendar",
  },
};

function parseUtcDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split("-").map((n) => Number(n));
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
}

function toIsoUtc(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function getTodayIsoDate(): string {
  // Use IST calendar date consistently for Indian school calendar display
  const nowIst = new Date(Date.now() + 5.5 * 3_600_000);
  return nowIst.toISOString().slice(0, 10);
}

export function normalizeHolidayType(category: string): HolidayType | null {
  switch (category.trim()) {
    case "Gazetted":
      return "Gazetted";
    case "Festival":
      return "Festival";
    case "School Vacation":
      return "School Vacation";
    case "Exam Break":
    case "Academic":
      return "Exam Break";
    case "Optional":
      return "Optional";
    default:
      return null;
  }
}

export function formatHolidayDate(isoDate: string): string {
  const dt = parseUtcDate(isoDate);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(dt);
}

export function formatHolidayWeekday(isoDate: string): string {
  const dt = parseUtcDate(isoDate);
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    timeZone: "UTC",
  }).format(dt);
}

export function formatHolidayWeekdayShort(isoDate: string): string {
  const dt = parseUtcDate(isoDate);
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    timeZone: "UTC",
  }).format(dt);
}

export function formatHolidayDateWithWeekday(isoDate: string): string {
  return `${formatHolidayDate(isoDate)} (${formatHolidayWeekdayShort(isoDate)})`;
}

export function formatHolidayRangeLabel(startDate: string, endDate: string): string {
  if (!endDate || endDate === startDate) {
    return formatHolidayDate(startDate);
  }
  return `${formatHolidayDate(startDate)} – ${formatHolidayDate(endDate)}`;
}

export function formatHolidayWeekdayRange(startDate: string, endDate: string): string {
  if (!endDate || endDate === startDate) {
    return formatHolidayWeekday(startDate);
  }
  return `${formatHolidayWeekday(startDate)} – ${formatHolidayWeekday(endDate)}`;
}

export function computeResumesOnDate(endDate: string): string {
  const dt = parseUtcDate(endDate);
  dt.setUTCDate(dt.getUTCDate() + 1);
  // Skip Sunday so school resumes on the next working day
  if (dt.getUTCDay() === 0) {
    dt.setUTCDate(dt.getUTCDate() + 1);
  }
  return toIsoUtc(dt);
}

export function computeDurationDays(startDate: string, endDate: string): number {
  const start = parseUtcDate(startDate).getTime();
  const end = parseUtcDate(endDate || startDate).getTime();
  return Math.max(1, Math.round((end - start) / 86_400_000) + 1);
}

export function daysUntilIsoDate(startDate: string, todayIso = getTodayIsoDate()): number {
  const todayMs = parseUtcDate(todayIso).getTime();
  const targetMs = parseUtcDate(startDate).getTime();
  return Math.round((targetMs - todayMs) / 86_400_000);
}

export function mapHolidayRow(row: {
  id: string;
  school_id: string;
  title: string;
  holiday_date: string;
  end_date?: string | null;
  category: string;
}): SchoolHolidayItem | null {
  const type = normalizeHolidayType(row.category);
  if (!type) return null;
  const startDate = row.holiday_date;
  const endDate =
    row.end_date && row.end_date >= row.holiday_date ? row.end_date : row.holiday_date;
  return {
    id: row.id,
    schoolId: row.school_id,
    title: row.title,
    startDate,
    endDate,
    resumesOn: computeResumesOnDate(endDate),
    type,
    durationDays: computeDurationDays(startDate, endDate),
  };
}

export function splitUpcomingAndPastHolidays(
  items: SchoolHolidayItem[],
  todayIso = getTodayIsoDate(),
): { upcoming: SchoolHolidayItem[]; past: SchoolHolidayItem[] } {
  const upcoming = items
    .filter((item) => item.endDate >= todayIso)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  const past = items
    .filter((item) => item.endDate < todayIso)
    .sort((a, b) => b.startDate.localeCompare(a.startDate));
  return { upcoming, past };
}

export interface HolidayRangeLike {
  title: string;
  holiday_date: string;
  end_date?: string | null;
  category?: string;
}

/**
 * Checks whether an ISO date (YYYY-MM-DD) falls within any scheduled school holiday range.
 */
export function findMatchingHoliday<T extends HolidayRangeLike>(
  holidays: readonly T[],
  isoDate: string,
): T | null {
  const target = isoDate.slice(0, 10);
  if (!target) return null;
  for (const holiday of holidays) {
    const start = holiday.holiday_date.slice(0, 10);
    const endRaw = holiday.end_date ? holiday.end_date.slice(0, 10) : start;
    const end = endRaw >= start ? endRaw : start;
    if (target >= start && target <= end) {
      return holiday;
    }
  }
  return null;
}
