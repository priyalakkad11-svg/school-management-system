"use client";

import React from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, StatusBadge } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/overlays";
import {
  listPortalAcademicDataAction,
  togglePublishExamAction,
} from "@/app/actions/academics-finance.actions";

interface ResultSummaryRow {
  id: string;
  cls: string;
  entered: string;
  passPct: string;
  topScore: string;
  status: string;
}

export default function ResultGenerationPage() {
  const { showToast } = useToast();
  const [rows, setRows] = React.useState<ResultSummaryRow[]>([]);
  const [firstExamId, setFirstExamId] = React.useState("");

  React.useEffect(() => {
    let active = true;
    void listPortalAcademicDataAction().then((res) => {
      if (!active || !res.ok || !res.data) return;
      const exList = res.data.exams;
      if (exList[0]) setFirstExamId(exList[0].id);
      const marks = res.data.marks;
      setRows(
        exList.map((ex) => {
          const exMarks = marks.filter((m) => m.exam_id === ex.id);
          const pcts = exMarks.map((m) =>
            Number(m.max_marks) > 0
              ? ((Number(m.theory_marks) + Number(m.practical_marks)) / Number(m.max_marks)) * 100
              : 0,
          );
          const passed = pcts.filter((p) => p >= 33).length;
          const top = pcts.length ? Math.max(...pcts).toFixed(1) : "—";
          return {
            id: ex.id,
            cls: `${ex.name} (${ex.term_name})`,
            entered: `${exMarks.length} marksheets`,
            passPct: pcts.length ? `${Math.round((passed / pcts.length) * 100)}%` : "—",
            topScore: pcts.length ? `${top}%` : "Pending",
            status: ex.status,
          };
        }),
      );
    });
    return () => {
      active = false;
    };
  }, []);

  const publishAll = async () => {
    if (!firstExamId) return;
    const r = await togglePublishExamAction({ examId: firstExamId, publish: true });
    if (!r.ok) {
      showToast(r.error ?? "Failed publishing results.", "warning");
      return;
    }
    setRows((prev) => prev.map((r) => (r.id === firstExamId ? { ...r, status: "Published" } : r)));
    showToast("Term Report Cards published to all Student & Parent portals.");
  };

  return (
    <AppShell
      role="admin"
      title="Result Processing & Publication"
      subtitle="Verify marks lock completion and publish digital report cards"
      actions={
        <div className="flex flex-wrap gap-2.5">
          <Link href="/admin/exams/report-card">
            <Button variant="outline">Preview Sample Report Card</Button>
          </Link>
          <Button variant="primary" onClick={publishAll}>
            Publish Results to Portals
          </Button>
        </div>
      }
    >
      <Card className="p-5 flex flex-col gap-4">
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Result processing queue">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Section</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Marks Verified</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Pass Rate</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Section Topper</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-subtle/60">
                  <td className="py-3.5 px-4 text-sm font-bold text-ink">{r.cls}</td>
                  <td className="py-3.5 px-4 text-sm text-ink-secondary">{r.entered}</td>
                  <td className="py-3.5 px-4 text-sm font-semibold text-ink">{r.passPct}</td>
                  <td className="py-3.5 px-4 text-sm text-ink-secondary">{r.topScore}</td>
                  <td className="py-3.5 px-4">
                    <StatusBadge tone={r.status === "Published" ? "success" : "info"}>
                      {r.status}
                    </StatusBadge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </AppShell>
  );
}

