import type { Metadata } from "next";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Card, StatusBadge } from "@/components/ui/primitives";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "Multi-school SaaS subscription terms, role responsibilities, billing lifecycle, and portal acceptable use for EduCore ERP.",
};

export default function TermsPage() {
  return (
    <PublicLayout>
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 flex flex-col gap-6">
        <span className="self-start">
          <StatusBadge tone="warning">NEEDS LEGAL REVIEW — SaaS Terms</StatusBadge>
        </span>
        <h1 className="text-3xl font-bold text-ink">Terms of Service &amp; Portal Use</h1>
        <Card className="p-6 flex flex-col gap-4 text-sm text-ink-secondary leading-relaxed">
          <p>
            <strong>Draft Notice (NEEDS LEGAL REVIEW before commercial launch):</strong> Access to
            EduCore School ERP portals (Platform Super Admin, School Admin, Principal, Teacher,
            Student, Parent, and Staff) is restricted to provisioned school accounts under an active
            or trial SaaS subscription.
          </p>
          <p>
            Subscriptions are billed in INR according to agreed student-count slabs, billing cycle
            (monthly or yearly), and applicable GST. Accounts exceeding grace periods enter
            read-only or suspended mode until payment reconciliation, while preserving existing data
            for export.
          </p>
          <p>
            School administrators are responsible for verifying bulk imports, managing local RBAC
            permissions, and enforcing credential security. All sensitive mutations—including fee
            receipts, refunds, mark unlocks, and certificate issuance—are recorded in audit logs.
          </p>
        </Card>
      </section>
    </PublicLayout>
  );
}

