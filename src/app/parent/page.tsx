import { cookies } from "next/headers";
import { DashboardPage } from "@/components/templates/DashboardPage";
import { ACTIVE_CHILD_STORAGE_KEY } from "@/lib/active-child";
import { StudentService } from "@/services/school.service";
import { listPortalAcademicDataAction } from "@/app/actions/academics-finance.actions";

export const dynamic = "force-dynamic";

export default async function ParentDashboardPage() {
  const [cookieStore, students, portal] = await Promise.all([
    cookies(),
    StudentService.list(),
    listPortalAcademicDataAction(),
  ]);

  const storedChildId = cookieStore.get(ACTIVE_CHILD_STORAGE_KEY)?.value ?? "";
  const activeWard = students.find((s) => s.id === storedChildId) ?? students[0];
  const notices = portal.ok && portal.data ? portal.data.notices : [];
  const allReceipts = portal.ok && portal.data ? portal.data.receipts : [];
  const wardReceipts = activeWard
    ? allReceipts.filter((r) => r.student_id === activeWard.id)
    : allReceipts;
  const wardBalance = activeWard ? activeWard.feeDueAmount : 0;

  return (
    <DashboardPage
      role="parent"
      title="Parent Dashboard — Overview"
      subtitle={
        activeWard
          ? `${activeWard.parentName} • Viewing ${activeWard.name} (${activeWard.className}–${activeWard.section})`
          : "Parent Portal"
      }
      kpis={[
        {
          title: "Ward Attendance",
          value: activeWard ? `${activeWard.attendancePct}%` : "95%",
          delta: activeWard?.name ?? "Enrolled",
          deltaTone: "success",
        },
        {
          title: "Academic Standing",
          value: activeWard ? `${activeWard.termAvgPct}%` : "88%",
          delta: activeWard
            ? `${activeWard.className}–${activeWard.section} • ${students.length} linked ward(s)`
            : "0 linked wards",
          deltaTone: "success",
        },
        {
          title: "Ward Fee Balance",
          value: `₹${wardBalance.toLocaleString("en-IN")}`,
          delta: wardBalance > 0 ? "Online payment available" : "All cleared",
          deltaTone: wardBalance > 0 ? "warning" : "success",
        },
        {
          title: "Official Circulars",
          value: `${notices.length} Active`,
          delta: notices[0]?.title ?? "Up to date",
          deltaTone: "info",
        },
      ]}
      tableTitle={
        activeWard
          ? `Recent Fee Receipts & Circular Updates — ${activeWard.name}`
          : "Recent Student Fees & Circular Updates"
      }
      tableCountLabel={`${wardReceipts.slice(0, 3).length + notices.slice(0, 2).length} entries`}
      tableHeaders={["Item", "Module", "Reference", "Status"]}
      tableRows={[
        ...wardReceipts.slice(0, 3).map((r) => {
          const stu = Array.isArray(r.students) ? r.students[0] : r.students;
          return {
            id: r.id,
            cells: [
              stu?.full_name ?? activeWard?.name ?? "Student",
              "Fees",
              `${r.receipt_number} • ₹${Number(r.amount_inr).toLocaleString("en-IN")}`,
            ],
            badge: { label: "Paid", tone: "success" as const },
            href: "/parent/fees",
          };
        }),
        ...notices.slice(0, 2).map((n) => ({
          id: n.id,
          cells: [n.title, "Circular", n.category],
          badge: { label: "Published", tone: "info" as const },
          href: "/parent/notices",
        })),
      ]}
    />
  );
}
