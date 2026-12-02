import Link from "next/link";
import { PrintView } from "@/components/templates/PrintView";
import { Button, StatusBadge } from "@/components/ui/primitives";
import { FinanceService } from "@/services/school.service";
import { createAdminClient } from "@/lib/supabase/admin";
import { getTenantSession } from "@/lib/tenant-context";
import { formatInr } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function FeeReceiptPrintPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; receipt?: string }>;
}) {
  const { id, receipt } = await searchParams;
  const [ctx, all] = await Promise.all([getTenantSession(), FinanceService.listTransactions()]);
  const paidReceipts = all.filter((item) => item.status === "Paid");

  const requestedQuery = id?.trim() || receipt?.trim() || "";
  const tx = requestedQuery
    ? paidReceipts.find(
        (r) => (id && r.id === id) || (receipt && r.receiptNo === receipt),
      ) ?? null
    : paidReceipts[0] ?? null;

  let refundedTotal = 0;
  if (tx && ctx) {
    const admin = createAdminClient();
    const { data: refunds } = await admin
      .from("fee_refunds")
      .select("amount_inr")
      .eq("school_id", ctx.schoolId)
      .eq("receipt_id", tx.id);
    refundedTotal = (refunds ?? []).reduce((sum, rf) => sum + Number(rf.amount_inr ?? 0), 0);
  }

  if (!tx) {
    return (
      <PrintView
        role="admin"
        title="Official Fee Payment Receipt"
        subtitle={requestedQuery ? `No receipt found matching "${requestedQuery}"` : "No fee receipts issued yet"}
        documentHeading="FEE RECEIPT NOT FOUND"
        documentSubheading={`${ctx?.schoolName ?? "EduCore School"} • Gapless Fee Counter`}
        backHref="/admin/fees/collect"
      >
        <div className="flex flex-col items-start gap-4 text-sm text-ink-secondary">
          <p>
            {requestedQuery
              ? "The requested receipt ID or receipt number does not match any active payment receipt in your school."
              : "Collect a fee payment from the Fee Counter to generate a printable gapless receipt."}
          </p>
          <Link href="/admin/fees/collect">
            <Button variant="primary">Go to Fee Counter</Button>
          </Link>
        </div>
      </PrintView>
    );
  }

  const netSettled = Math.max(0, tx.netPaid - refundedTotal);

  return (
    <PrintView
      role="admin"
      title="Official Fee Payment Receipt"
      subtitle={`Receipt #${tx.receiptNo} • Date: ${tx.date}`}
      documentHeading={`FEE RECEIPT — ${tx.receiptNo}`}
      documentSubheading={`${ctx?.schoolName ?? "EduCore School"} • Gapless Official Fee Receipt`}
      backHref="/admin/fees/collect"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm border-b border-line pb-4">
        <div>
          <div className="text-ink-secondary">Received From</div>
          <div className="font-bold text-ink">{tx.studentName} ({tx.admissionId})</div>
          <div className="text-xs text-ink-secondary">Class {tx.className}</div>
        </div>
        <div className="sm:text-right">
          <div className="text-ink-secondary">Payment Mode &amp; Date</div>
          <div className="font-bold text-ink">{tx.mode} • {tx.date}</div>
          <div className="pt-1">
            <StatusBadge tone={refundedTotal > 0 ? "info" : "success"}>
              {refundedTotal >= tx.netPaid
                ? "Refunded in Full"
                : refundedTotal > 0
                  ? `Partially Refunded (${formatInr(refundedTotal)})`
                  : tx.status}
            </StatusBadge>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-2 text-sm">
        <div className="flex justify-between py-2 border-b border-line">
          <span>{tx.feeHead}</span>
          <span className="font-semibold">{formatInr(tx.amount)}</span>
        </div>
        {tx.discount > 0 ? (
          <div className="flex justify-between py-2 border-b border-line text-success">
            <span>Concession / Scholarship Waiver</span>
            <span className="font-semibold">- {formatInr(tx.discount)}</span>
          </div>
        ) : (
          <div className="flex justify-between py-2 border-b border-line text-ink-muted">
            <span>Concession / Waiver Applied</span>
            <span>₹0</span>
          </div>
        )}
        <div className="flex justify-between py-2 border-b border-line font-semibold text-ink">
          <span>Total Collected</span>
          <span>{formatInr(tx.netPaid)}</span>
        </div>
        {refundedTotal > 0 ? (
          <div className="flex justify-between py-2 border-b border-line text-danger">
            <span>Audited Fee Refund Issued</span>
            <span className="font-semibold">- {formatInr(refundedTotal)}</span>
          </div>
        ) : null}
        <div className="flex justify-between pt-2 text-base font-bold text-ink">
          <span>Net Retained Amount</span>
          <span>{formatInr(netSettled)}</span>
        </div>
      </div>
    </PrintView>
  );
}
