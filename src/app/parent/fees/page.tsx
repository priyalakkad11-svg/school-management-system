"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, Input, Select, StatusBadge } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/overlays";
import {
  ACTIVE_CHILD_CHANGE_EVENT,
  formatWardOptionLabel,
  pickActiveChildId,
  setStoredActiveChildId,
} from "@/lib/active-child";
import { listPortalAcademicDataAction, payPortalFeeAction } from "@/app/actions/academics-finance.actions";
import { listPortalFeeDemandsAction } from "@/app/actions/partb-billing-payroll.actions";

type AcademicPayload = NonNullable<Awaited<ReturnType<typeof listPortalAcademicDataAction>>["data"]>;
type PortalDemand = NonNullable<Awaited<ReturnType<typeof listPortalFeeDemandsAction>>["data"]>[number];

interface ParentFeeRow {
  id: string;
  studentId: string;
  child: string;
  head: string;
  due: string;
  amountInr: number;
  status: "Due" | "Paid";
}

export default function ParentFeesPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const [rows, setRows] = React.useState<ParentFeeRow[]>([]);
  const [childOptions, setChildOptions] = React.useState<{ label: string; value: string }[]>([]);
  const [selectedStudentId, setSelectedStudentId] = React.useState("");
  const [payAmount, setPayAmount] = React.useState("0");
  const [method, setMethod] = React.useState<"UPI" | "Card" | "NetBanking">("UPI");
  const [upiId, setUpiId] = React.useState("");
  const [paying, setPaying] = React.useState(false);

  const syncCheckoutAmount = React.useCallback((allRows: ParentFeeRow[], stuId: string) => {
    const dueRow = allRows.find((r) => r.studentId === stuId && r.status === "Due");
    setPayAmount(dueRow ? String(dueRow.amountInr) : "0");
  }, []);

  const applyLedgerData = React.useCallback(
    (
      data: AcademicPayload,
      demands: PortalDemand[],
      preferredStudentId?: string,
    ) => {
      const cOpts = data.students.map((s) => ({
        label: formatWardOptionLabel(s),
        value: s.id,
      }));
      const wardLabelMap = new Map(cOpts.map((c) => [c.value, c.label]));
      setChildOptions(cOpts);

      const pendingDemands: ParentFeeRow[] = demands
        .filter((d) => d.status !== "Paid")
        .map((d) => {
          const fsObj = Array.isArray(d.fee_structures) ? d.fee_structures[0] : d.fee_structures;
          const headObj = fsObj?.fee_heads
            ? Array.isArray(fsObj.fee_heads)
              ? fsObj.fee_heads[0]
              : fsObj.fee_heads
            : null;
          const disc = Number(d.concession_inr ?? 0);
          const late = Number(d.late_fee_inr ?? 0);
          const note =
            disc > 0 || late > 0
              ? ` (${[disc > 0 ? `Waiver -₹${disc}` : "", late > 0 ? `Late +₹${late}` : ""].filter(Boolean).join(", ")})`
              : "";
          return {
            id: `dem-${d.id}`,
            studentId: d.student_id,
            child: wardLabelMap.get(d.student_id) ?? "Student",
            head: `${headObj?.name ?? "Fee Demand"} — ${d.billing_period}${note}`,
            due: `Due ${d.due_date}`,
            amountInr: Number(d.net_demand_inr),
            status: "Due",
          };
        });

      const studentWithPendingDemand = new Set(pendingDemands.map((d) => d.studentId));
      const dueRows: ParentFeeRow[] = [
        ...pendingDemands,
        ...data.students
          .filter((s) => Number(s.fee_balance_inr ?? 0) > 0 && !studentWithPendingDemand.has(s.id))
          .map((s) => ({
            id: `due-${s.id}`,
            studentId: s.id,
            child: wardLabelMap.get(s.id) ?? formatWardOptionLabel(s),
            head: "Outstanding Tuition Balance",
            due: "Current Term",
            amountInr: Number(s.fee_balance_inr),
            status: "Due" as const,
          })),
      ];

      const paidRows: ParentFeeRow[] = data.receipts.map((r) => {
        const stu = Array.isArray(r.students) ? r.students[0] : r.students;
        return {
          id: r.id,
          studentId: r.student_id,
          child: wardLabelMap.get(r.student_id) ?? stu?.full_name ?? "Student",
          head: `Receipt ${r.receipt_number} (${r.payment_mode})`,
          due: new Date(r.paid_at).toLocaleDateString("en-IN"),
          amountInr: Number(r.amount_inr),
          status: "Paid",
        };
      });

      const allRows = [...dueRows, ...paidRows];
      setRows(allRows);

      const activeId = pickActiveChildId(
        cOpts.map((c) => c.value),
        preferredStudentId,
      );
      if (activeId) {
        setSelectedStudentId(activeId);
        const bal = data.students.find((s) => s.id === activeId)?.fee_balance_inr;
        if (Number(bal ?? 0) > 0) {
          setPayAmount(String(Number(bal)));
        } else {
          syncCheckoutAmount(allRows, activeId);
        }
      }
    },
    [syncCheckoutAmount],
  );

  const loadLedger = React.useCallback(
    async (preferredStudentId?: string) => {
      const [res, demRes] = await Promise.all([
        listPortalAcademicDataAction(),
        listPortalFeeDemandsAction(),
      ]);
      if (!res.ok || !res.data) return;
      applyLedgerData(res.data, demRes.ok && demRes.data ? demRes.data : [], preferredStudentId);
    },
    [applyLedgerData],
  );

  React.useEffect(() => {
    let active = true;
    void Promise.all([listPortalAcademicDataAction(), listPortalFeeDemandsAction()]).then(
      ([res, demRes]) => {
        if (!active || !res.ok || !res.data) return;
        applyLedgerData(res.data, demRes.ok && demRes.data ? demRes.data : []);
      },
    );
    const onChildChanged = (ev: Event) => {
      const nextId = (ev as CustomEvent<string>).detail;
      if (!nextId) return;
      setSelectedStudentId(nextId);
      setRows((prev) => {
        syncCheckoutAmount(prev, nextId);
        return prev;
      });
    };
    window.addEventListener(ACTIVE_CHILD_CHANGE_EVENT, onChildChanged);
    return () => {
      active = false;
      window.removeEventListener(ACTIVE_CHILD_CHANGE_EVENT, onChildChanged);
    };
  }, [applyLedgerData, syncCheckoutAmount]);

  const handleChildChange = (nextId: string) => {
    setSelectedStudentId(nextId);
    setStoredActiveChildId(nextId);
    syncCheckoutAmount(rows, nextId);
    router.refresh();
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(payAmount) || 0;
    if (!selectedStudentId || amt <= 0) {
      showToast("Select a student and positive payment amount.", "warning");
      return;
    }
    setPaying(true);
    const res = await payPortalFeeAction({
      studentId: selectedStudentId,
      amountInr: amt,
      paymentMode: method,
      referenceNo: upiId,
    });
    setPaying(false);
    if (!res.ok || !res.data) {
      showToast(res.error ?? "Payment failed.", "warning");
      return;
    }
    showToast(
      `Payment of ₹${amt.toLocaleString("en-IN")} successful! Receipt ${res.data.receiptNumber} issued.`,
      "success",
    );
    await loadLedger(selectedStudentId);
    router.refresh();
  };

  const visibleRows = selectedStudentId
    ? rows.filter((r) => r.studentId === selectedStudentId)
    : rows;
  const activeChildLabel =
    childOptions.find((c) => c.value === selectedStudentId)?.label ?? "Linked Ward";
  const totalDue = visibleRows
    .filter((r) => r.status === "Due")
    .reduce((s, r) => s + r.amountInr, 0);

  return (
    <AppShell
      role="parent"
      title="School Fees & Online Payment"
      subtitle="Live fee dues and gapless fee receipts for the selected child"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="w-full sm:w-72">
          <Select
            label="Viewing Child"
            value={selectedStudentId}
            onChange={(e) => handleChildChange(e.target.value)}
            options={childOptions.length ? childOptions : [{ label: "Loading...", value: "" }]}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-8 p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-ink">
              Pending Dues &amp; Paid Receipts — {activeChildLabel}
            </h2>
            <span className="text-xs text-ink-muted">{visibleRows.length} entries</span>
          </div>

          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Child fee ledger">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-subtle border-b border-line">
                  <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Child</th>
                  <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Fee Head / Receipt</th>
                  <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Date / Term</th>
                  <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Amount</th>
                  <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visibleRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-sm text-ink-muted">
                      No fee dues or payment receipts recorded for {activeChildLabel}.
                    </td>
                  </tr>
                ) : (
                  visibleRows.map((row) => (
                    <tr key={row.id} className="hover:bg-subtle/60">
                      <td className="py-3 px-3 text-sm font-semibold text-ink">{row.child}</td>
                      <td className="py-3 px-3 text-sm text-ink-secondary">{row.head}</td>
                      <td className="py-3 px-3 text-sm text-ink-secondary">{row.due}</td>
                      <td className="py-3 px-3 text-sm font-medium text-ink">
                        ₹{row.amountInr.toLocaleString("en-IN")}
                      </td>
                      <td className="py-3 px-3">
                        <StatusBadge tone={row.status === "Paid" ? "success" : "warning"}>
                          {row.status}
                        </StatusBadge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="lg:col-span-4 p-6">
          <form onSubmit={handleCheckout} className="flex flex-col gap-4">
            <h2 className="text-lg font-bold text-ink">Checkout — Online Fee Payment</h2>
            <div className="text-2xl font-bold text-brand">
              Total Outstanding: ₹{totalDue.toLocaleString("en-IN")}
            </div>
            <Input
              label="Amount to Pay (₹)"
              type="number"
              placeholder="Enter amount to pay (INR)"
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
            />
            <Select
              label="Payment Method"
              value={method}
              onChange={(e) => setMethod(e.target.value as "UPI" | "Card" | "NetBanking")}
              options={[
                { label: "UPI (GPay / PhonePe / Paytm)", value: "UPI" },
                { label: "Credit / Debit Card", value: "Card" },
                { label: "NetBanking", value: "NetBanking" },
              ]}
            />
            <Input
              label="UPI ID / Reference"
              placeholder="Enter UPI ID or payment reference"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
            />
            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={paying || !selectedStudentId || Number(payAmount) <= 0}
              className="w-full"
            >
              {paying
                ? "Processing..."
                : `Pay ₹${(Number(payAmount) || 0).toLocaleString("en-IN")} Securely`}
            </Button>
          </form>
        </Card>
      </div>
    </AppShell>
  );
}
