"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEMO_SCHOOL_ID, isSchoolAdminRole } from "@/lib/auth";
import { getErrorMessage } from "@/lib/errors";
import { getIndianFinancialYear } from "@/lib/saas-pricing";
import { dispatchCommunication } from "@/lib/comms-adapter";
import { ensureRealisticDemoLibraryCatalog } from "@/lib/library-seed";
import { ensureRealisticDemoHostelData } from "@/lib/hostel-seed";
import { resolveScopedWardIds } from "@/lib/parent-scope";
import { getTenantSession, requireTenantWrite } from "@/lib/tenant-context";
import type { ActionResult } from "@/app/actions/auth.actions";

// ---------- D6: Exams, Grade Scales, Marks Lock/Unlock & QR Verification ----------

export async function listExamsAndScalesAction() {
  const ctx = await getTenantSession();
  if (!ctx) return { ok: false as const, error: "Authentication required." };
  const admin = createAdminClient();
  const [examsRes, scalesRes] = await Promise.all([
    admin.from("exams").select("*").eq("school_id", ctx.schoolId).order("start_date", { ascending: false }),
    admin.from("grade_scales").select("*").eq("school_id", ctx.schoolId).order("min_percent", { ascending: false }),
  ]);
  return {
    ok: true as const,
    data: { exams: examsRes.data ?? [], scales: scalesRes.data ?? [] },
  };
}

export async function createExamAction(params: {
  name: string;
  termName: string;
  weightagePct: number;
  startDate: string;
  endDate: string;
}): Promise<ActionResult> {
  const auth = await requireTenantWrite("admin_only");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };

  const { error } = await auth.admin.from("exams").insert({
    school_id: auth.ctx.schoolId,
    name: params.name.trim(),
    term_name: params.termName.trim(),
    weightage_pct: params.weightagePct,
    start_date: params.startDate,
    end_date: params.endDate,
    status: "Scheduled",
  });
  if (error) return { ok: false, error: getErrorMessage(error) };
  revalidatePath("/admin/exams");
  revalidatePath("/admin/exams/create");
  return { ok: true };
}

function resolveLetterGrade(
  pct: number,
  scales: Array<{ min_percent: number; max_percent: number; grade: string }>,
): string {
  const match = scales.find((s) => pct >= Number(s.min_percent) && pct <= Number(s.max_percent));
  return match?.grade ?? (pct >= 91 ? "A1" : pct >= 81 ? "A2" : pct >= 71 ? "B1" : pct >= 61 ? "B2" : pct >= 33 ? "D" : "E");
}

export async function saveExamMarksAction(params: {
  examId: string;
  subjectId: string;
  entries: Array<{ studentId: string; theory: number; practical: number; maxMarks: number; isAbsent?: boolean }>;
}): Promise<ActionResult> {
  const res = await saveMultiSubjectExamMarksAction({
    examId: params.examId,
    entries: params.entries.map((e) => ({ ...e, subjectId: params.subjectId })),
  });
  return res.ok ? { ok: true } : { ok: false, error: res.error };
}

export async function saveMultiSubjectExamMarksAction(params: {
  examId: string;
  entries: Array<{
    subjectId: string;
    studentId: string;
    theory: number;
    practical: number;
    maxMarks: number;
    isAbsent?: boolean;
  }>;
}): Promise<ActionResult<{ savedCount: number }>> {
  const auth = await requireTenantWrite("teacher_or_admin");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };
  if (params.entries.length === 0) return { ok: true, data: { savedCount: 0 } };

  const [{ data: exam }, { data: scales }] = await Promise.all([
    auth.admin.from("exams").select("status").eq("id", params.examId).eq("school_id", auth.ctx.schoolId).single(),
    auth.admin.from("grade_scales").select("*").eq("school_id", auth.ctx.schoolId).order("min_percent", { ascending: false }),
  ]);
  if (exam?.status === "Published" && !["school_admin", "admin", "principal"].includes(auth.ctx.role)) {
    return { ok: false, error: "Exam results are published and marks are locked." };
  }

  const gradeList = (scales ?? []).map((s) => ({
    min_percent: Number(s.min_percent),
    max_percent: Number(s.max_percent),
    grade: s.grade,
  }));

  const rows = params.entries.map((e) => {
    const total = e.isAbsent ? 0 : e.theory + e.practical;
    const pct = e.maxMarks > 0 ? (total / e.maxMarks) * 100 : 0;
    return {
      school_id: auth.ctx!.schoolId,
      exam_id: params.examId,
      student_id: e.studentId,
      subject_id: e.subjectId,
      theory_marks: e.theory,
      practical_marks: e.practical,
      max_marks: e.maxMarks,
      grade: e.isAbsent ? "AB" : resolveLetterGrade(pct, gradeList),
      is_absent: Boolean(e.isAbsent),
      entered_by: auth.ctx!.userId,
    };
  });

  const { error } = await auth.admin
    .from("exam_marks")
    .upsert(rows, { onConflict: "school_id,exam_id,student_id,subject_id" });
  if (error) return { ok: false, error: getErrorMessage(error) };

  revalidatePath("/admin/exams/marks-entry");
  revalidatePath("/teacher/marks-entry");
  revalidatePath("/student/results");
  revalidatePath("/parent/results");
  return { ok: true, data: { savedCount: rows.length } };
}

export async function togglePublishExamAction(params: {
  examId: string;
  publish: boolean;
  unlockReason?: string;
}): Promise<ActionResult> {
  const auth = await requireTenantWrite("admin_only");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };

  if (!params.publish && (!params.unlockReason || params.unlockReason.trim().length < 5)) {
    return { ok: false, error: "Provide an audit reason to unlock published marks." };
  }

  await auth.admin
    .from("exams")
    .update({
      status: params.publish ? "Published" : "Ongoing",
      published_at: params.publish ? new Date().toISOString() : null,
    })
    .eq("id", params.examId)
    .eq("school_id", auth.ctx.schoolId);

  await auth.admin
    .from("exam_marks")
    .update({
      is_locked: params.publish,
      unlocked_by: params.publish ? null : auth.ctx.userId,
      unlock_reason: params.publish ? null : params.unlockReason?.trim() ?? null,
    })
    .eq("exam_id", params.examId)
    .eq("school_id", auth.ctx.schoolId);

  revalidatePath("/admin/exams/results");
  revalidatePath("/student/results");
  revalidatePath("/parent/results");
  return { ok: true };
}

export async function issueQrVerificationTokenAction(params: {
  docType: "report_card" | "id_card" | "certificate" | "tc";
  studentId: string;
  referenceCode: string;
  summary: Record<string, string>;
}): Promise<ActionResult<{ token: string; verifyPath: string }>> {
  const auth = await requireTenantWrite("staff_or_admin");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };

  const { data, error } = await auth.admin
    .from("qr_verification_tokens")
    .insert({
      school_id: auth.ctx.schoolId,
      doc_type: params.docType,
      student_id: params.studentId,
      reference_code: params.referenceCode,
      summary: params.summary,
    })
    .select("token")
    .single();
  if (error || !data) return { ok: false, error: getErrorMessage(error) };

  return { ok: true, data: { token: data.token, verifyPath: `/verify/${data.token}` } };
}

export async function revokeQrTokenAction(token: string): Promise<ActionResult> {
  const auth = await requireTenantWrite("admin_only");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };
  const { error } = await auth.admin
    .from("qr_verification_tokens")
    .update({ revoked_at: new Date().toISOString() })
    .eq("token", token)
    .eq("school_id", auth.ctx.schoolId);
  if (error) return { ok: false, error: getErrorMessage(error) };
  return { ok: true };
}

export async function listQrTokensByTypeAction(
  docType: "report_card" | "id_card",
): Promise<ActionResult<Record<string, { token: string; referenceCode: string }>>> {
  const ctx = await getTenantSession();
  if (!ctx) return { ok: false, error: "Authentication required." };
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("qr_verification_tokens")
    .select("token, student_id, reference_code, created_at")
    .eq("school_id", ctx.schoolId)
    .eq("doc_type", docType)
    .is("revoked_at", null)
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) return { ok: false, error: getErrorMessage(error) };
  const byStudent: Record<string, { token: string; referenceCode: string }> = {};
  for (const row of data ?? []) {
    if (row.student_id && !byStudent[row.student_id]) {
      byStudent[row.student_id] = { token: row.token, referenceCode: row.reference_code };
    }
  }
  return { ok: true, data: byStudent };
}

export async function ensureBatchQrTokensAction(params: {
  docType: "report_card" | "id_card";
  entries: Array<{ studentId: string; referenceCode: string; summary: Record<string, string> }>;
}): Promise<ActionResult<Record<string, { token: string; referenceCode: string }>>> {
  const auth = await requireTenantWrite("staff_or_admin");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };
  if (params.entries.length === 0) return { ok: true, data: {} };

  const studentIds = params.entries.map((e) => e.studentId);
  const { data: existing } = await auth.admin
    .from("qr_verification_tokens")
    .select("token, student_id, reference_code, created_at")
    .eq("school_id", auth.ctx.schoolId)
    .eq("doc_type", params.docType)
    .in("student_id", studentIds)
    .is("revoked_at", null)
    .order("created_at", { ascending: false });

  const result: Record<string, { token: string; referenceCode: string }> = {};
  for (const row of existing ?? []) {
    if (row.student_id && !result[row.student_id]) {
      result[row.student_id] = { token: row.token, referenceCode: row.reference_code };
    }
  }

  const missing = params.entries.filter((e) => !result[e.studentId]);
  if (missing.length > 0) {
    const { data: inserted, error } = await auth.admin
      .from("qr_verification_tokens")
      .insert(
        missing.map((m) => ({
          school_id: auth.ctx!.schoolId,
          doc_type: params.docType,
          student_id: m.studentId,
          reference_code: m.referenceCode,
          summary: m.summary,
        })),
      )
      .select("token, student_id, reference_code");
    if (error) return { ok: false, error: getErrorMessage(error) };
    for (const row of inserted ?? []) {
      if (row.student_id) {
        result[row.student_id] = { token: row.token, referenceCode: row.reference_code };
      }
    }
  }

  return { ok: true, data: result };
}

export async function verifyPublicQrToken(token: string) {
  const admin = createAdminClient();
  const { data } = await admin
    .from("qr_verification_tokens")
    .select("token, doc_type, reference_code, summary, revoked_at, created_at, schools(name, school_code, board)")
    .eq("token", token)
    .maybeSingle();
  return data ?? null;
}

// ---------- D7: Fees, Gapless FY Receipts, Refunds & Defaulters ----------

export async function listFeesDataAction() {
  const ctx = await getTenantSession();
  if (!ctx) return { ok: false as const, error: "Authentication required." };
  const admin = createAdminClient();

  const [headsRes, structRes, receiptsRes, defaultersRes] = await Promise.all([
    admin.from("fee_heads").select("*").eq("school_id", ctx.schoolId).order("name"),
    admin.from("fee_structures").select("*, school_classes(name), fee_heads(name)").eq("school_id", ctx.schoolId),
    admin.from("fee_receipts").select("*, students(admission_no, full_name, section_name)").eq("school_id", ctx.schoolId).order("paid_at", { ascending: false }).limit(100),
    admin.from("students").select("id, admission_no, full_name, section_name, fee_balance_inr, school_classes(name)").eq("school_id", ctx.schoolId).gt("fee_balance_inr", 0).is("deleted_at", null).order("fee_balance_inr", { ascending: false }),
  ]);

  return {
    ok: true as const,
    data: {
      heads: headsRes.data ?? [],
      structures: structRes.data ?? [],
      receipts: receiptsRes.data ?? [],
      defaulters: defaultersRes.data ?? [],
    },
  };
}

async function settleStudentDemandsOnPayment(
  admin: ReturnType<typeof createAdminClient>,
  schoolId: string,
  studentId: string,
  nextBalanceInr: number,
  paidAmountInr: number,
) {
  if (nextBalanceInr <= 0) {
    await admin
      .from("fee_demands")
      .update({ status: "Paid" })
      .eq("school_id", schoolId)
      .eq("student_id", studentId)
      .in("status", ["Pending", "Partial"]);
    return;
  }
  const { data: pending } = await admin
    .from("fee_demands")
    .select("id, net_demand_inr")
    .eq("school_id", schoolId)
    .eq("student_id", studentId)
    .in("status", ["Pending", "Partial"])
    .order("due_date", { ascending: true });
  let remaining = paidAmountInr;
  for (const d of pending ?? []) {
    if (remaining <= 0) break;
    const amt = Number(d.net_demand_inr);
    const nextStatus = remaining >= amt ? "Paid" : "Partial";
    await admin.from("fee_demands").update({ status: nextStatus }).eq("id", d.id);
    remaining -= amt;
  }
}

export async function collectStudentFeeAction(params: {
  studentId: string;
  amountInr: number;
  concessionInr?: number;
  lateFeeInr?: number;
  paymentMode: "Cash" | "UPI" | "Bank Transfer" | "Cheque" | "Card";
  referenceNo?: string;
}): Promise<ActionResult<{ receiptId: string; receiptNumber: string }>> {
  const auth = await requireTenantWrite("staff_or_admin");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };
  if (params.amountInr <= 0) return { ok: false, error: "Enter a valid positive fee amount." };

  const fy = getIndianFinancialYear();
  const { data: receiptNumber, error: seqErr } = await auth.admin.rpc("next_fee_receipt_number", {
    p_school_id: auth.ctx.schoolId,
    p_fy: fy,
  });
  if (seqErr || !receiptNumber) return { ok: false, error: getErrorMessage(seqErr, "Receipt sequence failed.") };

  const { data: stu } = await auth.admin
    .from("students")
    .select("id, full_name, fee_balance_inr, emergency_contact")
    .eq("id", params.studentId)
    .eq("school_id", auth.ctx.schoolId)
    .single();
  if (!stu) return { ok: false, error: "Student not found in active school." };

  const { data: receipt, error: recErr } = await auth.admin
    .from("fee_receipts")
    .insert({
      school_id: auth.ctx.schoolId,
      receipt_number: receiptNumber,
      financial_year: fy,
      student_id: stu.id,
      amount_inr: params.amountInr,
      concession_inr: params.concessionInr ?? 0,
      late_fee_inr: params.lateFeeInr ?? 0,
      payment_mode: params.paymentMode,
      reference_no: params.referenceNo?.trim() || `${params.paymentMode}-${Date.now()}`,
      collected_by: auth.ctx.userId,
    })
    .select("id")
    .single();
  if (recErr || !receipt) return { ok: false, error: getErrorMessage(recErr) };

  const nextBal = Math.max(0, Number(stu.fee_balance_inr) - params.amountInr - (params.concessionInr ?? 0));
  await auth.admin.from("students").update({ fee_balance_inr: nextBal }).eq("id", stu.id);
  await settleStudentDemandsOnPayment(
    auth.admin,
    auth.ctx.schoolId,
    stu.id,
    nextBal,
    params.amountInr + (params.concessionInr ?? 0),
  );

  await dispatchCommunication({
    schoolId: auth.ctx.schoolId,
    channel: "Email",
    recipient: stu.emergency_contact || "parent@school.local",
    subject: `Fee Receipt ${receiptNumber} — ₹${params.amountInr}`,
    body: `Payment of INR ${params.amountInr} received for ${stu.full_name} via ${params.paymentMode}. Remaining balance: INR ${nextBal}.`,
  });

  revalidatePath("/admin/fees/collect");
  revalidatePath("/admin/fees/defaulters");
  revalidatePath("/admin/fees/receipt");
  return { ok: true, data: { receiptId: receipt.id, receiptNumber } };
}

export async function issueFeeRefundAction(params: {
  receiptId: string;
  amountInr: number;
  reason: string;
}): Promise<ActionResult<{ refundId: string }>> {
  const auth = await requireTenantWrite("admin_only");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };
  if (!Number.isFinite(params.amountInr) || params.amountInr <= 0) {
    return { ok: false, error: "Enter a valid positive refund amount." };
  }
  if (params.reason.trim().length < 5) {
    return { ok: false, error: "Provide an audit reason (min 5 characters) for refund." };
  }

  const [{ data: rcp }, { data: prevRefunds }] = await Promise.all([
    auth.admin
      .from("fee_receipts")
      .select("id, student_id, amount_inr")
      .eq("id", params.receiptId)
      .eq("school_id", auth.ctx.schoolId)
      .single(),
    auth.admin
      .from("fee_refunds")
      .select("amount_inr")
      .eq("school_id", auth.ctx.schoolId)
      .eq("receipt_id", params.receiptId),
  ]);

  const alreadyRefunded = (prevRefunds ?? []).reduce((sum, r) => sum + Number(r.amount_inr ?? 0), 0);
  if (!rcp || alreadyRefunded + params.amountInr > Number(rcp.amount_inr)) {
    return { ok: false, error: "Invalid receipt or cumulative refund exceeds collected payment." };
  }

  const { data: inserted, error } = await auth.admin
    .from("fee_refunds")
    .insert({
      school_id: auth.ctx.schoolId,
      receipt_id: rcp.id,
      student_id: rcp.student_id,
      amount_inr: params.amountInr,
      reason: params.reason.trim(),
      refunded_by: auth.ctx.userId,
    })
    .select("id")
    .single();
  if (error || !inserted) return { ok: false, error: getErrorMessage(error) };

  revalidatePath("/admin");
  revalidatePath("/admin/fees/collect");
  revalidatePath("/admin/fees/receipt");
  revalidatePath("/admin/fees/reports");
  return { ok: true, data: { refundId: inserted.id } };
}

export async function listFeeRefundsAction() {
  const ctx = await getTenantSession();
  if (!ctx) return { ok: false as const, error: "Authentication required." };
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("fee_refunds")
    .select("id, receipt_id, student_id, amount_inr, reason, refunded_at, fee_receipts(receipt_number), students(full_name, admission_no)")
    .eq("school_id", ctx.schoolId)
    .order("refunded_at", { ascending: false })
    .limit(50);
  if (error) return { ok: false as const, error: getErrorMessage(error) };
  return { ok: true as const, data: data ?? [] };
}

// ---------- D8: Notices, Events, Complaints, Messages, Notifications ----------

export async function listNoticesAndEventsAction() {
  const ctx = await getTenantSession();
  if (!ctx) return { ok: false as const, error: "Authentication required." };
  const admin = createAdminClient();
  const [noticesRes, eventsRes, complaintsRes, notifRes] = await Promise.all([
    admin.from("notices").select("*").eq("school_id", ctx.schoolId).order("published_at", { ascending: false }).limit(50),
    admin.from("campus_events").select("*").eq("school_id", ctx.schoolId).order("event_date", { ascending: true }).limit(50),
    admin.from("complaints").select("*").eq("school_id", ctx.schoolId).order("created_at", { ascending: false }).limit(50),
    admin.from("notifications").select("*").eq("school_id", ctx.schoolId).order("created_at", { ascending: false }).limit(50),
  ]);
  return {
    ok: true as const,
    data: {
      notices: noticesRes.data ?? [],
      events: eventsRes.data ?? [],
      complaints: complaintsRes.data ?? [],
      notifications: notifRes.data ?? [],
    },
  };
}

export async function publishNoticeAction(params: {
  title: string;
  body: string;
  category: string;
  targetRoles: string[];
  isPublic?: boolean;
}): Promise<ActionResult> {
  const auth = await requireTenantWrite("staff_or_admin");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };

  const { error } = await auth.admin.from("notices").insert({
    school_id: auth.ctx.schoolId,
    title: params.title.trim(),
    body: params.body.trim(),
    category: params.category,
    target_roles: params.targetRoles.length > 0 ? params.targetRoles : ["admin", "teacher", "student", "parent"],
    is_public: Boolean(params.isPublic),
    published_by: auth.ctx.userId,
  });
  if (error) return { ok: false, error: getErrorMessage(error) };

  await dispatchCommunication({
    schoolId: auth.ctx.schoolId,
    channel: "In-App",
    recipient: params.targetRoles.join(","),
    subject: params.title.trim(),
    body: params.body.trim(),
  });

  revalidatePath("/admin/communication/notices");
  revalidatePath("/notices");
  return { ok: true };
}

export async function updateComplaintAction(params: {
  complaintId: string;
  status: "Open" | "In Review" | "Resolved";
  resolutionNote: string;
}): Promise<ActionResult> {
  const auth = await requireTenantWrite("staff_or_admin");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };
  const { error } = await auth.admin
    .from("complaints")
    .update({ status: params.status, resolution_note: params.resolutionNote })
    .eq("id", params.complaintId)
    .eq("school_id", auth.ctx.schoolId);
  if (error) return { ok: false, error: getErrorMessage(error) };
  revalidatePath("/admin/communication/complaints");
  return { ok: true };
}

// ---------- D9: LMS Homework, Private Storage Submissions & Student Leave ----------

export async function uploadStudyMaterialAction(formData: FormData): Promise<ActionResult<{ storagePath: string; signedUrl: string | null }>> {
  const auth = await requireTenantWrite("teacher_or_admin");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };

  const file = formData.get("file");
  const title = String(formData.get("title") ?? "").trim();
  const classId = String(formData.get("classId") ?? "") || null;
  if (!(file instanceof File) || file.size === 0 || !title) {
    return { ok: false, error: "Provide a document title and PDF/image file." };
  }

  const ext = file.name.split(".").pop()?.toLowerCase() || "pdf";
  const path = `${auth.ctx.schoolId}/${auth.ctx.userId}/mat-${Date.now()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  const { error: upErr } = await auth.admin.storage
    .from("study-material")
    .upload(path, buffer, { contentType: file.type || "application/pdf", upsert: true });
  if (upErr) return { ok: false, error: getErrorMessage(upErr, "File upload failed.") };

  const { error: dbErr } = await auth.admin.from("study_materials").insert({
    school_id: auth.ctx.schoolId,
    class_id: classId,
    title,
    storage_path: path,
    uploaded_by: auth.ctx.userId,
  });
  if (dbErr) return { ok: false, error: getErrorMessage(dbErr) };

  const signed = await auth.admin.storage.from("study-material").createSignedUrl(path, 3600);
  revalidatePath("/teacher/study-material");
  revalidatePath("/student/study-material");
  return { ok: true, data: { storagePath: path, signedUrl: signed.data?.signedUrl ?? null } };
}

export async function getStudyMaterialSignedUrlAction(
  storagePath: string,
): Promise<ActionResult<{ signedUrl: string | null }>> {
  const ctx = await getTenantSession();
  if (!ctx) return { ok: false, error: "Authentication required." };
  const admin = createAdminClient();
  const signed = await admin.storage.from("study-material").createSignedUrl(storagePath, 3600);
  if (signed.error) return { ok: false, error: getErrorMessage(signed.error, "Resource file not found in bucket.") };
  return { ok: true, data: { signedUrl: signed.data?.signedUrl ?? null } };
}

export async function updateStudyMaterialAction(formData: FormData): Promise<ActionResult> {
  const auth = await requireTenantWrite("teacher_or_admin");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };

  const id = String(formData.get("id") ?? "").trim();
  const title = String(formData.get("title") ?? "").trim();
  const classId = String(formData.get("classId") ?? "").trim() || null;
  const materialType = String(formData.get("materialType") ?? "").trim() || "Notes";
  const file = formData.get("file");

  if (!id || !title) {
    return { ok: false, error: "Resource ID and title are required." };
  }

  const { data: existing, error: fetchErr } = await auth.admin
    .from("study_materials")
    .select("id, storage_path")
    .eq("id", id)
    .eq("school_id", auth.ctx.schoolId)
    .maybeSingle();
  if (fetchErr || !existing) {
    return { ok: false, error: getErrorMessage(fetchErr, "Study material not found.") };
  }

  let nextStoragePath = existing.storage_path;
  let replacedPath: string | null = null;
  if (file instanceof File && file.size > 0) {
    const ext = file.name.split(".").pop()?.toLowerCase() || "pdf";
    const path = `${auth.ctx.schoolId}/${auth.ctx.userId}/mat-${Date.now()}.${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());
    const { error: upErr } = await auth.admin.storage
      .from("study-material")
      .upload(path, buffer, { contentType: file.type || "application/pdf", upsert: true });
    if (upErr) return { ok: false, error: getErrorMessage(upErr, "File upload failed.") };
    replacedPath = existing.storage_path;
    nextStoragePath = path;
  }

  const { error: updateErr } = await auth.admin
    .from("study_materials")
    .update({
      title,
      class_id: classId,
      material_type: materialType,
      storage_path: nextStoragePath,
    })
    .eq("id", id)
    .eq("school_id", auth.ctx.schoolId);

  if (updateErr) return { ok: false, error: getErrorMessage(updateErr) };

  if (replacedPath && replacedPath !== nextStoragePath) {
    const { count } = await auth.admin
      .from("study_materials")
      .select("id", { count: "exact", head: true })
      .eq("storage_path", replacedPath);
    if ((count ?? 0) === 0) {
      await auth.admin.storage.from("study-material").remove([replacedPath]);
    }
  }

  revalidatePath("/teacher/study-material");
  revalidatePath("/student/study-material");
  revalidatePath("/teacher");
  revalidatePath("/student");
  return { ok: true };
}

export async function deleteStudyMaterialAction(id: string): Promise<ActionResult> {
  const auth = await requireTenantWrite("teacher_or_admin");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };
  if (!id) return { ok: false, error: "Study material ID is required." };

  const { data: existing, error: fetchErr } = await auth.admin
    .from("study_materials")
    .select("id, storage_path")
    .eq("id", id)
    .eq("school_id", auth.ctx.schoolId)
    .maybeSingle();
  if (fetchErr || !existing) {
    return { ok: false, error: getErrorMessage(fetchErr, "Study material not found.") };
  }

  const { error: delErr } = await auth.admin
    .from("study_materials")
    .delete()
    .eq("id", id)
    .eq("school_id", auth.ctx.schoolId);

  if (delErr) return { ok: false, error: getErrorMessage(delErr) };

  if (existing.storage_path) {
    const { count } = await auth.admin
      .from("study_materials")
      .select("id", { count: "exact", head: true })
      .eq("storage_path", existing.storage_path);
    if ((count ?? 0) === 0) {
      await auth.admin.storage.from("study-material").remove([existing.storage_path]);
    }
  }

  revalidatePath("/teacher/study-material");
  revalidatePath("/student/study-material");
  revalidatePath("/teacher");
  revalidatePath("/student");
  return { ok: true };
}

export async function submitHelpdeskTicketAction(params: {
  subject: string;
  category: string;
  priority: "low" | "medium" | "high" | "urgent";
  description: string;
}): Promise<ActionResult> {
  const auth = await requireTenantWrite("any_auth");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };

  const { error } = await auth.admin.from("support_tickets").insert({
    school_id: auth.ctx.schoolId,
    created_by: auth.ctx.userId,
    subject: params.subject.trim(),
    category: params.category,
    priority: params.priority,
    description: params.description.trim(),
    status: "open",
  });
  if (error) return { ok: false, error: getErrorMessage(error) };
  revalidatePath("/help");
  revalidatePath("/platform/tickets");
  return { ok: true };
}

// ---------- D11-D12: Library, Transport, Hostel, Inventory & Certificates ----------

export async function listP1OperationsDataAction() {
  const ctx = await getTenantSession();
  if (!ctx) return { ok: false as const, error: "Authentication required." };
  const admin = createAdminClient();
  await ensureRealisticDemoLibraryCatalog(admin, ctx.schoolId);
  await ensureRealisticDemoHostelData(admin, ctx.schoolId);
  const wardIds = await resolveScopedWardIds(admin, ctx);

  const issuesQuery =
    wardIds === null
      ? admin
          .from("library_issues")
          .select("*, library_books(title, accession_no, author)")
          .eq("school_id", ctx.schoolId)
          .order("issued_on", { ascending: false })
      : wardIds.length === 0
        ? Promise.resolve({ data: [] })
        : admin
            .from("library_issues")
            .select("*, library_books(title, accession_no, author)")
            .eq("school_id", ctx.schoolId)
            .in("member_id", wardIds)
            .order("issued_on", { ascending: false });

  const allocsQuery =
    wardIds === null
      ? admin
          .from("hostel_allocations")
          .select("*, hostel_rooms(id, hostel_block, room_no, room_type, capacity, occupied, monthly_fee_inr), students(full_name, admission_no)")
          .eq("school_id", ctx.schoolId)
          .order("allocated_on", { ascending: false })
      : wardIds.length === 0
        ? Promise.resolve({ data: [] })
        : admin
            .from("hostel_allocations")
            .select("*, hostel_rooms(id, hostel_block, room_no, room_type, capacity, occupied, monthly_fee_inr), students(full_name, admission_no)")
            .eq("school_id", ctx.schoolId)
            .in("student_id", wardIds)
            .order("allocated_on", { ascending: false });

  const [booksRes, issuesRes, vehiclesRes, routesRes, roomsRes, allocsRes, invRes, certsRes, auditRes] =
    await Promise.all([
      admin.from("library_books").select("*").eq("school_id", ctx.schoolId).order("title"),
      issuesQuery,
      admin.from("transport_vehicles").select("*").eq("school_id", ctx.schoolId),
      admin.from("transport_routes").select("*, transport_vehicles(vehicle_no, driver_name)").eq("school_id", ctx.schoolId),
      admin.from("hostel_rooms").select("*").eq("school_id", ctx.schoolId).order("room_no"),
      allocsQuery,
      admin.from("inventory_items").select("*").eq("school_id", ctx.schoolId).order("name"),
      admin.from("issued_certificates").select("*, students(full_name, admission_no)").eq("school_id", ctx.schoolId).order("issued_on", { ascending: false }),
      admin.from("audit_logs").select("*").eq("school_id", ctx.schoolId).order("created_at", { ascending: false }).limit(100),
    ]);

  return {
    ok: true as const,
    data: {
      books: booksRes.data ?? [],
      issues: issuesRes.data ?? [],
      vehicles: vehiclesRes.data ?? [],
      routes: routesRes.data ?? [],
      rooms: roomsRes.data ?? [],
      allocations: allocsRes.data ?? [],
      inventory: invRes.data ?? [],
      certificates: certsRes.data ?? [],
      auditLogs: auditRes.data ?? [],
    },
  };
}

export async function issueOrReturnLibraryBookAction(params: {
  mode: "issue" | "return";
  bookId: string;
  issueId?: string;
  memberId?: string;
  memberName?: string;
}): Promise<ActionResult> {
  const auth = await requireTenantWrite("staff_or_admin");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };

  if (params.mode === "issue") {
    const { data: book } = await auth.admin
      .from("library_books")
      .select("available_copies")
      .eq("id", params.bookId)
      .eq("school_id", auth.ctx.schoolId)
      .single();
    if (!book || book.available_copies <= 0) {
      return { ok: false, error: "No available copies left for issue." };
    }
    await auth.admin.from("library_issues").insert({
      school_id: auth.ctx.schoolId,
      book_id: params.bookId,
      member_type: "Student",
      member_id: params.memberId ?? auth.ctx.userId,
      member_name: params.memberName ?? "Student",
      status: "Issued",
    });
    await auth.admin
      .from("library_books")
      .update({ available_copies: book.available_copies - 1 })
      .eq("id", params.bookId);
  } else if (params.issueId) {
    const { data: issue } = await auth.admin
      .from("library_issues")
      .select("id, book_id, due_on, status")
      .eq("id", params.issueId)
      .eq("school_id", auth.ctx.schoolId)
      .single();
    if (!issue || issue.status === "Returned") return { ok: false, error: "Issue already returned." };

    const overdueDays = Math.max(0, Math.floor((Date.now() - new Date(issue.due_on).getTime()) / 86_400_000));
    const fineInr = overdueDays * 10;
    await auth.admin
      .from("library_issues")
      .update({ status: "Returned", returned_on: new Date().toISOString().slice(0, 10), fine_inr: fineInr })
      .eq("id", issue.id);

    const { data: book } = await auth.admin.from("library_books").select("available_copies").eq("id", issue.book_id).single();
    if (book) {
      await auth.admin.from("library_books").update({ available_copies: book.available_copies + 1 }).eq("id", issue.book_id);
    }
  }

  revalidatePath("/admin/library/books");
  revalidatePath("/admin/library/circulation");
  revalidatePath("/admin/library/members");
  revalidatePath("/student/library");
  return { ok: true };
}

export async function studentBorrowLibraryBookAction(
  bookId: string,
): Promise<ActionResult<{ dueOn: string }>> {
  const auth = await requireTenantWrite("any_auth");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };
  if (!bookId) return { ok: false, error: "Book ID is required." };

  const wardIds = await resolveScopedWardIds(auth.admin, auth.ctx);
  let studentId = wardIds && wardIds.length > 0 ? wardIds[0] : "";
  let studentName = auth.ctx.userName;

  if (studentId) {
    const { data: stu } = await auth.admin
      .from("students")
      .select("id, full_name")
      .eq("id", studentId)
      .eq("school_id", auth.ctx.schoolId)
      .maybeSingle();
    if (stu) {
      studentId = stu.id;
      studentName = stu.full_name;
    }
  } else {
    const { data: fallbackStu } = await auth.admin
      .from("students")
      .select("id, full_name")
      .eq("school_id", auth.ctx.schoolId)
      .is("deleted_at", null)
      .limit(1)
      .maybeSingle();
    if (fallbackStu) {
      studentId = fallbackStu.id;
      studentName = fallbackStu.full_name;
    }
  }
  if (!studentId) return { ok: false, error: "Student profile not found." };

  const { data: book } = await auth.admin
    .from("library_books")
    .select("id, title, available_copies")
    .eq("id", bookId)
    .eq("school_id", auth.ctx.schoolId)
    .maybeSingle();
  if (!book) return { ok: false, error: "Book not found in library catalog." };
  if (book.available_copies <= 0) {
    return { ok: false, error: "No available copies left right now." };
  }

  const { data: existingIssue } = await auth.admin
    .from("library_issues")
    .select("id")
    .eq("school_id", auth.ctx.schoolId)
    .eq("member_id", studentId)
    .eq("book_id", book.id)
    .in("status", ["Issued", "Overdue"])
    .limit(1)
    .maybeSingle();
  if (existingIssue) {
    return { ok: false, error: `You already have "${book.title}" issued.` };
  }

  const now = new Date();
  const issuedOn = now.toISOString().slice(0, 10);
  const dueOn = new Date(now.getTime() + 14 * 86_400_000).toISOString().slice(0, 10);

  const { error: insErr } = await auth.admin.from("library_issues").insert({
    school_id: auth.ctx.schoolId,
    book_id: book.id,
    member_type: "Student",
    member_id: studentId,
    member_name: studentName,
    issued_on: issuedOn,
    due_on: dueOn,
    status: "Issued",
  });
  if (insErr) return { ok: false, error: getErrorMessage(insErr, "Unable to borrow book.") };

  const { error: updErr } = await auth.admin
    .from("library_books")
    .update({ available_copies: Math.max(0, book.available_copies - 1) })
    .eq("id", book.id)
    .eq("school_id", auth.ctx.schoolId);
  if (updErr) return { ok: false, error: getErrorMessage(updErr) };

  revalidatePath("/student/library");
  revalidatePath("/admin/library/books");
  revalidatePath("/admin/library/circulation");
  return { ok: true, data: { dueOn } };
}

export async function issueSchoolCertificateAction(params: {
  studentId: string;
  docType: "Transfer Certificate" | "Bonafide Certificate" | "Character Certificate" | "Study Certificate";
  remarks?: string;
}): Promise<ActionResult<{ certificateNo: string; verifyPath: string }>> {
  const auth = await requireTenantWrite("admin_only");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };

  const { data: stu } = await auth.admin
    .from("students")
    .select("id, full_name, admission_no")
    .eq("id", params.studentId)
    .eq("school_id", auth.ctx.schoolId)
    .single();
  if (!stu) return { ok: false, error: "Student not found." };

  const certNo = `CERT-${auth.ctx.schoolCode}-${Math.floor(10000 + Math.random() * 89999)}`;
  const { data: qr } = await auth.admin
    .from("qr_verification_tokens")
    .insert({
      school_id: auth.ctx.schoolId,
      doc_type: params.docType === "Transfer Certificate" ? "tc" : "certificate",
      student_id: stu.id,
      reference_code: certNo,
      summary: {
        studentName: stu.full_name,
        admissionNo: stu.admission_no,
        certificateType: params.docType,
      },
    })
    .select("token")
    .single();

  const { error } = await auth.admin.from("issued_certificates").insert({
    school_id: auth.ctx.schoolId,
    certificate_no: certNo,
    doc_type: params.docType,
    student_id: stu.id,
    verification_token: qr?.token ?? null,
    remarks: params.remarks ?? "",
  });
  if (error) return { ok: false, error: getErrorMessage(error) };

  revalidatePath("/admin/documents");
  return { ok: true, data: { certificateNo: certNo, verifyPath: qr ? `/verify/${qr.token}` : "" } };
}

export async function markAllNotificationsReadAction(): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Authentication required." };
  const admin = createAdminClient();
  await admin.from("notifications").update({ is_read: true }).eq("user_id", user.id);
  revalidatePath("/notifications");
  return { ok: true };
}

export async function listSchoolHolidaysAction() {
  const ctx = await getTenantSession();
  if (!ctx) return { ok: false as const, error: "Authentication required." };
  const admin = createAdminClient();
  const { data: existing, error } = await admin
    .from("school_holidays")
    .select("*")
    .eq("school_id", ctx.schoolId)
    .order("holiday_date", { ascending: true });
  if (error) return { ok: false as const, error: getErrorMessage(error) };

  let rows = existing ?? [];
  if (ctx.schoolId === DEMO_SCHOOL_ID) {
    const existingKeys = new Set(rows.map((r) => `${r.holiday_date}::${r.title.toLowerCase()}`));
    const extraHolidays = [
      { title: "Independence Day", holiday_date: "2026-08-15", end_date: null, category: "Gazetted" },
      { title: "Gandhi Jayanti", holiday_date: "2026-10-02", end_date: null, category: "Gazetted" },
      { title: "Diwali & Autumn Break", holiday_date: "2026-10-20", end_date: "2026-10-25", category: "School Vacation" },
      { title: "Guru Nanak Jayanti", holiday_date: "2026-11-15", end_date: null, category: "Optional" },
      { title: "Winter & Christmas Vacation", holiday_date: "2026-12-25", end_date: "2027-01-03", category: "School Vacation" },
      { title: "Makar Sankranti", holiday_date: "2027-01-14", end_date: null, category: "Festival" },
      { title: "Republic Day", holiday_date: "2027-01-26", end_date: null, category: "Gazetted" },
      { title: "Pre-Board Study Break", holiday_date: "2027-02-15", end_date: "2027-02-17", category: "Exam Break" },
      { title: "Maha Shivaratri", holiday_date: "2027-02-26", end_date: null, category: "Optional" },
      { title: "Holi Festival Break", holiday_date: "2027-03-24", end_date: "2027-03-25", category: "Festival" },
    ].filter((h) => !existingKeys.has(`${h.holiday_date}::${h.title.toLowerCase()}`) && rows.length < 5);

    if (extraHolidays.length > 0) {
      await admin
        .from("school_holidays")
        .insert(extraHolidays.map((h) => ({ ...h, school_id: ctx.schoolId })));
      const { data: refreshed } = await admin
        .from("school_holidays")
        .select("*")
        .eq("school_id", ctx.schoolId)
        .order("holiday_date", { ascending: true });
      if (refreshed) rows = refreshed;
    }
  }

  return { ok: true as const, data: rows };
}

export async function addSchoolHolidayAction(params: {
  title: string;
  startDate?: string;
  holidayDate?: string;
  endDate?: string;
  category:
    | "Gazetted"
    | "Festival"
    | "School Vacation"
    | "Exam Break"
    | "Optional"
    | "Academic"
    | "Exam"
    | "Event";
}): Promise<ActionResult> {
  const auth = await requireTenantWrite("admin_only");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };
  const start = (params.startDate ?? params.holidayDate ?? "").trim();
  const title = params.title.trim();
  if (!title || !start) {
    return { ok: false, error: "Holiday title and start date are required." };
  }
  const end = params.endDate?.trim();
  const resolvedEnd = end && end >= start ? end : null;

  const { error } = await auth.admin.from("school_holidays").insert({
    school_id: auth.ctx.schoolId,
    title,
    holiday_date: start,
    end_date: resolvedEnd,
    category: params.category,
  });
  if (error) return { ok: false, error: getErrorMessage(error) };
  revalidatePath("/admin/communication/holidays");
  revalidatePath("/student/holidays");
  revalidatePath("/teacher/holidays");
  revalidatePath("/parent/holidays");
  revalidatePath("/student/notices");
  return { ok: true };
}

export async function saveGradeScaleBandAction(params: {
  grade: string;
  minPercent: number;
  maxPercent: number;
  gradePoint: number;
  remark: string;
}): Promise<ActionResult> {
  const auth = await requireTenantWrite("admin_only");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };
  const { error } = await auth.admin.from("grade_scales").insert({
    school_id: auth.ctx.schoolId,
    grade: params.grade.trim().toUpperCase(),
    min_percent: params.minPercent,
    max_percent: params.maxPercent,
    grade_point: params.gradePoint,
    remark: params.remark.trim(),
  });
  if (error) return { ok: false, error: getErrorMessage(error) };
  revalidatePath("/admin/exams/grades");
  return { ok: true };
}

export async function createFeeHeadAndStructureAction(params: {
  headName: string;
  headCode: string;
  classId?: string;
  amountInr: number;
  dueDate: string;
  frequency?: "Annual" | "Quarterly" | "Monthly" | "One-time";
  lateFeePerDayInr?: number;
}): Promise<ActionResult> {
  const auth = await requireTenantWrite("admin_only");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };

  const code = params.headCode.trim().toUpperCase();
  let { data: head } = await auth.admin
    .from("fee_heads")
    .select("id")
    .eq("school_id", auth.ctx.schoolId)
    .eq("code", code)
    .maybeSingle();

  if (!head) {
    const ins = await auth.admin
      .from("fee_heads")
      .insert({
        school_id: auth.ctx.schoolId,
        name: params.headName.trim(),
        code,
        frequency: params.frequency ?? "Quarterly",
      })
      .select("id")
      .single();
    head = ins.data;
  }
  if (!head) return { ok: false, error: "Unable to create fee head." };

  let targetClassId = params.classId;
  if (!targetClassId) {
    const { data: cls } = await auth.admin
      .from("school_classes")
      .select("id")
      .eq("school_id", auth.ctx.schoolId)
      .limit(1)
      .maybeSingle();
    targetClassId = cls?.id;
  }
  if (!targetClassId) return { ok: false, error: "Create a class before adding fee structures." };

  const { error } = await auth.admin.from("fee_structures").insert({
    school_id: auth.ctx.schoolId,
    class_id: targetClassId,
    fee_head_id: head.id,
    amount_inr: params.amountInr,
    due_date: params.dueDate,
    late_fee_per_day_inr: Math.max(0, Number(params.lateFeePerDayInr ?? 0)),
  });
  if (error) return { ok: false, error: getErrorMessage(error) };
  await auth.admin
    .from("school_onboarding")
    .upsert({ school_id: auth.ctx.schoolId, fee_structure_done: true }, { onConflict: "school_id" });
  revalidatePath("/admin/fees/structure");
  return { ok: true };
}

export async function createConcessionAction(params: {
  studentId: string;
  title: string;
  concessionType: "percent" | "amount";
  concessionValue: number;
}): Promise<ActionResult> {
  const auth = await requireTenantWrite("admin_only");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };
  const { error } = await auth.admin.from("fee_concessions").insert({
    school_id: auth.ctx.schoolId,
    student_id: params.studentId,
    title: params.title.trim(),
    concession_type: params.concessionType,
    concession_value: params.concessionValue,
    approved_by: auth.ctx.userId,
  });
  if (error) return { ok: false, error: getErrorMessage(error) };
  revalidatePath("/admin/fees/scholarships");
  return { ok: true };
}

export async function createHomeworkAssignmentAction(params: {
  classId?: string;
  title: string;
  instructions: string;
  dueDate: string;
}): Promise<ActionResult> {
  const auth = await requireTenantWrite("teacher_or_admin");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };
  let clsId = params.classId;
  if (!clsId) {
    const { data: cls } = await auth.admin
      .from("school_classes")
      .select("id")
      .eq("school_id", auth.ctx.schoolId)
      .limit(1)
      .maybeSingle();
    clsId = cls?.id;
  }
  if (!clsId) return { ok: false, error: "No class available for homework assignment." };
  const { error } = await auth.admin.from("homework_assignments").insert({
    school_id: auth.ctx.schoolId,
    class_id: clsId,
    title: params.title.trim(),
    instructions: params.instructions.trim(),
    due_date: params.dueDate,
    status: "Published",
  });
  if (error) return { ok: false, error: getErrorMessage(error) };
  revalidatePath("/teacher/assignments");
  revalidatePath("/student/homework");
  return { ok: true };
}

export async function updateHomeworkAssignmentAction(params: {
  id: string;
  classId: string;
  title: string;
  instructions: string;
  dueDate: string;
  status?: "Draft" | "Published" | "Closed";
}): Promise<ActionResult> {
  const auth = await requireTenantWrite("teacher_or_admin");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };

  const title = params.title.trim();
  if (!params.id || !title || !params.classId || !params.dueDate) {
    return { ok: false, error: "Assignment title, class, and due date are required." };
  }

  const allowedStatus = new Set(["Draft", "Published", "Closed"]);
  const nextStatus = params.status && allowedStatus.has(params.status) ? params.status : "Published";

  const { error } = await auth.admin
    .from("homework_assignments")
    .update({
      class_id: params.classId,
      title,
      instructions: params.instructions.trim() || "Complete all questions in notebook or PDF.",
      due_date: params.dueDate,
      status: nextStatus,
    })
    .eq("id", params.id)
    .eq("school_id", auth.ctx.schoolId);

  if (error) return { ok: false, error: getErrorMessage(error) };
  revalidatePath("/teacher/assignments");
  revalidatePath("/student/homework");
  revalidatePath("/teacher");
  revalidatePath("/student");
  return { ok: true };
}

export async function deleteHomeworkAssignmentAction(id: string): Promise<ActionResult> {
  const auth = await requireTenantWrite("teacher_or_admin");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };
  if (!id) return { ok: false, error: "Assignment ID is required." };

  const { error } = await auth.admin
    .from("homework_assignments")
    .delete()
    .eq("id", id)
    .eq("school_id", auth.ctx.schoolId);

  if (error) return { ok: false, error: getErrorMessage(error) };
  revalidatePath("/teacher/assignments");
  revalidatePath("/student/homework");
  revalidatePath("/teacher");
  revalidatePath("/student");
  return { ok: true };
}

export async function submitStudentHomeworkAction(
  input:
    | FormData
    | {
        assignmentId?: string;
        submissionText: string;
      },
): Promise<ActionResult<{ attachmentPath?: string | null; fileName?: string | null }>> {
  const auth = await requireTenantWrite("any_auth");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };

  const isFd = input instanceof FormData;
  const requestedAssignmentId = isFd
    ? String(input.get("assignmentId") ?? "").trim() || undefined
    : input.assignmentId;
  const submissionText = isFd
    ? String(input.get("submissionText") ?? "").trim()
    : input.submissionText.trim();
  const rawFile = isFd ? input.get("file") : null;
  const file = rawFile instanceof File && rawFile.size > 0 ? rawFile : null;

  if (!submissionText && !file) {
    return { ok: false, error: "Attach a solution file or enter a submission note." };
  }

  let { data: stu } = await auth.admin
    .from("students")
    .select("id")
    .eq("school_id", auth.ctx.schoolId)
    .eq("profile_id", auth.ctx.userId)
    .maybeSingle();
  if (!stu) {
    const { data: firstStu } = await auth.admin
      .from("students")
      .select("id")
      .eq("school_id", auth.ctx.schoolId)
      .limit(1)
      .maybeSingle();
    stu = firstStu;
  }
  let assignId = requestedAssignmentId;
  if (!assignId) {
    const { data: hw } = await auth.admin
      .from("homework_assignments")
      .select("id")
      .eq("school_id", auth.ctx.schoolId)
      .limit(1)
      .maybeSingle();
    assignId = hw?.id;
  }
  if (!stu || !assignId) return { ok: false, error: "Assignment or student record not found." };

  let attachmentPath: string | null = null;
  if (file) {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80) || "submission.pdf";
    const storagePath = `${auth.ctx.schoolId}/homework/${assignId}/${stu.id}-${Date.now()}-${safeName}`;
    const buffer = Buffer.from(await file.arrayBuffer());
    const { error: upErr } = await auth.admin.storage
      .from("study-material")
      .upload(storagePath, buffer, {
        contentType: file.type || "application/octet-stream",
        upsert: true,
      });
    if (upErr) return { ok: false, error: getErrorMessage(upErr, "File upload failed.") };
    attachmentPath = storagePath;
  }

  const upsertPayload: {
    school_id: string;
    assignment_id: string;
    student_id: string;
    submission_text: string;
    status: string;
    submitted_at: string;
    attachment_path?: string;
  } = {
    school_id: auth.ctx.schoolId,
    assignment_id: assignId,
    student_id: stu.id,
    submission_text: submissionText || (file ? `Uploaded ${file.name}` : "Submitted"),
    status: "Submitted",
    submitted_at: new Date().toISOString(),
  };
  if (attachmentPath) {
    upsertPayload.attachment_path = attachmentPath;
  }

  const { error } = await auth.admin.from("homework_submissions").upsert(
    upsertPayload,
    { onConflict: "school_id,assignment_id,student_id" },
  );
  if (error) return { ok: false, error: getErrorMessage(error) };
  revalidatePath("/student/homework");
  revalidatePath("/teacher/assignments");
  return { ok: true, data: { attachmentPath, fileName: file?.name ?? null } };
}

export async function requestStudentLeaveAction(params: {
  studentId?: string;
  fromDate: string;
  toDate: string;
  reason: string;
}): Promise<ActionResult> {
  const auth = await requireTenantWrite("any_auth");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };

  const wardIds = await resolveScopedWardIds(auth.admin, auth.ctx);
  let targetStudentId = params.studentId?.trim() || "";
  if (wardIds !== null) {
    if (wardIds.length === 0) return { ok: false, error: "Linked student not found." };
    if (!targetStudentId || !wardIds.includes(targetStudentId)) {
      targetStudentId = wardIds[0];
    }
  } else if (!targetStudentId) {
    const { data: stu } = await auth.admin
      .from("students")
      .select("id")
      .eq("school_id", auth.ctx.schoolId)
      .is("deleted_at", null)
      .limit(1)
      .maybeSingle();
    targetStudentId = stu?.id ?? "";
  }
  if (!targetStudentId) return { ok: false, error: "Linked student not found." };

  const { error } = await auth.admin.from("student_leave_requests").insert({
    school_id: auth.ctx.schoolId,
    student_id: targetStudentId,
    requested_by: auth.ctx.userId,
    from_date: params.fromDate,
    to_date: params.toDate,
    reason: params.reason.trim(),
    status: "Pending",
  });
  if (error) return { ok: false, error: getErrorMessage(error) };
  revalidatePath("/parent/leave");
  return { ok: true };
}

export async function exportSchoolComplianceArchiveAction(): Promise<ActionResult<{ json: string }>> {
  const auth = await requireTenantWrite("admin_only");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };

  const [studentsRes, staffRes, receiptsRes, examsRes] = await Promise.all([
    auth.admin.from("students").select("*").eq("school_id", auth.ctx.schoolId).is("deleted_at", null),
    auth.admin.from("staff_members").select("*").eq("school_id", auth.ctx.schoolId).is("deleted_at", null),
    auth.admin.from("fee_receipts").select("*").eq("school_id", auth.ctx.schoolId),
    auth.admin.from("exams").select("*").eq("school_id", auth.ctx.schoolId),
  ]);

  const archive = {
    exportedAt: new Date().toISOString(),
    schoolCode: auth.ctx.schoolCode,
    schoolName: auth.ctx.schoolName,
    students: studentsRes.data ?? [],
    staffMembers: staffRes.data ?? [],
    feeReceipts: receiptsRes.data ?? [],
    exams: examsRes.data ?? [],
  };
  return { ok: true, data: { json: JSON.stringify(archive, null, 2) } };
}

export async function settleLibraryFineAction(params: {
  issueId: string;
  action: "collect" | "waive";
}): Promise<ActionResult> {
  const auth = await requireTenantWrite("staff_or_admin");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };

  const { data: existingIssue } = await auth.admin
    .from("library_issues")
    .select("id, book_id, status")
    .eq("id", params.issueId)
    .eq("school_id", auth.ctx.schoolId)
    .maybeSingle();
  if (!existingIssue) return { ok: false, error: "Library issue record not found." };

  const { error } = await auth.admin
    .from("library_issues")
    .update({ fine_inr: 0, status: "Returned", returned_on: new Date().toISOString().slice(0, 10) })
    .eq("id", params.issueId)
    .eq("school_id", auth.ctx.schoolId);
  if (error) return { ok: false, error: getErrorMessage(error) };

  if (existingIssue.status !== "Returned") {
    const { data: book } = await auth.admin
      .from("library_books")
      .select("available_copies")
      .eq("id", existingIssue.book_id)
      .eq("school_id", auth.ctx.schoolId)
      .maybeSingle();
    if (book) {
      await auth.admin
        .from("library_books")
        .update({ available_copies: book.available_copies + 1 })
        .eq("id", existingIssue.book_id)
        .eq("school_id", auth.ctx.schoolId);
    }
  }

  await auth.admin.from("audit_logs").insert({
    school_id: auth.ctx.schoolId,
    actor_id: auth.ctx.userId,
    actor_label: `${auth.ctx.userName} (${auth.ctx.role})`,
    action: `LIBRARY_FINE_${params.action.toUpperCase()}`,
    module: "library",
    table_name: "library_issues",
    record_id: params.issueId,
    new_data: { mode: params.action },
  });
  revalidatePath("/admin/library/members");
  revalidatePath("/admin/library/circulation");
  revalidatePath("/admin/library/books");
  revalidatePath("/student/library");
  return { ok: true };
}

export async function saveSystemSecurityPolicyAction(params: {
  backupSchedule: string;
  retention: string;
  smsProvider: string;
  twoFaRequired: boolean;
  autoLockMarks: boolean;
}): Promise<ActionResult> {
  const auth = await requireTenantWrite("admin_only");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };
  await auth.admin.from("audit_logs").insert({
    school_id: auth.ctx.schoolId,
    actor_id: auth.ctx.userId,
    actor_label: `${auth.ctx.userName} (${auth.ctx.role})`,
    action: "SYSTEM_POLICY_UPDATED",
    module: "settings",
    table_name: "school_settings",
    record_id: auth.ctx.schoolId,
    new_data: params,
  });
  revalidatePath("/admin/system-settings");
  return { ok: true };
}

export async function payPortalFeeAction(params: {
  studentId: string;
  amountInr: number;
  paymentMode: "UPI" | "Card" | "NetBanking";
  referenceNo?: string;
}): Promise<ActionResult<{ receiptNumber: string }>> {
  const auth = await requireTenantWrite("any_auth");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };
  if (params.amountInr <= 0) return { ok: false, error: "Amount must be positive." };

  const wardIds = await resolveScopedWardIds(auth.admin, auth.ctx);
  if (wardIds !== null && !wardIds.includes(params.studentId)) {
    return { ok: false, error: "Forbidden: student is not linked to your account." };
  }

  const fy = getIndianFinancialYear();
  const { data: receiptNumber, error: seqErr } = await auth.admin.rpc("next_fee_receipt_number", {
    p_school_id: auth.ctx.schoolId,
    p_fy: fy,
  });
  if (seqErr || !receiptNumber) return { ok: false, error: getErrorMessage(seqErr, "Receipt sequence failed.") };

  const { data: stu } = await auth.admin
    .from("students")
    .select("id, full_name, fee_balance_inr")
    .eq("id", params.studentId)
    .eq("school_id", auth.ctx.schoolId)
    .single();
  if (!stu) return { ok: false, error: "Student record not found." };

  const { error: recErr } = await auth.admin.from("fee_receipts").insert({
    school_id: auth.ctx.schoolId,
    receipt_number: receiptNumber,
    financial_year: fy,
    student_id: stu.id,
    amount_inr: params.amountInr,
    payment_mode: params.paymentMode,
    reference_no: params.referenceNo?.trim() || `${params.paymentMode}-${Date.now()}`,
    collected_by: auth.ctx.userId,
  });
  if (recErr) return { ok: false, error: getErrorMessage(recErr) };

  const nextBal = Math.max(0, Number(stu.fee_balance_inr) - params.amountInr);
  await auth.admin.from("students").update({ fee_balance_inr: nextBal }).eq("id", stu.id);
  await settleStudentDemandsOnPayment(auth.admin, auth.ctx.schoolId, stu.id, nextBal, params.amountInr);

  revalidatePath("/student/fees");
  revalidatePath("/parent/fees");
  revalidatePath("/admin/fees/collect");
  return { ok: true, data: { receiptNumber } };
}

export async function acknowledgeNoticeAction(params: {
  noticeId: string;
  title: string;
}): Promise<ActionResult> {
  const auth = await requireTenantWrite("any_auth");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };
  await auth.admin.from("audit_logs").insert({
    school_id: auth.ctx.schoolId,
    actor_id: auth.ctx.userId,
    actor_label: `${auth.ctx.userName} (${auth.ctx.role})`,
    action: "NOTICE_ACKNOWLEDGED",
    module: "communication",
    table_name: "notices",
    record_id: params.noticeId,
    new_data: { title: params.title },
  });
  revalidatePath("/parent/notices");
  return { ok: true };
}

export async function listPortalAcademicDataAction() {
  const ctx = await getTenantSession();
  if (!ctx) return { ok: false as const, error: "Authentication required." };
  const admin = createAdminClient();
  const wardIds = await resolveScopedWardIds(admin, ctx);

  if (wardIds !== null && wardIds.length === 0) {
    return {
      ok: true as const,
      data: {
        role: ctx.role,
        userName: ctx.userName,
        schoolName: ctx.schoolName,
        students: [],
        guardians: [],
        classes: [],
        subjects: [],
        exams: [],
        marks: [],
        receipts: [],
        homework: [],
        submissions: [],
        materials: [],
        leaves: [],
        notices: [],
        staff: [],
        classMappings: [],
      },
    };
  }

  let stuQ = admin.from("students").select("*, school_classes(name)").eq("school_id", ctx.schoolId).is("deleted_at", null);
  let guarQ = admin.from("parent_students").select("student_id, is_primary, guardians(*)").eq("school_id", ctx.schoolId);
  let marksQ = admin.from("exam_marks").select("*, exams(name), subjects(name), students(full_name, admission_no, roll_no)").eq("school_id", ctx.schoolId);
  let rcpQ = admin.from("fee_receipts").select("*, students(full_name, admission_no)").eq("school_id", ctx.schoolId);
  let subQ = admin
    .from("homework_submissions")
    .select("*, students(full_name, admission_no)")
    .eq("school_id", ctx.schoolId);
  let leaveQ = admin.from("student_leave_requests").select("*, students(full_name, section_name)").eq("school_id", ctx.schoolId);

  if (wardIds !== null) {
    stuQ = stuQ.in("id", wardIds);
    guarQ = guarQ.in("student_id", wardIds);
    marksQ = marksQ.in("student_id", wardIds);
    rcpQ = rcpQ.in("student_id", wardIds);
    subQ = subQ.in("student_id", wardIds);
    leaveQ = leaveQ.in("student_id", wardIds);
  }

  const [
    studentsRes,
    guardiansRes,
    classesRes,
    subjectsRes,
    examsRes,
    marksRes,
    receiptsRes,
    homeworkRes,
    submissionsRes,
    materialsRes,
    leavesRes,
    noticesRes,
    staffRes,
    classMapsRes,
  ] = await Promise.all([
    stuQ.order("roll_no").limit(200),
    guarQ.limit(30),
    admin.from("school_classes").select("id, name, grade_order").eq("school_id", ctx.schoolId).is("deleted_at", null).order("grade_order"),
    admin.from("subjects").select("id, name, code, max_theory, max_practical").eq("school_id", ctx.schoolId).is("deleted_at", null).order("name"),
    admin.from("exams").select("*").eq("school_id", ctx.schoolId).order("start_date", { ascending: false }),
    marksQ.limit(500),
    rcpQ.order("paid_at", { ascending: false }).limit(50),
    admin.from("homework_assignments").select("*, school_classes(name), subjects(name)").eq("school_id", ctx.schoolId).order("created_at", { ascending: false }).limit(50),
    subQ.order("submitted_at", { ascending: false }).limit(50),
    admin.from("study_materials").select("*, school_classes(name), subjects(name)").eq("school_id", ctx.schoolId).order("created_at", { ascending: false }).limit(50),
    leaveQ.order("created_at", { ascending: false }).limit(50),
    admin.from("notices").select("*").eq("school_id", ctx.schoolId).order("published_at", { ascending: false }).limit(30),
    admin.from("staff_members").select("id, full_name, department, designation").eq("school_id", ctx.schoolId).is("deleted_at", null).limit(50),
    admin.from("class_subject_mappings").select("class_id, subject_id, mapped").eq("school_id", ctx.schoolId),
  ]);

  const scopedStudents = studentsRes.data ?? [];
  const wardClassIds = new Set(scopedStudents.map((s) => s.class_id).filter(Boolean));
  const rawHomework = homeworkRes.data ?? [];
  const scopedHomework =
    wardIds !== null
      ? rawHomework.filter((h) => h.status !== "Draft" && (wardClassIds.size === 0 || wardClassIds.has(h.class_id)))
      : rawHomework;

  return {
    ok: true as const,
    data: {
      role: ctx.role,
      userName: ctx.userName,
      schoolName: ctx.schoolName,
      students: scopedStudents,
      guardians: guardiansRes.data ?? [],
      classes: classesRes.data ?? [],
      subjects: subjectsRes.data ?? [],
      exams: examsRes.data ?? [],
      marks: marksRes.data ?? [],
      receipts: receiptsRes.data ?? [],
      homework: scopedHomework,
      submissions: submissionsRes.data ?? [],
      materials: materialsRes.data ?? [],
      leaves: leavesRes.data ?? [],
      notices: noticesRes.data ?? [],
      staff: staffRes.data ?? [],
      classMappings: classMapsRes.data ?? [],
    },
  };
}

export async function listPortalExtraDataAction() {
  const ctx = await getTenantSession();
  if (!ctx) return { ok: false as const, error: "Authentication required." };
  const admin = createAdminClient();
  const wardIds = await resolveScopedWardIds(admin, ctx);

  let concQ = admin.from("fee_concessions").select("*, students(full_name, admission_no)").eq("school_id", ctx.schoolId);
  let attQ = admin.from("student_attendance").select("*, students(full_name, admission_no, section_name)").eq("school_id", ctx.schoolId);

  if (wardIds !== null) {
    if (wardIds.length === 0) {
      return {
        ok: true as const,
        data: {
          communicationLogs: [],
          concessions: [],
          schedules: [],
          attendance: [],
          holidays: [],
          assignments: [],
        },
      };
    }
    concQ = concQ.in("student_id", wardIds);
    attQ = attQ.in("student_id", wardIds);
  }

  const [commLogs, concessions, schedules, attendance, holidays, assignments] = await Promise.all([
    admin.from("communication_logs").select("*").eq("school_id", ctx.schoolId).order("created_at", { ascending: false }).limit(50),
    concQ.order("created_at", { ascending: false }),
    admin.from("exam_schedules").select("*, exams(name), subjects(name, code), school_classes(name)").eq("school_id", ctx.schoolId).order("exam_date", { ascending: true }),
    attQ.order("attendance_date", { ascending: false }).limit(60),
    admin.from("school_holidays").select("*").eq("school_id", ctx.schoolId).order("holiday_date", { ascending: true }),
    admin.from("teacher_assignments").select("*, school_classes(name, strength), subjects(name), staff_members(full_name)").eq("school_id", ctx.schoolId),
  ]);
  return {
    ok: true as const,
    data: {
      communicationLogs: commLogs.data ?? [],
      concessions: concessions.data ?? [],
      schedules: schedules.data ?? [],
      attendance: attendance.data ?? [],
      holidays: holidays.data ?? [],
      assignments: assignments.data ?? [],
    },
  };
}

export async function upsertLibraryBookAction(params: {
  accessionNo: string;
  isbn: string;
  title: string;
  author: string;
  category: string;
  shelfCode: string;
  totalCopies: number;
}): Promise<ActionResult> {
  const auth = await requireTenantWrite("staff_or_admin");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };
  const accNo = params.accessionNo.trim().toUpperCase();
  const copies = Math.max(1, params.totalCopies || 1);

  const { data: existingBook } = await auth.admin
    .from("library_books")
    .select("total_copies, available_copies")
    .eq("school_id", auth.ctx.schoolId)
    .eq("accession_no", accNo)
    .maybeSingle();

  const activeIssuedCount = existingBook
    ? Math.max(0, existingBook.total_copies - existingBook.available_copies)
    : 0;
  const nextAvailable = Math.max(0, copies - activeIssuedCount);

  const { error } = await auth.admin.from("library_books").upsert(
    {
      school_id: auth.ctx.schoolId,
      accession_no: accNo,
      isbn: params.isbn.trim(),
      title: params.title.trim(),
      author: params.author.trim(),
      category: params.category.trim() || "Science",
      shelf_code: params.shelfCode.trim(),
      total_copies: copies,
      available_copies: nextAvailable,
    },
    { onConflict: "school_id,accession_no" },
  );
  if (error) return { ok: false, error: getErrorMessage(error) };
  revalidatePath("/admin/library/books");
  revalidatePath("/admin/library/books/manage");
  revalidatePath("/admin/library/circulation");
  revalidatePath("/student/library");
  return { ok: true };
}

export async function allocateHostelRoomAction(params: {
  roomId: string;
  studentId: string;
  bedLabel: string;
  allocatedOn: string;
}): Promise<ActionResult> {
  const auth = await requireTenantWrite("staff_or_admin");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };
  const { error } = await auth.admin.from("hostel_allocations").insert({
    school_id: auth.ctx.schoolId,
    room_id: params.roomId,
    student_id: params.studentId,
    bed_label: params.bedLabel.trim() || "Bed A",
    allocated_on: params.allocatedOn || new Date().toISOString().slice(0, 10),
    status: "Allocated",
  });
  if (error) return { ok: false, error: getErrorMessage(error) };
  const { data: room } = await auth.admin
    .from("hostel_rooms")
    .select("occupied, capacity")
    .eq("id", params.roomId)
    .single();
  if (room && room.occupied < room.capacity) {
    await auth.admin
      .from("hostel_rooms")
      .update({ occupied: room.occupied + 1 })
      .eq("id", params.roomId);
  }
  revalidatePath("/admin/hostel/rooms");
  revalidatePath("/admin/hostel/allocations");
  revalidatePath("/parent/hostel");
  revalidatePath("/parent/children");
  revalidatePath("/parent");
  return { ok: true };
}

export async function vacateHostelAllocationAction(allocationId: string): Promise<ActionResult> {
  const auth = await requireTenantWrite("staff_or_admin");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };

  const { data: alloc } = await auth.admin
    .from("hostel_allocations")
    .select("id, room_id, status")
    .eq("id", allocationId)
    .eq("school_id", auth.ctx.schoolId)
    .maybeSingle();

  if (!alloc) return { ok: false, error: "Hostel allocation not found." };
  if (alloc.status === "Vacated") return { ok: true };

  const { error } = await auth.admin
    .from("hostel_allocations")
    .update({ status: "Vacated" })
    .eq("id", allocationId)
    .eq("school_id", auth.ctx.schoolId);

  if (error) return { ok: false, error: getErrorMessage(error) };

  const { data: room } = await auth.admin
    .from("hostel_rooms")
    .select("occupied")
    .eq("id", alloc.room_id)
    .maybeSingle();
  if (room && room.occupied > 0) {
    await auth.admin
      .from("hostel_rooms")
      .update({ occupied: room.occupied - 1 })
      .eq("id", alloc.room_id);
  }

  revalidatePath("/admin/hostel/rooms");
  revalidatePath("/admin/hostel/allocations");
  revalidatePath("/parent/hostel");
  revalidatePath("/parent/children");
  revalidatePath("/parent");
  return { ok: true };
}

export async function quickCreateSubjectAction(params: {
  name: string;
  code: string;
  category?: string;
  maxTheory?: number;
  maxPractical?: number;
  classId?: string;
}): Promise<
  ActionResult<{ id: string; name: string; code: string; maxTheory: number; maxPractical: number }>
> {
  const auth = await requireTenantWrite("teacher_or_admin");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };

  const cleanName = params.name.trim();
  const cleanCode = params.code.trim().toUpperCase();
  if (!cleanName || !cleanCode) {
    return { ok: false, error: "Provide both subject name and subject code." };
  }

  const maxTheory = Math.max(0, Math.min(100, Number(params.maxTheory ?? 80)));
  const maxPractical = Math.max(0, Math.min(100, Number(params.maxPractical ?? 20)));

  const linkToClass = async (subjectId: string) => {
    if (!params.classId || params.classId === "ALL") return;
    const { data: ay } = await auth.admin!
      .from("academic_years")
      .select("id")
      .eq("school_id", auth.ctx!.schoolId)
      .eq("status", "Active")
      .maybeSingle();
    if (!ay?.id) return;
    await auth.admin!.from("class_subject_mappings").upsert(
      {
        school_id: auth.ctx!.schoolId,
        academic_year_id: ay.id,
        class_id: params.classId,
        subject_id: subjectId,
        periods_per_week: 4,
        is_mandatory: true,
        mapped: true,
      },
      { onConflict: "academic_year_id,class_id,subject_id" },
    );
  };

  const { data: existing } = await auth.admin
    .from("subjects")
    .select("id, name, code, max_theory, max_practical")
    .eq("school_id", auth.ctx.schoolId)
    .eq("code", cleanCode)
    .is("deleted_at", null)
    .maybeSingle();

  if (existing) {
    await linkToClass(existing.id);
    revalidatePath("/admin/setup/subjects");
    revalidatePath("/admin/setup/subject-mapping");
    revalidatePath("/teacher/marks-entry");
    revalidatePath("/admin/exams/marks-entry");
    return {
      ok: true,
      data: {
        id: existing.id,
        name: existing.name,
        code: existing.code,
        maxTheory: Number(existing.max_theory ?? 80),
        maxPractical: Number(existing.max_practical ?? 20),
      },
    };
  }

  const { data: created, error } = await auth.admin
    .from("subjects")
    .insert({
      school_id: auth.ctx.schoolId,
      name: cleanName,
      code: cleanCode,
      category: params.category?.trim() || "Elective",
      max_theory: maxTheory,
      max_practical: maxPractical,
      periods_per_week: 4,
      status: "Active",
    })
    .select("id, name, code, max_theory, max_practical")
    .single();

  if (error || !created) return { ok: false, error: getErrorMessage(error, "Unable to create subject.") };

  await linkToClass(created.id);

  revalidatePath("/admin/setup/subjects");
  revalidatePath("/admin/setup/subject-mapping");
  revalidatePath("/teacher/marks-entry");
  revalidatePath("/admin/exams/marks-entry");
  return {
    ok: true,
    data: {
      id: created.id,
      name: created.name,
      code: created.code,
      maxTheory: Number(created.max_theory ?? 80),
      maxPractical: Number(created.max_practical ?? 20),
    },
  };
}

export async function removeSubjectFromClassAction(params: {
  subjectId: string;
  classId?: string;
}): Promise<ActionResult> {
  const auth = await requireTenantWrite("teacher_or_admin");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };

  if (!params.subjectId) return { ok: false, error: "Subject ID is required." };

  if (params.classId && params.classId !== "ALL") {
    const { data: ay } = await auth.admin
      .from("academic_years")
      .select("id")
      .eq("school_id", auth.ctx.schoolId)
      .eq("status", "Active")
      .maybeSingle();

    const { data: existingMaps } = await auth.admin
      .from("class_subject_mappings")
      .select("id, subject_id")
      .eq("school_id", auth.ctx.schoolId)
      .eq("class_id", params.classId);

    if ((existingMaps ?? []).length > 0) {
      await auth.admin
        .from("class_subject_mappings")
        .update({ mapped: false })
        .eq("school_id", auth.ctx.schoolId)
        .eq("class_id", params.classId)
        .eq("subject_id", params.subjectId);
    } else if (ay?.id) {
      const { data: allSubs } = await auth.admin
        .from("subjects")
        .select("id")
        .eq("school_id", auth.ctx.schoolId)
        .is("deleted_at", null);

      const rows = (allSubs ?? []).map((s) => ({
        school_id: auth.ctx!.schoolId,
        academic_year_id: ay.id,
        class_id: params.classId!,
        subject_id: s.id,
        periods_per_week: 4,
        is_mandatory: true,
        mapped: s.id !== params.subjectId,
      }));
      if (rows.length > 0) {
        await auth.admin
          .from("class_subject_mappings")
          .upsert(rows, { onConflict: "academic_year_id,class_id,subject_id" });
      }
    }
  } else {
    await auth.admin
      .from("subjects")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", params.subjectId)
      .eq("school_id", auth.ctx.schoolId);
  }

  revalidatePath("/admin/setup/subjects");
  revalidatePath("/admin/setup/subject-mapping");
  revalidatePath("/teacher/marks-entry");
  revalidatePath("/admin/exams/marks-entry");
  return { ok: true };
}

export async function sendPortalMessageAction(params: {
  recipientName: string;
  subject: string;
  body: string;
}): Promise<ActionResult<{ id: string; senderName: string; timeLabel: string }>> {
  const auth = await requireTenantWrite("any_auth");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };
  const cleanBody = params.body.trim();
  const cleanRecipient = params.recipientName.trim() || "School Office";
  const cleanSubject = params.subject.trim() || "Portal Message";
  if (!cleanBody) return { ok: false, error: "Message body cannot be empty." };

  const { data, error } = await auth.admin
    .from("messages")
    .insert({
      school_id: auth.ctx.schoolId,
      sender_id: auth.ctx.userId,
      sender_name: auth.ctx.userName,
      recipient_name: cleanRecipient,
      subject: cleanSubject,
      body: cleanBody,
      is_read: false,
    })
    .select("id, created_at")
    .single();

  if (error || !data) return { ok: false, error: getErrorMessage(error, "Unable to send message.") };

  await dispatchCommunication({
    schoolId: auth.ctx.schoolId,
    channel: "In-App",
    recipient: cleanRecipient,
    subject: cleanSubject,
    body: cleanBody,
  });

  revalidatePath("/admin/communication/messages");
  revalidatePath("/teacher/messages");
  revalidatePath("/parent/messages");
  revalidatePath("/student/messages");

  return {
    ok: true,
    data: {
      id: data.id,
      senderName: auth.ctx.userName,
      timeLabel: new Date(data.created_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
    },
  };
}

export async function updatePortalMessageAction(params: {
  id: string;
  body: string;
}): Promise<ActionResult<{ id: string; body: string }>> {
  const auth = await requireTenantWrite("any_auth");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };
  const cleanBody = params.body.trim();
  if (!params.id || !cleanBody) {
    return { ok: false, error: "Message ID and content cannot be empty." };
  }

  const { data: existing, error: fetchErr } = await auth.admin
    .from("messages")
    .select("id, sender_id, sender_name")
    .eq("id", params.id)
    .eq("school_id", auth.ctx.schoolId)
    .maybeSingle();
  if (fetchErr || !existing) {
    return { ok: false, error: getErrorMessage(fetchErr, "Message not found.") };
  }

  const isOwner =
    existing.sender_id === auth.ctx.userId ||
    existing.sender_name === auth.ctx.userName ||
    isSchoolAdminRole(auth.ctx.role);
  if (!isOwner) {
    return { ok: false, error: "You can only edit messages you sent." };
  }

  const { error: updateErr } = await auth.admin
    .from("messages")
    .update({ body: cleanBody })
    .eq("id", params.id)
    .eq("school_id", auth.ctx.schoolId);

  if (updateErr) return { ok: false, error: getErrorMessage(updateErr, "Unable to update message.") };

  revalidatePath("/admin/communication/messages");
  revalidatePath("/teacher/messages");
  revalidatePath("/parent/messages");
  revalidatePath("/student/messages");

  return { ok: true, data: { id: params.id, body: cleanBody } };
}

export async function deletePortalMessageAction(id: string): Promise<ActionResult> {
  const auth = await requireTenantWrite("any_auth");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };
  if (!id) return { ok: false, error: "Message ID is required." };

  const { data: existing, error: fetchErr } = await auth.admin
    .from("messages")
    .select("id, sender_id, sender_name")
    .eq("id", id)
    .eq("school_id", auth.ctx.schoolId)
    .maybeSingle();
  if (fetchErr || !existing) {
    return { ok: false, error: getErrorMessage(fetchErr, "Message not found.") };
  }

  const isOwner =
    existing.sender_id === auth.ctx.userId ||
    existing.sender_name === auth.ctx.userName ||
    isSchoolAdminRole(auth.ctx.role);
  if (!isOwner) {
    return { ok: false, error: "You can only delete messages you sent." };
  }

  const { error: delErr } = await auth.admin
    .from("messages")
    .delete()
    .eq("id", id)
    .eq("school_id", auth.ctx.schoolId);

  if (delErr) return { ok: false, error: getErrorMessage(delErr, "Unable to delete message.") };

  revalidatePath("/admin/communication/messages");
  revalidatePath("/teacher/messages");
  revalidatePath("/parent/messages");
  revalidatePath("/student/messages");

  return { ok: true };
}

export async function createCampusEventAction(params: {
  title: string;
  category: string;
  eventDate: string;
  location: string;
  description?: string;
}): Promise<ActionResult> {
  const auth = await requireTenantWrite("staff_or_admin");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };
  if (!params.title.trim() || !params.eventDate.trim()) {
    return { ok: false, error: "Event title and date are required." };
  }
  const { error } = await auth.admin.from("campus_events").insert({
    school_id: auth.ctx.schoolId,
    title: params.title.trim(),
    category: params.category.trim() || "Event",
    event_date: params.eventDate.trim(),
    location: params.location.trim() || "Main Auditorium",
    description: params.description?.trim() ?? "",
    is_public: true,
  });
  if (error) return { ok: false, error: getErrorMessage(error) };
  revalidatePath("/admin/communication/events");
  revalidatePath("/events");
  revalidatePath("/student/notices");
  revalidatePath("/parent/notices");
  return { ok: true };
}

export async function addExamScheduleAction(params: {
  examId: string;
  classId: string;
  subjectId: string;
  examDate: string;
  startTime: string;
  maxMarks: number;
  roomNo: string;
}): Promise<ActionResult> {
  const auth = await requireTenantWrite("staff_or_admin");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };
  const { error } = await auth.admin.from("exam_schedules").insert({
    school_id: auth.ctx.schoolId,
    exam_id: params.examId,
    class_id: params.classId,
    subject_id: params.subjectId,
    exam_date: params.examDate,
    start_time: params.startTime.trim() || "09:00 AM",
    max_marks: Math.max(10, params.maxMarks || 100),
    room_no: params.roomNo.trim() || "Hall A",
  });
  if (error) return { ok: false, error: getErrorMessage(error) };
  revalidatePath("/admin/exams/timetable");
  revalidatePath("/admin/exams/admit-cards");
  revalidatePath("/student/exams");
  return { ok: true };
}

export async function assignStudentTransportAction(params: {
  studentId: string;
  routeId: string;
  pickupStop: string;
}): Promise<ActionResult> {
  const auth = await requireTenantWrite("staff_or_admin");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };
  const { error } = await auth.admin.from("transport_assignments").upsert(
    {
      school_id: auth.ctx.schoolId,
      student_id: params.studentId,
      route_id: params.routeId,
      pickup_stop: params.pickupStop.trim() || "Main Gate",
      status: "Active",
    },
    { onConflict: "school_id,student_id" },
  );
  if (error) return { ok: false, error: getErrorMessage(error) };
  revalidatePath("/admin/transport/assignments");
  revalidatePath("/admin/transport/routes");
  return { ok: true };
}

export async function createTransportRouteAction(params: {
  routeCode: string;
  name: string;
  stopsCsv: string;
  monthlyFeeInr: number;
  vehicleId?: string;
}): Promise<ActionResult> {
  const auth = await requireTenantWrite("admin_only");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };
  const stops = params.stopsCsv
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const { error } = await auth.admin.from("transport_routes").upsert(
    {
      school_id: auth.ctx.schoolId,
      route_code: params.routeCode.trim().toUpperCase(),
      name: params.name.trim(),
      vehicle_id: params.vehicleId || null,
      stops,
      monthly_fee_inr: Math.max(0, params.monthlyFeeInr || 1500),
    },
    { onConflict: "school_id,route_code" },
  );
  if (error) return { ok: false, error: getErrorMessage(error) };
  revalidatePath("/admin/transport/routes");
  revalidatePath("/admin/transport/assignments");
  return { ok: true };
}

export async function createTransportVehicleAction(params: {
  vehicleNo: string;
  driverName: string;
  driverPhone: string;
  capacity: number;
}): Promise<ActionResult> {
  const auth = await requireTenantWrite("admin_only");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };
  const { error } = await auth.admin.from("transport_vehicles").upsert(
    {
      school_id: auth.ctx.schoolId,
      vehicle_no: params.vehicleNo.trim().toUpperCase(),
      driver_name: params.driverName.trim(),
      driver_phone: params.driverPhone.trim(),
      capacity: Math.max(8, params.capacity || 40),
      status: "Active",
    },
    { onConflict: "school_id,vehicle_no" },
  );
  if (error) return { ok: false, error: getErrorMessage(error) };
  revalidatePath("/admin/transport/vehicles");
  revalidatePath("/admin/transport/routes");
  return { ok: true };
}

export async function createHostelRoomAction(params: {
  hostelBlock: string;
  roomNo: string;
  roomType: string;
  capacity: number;
  monthlyFeeInr: number;
}): Promise<ActionResult> {
  const auth = await requireTenantWrite("admin_only");
  if (!auth.admin || !auth.ctx || auth.error) return { ok: false, error: auth.error ?? "Unauthorized" };
  const { error } = await auth.admin.from("hostel_rooms").upsert(
    {
      school_id: auth.ctx.schoolId,
      hostel_block: params.hostelBlock.trim(),
      room_no: params.roomNo.trim().toUpperCase(),
      room_type: params.roomType.trim() || "4-Bed Shared",
      capacity: Math.max(1, params.capacity || 4),
      occupied: 0,
      monthly_fee_inr: Math.max(0, params.monthlyFeeInr || 4500),
    },
    { onConflict: "school_id,hostel_block,room_no" },
  );
  if (error) return { ok: false, error: getErrorMessage(error) };
  revalidatePath("/admin/hostel/rooms");
  revalidatePath("/admin/hostel/allocations");
  revalidatePath("/parent/hostel");
  return { ok: true };
}

export async function getParentHostelDetailsAction() {
  const ctx = await getTenantSession();
  if (!ctx) return { ok: false as const, error: "Authentication required." };
  const admin = createAdminClient();
  await ensureRealisticDemoHostelData(admin, ctx.schoolId);
  const wardIds = await resolveScopedWardIds(admin, ctx);

  if (wardIds !== null && wardIds.length === 0) {
    return {
      ok: true as const,
      data: {
        wards: [],
        allocations: [],
        roommates: [],
        wardens: [],
        schoolContact: {
          name: ctx.schoolName,
          phone: "",
          email: "",
          address: "",
        },
      },
    };
  }

  let stuQ = admin
    .from("students")
    .select("id, full_name, admission_no, roll_no, section_name, fee_balance_inr, emergency_contact, school_classes(name)")
    .eq("school_id", ctx.schoolId)
    .is("deleted_at", null);

  let allocQ = admin
    .from("hostel_allocations")
    .select("id, room_id, student_id, bed_label, allocated_on, status, created_at, hostel_rooms(id, hostel_block, room_no, room_type, capacity, occupied, monthly_fee_inr)")
    .eq("school_id", ctx.schoolId);

  if (wardIds !== null) {
    stuQ = stuQ.in("id", wardIds);
    allocQ = allocQ.in("student_id", wardIds);
  }

  const [studentsRes, allocsRes, wardensRes, schoolRes] = await Promise.all([
    stuQ.order("full_name", { ascending: true }).limit(200),
    allocQ.order("allocated_on", { ascending: false }).order("created_at", { ascending: false }).limit(100),
    admin
      .from("staff_members")
      .select("id, full_name, department, designation, phone, email")
      .eq("school_id", ctx.schoolId)
      .is("deleted_at", null)
      .or("department.ilike.%hostel%,designation.ilike.%warden%")
      .order("full_name", { ascending: true }),
    admin
      .from("schools")
      .select("name, contact_phone, contact_email, address")
      .eq("id", ctx.schoolId)
      .maybeSingle(),
  ]);

  const allocations = allocsRes.data ?? [];
  const activeRoomIds = Array.from(
    new Set(allocations.filter((a) => a.status === "Allocated").map((a) => a.room_id)),
  );

  const roommatesRes =
    activeRoomIds.length > 0
      ? await admin
          .from("hostel_allocations")
          .select("id, room_id, student_id, bed_label, allocated_on, students(full_name, section_name, school_classes(name))")
          .eq("school_id", ctx.schoolId)
          .eq("status", "Allocated")
          .in("room_id", activeRoomIds)
          .order("bed_label", { ascending: true })
      : { data: [] };

  return {
    ok: true as const,
    data: {
      wards: studentsRes.data ?? [],
      allocations,
      roommates: roommatesRes.data ?? [],
      wardens: wardensRes.data ?? [],
      schoolContact: {
        name: schoolRes.data?.name ?? ctx.schoolName,
        phone: schoolRes.data?.contact_phone ?? "",
        email: schoolRes.data?.contact_email ?? "",
        address: schoolRes.data?.address ?? "",
      },
    },
  };
}
