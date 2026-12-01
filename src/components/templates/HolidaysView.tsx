"use client";

import React from "react";
import { CalendarDays, Clock, ListFilter } from "lucide-react";
import { CalendarView, type CalendarSlotItem } from "@/components/templates/CalendarView";
import { DataTablePage, type DataTableColumnConfig, type DataTableFilterConfig } from "@/components/templates/DataTablePage";
import { Button, Card, Input, Select, StatusBadge, Tabs } from "@/components/ui/primitives";
import { Modal, useToast } from "@/components/ui/overlays";
import {
  HOLIDAY_BADGE_TONES,
  HOLIDAY_SCREEN_CONFIGS,
  HOLIDAY_TYPES,
  computeResumesOnDate,
  daysUntilIsoDate,
  formatHolidayDate,
  formatHolidayRangeLabel,
  formatHolidayWeekday,
  formatHolidayWeekdayRange,
  formatHolidayWeekdayShort,
  getTodayIsoDate,
  splitUpcomingAndPastHolidays,
} from "@/lib/holiday-utils";
import { HolidayService } from "@/services/school.service";
import type { HolidayType, SchoolHolidayItem } from "@/types/domain";

export interface HolidayTableRow {
  id: string;
  title: string;
  dateLabel: string;
  weekdayLabel: string;
  resumesLabel: string;
  type: HolidayType;
  startDate: string;
  endDate: string;
  durationDays: number;
}

function toTableRow(item: SchoolHolidayItem): HolidayTableRow {
  return {
    id: item.id,
    title: item.title,
    dateLabel: formatHolidayRangeLabel(item.startDate, item.endDate),
    weekdayLabel: formatHolidayWeekdayRange(item.startDate, item.endDate),
    resumesLabel: `${formatHolidayDate(item.resumesOn)} (${formatHolidayWeekdayShort(item.resumesOn)})`,
    type: item.type,
    startDate: item.startDate,
    endDate: item.endDate,
    durationDays: item.durationDays,
  };
}

function toCalendarItem(item: SchoolHolidayItem): CalendarSlotItem {
  const durationNote =
    item.durationDays > 1 ? `${item.durationDays} days break` : "Single-day holiday";
  return {
    id: item.id,
    dayOrDate: `${formatHolidayRangeLabel(item.startDate, item.endDate)} • ${formatHolidayWeekdayRange(item.startDate, item.endDate)}`,
    timeRange: `Resumes on ${formatHolidayDate(item.resumesOn)} (${formatHolidayWeekday(item.resumesOn)})`,
    title: item.title,
    location: `${durationNote} • School Closed`,
    tag: item.type,
    tone: HOLIDAY_BADGE_TONES[item.type],
  };
}

export function HolidaysView({
  portal,
  initialHolidays,
}: {
  portal: keyof typeof HOLIDAY_SCREEN_CONFIGS;
  initialHolidays: SchoolHolidayItem[];
}) {
  const config = HOLIDAY_SCREEN_CONFIGS[portal];
  const { showToast } = useToast();
  const [holidays, setHolidays] = React.useState<SchoolHolidayItem[]>(initialHolidays);
  const [tab, setTab] = React.useState<"upcoming" | "past">("upcoming");
  const [viewMode, setViewMode] = React.useState<"list" | "calendar">("list");

  const [addOpen, setAddOpen] = React.useState(false);
  const [newTitle, setNewTitle] = React.useState("");
  const [newStartDate, setNewStartDate] = React.useState("");
  const [newEndDate, setNewEndDate] = React.useState("");
  const [newType, setNewType] = React.useState<HolidayType>("Gazetted");
  const [saving, setSaving] = React.useState(false);

  const todayIso = React.useMemo(() => getTodayIsoDate(), []);
  const { upcoming, past } = React.useMemo(
    () => splitUpcomingAndPastHolidays(holidays, todayIso),
    [holidays, todayIso],
  );

  const nextHoliday = upcoming[0] ?? null;
  const activeRows = React.useMemo(
    () => (tab === "upcoming" ? upcoming : past).map(toTableRow),
    [tab, upcoming, past],
  );

  const nextHolidayBanner = React.useMemo(() => {
    if (!nextHoliday) return null;
    const diff = daysUntilIsoDate(nextHoliday.startDate, todayIso);
    const countdownLabel =
      diff <= 0
        ? "Ongoing holiday today"
        : diff === 1
          ? "Next holiday in 1 day"
          : `Next holiday in ${diff} days`;
    return { item: nextHoliday, countdownLabel };
  }, [nextHoliday, todayIso]);

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newStartDate) {
      showToast("Holiday occasion and start date are required.", "warning");
      return;
    }
    if (newEndDate && newEndDate < newStartDate) {
      showToast("End date cannot be earlier than start date.", "warning");
      return;
    }
    setSaving(true);
    const res = await HolidayService.add({
      title: newTitle.trim(),
      startDate: newStartDate,
      endDate: newEndDate || undefined,
      category: newType,
    });
    setSaving(false);
    if (!res.ok) {
      showToast(res.error ?? "Unable to save holiday.", "warning");
      return;
    }
    const refreshed = await HolidayService.list();
    setHolidays(refreshed);
    setAddOpen(false);
    setNewTitle("");
    setNewStartDate("");
    setNewEndDate("");
    setNewType("Gazetted");
    showToast("Saved holiday to academic calendar.", "success");
  };

  const columns = React.useMemo<DataTableColumnConfig<HolidayTableRow>[]>(
    () => [
      {
        id: "title",
        header: "Holiday / Occasion",
        accessor: (row) => row.title,
        render: (row) => (
          <div className="flex flex-col gap-0.5">
            <span className="font-semibold text-ink">{row.title}</span>
            {row.durationDays > 1 ? (
              <span className="text-xs text-ink-muted">{row.durationDays} days break</span>
            ) : null}
          </div>
        ),
      },
      {
        id: "dateLabel",
        header: "Date",
        accessor: (row) => row.dateLabel,
      },
      {
        id: "weekdayLabel",
        header: "Day",
        accessor: (row) => row.weekdayLabel,
      },
      {
        id: "resumesLabel",
        header: "Resumes on",
        accessor: (row) => row.resumesLabel,
      },
      {
        id: "type",
        header: "Type",
        accessor: (row) => row.type,
        badgeTone: (row) => HOLIDAY_BADGE_TONES[row.type],
      },
    ],
    [],
  );

  const filters = React.useMemo<DataTableFilterConfig<HolidayTableRow>[]>(
    () => [
      {
        key: "type",
        label: "Type",
        options: HOLIDAY_TYPES.map((t) => ({ label: t, value: t })),
        predicate: (row, selected) => row.type === selected,
      },
    ],
    [],
  );

  const addModal = config.canManage ? (
    <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add School Holiday">
      <form onSubmit={handleAddHoliday} className="flex flex-col gap-4">
        <Input
          label="Occasion"
          placeholder="e.g., Winter & Christmas Vacation"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          required
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Start Date"
            type="date"
            value={newStartDate}
            onChange={(e) => setNewStartDate(e.target.value)}
            required
          />
          <Input
            label="End Date (optional range)"
            type="date"
            value={newEndDate}
            onChange={(e) => setNewEndDate(e.target.value)}
          />
        </div>
        <Select
          label="Holiday Type"
          value={newType}
          onChange={(e) => setNewType(e.target.value as HolidayType)}
          options={HOLIDAY_TYPES.map((t) => ({ label: t, value: t }))}
        />
        {newStartDate ? (
          <p className="text-xs text-ink-secondary">
            Preview: {formatHolidayRangeLabel(newStartDate, newEndDate || newStartDate)} • Resumes on{" "}
            {formatHolidayDate(computeResumesOnDate(newEndDate && newEndDate >= newStartDate ? newEndDate : newStartDate))}{" "}
            ({formatHolidayWeekday(computeResumesOnDate(newEndDate && newEndDate >= newStartDate ? newEndDate : newStartDate))})
          </p>
        ) : null}
        <Button type="submit" variant="primary" disabled={saving} className="w-full">
          {saving ? "Saving..." : "Save Holiday"}
        </Button>
      </form>
    </Modal>
  ) : null;

  if (viewMode === "calendar") {
    const calendarItems = (tab === "upcoming" ? upcoming : past).map(toCalendarItem);
    return (
      <>
        <CalendarView
          role={config.role}
          title={config.title}
          subtitle={config.subtitle}
          items={calendarItems}
          categories={[
            { key: "all", label: "All Types" },
            ...HOLIDAY_TYPES.map((t) => ({ key: t, label: t })),
          ]}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant={tab === "upcoming" ? "secondary" : "outline"}
                size="sm"
                onClick={() => setTab("upcoming")}
              >
                Upcoming ({upcoming.length})
              </Button>
              <Button
                type="button"
                variant={tab === "past" ? "secondary" : "outline"}
                size="sm"
                onClick={() => setTab("past")}
              >
                Past ({past.length})
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
              >
                <ListFilter className="w-4 h-4" aria-hidden="true" />
                <span>List View</span>
              </Button>
              {config.canManage ? (
                <Button type="button" variant="primary" size="sm" onClick={() => setAddOpen(true)}>
                  + Add Holiday
                </Button>
              ) : null}
            </div>
          }
        />
        {addModal}
      </>
    );
  }

  const topSummary = (
    <div className="flex flex-col gap-4">
      {nextHolidayBanner ? (
        <Card className="p-4 sm:p-5 bg-brand-soft border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col gap-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-brand uppercase tracking-wide">
                <CalendarDays className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{nextHolidayBanner.countdownLabel}</span>
              </span>
              <StatusBadge tone={HOLIDAY_BADGE_TONES[nextHolidayBanner.item.type]}>
                {nextHolidayBanner.item.type}
              </StatusBadge>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-ink truncate">
              {nextHolidayBanner.item.title}
            </h2>
            <p className="text-xs sm:text-sm text-ink-secondary">
              {formatHolidayRangeLabel(nextHolidayBanner.item.startDate, nextHolidayBanner.item.endDate)} (
              {formatHolidayWeekdayRange(nextHolidayBanner.item.startDate, nextHolidayBanner.item.endDate)})
            </p>
          </div>
          <div className="shrink-0 rounded-md bg-surface border border-line px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-ink">
            <Clock className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
            <span>
              Resumes on {formatHolidayDate(nextHolidayBanner.item.resumesOn)} (
              {formatHolidayWeekdayShort(nextHolidayBanner.item.resumesOn)})
            </span>
          </div>
        </Card>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          items={[
            { key: "upcoming", label: `Upcoming (${upcoming.length})` },
            { key: "past", label: `Past (${past.length})` },
          ]}
          active={tab}
          onChange={(k) => setTab(k === "past" ? "past" : "upcoming")}
        />
      </div>
    </div>
  );

  return (
    <>
      <DataTablePage<HolidayTableRow>
        role={config.role}
        title={config.title}
        subtitle={config.subtitle}
        searchPlaceholder="Search holidays by occasion, date, or type..."
        rows={activeRows}
        columns={columns}
        filters={filters}
        enableExport={false}
        topSummary={topSummary}
        secondaryActions={[
          { label: config.secondaryLabel, href: config.secondaryHref, variant: "outline" },
          { label: "Calendar View", onClick: () => setViewMode("calendar"), variant: "secondary" },
        ]}
        primaryAction={
          config.canManage
            ? { label: "Add Holiday", onClick: () => setAddOpen(true), variant: "primary" }
            : undefined
        }
        emptyTitle={tab === "upcoming" ? "No upcoming holidays" : "No past holidays"}
        emptyDescription="Switch tabs or reset your active holiday type filter."
      />
      {addModal}
    </>
  );
}
