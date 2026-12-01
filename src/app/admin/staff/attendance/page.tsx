"use client";

import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, Input, StatusBadge } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/overlays";
import {
  listStaffAttendanceAction,
  saveStaffAttendanceAction,
} from "@/app/actions/students-staff.actions";

type StaffAttStatus = "Present" | "Absent" | "Late" | "On Leave";

interface StaffAttendanceRow {
  staffId: string;
  empCode: string;
  fullName: string;
  category: string;
  department: string;
  designation: string;
  status: StaffAttStatus;
  checkInTime: string;
}

const STATUS_CYCLE: StaffAttStatus[] = ["Present", "Late", "On Leave", "Absent"];

export default function StaffAttendancePage() {
  const { showToast } = useToast();
  const [date, setDate] = React.useState(() =>
    new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10),
  );
  const [rows, setRows] = React.useState<StaffAttendanceRow[]>([]);
  const [saving, setSaving] = React.useState(false);

  const loadRegister = React.useCallback(async (targetDate: string) => {
    const res = await listStaffAttendanceAction(targetDate);
    if (!res.ok || !res.data) return;
    setRows(res.data.rows);
  }, []);

  React.useEffect(() => {
    let active = true;
    void listStaffAttendanceAction(date).then((res) => {
      if (!active || !res.ok || !res.data) return;
      setRows(res.data.rows);
    });
    return () => {
      active = false;
    };
  }, [date]);

  const cycleStatus = (staffId: string) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.staffId !== staffId) return row;
        const nextStatus =
          STATUS_CYCLE[(STATUS_CYCLE.indexOf(row.status) + 1) % STATUS_CYCLE.length];
        return { ...row, status: nextStatus };
      }),
    );
  };

  const handleSave = async () => {
    if (rows.length === 0) return;
    setSaving(true);
    const res = await saveStaffAttendanceAction({
      attendanceDate: date,
      entries: rows.map((r) => ({
        staffId: r.staffId,
        status: r.status,
      })),
    });
    setSaving(false);
    if (!res.ok || !res.data) {
      showToast(res.error ?? "Unable to save staff attendance.", "warning");
      return;
    }
    showToast(`Saved attendance register for ${res.data.saved} staff member(s).`, "success");
    await loadRegister(date);
  };

  return (
    <AppShell
      role="admin"
      title="Faculty & Staff Attendance"
      subtitle="Daily check-in register synced with Supabase staff attendance"
      actions={
        <Button
          variant="primary"
          disabled={saving || rows.length === 0}
          onClick={() => void handleSave()}
        >
          {saving ? "Saving..." : "Save Register"}
        </Button>
      }
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="w-full sm:w-56">
          <Input
            label="Attendance Date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
      </div>

      <Card className="p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-ink">Staff Check-In Register</h2>
          <span className="text-xs text-ink-muted">{rows.length} member(s)</span>
        </div>

        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Staff attendance register">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Emp ID</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Staff Name</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Department</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Check-In</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Status</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary text-right">
                  Toggle
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-sm text-ink-muted">
                    No staff attendance records available.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.staffId} className="hover:bg-subtle/60">
                    <td className="py-3 px-4 text-sm font-semibold text-brand">{r.empCode}</td>
                    <td className="py-3 px-4">
                      <div className="text-sm font-semibold text-ink">{r.fullName}</div>
                      <div className="text-xs text-ink-muted">{r.designation}</div>
                    </td>
                    <td className="py-3 px-4 text-sm text-ink-secondary">{r.department}</td>
                    <td className="py-3 px-4 text-sm text-ink-secondary">{r.checkInTime}</td>
                    <td className="py-3 px-4">
                      <StatusBadge
                        tone={
                          r.status === "Present"
                            ? "success"
                            : r.status === "Late"
                              ? "warning"
                              : r.status === "Absent"
                                ? "danger"
                                : "info"
                        }
                      >
                        {r.status}
                      </StatusBadge>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Button size="sm" variant="outline" onClick={() => cycleStatus(r.staffId)}>
                        Cycle Status
                      </Button>
                    </td>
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
