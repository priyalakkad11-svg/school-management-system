"use client";

import React from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, Input, StatusBadge } from "@/components/ui/primitives";
import { Modal, useToast } from "@/components/ui/overlays";
import { getShellTenantContextAction } from "@/app/actions/auth.actions";
import { getLivePayrollAction } from "@/app/actions/live-data.actions";
import { runMonthlyPayrollAction } from "@/app/actions/students-staff.actions";
import { isSchoolAdminRole } from "@/lib/auth";
import { formatInr } from "@/lib/utils";
import type { PayrollRecord } from "@/types/domain";

export default function PayrollSalaryListPage() {
  const { showToast } = useToast();
  const [rows, setRows] = React.useState<PayrollRecord[]>([]);
  const [isAdmin, setIsAdmin] = React.useState(false);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [monthLabel, setMonthLabel] = React.useState("December 2026");
  const [running, setRunning] = React.useState(false);

  const load = React.useCallback(async () => {
    const data = await getLivePayrollAction();
    setRows(data);
  }, []);

  React.useEffect(() => {
    let active = true;
    void Promise.all([getLivePayrollAction(), getShellTenantContextAction()]).then(([data, ctx]) => {
      if (!active) return;
      setRows(data);
      setIsAdmin(isSchoolAdminRole(ctx?.role));
    });
    return () => {
      active = false;
    };
  }, []);

  const handleRunPayroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!monthLabel.trim()) return;
    setRunning(true);
    const res = await runMonthlyPayrollAction(monthLabel.trim());
    setRunning(false);
    if (!res.ok || !res.data) {
      showToast(res.error ?? "Unable to process payroll.", "warning");
      return;
    }
    showToast(`Processed payroll slips for ${res.data.processed} active staff members (${monthLabel}).`);
    setModalOpen(false);
    await load();
  };

  return (
    <AppShell
      role="admin"
      title="Monthly Payroll & Salary Disbursement"
      subtitle={
        isAdmin
          ? "Salary Register with PF, TDS, Professional Tax, and Bank UTR"
          : "Your monthly salary slips and downloadable payslip statement"
      }
      actions={
        <div className="flex flex-wrap gap-2">
          {isAdmin ? (
            <Button variant="primary" onClick={() => setModalOpen(true)}>
              Run Monthly Payroll
            </Button>
          ) : null}
          <Link href="/admin/staff/salary-slip">
            <Button variant="outline">Open Printable Salary Slip</Button>
          </Link>
        </div>
      }
    >
      <Card className="p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-ink">Payroll Slips Register</h2>
          <span className="text-xs text-ink-muted">
            {rows.length} {rows.length === 1 ? "slip" : "slips"}
          </span>
        </div>

        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Payroll register">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Emp ID</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Employee Name</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Month</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Basic + HRA</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">PF / TDS / PT</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Net Pay</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-sm text-ink-muted">
                    No payroll slips recorded yet.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 px-4 text-sm font-semibold text-brand">
                      <Link href="/admin/staff/salary-slip" className="hover:underline">
                        {r.empId}
                      </Link>
                    </td>
                    <td className="py-3 px-4 text-sm font-medium text-ink">{r.name}</td>
                    <td className="py-3 px-4 text-sm text-ink-secondary">{r.month}</td>
                    <td className="py-3 px-4 text-sm text-ink-secondary">
                      {formatInr(r.basic + r.hra + r.allowance)}
                    </td>
                    <td className="py-3 px-4 text-sm text-ink-secondary">
                      {formatInr(r.pf + r.tds + r.pt)}
                    </td>
                    <td className="py-3 px-4 text-sm font-bold text-ink">{formatInr(r.netPay)}</td>
                    <td className="py-3 px-4">
                      <StatusBadge tone={r.status === "Processed" ? "success" : "warning"}>
                        {r.status}
                      </StatusBadge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Run Monthly Payroll">
        <form onSubmit={handleRunPayroll} className="flex flex-col gap-3">
          <Input
            label="Payroll Month Label"
            placeholder="e.g., December 2026"
            required
            value={monthLabel}
            onChange={(e) => setMonthLabel(e.target.value)}
          />
          <Button type="submit" variant="primary" disabled={running}>
            {running ? "Processing..." : "Generate Payroll Slips"}
          </Button>
        </form>
      </Modal>
    </AppShell>
  );
}
