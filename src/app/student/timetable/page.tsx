"use client";

import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Card } from "@/components/ui/primitives";
import { listTeacherAllocationsAndSubsAction } from "@/app/actions/students-staff.actions";

interface SlotItem {
  id: string;
  day_of_week: string;
  period_number: number;
  subjects?: { name: string } | { name: string }[] | null;
}

const WEEKDAYS = [
  { code: "Mon", label: "Monday" },
  { code: "Tue", label: "Tuesday" },
  { code: "Wed", label: "Wednesday" },
  { code: "Thu", label: "Thursday" },
  { code: "Fri", label: "Friday" },
];

export default function StudentTimetablePage() {
  const [slots, setSlots] = React.useState<SlotItem[]>([]);

  React.useEffect(() => {
    let active = true;
    void listTeacherAllocationsAndSubsAction().then((res) => {
      if (active && res.ok && res.data) {
        setSlots(res.data.slots as SlotItem[]);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const periodSubject = (dayCode: string, period: number) => {
    const match = slots.find((s) => s.day_of_week === dayCode && s.period_number === period);
    if (!match) return "Self Study / Club";
    return (Array.isArray(match.subjects) ? match.subjects[0]?.name : match.subjects?.name) ?? "Subject";
  };

  return (
    <AppShell
      role="student"
      title="Weekly Class Timetable"
      subtitle="Live school timetable slots published by Administration"
    >
      <Card className="p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-ink">Monday – Friday Weekly Schedule</h2>
          <span className="text-xs text-ink-muted">{slots.length} live slots</span>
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
                  {[1, 2, 3, 4, 5].map((p) => (
                    <td key={`${day.code}-${p}`} className="py-3.5 px-4 text-sm text-ink-secondary">
                      {periodSubject(day.code, p)}
                    </td>
                  ))}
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
                {[1, 2, 3, 4, 5].map((p) => periodSubject(day.code, p)).join(" • ")}
              </p>
            </div>
          ))}
        </div>
      </Card>
    </AppShell>
  );
}
