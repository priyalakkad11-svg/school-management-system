"use client";

import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, Input, Select, StatusBadge } from "@/components/ui/primitives";
import { Modal, useToast } from "@/components/ui/overlays";
import {
  listPortalAcademicDataAction,
  quickCreateSubjectAction,
  saveExamMarksAction,
} from "@/app/actions/academics-finance.actions";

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

export default function TeacherMarksEntryPage() {
  const { showToast } = useToast();
  const [exams, setExams] = React.useState<ExamItem[]>([]);
  const [subjects, setSubjects] = React.useState<SubjectItem[]>([]);
  const [students, setStudents] = React.useState<StudentItem[]>([]);
  const [savedMarks, setSavedMarks] = React.useState<SavedMarkItem[]>([]);
  const [examId, setExamId] = React.useState("");
  const [subjectId, setSubjectId] = React.useState("");
  const [drafts, setDrafts] = React.useState<Record<string, { theory?: number; internal?: number }>>({});
  const [saving, setSaving] = React.useState(false);

  const [subjectModalOpen, setSubjectModalOpen] = React.useState(false);
  const [newSubName, setNewSubName] = React.useState("");
  const [newSubCode, setNewSubCode] = React.useState("");
  const [newSubTheory, setNewSubTheory] = React.useState("80");
  const [newSubPractical, setNewSubPractical] = React.useState("20");
  const [creatingSub, setCreatingSub] = React.useState(false);

  const applyPayload = React.useCallback(
    (
      data: { exams: unknown[]; subjects: unknown[]; students: unknown[]; marks: unknown[] },
      preferredSubId?: string,
    ) => {
      const exList = data.exams as ExamItem[];
      const subList = data.subjects as SubjectItem[];
      setExams(exList);
      setSubjects(subList);
      setStudents(data.students.slice(0, 25) as StudentItem[]);
      setSavedMarks(data.marks as SavedMarkItem[]);

      setExamId((prev) => {
        if (prev && exList.some((e) => e.id === prev)) return prev;
        const unlocked = exList.find((e) => e.status !== "Published");
        return (unlocked ?? exList[0])?.id ?? "";
      });
      setSubjectId((prev) => {
        if (preferredSubId && subList.some((s) => s.id === preferredSubId)) return preferredSubId;
        if (prev && subList.some((s) => s.id === prev)) return prev;
        return subList[0]?.id ?? "";
      });
    },
    [],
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

  const activeExam = exams.find((e) => e.id === examId);
  const activeSubject = subjects.find((s) => s.id === subjectId);
  const maxTheory = Number(activeSubject?.max_theory ?? 80);
  const maxPractical = Number(activeSubject?.max_practical ?? 20);
  const maxTotal = maxTheory + maxPractical || 100;

  const rows: MarkRow[] = React.useMemo(() => {
    if (!examId || !subjectId || students.length === 0) return [];
    const existingMap = new Map(
      savedMarks
        .filter((m) => m.exam_id === examId && m.subject_id === subjectId)
        .map((m) => [
          m.student_id,
          { theory: Number(m.theory_marks), internal: Number(m.practical_marks) },
        ]),
    );
    return students.map((stu) => {
      const ex = existingMap.get(stu.id);
      const draft = drafts[`${examId}:${subjectId}:${stu.id}`];
      return {
        id: stu.id,
        rollNo: stu.roll_no || "01",
        name: stu.full_name,
        theory: draft?.theory ?? (ex ? ex.theory : 0),
        internal: draft?.internal ?? (ex ? ex.internal : 0),
        saved: Boolean(ex),
      };
    });
  }, [examId, subjectId, students, savedMarks, drafts]);

  const updateMark = (id: string, field: "theory" | "internal", val: number) => {
    const cap = field === "theory" ? maxTheory : maxPractical;
    const clamped = Math.min(cap, Math.max(0, Number.isNaN(val) ? 0 : val));
    const key = `${examId}:${subjectId}:${id}`;
    setDrafts((prev) => ({
      ...prev,
      [key]: { ...prev[key], [field]: clamped },
    }));
  };

  const handleSave = async () => {
    if (!examId || !subjectId || rows.length === 0) {
      showToast("Select examination, subject, and student rows.", "warning");
      return;
    }
    setSaving(true);
    const res = await saveExamMarksAction({
      examId,
      subjectId,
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
    showToast(`Saved ${rows.length} marksheet entries for ${activeSubject?.name ?? "subject"}.`, "success");
    await loadData(subjectId);
  };

  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubName.trim() || !newSubCode.trim()) {
      showToast("Enter both subject name and code.", "warning");
      return;
    }
    setCreatingSub(true);
    const res = await quickCreateSubjectAction({
      name: newSubName,
      code: newSubCode,
      category: "Elective",
      maxTheory: Number(newSubTheory) || 80,
      maxPractical: Number(newSubPractical) || 20,
    });
    setCreatingSub(false);
    if (!res.ok || !res.data) {
      showToast(res.error ?? "Unable to add subject.", "warning");
      return;
    }
    showToast(`Added subject ${res.data.name} (${res.data.code}) — enter marks below.`);
    setSubjectModalOpen(false);
    setNewSubName("");
    setNewSubCode("");
    await loadData(res.data.id);
  };

  const savedCount = rows.filter((r) => r.saved).length;
  const isLocked = activeExam?.status === "Published";

  return (
    <AppShell
      role="teacher"
      title="Exam Marks Entry"
      subtitle="Enter theory and internal assessment scores per examination and subject"
    >
      <Card className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4 items-end">
        <div className="lg:col-span-4">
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
        </div>
        <div className="lg:col-span-4">
          <Select
            label="Subject"
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            options={
              subjects.length
                ? subjects.map((sub) => ({
                    label: sub.code ? `${sub.name} (${sub.code})` : sub.name,
                    value: sub.id,
                  }))
                : [{ label: "Loading subjects...", value: "" }]
            }
          />
        </div>
        <div className="lg:col-span-4 flex flex-wrap gap-2 justify-start lg:justify-end">
          <Button variant="outline" onClick={() => setSubjectModalOpen(true)}>
            + Add New Subject
          </Button>
          <Button
            variant="primary"
            disabled={saving || !examId || !subjectId || isLocked}
            onClick={() => void handleSave()}
          >
            {saving ? "Saving..." : "Save Marks"}
          </Button>
        </div>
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
              Marks Entry Sheet {activeSubject ? `— ${activeSubject.name}` : ""}
            </h2>
            <p className="text-xs text-ink-secondary">
              {savedCount > 0
                ? `${savedCount} saved records loaded from Supabase`
                : "No marks entered yet for this subject — enter scores below and click Save Marks."}
            </p>
          </div>
          <span className="text-xs text-ink-muted">{rows.length} records shown</span>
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
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={subjectModalOpen}
        onClose={() => setSubjectModalOpen(false)}
        title="Add New Subject for Marks Entry"
      >
        <form onSubmit={handleCreateSubject} className="flex flex-col gap-3">
          <Input
            label="Subject Name"
            placeholder="e.g., Robotics & Coding"
            required
            value={newSubName}
            onChange={(e) => setNewSubName(e.target.value)}
          />
          <Input
            label="Subject Code"
            placeholder="e.g., ROB-101"
            required
            value={newSubCode}
            onChange={(e) => setNewSubCode(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Max Theory Marks"
              type="number"
              value={newSubTheory}
              onChange={(e) => setNewSubTheory(e.target.value)}
            />
            <Input
              label="Max Internal Marks"
              type="number"
              value={newSubPractical}
              onChange={(e) => setNewSubPractical(e.target.value)}
            />
          </div>
          <Button type="submit" variant="primary" disabled={creatingSub}>
            {creatingSub ? "Creating..." : "Create & Select Subject"}
          </Button>
        </form>
      </Modal>
    </AppShell>
  );
}
