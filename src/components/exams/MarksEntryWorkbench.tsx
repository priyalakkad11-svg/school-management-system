"use client";

import React from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, Select, StatusBadge } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/overlays";
import { AddSubjectModal } from "@/components/exams/AddSubjectModal";
import {
  listPortalAcademicDataAction,
  removeSubjectFromClassAction,
  saveMultiSubjectExamMarksAction,
} from "@/app/actions/academics-finance.actions";
import { cn } from "@/lib/utils";
import type { StatusTone } from "@/types/domain";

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
  max_marks?: number;
}

interface CellDraft {
  theory?: string;
  internal?: string;
}

function computeSummaryGrade(pct: number): { grade: string; tone: StatusTone } {
  if (pct >= 91) return { grade: "A1", tone: "success" };
  if (pct >= 81) return { grade: "A2", tone: "success" };
  if (pct >= 71) return { grade: "B1", tone: "info" };
  if (pct >= 61) return { grade: "B2", tone: "info" };
  if (pct >= 51) return { grade: "C1", tone: "warning" };
  if (pct >= 33) return { grade: "D", tone: "warning" };
  return { grade: "E", tone: "danger" };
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
  const [drafts, setDrafts] = React.useState<Record<string, CellDraft>>({});
  const [saving, setSaving] = React.useState(false);
  const [removingSubId, setRemovingSubId] = React.useState<string | null>(null);
  const [subjectModalOpen, setSubjectModalOpen] = React.useState(false);

  const applyPayload = React.useCallback(
    (data: {
      classes: unknown[];
      classMappings?: unknown[];
      exams: unknown[];
      subjects: unknown[];
      students: unknown[];
      marks: unknown[];
    }) => {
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
    },
    [role],
  );

  const loadData = React.useCallback(async () => {
    const res = await listPortalAcademicDataAction();
    if (res.ok && res.data) applyPayload(res.data);
  }, [applyPayload]);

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
  const activeExam = exams.find((e) => e.id === examId) ?? null;
  const isLocked = role === "teacher" && activeExam?.status === "Published";

  const activeSubjects = React.useMemo(() => {
    if (!classId || classId === "ALL") return subjects;
    const rowsForClass = classMappings.filter((m) => m.class_id === classId);
    if (rowsForClass.length === 0) return subjects;
    const mappedIds = new Set(rowsForClass.filter((m) => m.mapped).map((m) => m.subject_id));
    return subjects.filter((s) => mappedIds.has(s.id));
  }, [classId, classMappings, subjects]);

  const activeStudents = React.useMemo(() => {
    const scoped =
      !classId || classId === "ALL"
        ? students
        : students.filter((stu) => stu.class_id === classId);
    return scoped.slice(0, 40);
  }, [classId, students]);

  const savedLookup = React.useMemo(() => {
    const map = new Map<string, SavedMarkItem>();
    for (const m of savedMarks) {
      if (m.exam_id === examId) {
        map.set(`${m.student_id}:${m.subject_id}`, m);
      }
    }
    return map;
  }, [savedMarks, examId]);

  const getCell = (studentId: string, sub: SubjectItem) => {
    const key = `${examId}:${studentId}:${sub.id}`;
    const draft = drafts[key];
    const saved = savedLookup.get(`${studentId}:${sub.id}`);
    const theoryStr = draft?.theory ?? (saved ? String(Number(saved.theory_marks)) : "");
    const internalStr = draft?.internal ?? (saved ? String(Number(saved.practical_marks)) : "");
    const hasValue = theoryStr !== "" || internalStr !== "";
    const theoryNum = theoryStr === "" ? 0 : Number(theoryStr);
    const internalNum = internalStr === "" ? 0 : Number(internalStr);
    return {
      key,
      theoryStr,
      internalStr,
      hasValue,
      theoryNum,
      internalNum,
      total: theoryNum + internalNum,
      dirty: Boolean(draft && (draft.theory !== undefined || draft.internal !== undefined)),
    };
  };

  const updateCell = (
    studentId: string,
    sub: SubjectItem,
    field: "theory" | "internal",
    raw: string,
  ) => {
    const maxCap = field === "theory" ? Number(sub.max_theory ?? 80) : Number(sub.max_practical ?? 20);
    let nextVal = raw;
    if (raw !== "") {
      const parsed = Math.min(maxCap, Math.max(0, Number(raw) || 0));
      nextVal = String(parsed);
    }
    const key = `${examId}:${studentId}:${sub.id}`;
    setDrafts((prev) => ({
      ...prev,
      [key]: { ...prev[key], [field]: nextVal },
    }));
  };

  const dirtyCount = React.useMemo(() => {
    if (!examId) return 0;
    const prefix = `${examId}:`;
    return Object.keys(drafts).filter((k) => k.startsWith(prefix)).length;
  }, [drafts, examId]);

  const handleSave = async () => {
    if (!examId || activeSubjects.length === 0 || activeStudents.length === 0) {
      showToast("Select standard, examination, and at least one subject.", "warning");
      return;
    }

    const entries: Array<{
      subjectId: string;
      studentId: string;
      theory: number;
      practical: number;
      maxMarks: number;
    }> = [];

    for (const stu of activeStudents) {
      for (const sub of activeSubjects) {
        const cell = getCell(stu.id, sub);
        if (cell.dirty || cell.hasValue) {
          const maxMarks = Number(sub.max_theory ?? 80) + Number(sub.max_practical ?? 20) || 100;
          entries.push({
            subjectId: sub.id,
            studentId: stu.id,
            theory: cell.theoryNum,
            practical: cell.internalNum,
            maxMarks,
          });
        }
      }
    }

    if (entries.length === 0) {
      const fallbackSub = activeSubjects[0];
      const maxMarks =
        Number(fallbackSub.max_theory ?? 80) + Number(fallbackSub.max_practical ?? 20) || 100;
      for (const stu of activeStudents) {
        entries.push({
          subjectId: fallbackSub.id,
          studentId: stu.id,
          theory: 0,
          practical: 0,
          maxMarks,
        });
      }
    }

    setSaving(true);
    const res = await saveMultiSubjectExamMarksAction({ examId, entries });
    setSaving(false);
    if (!res.ok) {
      showToast(res.error ?? "Unable to save marks.", "warning");
      return;
    }

    setDrafts((prev) => {
      const next: Record<string, CellDraft> = {};
      const prefix = `${examId}:`;
      for (const [k, v] of Object.entries(prev)) {
        if (!k.startsWith(prefix)) next[k] = v;
      }
      return next;
    });

    showToast(
      `Saved ${entries.length} marksheet entries for ${activeClass?.name ?? "selected standard"}.`,
      "success",
    );
    await loadData();
  };

  const handleRemoveSubject = async (sub: SubjectItem) => {
    setRemovingSubId(sub.id);
    const res = await removeSubjectFromClassAction({
      subjectId: sub.id,
      classId: classId || "ALL",
    });
    setRemovingSubId(null);
    if (!res.ok) {
      showToast(res.error ?? "Unable to remove subject.", "warning");
      return;
    }
    showToast(
      activeClass
        ? `Removed ${sub.name} from ${activeClass.name}.`
        : `Removed ${sub.name} from catalog.`,
    );
    await loadData();
  };

  return (
    <AppShell
      role={role}
      title={role === "admin" ? "Admin Marks Moderation & Entry" : "Exam Marks Entry"}
      subtitle={
        role === "admin"
          ? "Filter by standard, manage subjects, and enter moderated marks across all subjects"
          : "Select standard & exam, add/remove subjects, and enter marks side by side"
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
            disabled={saving || !examId || activeSubjects.length === 0 || activeStudents.length === 0 || isLocked}
            onClick={() => void handleSave()}
          >
            {saving
              ? "Saving..."
              : dirtyCount > 0
                ? `Save Marks (${dirtyCount})`
                : role === "admin"
                  ? "Verify & Save Marks"
                  : "Save Marks"}
          </Button>
        </div>
      }
    >
      <Card className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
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
              {activeClass ? `${activeClass.name} Marksheet` : "All Standards Marksheet"}
              {activeExam ? ` — ${activeExam.name}` : ""}
            </h2>
            <p className="text-xs text-ink-secondary">
              Enter Theory + Internal scores directly in each subject column • Click × on a subject header to remove it
            </p>
          </div>
          <span className="text-xs text-ink-muted">
            {activeStudents.length} students • {activeSubjects.length} subjects
          </span>
        </div>

        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Multi-subject marks entry table">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary whitespace-nowrap">
                  Roll
                </th>
                <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary whitespace-nowrap sticky left-0 bg-subtle z-10">
                  Student
                </th>
                {activeSubjects.map((sub) => {
                  const maxTh = Number(sub.max_theory ?? 80);
                  const maxPr = Number(sub.max_practical ?? 20);
                  return (
                    <th key={sub.id} className="py-2 px-3 text-xs font-semibold text-ink-secondary whitespace-nowrap min-w-[168px]">
                      <div className="flex items-start justify-between gap-1.5">
                        <div>
                          <div className="text-ink font-bold leading-tight">{sub.name}</div>
                          <div className="text-[11px] font-normal text-ink-muted">
                            {sub.code ? `${sub.code} • ` : ""}
                            {maxTh}T + {maxPr}I
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-label={`Remove ${sub.name}`}
                          title={`Remove ${sub.name}${activeClass ? ` from ${activeClass.name}` : ""}`}
                          disabled={removingSubId === sub.id}
                          onClick={() => void handleRemoveSubject(sub)}
                          className="p-1 rounded text-ink-muted hover:text-danger hover:bg-surface cursor-pointer disabled:opacity-50"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </th>
                  );
                })}
                <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary whitespace-nowrap">
                  Total
                </th>
                <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary whitespace-nowrap">
                  Grade
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {activeStudents.map((stu) => {
                let grandObtained = 0;
                let grandMax = 0;
                const cells = activeSubjects.map((sub) => {
                  const cell = getCell(stu.id, sub);
                  const subMax = Number(sub.max_theory ?? 80) + Number(sub.max_practical ?? 20) || 100;
                  if (cell.hasValue) {
                    grandObtained += cell.total;
                    grandMax += subMax;
                  }
                  return { sub, cell };
                });

                const pct = grandMax > 0 ? (grandObtained / grandMax) * 100 : 0;
                const summary = grandMax > 0 ? computeSummaryGrade(pct) : null;

                return (
                  <tr key={stu.id} className="hover:bg-subtle/40">
                    <td className="py-3 px-3 text-sm font-semibold text-ink whitespace-nowrap">
                      {stu.roll_no || "01"}
                    </td>
                    <td className="py-3 px-3 text-sm font-medium text-ink whitespace-nowrap sticky left-0 bg-surface z-10">
                      {stu.full_name}
                    </td>
                    {cells.map(({ sub, cell }) => {
                      const maxTh = Number(sub.max_theory ?? 80);
                      const maxPr = Number(sub.max_practical ?? 20);
                      return (
                        <td key={sub.id} className="py-2 px-3">
                          <div className="inline-flex items-center gap-1.5">
                            <input
                              type="number"
                              aria-label={`${stu.full_name} ${sub.name} Theory`}
                              placeholder="Th"
                              min={0}
                              max={maxTh}
                              disabled={isLocked}
                              value={cell.theoryStr}
                              onChange={(e) => updateCell(stu.id, sub, "theory", e.target.value)}
                              className={cn(
                                "min-h-9 w-14 rounded-md border bg-surface px-2 text-xs text-ink placeholder:text-ink-muted disabled:opacity-60",
                                cell.dirty ? "border-brand" : "border-line",
                              )}
                            />
                            <span className="text-xs text-ink-muted">+</span>
                            <input
                              type="number"
                              aria-label={`${stu.full_name} ${sub.name} Internal`}
                              placeholder="In"
                              min={0}
                              max={maxPr}
                              disabled={isLocked}
                              value={cell.internalStr}
                              onChange={(e) => updateCell(stu.id, sub, "internal", e.target.value)}
                              className={cn(
                                "min-h-9 w-14 rounded-md border bg-surface px-2 text-xs text-ink placeholder:text-ink-muted disabled:opacity-60",
                                cell.dirty ? "border-brand" : "border-line",
                              )}
                            />
                            <span className="text-xs font-semibold text-ink-secondary min-w-[24px] text-right">
                              {cell.hasValue ? cell.total : "—"}
                            </span>
                          </div>
                        </td>
                      );
                    })}
                    <td className="py-3 px-3 text-sm font-bold text-ink whitespace-nowrap">
                      {grandMax > 0 ? `${grandObtained} / ${grandMax}` : "—"}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {summary ? (
                        <StatusBadge tone={summary.tone}>
                          {pct.toFixed(0)}% • {summary.grade}
                        </StatusBadge>
                      ) : (
                        <span className="text-xs text-ink-muted">Pending</span>
                      )}
                    </td>
                  </tr>
                );
              })}

              {(activeStudents.length === 0 || activeSubjects.length === 0) ? (
                <tr>
                  <td colSpan={activeSubjects.length + 4} className="py-8 px-4 text-center text-sm text-ink-muted">
                    {activeSubjects.length === 0
                      ? "No subjects in this standard yet. Click + Add New Subject above to add one."
                      : `No students enrolled in ${activeClass?.name ?? "this standard"} yet. Switch Standard above.`}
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
        onCreated={async () => {
          await loadData();
        }}
      />
    </AppShell>
  );
}
