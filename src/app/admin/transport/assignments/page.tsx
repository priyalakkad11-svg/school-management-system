"use client";

import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, Input, Select, StatusBadge } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/overlays";
import { getLiveRoutesAction, getLiveStudentsAction } from "@/app/actions/live-data.actions";
import { assignStudentTransportAction } from "@/app/actions/academics-finance.actions";
import type { Student, TransportRoute } from "@/types/domain";

export default function StudentTransportAssignmentPage() {
  const { showToast } = useToast();
  const [routes, setRoutes] = React.useState<TransportRoute[]>([]);
  const [students, setStudents] = React.useState<Student[]>([]);
  const [routeId, setRouteId] = React.useState("");
  const [studentId, setStudentId] = React.useState("");
  const [pickupStop, setPickupStop] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const load = React.useCallback(async () => {
    const [rRows, sRows] = await Promise.all([getLiveRoutesAction(), getLiveStudentsAction()]);
    setRoutes(rRows);
    setStudents(sRows);
    if (rRows[0]) setRouteId((p) => p || rRows[0].id);
    if (sRows[0]) setStudentId((p) => p || sRows[0].id);
  }, []);

  React.useEffect(() => {
    let active = true;
    void Promise.all([getLiveRoutesAction(), getLiveStudentsAction()]).then(([rRows, sRows]) => {
      if (!active) return;
      setRoutes(rRows);
      setStudents(sRows);
      if (rRows[0]) setRouteId((p) => p || rRows[0].id);
      if (sRows[0]) setStudentId((p) => p || sRows[0].id);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentId || !routeId) {
      showToast("Select both student and bus route.", "warning");
      return;
    }
    setSaving(true);
    const res = await assignStudentTransportAction({ studentId, routeId, pickupStop });
    setSaving(false);
    if (!res.ok) {
      showToast(res.error ?? "Unable to save transport assignment.", "warning");
      return;
    }
    showToast("Saved student transport assignment to Supabase.");
    await load();
  };

  return (
    <AppShell
      role="admin"
      title="Student Transport & Stop Allocation"
      subtitle="Map students to morning/afternoon bus routes in Supabase"
    >
      <Card className="p-5">
        <form onSubmit={handleAssign} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <Select
            label="Student"
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            options={
              students.length > 0
                ? students.map((s) => ({ label: `${s.name} (${s.admissionId})`, value: s.id }))
                : [{ label: "Loading...", value: "" }]
            }
          />
          <Select
            label="Bus Route"
            value={routeId}
            onChange={(e) => setRouteId(e.target.value)}
            options={
              routes.length > 0
                ? routes.map((rt) => ({ label: `${rt.code} — ${rt.title}`, value: rt.id }))
                : [{ label: "Loading...", value: "" }]
            }
          />
          <Input
            label="Pickup Stop"
            placeholder="Enter pickup bus stop name"
            required
            value={pickupStop}
            onChange={(e) => setPickupStop(e.target.value)}
          />
          <Button type="submit" variant="primary" disabled={saving || !studentId || !routeId}>
            {saving ? "Assigning..." : "Assign Route"}
          </Button>
        </form>
      </Card>

      <Card className="p-5 flex flex-col gap-4">
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Student transport assignments">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Admission ID</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Student</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Class</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Route Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {students.map((s) => (
                <tr key={s.id}>
                  <td className="py-3.5 px-4 text-sm font-bold text-ink">{s.admissionId}</td>
                  <td className="py-3.5 px-4 text-sm text-ink">{s.name}</td>
                  <td className="py-3.5 px-4 text-sm text-ink-secondary">
                    {s.className}–{s.section}
                  </td>
                  <td className="py-3.5 px-4">
                    <StatusBadge tone="success">Eligible / Active</StatusBadge>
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
