"use client";

import React from "react";
import Link from "next/link";
import { ReceiptIndianRupee } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, Checkbox, Input, Select, StatCard, StatusBadge } from "@/components/ui/primitives";
import { Modal, useToast } from "@/components/ui/overlays";
import { createFeeHeadAndStructureAction } from "@/app/actions/academics-finance.actions";
import {
  generateFeeDemandsAction,
  listFeeDemandScheduleAction,
} from "@/app/actions/partb-billing-payroll.actions";
import { formatInr } from "@/lib/utils";

interface FeeStructureRow {
  id: string;
  classId: string;
  name: string;
  freq: string;
  dueDate: string;
  amount: number;
  lateFeePerDay: number;
}

interface FeeDemandRow {
  id: string;
  studentLabel: string;
  headLabel: string;
  period: string;
  baseInr: number;
  concessionInr: number;
  lateFeeInr: number;
  netInr: number;
  dueDate: string;
  status: string;
}

type SchedulePayload = NonNullable<
  Awaited<ReturnType<typeof listFeeDemandScheduleAction>>["data"]
>;

function mapSchedule(data: SchedulePayload) {
  const structures: FeeStructureRow[] = data.structures.map((st) => {
    const headObj = Array.isArray(st.fee_heads) ? st.fee_heads[0] : st.fee_heads;
    const clsObj = Array.isArray(st.school_classes) ? st.school_classes[0] : st.school_classes;
    return {
      id: st.id,
      classId: st.class_id,
      name: `${headObj?.name ?? "Fee Head"} (${clsObj?.name ?? "All"})`,
      freq: headObj?.frequency ?? "Quarterly",
      dueDate: st.due_date,
      amount: Number(st.amount_inr),
      lateFeePerDay: Number(st.late_fee_per_day_inr ?? 0),
    };
  });

  const demands: FeeDemandRow[] = data.demands.map((d) => {
    const stu = Array.isArray(d.students) ? d.students[0] : d.students;
    const fsObj = Array.isArray(d.fee_structures) ? d.fee_structures[0] : d.fee_structures;
    const headObj = fsObj?.fee_heads
      ? Array.isArray(fsObj.fee_heads)
        ? fsObj.fee_heads[0]
        : fsObj.fee_heads
      : null;
    return {
      id: d.id,
      studentLabel: stu ? `${stu.full_name} (${stu.admission_no})` : "Student",
      headLabel: headObj?.name ?? "Tuition & Fees",
      period: d.billing_period,
      baseInr: Number(d.base_amount_inr),
      concessionInr: Number(d.concession_inr),
      lateFeeInr: Number(d.late_fee_inr),
      netInr: Number(d.net_demand_inr),
      dueDate: d.due_date,
      status: d.status,
    };
  });

  return {
    structures,
    demands,
    classes: data.classes,
    concessions: data.activeConcessionsCount,
  };
}

export default function FeeStructureSetupPage() {
  const { showToast } = useToast();
  const [structures, setStructures] = React.useState<FeeStructureRow[]>([]);
  const [demands, setDemands] = React.useState<FeeDemandRow[]>([]);
  const [classes, setClasses] = React.useState<Array<{ id: string; name: string }>>([]);
  const [activeConcessions, setActiveConcessions] = React.useState(0);

  const [modalOpen, setModalOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [classId, setClassId] = React.useState("");
  const [frequency, setFrequency] = React.useState<"Annual" | "Quarterly" | "Monthly" | "One-time">("Quarterly");
  const [amount, setAmount] = React.useState("");
  const [dueDate, setDueDate] = React.useState("");
  const [lateFeePerDay, setLateFeePerDay] = React.useState("");
  const [savingHead, setSavingHead] = React.useState(false);

  const [demandModalOpen, setDemandModalOpen] = React.useState(false);
  const [selectedStructId, setSelectedStructId] = React.useState("all");
  const [billingPeriod, setBillingPeriod] = React.useState("");
  const [applyLateFee, setApplyLateFee] = React.useState(true);
  const [generating, setGenerating] = React.useState(false);

  const reload = React.useCallback(async () => {
    const res = await listFeeDemandScheduleAction();
    if (!res.ok || !res.data) return;
    const mapped = mapSchedule(res.data);
    setStructures(mapped.structures);
    setDemands(mapped.demands);
    setClasses(mapped.classes);
    setActiveConcessions(mapped.concessions);
    if (mapped.classes[0]) {
      setClassId((prev) => prev || mapped.classes[0].id);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    void listFeeDemandScheduleAction().then((res) => {
      if (!active || !res.ok || !res.data) return;
      const mapped = mapSchedule(res.data);
      setStructures(mapped.structures);
      setDemands(mapped.demands);
      setClasses(mapped.classes);
      setActiveConcessions(mapped.concessions);
      if (mapped.classes[0]) setClassId(mapped.classes[0].id);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSavingHead(true);
    try {
      const res = await createFeeHeadAndStructureAction({
        headName: name.trim(),
        headCode: `FH${Math.floor(100 + Math.random() * 899)}`,
        classId: classId || undefined,
        frequency,
        amountInr: Number(amount) || 0,
        dueDate,
        lateFeePerDayInr: Number(lateFeePerDay) || 0,
      });
      if (!res.ok) {
        showToast(res.error ?? "Unable to add fee head.", "warning");
        return;
      }
      setModalOpen(false);
      setName("");
      showToast("Fee head & installment slab saved.", "success");
      await reload();
    } finally {
      setSavingHead(false);
    }
  };

  const handleGenerateDemands = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    try {
      const res = await generateFeeDemandsAction({
        structureId: selectedStructId !== "all" ? selectedStructId : undefined,
        billingPeriod,
        applyOverdueLateFee: applyLateFee,
      });
      if (!res.ok || !res.data) {
        showToast(res.error ?? "Failed generating fee demands.", "warning");
        return;
      }
      const d = res.data;
      showToast(
        d.createdCount > 0
          ? `Generated ${d.createdCount} demand(s) • Total ${formatInr(d.totalNetInr)} (Concessions: ${formatInr(d.totalConcessionInr)}, Late Fee: ${formatInr(d.totalLateFeeInr)}).`
          : `All ${d.skippedCount} eligible student(s) are already billed for "${billingPeriod}".`,
        d.createdCount > 0 ? "success" : "warning",
      );
      setDemandModalOpen(false);
      await reload();
    } finally {
      setGenerating(false);
    }
  };

  const pendingDemandsTotal = demands
    .filter((d) => d.status === "Pending" || d.status === "Partial")
    .reduce((sum, d) => sum + d.netInr, 0);

  return (
    <AppShell
      role="admin"
      title="Fee Structure, Installments & Demand Scheduler"
      subtitle="Configure class fee slabs with due dates & late-fee rules, and generate idempotent student fee demands"
      actions={
        <div className="flex flex-wrap gap-2.5">
          <Link href="/admin/fees/collect">
            <Button variant="outline">Collect Fee</Button>
          </Link>
          <Button variant="secondary" onClick={() => setDemandModalOpen(true)}>
            <ReceiptIndianRupee className="w-4 h-4" aria-hidden="true" />
            <span>Generate Fee Demands</span>
          </Button>
          <Button variant="primary" onClick={() => setModalOpen(true)}>
            + Add Fee Head
          </Button>
        </div>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          title="Configured Slabs"
          value={String(structures.length)}
          delta="Class-wise fee structures"
        />
        <StatCard
          title="Active Concessions"
          value={String(activeConcessions)}
          delta="Auto-applied on demand billing"
          deltaTone="info"
        />
        <StatCard
          title="Pending Demands Value"
          value={formatInr(pendingDemandsTotal)}
          delta={`${demands.filter((d) => d.status !== "Paid").length} unpaid demand(s)`}
          deltaTone={pendingDemandsTotal > 0 ? "warning" : "success"}
        />
      </div>

      <Card className="p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-ink">Class Fee Slabs &amp; Late-Fee Rules</h2>
          <span className="text-xs text-ink-muted">{structures.length} slab(s)</span>
        </div>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Fee heads catalog">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Fee Head &amp; Class</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Frequency</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Due Date</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Late Fee / Day</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {structures.map((h) => (
                <tr key={h.id} className="hover:bg-subtle/60">
                  <td className="py-3.5 px-4 text-sm font-semibold text-ink">{h.name}</td>
                  <td className="py-3.5 px-4">
                    <StatusBadge tone="info">{h.freq}</StatusBadge>
                  </td>
                  <td className="py-3.5 px-4 text-sm text-ink-secondary">{h.dueDate}</td>
                  <td className="py-3.5 px-4 text-sm text-ink-secondary">
                    {h.lateFeePerDay > 0 ? `${formatInr(h.lateFeePerDay)}/day` : "No late fee"}
                  </td>
                  <td className="py-3.5 px-4 text-sm font-bold text-ink">{formatInr(h.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-ink">Generated Student Fee Demands</h2>
            <p className="text-xs text-ink-secondary">Idempotent per-student billing ledger synced to Student/Parent portals</p>
          </div>
          <span className="text-xs text-ink-muted">{demands.length} demand(s)</span>
        </div>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Generated student fee demands">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Student</th>
                <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Billing Period</th>
                <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Fee Head</th>
                <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Base</th>
                <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Waiver</th>
                <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Late Fee</th>
                <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Net Demand</th>
                <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {demands.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-sm text-ink-muted">
                    No installment demands generated yet. Click &ldquo;Generate Fee Demands&rdquo; above.
                  </td>
                </tr>
              ) : (
                demands.map((d) => (
                  <tr key={d.id} className="hover:bg-subtle/60">
                    <td className="py-3 px-3 text-sm font-medium text-ink">{d.studentLabel}</td>
                    <td className="py-3 px-3 text-sm text-ink-secondary">{d.period}</td>
                    <td className="py-3 px-3 text-sm text-ink-secondary">{d.headLabel}</td>
                    <td className="py-3 px-3 text-sm text-ink-secondary">{formatInr(d.baseInr)}</td>
                    <td className="py-3 px-3 text-sm text-success">
                      {d.concessionInr > 0 ? `- ${formatInr(d.concessionInr)}` : "₹0"}
                    </td>
                    <td className="py-3 px-3 text-sm text-danger">
                      {d.lateFeeInr > 0 ? `+ ${formatInr(d.lateFeeInr)}` : "₹0"}
                    </td>
                    <td className="py-3 px-3 text-sm font-bold text-ink">{formatInr(d.netInr)}</td>
                    <td className="py-3 px-3">
                      <StatusBadge tone={d.status === "Paid" ? "success" : "warning"}>{d.status}</StatusBadge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Fee Head & Slab">
        <form onSubmit={handleAdd} className="flex flex-col gap-4">
          <Input label="Fee Head Title" placeholder="Enter fee head title (e.g., Science Lab Fee)" value={name} onChange={(e) => setName(e.target.value)} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Target Class"
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              options={classes.map((c) => ({ label: c.name, value: c.id }))}
            />
            <Select
              label="Frequency"
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as typeof frequency)}
              options={[
                { label: "Quarterly", value: "Quarterly" },
                { label: "Monthly", value: "Monthly" },
                { label: "Annual", value: "Annual" },
                { label: "One-time", value: "One-time" },
              ]}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input label="Amount (INR)" type="number" min={1} placeholder="Enter amount (INR)" value={amount} onChange={(e) => setAmount(e.target.value)} required />
            <Input label="Due Date" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
            <Input label="Late Fee/Day (INR)" type="number" min={0} placeholder="Enter daily late fee" value={lateFeePerDay} onChange={(e) => setLateFeePerDay(e.target.value)} />
          </div>
          <Button type="submit" variant="primary" disabled={savingHead} className="w-full">
            {savingHead ? "Saving..." : "Save Fee Head"}
          </Button>
        </form>
      </Modal>

      <Modal open={demandModalOpen} onClose={() => setDemandModalOpen(false)} title="Generate Automated Fee Demands">
        <form onSubmit={handleGenerateDemands} className="flex flex-col gap-4">
          <Select
            label="Fee Structure"
            value={selectedStructId}
            onChange={(e) => setSelectedStructId(e.target.value)}
            options={[
              { label: `All Active Fee Structures (${structures.length})`, value: "all" },
              ...structures.map((s) => ({ label: `${s.name} — ${formatInr(s.amount)}`, value: s.id })),
            ]}
          />
          <Input
            label="Billing Period / Installment Label"
            value={billingPeriod}
            onChange={(e) => setBillingPeriod(e.target.value)}
            placeholder="Enter billing period (e.g., Term 2 Dec 2026)"
            required
          />
          <Checkbox
            label="Auto-apply overdue late fee (capped at 30 days / 50%)"
            checked={applyLateFee}
            onChange={(checked) => setApplyLateFee(checked)}
          />
          <Button type="submit" variant="primary" disabled={generating} className="w-full">
            {generating ? "Generating Demands..." : "Generate Student Demands"}
          </Button>
        </form>
      </Modal>
    </AppShell>
  );
}
