"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { FormPage } from "@/components/templates/FormPage";
import { getLiveStudentsAction } from "@/app/actions/live-data.actions";
import { allocateHostelRoomAction, listP1OperationsDataAction } from "@/app/actions/academics-finance.actions";
import type { Student } from "@/types/domain";

interface RoomRow {
  id: string;
  hostel_block: string;
  room_no: string;
  capacity: number;
  occupied: number;
}

export default function HostelRoomAllocationPage() {
  const router = useRouter();
  const [students, setStudents] = React.useState<Student[]>([]);
  const [rooms, setRooms] = React.useState<RoomRow[]>([]);

  React.useEffect(() => {
    let active = true;
    void Promise.all([getLiveStudentsAction(), listP1OperationsDataAction()]).then(([stuList, ops]) => {
      if (!active) return;
      setStudents(stuList);
      if (ops.ok && ops.data) {
        setRooms(ops.data.rooms as RoomRow[]);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const ready = students.length > 0 && rooms.length > 0;

  return (
    <FormPage
      key={ready ? "ready" : "loading"}
      role="admin"
      title="Hostel Bed & Room Allocation"
      subtitle="Assign residential students to open hostel beds and trigger mess billing"
      sectionTitle="Assign Student to Hostel Room"
      cancelHref="/admin/hostel/rooms"
      submitLabel="Confirm Room Allocation"
      initialValues={{
        studentId: students[0]?.id ?? "",
        roomId: rooms[0]?.id ?? "",
        bedLabel: "",
        moveInDate: new Date().toISOString().slice(0, 10),
      }}
      fields={[
        {
          name: "studentId",
          label: "Student",
          type: "select",
          options:
            students.length > 0
              ? students.map((s) => ({
                  label: `${s.name} (${s.admissionId})`,
                  value: s.id,
                }))
              : [{ label: "Loading students...", value: "" }],
        },
        {
          name: "roomId",
          label: "Available Room",
          type: "select",
          options:
            rooms.length > 0
              ? rooms.map((r) => ({
                  label: `${r.room_no} • ${r.hostel_block} (${Math.max(0, r.capacity - r.occupied)} Open)`,
                  value: r.id,
                }))
              : [{ label: "Loading rooms...", value: "" }],
        },
        { name: "bedLabel", label: "Bed Label", type: "text", required: true, placeholder: "Enter bed label (e.g., Bed B)" },
        { name: "moveInDate", label: "Check-in Date", type: "date", required: true },
      ]}
      onSubmitted={async (values) => {
        const studentId = String(values.studentId ?? "");
        const roomId = String(values.roomId ?? "");
        if (!studentId || !roomId) {
          return { ok: false, error: "Select both student and hostel room." };
        }
        const res = await allocateHostelRoomAction({
          studentId,
          roomId,
          bedLabel: String(values.bedLabel ?? "Bed A"),
          allocatedOn: String(values.moveInDate ?? ""),
        });
        if (!res.ok) return { ok: false, error: res.error };
        router.push("/admin/hostel/rooms");
        return { ok: true, message: "Hostel bed allocation recorded in Supabase." };
      }}
    />
  );
}
