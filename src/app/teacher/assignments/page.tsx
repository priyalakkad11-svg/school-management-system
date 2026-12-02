"use client";

import React from "react";
import Link from "next/link";
import { Download, Eye, Pencil, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, Input, Select, StatusBadge, Textarea } from "@/components/ui/primitives";
import { ConfirmDialog, Modal, useToast } from "@/components/ui/overlays";
import type { StatusTone } from "@/types/domain";
import {
  createHomeworkAssignmentAction,
  deleteHomeworkAssignmentAction,
  getStudyMaterialSignedUrlAction,
  listPortalAcademicDataAction,
  updateHomeworkAssignmentAction,
} from "@/app/actions/academics-finance.actions";

type HomeworkDbStatus = "Draft" | "Published" | "Closed";
type HomeworkUiStatus = "Active" | "Grading" | "Graded" | "Draft" | "Closed";

interface HomeworkItem {
  id: string;
  title: string;
  classId: string;
  className: string;
  dueDate: string;
  instructions: string;
  submissions: string;
  submissionCount: number;
  status: HomeworkUiStatus;
  dbStatus: HomeworkDbStatus;
}

interface SubmissionDetail {
  id: string;
  assignmentId: string;
  studentLabel: string;
  submissionText: string;
  attachmentPath: string | null;
  status: string;
  submittedAt: string;
}

const STATUS_TONES: Record<HomeworkUiStatus, StatusTone> = {
  Active: "info",
  Grading: "warning",
  Graded: "success",
  Draft: "neutral",
  Closed: "neutral",
};

type AcademicPayload = NonNullable<Awaited<ReturnType<typeof listPortalAcademicDataAction>>["data"]>;

function normalizeDbStatus(status: string): HomeworkDbStatus {
  if (status === "Draft" || status === "Closed") return status;
  return "Published";
}

function mapHomeworkItems(
  homework: AcademicPayload["homework"],
  submissions: AcademicPayload["submissions"],
): HomeworkItem[] {
  const subCounts = new Map<string, number>();
  for (const s of submissions) {
    subCounts.set(s.assignment_id, (subCounts.get(s.assignment_id) ?? 0) + 1);
  }
  return homework.map((h) => {
    const clsObj = Array.isArray(h.school_classes) ? h.school_classes[0] : h.school_classes;
    const count = subCounts.get(h.id) ?? 0;
    const dbStatus = normalizeDbStatus(h.status);
    const st: HomeworkUiStatus =
      dbStatus === "Draft"
        ? "Draft"
        : dbStatus === "Closed"
          ? "Closed"
          : count > 0
            ? "Grading"
            : "Active";
    return {
      id: h.id,
      title: h.title,
      classId: h.class_id,
      className: `${clsObj?.name ?? "Class"}–${h.section_name}`,
      dueDate: h.due_date,
      instructions: h.instructions ?? "",
      submissions: `${count} submitted`,
      submissionCount: count,
      status: st,
      dbStatus,
    };
  });
}

export default function TeacherAssignmentsPage() {
  const { showToast } = useToast();
  const [items, setItems] = React.useState<HomeworkItem[]>([]);
  const [classOptions, setClassOptions] = React.useState<{ label: string; value: string }[]>([]);
  const [filterClass, setFilterClass] = React.useState("all");
  const [filterStatus, setFilterStatus] = React.useState("all");
  const [newTitle, setNewTitle] = React.useState("");
  const [newClassId, setNewClassId] = React.useState("");
  const [newDue, setNewDue] = React.useState("2026-12-05");
  const [saving, setSaving] = React.useState(false);

  const [editTarget, setEditTarget] = React.useState<HomeworkItem | null>(null);
  const [editTitle, setEditTitle] = React.useState("");
  const [editClassId, setEditClassId] = React.useState("");
  const [editDue, setEditDue] = React.useState("");
  const [editStatus, setEditStatus] = React.useState<HomeworkDbStatus>("Published");
  const [editInstructions, setEditInstructions] = React.useState("");
  const [updating, setUpdating] = React.useState(false);

  const [deleteTarget, setDeleteTarget] = React.useState<HomeworkItem | null>(null);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [submissions, setSubmissions] = React.useState<SubmissionDetail[]>([]);
  const [viewSubsTarget, setViewSubsTarget] = React.useState<HomeworkItem | null>(null);

  const mapSubmissions = (raw: AcademicPayload["submissions"]): SubmissionDetail[] =>
    raw.map((s) => {
      const stuRaw = (s as { students?: { full_name: string; admission_no: string } | { full_name: string; admission_no: string }[] | null }).students;
      const stu = Array.isArray(stuRaw) ? stuRaw[0] : stuRaw;
      return {
        id: s.id,
        assignmentId: s.assignment_id,
        studentLabel: stu ? `${stu.full_name} (${stu.admission_no})` : "Student",
        submissionText: s.submission_text,
        attachmentPath: s.attachment_path ?? null,
        status: s.status,
        submittedAt: new Date(s.submitted_at).toLocaleDateString("en-IN"),
      };
    });

  const loadData = React.useCallback(async () => {
    const res = await listPortalAcademicDataAction();
    if (!res.ok || !res.data) return;
    const clsOpts = res.data.classes.map((c) => ({ label: c.name, value: c.id }));
    setClassOptions(clsOpts);
    setNewClassId((prev) => prev || clsOpts[0]?.value || "");
    setItems(mapHomeworkItems(res.data.homework, res.data.submissions));
    setSubmissions(mapSubmissions(res.data.submissions));
  }, []);

  React.useEffect(() => {
    let active = true;
    void listPortalAcademicDataAction().then((res) => {
      if (!active || !res.ok || !res.data) return;
      const clsOpts = res.data.classes.map((c) => ({ label: c.name, value: c.id }));
      setClassOptions(clsOpts);
      if (clsOpts[0]) setNewClassId(clsOpts[0].value);
      setItems(mapHomeworkItems(res.data.homework, res.data.submissions));
      setSubmissions(mapSubmissions(res.data.submissions));
    });
    return () => {
      active = false;
    };
  }, []);

  const handleOpenAttachment = async (path: string) => {
    const res = await getStudyMaterialSignedUrlAction(path);
    if (!res.ok || !res.data?.signedUrl) {
      showToast(res.error ?? "Unable to download submitted file.", "warning");
      return;
    }
    window.open(res.data.signedUrl, "_blank", "noopener,noreferrer");
  };

  const filtered = items.filter((i) => {
    if (filterClass !== "all" && !i.className.includes(filterClass)) return false;
    if (filterStatus !== "all" && i.status !== filterStatus) return false;
    return true;
  });

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      showToast("Enter an assignment title.", "warning");
      return;
    }
    setSaving(true);
    const res = await createHomeworkAssignmentAction({
      classId: newClassId || undefined,
      title: newTitle.trim(),
      instructions: "Complete all questions in notebook or PDF.",
      dueDate: newDue,
    });
    setSaving(false);
    if (!res.ok) {
      showToast(res.error ?? "Unable to publish assignment.", "warning");
      return;
    }
    showToast(`Published "${newTitle.trim()}".`, "success");
    setNewTitle("");
    await loadData();
  };

  const openEditModal = (item: HomeworkItem) => {
    setEditTarget(item);
    setEditTitle(item.title);
    setEditClassId(item.classId || classOptions[0]?.value || "");
    setEditDue(item.dueDate);
    setEditStatus(item.dbStatus);
    setEditInstructions(item.instructions);
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    if (!editTitle.trim()) {
      showToast("Enter an assignment title.", "warning");
      return;
    }
    if (!editDue) {
      showToast("Select a due date.", "warning");
      return;
    }
    setUpdating(true);
    const res = await updateHomeworkAssignmentAction({
      id: editTarget.id,
      classId: editClassId || editTarget.classId,
      title: editTitle.trim(),
      instructions: editInstructions,
      dueDate: editDue,
      status: editStatus,
    });
    setUpdating(false);
    if (!res.ok) {
      showToast(res.error ?? "Unable to update assignment.", "warning");
      return;
    }
    showToast(`Updated "${editTitle.trim()}".`, "success");
    setEditTarget(null);
    await loadData();
  };

  const handleDelete = async (target: HomeworkItem) => {
    setDeletingId(target.id);
    const res = await deleteHomeworkAssignmentAction(target.id);
    setDeletingId(null);
    if (!res.ok) {
      showToast(res.error ?? "Unable to delete assignment.", "warning");
      return;
    }
    showToast(`Deleted "${target.title}".`, "success");
    await loadData();
  };

  const classFilters = [
    { label: "All Classes", value: "all" },
    ...Array.from(new Set(items.map((i) => i.className))).map((c) => ({ label: c, value: c })),
  ];

  return (
    <AppShell
      role="teacher"
      title="Assignments & Submissions"
      subtitle="Create class assignments, inspect student uploads, and notify pending learners"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full sm:w-auto">
          <Select
            label="Class"
            value={filterClass}
            onChange={(e) => setFilterClass(e.target.value)}
            options={classFilters}
          />
          <Select
            label="Status"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            options={[
              { label: "All Statuses", value: "all" },
              { label: "Active", value: "Active" },
              { label: "Grading", value: "Grading" },
              { label: "Draft", value: "Draft" },
              { label: "Closed", value: "Closed" },
            ]}
          />
        </div>
      </div>

      <Card className="p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-ink">Homework &amp; Submissions Tracker</h2>
          <span className="text-xs text-ink-muted">{filtered.length} records shown</span>
        </div>

        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Assignments table">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Title</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Class</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Due Date</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Submissions</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Status</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Resource</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-sm text-ink-muted">
                    No homework assignments published yet.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-subtle/60">
                    <td className="py-3.5 px-4 text-sm font-semibold text-ink">{item.title}</td>
                    <td className="py-3.5 px-4 text-sm text-ink-secondary">{item.className}</td>
                    <td className="py-3.5 px-4 text-sm text-ink-secondary">{item.dueDate}</td>
                    <td className="py-3.5 px-4 text-sm text-ink">
                      <button
                        type="button"
                        onClick={() => setViewSubsTarget(item)}
                        className="inline-flex items-center gap-1.5 text-brand font-semibold hover:underline cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{item.submissions}</span>
                      </button>
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge tone={STATUS_TONES[item.status]}>{item.status}</StatusBadge>
                    </td>
                    <td className="py-3.5 px-4">
                      <Link
                        href="/teacher/study-material"
                        className="text-xs font-semibold text-brand hover:underline"
                      >
                        Attach Study Material
                      </Link>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openEditModal(item)}
                          aria-label={`Edit ${item.title}`}
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={deletingId === item.id}
                          onClick={() => setDeleteTarget(item)}
                          aria-label={`Delete ${item.title}`}
                          className="text-danger hover:bg-danger-soft"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{deletingId === item.id ? "Deleting..." : "Delete"}</span>
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-5">
        <form onSubmit={handlePublish} className="flex flex-col gap-4">
          <h2 className="text-base font-bold text-ink">Publish New Homework Assignment</h2>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-5">
              <Input
                label="Assignment Title"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Coordinate Geometry Practice #5"
              />
            </div>
            <div className="md:col-span-3">
              <Select
                label="Target Class"
                value={newClassId}
                onChange={(e) => setNewClassId(e.target.value)}
                options={classOptions.length ? classOptions : [{ label: "Default Class", value: "" }]}
              />
            </div>
            <div className="md:col-span-2">
              <Input
                label="Due Date"
                type="date"
                value={newDue}
                onChange={(e) => setNewDue(e.target.value)}
              />
            </div>
            <div className="md:col-span-2">
              <Button type="submit" variant="primary" disabled={saving} className="w-full">
                {saving ? "Publishing..." : "Publish Homework"}
              </Button>
            </div>
          </div>
        </form>
      </Card>

      <Modal
        open={Boolean(editTarget)}
        onClose={() => {
          if (!updating) setEditTarget(null);
        }}
        title="Edit Homework Assignment"
      >
        <form onSubmit={handleUpdate} className="flex flex-col gap-4">
          <Input
            label="Assignment Title"
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            placeholder="Assignment title"
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Target Class"
              value={editClassId}
              onChange={(e) => setEditClassId(e.target.value)}
              options={classOptions.length ? classOptions : [{ label: "Default Class", value: "" }]}
            />
            <Input
              label="Due Date"
              type="date"
              value={editDue}
              onChange={(e) => setEditDue(e.target.value)}
              required
            />
          </div>
          <Select
            label="Publication Status"
            value={editStatus}
            onChange={(e) => setEditStatus(normalizeDbStatus(e.target.value))}
            options={[
              { label: "Published (Active)", value: "Published" },
              { label: "Draft (Hidden from Students)", value: "Draft" },
              { label: "Closed", value: "Closed" },
            ]}
          />
          <Textarea
            label="Instructions"
            value={editInstructions}
            onChange={(e) => setEditInstructions(e.target.value)}
            placeholder="Enter instructions for students..."
            rows={3}
          />
          <div className="flex items-center justify-end gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={updating}
              onClick={() => setEditTarget(null)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={updating}>
              {updating ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            void handleDelete(deleteTarget);
          }
        }}
        title="Delete Homework Assignment"
        description={
          deleteTarget
            ? deleteTarget.submissionCount > 0
              ? `Delete "${deleteTarget.title}"? This assignment currently has ${deleteTarget.submissionCount} student submission(s) that will also be permanently removed.`
              : `Are you sure you want to delete "${deleteTarget.title}"? This action cannot be undone.`
            : ""
        }
        confirmLabel="Delete Assignment"
      />

      <Modal
        open={Boolean(viewSubsTarget)}
        onClose={() => setViewSubsTarget(null)}
        title={viewSubsTarget ? `Submissions — ${viewSubsTarget.title}` : "Student Submissions"}
      >
        <div className="flex flex-col gap-3">
          {viewSubsTarget ? (
            submissions.filter((s) => s.assignmentId === viewSubsTarget.id).length === 0 ? (
              <p className="text-sm text-ink-muted py-4 text-center">
                No student submissions received yet.
              </p>
            ) : (
              submissions
                .filter((s) => s.assignmentId === viewSubsTarget.id)
                .map((sub) => (
                  <div
                    key={sub.id}
                    className="rounded-lg border border-line bg-subtle/50 p-3 flex flex-wrap items-center justify-between gap-2 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-ink">{sub.studentLabel}</div>
                      <div className="text-xs text-ink-secondary break-words">{sub.submissionText}</div>
                      <div className="text-[11px] text-ink-muted pt-0.5">Submitted: {sub.submittedAt}</div>
                    </div>
                    {sub.attachmentPath ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handleOpenAttachment(sub.attachmentPath!)}
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Download File</span>
                      </Button>
                    ) : (
                      <StatusBadge tone="info">{sub.status}</StatusBadge>
                    )}
                  </div>
                ))
            )
          ) : null}
        </div>
      </Modal>
    </AppShell>
  );
}
