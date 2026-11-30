import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, StatusBadge } from "@/components/ui/primitives";
import { listPortalExtraDataAction } from "@/app/actions/academics-finance.actions";

export default async function TeacherClassesPage() {
  const extra = await listPortalExtraDataAction();
  const assignments = extra.ok && extra.data ? extra.data.assignments : [];

  return (
    <AppShell
      role="teacher"
      title="My Assigned Classes"
      subtitle="Subject sections, weekly periods, attendance averages, and quick rosters"
    >
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {assignments.map((a) => {
          const cls = Array.isArray(a.school_classes) ? a.school_classes[0] : a.school_classes;
          const sub = Array.isArray(a.subjects) ? a.subjects[0] : a.subjects;
          return (
            <Card key={a.id} className="p-6 flex flex-col justify-between gap-4">
              <div className="flex flex-col gap-2">
                <span className="self-start">
                  <StatusBadge tone="primary">{cls?.strength ?? 0} Students</StatusBadge>
                </span>
                <h2 className="text-lg font-bold text-ink pt-1">
                  {cls?.name ?? "Class"}–{a.section_name}{a.is_class_teacher ? " (Class Teacher)" : ""}
                </h2>
                <p className="text-sm text-ink-secondary">
                  {sub?.name ?? "Subject"} • {a.periods_per_week} hrs/wk
                </p>
                <p className="text-xs font-semibold text-success">Synced with Timetable</p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <Link href="/teacher/attendance">
                  <Button variant="primary" size="sm">
                    Mark Attendance
                  </Button>
                </Link>
                <Link href="/teacher/students">
                  <Button variant="outline" size="sm">
                    Students
                  </Button>
                </Link>
              </div>
            </Card>
          );
        })}
      </div>
    </AppShell>
  );
}

