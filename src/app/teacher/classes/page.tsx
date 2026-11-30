import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, StatusBadge } from "@/components/ui/primitives";
import { listTeacherAllocationsAndSubsAction } from "@/app/actions/students-staff.actions";

export const dynamic = "force-dynamic";

export default async function TeacherClassesPage() {
  const res = await listTeacherAllocationsAndSubsAction();
  const assignments = res.ok && res.data ? res.data.allocations : [];

  return (
    <AppShell
      role="teacher"
      title="My Assigned Classes"
      subtitle="My subject sections, weekly periods, and quick rosters"
    >
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {assignments.map((a) => {
          const cls = Array.isArray(a.school_classes) ? a.school_classes[0] : a.school_classes;
          const sub = Array.isArray(a.subjects) ? a.subjects[0] : a.subjects;
          return (
            <Card key={a.id} className="p-6 flex flex-col justify-between gap-4">
              <div className="flex flex-col gap-2">
                <span className="self-start">
                  <StatusBadge tone="primary">Weekly Load • {a.periods_per_week} hrs/wk</StatusBadge>
                </span>
                <h2 className="text-lg font-bold text-ink pt-1">
                  {cls?.name ?? "Class"}–{a.section_name}{a.is_class_teacher ? " (Class Teacher)" : ""}
                </h2>
                <p className="text-sm text-ink-secondary">
                  {sub?.name ?? "Subject"}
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
        {assignments.length === 0 ? (
          <Card className="p-6 text-sm text-ink-muted md:col-span-2">
            No subject classes allocated to your account yet.
          </Card>
        ) : null}
      </div>
    </AppShell>
  );
}
