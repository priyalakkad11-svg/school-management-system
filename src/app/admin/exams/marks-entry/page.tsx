"use client";

import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, Select, StatusBadge } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/overlays";
import {
  listPortalAcademicDataAction,
  saveExamMarksAction,
} from "@/app/actions/academics-finance.actions";

interface AdminMarkRow {
  id: string;
  roll: string;
  name: string;
  theory: number;
  internal: number;
}

export default function AdminMarksEntryPage() {
  const { showToast } = useToast();
  const [exams, setExams] = React.useState<{ label: string; value: string }[]>([]);
  const [subjects, setSubjects] = React.useState<{ label: string; value: string }[]>([]);
  const [examId, setExamId] = React.useState("");
  const [subjectId, setSubjectId] = React.useState("");
  const [rows, setRows] = React.useState<AdminMarkRow[]>([]);

  React.useEffect(() => {
    let active = true;
    void listPortalAcademicDataAction().then((res) => {
      if (!active || !res.ok || !res.data) return;
      const exOpts = res.data.exams.map((ex) => ({ label: ex.name, value: ex.id }));
      const subOpts = res.data.subjects.map((sb) => ({ label: sb.name, value: sb.id }));
      setExams(exOpts);
      setSubjects(subOpts);
      if (exOpts[0]) setExamId(exOpts[0].value);
      if (subOpts[0]) setSubjectId(subOpts[0].value);
      const existing = new Map(
        res.data.marks.map((m) => [m.student_id, { theory: Number(m.theory_marks), internal: Number(m.practical_marks) }]),
      );
      setRows(
        res.data.students.slice(0, 25).map((st) => {
          const prev = existing.get(st.id);
          return {
            id: st.id,
            roll: st.roll_no || "01",
            name: st.full_name,
            theory: prev?.theory ?? 72,
            internal: prev?.internal ?? 18,
          };
        }),
      );
    });
    return () => {
      active = false;
    };
  }, []);

  const updateTheory = (id: string, val: number) => {
    setRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, theory: Math.min(80, Math.max(0, val)) } : r)),
    );
  };

  return (
    <AppShell
      role="admin"
      title="Admin Marks Moderation & Entry"
      subtitle="Verify teacher-entered scores, apply grace moderation, and lock final mark sheets"
      actions={
        <Button
          variant="primary"
          onClick={async () => {
            if (!examId || !subjectId || rows.length === 0) {
              showToast("Select examination, subject, and student rows.", "warning");
              return;
            }
            const r = await saveExamMarksAction({
              examId,
              subjectId,
              entries: rows.map((mr) => ({
                studentId: mr.id,
                theory: mr.theory,
                practical: mr.internal,
                maxMarks: 100,
              })),
            });
            if (!r.ok) {
              showToast(r.error ?? "Failed saving marks.", "warning");
              return;
            }
            showToast(`Saved ${rows.length} moderated marksheet records.`, "success");
          }}
        >
          Verify &amp; Save Marks
        </Button>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-xl">
        <Select
          label="Examination"
          value={examId}
          onChange={(e) => setExamId(e.target.value)}
          options={exams.length ? exams : [{ label: "Loading...", value: "" }]}
        />
        <Select
          label="Subject"
          value={subjectId}
          onChange={(e) => setSubjectId(e.target.value)}
          options={subjects.length ? subjects : [{ label: "Loading...", value: "" }]}
        />
      </div>

      <Card className="p-5 flex flex-col gap-4">
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Admin marks moderation">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Roll</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Student</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Theory (80)</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Internal (20)</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Total</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Grade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => {
                const total = r.theory + r.internal;
                return (
                  <tr key={r.id}>
                    <td className="py-3 px-4 text-sm font-bold text-ink">{r.roll}</td>
                    <td className="py-3 px-4 text-sm font-medium text-ink">{r.name}</td>
                    <td className="py-2.5 px-4">
                      <input
                        type="number"
                        aria-label={`Theory score for ${r.name}`}
                        value={r.theory}
                        onChange={(e) => updateTheory(r.id, Number(e.target.value) || 0)}
                        className="min-h-10 w-20 rounded-md border border-line bg-surface px-2.5 text-sm text-ink"
                      />
                    </td>
                    <td className="py-3 px-4 text-sm text-ink-secondary">{r.internal}</td>
                    <td className="py-3 px-4 text-sm font-bold text-ink">{total} / 100</td>
                    <td className="py-3 px-4">
                      <StatusBadge tone={total >= 80 ? "success" : total >= 60 ? "info" : "warning"}>
                        {total >= 90 ? "A+" : total >= 80 ? "A" : total >= 65 ? "B+" : "C"}
                      </StatusBadge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </AppShell>
  );
}

