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
import { listPortalAcademicDataAction } from "@/app/actions/academics-finance.actions";

interface ResultMarkRow {
  id: string;
  studentId: string;
  examId: string;
  subject: string;
  score: string;
  grade: string;
  status: string;
}

export default function ParentResultsPage() {
  const router = useRouter();
  const [childOptions, setChildOptions] = React.useState<{ label: string; value: string }[]>([]);
  const [examOptions, setExamOptions] = React.useState<{ label: string; value: string }[]>([]);
  const [childId, setChildId] = React.useState("");
  const [examId, setExamId] = React.useState("");
  const [rows, setRows] = React.useState<ResultMarkRow[]>([]);

  React.useEffect(() => {
    let active = true;
    void listPortalAcademicDataAction().then((res) => {
      if (!active || !res.ok || !res.data) return;
      const cOpts = res.data.students.map((s) => ({
        label: formatWardOptionLabel(s),
        value: s.id,
      }));
      const eOpts = res.data.exams.map((ex) => ({ label: ex.name, value: ex.id }));
      setChildOptions(cOpts);
      setExamOptions(eOpts);
      const picked = pickActiveChildId(cOpts.map((c) => c.value));
      if (picked) setChildId(picked);
      if (eOpts[0]) setExamId(eOpts[0].value);
      setRows(
        res.data.marks.map((m) => {
          const sub = Array.isArray(m.subjects) ? m.subjects[0] : m.subjects;
          const total = Number(m.theory_marks) + Number(m.practical_marks);
          return {
            id: m.id,
            studentId: m.student_id,
            examId: m.exam_id,
            subject: sub?.name ?? "Subject",
            score: `${total} / ${m.max_marks}`,
            grade: m.grade,
            status: m.is_locked ? "Verified" : "Provisional",
          };
        }),
      );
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

  const visible = rows.filter(
    (r) => (!childId || r.studentId === childId) && (!examId || r.examId === examId),
  );
  const childLabel = childOptions.find((c) => c.value === childId)?.label ?? "Student";

  return (
    <AppShell
      role="parent"
      title="Child Exam Results & Analytics"
      subtitle="Subject-wise marks compared with section averages and faculty feedback"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full sm:w-auto">
          <Select
            label="Child"
            value={childId}
            onChange={(e) => handleChildChange(e.target.value)}
            options={childOptions.length ? childOptions : [{ label: "Loading...", value: "" }]}
          />
          <Select
            label="Examination"
            value={examId}
            onChange={(e) => setExamId(e.target.value)}
            options={examOptions.length ? examOptions : [{ label: "All Exams", value: "" }]}
          />
        </div>
        <Button variant="primary" onClick={() => window.print()}>
          Download Report Card PDF
        </Button>
      </div>

      <Card className="p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-ink">
            Subject-wise Marks — {childLabel}
          </h2>
          <span className="text-xs text-ink-muted">{visible.length} entries</span>
        </div>

        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Subject-wise exam marks">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Subject</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Obtained</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Grade</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Verification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-sm text-ink-muted">
                    No exam marks recorded yet for {childLabel}.
                  </td>
                </tr>
              ) : (
                visible.map((r) => (
                  <tr key={r.id} className="hover:bg-subtle/60">
                    <td className="py-3.5 px-4 text-sm font-semibold text-ink">{r.subject}</td>
                    <td className="py-3.5 px-4 text-sm font-medium text-ink">{r.score}</td>
                    <td className="py-3.5 px-4">
                      <StatusBadge tone="success">{r.grade}</StatusBadge>
                    </td>
                    <td className="py-3.5 px-4 text-sm text-ink-secondary">{r.status}</td>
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
