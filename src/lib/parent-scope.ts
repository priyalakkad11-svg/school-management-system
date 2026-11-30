import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/db";
import type { TenantSessionContext } from "@/lib/tenant-context";

/**
 * Resolves the student IDs the current user is allowed to view/manage:
 * - For `parent`: ONLY students linked to their `guardians` record via `parent_students`.
 * - For `student`: ONLY their own `students` record.
 * - For `teacher` / `school_admin` / staff / `super_admin`: returns `null` (school-wide scope).
 */
export async function resolveScopedWardIds(
  admin: SupabaseClient<Database>,
  ctx: Pick<TenantSessionContext, "schoolId" | "userId" | "email" | "userName" | "role">,
): Promise<string[] | null> {
  if (ctx.role === "student") {
    const { data: byProfile } = await admin
      .from("students")
      .select("id")
      .eq("school_id", ctx.schoolId)
      .eq("profile_id", ctx.userId)
      .is("deleted_at", null)
      .limit(5);
    if (byProfile && byProfile.length > 0) {
      return byProfile.map((s) => s.id);
    }

    const name = ctx.userName.trim();
    if (name) {
      const { data: byName } = await admin
        .from("students")
        .select("id")
        .eq("school_id", ctx.schoolId)
        .ilike("full_name", name)
        .is("deleted_at", null)
        .limit(5);
      if (byName && byName.length > 0) {
        return byName.map((s) => s.id);
      }
    }
    return [];
  }

  if (ctx.role === "parent") {
    const guardianIds = new Set<string>();

    const { data: gByProfile } = await admin
      .from("guardians")
      .select("id")
      .eq("school_id", ctx.schoolId)
      .eq("profile_id", ctx.userId)
      .is("deleted_at", null);
    for (const g of gByProfile ?? []) guardianIds.add(g.id);

    if (guardianIds.size === 0 && ctx.email) {
      const { data: gByEmail } = await admin
        .from("guardians")
        .select("id")
        .eq("school_id", ctx.schoolId)
        .ilike("email", ctx.email.trim())
        .is("deleted_at", null);
      for (const g of gByEmail ?? []) guardianIds.add(g.id);
    }

    if (guardianIds.size === 0 && ctx.userName.trim()) {
      const { data: gByName } = await admin
        .from("guardians")
        .select("id")
        .eq("school_id", ctx.schoolId)
        .ilike("full_name", ctx.userName.trim())
        .is("deleted_at", null);
      for (const g of gByName ?? []) guardianIds.add(g.id);
    }

    if (guardianIds.size === 0) return [];

    const { data: links } = await admin
      .from("parent_students")
      .select("student_id, is_primary")
      .eq("school_id", ctx.schoolId)
      .in("guardian_id", Array.from(guardianIds))
      .order("is_primary", { ascending: false });

    return Array.from(new Set((links ?? []).map((l) => l.student_id)));
  }

  return null;
}

export interface ParentWardSummary {
  id: string;
  fullName: string;
  classLabel: string;
}

export async function fetchParentWardSummaries(
  admin: SupabaseClient<Database>,
  ctx: Pick<TenantSessionContext, "schoolId" | "userId" | "email" | "userName" | "role">,
): Promise<ParentWardSummary[]> {
  if (ctx.role !== "parent") return [];
  const wardIds = await resolveScopedWardIds(admin, ctx);
  if (!wardIds || wardIds.length === 0) return [];

  const { data } = await admin
    .from("students")
    .select("id, full_name, section_name, roll_no, school_classes(name)")
    .eq("school_id", ctx.schoolId)
    .in("id", wardIds)
    .is("deleted_at", null)
    .order("roll_no");

  return (data ?? []).map((s) => {
    const cls = Array.isArray(s.school_classes) ? s.school_classes[0] : s.school_classes;
    const roll = s.roll_no ? ` • Roll #${s.roll_no}` : "";
    return {
      id: s.id,
      fullName: s.full_name,
      classLabel: `${cls?.name ?? "Class"}–${s.section_name || "A"}${roll}`,
    };
  });
}
