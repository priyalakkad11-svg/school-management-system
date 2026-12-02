"use client";

import React from "react";
import Link from "next/link";
import { Download } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, Input, StatCard, StatusBadge } from "@/components/ui/primitives";
import { Modal, useToast } from "@/components/ui/overlays";
import { getShellTenantContextAction } from "@/app/actions/auth.actions";
import { getLivePayrollAction } from "@/app/actions/live-data.actions";
import { runMonthlyPayrollAction } from "@/app/actions/students-staff.actions";
import { isSchoolAdminRole } from "@/lib/auth";
import { formatInr } from "@/lib/utils";
import type { PayrollRecord } from "@/types/domain";

function escapeCsvCell(val: string | number): string {
  const s = String(val ?? "");
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

function downloadCsvFile(filename: string, headers: string[], bodyRows: Array<Array<string | number>>) {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...bodyRows.map((row) => row.map(escapeCsvCell).join(",")),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function PayrollSalaryListPage() {
  const { showToast } = useToast();
  const [rows, setRows] = React.useState<PayrollRecord[]>([]);
  const [isAdmin, setIsAdmin] = React.useState(false);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [monthLabel, setMonthLabel] = React.useState("December 2026");
  const [yearMonth, setYearMonth] = React.useState("2026-12");
  const [workingDays, setWorkingDays] = React.useState("26");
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
    try {
      const res = await runMonthlyPayrollAction({
        monthLabel: monthLabel.trim(),
        yearMonth,
        workingDays: Number(workingDays) || 26,
      });
      if (!res.ok || !res.data) {
        showToast(res.error ?? "Unable to process payroll.", "warning");
        return;
      }
      showToast(
        `Processed ${res.data.processed} payslips (${monthLabel}) • LOP: ${res.data.totalLopDays}d (${formatInr(res.data.totalLopInr)}) • Net: ${formatInr(res.data.totalNetInr)}.`,
        "success",
      );
      setModalOpen(false);
      await load();
    } finally {
      setRunning(false);
    }
  };

  const handleExportNeft = () => {
    downloadCsvFile(
      "educore-neft-payout.csv",
      ["Emp ID", "Employee Name", "Designation", "Pay Month", "Bank Ref", "Net Payout (INR)", "Status"],
      rows.map((r) => [r.empId, r.name, r.designation, r.month, r.bankRef, r.netPay, r.status]),
    );
    showToast(`Exported ${rows.length} NEFT payout rows.`);
  };

  const handleExportCompliance = () => {
    downloadCsvFile(
      "educore-pf-pt-lop-register.csv",
      ["Emp ID", "Employee Name", "Month", "Gross (INR)", "PF", "PT", "TDS", "LOP Days", "LOP Deduction (INR)", "Net Pay (INR)"],
      rows.map((r) => [
        r.empId,
        r.name,
        r.month,
        r.basic + r.hra + r.allowance,
        r.pf,
        r.pt,
        r.tds,
        r.lopDays ?? 0,
        r.lopDeduction ?? 0,
        r.netPay,
      ]),
    );
    showToast(`Exported ${rows.length} statutory & LOP register rows.`);
  };

  const totalNet = rows.reduce((s, r) => s + r.netPay, 0);
  const totalLop = rows.reduce((s, r) => s + (r.lopDeduction ?? 0), 0);

  return (
    <AppShell
      role="admin"
      title="Monthly Payroll, LOP & Bank Disbursement"
      subtitle={
        isAdmin
          ? "Salary Register with auto-calculated Attendance LOP, PF/PT deductions, and NEFT / Compliance CSV exports"
          : "Your monthly salary slips and downloadable payslip statement"
      }
      actions={
        <div className="flex flex-wrap gap-2">
          {isAdmin ? (
            <>
              <Button variant="outline" onClick={handleExportNeft} disabled={rows.length === 0}>
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Export NEFT CSV</span>
              </Button>
              <Button variant="outline" onClick={handleExportCompliance} disabled={rows.length === 0}>
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>PF / LOP CSV</span>
              </Button>
              <Button variant="primary" onClick={() => setModalOpen(true)}>
                Run Monthly Payroll
              </Button>
            </>
          ) : null}
          <Link href={rows[0] ? `/admin/staff/salary-slip?id=${encodeURIComponent(rows[0].id)}` : "/admin/staff/salary-slip"}>
            <Button variant="outline">Open Printable Salary Slip</Button>
          </Link>
        </div>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard title="Total Net Payout" value={formatInr(totalNet)} delta={`${rows.length} slip(s)`} />
        <StatCard
          title="Attendance LOP Deductions"
          value={formatInr(totalLop)}
          delta="Auto-synced from Staff Attendance"
          deltaTone={totalLop > 0 ? "warning" : "success"}
        />
        <StatCard
          title="Statutory (PF + PT)"
          value={formatInr(rows.reduce((s, r) => s + r.pf + r.pt + r.tds, 0))}
          delta="Monthly compliance register"
          deltaTone="info"
        />
      </div>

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
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Gross</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">PF / PT</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">LOP</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Net Pay</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-sm text-ink-muted">
                    No payroll slips recorded yet.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 px-4 text-sm font-semibold text-brand">
                      <Link href={`/admin/staff/salary-slip?id=${encodeURIComponent(r.id)}`} className="hover:underline">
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
                    <td className="py-3 px-4 text-sm text-danger">
                      {(r.lopDays ?? 0) > 0
                        ? `${r.lopDays}d (-${formatInr(r.lopDeduction ?? 0)})`
                        : "0d"}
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Run LOP-Aware Monthly Payroll">
        <form onSubmit={handleRunPayroll} className="flex flex-col gap-3">
          <p className="text-xs text-ink-secondary">
            Automatically deducts Loss-of-Pay (LOP) for Absent &amp; Half-Day records from Staff Attendance (excluding school holidays).
          </p>
          <Input
            label="Payroll Month Label"
            placeholder="e.g., December 2026"
            required
            value={monthLabel}
            onChange={(e) => setMonthLabel(e.target.value)}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Attendance Month (YYYY-MM)"
              type="month"
              required
              value={yearMonth}
              onChange={(e) => setYearMonth(e.target.value)}
            />
            <Input
              label="Working Days Divisor"
              type="number"
              min={15}
              max={31}
              placeholder="Enter working days (e.g., 26)"
              required
              value={workingDays}
              onChange={(e) => setWorkingDays(e.target.value)}
            />
          </div>
          <Button type="submit" variant="primary" disabled={running}>
            {running ? "Calculating LOP & Generating..." : "Generate Payroll Slips"}
          </Button>
        </form>
      </Modal>
    </AppShell>
  );
}
