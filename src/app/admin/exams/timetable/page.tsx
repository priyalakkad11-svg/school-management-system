"use client";

import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, Input, Select, StatusBadge } from "@/components/ui/primitives";
import { Modal, useToast } from "@/components/ui/overlays";
import {
  addExamScheduleAction,
  listPortalAcademicDataAction,
  listPortalExtraDataAction,
} from "@/app/actions/academics-finance.actions";

interface ScheduleRow {
  id: string;
  exam_date: string;
  start_time: string;
  max_marks: number;
  room_no: string;
  exams?: { name: string } | { name: string }[] | null;
  subjects?: { name: string; code?: string } | { name: string; code?: string }[] | null;
  school_classes?: { name: string } | { name: string }[] | null;
}

export default function AdminExamTimetablePage() {
  const { showToast } = useToast();
  const [schedules, setSchedules] = React.useState<ScheduleRow[]>([]);
  const [exams, setExams] = React.useState<{ id: string; name: string }[]>([]);
  const [classes, setClasses] = React.useState<{ id: string; name: string }[]>([]);
  const [subjects, setSubjects] = React.useState<{ id: string; name: string }[]>([]);

  const [open, setOpen] = React.useState(false);
  const [examId, setExamId] = React.useState("");
  const [classId, setClassId] = React.useState("");
  const [subjectId, setSubjectId] = React.useState("");
  const [examDate, setExamDate] = React.useState("");
  const [startTime, setStartTime] = React.useState("");
  const [roomNo, setRoomNo] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const load = React.useCallback(async () => {
    const [acad, extra] = await Promise.all([
      listPortalAcademicDataAction(),
      listPortalExtraDataAction(),
    ]);
    if (acad.ok && acad.data) {
      setExams(acad.data.exams as { id: string; name: string }[]);
      setClasses(acad.data.classes as { id: string; name: string }[]);
      setSubjects(acad.data.subjects as { id: string; name: string }[]);
      if (acad.data.exams[0]) setExamId((p) => p || acad.data.exams[0].id);
      if (acad.data.classes[0]) setClassId((p) => p || acad.data.classes[0].id);
      if (acad.data.subjects[0]) setSubjectId((p) => p || acad.data.subjects[0].id);
    }
    if (extra.ok && extra.data) {
      setSchedules(extra.data.schedules as ScheduleRow[]);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    void Promise.all([listPortalAcademicDataAction(), listPortalExtraDataAction()]).then(
      ([acad, extra]) => {
        if (!active) return;
        if (acad.ok && acad.data) {
          setExams(acad.data.exams as { id: string; name: string }[]);
          setClasses(acad.data.classes as { id: string; name: string }[]);
          setSubjects(acad.data.subjects as { id: string; name: string }[]);
          if (acad.data.exams[0]) setExamId((p) => p || acad.data.exams[0].id);
          if (acad.data.classes[0]) setClassId((p) => p || acad.data.classes[0].id);
          if (acad.data.subjects[0]) setSubjectId((p) => p || acad.data.subjects[0].id);
        }
        if (extra.ok && extra.data) {
          setSchedules(extra.data.schedules as ScheduleRow[]);
        }
      },
    );
    return () => {
      active = false;
    };
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!examId || !classId || !subjectId) {
      showToast("Select examination, class, and subject.", "warning");
      return;
    }
    setSaving(true);
    const res = await addExamScheduleAction({
      examId,
      classId,
      subjectId,
      examDate,
      startTime,
      maxMarks: 100,
      roomNo,
    });
    setSaving(false);
    if (!res.ok) {
      showToast(res.error ?? "Unable to schedule exam paper.", "warning");
      return;
    }
    showToast("Subject paper added to examination date sheet.");
    setOpen(false);
    await load();
  };

  return (
    <AppShell
      role="admin"
      title="Examination Date Sheet"
      subtitle="Room allocations, invigilation schedules, and subject paper timings synced with Admit Cards"
      actions={
        <Button variant="primary" onClick={() => setOpen(true)}>
          + Schedule Subject Paper
        </Button>
      }
    >
      <Card className="p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-ink">Scheduled Papers</h2>
          <span className="text-xs text-ink-muted">{schedules.length} entries</span>
        </div>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Exam timetable table">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Date</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Examination</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Class</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Subject</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Time</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Room</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {schedules.map((s) => {
                const ex = Array.isArray(s.exams) ? s.exams[0]?.name : s.exams?.name;
                const cls = Array.isArray(s.school_classes) ? s.school_classes[0]?.name : s.school_classes?.name;
                const sub = Array.isArray(s.subjects) ? s.subjects[0] : s.subjects;
                return (
                  <tr key={s.id}>
                    <td className="py-3 px-4 text-sm font-semibold text-ink">{s.exam_date}</td>
                    <td className="py-3 px-4 text-sm text-ink-secondary">{ex ?? "Exam"}</td>
                    <td className="py-3 px-4 text-sm text-ink-secondary">{cls ?? "Class"}</td>
                    <td className="py-3 px-4 text-sm font-medium text-ink">
                      {sub?.name ?? "Subject"} {sub?.code ? `(${sub.code})` : ""}
                    </td>
                    <td className="py-3 px-4 text-sm text-ink-secondary">{s.start_time}</td>
                    <td className="py-3 px-4">
                      <StatusBadge tone="info">{s.room_no}</StatusBadge>
                    </td>
                  </tr>
                );
              })}
              {schedules.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 px-4 text-sm text-ink-muted">
                    No papers scheduled yet. Click &quot;Schedule Subject Paper&quot; to add one.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Schedule Exam Paper">
        <form onSubmit={handleAdd} className="flex flex-col gap-3">
          <Select
            label="Examination"
            value={examId}
            onChange={(e) => setExamId(e.target.value)}
            options={exams.map((e) => ({ label: e.name, value: e.id }))}
          />
          <Select
            label="Class"
            value={classId}
            onChange={(e) => setClassId(e.target.value)}
            options={classes.map((c) => ({ label: c.name, value: c.id }))}
          />
          <Select
            label="Subject"
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            options={subjects.map((s) => ({ label: s.name, value: s.id }))}
          />
          <Input label="Exam Date" type="date" required value={examDate} onChange={(e) => setExamDate(e.target.value)} />
          <Input label="Start Time" placeholder="Enter start time (e.g., 09:00 AM)" required value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          <Input label="Room / Hall" placeholder="Enter room or hall (e.g., Exam Hall A)" required value={roomNo} onChange={(e) => setRoomNo(e.target.value)} />
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? "Scheduling..." : "Save Exam Date Sheet Entry"}
          </Button>
        </form>
      </Modal>
    </AppShell>
  );
}
