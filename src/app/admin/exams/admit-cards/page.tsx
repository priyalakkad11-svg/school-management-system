"use client";

import React from "react";
import { PrintView } from "@/components/templates/PrintView";
import { Select, StatusBadge } from "@/components/ui/primitives";
import { listPortalAcademicDataAction, listPortalExtraDataAction } from "@/app/actions/academics-finance.actions";

interface StudentRow {
  id: string;
  full_name: string;
  admission_no: string;
  roll_no: string;
  section_name: string;
  fee_balance_inr: number;
  school_classes?: { name: string } | { name: string }[] | null;
}

interface ScheduleRow {
  id: string;
  exam_date: string;
  start_time: string;
  end_time?: string;
  max_marks?: number;
  room_no: string;
  exams?: { name: string } | { name: string }[] | null;
  subjects?: { name: string; code?: string } | { name: string; code?: string }[] | null;
}

export default function AdminAdmitCardGeneratorPage() {
  const [students, setStudents] = React.useState<StudentRow[]>([]);
  const [schedules, setSchedules] = React.useState<ScheduleRow[]>([]);
  const [selectedId, setSelectedId] = React.useState("");

  React.useEffect(() => {
    let active = true;
    void Promise.all([listPortalAcademicDataAction(), listPortalExtraDataAction()]).then(([acad, extra]) => {
      if (!active) return;
      if (acad.ok && acad.data) {
        const list = acad.data.students as StudentRow[];
        setStudents(list);
        if (list[0]) setSelectedId(list[0].id);
      }
      if (extra.ok && extra.data) {
        setSchedules(extra.data.schedules as ScheduleRow[]);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const student = students.find((s) => s.id === selectedId) ?? students[0];
  const className = student?.school_classes
    ? Array.isArray(student.school_classes)
      ? student.school_classes[0]?.name
      : student.school_classes.name
    : "Class 10";
  const firstExam = schedules[0]?.exams;
  const examHeading = firstExam
    ? (Array.isArray(firstExam) ? firstExam[0]?.name : firstExam.name) || "EXAMINATION ADMIT CARD"
    : "EXAMINATION ADMIT CARD";

  return (
    <PrintView
      role="admin"
      title="Examination Admit Card Generator"
      subtitle="Hall Ticket with Seat Number, Exam Dates, and Principal Authorization"
      documentHeading={`${examHeading.toUpperCase()} — HALL TICKET`}
      backHref="/admin/exams"
    >
      {students.length > 0 ? (
        <div className="print:hidden w-full sm:w-72">
          <Select
            label="Select Student"
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            options={students.map((s) => ({
              label: `${s.full_name} (${s.admission_no})`,
              value: s.id,
            }))}
          />
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4 text-sm">
        <div>
          <div className="font-bold text-base text-ink">{student?.full_name ?? "Loading student..."}</div>
          <div className="text-ink-secondary">
            Admission ID: {student?.admission_no ?? "—"} • {className}–{student?.section_name ?? "A"} • Roll #
            {student?.roll_no ?? "—"}
          </div>
        </div>
        <StatusBadge tone={Number(student?.fee_balance_inr ?? 0) <= 0 ? "success" : "warning"}>
          {Number(student?.fee_balance_inr ?? 0) <= 0
            ? "Fee Dues Cleared • Eligible"
            : `Fee Balance ₹${Number(student?.fee_balance_inr ?? 0)}`}
        </StatusBadge>
      </div>

      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Admit card exam dates">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-subtle border-b border-line">
              <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Exam Date</th>
              <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Subject</th>
              <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Window</th>
              <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Hall &amp; Seat</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {schedules.map((p) => {
              const sub = Array.isArray(p.subjects) ? p.subjects[0] : p.subjects;
              return (
                <tr key={p.id}>
                  <td className="py-2.5 px-3 text-sm font-semibold text-ink">{p.exam_date}</td>
                  <td className="py-2.5 px-3 text-sm text-ink">
                    {sub?.name ?? "Subject"} {sub?.code ? `(${sub.code})` : ""}
                  </td>
                  <td className="py-2.5 px-3 text-sm text-ink-secondary">
                    {p.end_time
                      ? `${p.start_time.slice(0, 5)} – ${p.end_time.slice(0, 5)}`
                      : `${p.start_time.slice(0, 5)} (${p.max_marks ?? 100}m)`}
                  </td>
                  <td className="py-2.5 px-3 text-sm text-ink-secondary">
                    {p.room_no || "Main Hall"} • Roll #{student?.roll_no ?? "01"}
                  </td>
                </tr>
              );
            })}
            {schedules.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-4 px-3 text-sm text-ink-muted">
                  No exam dates scheduled yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </PrintView>
  );
}
