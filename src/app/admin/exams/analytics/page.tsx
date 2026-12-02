import { DashboardPage } from "@/components/templates/DashboardPage";
import { getExamAnalyticsDataAction } from "@/app/actions/analytics.actions";

export const dynamic = "force-dynamic";

export default async function ResultAnalyticsPage() {
  const data = await getExamAnalyticsDataAction();

  return (
    <DashboardPage
      role="admin"
      title="Result Analytics & Subject Toppers"
      subtitle="Live cohort pass rates, distinction benchmarks, and grade-wise toppers"
      kpis={data.kpis}
      tableTitle="Grade-wise Examination Performance Breakdown"
      tableCountLabel={`${data.tableRows.length} cohort(s)`}
      tableHeaders={["Cohort", "Appeared", "Average %", "Distinctions", "Topper", "Status"]}
      tableRows={data.tableRows}
    />
  );
}
