"use client";

import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, Select, StatusBadge } from "@/components/ui/primitives";
import { listPortalAcademicDataAction } from "@/app/actions/academics-finance.actions";

interface ExamRow {
  id: string;
  name: string;
}

interface MarkRow {
  id: string;
  exam_id: string;
  theory_marks: number;
  practical_marks: number;
  max_marks: number;
  grade: string;
  exams?: { name: string } | { name: string }[] | null;
  subjects?: { name: string } | { name: string }[] | null;
}

export default function StudentResultsPage() {
  const [studentName, setStudentName] = React.useState("Student");
  const [exams, setExams] = React.useState<ExamRow[]>([]);
  const [marks, setMarks] = React.useState<MarkRow[]>([]);
  const [selectedExam, setSelectedExam] = React.useState("ALL");

  React.useEffect(() => {
    let active = true;
    void listPortalAcademicDataAction().then((res) => {
      if (!active || !res.ok || !res.data) return;
      const firstStu = res.data.students[0];
      if (firstStu) setStudentName(firstStu.full_name);
      setExams(res.data.exams as ExamRow[]);
      setMarks(res.data.marks as MarkRow[]);
    });
    return () => {
      active = false;
    };
  }, []);

  const filtered = marks.filter((m) => selectedExam === "ALL" || m.exam_id === selectedExam);
  const totalObtained = filtered.reduce(
    (sum, m) => sum + Number(m.theory_marks) + Number(m.practical_marks),
    0,
  );
  const totalMax = filtered.reduce((sum, m) => sum + Number(m.max_marks || 100), 0);
  const pct = totalMax > 0 ? ((totalObtained / totalMax) * 100).toFixed(1) : "0.0";

  return (
    <AppShell
      role="student"
      title="Academic Results & Report Card"
      subtitle={`Live marks & transcripts for ${studentName}`}
      actions={
        <Button variant="primary" onClick={() => window.print()}>
          Print / Download Report Card
        </Button>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-5">
          <div className="text-xs text-ink-secondary">Overall Score</div>
          <div className="text-2xl font-bold text-ink pt-1">{pct}%</div>
          <div className="text-xs text-success pt-0.5">{filtered.length} graded papers</div>
        </Card>
        <Card className="p-5">
          <div className="text-xs text-ink-secondary">Total Marks</div>
          <div className="text-2xl font-bold text-ink pt-1">
            {totalObtained} / {totalMax}
          </div>
          <div className="text-xs text-ink-muted pt-0.5">Live examination register</div>
        </Card>
        <Card className="p-5 flex flex-col justify-center">
          <Select
            label="Filter Examination"
            value={selectedExam}
            onChange={(e) => setSelectedExam(e.target.value)}
            options={[
              { label: "All Examinations", value: "ALL" },
              ...exams.map((e) => ({ label: e.name, value: e.id })),
            ]}
          />
        </Card>
      </div>

      <Card className="p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-ink">Official Marks Breakdown</h2>
          <span className="text-xs text-ink-muted">{filtered.length} entries</span>
        </div>

        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Student marks table">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Examination</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Subject</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Theory</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Internal</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Total</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Grade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.map((m) => {
                const subName = Array.isArray(m.subjects) ? m.subjects[0]?.name : m.subjects?.name;
                const exName = Array.isArray(m.exams) ? m.exams[0]?.name : m.exams?.name;
                const tot = Number(m.theory_marks) + Number(m.practical_marks);
                return (
                  <tr key={m.id}>
                    <td className="py-3 px-4 text-sm text-ink-secondary">{exName ?? "Exam"}</td>
                    <td className="py-3 px-4 text-sm font-semibold text-ink">{subName ?? "Subject"}</td>
                    <td className="py-3 px-4 text-sm text-ink-secondary">{m.theory_marks}</td>
                    <td className="py-3 px-4 text-sm text-ink-secondary">{m.practical_marks}</td>
                    <td className="py-3 px-4 text-sm font-bold text-ink">
                      {tot} / {m.max_marks}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge tone={m.grade === "E" ? "danger" : "success"}>{m.grade}</StatusBadge>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 px-4 text-sm text-ink-muted">
                    No marks published yet for the selected examination.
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
