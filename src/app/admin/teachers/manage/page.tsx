"use client";

import { useRouter } from "next/navigation";
import { FormPage } from "@/components/templates/FormPage";
import { upsertStaffMemberAction } from "@/app/actions/students-staff.actions";

export default function AddEditTeacherPage() {
  const router = useRouter();

  return (
    <FormPage
      role="admin"
      title="Add / Edit Faculty Member"
      subtitle="Onboard teaching faculty with qualification, department, and bank payroll details"
      sectionTitle="Faculty Employment & Academic Profile"
      cancelHref="/admin/teachers"
      submitLabel="Save Faculty Record"
      initialValues={{
        empId: "TCH-112",
        name: "Dr. Snehalata Kulkarni",
        department: "Chemistry",
        designation: "PGT Chemistry",
        qualification: "Ph.D. Organic Chemistry, B.Ed.",
        email: "snehalata.k@greenwood.edu",
        phone: "+91 98250 88120",
        salaryGross: "72000",
        classesAssigned: "Class 11–Sci, Class 12–Sci",
      }}
      fields={[
        { name: "empId", label: "Employee ID", type: "text", required: true },
        { name: "name", label: "Full Name", type: "text", required: true },
        {
          name: "department",
          label: "Department",
          type: "select",
          options: [
            { label: "Mathematics", value: "Mathematics" },
            { label: "Physics", value: "Physics" },
            { label: "Chemistry", value: "Chemistry" },
            { label: "English", value: "English" },
            { label: "Computer Science", value: "Computer Science" },
          ],
        },
        { name: "designation", label: "Designation", type: "text", required: true },
        { name: "qualification", label: "Academic Qualifications", type: "text" },
        { name: "email", label: "Official Email", type: "email", required: true },
        { name: "phone", label: "Mobile Number", type: "text", required: true },
        { name: "salaryGross", label: "Monthly Gross Salary (₹)", type: "number" },
        { name: "classesAssigned", label: "Classes Assigned", type: "text", colSpan: 2 },
      ]}
      onSubmitted={async (values) => {
        const res = await upsertStaffMemberAction({
          employeeCode: String(values.empId ?? ""),
          fullName: String(values.name ?? ""),
          category: "Teacher",
          department: String(values.department ?? "Academics"),
          designation: String(values.designation ?? "Teacher"),
          qualification: String(values.qualification ?? ""),
          email: String(values.email ?? ""),
          phone: String(values.phone ?? ""),
          baseSalaryInr: Number(values.salaryGross) || 50000,
        });
        if (!res.ok) return { ok: false, error: res.error };
        router.push("/admin/teachers");
        return { ok: true, message: "Faculty profile saved to Supabase." };
      }}
    />
  );
}
