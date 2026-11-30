import { cookies } from "next/headers";
import { AppShell } from "@/components/layout/AppShell";
import { Card, StatusBadge } from "@/components/ui/primitives";
import { ACTIVE_CHILD_STORAGE_KEY } from "@/lib/active-child";
import { listPortalAcademicDataAction } from "@/app/actions/academics-finance.actions";

export const dynamic = "force-dynamic";

export default async function ParentHomeworkPage() {
  const [cookieStore, res] = await Promise.all([cookies(), listPortalAcademicDataAction()]);
  const storedChildId = cookieStore.get(ACTIVE_CHILD_STORAGE_KEY)?.value ?? "";
  const students = res.ok && res.data ? res.data.students : [];
  const activeWard = students.find((s) => s.id === storedChildId) ?? students[0] ?? null;

  const allHomework = res.ok && res.data ? res.data.homework : [];
  const homework = activeWard
    ? allHomework.filter((h) => h.class_id === activeWard.class_id)
    : allHomework;

  const allSubs = res.ok && res.data ? res.data.submissions : [];
  const wardSubs = activeWard
    ? allSubs.filter((s) => s.student_id === activeWard.id)
    : allSubs;
  const subMap = new Map(wardSubs.map((s) => [s.assignment_id, s]));

  return (
    <AppShell
      role="parent"
      title="Child Homework & Submission Status"
      subtitle="Monitor daily homework deadlines, upload progress, and teacher remarks"
    >
      <Card className="p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-ink">
            Ward Homework &amp; Submission Tracker
            {activeWard ? ` — ${activeWard.full_name}` : ""}
          </h2>
          <span className="text-xs text-ink-muted">{homework.length} entries</span>
        </div>

        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Child homework tracker">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Subject</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Assignment Title</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Due Date</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Status</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {homework.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-sm text-ink-muted">
                    No homework assignments assigned for {activeWard ? activeWard.full_name : "this ward"}.
                  </td>
                </tr>
              ) : (
                homework.map((hw) => {
                  const subObj = Array.isArray(hw.subjects) ? hw.subjects[0] : hw.subjects;
                  const submission = subMap.get(hw.id);
                  const status = submission?.status ?? "Pending";
                  return (
                    <tr key={hw.id} className="hover:bg-subtle/60">
                      <td className="py-3.5 px-4 text-sm font-semibold text-ink">
                        {subObj?.name ?? "General"}
                      </td>
                      <td className="py-3.5 px-4 text-sm text-ink">{hw.title}</td>
                      <td className="py-3.5 px-4 text-sm text-ink-secondary">{hw.due_date}</td>
                      <td className="py-3.5 px-4">
                        <StatusBadge
                          tone={status === "Graded" ? "success" : status === "Submitted" ? "info" : "warning"}
                        >
                          {status}
                        </StatusBadge>
                      </td>
                      <td className="py-3.5 px-4 text-sm font-medium text-ink">
                        {submission?.score != null ? `${submission.score} / ${hw.max_score}` : "—"}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </AppShell>
  );
}
