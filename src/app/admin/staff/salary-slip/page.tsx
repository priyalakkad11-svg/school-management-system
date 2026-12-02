import { PrintView } from "@/components/templates/PrintView";
import { StatusBadge } from "@/components/ui/primitives";
import { StaffService } from "@/services/school.service";
import { getTenantSession } from "@/lib/tenant-context";
import { formatInr } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function SalarySlipPrintPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; empId?: string }>;
}) {
  const { id, empId } = await searchParams;
  const [ctx, payroll] = await Promise.all([getTenantSession(), StaffService.listPayroll()]);

  const slip =
    (id
      ? payroll.find((s) => s.id === id)
      : empId
        ? payroll.find((s) => s.empId === empId)
        : undefined) ??
    payroll[0] ?? {
      id: "pending",
      empId: "TCH-042",
      name: "Staff Member",
      designation: "Faculty / Staff",
      month: "Current Month",
      basic: 0,
      hra: 0,
      allowance: 0,
      pf: 0,
      tds: 0,
      pt: 0,
      lopDays: 0,
      lopDeduction: 0,
      netPay: 0,
      bankRef: "SAL-PENDING",
      status: "Pending" as const,
    };

  const gross = slip.basic + slip.hra + slip.allowance;
  const lopDed = slip.lopDeduction ?? 0;
  const totalDeduct = slip.pf + slip.tds + slip.pt + lopDed;

  return (
    <PrintView
      role="admin"
      title="Employee Salary Slip"
      subtitle={`Pay Period: ${slip.month} • Ref: ${slip.bankRef}`}
      documentHeading={`OFFICIAL PAYSLIP — ${slip.month.toUpperCase()}`}
      documentSubheading={`${ctx?.schoolName ?? "EduCore School"} • Monthly Payroll Statement`}
      backHref="/admin/staff/payroll"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm border-b border-line pb-4">
        <div>
          <div className="text-ink-secondary">Employee Name</div>
          <div className="font-bold text-ink">{slip.name} ({slip.empId})</div>
          <div className="text-xs text-ink-secondary pt-0.5">{slip.designation}</div>
        </div>
        <div className="sm:text-right">
          <div className="text-ink-secondary">Disbursement Reference</div>
          <div className="font-bold text-ink">{slip.bankRef}</div>
          <div className="pt-1">
            <StatusBadge tone={slip.status === "Processed" ? "success" : "warning"}>
              {slip.status}
            </StatusBadge>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm">
        <div className="rounded-md border border-line p-4 flex flex-col gap-2">
          <h3 className="font-bold text-ink pb-1 border-b border-line">Earnings</h3>
          <div className="flex justify-between"><span>Basic Pay</span><span className="font-semibold">{formatInr(slip.basic)}</span></div>
          <div className="flex justify-between"><span>House Rent Allowance (HRA)</span><span className="font-semibold">{formatInr(slip.hra)}</span></div>
          <div className="flex justify-between"><span>Special Academic Allowance</span><span className="font-semibold">{formatInr(slip.allowance)}</span></div>
          <div className="flex justify-between pt-2 border-t border-line font-bold text-ink">
            <span>Gross Earnings</span><span>{formatInr(gross)}</span>
          </div>
        </div>

        <div className="rounded-md border border-line p-4 flex flex-col gap-2">
          <h3 className="font-bold text-ink pb-1 border-b border-line">Deductions</h3>
          <div className="flex justify-between"><span>Provident Fund (PF)</span><span className="font-semibold">{formatInr(slip.pf)}</span></div>
          <div className="flex justify-between"><span>Income Tax (TDS)</span><span className="font-semibold">{formatInr(slip.tds)}</span></div>
          <div className="flex justify-between"><span>Professional Tax (PT)</span><span className="font-semibold">{formatInr(slip.pt)}</span></div>
          <div className="flex justify-between text-danger">
            <span>Loss of Pay ({slip.lopDays ?? 0} day{(slip.lopDays ?? 0) === 1 ? "" : "s"})</span>
            <span className="font-semibold">{formatInr(lopDed)}</span>
          </div>
          <div className="flex justify-between pt-2 border-t border-line font-bold text-ink">
            <span>Total Deductions</span><span>{formatInr(totalDeduct)}</span>
          </div>
        </div>
      </div>

      <div className="rounded-lg bg-brand-soft p-4 flex items-center justify-between">
        <span className="text-sm font-semibold text-brand">Net Salary Paid</span>
        <span className="text-2xl font-bold text-ink">{formatInr(slip.netPay)}</span>
      </div>
    </PrintView>
  );
}
