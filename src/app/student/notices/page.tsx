import Link from "next/link";
import { Calendar } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, StatusBadge } from "@/components/ui/primitives";
import {
  listPortalAcademicDataAction,
  listPortalExtraDataAction,
} from "@/app/actions/academics-finance.actions";
import { getLiveEventsAction } from "@/app/actions/live-data.actions";

export const dynamic = "force-dynamic";

const HOLIDAY_CATEGORIES = new Set(["Gazetted", "Holiday", "Festival", "Vacation"]);

export default async function StudentNoticesPage() {
  const [acad, extra, campusEvents] = await Promise.all([
    listPortalAcademicDataAction(),
    listPortalExtraDataAction(),
    getLiveEventsAction(),
  ]);
  const notices = acad.ok && acad.data ? acad.data.notices : [];
  const academicKeyDates = (extra.ok && extra.data ? extra.data.holidays : []).filter(
    (h) => !HOLIDAY_CATEGORIES.has(h.category),
  );

  const eventItems = [
    ...campusEvents.map((ev) => ({
      id: `campus-${ev.id}`,
      date: ev.eventDate,
      title: ev.title,
      badge: ev.category || "Event",
      meta: ev.location,
    })),
    ...academicKeyDates
      .filter((d) => !campusEvents.some((ev) => ev.title === d.title && ev.eventDate === d.holiday_date))
      .map((d) => ({
        id: `key-${d.id}`,
        date: d.holiday_date,
        title: d.title,
        badge: d.category,
        meta: "Campus Academic Calendar",
      })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <AppShell
      role="student"
      title="School Notices & Events Calendar"
      subtitle="Official school circulars, exam notifications, and upcoming campus events"
      actions={
        <Link href="/student/holidays">
          <Button variant="outline">
            <Calendar className="w-4 h-4" aria-hidden="true" />
            <span>Holidays Calendar</span>
          </Button>
        </Link>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 flex flex-col gap-4">
          {notices.length === 0 ? (
            <Card className="p-6 text-sm text-ink-muted">No school circulars published yet.</Card>
          ) : (
            notices.map((n) => (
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
            ))
          )}
        </div>

        <Card className="lg:col-span-4 p-6 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-ink">Upcoming Events &amp; Key Dates</h2>
            <span className="text-xs text-ink-muted">{eventItems.length}</span>
          </div>
          {eventItems.length === 0 ? (
            <p className="text-sm text-ink-muted">No upcoming events scheduled.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {eventItems.map((ev) => (
                <li key={ev.id} className="border-b border-line last:border-b-0 pb-2.5 last:pb-0">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold text-ink">{ev.title}</span>
                    <StatusBadge tone="primary">{ev.badge}</StatusBadge>
                  </div>
                  <div className="text-xs text-ink-secondary pt-0.5">
                    {ev.date} • {ev.meta}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="pt-2 border-t border-line">
            <Link href="/student/holidays" className="text-xs font-semibold text-brand hover:underline">
              View School Holidays Calendar →
            </Link>
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
