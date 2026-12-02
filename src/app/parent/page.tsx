import { cookies } from "next/headers";
import { DashboardPage } from "@/components/templates/DashboardPage";
import { ACTIVE_CHILD_STORAGE_KEY } from "@/lib/active-child";
import { StudentService } from "@/services/school.service";
import {
  getParentHostelDetailsAction,
  listPortalAcademicDataAction,
} from "@/app/actions/academics-finance.actions";

export const dynamic = "force-dynamic";

export default async function ParentDashboardPage() {
  const [cookieStore, students, portal, hostel] = await Promise.all([
    cookies(),
    StudentService.list(),
    listPortalAcademicDataAction(),
    getParentHostelDetailsAction(),
  ]);

  const storedChildId = cookieStore.get(ACTIVE_CHILD_STORAGE_KEY)?.value ?? "";
  const activeWard = students.find((s) => s.id === storedChildId) ?? students[0];
  const notices = portal.ok && portal.data ? portal.data.notices : [];
  const allReceipts = portal.ok && portal.data ? portal.data.receipts : [];
  const wardReceipts = activeWard
    ? allReceipts.filter((r) => r.student_id === activeWard.id)
    : allReceipts;
  const wardBalance = activeWard ? activeWard.feeDueAmount : 0;

  const activeHostelAlloc =
    hostel.ok && hostel.data && activeWard
      ? hostel.data.allocations.find(
          (a) => a.student_id === activeWard.id && a.status === "Allocated",
        ) ?? null
      : null;
  const activeHostelRoom = activeHostelAlloc?.hostel_rooms
    ? Array.isArray(activeHostelAlloc.hostel_rooms)
      ? activeHostelAlloc.hostel_rooms[0]
      : activeHostelAlloc.hostel_rooms
    : null;

  const summaryRows = [
    ...(activeWard
      ? [
          {
            id: `hostel-${activeWard.id}`,
            cells: [
              "Hostel Room & Bed",
              "Hostel",
              activeHostelAlloc && activeHostelRoom
                ? `${activeHostelRoom.hostel_block} • Room ${activeHostelRoom.room_no} (${activeHostelAlloc.bed_label})`
                : "Day Scholar — No hostel bed assigned",
            ],
            badge: activeHostelAlloc
              ? { label: "Allocated", tone: "success" as const }
              : { label: "Day Scholar", tone: "neutral" as const },
            href: "/parent/hostel",
          },
        ]
      : []),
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
  ];

  return (
    <DashboardPage
      role="parent"
      title="Parent Dashboard — Overview"
      subtitle={
        activeWard
          ? `${activeWard.parentName} • Viewing ${activeWard.name} (${activeWard.className}–${activeWard.section})${
              activeHostelAlloc && activeHostelRoom
                ? ` • Hostel ${activeHostelRoom.room_no} (${activeHostelAlloc.bed_label})`
                : ""
            }`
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
          ? `Ward Hostel, Fee Receipts & Circular Updates — ${activeWard.name}`
          : "Recent Student Fees & Circular Updates"
      }
      tableCountLabel={`${summaryRows.length} entries`}
      tableHeaders={["Item", "Module", "Reference", "Status"]}
      tableRows={summaryRows}
    />
  );
}
