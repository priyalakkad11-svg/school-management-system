"use client";

import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, StatusBadge } from "@/components/ui/primitives";
import { listTeacherAllocationsAndSubsAction } from "@/app/actions/students-staff.actions";

interface SlotItem {
  id: string;
  day_of_week: string;
  period_number: number;
  section_name: string;
  room_no: string;
  teacher_id: string;
  school_classes?: { name: string } | { name: string }[] | null;
  subjects?: { name: string } | { name: string }[] | null;
}

interface TeacherOption {
  id: string;
  full_name: string;
  department: string;
}

const WEEKDAYS = [
  { code: "Mon", label: "Monday" },
  { code: "Tue", label: "Tuesday" },
  { code: "Wed", label: "Wednesday" },
  { code: "Thu", label: "Thursday" },
  { code: "Fri", label: "Friday" },
];

export default function TeacherTimetablePage() {
  const [teacher, setTeacher] = React.useState<TeacherOption | null>(null);
  const [slots, setSlots] = React.useState<SlotItem[]>([]);

  React.useEffect(() => {
    let active = true;
    void listTeacherAllocationsAndSubsAction().then((res) => {
      if (!active || !res.ok || !res.data) return;
      const tList = res.data.teachers as TeacherOption[];
      setTeacher(tList[0] ?? null);
      setSlots(res.data.slots as SlotItem[]);
    });
    return () => {
      active = false;
    };
  }, []);

  const getSlot = (dayCode: string, period: number) => {
    const match = slots.find((s) => s.day_of_week === dayCode && s.period_number === period);
    if (!match) return null;
    const cls = Array.isArray(match.school_classes) ? match.school_classes[0]?.name : match.school_classes?.name;
    const sub = Array.isArray(match.subjects) ? match.subjects[0]?.name : match.subjects?.name;
    return {
      label: `${cls ?? "Class"}–${match.section_name} ${sub ?? ""}`.trim(),
      room: match.room_no || "Room 201",
    };
  };

  return (
    <AppShell
      role="teacher"
      title="My Weekly Timetable"
      subtitle={
        teacher
          ? `${teacher.full_name} (${teacher.department}) • My assigned weekly classes`
          : "My personal teaching schedule"
      }
      actions={
        <Button variant="outline" onClick={() => window.print()}>
          Download PDF Timetable
        </Button>
      }
    >
      <Card className="p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-ink">Monday – Friday Grid</h2>
          <span className="text-xs text-ink-muted">{slots.length} assigned periods</span>
        </div>

        <div className="hidden md:block overflow-x-auto" tabIndex={0} role="region" aria-label="Weekly timetable">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Day</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">P1 (08:30)</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">P2 (09:20)</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">P3 (10:25)</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">P4 (11:30)</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">P5 (12:45)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {WEEKDAYS.map((day) => (
                <tr key={day.code}>
                  <td className="py-3.5 px-4 text-sm font-bold text-ink">{day.label}</td>
                  {[1, 2, 3, 4, 5].map((p) => {
                    const info = getSlot(day.code, p);
                    return (
                      <td key={`${day.code}-${p}`} className="py-3 px-4 text-sm">
                        {info ? (
                          <div className="flex flex-col items-start gap-1">
                            <StatusBadge tone="primary">{info.label}</StatusBadge>
                            <span className="text-[11px] text-ink-muted">{info.room}</span>
                          </div>
                        ) : (
                          <span className="text-ink-secondary">Free Prep</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="md:hidden flex flex-col gap-3">
          {WEEKDAYS.map((day) => (
            <div key={day.code} className="rounded-md border border-line p-4 flex flex-col gap-2">
              <div className="text-sm font-bold text-ink">{day.label}</div>
              <div className="flex flex-wrap gap-2">
                {[1, 2, 3, 4, 5].map((p) => {
                  const info = getSlot(day.code, p);
                  return (
                    <StatusBadge key={`${day.code}-m-${p}`} tone={info ? "primary" : "neutral"}>
                      P{p}: {info ? info.label : "Free Prep"}
                    </StatusBadge>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </AppShell>
  );
}
