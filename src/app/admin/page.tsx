import { DashboardPage } from "@/components/templates/DashboardPage";
import { getAdminDashboardDataAction } from "@/app/actions/analytics.actions";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const data = await getAdminDashboardDataAction();

  return (
    <DashboardPage
      role="admin"
      title={data.title}
      subtitle={data.subtitle}
      kpis={data.kpis}
      chartTitle="Monthly Fee Collection & Attendance Trend"
      chartData={data.chartData}
      chartCaption="Indigo: Fee Collection (₹ Lakhs) • Teal: Avg Non-Holiday Student Attendance %"
      noticesTitle="Campus Notices & Alerts"
      notices={data.notices}
      tableTitle="Recent Admissions, Receipts & Documents"
      tableCountLabel={`${data.tableRows.length} entries`}
      tableHeaders={["Student / Reference", "Class", "Module", "Date", "Amount / Status"]}
      tableRows={data.tableRows}
    />
  );
}
