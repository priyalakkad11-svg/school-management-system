"use client";

import React from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, Select, StatusBadge } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/overlays";
import { AddSubjectModal } from "@/components/exams/AddSubjectModal";
import {
  listPortalAcademicDataAction,
  saveExamMarksAction,
} from "@/app/actions/academics-finance.actions";

interface ClassItem {
  id: string;
  name: string;
  grade_order?: number | null;
}

interface ClassMappingItem {
  class_id: string;
  subject_id: string;
  mapped: boolean;
}

interface ExamItem {
  id: string;
  name: string;
  status: string;
}

interface SubjectItem {
  id: string;
  name: string;
  code?: string;
  max_theory?: number;
  max_practical?: number;
}

interface StudentItem {
  id: string;
  class_id: string | null;
  roll_no: string;
  full_name: string;
}

interface SavedMarkItem {
  exam_id: string;
  subject_id: string;
  student_id: string;
  theory_marks: number;
  practical_marks: number;
}

interface MarkRow {
  id: string;
  rollNo: string;
  name: string;
  theory: number;
  internal: number;
  saved: boolean;
}

function computeGrade(
  total: number,
  maxTotal: number,
): { grade: string; tone: "success" | "info" | "warning" } {
  const pct = maxTotal > 0 ? (total / maxTotal) * 100 : 0;
  if (pct >= 90) return { grade: "A1", tone: "success" };
  if (pct >= 80) return { grade: "A2", tone: "success" };
  if (pct >= 65) return { grade: "B1", tone: "info" };
  return { grade: "C1", tone: "warning" };
}

export function MarksEntryWorkbench({ role }: { role: "teacher" | "admin" }) {
  const { showToast } = useToast();
  const [classes, setClasses] = React.useState<ClassItem[]>([]);
  const [classMappings, setClassMappings] = React.useState<ClassMappingItem[]>([]);
  const [exams, setExams] = React.useState<ExamItem[]>([]);
  const [subjects, setSubjects] = React.useState<SubjectItem[]>([]);
  const [students, setStudents] = React.useState<StudentItem[]>([]);
  const [savedMarks, setSavedMarks] = React.useState<SavedMarkItem[]>([]);

  const [classId, setClassId] = React.useState("");
  const [examId, setExamId] = React.useState("");
  const [subjectId, setSubjectId] = React.useState("");
  const [drafts, setDrafts] = React.useState<Record<string, { theory?: number; internal?: number }>>({});
  const [saving, setSaving] = React.useState(false);
  const [subjectModalOpen, setSubjectModalOpen] = React.useState(false);

  const applyPayload = React.useCallback(
    (
      data: {
        classes: unknown[];
        classMappings?: unknown[];
        exams: unknown[];
        subjects: unknown[];
        students: unknown[];
        marks: unknown[];
      },
      preferredSubId?: string,
    ) => {
      const clsList = data.classes as ClassItem[];
      const mapList = (data.classMappings ?? []) as ClassMappingItem[];
      const exList = data.exams as ExamItem[];
      const subList = data.subjects as SubjectItem[];
      const stuList = data.students as StudentItem[];

      setClasses(clsList);
      setClassMappings(mapList);
      setExams(exList);
      setSubjects(subList);
      setStudents(stuList);
      setSavedMarks(data.marks as SavedMarkItem[]);

      setClassId((prev) => {
        if (prev === "ALL" || (prev && clsList.some((c) => c.id === prev))) return prev;
        const firstPopulated = clsList.find((c) => stuList.some((s) => s.class_id === c.id));
        return (firstPopulated ?? clsList[0])?.id ?? "ALL";
      });

      setExamId((prev) => {
        if (prev && exList.some((e) => e.id === prev)) return prev;
        if (role === "teacher") {
          const unlocked = exList.find((e) => e.status !== "Published");
          return (unlocked ?? exList[0])?.id ?? "";
        }
        return exList[0]?.id ?? "";
      });

      setSubjectId((prev) => {
        if (preferredSubId && subList.some((s) => s.id === preferredSubId)) return preferredSubId;
        if (prev && subList.some((s) => s.id === prev)) return prev;
        return subList[0]?.id ?? "";
      });
    },
    [role],
  );

  const loadData = React.useCallback(
    async (preferredSubId?: string) => {
      const res = await listPortalAcademicDataAction();
      if (res.ok && res.data) applyPayload(res.data, preferredSubId);
    },
    [applyPayload],
  );

  React.useEffect(() => {
    let active = true;
    void listPortalAcademicDataAction().then((res) => {
      if (active && res.ok && res.data) applyPayload(res.data);
    });
    return () => {
      active = false;
    };
  }, [applyPayload]);

  const activeClass = classes.find((c) => c.id === classId) ?? null;

  const filteredSubjects = React.useMemo(() => {
    if (!classId || classId === "ALL") return subjects;
    const mappedIds = new Set(
      classMappings.filter((m) => m.class_id === classId && m.mapped).map((m) => m.subject_id),
    );
    if (mappedIds.size === 0) return subjects;
    return subjects.filter((s) => mappedIds.has(s.id));
  }, [classId, classMappings, subjects]);

  const effectiveSubjectId = filteredSubjects.some((s) => s.id === subjectId)
    ? subjectId
    : (filteredSubjects[0]?.id ?? "");

  const activeExam = exams.find((e) => e.id === examId);
  const activeSubject = filteredSubjects.find((s) => s.id === effectiveSubjectId) ?? subjects[0];
  const maxTheory = Number(activeSubject?.max_theory ?? 80);
  const maxPractical = Number(activeSubject?.max_practical ?? 20);
  const maxTotal = maxTheory + maxPractical || 100;

  const filteredStudents = React.useMemo(() => {
    const scoped =
      !classId || classId === "ALL"
        ? students
        : students.filter((stu) => stu.class_id === classId);
    return scoped.slice(0, 40);
  }, [classId, students]);

  const rows: MarkRow[] = React.useMemo(() => {
    if (!examId || !effectiveSubjectId || filteredStudents.length === 0) return [];
    const existingMap = new Map(
      savedMarks
        .filter((m) => m.exam_id === examId && m.subject_id === effectiveSubjectId)
        .map((m) => [
          m.student_id,
          { theory: Number(m.theory_marks), internal: Number(m.practical_marks) },
        ]),
    );
    return filteredStudents.map((stu) => {
      const ex = existingMap.get(stu.id);
      const draft = drafts[`${examId}:${effectiveSubjectId}:${stu.id}`];
      return {
        id: stu.id,
        rollNo: stu.roll_no || "01",
        name: stu.full_name,
        theory: draft?.theory ?? (ex ? ex.theory : 0),
        internal: draft?.internal ?? (ex ? ex.internal : 0),
        saved: Boolean(ex),
      };
    });
  }, [examId, effectiveSubjectId, filteredStudents, savedMarks, drafts]);

  const updateMark = (id: string, field: "theory" | "internal", val: number) => {
    const cap = field === "theory" ? maxTheory : maxPractical;
    const clamped = Math.min(cap, Math.max(0, Number.isNaN(val) ? 0 : val));
    const key = `${examId}:${effectiveSubjectId}:${id}`;
    setDrafts((prev) => ({
      ...prev,
      [key]: { ...prev[key], [field]: clamped },
    }));
  };

  const handleSave = async () => {
    if (!examId || !effectiveSubjectId || rows.length === 0) {
      showToast("Select standard, examination, subject, and student rows.", "warning");
      return;
    }
    setSaving(true);
    const res = await saveExamMarksAction({
      examId,
      subjectId: effectiveSubjectId,
      entries: rows.map((r) => ({
        studentId: r.id,
        theory: r.theory,
        practical: r.internal,
        maxMarks: maxTotal,
      })),
    });
    setSaving(false);
    if (!res.ok) {
      showToast(res.error ?? "Unable to save marks.", "warning");
      return;
    }
    showToast(
      `Saved ${rows.length} marksheet entries for ${activeClass ? `${activeClass.name} • ` : ""}${activeSubject?.name ?? "subject"}.`,
      "success",
    );
    await loadData(effectiveSubjectId);
  };

  const isLocked = role === "teacher" && activeExam?.status === "Published";
  const savedCount = rows.filter((r) => r.saved).length;

  return (
    <AppShell
      role={role}
      title={role === "admin" ? "Admin Marks Moderation & Entry" : "Exam Marks Entry"}
      subtitle={
        role === "admin"
          ? "Filter by standard, enter moderated theory & internal marks, and save to transcripts"
          : "Select standard, examination, and subject to enter theory and internal marks"
      }
      actions={
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setSubjectModalOpen(true)}>
            + Add New Subject
          </Button>
          {role === "admin" ? (
            <Link href="/admin/exams/create">
              <Button variant="outline">+ New Exam</Button>
            </Link>
          ) : null}
          <Button
            variant="primary"
            disabled={saving || !examId || !effectiveSubjectId || rows.length === 0 || isLocked}
            onClick={() => void handleSave()}
          >
            {saving ? "Saving..." : role === "admin" ? "Verify & Save Marks" : "Save Marks"}
          </Button>
        </div>
      }
    >
      <Card className="p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
        <Select
          label="Standard / Class"
          value={classId}
          onChange={(e) => setClassId(e.target.value)}
          options={[
            ...classes.map((c) => {
              const count = students.filter((s) => s.class_id === c.id).length;
              return { label: `${c.name} (${count} students)`, value: c.id };
            }),
            { label: `All Standards (${students.length} students)`, value: "ALL" },
          ]}
        />
        <Select
          label="Examination"
          value={examId}
          onChange={(e) => setExamId(e.target.value)}
          options={
            exams.length
              ? exams.map((ex) => ({
                  label: `${ex.name} (${ex.status})`,
                  value: ex.id,
                }))
              : [{ label: "Loading exams...", value: "" }]
          }
        />
        <Select
          label="Subject"
          value={effectiveSubjectId}
          onChange={(e) => setSubjectId(e.target.value)}
          options={
            filteredSubjects.length
              ? filteredSubjects.map((sub) => ({
                  label: sub.code ? `${sub.name} (${sub.code})` : sub.name,
                  value: sub.id,
                }))
              : [{ label: "Loading subjects...", value: "" }]
          }
        />
      </Card>

      {isLocked ? (
        <Card className="p-4 border border-warning bg-warning-soft text-sm text-ink">
          <strong>{activeExam?.name}</strong> is Published &amp; Locked. Switch to a{" "}
          <strong>Scheduled</strong> examination above to enter new subject marks, or contact Admin to unlock.
        </Card>
      ) : null}

      <Card className="p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-ink">
              Marks Entry Sheet
              {activeClass ? ` — ${activeClass.name}` : ""}
              {activeSubject ? ` • ${activeSubject.name}` : ""}
            </h2>
            <p className="text-xs text-ink-secondary">
              {rows.length === 0
                ? `No students enrolled in ${activeClass?.name ?? "this standard"} yet.`
                : savedCount > 0
                  ? `${savedCount} saved records loaded for ${activeClass?.name ?? "selected standard"}`
                  : `No marks entered yet for ${activeClass?.name ?? "this standard"} — enter scores below and click Save.`}
            </p>
          </div>
          <span className="text-xs text-ink-muted">{rows.length} students in sheet</span>
        </div>

        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Marks entry table">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Roll</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Student Name</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">
                  Theory ({maxTheory})
                </th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">
                  Internal ({maxPractical})
                </th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">
                  Total ({maxTotal})
                </th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Grade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((row) => {
                const total = row.theory + row.internal;
                const { grade, tone } = computeGrade(total, maxTotal);
                return (
                  <tr key={row.id} className="hover:bg-subtle/60">
                    <td className="py-3 px-4 text-sm font-semibold text-ink">{row.rollNo}</td>
                    <td className="py-3 px-4 text-sm font-medium text-ink">{row.name}</td>
                    <td className="py-2.5 px-4">
                      <input
                        type="number"
                        aria-label={`Theory marks for ${row.name}`}
                        min={0}
                        max={maxTheory}
                        disabled={isLocked}
                        value={row.theory}
                        onChange={(e) => updateMark(row.id, "theory", Number(e.target.value) || 0)}
                        className="min-h-10 w-20 rounded-md border border-line bg-surface px-2.5 text-sm text-ink disabled:opacity-60"
                      />
                    </td>
                    <td className="py-2.5 px-4">
                      <input
                        type="number"
                        aria-label={`Internal marks for ${row.name}`}
                        min={0}
                        max={maxPractical}
                        disabled={isLocked}
                        value={row.internal}
                        onChange={(e) => updateMark(row.id, "internal", Number(e.target.value) || 0)}
                        className="min-h-10 w-20 rounded-md border border-line bg-surface px-2.5 text-sm text-ink disabled:opacity-60"
                      />
                    </td>
                    <td className="py-3 px-4 text-sm font-semibold text-ink">
                      {total} / {maxTotal}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge tone={tone}>{grade}</StatusBadge>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 px-4 text-sm text-ink-muted">
                    Switch Standard above to select a class with enrolled students.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>

      <AddSubjectModal
        open={subjectModalOpen}
        onClose={() => setSubjectModalOpen(false)}
        activeClass={activeClass}
        onCreated={loadData}
      />
    </AppShell>
  );
}
