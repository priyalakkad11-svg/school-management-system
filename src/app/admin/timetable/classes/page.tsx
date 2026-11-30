"use client";

import React from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, Select, StatusBadge } from "@/components/ui/primitives";
import { listTeacherAllocationsAndSubsAction } from "@/app/actions/students-staff.actions";

interface SlotItem {
  id: string;
  day_of_week: string;
  period_number: number;
  section_name: string;
  room_no: string;
  school_classes?: { name: string } | { name: string }[] | null;
  subjects?: { name: string } | { name: string }[] | null;
  staff_members?: { full_name: string } | { full_name: string }[] | null;
}

const WEEKDAYS: { code: string; label: string }[] = [
  { code: "Mon", label: "Monday" },
  { code: "Tue", label: "Tuesday" },
  { code: "Wed", label: "Wednesday" },
  { code: "Thu", label: "Thursday" },
  { code: "Fri", label: "Friday" },
];

export default function AdminClassTimetableViewPage() {
  const [classes, setClasses] = React.useState<{ id: string; name: string }[]>([]);
  const [slots, setSlots] = React.useState<SlotItem[]>([]);
  const [selectedClass, setSelectedClass] = React.useState("All");

  React.useEffect(() => {
    let active = true;
    void listTeacherAllocationsAndSubsAction().then((res) => {
      if (!active || !res.ok || !res.data) return;
      const clsList = res.data.classes as { id: string; name: string }[];
      setClasses(clsList);
      setSlots(res.data.slots as SlotItem[]);
      const defaultCls = clsList.find((c) => c.name.includes("Class 10")) ?? clsList[0];
      if (defaultCls) setSelectedClass(defaultCls.name);
    });
    return () => {
      active = false;
    };
  }, []);

  const filteredSlots = slots.filter((s) => {
    if (selectedClass === "All") return true;
    const clsName = Array.isArray(s.school_classes) ? s.school_classes[0]?.name : s.school_classes?.name;
    return clsName === selectedClass;
  });

  const cellText = (dayCode: string, period: number) => {
    const match = filteredSlots.find((s) => s.day_of_week === dayCode && s.period_number === period);
    if (!match) return "Free / Activity";
    const sub = Array.isArray(match.subjects) ? match.subjects[0]?.name : match.subjects?.name;
    const t = Array.isArray(match.staff_members) ? match.staff_members[0]?.full_name : match.staff_members?.full_name;
    return `${sub ?? "Class"}${t ? ` (${t.split(" ").slice(-1)[0]})` : ""}`;
  };

  return (
    <AppShell
      role="admin"
      title="Class Timetable Master View"
      subtitle="Inspect conflict-free weekly period grids from live school schedules"
      actions={
        <div className="flex flex-wrap gap-2.5">
          <Link href="/admin/timetable/builder">
            <Button variant="primary">Edit Timetable</Button>
          </Link>
          <Button variant="outline" onClick={() => window.print()}>
            Print Grid
          </Button>
        </div>
      }
    >
      <div className="w-full sm:w-64">
        <Select
          label="Section Filter"
          value={selectedClass}
          onChange={(e) => setSelectedClass(e.target.value)}
          options={[
            { label: "All Active Classes", value: "All" },
            ...classes.map((c) => ({ label: c.name, value: c.name })),
          ]}
        />
      </div>

      <Card className="p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-ink">
            {selectedClass === "All" ? "Master Weekly Timetable" : `${selectedClass} Weekly Timetable`}
          </h2>
          <StatusBadge tone="success">{filteredSlots.length} Live Slots</StatusBadge>
        </div>

        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Admin class timetable">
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
                <tr key={day.code} className="hover:bg-subtle/60">
                  <td className="py-3.5 px-4 text-sm font-bold text-ink">{day.label}</td>
                  {[1, 2, 3, 4, 5].map((p) => (
                    <td key={`${day.code}-${p}`} className="py-3.5 px-4 text-sm text-ink-secondary">
                      {cellText(day.code, p)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </AppShell>
  );
}
