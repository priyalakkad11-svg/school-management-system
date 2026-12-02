"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { findMatchingHoliday, getTodayIsoDate } from "@/lib/holiday-utils";
import { getTenantSession } from "@/lib/tenant-context";
import { formatInr } from "@/lib/utils";
import type {
  DashboardActivityRow,
  DashboardChartDatum,
  DashboardKpi,
  DashboardNoticeItem,
} from "@/components/templates/DashboardPage";

function formatCompactInr(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return "₹0";
  if (amount >= 10_000_000) return `₹${(amount / 10_000_000).toFixed(2)} Cr`;
  if (amount >= 100_000) return `₹${(amount / 100_000).toFixed(2)} L`;
  return formatInr(amount);
}

function monthKeyFromIso(iso: string): string {
  return iso.slice(0, 7);
}

function monthLabel(ym: string): string {
  const [y, m] = ym.split("-").map((n) => Number(n));
  if (!y || !m) return ym;
  return new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, 1)),
  );
}

function buildRecentMonthKeys(count = 6): string[] {
  const today = new Date(`${getTodayIsoDate()}T00:00:00Z`);
  const keys: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const dt = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - i, 1));
    keys.push(dt.toISOString().slice(0, 7));
  }
  return keys;
}

export async function getLiveDashboardTrendAction(): Promise<DashboardChartDatum[]> {
  const ctx = await getTenantSession();
  if (!ctx) return [];
  const admin = createAdminClient();
  const keys = buildRecentMonthKeys(6);
  const since = `${keys[0]}-01`;

  const [rcpRes, attRes, holRes] = await Promise.all([
    admin
      .from("fee_receipts")
      .select("amount_inr, paid_at")
      .eq("school_id", ctx.schoolId)
      .gte("paid_at", `${since}T00:00:00Z`)
      .limit(2000),
    admin
      .from("student_attendance")
      .select("attendance_date, status")
      .eq("school_id", ctx.schoolId)
      .gte("attendance_date", since)
      .limit(5000),
    admin
      .from("school_holidays")
      .select("title, holiday_date, end_date, category")
      .eq("school_id", ctx.schoolId),
  ]);

  const holidays = holRes.data ?? [];
  const feeByMonth = new Map<string, number>();
  for (const r of rcpRes.data ?? []) {
    const k = monthKeyFromIso(r.paid_at);
    feeByMonth.set(k, (feeByMonth.get(k) ?? 0) + Number(r.amount_inr ?? 0));
  }

  const attByMonth = new Map<string, { present: number; total: number }>();
  for (const a of attRes.data ?? []) {
    if (findMatchingHoliday(holidays, a.attendance_date)) continue;
    const k = monthKeyFromIso(a.attendance_date);
    const cur = attByMonth.get(k) ?? { present: 0, total: 0 };
    cur.total += 1;
    if (a.status === "Present" || a.status === "Late") cur.present += 1;
    attByMonth.set(k, cur);
  }

  return keys.map((ym) => {
    const att = attByMonth.get(ym);
    const feeInr = feeByMonth.get(ym) ?? 0;
    return {
      month: monthLabel(ym),
      feeLakhs: Number((feeInr / 100_000).toFixed(2)),
      attendancePct: att && att.total > 0 ? Number(((att.present / att.total) * 100).toFixed(1)) : 0,
    };
  });
}

export async function getAdminDashboardDataAction(): Promise<{
  title: string;
  subtitle: string;
  kpis: DashboardKpi[];
  chartData: DashboardChartDatum[];
  notices: DashboardNoticeItem[];
  tableRows: DashboardActivityRow[];
}> {
  const ctx = await getTenantSession();
  if (!ctx) {
    return {
      title: "School Admin Dashboard",
      subtitle: "Sign in to view school analytics",
      kpis: [
        { title: "Total Students", value: "0", delta: "No session", deltaTone: "neutral" },
        { title: "Teachers & Staff", value: "0", delta: "No session", deltaTone: "neutral" },
        { title: "Today's Attendance", value: "—", delta: "Sign in required", deltaTone: "neutral" },
        { title: "Fees Collected (YTD)", value: "₹0", delta: "No receipts", deltaTone: "neutral" },
      ],
      chartData: [],
      notices: [],
      tableRows: [],
    };
  }

  const admin = createAdminClient();
  const todayIso = getTodayIsoDate();

  const [
    ayRes,
    stuRes,
    staffRes,
    attRes,
    holRes,
    rcpRes,
    refundRes,
    noticesRes,
    enqRes,
    certRes,
    leavesRes,
    chartData,
  ] = await Promise.all([
    admin
      .from("academic_years")
      .select("name, status")
      .eq("school_id", ctx.schoolId)
      .is("deleted_at", null)
      .order("start_date", { ascending: false })
      .limit(5),
    admin
      .from("students")
      .select("id, status, fee_balance_inr")
      .eq("school_id", ctx.schoolId)
      .is("deleted_at", null)
      .limit(2000),
    admin
      .from("staff_members")
      .select("id, category")
      .eq("school_id", ctx.schoolId)
      .is("deleted_at", null)
      .limit(1000),
    admin
      .from("student_attendance")
      .select("attendance_date, status")
      .eq("school_id", ctx.schoolId)
      .order("attendance_date", { ascending: false })
      .limit(3000),
    admin
      .from("school_holidays")
      .select("title, holiday_date, end_date, category")
      .eq("school_id", ctx.schoolId),
    admin
      .from("fee_receipts")
      .select("id, receipt_number, amount_inr, paid_at, students(full_name, section_name, school_classes(name))")
      .eq("school_id", ctx.schoolId)
      .order("paid_at", { ascending: false })
      .limit(500),
    admin
      .from("fee_refunds")
      .select("amount_inr")
      .eq("school_id", ctx.schoolId)
      .limit(500),
    admin
      .from("notices")
      .select("id, title, category")
      .eq("school_id", ctx.schoolId)
      .order("published_at", { ascending: false })
      .limit(4),
    admin
      .from("admission_enquiries")
      .select("id, enquiry_no, applicant_name, applying_grade, status, created_at")
      .eq("school_id", ctx.schoolId)
      .order("created_at", { ascending: false })
      .limit(3),
    admin
      .from("issued_certificates")
      .select("id, certificate_no, doc_type, issued_on, students(full_name, section_name, school_classes(name))")
      .eq("school_id", ctx.schoolId)
      .order("created_at", { ascending: false })
      .limit(3),
    admin
      .from("staff_leave_requests")
      .select("id")
      .eq("school_id", ctx.schoolId)
      .eq("status", "Pending"),
    getLiveDashboardTrendAction(),
  ]);

  const activeAy =
    (ayRes.data ?? []).find((a) => a.status === "Active") ?? ayRes.data?.[0];
  const ayLabel = activeAy?.name ? `Academic Year ${activeAy.name}` : "Current Academic Year";

  const students = stuRes.data ?? [];
  const activeStudents = students.filter((s) => s.status === "Active").length;
  const dueFamilies = students.filter((s) => Number(s.fee_balance_inr ?? 0) > 0).length;

  const staffRows = staffRes.data ?? [];
  const facultyCount = staffRows.filter((s) => s.category === "Teacher").length;
  const supportCount = staffRows.length - facultyCount;

  const holidays = holRes.data ?? [];
  const todayHoliday = findMatchingHoliday(holidays, todayIso);
  const nonHolidayAtt = (attRes.data ?? []).filter(
    (a) => !findMatchingHoliday(holidays, a.attendance_date),
  );
  const latestAttDate = nonHolidayAtt[0]?.attendance_date ?? todayIso;
  const latestDayRows = nonHolidayAtt.filter((a) => a.attendance_date === latestAttDate);
  const presentCount = latestDayRows.filter(
    (a) => a.status === "Present" || a.status === "Late",
  ).length;
  const absentCount = latestDayRows.filter((a) => a.status === "Absent").length;
  const attPct =
    latestDayRows.length > 0 ? ((presentCount / latestDayRows.length) * 100).toFixed(1) : null;

  const receipts = rcpRes.data ?? [];
  const grossCollected = receipts.reduce((sum, r) => sum + Number(r.amount_inr ?? 0), 0);
  const totalRefunds = (refundRes.data ?? []).reduce((sum, r) => sum + Number(r.amount_inr ?? 0), 0);
  const netCollected = Math.max(0, grossCollected - totalRefunds);

  const kpis: DashboardKpi[] = [
    {
      title: "Total Students",
      value: students.length.toLocaleString("en-IN"),
      delta: `${activeStudents} active • ${dueFamilies} with fee due`,
      deltaTone: "success",
    },
    {
      title: "Teachers & Staff",
      value: staffRows.length.toLocaleString("en-IN"),
      delta: `${facultyCount} Faculty • ${supportCount} Staff`,
      deltaTone: "success",
    },
    {
      title: "Today's Attendance",
      value: todayHoliday ? "Holiday" : attPct ? `${attPct}%` : "Not Marked",
      delta: todayHoliday
        ? `${todayHoliday.title} (Excluded)`
        : latestDayRows.length > 0
          ? `${presentCount} Present • ${absentCount} Absent (${latestAttDate})`
          : "No non-holiday registers recorded",
      deltaTone: todayHoliday ? "info" : absentCount > 0 ? "warning" : "success",
    },
    {
      title: "Fees Collected (YTD)",
      value: formatCompactInr(netCollected),
      delta: `${receipts.length} receipt(s)${totalRefunds > 0 ? ` • ${formatCompactInr(totalRefunds)} refunded` : ""}`,
      deltaTone: "success",
    },
  ];

  const pendingLeaves = (leavesRes.data ?? []).length;
  const notices: DashboardNoticeItem[] = (noticesRes.data ?? []).map((n) => ({
    id: n.id,
    title: n.title,
    tag: n.category || "Notice",
    tone:
      n.category === "Urgent"
        ? "danger"
        : n.category === "Exam"
          ? "info"
          : n.category === "Holiday"
            ? "warning"
            : "success",
    href: "/admin/communication/notices",
  }));
  if (pendingLeaves > 0 && notices.length < 4) {
    notices.unshift({
      id: "pending-leaves-alert",
      title: `${pendingLeaves} Staff / Teacher Leave Request(s) Pending`,
      tag: "HR",
      tone: "warning",
      href: "/admin/staff/leave-requests",
    });
  }

  const activityRows: DashboardActivityRow[] = [];
  for (const r of receipts.slice(0, 3)) {
    const stu = Array.isArray(r.students) ? r.students[0] : r.students;
    const cls = stu?.school_classes
      ? Array.isArray(stu.school_classes)
        ? stu.school_classes[0]
        : stu.school_classes
      : null;
    activityRows.push({
      id: `rcp-${r.id}`,
      cells: [
        `${stu?.full_name ?? "Student"} (${r.receipt_number})`,
        `${cls?.name ?? "Class"}–${stu?.section_name ?? "A"}`,
        "Fee Collection",
        new Date(r.paid_at).toLocaleDateString("en-IN"),
      ],
      badge: { label: `${formatInr(Number(r.amount_inr))} Paid`, tone: "success" },
      href: `/admin/fees/receipt?id=${encodeURIComponent(r.id)}`,
    });
  }
  for (const e of (enqRes.data ?? []).slice(0, 2)) {
    activityRows.push({
      id: `enq-${e.id}`,
      cells: [
        `${e.applicant_name} (${e.enquiry_no})`,
        e.applying_grade,
        "Admission Enquiry",
        new Date(e.created_at).toLocaleDateString("en-IN"),
      ],
      badge: { label: e.status, tone: e.status === "Admitted" ? "success" : "info" },
      href: "/admin/students/applications",
    });
  }
  for (const c of (certRes.data ?? []).slice(0, 1)) {
    const stu = Array.isArray(c.students) ? c.students[0] : c.students;
    const cls = stu?.school_classes
      ? Array.isArray(stu.school_classes)
        ? stu.school_classes[0]
        : stu.school_classes
      : null;
    activityRows.push({
      id: `cert-${c.id}`,
      cells: [
        `${stu?.full_name ?? "Student"} (${c.certificate_no})`,
        `${cls?.name ?? "Class"}–${stu?.section_name ?? "A"}`,
        c.doc_type,
        c.issued_on,
      ],
      badge: { label: "Issued", tone: "primary" },
      href: "/admin/documents",
    });
  }

  return {
    title: ctx.role === "principal" ? "Principal Dashboard" : "School Admin Dashboard",
    subtitle: `${ctx.schoolName} • ${ayLabel}`,
    kpis,
    chartData,
    notices: notices.slice(0, 4),
    tableRows: activityRows.slice(0, 6),
  };
}

export async function getAttendanceReportDataAction(): Promise<{
  kpis: DashboardKpi[];
  tableRows: DashboardActivityRow[];
}> {
  const ctx = await getTenantSession();
  if (!ctx) return { kpis: [], tableRows: [] };
  const admin = createAdminClient();
  const todayIso = getTodayIsoDate();

  const [classesRes, stuRes, attRes, holRes] = await Promise.all([
    admin
      .from("school_classes")
      .select("id, name, grade_order")
      .eq("school_id", ctx.schoolId)
      .is("deleted_at", null)
      .order("grade_order"),
    admin
      .from("students")
      .select("id, class_id, section_name")
      .eq("school_id", ctx.schoolId)
      .eq("status", "Active")
      .is("deleted_at", null)
      .limit(2000),
    admin
      .from("student_attendance")
      .select("student_id, class_id, section_name, attendance_date, status")
      .eq("school_id", ctx.schoolId)
      .limit(5000),
    admin
      .from("school_holidays")
      .select("title, holiday_date, end_date, category")
      .eq("school_id", ctx.schoolId),
  ]);

  const holidays = holRes.data ?? [];
  const todayHoliday = findMatchingHoliday(holidays, todayIso);

  // Exclude scheduled school holidays from all attendance totals and percentages
  const validAtt = (attRes.data ?? []).filter(
    (a) => !findMatchingHoliday(holidays, a.attendance_date),
  );

  const totalMarked = validAtt.length;
  const totalPresent = validAtt.filter(
    (a) => a.status === "Present" || a.status === "Late",
  ).length;
  const ytdPct = totalMarked > 0 ? ((totalPresent / totalMarked) * 100).toFixed(1) : "—";

  const latestDate = validAtt.reduce(
    (max, a) => (a.attendance_date > max ? a.attendance_date : max),
    "",
  );
  const latestRows = latestDate ? validAtt.filter((a) => a.attendance_date === latestDate) : [];
  const latestPresent = latestRows.filter(
    (a) => a.status === "Present" || a.status === "Late",
  ).length;

  const stuStats = new Map<string, { present: number; total: number }>();
  for (const a of validAtt) {
    const cur = stuStats.get(a.student_id) ?? { present: 0, total: 0 };
    cur.total += 1;
    if (a.status === "Present" || a.status === "Late") cur.present += 1;
    stuStats.set(a.student_id, cur);
  }

  let lowAttendanceTotal = 0;
  for (const [, stat] of stuStats) {
    if (stat.total > 0 && (stat.present / stat.total) * 100 < 85) {
      lowAttendanceTotal += 1;
    }
  }

  const classMap = new Map((classesRes.data ?? []).map((c) => [c.id, c.name]));
  const sectionBuckets = new Map<
    string,
    { label: string; strength: number; present: number; total: number; below85: number }
  >();

  for (const s of stuRes.data ?? []) {
    const clsName = classMap.get(s.class_id ?? "") ?? "Unassigned";
    const sec = s.section_name || "A";
    const key = `${s.class_id ?? "none"}::${sec}`;
    const bucket = sectionBuckets.get(key) ?? {
      label: `${clsName}–${sec}`,
      strength: 0,
      present: 0,
      total: 0,
      below85: 0,
    };
    bucket.strength += 1;
    const st = stuStats.get(s.id);
    if (st && st.total > 0 && (st.present / st.total) * 100 < 85) {
      bucket.below85 += 1;
    }
    sectionBuckets.set(key, bucket);
  }

  for (const a of validAtt) {
    const clsName = classMap.get(a.class_id) ?? "Class";
    const sec = a.section_name || "A";
    const key = `${a.class_id}::${sec}`;
    const bucket = sectionBuckets.get(key) ?? {
      label: `${clsName}–${sec}`,
      strength: 0,
      present: 0,
      total: 0,
      below85: 0,
    };
    bucket.total += 1;
    if (a.status === "Present" || a.status === "Late") bucket.present += 1;
    sectionBuckets.set(key, bucket);
  }

  const tableRows: DashboardActivityRow[] = Array.from(sectionBuckets.entries())
    .sort((a, b) => a[1].label.localeCompare(b[1].label))
    .map(([key, b]) => {
      const pct = b.total > 0 ? (b.present / b.total) * 100 : null;
      return {
        id: key,
        cells: [
          b.label,
          String(b.strength),
          pct !== null ? `${pct.toFixed(1)}%` : "Not Marked",
          String(b.below85),
        ],
        badge:
          pct === null
            ? { label: "No Register", tone: "neutral" }
            : pct >= 90
              ? { label: "Healthy", tone: "success" }
              : { label: "Watchlist", tone: "warning" },
        href: "/admin/attendance/students",
      };
    });

  return {
    kpis: [
      {
        title: "School Avg (YTD)",
        value: ytdPct === "—" ? "—" : `${ytdPct}%`,
        delta: `${totalPresent} / ${totalMarked} non-holiday entries`,
        deltaTone: "success",
      },
      {
        title: "Latest Marked Register",
        value: todayHoliday ? "Holiday" : `${latestPresent} / ${latestRows.length}`,
        delta: todayHoliday
          ? `${todayHoliday.title} (Blocked)`
          : latestDate
            ? `Register date: ${latestDate}`
            : "No attendance registers yet",
        deltaTone: todayHoliday ? "info" : "success",
      },
      {
        title: "Low Attendance (<85%)",
        value: String(lowAttendanceTotal),
        delta: "Across active student registers",
        deltaTone: lowAttendanceTotal > 0 ? "warning" : "success",
      },
      {
        title: "Holidays Excluded",
        value: String(holidays.length),
        delta: "Never counted as absent",
        deltaTone: "info",
      },
    ],
    tableRows,
  };
}

export async function getFeeReportDataAction(): Promise<{
  kpis: DashboardKpi[];
  chartData: DashboardChartDatum[];
  tableRows: DashboardActivityRow[];
}> {
  const ctx = await getTenantSession();
  if (!ctx) return { kpis: [], chartData: [], tableRows: [] };
  const admin = createAdminClient();

  const [rcpRes, refundRes, stuRes, chartData] = await Promise.all([
    admin
      .from("fee_receipts")
      .select("id, amount_inr, concession_inr, payment_mode")
      .eq("school_id", ctx.schoolId)
      .limit(2000),
    admin
      .from("fee_refunds")
      .select("receipt_id, amount_inr")
      .eq("school_id", ctx.schoolId)
      .limit(1000),
    admin
      .from("students")
      .select("id, fee_balance_inr")
      .eq("school_id", ctx.schoolId)
      .is("deleted_at", null)
      .gt("fee_balance_inr", 0)
      .limit(2000),
    getLiveDashboardTrendAction(),
  ]);

  const receipts = rcpRes.data ?? [];
  const refunds = refundRes.data ?? [];
  const receiptModeById = new Map(receipts.map((r) => [r.id, r.payment_mode]));

  const grossInr = receipts.reduce((sum, r) => sum + Number(r.amount_inr ?? 0), 0);
  const concessionInr = receipts.reduce((sum, r) => sum + Number(r.concession_inr ?? 0), 0);
  const refundedInr = refunds.reduce((sum, r) => sum + Number(r.amount_inr ?? 0), 0);
  const netInr = Math.max(0, grossInr - refundedInr);

  const digitalModes = new Set(["UPI", "Bank Transfer", "Card", "Online"]);
  const digitalInr = receipts
    .filter((r) => digitalModes.has(r.payment_mode))
    .reduce((sum, r) => sum + Number(r.amount_inr ?? 0), 0);
  const digitalPct = grossInr > 0 ? ((digitalInr / grossInr) * 100).toFixed(1) : "0.0";

  const outstandingInr = (stuRes.data ?? []).reduce(
    (sum, s) => sum + Number(s.fee_balance_inr ?? 0),
    0,
  );
  const pendingCount = (stuRes.data ?? []).length;

  const byMode = new Map<string, { count: number; gross: number; refunds: number }>();
  for (const r of receipts) {
    const m = r.payment_mode || "Other";
    const cur = byMode.get(m) ?? { count: 0, gross: 0, refunds: 0 };
    cur.count += 1;
    cur.gross += Number(r.amount_inr ?? 0);
    byMode.set(m, cur);
  }
  for (const rf of refunds) {
    const mode = receiptModeById.get(rf.receipt_id) ?? "Other";
    const cur = byMode.get(mode) ?? { count: 0, gross: 0, refunds: 0 };
    cur.refunds += Number(rf.amount_inr ?? 0);
    byMode.set(mode, cur);
  }

  const tableRows: DashboardActivityRow[] = Array.from(byMode.entries())
    .sort((a, b) => b[1].gross - a[1].gross)
    .map(([mode, info]) => ({
      id: `mode-${mode}`,
      cells: [
        mode,
        String(info.count),
        formatCompactInr(info.gross),
        formatInr(info.refunds),
      ],
      badge: {
        label: info.refunds > 0 ? "Refunds Audited" : "Reconciled",
        tone: info.refunds > 0 ? "info" : "success",
      },
      href: "/admin/fees/collect",
    }));

  return {
    kpis: [
      {
        title: "Net Collected (YTD)",
        value: formatCompactInr(netInr),
        delta: `${receipts.length} gapless receipt(s)`,
        deltaTone: "success",
      },
      {
        title: "Digital Payment Share",
        value: `${digitalPct}%`,
        delta: `${formatCompactInr(digitalInr)} via UPI/Bank/Card`,
        deltaTone: "success",
      },
      {
        title: "Outstanding Term Dues",
        value: formatCompactInr(outstandingInr),
        delta: `${pendingCount} student ledger(s) pending`,
        deltaTone: pendingCount > 0 ? "warning" : "success",
      },
      {
        title: "Concessions & Refunds",
        value: formatCompactInr(concessionInr + refundedInr),
        delta: `${formatInr(concessionInr)} waivers • ${formatInr(refundedInr)} refunded`,
        deltaTone: "info",
      },
    ],
    chartData,
    tableRows,
  };
}

export async function getExamAnalyticsDataAction(): Promise<{
  kpis: DashboardKpi[];
  tableRows: DashboardActivityRow[];
}> {
  const ctx = await getTenantSession();
  if (!ctx) return { kpis: [], tableRows: [] };
  const admin = createAdminClient();

  const [examsRes, marksRes, classesRes] = await Promise.all([
    admin
      .from("exams")
      .select("id, name, status")
      .eq("school_id", ctx.schoolId)
      .order("start_date", { ascending: false }),
    admin
      .from("exam_marks")
      .select(
        "student_id, exam_id, subject_id, theory_marks, practical_marks, max_marks, is_absent, students(full_name, class_id, section_name), subjects(name, code)",
      )
      .eq("school_id", ctx.schoolId)
      .limit(2000),
    admin
      .from("school_classes")
      .select("id, name, grade_order")
      .eq("school_id", ctx.schoolId)
      .is("deleted_at", null)
      .order("grade_order"),
  ]);

  const marks = marksRes.data ?? [];
  const classMap = new Map((classesRes.data ?? []).map((c) => [c.id, c.name]));

  // Aggregate per student
  const studentTotals = new Map<
    string,
    { name: string; cohort: string; obtained: number; max: number }
  >();
  const subjectTotals = new Map<string, { name: string; obtained: number; max: number }>();

  for (const m of marks) {
    const stu = Array.isArray(m.students) ? m.students[0] : m.students;
    const sub = Array.isArray(m.subjects) ? m.subjects[0] : m.subjects;
    const obt = m.is_absent ? 0 : Number(m.theory_marks ?? 0) + Number(m.practical_marks ?? 0);
    const max = Math.max(1, Number(m.max_marks ?? 100));

    const clsName = classMap.get(stu?.class_id ?? "") ?? "Class";
    const cohort = `${clsName}–${stu?.section_name ?? "A"}`;
    const curStu = studentTotals.get(m.student_id) ?? {
      name: stu?.full_name ?? "Student",
      cohort,
      obtained: 0,
      max: 0,
    };
    curStu.obtained += obt;
    curStu.max += max;
    studentTotals.set(m.student_id, curStu);

    const subName = sub?.name ? `${sub.name}${sub.code ? ` (${sub.code})` : ""}` : "Subject";
    const curSub = subjectTotals.get(m.subject_id) ?? { name: subName, obtained: 0, max: 0 };
    curSub.obtained += obt;
    curSub.max += max;
    subjectTotals.set(m.subject_id, curSub);
  }

  let passedCount = 0;
  let distinctionCount = 0;
  let remedialCount = 0;

  const cohortStats = new Map<
    string,
    {
      appeared: number;
      pctSum: number;
      distinctions: number;
      topperName: string;
      topperPct: number;
    }
  >();

  for (const [, st] of studentTotals) {
    const pct = st.max > 0 ? (st.obtained / st.max) * 100 : 0;
    if (pct >= 33) passedCount += 1;
    else remedialCount += 1;
    if (pct >= 90) distinctionCount += 1;

    const coh = cohortStats.get(st.cohort) ?? {
      appeared: 0,
      pctSum: 0,
      distinctions: 0,
      topperName: st.name,
      topperPct: -1,
    };
    coh.appeared += 1;
    coh.pctSum += pct;
    if (pct >= 90) coh.distinctions += 1;
    if (pct > coh.topperPct) {
      coh.topperPct = pct;
      coh.topperName = st.name;
    }
    cohortStats.set(st.cohort, coh);
  }

  const totalStudentsEvaluated = studentTotals.size;
  const passRate =
    totalStudentsEvaluated > 0 ? `${((passedCount / totalStudentsEvaluated) * 100).toFixed(1)}%` : "—";

  let topSubName = "No Marks Yet";
  let topSubPct = -1;
  for (const [, s] of subjectTotals) {
    const pct = s.max > 0 ? (s.obtained / s.max) * 100 : 0;
    if (pct > topSubPct) {
      topSubPct = pct;
      topSubName = s.name;
    }
  }

  const latestExam = examsRes.data?.[0];
  const examStatusLabel = latestExam?.status === "Published" ? "Published" : "Live Draft";

  const tableRows: DashboardActivityRow[] = Array.from(cohortStats.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([cohort, c]) => ({
      id: `cohort-${cohort}`,
      cells: [
        cohort,
        String(c.appeared),
        `${(c.pctSum / c.appeared).toFixed(1)}%`,
        String(c.distinctions),
        `${c.topperName} (${c.topperPct.toFixed(1)}%)`,
      ],
      badge: {
        label: c.topperPct >= 90 ? "Top Cohort" : examStatusLabel,
        tone: c.topperPct >= 90 ? "primary" : "success",
      },
      href: "/admin/exams/report-card",
    }));

  return {
    kpis: [
      {
        title: "Overall Pass Rate",
        value: passRate,
        delta: `${passedCount} / ${totalStudentsEvaluated} evaluated students`,
        deltaTone: "success",
      },
      {
        title: "Distinctions (≥90%)",
        value: String(distinctionCount),
        delta: `${marks.length} subject mark entries`,
        deltaTone: "success",
      },
      {
        title: "Top Subject Avg",
        value: topSubPct >= 0 ? `${topSubPct.toFixed(1)}%` : "—",
        delta: topSubName,
        deltaTone: "info",
      },
      {
        title: "Remedial Flagged (<33%)",
        value: String(remedialCount),
        delta: latestExam ? `Latest: ${latestExam.name}` : "No exams yet",
        deltaTone: remedialCount > 0 ? "warning" : "success",
      },
    ],
    tableRows,
  };
}
