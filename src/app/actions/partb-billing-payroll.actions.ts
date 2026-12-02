"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { dispatchCommunication } from "@/lib/comms-adapter";
import { getErrorMessage } from "@/lib/errors";
import { getTodayIsoDate } from "@/lib/holiday-utils";
import { resolveScopedWardIds } from "@/lib/parent-scope";
import { getTenantSession, requireTenantWrite } from "@/lib/tenant-context";
import type { ActionResult } from "@/app/actions/auth.actions";

function canManageFees(ctx: { role: string; subRole?: string | null }): boolean {
  return (
    ctx.role === "admin" ||
    ctx.role === "school_admin" ||
    ctx.role === "principal" ||
    ctx.role === "super_admin" ||
    (ctx.role === "staff" && ctx.subRole === "accountant")
  );
}

export async function listFeeDemandScheduleAction() {
  const ctx = await getTenantSession();
  if (!ctx) return { ok: false as const, error: "Authentication required." };
  const admin = createAdminClient();

  const [structRes, classesRes, demandsRes, concessionsRes] = await Promise.all([
    admin
      .from("fee_structures")
      .select("id, class_id, amount_inr, due_date, late_fee_per_day_inr, school_classes(name), fee_heads(name, frequency)")
      .eq("school_id", ctx.schoolId)
      .order("due_date", { ascending: true }),
    admin
      .from("school_classes")
      .select("id, name")
      .eq("school_id", ctx.schoolId)
      .is("deleted_at", null)
      .order("grade_order"),
    admin
      .from("fee_demands")
      .select(
        "id, student_id, billing_period, base_amount_inr, concession_inr, late_fee_inr, net_demand_inr, due_date, status, created_at, students(full_name, admission_no, section_name), fee_structures(fee_heads(name), school_classes(name))",
      )
      .eq("school_id", ctx.schoolId)
      .order("created_at", { ascending: false })
      .limit(150),
    admin
      .from("fee_concessions")
      .select("id")
      .eq("school_id", ctx.schoolId)
      .eq("status", "Active"),
  ]);

  return {
    ok: true as const,
    data: {
      structures: structRes.data ?? [],
      classes: classesRes.data ?? [],
      demands: demandsRes.data ?? [],
      activeConcessionsCount: (concessionsRes.data ?? []).length,
    },
  };
}

export async function generateFeeDemandsAction(params: {
  structureId?: string;
  classId?: string;
  billingPeriod: string;
  applyOverdueLateFee?: boolean;
}): Promise<
  ActionResult<{
    createdCount: number;
    skippedCount: number;
    totalNetInr: number;
    totalConcessionInr: number;
    totalLateFeeInr: number;
  }>
> {
  const auth = await requireTenantWrite("staff_or_admin");
  if (!auth.admin || !auth.ctx || auth.error) {
    return { ok: false, error: auth.error ?? "Unauthorized" };
  }
  if (!canManageFees(auth.ctx)) {
    return { ok: false, error: "School Admin or Accountant privileges required to bill fees." };
  }
  const period = params.billingPeriod.trim();
  if (period.length < 3) {
    return { ok: false, error: "Provide a valid billing period (e.g., Term 2 Dec 2026)." };
  }

  let structQuery = auth.admin
    .from("fee_structures")
    .select("id, class_id, amount_inr, due_date, late_fee_per_day_inr, fee_heads(name)")
    .eq("school_id", auth.ctx.schoolId);
  if (params.structureId) {
    structQuery = structQuery.eq("id", params.structureId);
  } else if (params.classId) {
    structQuery = structQuery.eq("class_id", params.classId);
  }

  const [{ data: structures }, { data: existingDemands }, { data: concessions }] = await Promise.all([
    structQuery,
    auth.admin
      .from("fee_demands")
      .select("student_id, fee_structure_id")
      .eq("school_id", auth.ctx.schoolId)
      .eq("billing_period", period),
    auth.admin
      .from("fee_concessions")
      .select("student_id, concession_type, concession_value")
      .eq("school_id", auth.ctx.schoolId)
      .eq("status", "Active"),
  ]);

  if (!structures || structures.length === 0) {
    return { ok: false, error: "No matching fee structures found to generate demands." };
  }

  const targetClassIds = Array.from(new Set(structures.map((s) => s.class_id)));
  const { data: students } = await auth.admin
    .from("students")
    .select("id, class_id, full_name, fee_balance_inr, profile_id")
    .eq("school_id", auth.ctx.schoolId)
    .in("class_id", targetClassIds)
    .eq("status", "Active")
    .is("deleted_at", null)
    .limit(1000);

  if (!students || students.length === 0) {
    return { ok: false, error: "No active students enrolled in the selected fee structure class(es)." };
  }

  const existingKeys = new Set(
    (existingDemands ?? []).map((d) => `${d.student_id}::${d.fee_structure_id}`),
  );
  const concessionByStudent = new Map<
    string,
    Array<{ concession_type: string; concession_value: number }>
  >();
  for (const c of concessions ?? []) {
    const arr = concessionByStudent.get(c.student_id) ?? [];
    arr.push({ concession_type: c.concession_type, concession_value: Number(c.concession_value) });
    concessionByStudent.set(c.student_id, arr);
  }

  const todayIso = getTodayIsoDate();
  const todayMs = new Date(`${todayIso}T00:00:00Z`).getTime();

  const insertRows: Array<{
    school_id: string;
    student_id: string;
    fee_structure_id: string;
    billing_period: string;
    base_amount_inr: number;
    concession_inr: number;
    late_fee_inr: number;
    net_demand_inr: number;
    due_date: string;
    status: "Pending";
    created_by: string;
  }> = [];
  const deltaByStudent = new Map<string, number>();
  const notifRows: Array<{
    school_id: string;
    user_id: string;
    title: string;
    body: string;
    category: string;
    href: string;
  }> = [];

  let skippedCount = 0;
  let totalNetInr = 0;
  let totalConcessionInr = 0;
  let totalLateFeeInr = 0;

  for (const st of structures) {
    const baseAmt = Math.max(0, Number(st.amount_inr ?? 0));
    const perDayLate = Math.max(0, Number(st.late_fee_per_day_inr ?? 0));
    const dueMs = new Date(`${st.due_date}T00:00:00Z`).getTime();
    const overdueDays =
      params.applyOverdueLateFee && todayMs > dueMs
        ? Math.min(30, Math.floor((todayMs - dueMs) / 86_400_000))
        : 0;
    const rawLate = Math.min(Math.round(baseAmt * 0.5), overdueDays * perDayLate);
    const headObj = Array.isArray(st.fee_heads) ? st.fee_heads[0] : st.fee_heads;

    for (const stu of students) {
      if (stu.class_id !== st.class_id) continue;
      const key = `${stu.id}::${st.id}`;
      if (existingKeys.has(key)) {
        skippedCount += 1;
        continue;
      }

      let disc = 0;
      for (const c of concessionByStudent.get(stu.id) ?? []) {
        disc +=
          c.concession_type === "percent"
            ? Math.round((baseAmt * c.concession_value) / 100)
            : Math.round(c.concession_value);
      }
      disc = Math.min(baseAmt, Math.max(0, disc));
      const net = Math.max(0, baseAmt - disc + rawLate);

      insertRows.push({
        school_id: auth.ctx.schoolId,
        student_id: stu.id,
        fee_structure_id: st.id,
        billing_period: period,
        base_amount_inr: baseAmt,
        concession_inr: disc,
        late_fee_inr: rawLate,
        net_demand_inr: net,
        due_date: st.due_date,
        status: "Pending",
        created_by: auth.ctx.userId,
      });

      deltaByStudent.set(stu.id, (deltaByStudent.get(stu.id) ?? 0) + net);
      totalNetInr += net;
      totalConcessionInr += disc;
      totalLateFeeInr += rawLate;

      if (stu.profile_id) {
        notifRows.push({
          school_id: auth.ctx.schoolId,
          user_id: stu.profile_id,
          title: `Fee Demand Issued: ${headObj?.name ?? "Tuition"} (${period})`,
          body: `Net payable ₹${net.toLocaleString("en-IN")} due by ${st.due_date}.`,
          category: "fee_demand",
          href: "/student/fees",
        });
      }
    }
  }

  if (insertRows.length === 0) {
    return {
      ok: true,
      data: {
        createdCount: 0,
        skippedCount,
        totalNetInr: 0,
        totalConcessionInr: 0,
        totalLateFeeInr: 0,
      },
    };
  }

  const { error: insErr } = await auth.admin.from("fee_demands").insert(insertRows);
  if (insErr) return { ok: false, error: getErrorMessage(insErr) };

  const studentBalMap = new Map(students.map((s) => [s.id, Number(s.fee_balance_inr ?? 0)]));
  for (const [stuId, addAmt] of deltaByStudent.entries()) {
    await auth.admin
      .from("students")
      .update({ fee_balance_inr: (studentBalMap.get(stuId) ?? 0) + addAmt })
      .eq("id", stuId)
      .eq("school_id", auth.ctx.schoolId);
  }

  if (notifRows.length > 0) {
    await auth.admin.from("notifications").insert(notifRows);
  }

  revalidatePath("/admin");
  revalidatePath("/admin/fees/structure");
  revalidatePath("/admin/fees/collect");
  revalidatePath("/admin/fees/defaulters");
  revalidatePath("/admin/fees/reports");
  revalidatePath("/student/fees");
  revalidatePath("/parent/fees");

  return {
    ok: true,
    data: {
      createdCount: insertRows.length,
      skippedCount,
      totalNetInr,
      totalConcessionInr,
      totalLateFeeInr,
    },
  };
}

export async function sendFeeDefaulterRemindersAction(params: {
  studentIds: string[];
  applyLateFeeInr?: number;
}): Promise<ActionResult<{ sentCount: number; lateFeeUpdatedCount: number }>> {
  const auth = await requireTenantWrite("staff_or_admin");
  if (!auth.admin || !auth.ctx || auth.error) {
    return { ok: false, error: auth.error ?? "Unauthorized" };
  }
  if (!canManageFees(auth.ctx)) {
    return { ok: false, error: "School Admin or Accountant privileges required." };
  }
  if (params.studentIds.length === 0) {
    return { ok: false, error: "Select at least one student ledger row first." };
  }

  const { data: students } = await auth.admin
    .from("students")
    .select(
      "id, full_name, admission_no, fee_balance_inr, profile_id, emergency_contact, parent_students(is_primary, guardians(full_name, phone, email, consent_sms, profile_id))",
    )
    .eq("school_id", auth.ctx.schoolId)
    .in("id", params.studentIds)
    .gt("fee_balance_inr", 0);

  if (!students || students.length === 0) {
    return { ok: false, error: "No pending dues found for selected student(s)." };
  }

  const lateFee = Math.max(0, Math.round(Number(params.applyLateFeeInr ?? 0)));
  let sentCount = 0;
  let lateFeeUpdatedCount = 0;
  const notifInserts: Array<{
    school_id: string;
    user_id: string;
    title: string;
    body: string;
    category: string;
    href: string;
  }> = [];

  for (const stu of students) {
    const newBalance = Number(stu.fee_balance_inr) + lateFee;
    if (lateFee > 0) {
      await auth.admin
        .from("students")
        .update({ fee_balance_inr: newBalance })
        .eq("id", stu.id)
        .eq("school_id", auth.ctx.schoolId);
      lateFeeUpdatedCount += 1;
    }

    const links = Array.isArray(stu.parent_students) ? stu.parent_students : [];
    const primary = links.find((l) => l.is_primary) ?? links[0];
    const g = primary?.guardians
      ? Array.isArray(primary.guardians)
        ? primary.guardians[0]
        : primary.guardians
      : null;

    const recipient = g?.phone || g?.email || stu.emergency_contact || `${stu.admission_no}@guardian.local`;
    const channel = g?.consent_sms ? "SMS" : "Email";
    await dispatchCommunication({
      schoolId: auth.ctx.schoolId,
      channel,
      recipient,
      subject: `Fee Payment Reminder: ${stu.full_name} (${stu.admission_no})`,
      body: `Dear ${g?.full_name ?? "Parent"}, pending school fee due for ${stu.full_name} is INR ${newBalance.toLocaleString("en-IN")}. Pay online via Parent/Student Portal.`,
    });
    sentCount += 1;

    if (stu.profile_id) {
      notifInserts.push({
        school_id: auth.ctx.schoolId,
        user_id: stu.profile_id,
        title: `Fee Reminder (${stu.admission_no})`,
        body: `Outstanding fee balance of ₹${newBalance.toLocaleString("en-IN")}. Please complete payment.`,
        category: "fee_reminder",
        href: "/student/fees",
      });
    }
    if (g?.profile_id) {
      notifInserts.push({
        school_id: auth.ctx.schoolId,
        user_id: g.profile_id,
        title: `Fee Due Alert: ${stu.full_name}`,
        body: `Pending balance is ₹${newBalance.toLocaleString("en-IN")}. Tap to pay securely.`,
        category: "fee_reminder",
        href: "/parent/fees",
      });
    }
  }

  if (notifInserts.length > 0) {
    await auth.admin.from("notifications").insert(notifInserts);
  }

  revalidatePath("/admin/fees/defaulters");
  revalidatePath("/admin/communication/notifications-log");
  revalidatePath("/student/fees");
  revalidatePath("/parent/fees");
  return { ok: true, data: { sentCount, lateFeeUpdatedCount } };
}

export async function listPortalFeeDemandsAction() {
  const ctx = await getTenantSession();
  if (!ctx) return { ok: false as const, error: "Authentication required." };
  const admin = createAdminClient();
  const wardIds = await resolveScopedWardIds(admin, ctx);
  if (wardIds !== null && wardIds.length === 0) {
    return { ok: true as const, data: [] };
  }

  let q = admin
    .from("fee_demands")
    .select(
      "id, student_id, billing_period, base_amount_inr, concession_inr, late_fee_inr, net_demand_inr, due_date, status, fee_structures(fee_heads(name))",
    )
    .eq("school_id", ctx.schoolId)
    .order("due_date", { ascending: true })
    .limit(100);
  if (wardIds !== null) {
    q = q.in("student_id", wardIds);
  }
  const { data, error } = await q;
  if (error) return { ok: false as const, error: getErrorMessage(error) };
  return { ok: true as const, data: data ?? [] };
}
