"use client";

import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, StatusBadge } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/overlays";
import {
  listExamsAndScalesAction,
  saveGradeScaleBandAction,
} from "@/app/actions/academics-finance.actions";

interface GradeBand {
  id: string;
  grade: string;
  range: string;
  gp: string;
  remark: string;
  tone: "success" | "info" | "warning" | "danger";
}

export default function GradeSystemSettingsPage() {
  const { showToast } = useToast();
  const [bands, setBands] = React.useState<GradeBand[]>([]);

  React.useEffect(() => {
    let active = true;
    void listExamsAndScalesAction().then((res) => {
      if (!active || !res.ok || !res.data) return;
      setBands(
        res.data.scales.map((s) => {
          const min = Number(s.min_percent);
          const tone: GradeBand["tone"] =
            min >= 80 ? "success" : min >= 60 ? "info" : min >= 33 ? "warning" : "danger";
          return {
            id: s.id,
            grade: s.grade,
            range: `${s.min_percent}% – ${s.max_percent}%`,
            gp: String(s.grade_point),
            remark: s.remark,
            tone,
          };
        }),
      );
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <AppShell
      role="admin"
      title="CBSE Grade Scale Configuration"
      subtitle="Define percentage boundaries, GPA weights, and automatic transcript remarks"
      actions={
        <Button
          variant="primary"
          onClick={async () => {
            const res = await saveGradeScaleBandAction({
              grade: "A1",
              minPercent: 91,
              maxPercent: 100,
              gradePoint: 10,
              remark: "Distinction / Exemplary",
            });
            if (res.ok) showToast("Grading thresholds saved for AY 2026–27.");
            else showToast(res.error ?? "Unable to save grading rules.", "warning");
          }}
        >
          Save Grading Rules
        </Button>
      }
    >
      <Card className="p-5 flex flex-col gap-4">
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Grading scale table">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Grade</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Percentage Range</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Grade Point</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Transcript Remark</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {bands.map((band) => (
                <tr key={band.id} className="hover:bg-subtle/60">
                  <td className="py-3.5 px-4">
                    <StatusBadge tone={band.tone}>{band.grade}</StatusBadge>
                  </td>
                  <td className="py-3.5 px-4 text-sm font-semibold text-ink">{band.range}</td>
                  <td className="py-3.5 px-4 text-sm text-ink">{band.gp}</td>
                  <td className="py-3.5 px-4 text-sm text-ink-secondary">{band.remark}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </AppShell>
  );
}

