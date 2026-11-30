"use client";

import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Card, StatusBadge } from "@/components/ui/primitives";
import { listPortalExtraDataAction } from "@/app/actions/academics-finance.actions";

interface AttendanceRow {
  id: string;
  attendance_date: string;
  status: string;
  remarks: string;
  students?: { full_name: string; admission_no: string } | { full_name: string; admission_no: string }[] | null;
}

export default function StudentAttendancePage() {
  const [rows, setRows] = React.useState<AttendanceRow[]>([]);

  React.useEffect(() => {
    let active = true;
    void listPortalExtraDataAction().then((res) => {
      if (active && res.ok && res.data) {
        setRows(res.data.attendance as AttendanceRow[]);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const present = rows.filter((r) => r.status === "Present").length;
  const absent = rows.filter((r) => r.status === "Absent").length;
  const late = rows.filter((r) => r.status === "Late").length;
  const pct = rows.length > 0 ? (((present + late) / rows.length) * 100).toFixed(1) : "0.0";

  return (
    <AppShell
      role="student"
      title="My Attendance Record"
      subtitle="Live daily attendance register synced from homeroom roll call"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5">
          <div className="text-xs text-ink-secondary">Attendance Rate</div>
          <div className="text-2xl font-bold text-ink pt-1">{pct}%</div>
          <div className="text-xs text-success pt-0.5">{rows.length} logged records</div>
        </Card>
        <Card className="p-5">
          <div className="text-xs text-ink-secondary">Present</div>
          <div className="text-2xl font-bold text-ink pt-1">{present}</div>
        </Card>
        <Card className="p-5">
          <div className="text-xs text-ink-secondary">Absent</div>
          <div className="text-2xl font-bold text-ink pt-1">{absent}</div>
        </Card>
        <Card className="p-5">
          <div className="text-xs text-ink-secondary">Late Arrivals</div>
          <div className="text-2xl font-bold text-ink pt-1">{late}</div>
        </Card>
      </div>

      <Card className="p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-ink">Daily Attendance Log</h2>
          <span className="text-xs text-ink-muted">{rows.length} entries</span>
        </div>

        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Student attendance log">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Date</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Student</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Remarks</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => {
                const stu = Array.isArray(r.students) ? r.students[0] : r.students;
                const tone =
                  r.status === "Present"
                    ? ("success" as const)
                    : r.status === "Absent"
                      ? ("danger" as const)
                      : ("warning" as const);
                return (
                  <tr key={r.id}>
                    <td className="py-3 px-4 text-sm font-semibold text-ink">{r.attendance_date}</td>
                    <td className="py-3 px-4 text-sm text-ink-secondary">{stu?.full_name ?? "Student"}</td>
                    <td className="py-3 px-4 text-sm text-ink-secondary">{r.remarks || "—"}</td>
                    <td className="py-3 px-4">
                      <StatusBadge tone={tone}>{r.status}</StatusBadge>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 px-4 text-sm text-ink-muted">
                    No attendance records marked yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>
    </AppShell>
  );
}
