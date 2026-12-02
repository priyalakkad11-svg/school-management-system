import { DashboardPage } from "@/components/templates/DashboardPage";
import { getAttendanceReportDataAction } from "@/app/actions/analytics.actions";

export const dynamic = "force-dynamic";

export default async function AdminAttendanceReportsPage() {
  const data = await getAttendanceReportDataAction();

  return (
    <DashboardPage
      role="admin"
      title="Attendance Analytics & Defaulter Reports"
      subtitle="Campus-wide attendance percentages (excluding scheduled holidays) and section summaries"
      kpis={data.kpis}
      tableTitle="Section-wise Non-Holiday Attendance Summary"
      tableCountLabel={`${data.tableRows.length} section(s)`}
      tableHeaders={["Class & Section", "Strength", "Avg Attendance", "Below 85% Count", "Status"]}
      tableRows={data.tableRows}
    />
  );
}
