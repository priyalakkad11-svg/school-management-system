"use client";

import { useRouter } from "next/navigation";
import { FormPage } from "@/components/templates/FormPage";
import { createExamAction } from "@/app/actions/academics-finance.actions";

export default function CreateExamPage() {
  const router = useRouter();

  return (
    <FormPage
      role="admin"
      title="Create New Examination"
      subtitle="Define term exam dates, applicable grades, passing percentage, and marks locking window"
      sectionTitle="Examination Configuration"
      cancelHref="/admin/exams"
      submitLabel="Publish Examination"
      initialValues={{
        name: "Annual Final Examination 2027",
        type: "Summative Term",
        classes: "Grades 1–12",
        startDate: "2027-03-01",
        endDate: "2027-03-18",
        passingPct: "33",
      }}
      fields={[
        { name: "name", label: "Examination Title", type: "text", required: true },
        {
          name: "type",
          label: "Assessment Type",
          type: "select",
          options: [
            { label: "Summative Term", value: "Summative Term" },
            { label: "Unit Evaluation", value: "Unit Evaluation" },
            { label: "Board Practical", value: "Board Practical" },
          ],
        },
        { name: "classes", label: "Applicable Grades", type: "text", required: true },
        { name: "passingPct", label: "Passing Threshold (%)", type: "number", required: true },
        { name: "startDate", label: "Start Date", type: "date", required: true },
        { name: "endDate", label: "End Date", type: "date", required: true },
      ]}
      onSubmitted={async (values) => {
        const res = await createExamAction({
          name: String(values.name ?? ""),
          termName: String(values.type ?? "Term 1"),
          weightagePct: Number(values.passingPct) || 33,
          startDate: String(values.startDate ?? "2027-03-01"),
          endDate: String(values.endDate ?? "2027-03-18"),
        });
        if (!res.ok) return { ok: false, error: res.error };
        router.push("/admin/exams");
        return { ok: true, message: "Examination created and scheduled in Supabase." };
      }}
    />
  );
}
