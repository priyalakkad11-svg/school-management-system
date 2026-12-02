"use client";

import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Avatar, Button, Card, Select, StatusBadge } from "@/components/ui/primitives";
import { VerificationQrBlock } from "@/components/ui/VerificationQrBlock";
import { useToast } from "@/components/ui/overlays";
import { getShellTenantContextAction } from "@/app/actions/auth.actions";
import {
  ensureBatchQrTokensAction,
  listQrTokensByTypeAction,
} from "@/app/actions/academics-finance.actions";
import { getLiveStudentsAction } from "@/app/actions/live-data.actions";
import type { Student } from "@/types/domain";

export default function StudentIdCardGeneratorPage() {
  const { showToast } = useToast();
  const [schoolName, setSchoolName] = React.useState("EduCore School");
  const [cls, setCls] = React.useState("all");
  const [template, setTemplate] = React.useState("Vertical Smart RFID Card");
  const [students, setStudents] = React.useState<Student[]>([]);
  const [tokensByStudent, setTokensByStudent] = React.useState<
    Record<string, { token: string; referenceCode: string }>
  >({});
  const [issuingQr, setIssuingQr] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    void Promise.all([
      getLiveStudentsAction(),
      getShellTenantContextAction(),
      listQrTokensByTypeAction("id_card"),
    ]).then(([rows, shellCtx, qrRes]) => {
      if (!active) return;
      setStudents(rows);
      if (shellCtx?.school?.name) {
        setSchoolName(shellCtx.school.name);
      }
      if (qrRes.ok && qrRes.data) {
        setTokensByStudent(qrRes.data);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const sectionOptions = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of students) {
      const key = `${s.className}–${s.section}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const items = Array.from(counts.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([label, cnt]) => ({ label: `${label} (${cnt} Students)`, value: label }));
    return [{ label: `All Active Sections (${students.length})`, value: "all" }, ...items];
  }, [students]);

  const filteredStudents = React.useMemo(() => {
    if (cls === "all") return students;
    return students.filter((s) => `${s.className}–${s.section}` === cls);
  }, [students, cls]);

  const displayedStudents = filteredStudents.slice(0, 12);

  const handleIssueBatchQr = async () => {
    if (displayedStudents.length === 0) {
      showToast("No students in selected section.", "warning");
      return;
    }
    setIssuingQr(true);
    try {
      const res = await ensureBatchQrTokensAction({
        docType: "id_card",
        entries: displayedStudents.map((student) => ({
          studentId: student.id,
          referenceCode: `ID-${student.admissionId}`,
          summary: {
            studentName: student.name,
            admissionNo: student.admissionId,
            className: `${student.className}–${student.section}`,
            bloodGroup: student.bloodGroup,
          },
        })),
      });
      if (!res.ok || !res.data) {
        showToast(res.error ?? "Unable to issue batch QR verification tokens.", "warning");
        return;
      }
      setTokensByStudent((prev) => ({ ...prev, ...res.data }));
      showToast(`QR verification ready for ${displayedStudents.length} ID card(s).`, "success");
    } finally {
      setIssuingQr(false);
    }
  };

  return (
    <AppShell
      role="admin"
      title="Student ID Card Generator"
      subtitle="Generate printable batch Smart Identity Cards with revocable QR verification per section"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full sm:w-auto">
          <Select
            label="Class & Section"
            value={cls}
            onChange={(e) => setCls(e.target.value)}
            options={sectionOptions}
          />
          <Select
            label="Template"
            value={template}
            onChange={(e) => setTemplate(e.target.value)}
            options={[
              { label: "Vertical Smart RFID Card", value: "Vertical Smart RFID Card" },
              { label: "Horizontal Lanyard Badge", value: "Horizontal Lanyard Badge" },
            ]}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            disabled={issuingQr || displayedStudents.length === 0}
            onClick={() => void handleIssueBatchQr()}
          >
            {issuingQr ? "Issuing QR Tokens..." : "Issue QR Verification"}
          </Button>
          <Button variant="primary" onClick={() => window.print()}>
            Print Batch PDF ({displayedStudents.length} Cards)
          </Button>
        </div>
      </div>

      {displayedStudents.length === 0 ? (
        <Card className="p-8 text-center text-sm text-ink-muted">
          No students matched the selected section filter.
        </Card>
      ) : (
        <div
          className={
            template === "Horizontal Lanyard Badge"
              ? "grid grid-cols-1 md:grid-cols-2 gap-6"
              : "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6"
          }
        >
          {displayedStudents.map((student) => {
            const initials = student.name
              .split(" ")
              .map((p) => p[0])
              .join("")
              .slice(0, 2);
            const activeQr = tokensByStudent[student.id];
            return (
              <Card key={student.id} className="overflow-hidden flex flex-col">
                <div className="bg-brand text-ink-on-dark px-4 py-4 text-center">
                  <div className="text-xs font-bold tracking-wide uppercase truncate">
                    {schoolName}
                  </div>
                  <div className="text-[11px] opacity-90 pt-0.5">STUDENT IDENTITY CARD</div>
                </div>
                <div className="p-5 flex flex-col items-center text-center gap-2.5 flex-1 justify-between">
                  <div className="flex flex-col items-center gap-2">
                    <Avatar initials={initials} size="lg" />
                    <div className="text-base font-bold text-ink pt-1">{student.name}</div>
                    <StatusBadge tone="primary">{student.admissionId}</StatusBadge>
                    <div className="text-xs font-medium text-ink-secondary">
                      {student.className}–{student.section} • Roll #{student.rollNo}
                    </div>
                    <div className="text-[11px] text-ink-muted">
                      Blood: {student.bloodGroup} • {student.transportRoute}
                    </div>
                  </div>
                  {activeQr ? (
                    <VerificationQrBlock
                      token={activeQr.token}
                      referenceCode={activeQr.referenceCode}
                      compact
                    />
                  ) : (
                    <div className="w-full rounded-md border border-dashed border-line px-2.5 py-2 text-[11px] text-ink-muted">
                      ID Ref: {student.admissionId} • Click &ldquo;Issue QR Verification&rdquo;
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
