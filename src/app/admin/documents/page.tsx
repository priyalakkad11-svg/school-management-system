"use client";

import React from "react";
import Link from "next/link";
import { PrintView } from "@/components/templates/PrintView";
import { Button, Card, Select, StatusBadge } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/overlays";
import {
  issueSchoolCertificateAction,
  listP1OperationsDataAction,
} from "@/app/actions/academics-finance.actions";
import { getLiveStudentsAction } from "@/app/actions/live-data.actions";
import type { Student } from "@/types/domain";

interface IssuedCertRow {
  id: string;
  certNo: string;
  docType: string;
  studentName: string;
  issuedOn: string;
  verifyToken: string | null;
}

const DOC_TYPES = [
  "Bonafide Certificate",
  "Transfer Certificate",
  "Character Certificate",
  "Study Certificate",
] as const;

export default function DocumentsCertificateGeneratorPage() {
  const { showToast } = useToast();
  const [docType, setDocType] = React.useState<(typeof DOC_TYPES)[number]>("Bonafide Certificate");
  const [students, setStudents] = React.useState<Student[]>([]);
  const [selectedStudentId, setSelectedStudentId] = React.useState("");
  const [certs, setCerts] = React.useState<IssuedCertRow[]>([]);
  const [issuing, setIssuing] = React.useState(false);

  const loadData = React.useCallback(async () => {
    const [stuRows, ops] = await Promise.all([getLiveStudentsAction(), listP1OperationsDataAction()]);
    setStudents(stuRows);
    if (stuRows[0]) setSelectedStudentId((prev) => prev || stuRows[0].id);
    if (ops.ok && ops.data) {
      setCerts(
        ops.data.certificates.map((c) => {
          const st = Array.isArray(c.students) ? c.students[0] : c.students;
          return {
            id: c.id,
            certNo: c.certificate_no,
            docType: c.doc_type,
            studentName: st ? `${st.full_name} (${st.admission_no})` : "Student",
            issuedOn: c.issued_on,
            verifyToken: c.verification_token,
          };
        }),
      );
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    void Promise.all([getLiveStudentsAction(), listP1OperationsDataAction()]).then(([stuRows, ops]) => {
      if (!active) return;
      setStudents(stuRows);
      if (stuRows[0]) setSelectedStudentId(stuRows[0].id);
      if (ops.ok && ops.data) {
        setCerts(
          ops.data.certificates.map((c) => {
            const st = Array.isArray(c.students) ? c.students[0] : c.students;
            return {
              id: c.id,
              certNo: c.certificate_no,
              docType: c.doc_type,
              studentName: st ? `${st.full_name} (${st.admission_no})` : "Student",
              issuedOn: c.issued_on,
              verifyToken: c.verification_token,
            };
          }),
        );
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const selectedStudent = students.find((s) => s.id === selectedStudentId) ?? students[0];
  const latestCert = certs[0];

  const handleIssue = async () => {
    if (!selectedStudentId) {
      showToast("Select a student record first.", "warning");
      return;
    }
    setIssuing(true);
    const res = await issueSchoolCertificateAction({
      studentId: selectedStudentId,
      docType,
      remarks: "Verified by School Administration",
    });
    setIssuing(false);
    if (!res.ok || !res.data) {
      showToast(res.error ?? "Unable to issue certificate.", "warning");
      return;
    }
    showToast(`Issued ${res.data.certificateNo} with QR verification token.`, "success");
    await loadData();
  };

  return (
    <PrintView
      role="admin"
      title="Documents & Certificate Generator"
      subtitle="Generate verified Bonafide Certificates, Transfer Certificates (TC), and Fee Declarations"
      documentHeading={docType.toUpperCase()}
      backHref="/admin/students"
    >
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end print:hidden">
        <Select
          label="Certificate Template"
          value={docType}
          onChange={(e) => setDocType(e.target.value as (typeof DOC_TYPES)[number])}
          options={DOC_TYPES.map((d) => ({ label: d, value: d }))}
        />
        <Select
          label="Student Record"
          value={selectedStudentId}
          onChange={(e) => setSelectedStudentId(e.target.value)}
          options={
            students.length
              ? students.map((s) => ({
                  label: `${s.name} (${s.admissionId} • ${s.className})`,
                  value: s.id,
                }))
              : [{ label: "Loading students...", value: "" }]
          }
        />
        <Button variant="primary" disabled={issuing || !selectedStudentId} onClick={() => void handleIssue()}>
          {issuing ? "Issuing..." : "Issue & Generate QR"}
        </Button>
      </div>

      <div className="rounded-lg border border-line bg-subtle/40 p-6 flex flex-col gap-4 text-sm leading-relaxed">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-ink">
            Ref No: {latestCert?.certNo ?? "CERT-DRAFT"}
          </span>
          <StatusBadge tone="success">Digitally Signed &amp; QR Verified</StatusBadge>
        </div>
        <p className="text-ink">
          This is to certify that{" "}
          <strong>
            {selectedStudent
              ? `${selectedStudent.name} (${selectedStudent.admissionId} • ${selectedStudent.className}–${selectedStudent.section})`
              : "Student"}
          </strong>{" "}
          is a bona fide regular student on the active school roll. As per school admission records,
          their academic standing and conduct are verified.
        </p>
        <div className="pt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
          <span>Issued on: {latestCert?.issuedOn ?? new Date().toISOString().slice(0, 10)}</span>
          {latestCert?.verifyToken ? (
            <Link href={`/verify/${latestCert.verifyToken}`} className="text-brand font-semibold hover:underline">
              Verify QR Record →
            </Link>
          ) : null}
        </div>
      </div>

      {certs.length > 0 ? (
        <Card className="p-4 flex flex-col gap-2 print:hidden">
          <h2 className="text-sm font-bold text-ink">Issued Certificates Register ({certs.length})</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-subtle border-b border-line">
                  <th className="py-2 px-3">Certificate No</th>
                  <th className="py-2 px-3">Student</th>
                  <th className="py-2 px-3">Type</th>
                  <th className="py-2 px-3">Issued On</th>
                  <th className="py-2 px-3">Verification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {certs.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2 px-3 font-semibold text-ink">{c.certNo}</td>
                    <td className="py-2 px-3 text-ink-secondary">{c.studentName}</td>
                    <td className="py-2 px-3 text-ink-secondary">{c.docType}</td>
                    <td className="py-2 px-3 text-ink-secondary">{c.issuedOn}</td>
                    <td className="py-2 px-3">
                      {c.verifyToken ? (
                        <Link href={`/verify/${c.verifyToken}`} className="text-brand font-semibold hover:underline">
                          /verify QR
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}
    </PrintView>
  );
}

