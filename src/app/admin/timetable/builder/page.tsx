"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { FormPage } from "@/components/templates/FormPage";
import {
  addTimetableSlotAction,
  listTeacherAllocationsAndSubsAction,
} from "@/app/actions/students-staff.actions";

interface OptionItem {
  id: string;
  name?: string;
  full_name?: string;
}

export default function AdminTimetableBuilderPage() {
  const router = useRouter();
  const [classes, setClasses] = React.useState<OptionItem[]>([]);
  const [subjects, setSubjects] = React.useState<OptionItem[]>([]);
  const [teachers, setTeachers] = React.useState<OptionItem[]>([]);

  React.useEffect(() => {
    let active = true;
    void listTeacherAllocationsAndSubsAction().then((res) => {
      if (!active || !res.ok || !res.data) return;
      setClasses(res.data.classes as OptionItem[]);
      setSubjects(res.data.subjects as OptionItem[]);
      setTeachers(res.data.teachers as OptionItem[]);
    });
    return () => {
      active = false;
    };
  }, []);

  const ready = classes.length > 0 && subjects.length > 0;

  return (
    <FormPage
      key={ready ? "ready" : "loading"}
      role="admin"
      title="Create / Edit Timetable Slot"
      subtitle="Assign period timing, subject, teacher, and classroom with clash detection"
      sectionTitle="Timetable Slot Builder"
      cancelHref="/admin/timetable/classes"
      submitLabel="Publish Timetable Slot"
      initialValues={{
        classId: classes[0]?.id ?? "",
        sectionName: "",
        dayOfWeek: "Mon",
        periodNumber: "1",
        subjectId: subjects[0]?.id ?? "",
        teacherId: teachers[0]?.id ?? "",
        room: "",
      }}
      fields={[
        {
          name: "classId",
          label: "Class",
          type: "select",
          options:
            classes.length > 0
              ? classes.map((c) => ({ label: c.name ?? c.id, value: c.id }))
              : [{ label: "Loading classes...", value: "" }],
        },
        { name: "sectionName", label: "Section", type: "text", required: true, placeholder: "Enter section (e.g., A)" },
        {
          name: "dayOfWeek",
          label: "Weekday",
          type: "select",
          options: [
            { label: "Monday", value: "Mon" },
            { label: "Tuesday", value: "Tue" },
            { label: "Wednesday", value: "Wed" },
            { label: "Thursday", value: "Thu" },
            { label: "Friday", value: "Fri" },
            { label: "Saturday", value: "Sat" },
          ],
        },
        {
          name: "periodNumber",
          label: "Period",
          type: "select",
          options: [
            { label: "Period 1 (08:30 – 09:15)", value: "1" },
            { label: "Period 2 (09:20 – 10:05)", value: "2" },
            { label: "Period 3 (10:25 – 11:10)", value: "3" },
            { label: "Period 4 (11:30 – 12:15)", value: "4" },
            { label: "Period 5 (12:45 – 01:30)", value: "5" },
          ],
        },
        {
          name: "subjectId",
          label: "Subject",
          type: "select",
          options:
            subjects.length > 0
              ? subjects.map((s) => ({ label: s.name ?? s.id, value: s.id }))
              : [{ label: "Loading subjects...", value: "" }],
        },
        {
          name: "teacherId",
          label: "Assigned Teacher",
          type: "select",
          options:
            teachers.length > 0
              ? teachers.map((t) => ({ label: t.full_name ?? t.id, value: t.id }))
              : [{ label: "Loading teachers...", value: "" }],
        },
        { name: "room", label: "Classroom / Lab", type: "text", required: true, placeholder: "Enter classroom / lab (e.g., Room 204)" },
      ]}
      onSubmitted={async (values) => {
        const periodNum = Number(values.periodNumber) || 1;
        const timings: Record<number, [string, string]> = {
          1: ["08:30", "09:15"],
          2: ["09:20", "10:05"],
          3: ["10:25", "11:10"],
          4: ["11:30", "12:15"],
          5: ["12:45", "13:30"],
        };
        const [startTime, endTime] = timings[periodNum] ?? ["08:30", "09:15"];
        const res = await addTimetableSlotAction({
          classId: String(values.classId ?? ""),
          sectionName: String(values.sectionName ?? "A"),
          dayOfWeek: (String(values.dayOfWeek ?? "Mon") as "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat"),
          periodNumber: periodNum,
          startTime,
          endTime,
          subjectId: String(values.subjectId ?? ""),
          teacherId: String(values.teacherId ?? ""),
          roomNo: String(values.room ?? "Room 204"),
        });
        if (!res.ok) return { ok: false, error: res.error };
        router.push("/admin/timetable/classes");
        return { ok: true, message: "Timetable slot published without clashes." };
      }}
    />
  );
}
