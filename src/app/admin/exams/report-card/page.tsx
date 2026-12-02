"use client";

import React from "react";
import { PrintView } from "@/components/templates/PrintView";
import { Button, Select, StatusBadge } from "@/components/ui/primitives";
import { VerificationQrBlock } from "@/components/ui/VerificationQrBlock";
import { useToast } from "@/components/ui/overlays";
import {
  issueQrVerificationTokenAction,
  listPortalAcademicDataAction,
  listQrTokensByTypeAction,
} from "@/app/actions/academics-finance.actions";

interface StudentRow {
  id: string;
  full_name: string;
  admission_no: string;
  roll_no: string;
  section_name: string;
  school_classes?: { name: string } | { name: string }[] | null;
}

interface MarkRow {
  id: string;
  student_id: string;
  theory_marks: number;
  practical_marks: number;
  max_marks: number;
  grade: string;
  exams?: { name: string } | { name: string }[] | null;
  subjects?: { name: string } | { name: string }[] | null;
}

export default function AdminReportCardPrintPage() {
  const { showToast } = useToast();
  const [schoolName, setSchoolName] = React.useState("EduCore School");
  const [students, setStudents] = React.useState<StudentRow[]>([]);
  const [marks, setMarks] = React.useState<MarkRow[]>([]);
  const [tokensByStudent, setTokensByStudent] = React.useState<
    Record<string, { token: string; referenceCode: string }>
  >({});
  const [selectedId, setSelectedId] = React.useState("");
  const [issuingQr, setIssuingQr] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    void Promise.all([
      listPortalAcademicDataAction(),
      listQrTokensByTypeAction("report_card"),
    ]).then(([res, qrRes]) => {
      if (!active) return;
      if (res.ok && res.data) {
        const stuList = res.data.students as StudentRow[];
        const markList = res.data.marks as MarkRow[];
        setSchoolName(res.data.schoolName || "EduCore School");
        setStudents(stuList);
        setMarks(markList);
        const withMarks = stuList.find((s) => markList.some((m) => m.student_id === s.id));
        setSelectedId((withMarks ?? stuList[0])?.id ?? "");
      }
      if (qrRes.ok && qrRes.data) {
        setTokensByStudent(qrRes.data);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const student = students.find((s) => s.id === selectedId) ?? students[0];
  const studentMarks = marks.filter((m) => m.student_id === student?.id);
  const className = student?.school_classes
    ? Array.isArray(student.school_classes)
      ? student.school_classes[0]?.name
      : student.school_classes.name
    : "Class";

  const totalObtained = studentMarks.reduce(
    (sum, m) => sum + Number(m.theory_marks) + Number(m.practical_marks),
    0,
  );
  const totalMax = studentMarks.reduce((sum, m) => sum + Number(m.max_marks || 100), 0);
  const pct = totalMax > 0 ? ((totalObtained / totalMax) * 100).toFixed(1) : "0.0";
  const activeQr = student ? tokensByStudent[student.id] : undefined;

  const handleIssueQr = async () => {
    if (!student) return;
    setIssuingQr(true);
    try {
      const refCode = `RC-${student.admission_no}`;
      const res = await issueQrVerificationTokenAction({
        docType: "report_card",
        studentId: student.id,
        referenceCode: refCode,
        summary: {
          studentName: student.full_name,
          admissionNo: student.admission_no,
          className: `${className}–${student.section_name}`,
          scoreSummary: `${totalObtained} / ${totalMax} (${pct}%)`,
        },
      });
      if (!res.ok || !res.data) {
        showToast(res.error ?? "Unable to issue QR verification token.", "warning");
        return;
      }
      setTokensByStudent((prev) => ({
        ...prev,
        [student.id]: { token: res.data!.token, referenceCode: refCode },
      }));
      showToast(`QR verification link generated for ${student.full_name}.`, "success");
    } finally {
      setIssuingQr(false);
    }
  };

  return (
    <PrintView
      role="admin"
      title="Official Student Report Card (Print / PDF)"
      subtitle={`Official Academic Transcript • ${className}–${student?.section_name ?? "A"}`}
      documentHeading="OFFICIAL ACADEMIC TRANSCRIPT"
      documentSubheading={`${schoolName} • Verified Report Card`}
      backHref="/admin/exams/results"
    >
      {students.length > 0 ? (
        <div className="print:hidden flex flex-wrap items-end justify-between gap-3">
          <div className="w-full sm:w-72">
            <Select
              label="Select Student"
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              options={students.map((s) => ({
                label: `${s.full_name} (${s.admission_no})`,
                value: s.id,
              }))}
            />
          </div>
          <Button
            type="button"
            variant="outline"
            disabled={issuingQr || !student}
            onClick={() => void handleIssueQr()}
          >
            {issuingQr ? "Issuing QR..." : activeQr ? "Refresh QR Token" : "Issue QR Verification"}
          </Button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm border-b border-line pb-4">
        <div>
          <div>
            <span className="text-ink-secondary">Student:</span>{" "}
            <strong>{student?.full_name ?? "Loading..."}</strong>
          </div>
          <div>
            <span className="text-ink-secondary">Admission ID:</span> {student?.admission_no ?? "—"} • Roll #
            {student?.roll_no ?? "—"}
          </div>
        </div>
        <div className="sm:text-right">
          <div>
            <span className="text-ink-secondary">Class &amp; Section:</span>{" "}
            <strong>
              {className}–{student?.section_name ?? "A"}
            </strong>
          </div>
          <div>
            <span className="text-ink-secondary">Subjects Evaluated:</span> {studentMarks.length}
          </div>
        </div>
      </div>

      <div className="w-full max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label="Official marks table">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-subtle border-b border-line">
              <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Subject</th>
              <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Theory</th>
              <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Internal</th>
              <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Total</th>
              <th className="py-2.5 px-3 text-xs font-semibold text-ink-secondary">Grade</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {studentMarks.map((m) => {
              const sub = Array.isArray(m.subjects) ? m.subjects[0]?.name : m.subjects?.name;
              const tot = Number(m.theory_marks) + Number(m.practical_marks);
              return (
                <tr key={m.id}>
                  <td className="py-3 px-3 text-sm font-medium text-ink">{sub ?? "Subject"}</td>
                  <td className="py-3 px-3 text-sm text-ink-secondary">{m.theory_marks}</td>
                  <td className="py-3 px-3 text-sm text-ink-secondary">{m.practical_marks}</td>
                  <td className="py-3 px-3 text-sm font-bold text-ink">
                    {tot} / {m.max_marks}
                  </td>
                  <td className="py-3 px-3">
                    <StatusBadge tone={m.grade === "E" ? "danger" : "success"}>{m.grade}</StatusBadge>
                  </td>
                </tr>
              );
            })}
            {studentMarks.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-4 px-3 text-sm text-ink-muted">
                  No marks entered for the selected student yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="rounded-lg bg-brand-soft p-4 flex flex-wrap items-center justify-between gap-2 text-sm">
        <span>
          <strong>Grand Total:</strong> {totalObtained} / {totalMax} ({pct}%)
        </span>
        <StatusBadge tone={Number(pct) >= 33 ? "success" : "warning"}>
          {Number(pct) >= 75 ? "Distinction" : Number(pct) >= 33 ? "Promoted" : "Pending"}
        </StatusBadge>
      </div>

      {activeQr ? (
        <VerificationQrBlock token={activeQr.token} referenceCode={activeQr.referenceCode} />
      ) : (
        <div className="rounded-lg border border-dashed border-line p-3 text-xs text-ink-muted flex flex-wrap items-center justify-between gap-2 print:hidden">
          <span>No active QR authenticity token issued for this report card yet.</span>
          <Button type="button" size="sm" variant="outline" disabled={issuingQr || !student} onClick={() => void handleIssueQr()}>
            Generate QR Token
          </Button>
        </div>
      )}
    </PrintView>
  );
}
