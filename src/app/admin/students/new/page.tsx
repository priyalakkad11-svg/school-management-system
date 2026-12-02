"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { FormPage } from "@/components/templates/FormPage";
import { listClassesAction } from "@/app/actions/setup.actions";
import { createStudentAdmissionAction } from "@/app/actions/students-staff.actions";

export default function AddStudentFormPage() {
  const router = useRouter();
  const [classes, setClasses] = React.useState<{ id: string; name: string }[]>([]);
  const [defaultAdmNo] = React.useState(() => `ADM-2026-${Math.floor(1000 + Math.random() * 8999)}`);

  React.useEffect(() => {
    let active = true;
    void listClassesAction().then((res) => {
      if (active && res.ok && res.data) {
        setClasses(res.data.rows.map((c) => ({ id: c.id, name: c.name })));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const firstClassId = classes[0]?.id ?? "";

  return (
    <FormPage
      key={firstClassId ? "loaded" : "initial"}
      role="admin"
      title="New Student Admission Form"
      subtitle="Student Admission Registration — AY 2026–27"
      sectionTitle="Student Admission Registration — AY 2026–27"
      submitLabel="Submit & Generate Admission ID"
      cancelHref="/admin/students"
      initialValues={{
        admissionNo: defaultAdmNo,
        name: "",
        dob: "",
        gender: "Female",
        classId: firstClassId,
        sectionName: "",
        rollNo: "",
        fatherName: "",
        mobile: "",
        email: "",
        address: "",
      }}
      fields={[
        { name: "admissionNo", label: "Admission No", type: "text", required: true, placeholder: "Enter admission number" },
        { name: "name", label: "Full Name", type: "text", required: true, placeholder: "Enter student full name" },
        { name: "dob", label: "Date of Birth", type: "date", required: true },
        {
          name: "gender",
          label: "Gender",
          type: "select",
          options: [
            { label: "Female", value: "Female" },
            { label: "Male", value: "Male" },
            { label: "Other", value: "Other" },
          ],
        },
        {
          name: "classId",
          label: "Admission Class",
          type: "select",
          options:
            classes.length > 0
              ? classes.map((c) => ({ label: c.name, value: c.id }))
              : [{ label: "Default Active Class", value: "" }],
        },
        { name: "sectionName", label: "Section", type: "text", required: true, placeholder: "Enter section (e.g., A)" },
        { name: "rollNo", label: "Roll No", type: "text", required: true, placeholder: "Enter roll number" },
        { name: "fatherName", label: "Father / Guardian Name", type: "text", required: true, placeholder: "Enter father / guardian name" },
        { name: "mobile", label: "Guardian Mobile", type: "text", required: true, placeholder: "Enter guardian mobile number" },
        { name: "email", label: "Guardian Email", type: "email", required: true, placeholder: "Enter guardian email address" },
        { name: "address", label: "Residential Address", type: "text", colSpan: 2, placeholder: "Enter residential address" },
      ]}
      onSubmitted={async (values) => {
        const res = await createStudentAdmissionAction({
          admissionNo: String(values.admissionNo ?? ""),
          fullName: String(values.name ?? ""),
          classId: String(values.classId ?? "") || undefined,
          sectionName: String(values.sectionName ?? "A"),
          rollNo: String(values.rollNo ?? "01"),
          gender: (String(values.gender ?? "Female") as "Male" | "Female" | "Other"),
          guardianName: String(values.fatherName ?? ""),
          guardianPhone: String(values.mobile ?? ""),
          guardianEmail: String(values.email ?? ""),
          address: String(values.address ?? ""),
        });
        if (!res.ok) return { ok: false, error: res.error };
        router.push("/admin/students");
        return { ok: true, message: "Student admitted and saved to Supabase." };
      }}
    />
  );
}
