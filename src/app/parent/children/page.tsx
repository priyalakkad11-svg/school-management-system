"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Award,
  BedDouble,
  BookOpen,
  Building2,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Mail,
  Phone,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Avatar, Button, Card, Skeleton, StatCard, StatusBadge } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/overlays";
import { cn } from "@/lib/utils";
import { pickActiveChildId, setStoredActiveChildId } from "@/lib/active-child";
import { getLiveStudentsAction } from "@/app/actions/live-data.actions";
import {
  getParentHostelDetailsAction,
  listPortalAcademicDataAction,
  listPortalExtraDataAction,
} from "@/app/actions/academics-finance.actions";

interface ChildCard {
  id: string;
  name: string;
  firstName: string;
  initials: string;
  className: string;
  section: string;
  rollNo: string;
  admissionId: string;
  gender: string;
  bloodGroup: string;
  parentName: string;
  parentPhone: string;
  feeDueAmount: number;
  attendancePct: number | null;
  attendancePresent: number;
  attendanceTotal: number;
  termAvgPct: number | null;
  marksCount: number;
  pendingHomework: number;
  receiptCount: number;
  hostelSummary: string | null;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "ST";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function ParentChildrenPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const [children, setChildren] = React.useState<ChildCard[]>([]);
  const [activeId, setActiveId] = React.useState("");
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let active = true;
    void Promise.all([
      getLiveStudentsAction(),
      listPortalAcademicDataAction(),
      listPortalExtraDataAction(),
      getParentHostelDetailsAction(),
    ]).then(([students, acad, extra, hostelRes]) => {
      if (!active) return;

      const acadData = acad.ok && acad.data ? acad.data : null;
      const extraData = extra.ok && extra.data ? extra.data : null;
      const hostelAllocs = hostelRes.ok && hostelRes.data ? hostelRes.data.allocations : [];

      const classIdByStudent = new Map<string, string>();
      for (const st of acadData?.students ?? []) {
        if (st.class_id) classIdByStudent.set(st.id, st.class_id);
      }

      const cards: ChildCard[] = students.map((s) => {
        const stuAttendance = (extraData?.attendance ?? []).filter((a) => a.student_id === s.id);
        const attendanceTotal = stuAttendance.length;
        const attendancePresent = stuAttendance.filter(
          (a) => a.status === "Present" || a.status === "Late",
        ).length;
        const attendancePct =
          attendanceTotal > 0 ? Math.round((attendancePresent / attendanceTotal) * 100) : null;

        const stuMarks = (acadData?.marks ?? []).filter((m) => m.student_id === s.id);
        const marksObtained = stuMarks.reduce(
          (sum, m) => sum + Number(m.theory_marks ?? 0) + Number(m.practical_marks ?? 0),
          0,
        );
        const marksMax = stuMarks.reduce((sum, m) => sum + Number(m.max_marks ?? 0), 0);
        const termAvgPct = marksMax > 0 ? Math.round((marksObtained / marksMax) * 100) : null;

        const classId = classIdByStudent.get(s.id);
        const classHomework = classId
          ? (acadData?.homework ?? []).filter((h) => h.class_id === classId)
          : [];
        const stuSubs = new Set(
          (acadData?.submissions ?? [])
            .filter((sub) => sub.student_id === s.id)
            .map((sub) => sub.assignment_id),
        );
        const pendingHomework = classHomework.filter((h) => !stuSubs.has(h.id)).length;

        const receiptCount = (acadData?.receipts ?? []).filter((r) => r.student_id === s.id).length;

        const activeHostel = hostelAllocs.find((a) => a.student_id === s.id && a.status === "Allocated");
        const hostelRoomObj = activeHostel?.hostel_rooms
          ? Array.isArray(activeHostel.hostel_rooms)
            ? activeHostel.hostel_rooms[0]
            : activeHostel.hostel_rooms
          : null;
        const hostelSummary =
          activeHostel && hostelRoomObj
            ? `${hostelRoomObj.room_no} • ${activeHostel.bed_label} (${hostelRoomObj.hostel_block})`
            : null;

        return {
          id: s.id,
          name: s.name,
          firstName: s.name.split(" ")[0] || s.name,
          initials: getInitials(s.name),
          className: s.className,
          section: s.section,
          rollNo: s.rollNo,
          admissionId: s.admissionId,
          gender: s.gender,
          bloodGroup: s.bloodGroup,
          parentName: s.parentName,
          parentPhone: s.parentPhone,
          feeDueAmount: s.feeDueAmount,
          attendancePct,
          attendancePresent,
          attendanceTotal,
          termAvgPct,
          marksCount: stuMarks.length,
          pendingHomework,
          receiptCount,
          hostelSummary,
        };
      });

      setChildren(cards);
      if (cards.length > 0) {
        const picked = pickActiveChildId(cards.map((c) => c.id));
        setActiveId(picked);
        setStoredActiveChildId(picked);
      }
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  const handleSelectChild = (child: ChildCard, navigateTo?: string) => {
    setActiveId(child.id);
    setStoredActiveChildId(child.id);
    router.refresh();
    showToast(`Switched active student profile to ${child.name}.`, "success");
    if (navigateTo) {
      router.push(navigateTo);
    }
  };

  const activeChild = children.find((c) => c.id === activeId) ?? children[0] ?? null;
  const totalFeeDue = children.reduce((sum, c) => sum + c.feeDueAmount, 0);
  const dueWardsCount = children.filter((c) => c.feeDueAmount > 0).length;
  const totalPendingHw = children.reduce((sum, c) => sum + c.pendingHomework, 0);

  return (
    <AppShell
      role="parent"
      title="Switch Child Profile"
      subtitle="Select a ward to view attendance, grades, homework, and fees"
    >
      {loading ? (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((idx) => (
              <Card key={idx} className="p-5 flex flex-col gap-3">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-7 w-32" />
                <Skeleton className="h-3 w-28" />
              </Card>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {[0, 1].map((idx) => (
              <Card key={idx} className="p-6 flex flex-col gap-5">
                <div className="flex items-center gap-4">
                  <Skeleton className="w-16 h-16 rounded-full" />
                  <div className="flex flex-col gap-2 flex-1">
                    <Skeleton className="h-5 w-44" />
                    <Skeleton className="h-3.5 w-56" />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <Skeleton className="h-16 rounded-lg" />
                  <Skeleton className="h-16 rounded-lg" />
                  <Skeleton className="h-16 rounded-lg" />
                </div>
                <Skeleton className="h-10 w-full rounded-md" />
              </Card>
            ))}
          </div>
        </div>
      ) : children.length === 0 ? (
        <Card className="p-8 text-center flex flex-col items-center gap-3">
          <span className="w-12 h-12 rounded-full bg-subtle text-ink-muted inline-flex items-center justify-center">
            <Users className="w-5 h-5" aria-hidden="true" />
          </span>
          <h2 className="text-base font-semibold text-ink">No linked wards found</h2>
          <p className="text-sm text-ink-secondary max-w-md">
            This parent account does not have any active student profiles linked yet. Contact the school office to link your ward.
          </p>
        </Card>
      ) : (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              title="Linked Wards"
              value={`${children.length} ${children.length === 1 ? "Student" : "Students"}`}
              delta={activeChild ? `Guardian: ${activeChild.parentName}` : "Parent Account"}
              deltaTone="info"
              icon={<Users className="w-4 h-4" aria-hidden="true" />}
            />
            <StatCard
              title="Currently Viewing"
              value={activeChild?.name ?? "—"}
              delta={
                activeChild
                  ? `${activeChild.className}–${activeChild.section} • Roll #${activeChild.rollNo}`
                  : "Select ward"
              }
              deltaTone="primary"
              icon={<GraduationCap className="w-4 h-4" aria-hidden="true" />}
            />
            <StatCard
              title="Combined Fee Balance"
              value={`₹${totalFeeDue.toLocaleString("en-IN")}`}
              delta={
                totalFeeDue > 0
                  ? `${dueWardsCount} ward(s) with pending fees`
                  : "All ward fees cleared"
              }
              deltaTone={totalFeeDue > 0 ? "warning" : "success"}
              icon={<CreditCard className="w-4 h-4" aria-hidden="true" />}
            />
            <StatCard
              title="Pending Homework"
              value={`${totalPendingHw} ${totalPendingHw === 1 ? "Task" : "Tasks"}`}
              delta={
                totalPendingHw > 0
                  ? "Submissions awaiting upload"
                  : "All assigned tasks submitted"
              }
              deltaTone={totalPendingHw > 0 ? "info" : "success"}
              icon={<BookOpen className="w-4 h-4" aria-hidden="true" />}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {children.map((child) => {
              const selected = child.id === activeId;
              const feePending = child.feeDueAmount > 0;
              return (
                <Card
                  key={child.id}
                  className={cn(
                    "p-6 flex flex-col justify-between gap-5 transition-all",
                    selected
                      ? "border-2 border-brand ring-4 ring-brand/10"
                      : "border border-line hover:border-brand/40",
                  )}
                >
                  <div className="flex flex-col gap-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-center gap-4 min-w-0">
                        <div
                          className={cn(
                            "rounded-full p-0.5 shrink-0",
                            selected ? "ring-2 ring-brand" : "ring-1 ring-line",
                          )}
                        >
                          <Avatar initials={child.initials} size="lg" />
                        </div>
                        <div className="flex flex-col gap-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-lg font-bold text-ink truncate">{child.name}</h2>
                          </div>
                          <p className="text-sm text-ink-secondary">
                            {child.className}–{child.section} • Roll #{child.rollNo}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-ink-muted">
                            <span className="font-mono bg-subtle px-2 py-0.5 rounded">
                              {child.admissionId}
                            </span>
                            <span>Blood: {child.bloodGroup}</span>
                            <span>•</span>
                            <span>{child.gender}</span>
                          </div>
                        </div>
                      </div>

                      <StatusBadge tone={selected ? "primary" : "neutral"} className="gap-1.5">
                        {selected ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        ) : null}
                        {selected ? "Currently Selected" : "Switch Profile"}
                      </StatusBadge>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      <div className="rounded-lg border border-line bg-subtle/50 p-3 flex flex-col gap-1">
                        <span className="text-[11px] font-medium text-ink-muted">Attendance</span>
                        <span
                          className={cn(
                            "text-base font-bold",
                            child.attendancePct === null
                              ? "text-ink-muted"
                              : child.attendancePct >= 75
                                ? "text-success"
                                : "text-warning",
                          )}
                        >
                          {child.attendancePct !== null ? `${child.attendancePct}%` : "No logs"}
                        </span>
                        <span className="text-[11px] text-ink-muted truncate">
                          {child.attendanceTotal > 0
                            ? `${child.attendancePresent}/${child.attendanceTotal} days`
                            : "Gate synced"}
                        </span>
                      </div>

                      <div className="rounded-lg border border-line bg-subtle/50 p-3 flex flex-col gap-1">
                        <span className="text-[11px] font-medium text-ink-muted">Term Avg</span>
                        <span
                          className={cn(
                            "text-base font-bold",
                            child.termAvgPct === null ? "text-ink-muted" : "text-ink",
                          )}
                        >
                          {child.termAvgPct !== null ? `${child.termAvgPct}%` : "Pending"}
                        </span>
                        <span className="text-[11px] text-ink-muted truncate">
                          {child.marksCount > 0
                            ? `${child.marksCount} ${child.marksCount === 1 ? "subject" : "subjects"}`
                            : "No marks yet"}
                        </span>
                      </div>

                      <div
                        className={cn(
                          "rounded-lg border p-3 flex flex-col gap-1",
                          feePending
                            ? "border-danger/30 bg-danger-soft/40"
                            : "border-success/30 bg-success-soft/40",
                        )}
                      >
                        <span className="text-[11px] font-medium text-ink-muted">Fee Balance</span>
                        <span
                          className={cn(
                            "text-base font-bold",
                            feePending ? "text-danger" : "text-success",
                          )}
                        >
                          ₹{child.feeDueAmount.toLocaleString("en-IN")}
                        </span>
                        <span
                          className={cn(
                            "text-[11px] font-medium truncate",
                            feePending ? "text-danger" : "text-success",
                          )}
                        >
                          {feePending ? "Payment due" : "All cleared"}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="inline-flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
                          {child.pendingHomework > 0
                            ? `${child.pendingHomework} pending homework`
                            : "Homework up to date"}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <CreditCard className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
                          {child.receiptCount} paid receipt{child.receiptCount === 1 ? "" : "s"}
                        </span>
                        <Link
                          href="/parent/hostel"
                          className="inline-flex items-center gap-1.5 hover:text-brand transition-colors"
                        >
                          <BedDouble className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
                          {child.hostelSummary ? `Hostel: ${child.hostelSummary}` : "Day Scholar"}
                        </Link>
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-ink-muted">
                        <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                        {child.parentPhone}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-line">
                    {selected ? (
                      <>
                        <Link href="/parent">
                          <Button variant="primary" size="sm">
                            <LayoutDashboard className="w-4 h-4" aria-hidden="true" />
                            Active Dashboard
                          </Button>
                        </Link>
                        <div className="flex flex-wrap items-center gap-2">
                          <Link href="/parent/attendance">
                            <Button variant="outline" size="sm">
                              Attendance
                            </Button>
                          </Link>
                          <Link href="/parent/results">
                            <Button variant="outline" size="sm">
                              Results
                            </Button>
                          </Link>
                          <Link href="/parent/fees">
                            <Button variant={feePending ? "secondary" : "outline"} size="sm">
                              {feePending ? "Pay Fee" : "Fee Ledger"}
                            </Button>
                          </Link>
                        </div>
                      </>
                    ) : (
                      <>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => handleSelectChild(child)}
                        >
                          Switch to {child.firstName}
                          <ArrowRight className="w-4 h-4" aria-hidden="true" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleSelectChild(child, "/parent/fees")}
                        >
                          {feePending ? `Switch & Pay ₹${child.feeDueAmount.toLocaleString("en-IN")}` : "Switch & Open Fees"}
                        </Button>
                      </>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>

          {activeChild ? (
            <Card className="p-5 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-ink">
                    Quick Portal Access — {activeChild.name}
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    Jump directly to any module pre-filtered for {activeChild.firstName} ({activeChild.className}–{activeChild.section})
                  </p>
                </div>
                <StatusBadge tone="primary">Viewing: {activeChild.firstName}</StatusBadge>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  {
                    href: "/parent",
                    title: "Overview Dashboard",
                    sub: "Summary metrics, receipts & school circulars",
                    icon: LayoutDashboard,
                    toneClass: "bg-brand-soft text-brand",
                  },
                  {
                    href: "/parent/attendance",
                    title: "Attendance Tracker",
                    sub:
                      activeChild.attendancePct !== null
                        ? `${activeChild.attendancePct}% recorded (${activeChild.attendancePresent}/${activeChild.attendanceTotal} days)`
                        : "Daily gate check-ins & leave history",
                    icon: CalendarCheck,
                    toneClass: "bg-success-soft text-success",
                  },
                  {
                    href: "/parent/results",
                    title: "Exam Results",
                    sub:
                      activeChild.termAvgPct !== null
                        ? `${activeChild.termAvgPct}% average across ${activeChild.marksCount} ${activeChild.marksCount === 1 ? "subject" : "subjects"}`
                        : "Subject-wise scores & report card",
                    icon: Award,
                    toneClass: "bg-info-soft text-info",
                  },
                  {
                    href: "/parent/fees",
                    title: "Fees & Payment",
                    sub:
                      activeChild.feeDueAmount > 0
                        ? `₹${activeChild.feeDueAmount.toLocaleString("en-IN")} balance pending`
                        : `${activeChild.receiptCount} receipt(s) • All dues cleared`,
                    icon: CreditCard,
                    toneClass:
                      activeChild.feeDueAmount > 0
                        ? "bg-danger-soft text-danger"
                        : "bg-success-soft text-success",
                  },
                  {
                    href: "/parent/hostel",
                    title: "Hostel Info",
                    sub: activeChild.hostelSummary ?? "Day Scholar • Check bed & room info",
                    icon: Building2,
                    toneClass: "bg-brand-soft text-brand",
                  },
                  {
                    href: "/parent/homework",
                    title: "Homework Status",
                    sub:
                      activeChild.pendingHomework > 0
                        ? `${activeChild.pendingHomework} pending assignment(s)`
                        : "All assigned tasks up to date",
                    icon: FileText,
                    toneClass: "bg-warning-soft text-warning",
                  },
                  {
                    href: "/parent/messages",
                    title: "Teacher Messages",
                    sub: "Chat with teachers or hostel staff",
                    icon: Mail,
                    toneClass: "bg-info-soft text-info",
                  },
                  {
                    href: "/parent/leave",
                    title: "Apply Leave",
                    sub: "Submit medical or planned leave request",
                    icon: CalendarClock,
                    toneClass: "bg-subtle text-ink-secondary",
                  },
                ].map((item) => {
                  const IconComp = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="group flex items-center gap-3 rounded-lg border border-line bg-surface p-3.5 hover:border-brand/50 hover:bg-subtle/40 transition-colors"
                    >
                      <span
                        className={cn(
                          "w-10 h-10 rounded-lg inline-flex items-center justify-center shrink-0",
                          item.toneClass,
                        )}
                      >
                        <IconComp className="w-5 h-5" aria-hidden="true" />
                      </span>
                      <div className="flex flex-col min-w-0 flex-1">
                        <span className="text-sm font-semibold text-ink group-hover:text-brand transition-colors">
                          {item.title}
                        </span>
                        <span className="text-xs text-ink-muted truncate">{item.sub}</span>
                      </div>
                      <ArrowRight
                        className="w-4 h-4 text-ink-muted group-hover:text-brand group-hover:translate-x-0.5 transition-all shrink-0"
                        aria-hidden="true"
                      />
                    </Link>
                  );
                })}
              </div>
            </Card>
          ) : null}
        </div>
      )}
    </AppShell>
  );
}
