import Link from "next/link";
import { Calendar } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, StatusBadge } from "@/components/ui/primitives";
import { listSchoolHolidaysAction } from "@/app/actions/academics-finance.actions";

export const dynamic = "force-dynamic";

const HOLIDAY_CATEGORIES = new Set(["Gazetted", "Holiday", "Festival", "Vacation"]);

export default async function StudentHolidaysPage() {
  const res = await listSchoolHolidaysAction();
  const allDates = res.ok && res.data ? res.data : [];
  const holidays = allDates.filter((h) => HOLIDAY_CATEGORIES.has(h.category));

  return (
    <AppShell
      role="student"
      title="School Holidays Calendar"
      subtitle="Official gazetted holidays, festival breaks, and scheduled campus vacations"
      actions={
        <Link href="/student/notices">
          <Button variant="outline">Notices &amp; Events</Button>
        </Link>
      }
    >
      <Card className="p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-brand" aria-hidden="true" />
            <h2 className="text-base font-bold text-ink">Official School Holidays</h2>
          </div>
          <span className="text-xs text-ink-muted">{holidays.length} holidays scheduled</span>
        </div>

        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="School holidays table">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Date</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Day</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Holiday / Occasion</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Type</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {holidays.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-sm text-ink-muted">
                    No official holidays published for the current term yet.
                  </td>
                </tr>
              ) : (
                holidays.map((h) => {
                  const dayName = new Date(h.holiday_date).toLocaleDateString("en-IN", {
                    weekday: "long",
                  });
                  return (
                    <tr key={h.id} className="hover:bg-subtle/60">
                      <td className="py-3.5 px-4 text-sm font-medium text-ink whitespace-nowrap">
                        {h.holiday_date}
                      </td>
                      <td className="py-3.5 px-4 text-sm text-ink-secondary whitespace-nowrap">
                        {dayName}
                      </td>
                      <td className="py-3.5 px-4 text-sm font-semibold text-ink">{h.title}</td>
                      <td className="py-3.5 px-4">
                        <StatusBadge tone="success">{h.category}</StatusBadge>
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
