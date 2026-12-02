"use client";

import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, StatCard, StatusBadge } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/overlays";
import { listPortalAcademicDataAction, payPortalFeeAction } from "@/app/actions/academics-finance.actions";
import { listPortalFeeDemandsAction } from "@/app/actions/partb-billing-payroll.actions";

interface FeeRow {
  id: string;
  title: string;
  date: string;
  amountInr: number;
  mode: string;
  status: "Paid" | "Due Soon";
  receipt: string;
  meta?: string;
}

type AcademicPayload = NonNullable<
  Awaited<ReturnType<typeof listPortalAcademicDataAction>>["data"]
>;
type DemandRow = NonNullable<
  Awaited<ReturnType<typeof listPortalFeeDemandsAction>>["data"]
>[number];

function buildStudentFeeRows(data: AcademicPayload, demands: DemandRow[]): FeeRow[] {
  const stu = data.students[0];
  const demandRows: FeeRow[] = demands.map((d) => {
    const fsObj = Array.isArray(d.fee_structures) ? d.fee_structures[0] : d.fee_structures;
    const headObj = fsObj?.fee_heads
      ? Array.isArray(fsObj.fee_heads)
        ? fsObj.fee_heads[0]
        : fsObj.fee_heads
      : null;
    const concession = Number(d.concession_inr ?? 0);
    const late = Number(d.late_fee_inr ?? 0);
    const parts: string[] = [];
    if (concession > 0) parts.push(`Waiver -₹${concession.toLocaleString("en-IN")}`);
    if (late > 0) parts.push(`Late +₹${late.toLocaleString("en-IN")}`);
    return {
      id: `demand-${d.id}`,
      title: `${headObj?.name ?? "Fee Demand"} (${d.billing_period})`,
      date: `Due ${d.due_date}`,
      amountInr: Number(d.net_demand_inr),
      mode: parts.length > 0 ? parts.join(" • ") : "Standard Demand",
      status: d.status === "Paid" ? "Paid" : "Due Soon",
      receipt: d.status === "Paid" ? "Settled" : "Pay Online Now",
    };
  });

  const receiptRows: FeeRow[] = data.receipts.map((r) => ({
    id: r.id,
    title: `Fee Receipt ${r.receipt_number}`,
    date: new Date(r.paid_at).toLocaleDateString("en-IN"),
    amountInr: Number(r.amount_inr),
    mode: r.payment_mode,
    status: "Paid",
    receipt: r.receipt_number,
  }));

  if (stu && Number(stu.fee_balance_inr ?? 0) > 0 && !demandRows.some((d) => d.status === "Due Soon")) {
    receiptRows.unshift({
      id: "current-due",
      title: "Current Term Tuition Balance",
      date: "Current Term",
      amountInr: Number(stu.fee_balance_inr),
      mode: "—",
      status: "Due Soon",
      receipt: "Pay Online Now",
    });
  }

  return [...demandRows.filter((d) => d.status === "Due Soon"), ...receiptRows, ...demandRows.filter((d) => d.status === "Paid")];
}

export default function StudentFeesPage() {
  const { showToast } = useToast();
  const [studentId, setStudentId] = React.useState("");
  const [balanceDue, setBalanceDue] = React.useState(0);
  const [rows, setRows] = React.useState<FeeRow[]>([]);
  const [paying, setPaying] = React.useState(false);

  const loadData = React.useCallback(async () => {
    const [res, demRes] = await Promise.all([
      listPortalAcademicDataAction(),
      listPortalFeeDemandsAction(),
    ]);
    if (!res.ok || !res.data) return;
    const stu = res.data.students[0];
    if (stu) {
      setStudentId(stu.id);
      setBalanceDue(Number(stu.fee_balance_inr ?? 0));
    }
    setRows(buildStudentFeeRows(res.data, demRes.ok && demRes.data ? demRes.data : []));
  }, []);

  React.useEffect(() => {
    let active = true;
    void Promise.all([listPortalAcademicDataAction(), listPortalFeeDemandsAction()]).then(
      ([res, demRes]) => {
        if (!active || !res.ok || !res.data) return;
        const stu = res.data.students[0];
        if (stu) {
          setStudentId(stu.id);
          setBalanceDue(Number(stu.fee_balance_inr ?? 0));
        }
        setRows(buildStudentFeeRows(res.data, demRes.ok && demRes.data ? demRes.data : []));
      },
    );
    return () => {
      active = false;
    };
  }, []);

  const handlePayNow = async () => {
    if (!studentId || balanceDue <= 0) return;
    setPaying(true);
    const res = await payPortalFeeAction({
      studentId,
      amountInr: balanceDue,
      paymentMode: "UPI",
    });
    setPaying(false);
    if (!res.ok || !res.data) {
      showToast(res.error ?? "Payment failed.", "warning");
      return;
    }
    showToast(
      `Payment of ₹${balanceDue.toLocaleString("en-IN")} completed! Receipt ${res.data.receiptNumber} generated.`,
      "success",
    );
    await loadData();
  };

  const paidReceipts = rows.filter((r) => r.status === "Paid" && !r.id.startsWith("demand-"));
  const paidTotal = paidReceipts.reduce((sum, r) => sum + r.amountInr, 0);

  return (
    <AppShell
      role="student"
      title="Fees Due & Online Payment"
      subtitle="Itemized fee demands, concessions, late-fee breakdown, and gapless fee receipts"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard title="Total Fee Billed" value={`₹${(paidTotal + balanceDue).toLocaleString("en-IN")}`} delta="Current Academic Year" />
        <StatCard
          title="Paid to Date"
          value={`₹${paidTotal.toLocaleString("en-IN")}`}
          delta={`${paidReceipts.length} receipts issued`}
        />
        <StatCard
          title="Current Balance Due"
          value={`₹${balanceDue.toLocaleString("en-IN")}`}
          delta={balanceDue <= 0 ? "No pending dues" : "Due this term"}
          deltaTone={balanceDue <= 0 ? "success" : "warning"}
        />
        <StatCard title="Payment Gateway" value="UPI / Card" delta="Gapless FY Receipts" />
      </div>

      <Card className="p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-ink">Fee Demands &amp; Payment History</h2>
          <span className="text-xs text-ink-muted">{rows.length} entries</span>
        </div>

        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Fee schedule table">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Demand / Receipt</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Date</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Amount</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Mode / Notes</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Status</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Action / Ref</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((row) => (
                <tr key={row.id} className="hover:bg-subtle/60">
                  <td className="py-3.5 px-4 text-sm font-semibold text-ink">{row.title}</td>
                  <td className="py-3.5 px-4 text-sm text-ink-secondary">{row.date}</td>
                  <td className="py-3.5 px-4 text-sm font-medium text-ink">₹{row.amountInr.toLocaleString("en-IN")}</td>
                  <td className="py-3.5 px-4 text-sm text-ink-secondary">{row.mode}</td>
                  <td className="py-3.5 px-4">
                    <StatusBadge tone={row.status === "Paid" ? "success" : "warning"}>
                      {row.status}
                    </StatusBadge>
                  </td>
                  <td className="py-3.5 px-4 text-sm font-medium text-brand">
                    {row.status === "Due Soon" ? (
                      <button
                        type="button"
                        disabled={paying}
                        onClick={() => void handlePayNow()}
                        className="font-semibold text-brand hover:underline cursor-pointer"
                      >
                        {paying ? "Paying..." : "Pay Online Now"}
                      </button>
                    ) : (
                      row.receipt
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {balanceDue > 0 ? (
        <div>
          <Button variant="primary" size="lg" disabled={paying} onClick={() => void handlePayNow()}>
            {paying ? "Processing..." : `Pay ₹${balanceDue.toLocaleString("en-IN")} Online (UPI / Card / NetBanking)`}
          </Button>
        </div>
      ) : null}
    </AppShell>
  );
}
