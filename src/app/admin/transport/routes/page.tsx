"use client";

import React from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, Input, StatusBadge } from "@/components/ui/primitives";
import { Modal, useToast } from "@/components/ui/overlays";
import { getLiveRoutesAction } from "@/app/actions/live-data.actions";
import { createTransportRouteAction } from "@/app/actions/academics-finance.actions";
import { formatInr } from "@/lib/utils";
import type { TransportRoute } from "@/types/domain";

export default function TransportRoutesPage() {
  const { showToast } = useToast();
  const [rows, setRows] = React.useState<TransportRoute[]>([]);
  const [open, setOpen] = React.useState(false);
  const [routeCode, setRouteCode] = React.useState("");
  const [name, setName] = React.useState("");
  const [stopsCsv, setStopsCsv] = React.useState("");
  const [fee, setFee] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const load = React.useCallback(async () => {
    const data = await getLiveRoutesAction();
    setRows(data);
  }, []);

  React.useEffect(() => {
    let active = true;
    void getLiveRoutesAction().then((data) => {
      if (active) setRows(data);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!routeCode.trim() || !name.trim()) return;
    setSaving(true);
    const res = await createTransportRouteAction({
      routeCode,
      name,
      stopsCsv,
      monthlyFeeInr: Number(fee) || 1500,
    });
    setSaving(false);
    if (!res.ok) {
      showToast(res.error ?? "Unable to save route.", "warning");
      return;
    }
    showToast(`Added bus route ${routeCode.toUpperCase()} — ${name}.`);
    setOpen(false);
    await load();
  };

  return (
    <AppShell
      role="admin"
      title="School Bus Routes & GPS Tracking"
      subtitle="Active school transport corridors with driver & vehicle telemetry"
      actions={
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => setOpen(true)}>
            + Add Bus Route
          </Button>
          <Link href="/admin/transport/assignments">
            <Button variant="outline">Assign Students</Button>
          </Link>
          <Link href="/admin/transport/vehicles">
            <Button variant="outline">Vehicles &amp; Drivers</Button>
          </Link>
        </div>
      }
    >
      <Card className="p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-ink">Transport Corridors</h2>
          <span className="text-xs text-ink-muted">{rows.length} routes</span>
        </div>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Transport routes table">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Route Code</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Corridor Title</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Key Stops</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Assigned Bus</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Monthly Fee</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Telemetry</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="py-3 px-4 text-sm font-bold text-ink">{r.code}</td>
                  <td className="py-3 px-4 text-sm font-medium text-ink">{r.title}</td>
                  <td className="py-3 px-4 text-sm text-ink-secondary">{r.coverage}</td>
                  <td className="py-3 px-4 text-sm text-ink-secondary">{r.busNo}</td>
                  <td className="py-3 px-4 text-sm font-semibold text-ink">{formatInr(r.monthlyFee)}</td>
                  <td className="py-3 px-4">
                    <StatusBadge
                      tone={r.status === "On Route" ? "success" : r.status === "Parked" ? "info" : "warning"}
                    >
                      {r.status}
                    </StatusBadge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Add School Bus Route">
        <form onSubmit={handleAdd} className="flex flex-col gap-3">
          <Input label="Route Code" placeholder="Enter route code (e.g., RT-05)" required value={routeCode} onChange={(e) => setRouteCode(e.target.value)} />
          <Input label="Corridor Title" placeholder="Enter route corridor title" required value={name} onChange={(e) => setName(e.target.value)} />
          <Input
            label="Stops (comma separated)"
            placeholder="Enter stops (e.g., Stop 1, Stop 2, Campus Gate)"
            required
            value={stopsCsv}
            onChange={(e) => setStopsCsv(e.target.value)}
          />
          <Input label="Monthly Fee (₹)" type="number" placeholder="Enter monthly fee in INR" required value={fee} onChange={(e) => setFee(e.target.value)} />
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? "Saving..." : "Save Bus Route"}
          </Button>
        </form>
      </Modal>
    </AppShell>
  );
}
