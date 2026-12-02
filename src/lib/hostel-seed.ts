import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/db";
import { DEMO_SCHOOL_ID } from "@/lib/auth";

const DEMO_HOSTEL_ROOMS = [
  {
    hostel_block: "Patel Boys Wing",
    room_no: "HB-102",
    room_type: "2-Bed AC Study",
    capacity: 2,
    occupied: 0,
    monthly_fee_inr: 6500,
  },
  {
    hostel_block: "Patel Boys Wing",
    room_no: "HB-101",
    room_type: "3-Bed Standard",
    capacity: 3,
    occupied: 0,
    monthly_fee_inr: 4800,
  },
  {
    hostel_block: "Vivekananda Wing",
    room_no: "H-204",
    room_type: "4-Bed Shared",
    capacity: 4,
    occupied: 0,
    monthly_fee_inr: 5200,
  },
] as const;

const DEMO_STUDENT_ALLOCATIONS = [
  {
    student_id: "44444444-0001-4444-8444-444444444444", // Aarav Sharma
    hostel_block: "Patel Boys Wing",
    room_no: "HB-102",
    bed_label: "Bed B-1",
    allocated_on: "2026-06-15",
    status: "Allocated" as const,
  },
  {
    student_id: "44444444-0001-4444-8444-444444444444", // Aarav Sharma previous year history
    hostel_block: "Patel Boys Wing",
    room_no: "HB-101",
    bed_label: "Bed A-3",
    allocated_on: "2025-06-10",
    status: "Vacated" as const,
  },
  {
    student_id: "44444444-0003-4444-8444-444444444444", // Kabir Joshi (Aarav's roommate)
    hostel_block: "Patel Boys Wing",
    room_no: "HB-102",
    bed_label: "Bed B-2",
    allocated_on: "2026-06-16",
    status: "Allocated" as const,
  },
  {
    student_id: "44444444-0004-4444-8444-444444444444", // Rohan Mehta
    hostel_block: "Patel Boys Wing",
    room_no: "HB-101",
    bed_label: "Bed A-1",
    allocated_on: "2026-06-15",
    status: "Allocated" as const,
  },
  {
    student_id: "44444444-0002-4444-8444-444444444444", // Ananya Verma (Diya's roommate)
    hostel_block: "Vivekananda Wing",
    room_no: "H-204",
    bed_label: "Bed A-2",
    allocated_on: "2026-06-16",
    status: "Allocated" as const,
  },
];

let demoHostelEnsured = false;
let demoHostelPromise: Promise<void> | null = null;

/**
 * Ensures the demo school has realistic sample hostel rooms, resident beds,
 * roommates, and prior history without overwriting admin changes or vacates.
 */
export async function ensureRealisticDemoHostelData(
  admin: SupabaseClient<Database>,
  schoolId: string,
): Promise<void> {
  if (schoolId !== DEMO_SCHOOL_ID || demoHostelEnsured) return;
  if (demoHostelPromise) {
    await demoHostelPromise;
    return;
  }

  demoHostelPromise = (async () => {
    const { data: existingRooms } = await admin
      .from("hostel_rooms")
      .select("id, hostel_block, room_no, occupied, capacity")
      .eq("school_id", schoolId);

    const roomKey = (block: string, no: string) =>
      `${block.trim().toLowerCase()}::${no.trim().toUpperCase()}`;
    const roomMap = new Map(
      (existingRooms ?? []).map((r) => [roomKey(r.hostel_block, r.room_no), r]),
    );

    const missingRooms = DEMO_HOSTEL_ROOMS.filter(
      (r) => !roomMap.has(roomKey(r.hostel_block, r.room_no)),
    ).map((r) => ({ ...r, school_id: schoolId }));

    if (missingRooms.length > 0) {
      await admin
        .from("hostel_rooms")
        .upsert(missingRooms, { onConflict: "school_id,hostel_block,room_no", ignoreDuplicates: true });
      const { data: refreshedRooms } = await admin
        .from("hostel_rooms")
        .select("id, hostel_block, room_no, occupied, capacity")
        .eq("school_id", schoolId);
      for (const r of refreshedRooms ?? []) {
        roomMap.set(roomKey(r.hostel_block, r.room_no), r);
      }
    }

    const targetStudentIds = Array.from(
      new Set(DEMO_STUDENT_ALLOCATIONS.map((a) => a.student_id)),
    );
    const [validStuRes, existingAllocsRes] = await Promise.all([
      admin
        .from("students")
        .select("id")
        .eq("school_id", schoolId)
        .is("deleted_at", null)
        .in("id", targetStudentIds),
      admin
        .from("hostel_allocations")
        .select("student_id")
        .eq("school_id", schoolId)
        .in("student_id", targetStudentIds),
    ]);

    const validStudentIds = new Set((validStuRes.data ?? []).map((s) => s.id));
    const studentsWithAnyAlloc = new Set(
      (existingAllocsRes.data ?? []).map((a) => a.student_id),
    );

    const toInsert = DEMO_STUDENT_ALLOCATIONS.filter(
      (a) => validStudentIds.has(a.student_id) && !studentsWithAnyAlloc.has(a.student_id),
    )
      .map((a) => {
        const rm = roomMap.get(roomKey(a.hostel_block, a.room_no));
        if (!rm) return null;
        return {
          school_id: schoolId,
          room_id: rm.id,
          student_id: a.student_id,
          bed_label: a.bed_label,
          allocated_on: a.allocated_on,
          status: a.status,
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null);

    if (toInsert.length > 0) {
      await admin.from("hostel_allocations").insert(toInsert);

      const { data: allActive } = await admin
        .from("hostel_allocations")
        .select("room_id")
        .eq("school_id", schoolId)
        .eq("status", "Allocated");

      const countByRoom = new Map<string, number>();
      for (const row of allActive ?? []) {
        countByRoom.set(row.room_id, (countByRoom.get(row.room_id) ?? 0) + 1);
      }
      for (const r of roomMap.values()) {
        const nextOccupied = Math.min(r.capacity, countByRoom.get(r.id) ?? 0);
        if (r.occupied !== nextOccupied) {
          await admin
            .from("hostel_rooms")
            .update({ occupied: nextOccupied })
            .eq("id", r.id);
        }
      }
    }

    demoHostelEnsured = true;
  })().finally(() => {
    demoHostelPromise = null;
  });

  await demoHostelPromise;
}
