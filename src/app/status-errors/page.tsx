import Link from "next/link";
import { AlertTriangle, ShieldAlert } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, StatusBadge } from "@/components/ui/primitives";

const STATUS_CARDS = [
  {
    badge: "Error 404",
    tone: "info" as const,
    code: "404",
    title: "Page Not Found",
    description:
      "The requested student record or report URL does not exist or has been archived.",
    cta: "Return to Dashboard",
    href: "/admin",
  },
  {
    badge: "Error 403",
    tone: "danger" as const,
    code: "403",
    title: "Access Denied",
    description:
      "Your current role does not have permission to access this module or tenant resource.",
    cta: "Request Access",
    href: "/help",
  },
  {
    badge: "Error 500",
    tone: "warning" as const,
    code: "500",
    title: "Temporary Server Error",
    description:
      "We encountered an unexpected error generating the requested report. Please retry in a moment.",
    cta: "Retry Request",
    href: "/status-errors",
  },
];

const REASON_DETAILS: Record<
  string,
  { badge: string; title: string; description: string }
> = {
  suspended: {
    badge: "Workspace Suspended",
    title: "School Workspace Temporarily Suspended",
    description:
      "This school portal has been suspended by platform administration due to an account or billing hold. Student, parent, teacher, and admin write operations are paused until reactivated.",
  },
  cancelled: {
    badge: "Subscription Cancelled",
    title: "School Subscription Inactive",
    description:
      "This institution's subscription is currently inactive. Contact the EduCore platform team or your school administrator to restore workspace access.",
  },
};

export default async function StatusErrorsShowcasePage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const { reason } = await searchParams;
  const normalizedReason = reason?.trim().toLowerCase() ?? "";
  const reasonInfo = REASON_DETAILS[normalizedReason];

  if (reasonInfo) {
    return (
      <main className="min-h-screen bg-canvas text-ink flex items-center justify-center px-4 py-12">
        <Card className="max-w-lg w-full p-8 flex flex-col items-center text-center gap-5">
          <div className="w-12 h-12 rounded-full bg-danger-soft text-danger inline-flex items-center justify-center">
            {normalizedReason === "suspended" ? (
              <ShieldAlert className="w-6 h-6" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-6 h-6" aria-hidden="true" />
            )}
          </div>
          <StatusBadge tone="danger">{reasonInfo.badge}</StatusBadge>
          <div className="flex flex-col gap-2">
            <h1 className="text-2xl font-bold text-ink">{reasonInfo.title}</h1>
            <p className="text-sm text-ink-secondary leading-relaxed">
              {reasonInfo.description}
            </p>
          </div>
          <div className="w-full rounded-lg border border-line bg-subtle p-4 text-xs text-ink-secondary text-left">
            Data remains safely preserved in isolated tenant storage. No records have been modified.
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Link href="/login">
              <Button variant="primary">Switch Account / Return to Login</Button>
            </Link>
            <Link href="/help">
              <Button variant="outline">Contact Platform Support</Button>
            </Link>
          </div>
        </Card>
      </main>
    );
  }

  return (
    <AppShell
      role="common"
      title="System Status & Error States"
      subtitle="Unified 404, 403, and 500 recovery templates used across all EduCore modules"
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {STATUS_CARDS.map((card) => (
          <Card
            key={card.code}
            className="p-8 text-center flex flex-col items-center justify-between gap-4"
          >
            <div className="flex flex-col items-center gap-3">
              <StatusBadge tone={card.tone}>{card.badge}</StatusBadge>
              <div className="text-4xl font-bold text-ink">{card.code}</div>
              <h2 className="text-lg font-bold text-ink">{card.title}</h2>
              <p className="text-sm text-ink-secondary leading-relaxed">{card.description}</p>
            </div>
            <Link href={card.href} className="pt-2">
              <Button variant="primary">{card.cta}</Button>
            </Link>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}
