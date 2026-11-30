"use client";

import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Card, Select, StatusBadge } from "@/components/ui/primitives";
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

export default function AdminTeacherTimetablePage() {
  const [teachers, setTeachers] = React.useState<TeacherOption[]>([]);
  const [slots, setSlots] = React.useState<SlotItem[]>([]);
  const [teacherId, setTeacherId] = React.useState("");

  React.useEffect(() => {
    let active = true;
    void listTeacherAllocationsAndSubsAction().then((res) => {
      if (!active || !res.ok || !res.data) return;
      const tList = res.data.teachers as TeacherOption[];
      setTeachers(tList);
      setSlots(res.data.slots as SlotItem[]);
      if (tList[0]) setTeacherId(tList[0].id);
    });
    return () => {
      active = false;
    };
  }, []);

  const teacher = teachers.find((t) => t.id === teacherId) ?? teachers[0];
  const teacherSlots = slots.filter((s) => !teacherId || s.teacher_id === teacherId);

  const getSlot = (dayCode: string, period: number) => {
    const match = teacherSlots.find((s) => s.day_of_week === dayCode && s.period_number === period);
    if (!match) return null;
    const cls = Array.isArray(match.school_classes) ? match.school_classes[0]?.name : match.school_classes?.name;
    const sub = Array.isArray(match.subjects) ? match.subjects[0]?.name : match.subjects?.name;
    return {
      text: `${cls ?? "Class"}–${match.section_name} • ${sub ?? ""}`,
      room: match.room_no || "Room 201",
    };
  };

  return (
    <AppShell
      role="admin"
      title="Faculty Timetable & Period Load"
      subtitle="Verify balanced weekly teaching hours across all faculty members"
    >
      <div className="w-full sm:w-80">
        <Select
          label="Faculty Member"
          value={teacherId}
          onChange={(e) => setTeacherId(e.target.value)}
          options={teachers.map((t) => ({ label: `${t.full_name} (${t.department})`, value: t.id }))}
        />
      </div>

      <Card className="p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-ink">
            {teacher?.full_name ?? "Faculty"} • {teacherSlots.length} Assigned Periods / Week
          </h2>
          <StatusBadge tone="primary">{teacher?.department ?? "Faculty"}</StatusBadge>
        </div>

        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Faculty period load grid">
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
                  <td className="py-3 px-4 text-sm font-bold text-ink">{day.label}</td>
                  {[1, 2, 3, 4, 5].map((p) => {
                    const info = getSlot(day.code, p);
                    return (
                      <td key={`${day.code}-${p}`} className="py-3 px-4 text-sm">
                        {info ? (
                          <div className="flex flex-col items-start gap-0.5">
                            <StatusBadge tone="primary">{info.text}</StatusBadge>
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
      </Card>
    </AppShell>
  );
}
