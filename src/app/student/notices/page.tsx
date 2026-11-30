import { AppShell } from "@/components/layout/AppShell";
import { Card, StatusBadge } from "@/components/ui/primitives";
import {
  listPortalAcademicDataAction,
  listPortalExtraDataAction,
} from "@/app/actions/academics-finance.actions";

export default async function StudentNoticesPage() {
  const [acad, extra] = await Promise.all([
    listPortalAcademicDataAction(),
    listPortalExtraDataAction(),
  ]);
  const notices = acad.ok && acad.data ? acad.data.notices : [];
  const holidays = extra.ok && extra.data ? extra.data.holidays : [];

  return (
    <AppShell
      role="student"
      title="School Notices & Events Calendar"
      subtitle="Official school circulars, exam notifications, and upcoming holidays"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 flex flex-col gap-4">
          {notices.map((n) => (
            <Card key={n.id} className="p-5 flex flex-col gap-2">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-base font-bold text-ink">{n.title}</h2>
                <StatusBadge tone={n.category === "Event" ? "primary" : "info"}>
                  {n.category}
                </StatusBadge>
              </div>
              <div className="text-xs font-semibold text-brand">
                {new Date(n.published_at).toLocaleDateString("en-IN")}
              </div>
              <p className="text-sm text-ink-secondary">{n.body}</p>
            </Card>
          ))}
        </div>

        <Card className="lg:col-span-4 p-6 flex flex-col gap-3">
          <h2 className="text-base font-bold text-ink">Upcoming Holidays</h2>
          <ul className="flex flex-col gap-2.5 text-sm text-ink-secondary">
            {holidays.map((h) => (
              <li key={h.id}>
                {h.holiday_date} — {h.title}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </AppShell>
  );
}

