import { DashboardPage } from "@/components/templates/DashboardPage";
import { getFeeReportDataAction } from "@/app/actions/analytics.actions";

export const dynamic = "force-dynamic";

export default async function AdminFeeReportsPage() {
  const data = await getFeeReportDataAction();

  return (
    <DashboardPage
      role="admin"
      title="Fee Collection Analytics & Reconciliation"
      subtitle="Live payment mode receipts, refunds, concessions, and pending dues reconciliation"
      kpis={data.kpis}
      chartTitle="Monthly Fee Collection (₹ Lakhs) vs Attendance %"
      chartData={data.chartData}
      tableTitle="Payment Channel & Ledger Reconciliation"
      tableCountLabel={`${data.tableRows.length} channel(s) reconciled`}
      tableHeaders={["Payment Channel", "Transactions", "Gross Settled", "Refunds", "Status"]}
      tableRows={data.tableRows}
    />
  );
}
