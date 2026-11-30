"use client";

import React from "react";
import Link from "next/link";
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

interface AdminMarkRow {
  id: string;
  roll: string;
  name: string;
  theory: number;
  internal: number;
  saved: boolean;
}

export default function AdminMarksEntryPage() {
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

      setExamId((prev) => (prev && exList.some((e) => e.id === prev) ? prev : (exList[0]?.id ?? "")));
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

  const activeSubject = subjects.find((s) => s.id === subjectId);
  const maxTheory = Number(activeSubject?.max_theory ?? 80);
  const maxPractical = Number(activeSubject?.max_practical ?? 20);
  const maxTotal = maxTheory + maxPractical || 100;

  const rows: AdminMarkRow[] = React.useMemo(() => {
    if (!examId || !subjectId || students.length === 0) return [];
    const existing = new Map(
      savedMarks
        .filter((m) => m.exam_id === examId && m.subject_id === subjectId)
        .map((m) => [
          m.student_id,
          { theory: Number(m.theory_marks), internal: Number(m.practical_marks) },
        ]),
    );
    return students.map((st) => {
      const prev = existing.get(st.id);
      const draft = drafts[`${examId}:${subjectId}:${st.id}`];
      return {
        id: st.id,
        roll: st.roll_no || "01",
        name: st.full_name,
        theory: draft?.theory ?? (prev ? prev.theory : 0),
        internal: draft?.internal ?? (prev ? prev.internal : 0),
        saved: Boolean(prev),
      };
    });
  }, [examId, subjectId, students, savedMarks, drafts]);

  const updateField = (id: string, field: "theory" | "internal", val: number) => {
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
    const r = await saveExamMarksAction({
      examId,
      subjectId,
      entries: rows.map((mr) => ({
        studentId: mr.id,
        theory: mr.theory,
        practical: mr.internal,
        maxMarks: maxTotal,
      })),
    });
    setSaving(false);
    if (!r.ok) {
      showToast(r.error ?? "Failed saving marks.", "warning");
      return;
    }
    showToast(`Saved ${rows.length} moderated marksheet records for ${activeSubject?.name ?? "subject"}.`, "success");
    await loadData(subjectId);
  };

  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubName.trim() || !newSubCode.trim()) {
      showToast("Enter subject name and code.", "warning");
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
      showToast(res.error ?? "Unable to create subject.", "warning");
      return;
    }
    showToast(`Subject ${res.data.name} (${res.data.code}) added — ready for marks entry.`);
    setSubjectModalOpen(false);
    setNewSubName("");
    setNewSubCode("");
    await loadData(res.data.id);
  };

  return (
    <AppShell
      role="admin"
      title="Admin Marks Moderation & Entry"
      subtitle="Verify teacher-entered scores, add marks for any subject, and save to transcript"
      actions={
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setSubjectModalOpen(true)}>
            + Add New Subject
          </Button>
          <Link href="/admin/exams/create">
            <Button variant="outline">+ New Exam</Button>
          </Link>
          <Button
            variant="primary"
            disabled={saving || !examId || !subjectId}
            onClick={() => void handleSave()}
          >
            {saving ? "Saving..." : "Verify & Save Marks"}
          </Button>
        </div>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl">
        <Select
          label="Examination"
          value={examId}
          onChange={(e) => setExamId(e.target.value)}
          options={
            exams.length
              ? exams.map((ex) => ({ label: `${ex.name} (${ex.status})`, value: ex.id }))
              : [{ label: "Loading...", value: "" }]
          }
        />
        <Select
          label="Subject"
          value={subjectId}
          onChange={(e) => setSubjectId(e.target.value)}
          options={
            subjects.length
              ? subjects.map((sb) => ({
                  label: sb.code ? `${sb.name} (${sb.code})` : sb.name,
                  value: sb.id,
                }))
              : [{ label: "Loading...", value: "" }]
          }
        />
      </div>

      <Card className="p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-ink">
            {activeSubject ? `${activeSubject.name} Mark Sheet` : "Mark Sheet"}
          </h2>
          <span className="text-xs text-ink-muted">
            {rows.filter((r) => r.saved).length} saved • {rows.length} students
          </span>
        </div>

        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Admin marks moderation">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Roll</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Student</th>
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
              {rows.map((r) => {
                const total = r.theory + r.internal;
                const pct = maxTotal > 0 ? (total / maxTotal) * 100 : 0;
                return (
                  <tr key={r.id}>
                    <td className="py-3 px-4 text-sm font-bold text-ink">{r.roll}</td>
                    <td className="py-3 px-4 text-sm font-medium text-ink">{r.name}</td>
                    <td className="py-2.5 px-4">
                      <input
                        type="number"
                        aria-label={`Theory score for ${r.name}`}
                        min={0}
                        max={maxTheory}
                        value={r.theory}
                        onChange={(e) => updateField(r.id, "theory", Number(e.target.value) || 0)}
                        className="min-h-10 w-20 rounded-md border border-line bg-surface px-2.5 text-sm text-ink"
                      />
                    </td>
                    <td className="py-2.5 px-4">
                      <input
                        type="number"
                        aria-label={`Internal score for ${r.name}`}
                        min={0}
                        max={maxPractical}
                        value={r.internal}
                        onChange={(e) => updateField(r.id, "internal", Number(e.target.value) || 0)}
                        className="min-h-10 w-20 rounded-md border border-line bg-surface px-2.5 text-sm text-ink"
                      />
                    </td>
                    <td className="py-3 px-4 text-sm font-bold text-ink">
                      {total} / {maxTotal}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge tone={pct >= 80 ? "success" : pct >= 60 ? "info" : "warning"}>
                        {pct >= 90 ? "A+" : pct >= 80 ? "A" : pct >= 65 ? "B+" : "C"}
                      </StatusBadge>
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
            placeholder="e.g., Economics"
            required
            value={newSubName}
            onChange={(e) => setNewSubName(e.target.value)}
          />
          <Input
            label="Subject Code"
            placeholder="e.g., ECO-030"
            required
            value={newSubCode}
            onChange={(e) => setNewSubCode(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Max Theory"
              type="number"
              value={newSubTheory}
              onChange={(e) => setNewSubTheory(e.target.value)}
            />
            <Input
              label="Max Practical"
              type="number"
              value={newSubPractical}
              onChange={(e) => setNewSubPractical(e.target.value)}
            />
          </div>
          <Button type="submit" variant="primary" disabled={creatingSub}>
            {creatingSub ? "Saving..." : "Create & Select Subject"}
          </Button>
        </form>
      </Modal>
    </AppShell>
  );
}
