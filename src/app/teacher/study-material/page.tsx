"use client";

import React from "react";
import { Pencil, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import {
  Button,
  Card,
  FileUpload,
  Input,
  Select,
  StatusBadge,
} from "@/components/ui/primitives";
import { ConfirmDialog, Modal, useToast } from "@/components/ui/overlays";
import {
  deleteStudyMaterialAction,
  listPortalAcademicDataAction,
  updateStudyMaterialAction,
  uploadStudyMaterialAction,
} from "@/app/actions/academics-finance.actions";

interface ResourceRow {
  id: string;
  title: string;
  classId: string;
  className: string;
  format: string;
  date: string;
}

const MATERIAL_TYPES = [
  "Notes",
  "PDF / Notes",
  "Practice Paper",
  "Worksheet",
  "Video Guide",
];

type AcademicPayload = NonNullable<Awaited<ReturnType<typeof listPortalAcademicDataAction>>["data"]>;

function mapMaterials(materials: AcademicPayload["materials"]): ResourceRow[] {
  return materials.map((m) => {
    const cObj = Array.isArray(m.school_classes) ? m.school_classes[0] : m.school_classes;
    return {
      id: m.id,
      title: m.title,
      classId: m.class_id ?? "",
      className: cObj?.name ?? "All Classes",
      format: m.material_type || "PDF",
      date: new Date(m.created_at).toLocaleDateString("en-IN"),
    };
  });
}

export default function TeacherStudyMaterialPage() {
  const { showToast } = useToast();
  const [resources, setResources] = React.useState<ResourceRow[]>([]);
  const [classOptions, setClassOptions] = React.useState<{ label: string; value: string }[]>([]);
  const [targetClassId, setTargetClassId] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [pickedFile, setPickedFile] = React.useState<File | null>(null);
  const [uploading, setUploading] = React.useState(false);

  const [editTarget, setEditTarget] = React.useState<ResourceRow | null>(null);
  const [editTitle, setEditTitle] = React.useState("");
  const [editClassId, setEditClassId] = React.useState("");
  const [editType, setEditType] = React.useState("Notes");
  const [editFile, setEditFile] = React.useState<File | null>(null);
  const [updating, setUpdating] = React.useState(false);

  const [deleteTarget, setDeleteTarget] = React.useState<ResourceRow | null>(null);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);

  const loadData = React.useCallback(async () => {
    const res = await listPortalAcademicDataAction();
    if (!res.ok || !res.data) return;
    const cOpts = res.data.classes.map((c) => ({ label: c.name, value: c.id }));
    setClassOptions(cOpts);
    setTargetClassId((prev) => prev || cOpts[0]?.value || "");
    setResources(mapMaterials(res.data.materials));
  }, []);

  React.useEffect(() => {
    let active = true;
    void listPortalAcademicDataAction().then((res) => {
      if (!active || !res.ok || !res.data) return;
      const cOpts = res.data.classes.map((c) => ({ label: c.name, value: c.id }));
      setClassOptions(cOpts);
      if (cOpts[0]) setTargetClassId(cOpts[0].value);
      setResources(mapMaterials(res.data.materials));
    });
    return () => {
      active = false;
    };
  }, []);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !pickedFile) {
      showToast("Provide a resource title and choose a file.", "warning");
      return;
    }
    setUploading(true);
    const fd = new FormData();
    fd.append("title", title.trim());
    fd.append("file", pickedFile);
    if (targetClassId) fd.append("classId", targetClassId);
    const res = await uploadStudyMaterialAction(fd);
    setUploading(false);
    if (!res.ok) {
      showToast(res.error ?? "Upload failed.", "warning");
      return;
    }
    showToast(`Uploaded ${title.trim()} to study-material bucket.`, "success");
    setTitle("");
    setPickedFile(null);
    await loadData();
  };

  const openEditModal = (item: ResourceRow) => {
    setEditTarget(item);
    setEditTitle(item.title);
    setEditClassId(item.classId);
    setEditType(item.format || "Notes");
    setEditFile(null);
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    if (!editTitle.trim()) {
      showToast("Provide a resource title.", "warning");
      return;
    }
    setUpdating(true);
    const fd = new FormData();
    fd.append("id", editTarget.id);
    fd.append("title", editTitle.trim());
    fd.append("classId", editClassId);
    fd.append("materialType", editType);
    if (editFile) {
      fd.append("file", editFile);
    }
    const res = await updateStudyMaterialAction(fd);
    setUpdating(false);
    if (!res.ok) {
      showToast(res.error ?? "Unable to update study material.", "warning");
      return;
    }
    showToast(`Updated "${editTitle.trim()}".`, "success");
    setEditTarget(null);
    setEditFile(null);
    await loadData();
  };

  const handleDelete = async (target: ResourceRow) => {
    setDeletingId(target.id);
    const res = await deleteStudyMaterialAction(target.id);
    setDeletingId(null);
    if (!res.ok) {
      showToast(res.error ?? "Unable to delete study material.", "warning");
      return;
    }
    showToast(`Deleted "${target.title}".`, "success");
    await loadData();
  };

  const editTypeOptions = Array.from(new Set([...MATERIAL_TYPES, editType])).map((t) => ({
    label: t,
    value: t,
  }));

  const editClassOptions = [{ label: "All Classes", value: "" }, ...classOptions];

  return (
    <AppShell
      role="teacher"
      title="Study Material & Resources"
      subtitle="Upload lecture notes, sample papers, and video guides directly to student portals"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-5 p-6">
          <form onSubmit={handleUpload} className="flex flex-col gap-4">
            <h2 className="text-lg font-bold text-ink">Upload New Study Material</h2>
            <Select
              label="Class"
              value={targetClassId}
              onChange={(e) => setTargetClassId(e.target.value)}
              options={classOptions.length ? classOptions : [{ label: "All Classes", value: "" }]}
            />
            <Input
              label="Resource Title"
              placeholder="Ch. 6 Triangles — Revision Notes PDF"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <FileUpload
              title={pickedFile ? pickedFile.name : "Drop PDF / PPTX / DOCX here"}
              subtitle="Max file size 50 MB"
              accept=".pdf,.ppt,.pptx,.doc,.docx,.png,.jpg"
              onFileSelected={(_name, file) => setPickedFile(file ?? null)}
            />
            <Button type="submit" variant="primary" size="lg" disabled={uploading} className="w-full">
              {uploading ? "Uploading..." : "Upload & Notify Students"}
            </Button>
          </form>
        </Card>

        <Card className="lg:col-span-7 p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-ink">Published Study Materials</h2>
            <span className="text-xs text-ink-muted">{resources.length} records shown</span>
          </div>

          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Published study materials">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-subtle border-b border-line">
                  <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Resource Name</th>
                  <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Class</th>
                  <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Type</th>
                  <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Uploaded</th>
                  <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {resources.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-sm text-ink-muted">
                      No study material uploaded yet.
                    </td>
                  </tr>
                ) : (
                  resources.map((res) => (
                    <tr key={res.id} className="hover:bg-subtle/60">
                      <td className="py-3 px-3 text-sm font-semibold text-ink">{res.title}</td>
                      <td className="py-3 px-3 text-sm text-ink-secondary whitespace-nowrap">
                        {res.className}
                      </td>
                      <td className="py-3 px-3">
                        <StatusBadge tone="info">{res.format}</StatusBadge>
                      </td>
                      <td className="py-3 px-3 text-sm text-ink-muted whitespace-nowrap">
                        {res.date}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => openEditModal(res)}
                            aria-label={`Edit ${res.title}`}
                          >
                            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Edit</span>
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={deletingId === res.id}
                            onClick={() => setDeleteTarget(res)}
                            aria-label={`Delete ${res.title}`}
                            className="text-danger hover:bg-danger-soft"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{deletingId === res.id ? "Deleting..." : "Delete"}</span>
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
      </div>

      <Modal
        open={Boolean(editTarget)}
        onClose={() => {
          if (!updating) setEditTarget(null);
        }}
        title="Edit Study Material"
      >
        <form onSubmit={handleUpdate} className="flex flex-col gap-4">
          <Input
            label="Resource Title"
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            placeholder="Enter study material title"
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Class"
              value={editClassId}
              onChange={(e) => setEditClassId(e.target.value)}
              options={editClassOptions}
            />
            <Select
              label="Material Type"
              value={editType}
              onChange={(e) => setEditType(e.target.value)}
              options={editTypeOptions}
            />
          </div>
          <FileUpload
            title={editFile ? editFile.name : "Replace file (optional)"}
            subtitle="Leave empty to keep existing uploaded file"
            accept=".pdf,.ppt,.pptx,.doc,.docx,.png,.jpg"
            onFileSelected={(_name, file) => setEditFile(file ?? null)}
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
        title="Delete Study Material"
        description={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.title}"? Students will no longer be able to access this resource.`
            : ""
        }
        confirmLabel="Delete Material"
      />
    </AppShell>
  );
}
