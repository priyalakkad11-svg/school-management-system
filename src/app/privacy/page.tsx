import type { Metadata } from "next";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Card, StatusBadge } from "@/components/ui/primitives";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "Multi-tenant SaaS privacy notice covering tenant data isolation, guardian consent, and student record protection across EduCore School ERP.",
};

export default function PrivacyPolicyPage() {
  return (
    <PublicLayout>
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 flex flex-col gap-6">
        <span className="self-start">
          <StatusBadge tone="warning">NEEDS LEGAL REVIEW — Data Protection</StatusBadge>
        </span>
        <h1 className="text-3xl font-bold text-ink">Privacy Policy (Multi-School SaaS Platform)</h1>
        <Card className="p-6 flex flex-col gap-4 text-sm text-ink-secondary leading-relaxed">
          <p>
            <strong>Draft Notice (NEEDS LEGAL REVIEW before commercial launch):</strong> EduCore operates
            as a multi-tenant Software-as-a-Service (SaaS) platform where each subscribing school is
            strictly isolated via PostgreSQL Row-Level Security (`school_id` boundaries) and
            tenant-prefixed private storage buckets.
          </p>
          <p>
            Subscribing schools act as Data Fiduciaries for their students, guardians, faculty, and
            staff. Guardian consent flags (`consent_sms`, `consent_whatsapp`, `consent_email`) and
            timestamped consent logs are recorded per school. No student personal information is sold
            or shared with third-party advertisers.
          </p>
          <p>
            Platform support access (&ldquo;View as School&rdquo;) is time-limited, read-only by
            default, initiated only with a recorded support ticket reason, and logged permanently in
            platform audit logs. Parents and school staff may request correction, export, or
            archival retention review through their respective School Administration office.
          </p>
        </Card>
      </section>
    </PublicLayout>
  );
}

