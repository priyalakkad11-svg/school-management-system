"use client";

import React from "react";
import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, Input, Select, StatusBadge, Textarea } from "@/components/ui/primitives";
import { Modal, useToast } from "@/components/ui/overlays";
import { getLiveFeeTransactionsAction, getLiveStudentsAction } from "@/app/actions/live-data.actions";
import {
  collectStudentFeeAction,
  issueFeeRefundAction,
  listFeeRefundsAction,
} from "@/app/actions/academics-finance.actions";
import { formatInr } from "@/lib/utils";
import type { FeeTransaction, Student } from "@/types/domain";

interface RefundLedgerRow {
  id: string;
  receiptId: string;
  receiptNo: string;
  studentName: string;
  amountInr: number;
  reason: string;
  refundedAt: string;
}

function mapRefundRows(rows: NonNullable<Awaited<ReturnType<typeof listFeeRefundsAction>>["data"]>): RefundLedgerRow[] {
  return rows.map((r) => {
    const rcp = Array.isArray(r.fee_receipts) ? r.fee_receipts[0] : r.fee_receipts;
    const stu = Array.isArray(r.students) ? r.students[0] : r.students;
    return {
      id: r.id,
      receiptId: r.receipt_id,
      receiptNo: rcp?.receipt_number ?? "RCP",
      studentName: stu ? `${stu.full_name} (${stu.admission_no})` : "Student",
      amountInr: Number(r.amount_inr),
      reason: r.reason,
      refundedAt: new Date(r.refunded_at).toLocaleDateString("en-IN"),
    };
  });
}

export default function FeeCollectionPage() {
  const { showToast } = useToast();
  const [students, setStudents] = React.useState<Student[]>([]);
  const [txns, setTxns] = React.useState<FeeTransaction[]>([]);
  const [refunds, setRefunds] = React.useState<RefundLedgerRow[]>([]);
  const [studentId, setStudentId] = React.useState("");
  const [mode, setMode] = React.useState<"Cash" | "UPI" | "Bank Transfer" | "Cheque" | "Card">("UPI");
  const [amount, setAmount] = React.useState("");
  const [reference, setReference] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const [refundTarget, setRefundTarget] = React.useState<FeeTransaction | null>(null);
  const [refundAmount, setRefundAmount] = React.useState("");
  const [refundReason, setRefundReason] = React.useState("");
  const [refundBusy, setRefundBusy] = React.useState(false);

  const refreshAll = React.useCallback(async () => {
    const [freshStu, freshFees, refundRes] = await Promise.all([
      getLiveStudentsAction(),
      getLiveFeeTransactionsAction(),
      listFeeRefundsAction(),
    ]);
    setStudents(freshStu);
    setTxns(freshFees);
    if (refundRes.ok && refundRes.data) {
      setRefunds(mapRefundRows(refundRes.data));
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    void Promise.all([
      getLiveStudentsAction(),
      getLiveFeeTransactionsAction(),
      listFeeRefundsAction(),
    ]).then(([stu, fees, refundRes]) => {
      if (!active) return;
      setStudents(stu);
      setTxns(fees);
      if (refundRes.ok && refundRes.data) {
        setRefunds(mapRefundRows(refundRes.data));
      }
      const defaulter = stu.find((s) => s.feeDueAmount > 0) ?? stu[0];
      if (defaulter) {
        setStudentId(defaulter.id);
        setAmount(defaulter.feeDueAmount > 0 ? String(defaulter.feeDueAmount) : "");
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const refundedByReceipt = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const rf of refunds) {
      map.set(rf.receiptId, (map.get(rf.receiptId) ?? 0) + rf.amountInr);
    }
    return map;
  }, [refunds]);

  const latestPaid = txns.find((t) => t.status === "Paid");

  const handleCollect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentId) {
      showToast("Select a student first.", "warning");
      return;
    }
    setBusy(true);
    try {
      const res = await collectStudentFeeAction({
        studentId,
        amountInr: Number(amount) || 0,
        paymentMode: mode,
        referenceNo: reference,
      });
      if (!res.ok || !res.data) {
        showToast(res.error ?? "Fee collection failed.", "warning");
        return;
      }
      showToast(`Collected ${formatInr(Number(amount) || 0)} — Receipt ${res.data.receiptNumber} issued.`);
      await refreshAll();
    } finally {
      setBusy(false);
    }
  };

  const openRefundModal = (tx: FeeTransaction) => {
    const already = refundedByReceipt.get(tx.id) ?? 0;
    const remaining = Math.max(0, tx.netPaid - already);
    setRefundTarget(tx);
    setRefundAmount(String(remaining));
    setRefundReason("");
  };

  const handleIssueRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundTarget) return;
    setRefundBusy(true);
    try {
      const res = await issueFeeRefundAction({
        receiptId: refundTarget.id,
        amountInr: Number(refundAmount) || 0,
        reason: refundReason,
      });
      if (!res.ok) {
        showToast(res.error ?? "Unable to issue fee refund.", "warning");
        return;
      }
      showToast(
        `Audited refund of ${formatInr(Number(refundAmount) || 0)} recorded against ${refundTarget.receiptNo}.`,
        "success",
      );
      setRefundTarget(null);
      await refreshAll();
    } finally {
      setRefundBusy(false);
    }
  };

  return (
    <AppShell
      role="admin"
      title="Fee Counter & Online Collection"
      subtitle="Accept counter cash/cheque/UPI payments, generate gapless GST-compliant receipts, and issue audited refunds"
      actions={
        <Link href={latestPaid ? `/admin/fees/receipt?id=${encodeURIComponent(latestPaid.id)}` : "/admin/fees/receipt"}>
          <Button variant="outline">Print Latest Receipt</Button>
        </Link>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-5 p-6">
          <form onSubmit={handleCollect} className="flex flex-col gap-4">
            <h2 className="text-lg font-bold text-ink">Record Fee Payment</h2>
            <Select
              label="Select Student"
              value={studentId}
              onChange={(e) => {
                const id = e.target.value;
                setStudentId(id);
                const match = students.find((s) => s.id === id);
                if (match && match.feeDueAmount > 0) setAmount(String(match.feeDueAmount));
              }}
              options={students.map((s) => ({
                label: `${s.admissionId} (${s.name} • ₹${s.feeDueAmount} Due)`,
                value: s.id,
              }))}
            />
            <Select
              label="Payment Mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as typeof mode)}
              options={[
                { label: "UPI (GPay / Razorpay)", value: "UPI" },
                { label: "Bank Transfer (NEFT)", value: "Bank Transfer" },
                { label: "Card / POS Counter", value: "Card" },
                { label: "Cash Counter", value: "Cash" },
                { label: "Cheque", value: "Cheque" },
              ]}
            />
            <Input label="Net Payable (INR)" type="number" placeholder="Enter fee amount in INR" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <Input label="Transaction / Cheque Ref" placeholder="Enter UTR, cheque, or reference no." value={reference} onChange={(e) => setReference(e.target.value)} />
            <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy}>
              {busy ? "Issuing Receipt..." : "Confirm & Generate Receipt"}
            </Button>
          </form>
        </Card>

        <Card className="lg:col-span-7 p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-ink">Recent Fee Counter Receipts &amp; Ledger</h2>
            <span className="text-xs text-ink-muted">{txns.length} entries</span>
          </div>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Recent fee receipts">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-subtle border-b border-line">
                  <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Receipt No</th>
                  <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Student</th>
                  <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Amount</th>
                  <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Mode</th>
                  <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Status</th>
                  <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {txns.map((tx) => {
                  const refundedAmt = refundedByReceipt.get(tx.id) ?? 0;
                  const canRefund = tx.status === "Paid" && refundedAmt < tx.netPaid;
                  return (
                    <tr key={tx.id}>
                      <td className="py-3 px-3 text-sm font-bold text-brand">
                        {tx.status === "Paid" ? (
                          <Link href={`/admin/fees/receipt?id=${encodeURIComponent(tx.id)}`} className="hover:underline">
                            {tx.receiptNo}
                          </Link>
                        ) : (
                          <span className="text-ink-secondary">{tx.receiptNo}</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-sm text-ink">{tx.studentName}</td>
                      <td className="py-3 px-3 text-sm font-medium text-ink">{formatInr(tx.netPaid || tx.amount)}</td>
                      <td className="py-3 px-3 text-sm text-ink-secondary">{tx.mode}</td>
                      <td className="py-3 px-3">
                        <StatusBadge
                          tone={
                            refundedAmt >= tx.netPaid && tx.status === "Paid"
                              ? "info"
                              : tx.status === "Paid"
                                ? "success"
                                : tx.status === "Due"
                                  ? "warning"
                                  : "danger"
                          }
                        >
                          {refundedAmt > 0 && tx.status === "Paid"
                            ? refundedAmt >= tx.netPaid
                              ? "Refunded"
                              : `Refund ₹${refundedAmt}`
                            : tx.status}
                        </StatusBadge>
                      </td>
                      <td className="py-3 px-3 text-right">
                        {canRefund ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => openRefundModal(tx)}
                          >
                            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Refund</span>
                          </Button>
                        ) : tx.status === "Paid" ? (
                          <Link
                            href={`/admin/fees/receipt?id=${encodeURIComponent(tx.id)}`}
                            className="text-xs font-semibold text-brand hover:underline"
                          >
                            View Receipt
                          </Link>
                        ) : (
                          <span className="text-xs text-ink-muted">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Card className="p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-ink">Audited Fee Refunds Register</h2>
            <p className="text-xs text-ink-secondary">Every fee refund requires an admin audit reason and is logged permanently</p>
          </div>
          <span className="text-xs text-ink-muted">{refunds.length} refund(s)</span>
        </div>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Fee refunds register">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Receipt No</th>
                <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Student</th>
                <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Refunded Amount</th>
                <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Audit Reason</th>
                <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {refunds.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-5 text-center text-sm text-ink-muted">
                    No fee refunds issued yet.
                  </td>
                </tr>
              ) : (
                refunds.map((rf) => (
                  <tr key={rf.id}>
                    <td className="py-3 px-3 text-sm font-semibold text-brand">
                      <Link href={`/admin/fees/receipt?id=${encodeURIComponent(rf.receiptId)}`} className="hover:underline">
                        {rf.receiptNo}
                      </Link>
                    </td>
                    <td className="py-3 px-3 text-sm text-ink">{rf.studentName}</td>
                    <td className="py-3 px-3 text-sm font-semibold text-danger">{formatInr(rf.amountInr)}</td>
                    <td className="py-3 px-3 text-sm text-ink-secondary">{rf.reason}</td>
                    <td className="py-3 px-3 text-sm text-ink-muted">{rf.refundedAt}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={Boolean(refundTarget)}
        onClose={() => {
          if (!refundBusy) setRefundTarget(null);
        }}
        title={refundTarget ? `Issue Audited Refund — ${refundTarget.receiptNo}` : "Issue Fee Refund"}
      >
        {refundTarget ? (
          <form onSubmit={handleIssueRefund} className="flex flex-col gap-4">
            <div className="rounded-md bg-subtle p-3 text-xs text-ink-secondary flex flex-col gap-1">
              <span><strong>Student:</strong> {refundTarget.studentName} ({refundTarget.admissionId})</span>
              <span>
                <strong>Collected:</strong> {formatInr(refundTarget.netPaid)} •{" "}
                <strong>Already Refunded:</strong> {formatInr(refundedByReceipt.get(refundTarget.id) ?? 0)}
              </span>
            </div>
            <Input
              label="Refund Amount (INR)"
              type="number"
              min={1}
              max={Math.max(1, refundTarget.netPaid - (refundedByReceipt.get(refundTarget.id) ?? 0))}
              placeholder="Enter refund amount (INR)"
              value={refundAmount}
              onChange={(e) => setRefundAmount(e.target.value)}
              required
            />
            <Textarea
              label="Audit Reason (Required, min 5 chars)"
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              placeholder="e.g. Duplicate UPI payment reversed after bank reconciliation"
              rows={3}
              required
            />
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button type="button" variant="outline" disabled={refundBusy} onClick={() => setRefundTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="danger" disabled={refundBusy}>
                {refundBusy ? "Recording Refund..." : "Confirm Audited Refund"}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </AppShell>
  );
}
