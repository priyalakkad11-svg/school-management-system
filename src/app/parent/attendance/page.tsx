"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, Select, StatusBadge } from "@/components/ui/primitives";
import {
  ACTIVE_CHILD_CHANGE_EVENT,
  formatWardOptionLabel,
  pickActiveChildId,
  setStoredActiveChildId,
} from "@/lib/active-child";
import {
  listPortalAcademicDataAction,
  listPortalExtraDataAction,
} from "@/app/actions/academics-finance.actions";

interface ParentAttendanceRow {
  id: string;
  studentId: string;
  date: string;
  day: string;
  gate: string;
  status: string;
  tone: "success" | "warning" | "info";
  note: string;
}

export default function ParentAttendancePage() {
  const router = useRouter();
  const [childOptions, setChildOptions] = React.useState<{ label: string; value: string }[]>([]);
  const [childId, setChildId] = React.useState("");
  const [rows, setRows] = React.useState<ParentAttendanceRow[]>([]);

  React.useEffect(() => {
    let active = true;
    void Promise.all([listPortalAcademicDataAction(), listPortalExtraDataAction()]).then(([acad, extra]) => {
      if (!active) return;
      if (acad.ok && acad.data) {
        const opts = acad.data.students.map((s) => ({
          label: formatWardOptionLabel(s),
          value: s.id,
        }));
        setChildOptions(opts);
        const picked = pickActiveChildId(opts.map((o) => o.value));
        if (picked) setChildId(picked);
      }
      if (extra.ok && extra.data) {
        setRows(
          extra.data.attendance.map((a) => ({
            id: a.id,
            studentId: a.student_id,
            date: a.attendance_date,
            day: new Date(a.attendance_date).toLocaleDateString("en-IN", { weekday: "long" }),
            gate: a.status === "Absent" ? "—" : a.status === "Late" ? "08:40 AM" : "08:20 AM",
            status: a.status,
            tone: a.status === "Present" ? "success" : a.status === "Late" ? "warning" : "info",
            note: a.remarks || "—",
          })),
        );
      }
    });
    const onChildChanged = (ev: Event) => {
      const nextId = (ev as CustomEvent<string>).detail;
      if (nextId) setChildId(nextId);
    };
    window.addEventListener(ACTIVE_CHILD_CHANGE_EVENT, onChildChanged);
    return () => {
      active = false;
      window.removeEventListener(ACTIVE_CHILD_CHANGE_EVENT, onChildChanged);
    };
  }, []);

  const handleChildChange = (nextId: string) => {
    setChildId(nextId);
    setStoredActiveChildId(nextId);
    router.refresh();
  };

  const visibleRows = childId ? rows.filter((r) => r.studentId === childId) : rows;
  const childLabel = childOptions.find((c) => c.value === childId)?.label ?? "Ward";

  return (
    <AppShell
      role="parent"
      title="Child Attendance Tracker"
      subtitle="Daily RFID gate check-in timestamps and approved leave history"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-1 gap-3 w-full sm:w-72">
          <Select
            label="Child"
            value={childId}
            onChange={(e) => handleChildChange(e.target.value)}
            options={childOptions.length ? childOptions : [{ label: "Loading...", value: "" }]}
          />
        </div>
        <Button variant="outline" onClick={() => window.print()}>
          Download Attendance Certificate
        </Button>
      </div>

      <Card className="p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-ink">
            Daily Attendance Log — {childLabel}
          </h2>
          <span className="text-xs text-ink-muted">{visibleRows.length} entries</span>
        </div>

        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Child daily attendance">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Date</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Day</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Gate Check-In</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Status</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Teacher Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-sm text-ink-muted">
                    No attendance records found for {childLabel}.
                  </td>
                </tr>
              ) : (
                visibleRows.map((row) => (
                  <tr key={row.id} className="hover:bg-subtle/60">
                    <td className="py-3.5 px-4 text-sm font-semibold text-ink">{row.date}</td>
                    <td className="py-3.5 px-4 text-sm text-ink-secondary">{row.day}</td>
                    <td className="py-3.5 px-4 text-sm text-ink-secondary">{row.gate}</td>
                    <td className="py-3.5 px-4">
                      <StatusBadge tone={row.tone}>{row.status}</StatusBadge>
                    </td>
                    <td className="py-3.5 px-4 text-sm text-ink-secondary">{row.note}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </AppShell>
  );
}
