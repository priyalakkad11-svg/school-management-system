"use client";

import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Card, Select } from "@/components/ui/primitives";
import { listTeacherAllocationsAndSubsAction } from "@/app/actions/students-staff.actions";

interface SlotItem {
  id: string;
  class_id: string;
  day_of_week: string;
  period_number: number;
  room_no: string;
  school_classes?: { name: string } | { name: string }[] | null;
  subjects?: { name: string } | { name: string }[] | null;
  staff_members?: { full_name: string } | { full_name: string }[] | null;
}

const WEEKDAYS = [
  { code: "Mon", label: "Monday" },
  { code: "Tue", label: "Tuesday" },
  { code: "Wed", label: "Wednesday" },
  { code: "Thu", label: "Thursday" },
  { code: "Fri", label: "Friday" },
];

export default function StudentTimetablePage() {
  const [classes, setClasses] = React.useState<{ id: string; name: string }[]>([]);
  const [classId, setClassId] = React.useState("");
  const [slots, setSlots] = React.useState<SlotItem[]>([]);

  React.useEffect(() => {
    let active = true;
    void listTeacherAllocationsAndSubsAction().then((res) => {
      if (!active || !res.ok || !res.data) return;
      const clsList = res.data.classes as { id: string; name: string }[];
      setClasses(clsList);
      setSlots(res.data.slots as SlotItem[]);
      const c10 = clsList.find((c) => c.name.includes("Class 10")) ?? clsList[0];
      if (c10) setClassId(c10.id);
    });
    return () => {
      active = false;
    };
  }, []);

  const scopedSlots = slots.filter((s) => !classId || s.class_id === classId);
  const activeClass = classes.find((c) => c.id === classId);

  const periodInfo = (dayCode: string, period: number) => {
    const match = scopedSlots.find((s) => s.day_of_week === dayCode && s.period_number === period);
    if (!match) return null;
    const sub = (Array.isArray(match.subjects) ? match.subjects[0]?.name : match.subjects?.name) ?? "Subject";
    const teacher = Array.isArray(match.staff_members)
      ? match.staff_members[0]?.full_name
      : match.staff_members?.full_name;
    return {
      sub,
      meta: `${teacher ? `${teacher} • ` : ""}${match.room_no || "Room 201"}`,
    };
  };

  return (
    <AppShell
      role="student"
      title="Weekly Class Timetable"
      subtitle={`Live Monday–Friday schedule${activeClass ? ` • ${activeClass.name}` : ""}`}
    >
      {classes.length > 0 ? (
        <div className="w-full sm:w-64">
          <Select
            label="Standard / Class"
            value={classId}
            onChange={(e) => setClassId(e.target.value)}
            options={classes.map((c) => ({ label: c.name, value: c.id }))}
          />
        </div>
      ) : null}

      <Card className="p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-ink">
            {activeClass ? `${activeClass.name} Weekly Schedule` : "Monday – Friday Weekly Schedule"}
          </h2>
          <span className="text-xs text-ink-muted">{scopedSlots.length} live periods</span>
        </div>

        <div className="hidden md:block overflow-x-auto" tabIndex={0} role="region" aria-label="Weekly class timetable">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Day</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">08:30–09:15</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">09:20–10:05</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">10:25–11:10</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">11:30–12:15</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">12:45–01:30</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {WEEKDAYS.map((day) => (
                <tr key={day.code} className="hover:bg-subtle/60">
                  <td className="py-3.5 px-4 text-sm font-bold text-ink">{day.label}</td>
                  {[1, 2, 3, 4, 5].map((p) => {
                    const info = periodInfo(day.code, p);
                    return (
                      <td key={`${day.code}-${p}`} className="py-3 px-4 text-sm">
                        {info ? (
                          <div>
                            <div className="font-semibold text-ink">{info.sub}</div>
                            <div className="text-[11px] text-ink-muted">{info.meta}</div>
                          </div>
                        ) : (
                          <span className="text-ink-muted">Club / Library</span>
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
            <div key={day.code} className="rounded-md border border-line p-4 flex flex-col gap-1.5">
              <div className="text-sm font-bold text-ink">{day.label}</div>
              <p className="text-xs text-ink-secondary">
                {[1, 2, 3, 4, 5]
                  .map((p) => periodInfo(day.code, p)?.sub ?? "Club / Library")
                  .join(" • ")}
              </p>
            </div>
          ))}
        </div>
      </Card>
    </AppShell>
  );
}
