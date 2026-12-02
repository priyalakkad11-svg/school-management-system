"use client";

import React from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, Input, StatusBadge } from "@/components/ui/primitives";
import { Modal, useToast } from "@/components/ui/overlays";
import { getLiveHostelRoomsAction } from "@/app/actions/live-data.actions";
import { createHostelRoomAction } from "@/app/actions/academics-finance.actions";
import { formatInr } from "@/lib/utils";
import type { HostelRoom } from "@/types/domain";

export default function HostelRoomsPage() {
  const { showToast } = useToast();
  const [rows, setRows] = React.useState<HostelRoom[]>([]);
  const [open, setOpen] = React.useState(false);
  const [hostelBlock, setHostelBlock] = React.useState("");
  const [roomNo, setRoomNo] = React.useState("");
  const [roomType, setRoomType] = React.useState("");
  const [capacity, setCapacity] = React.useState("");
  const [fee, setFee] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const load = React.useCallback(async () => {
    const data = await getLiveHostelRoomsAction();
    setRows(data);
  }, []);

  React.useEffect(() => {
    let active = true;
    void getLiveHostelRoomsAction().then((data) => {
      if (active) setRows(data);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hostelBlock.trim() || !roomNo.trim()) return;
    setSaving(true);
    const res = await createHostelRoomAction({
      hostelBlock,
      roomNo,
      roomType,
      capacity: Number(capacity) || 4,
      monthlyFeeInr: Number(fee) || 4500,
    });
    setSaving(false);
    if (!res.ok) {
      showToast(res.error ?? "Unable to save hostel room.", "warning");
      return;
    }
    showToast(`Added hostel room ${roomNo.toUpperCase()} in ${hostelBlock}.`);
    setOpen(false);
    await load();
  };

  return (
    <AppShell
      role="admin"
      title="Hostel Dormitories & Rooms"
      subtitle="Boys & Girls Residential Wings with AC/Non-AC capacity and bed availability"
      actions={
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setOpen(true)}>
            + Add Hostel Room
          </Button>
          <Link href="/admin/hostel/allocations">
            <Button variant="primary">Allocate Bed / Room</Button>
          </Link>
        </div>
      }
    >
      <Card className="p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-ink">Residential Rooms</h2>
          <span className="text-xs text-ink-muted">{rows.length} rooms</span>
        </div>

        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Hostel rooms list">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Room No</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Wing / Block</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Room Type</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Occupancy</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Monthly Fee</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="py-3 px-4 text-sm font-bold text-ink">{r.roomNo}</td>
                  <td className="py-3 px-4 text-sm text-ink-secondary">{r.wing}</td>
                  <td className="py-3 px-4 text-sm text-ink-secondary">{r.type}</td>
                  <td className="py-3 px-4 text-sm text-ink-secondary">
                    {r.occupied} / {r.capacity}
                  </td>
                  <td className="py-3 px-4 text-sm font-semibold text-ink">{formatInr(r.monthlyFee)}</td>
                  <td className="py-3 px-4">
                    <StatusBadge tone={r.status === "Open" ? "success" : "info"}>{r.status}</StatusBadge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Add Hostel Room">
        <form onSubmit={handleAdd} className="flex flex-col gap-3">
          <Input label="Hostel Wing / Block" placeholder="Enter hostel wing or block (e.g., Emerald Bhavan)" required value={hostelBlock} onChange={(e) => setHostelBlock(e.target.value)} />
          <Input label="Room No" placeholder="Enter room number (e.g., EB-305)" required value={roomNo} onChange={(e) => setRoomNo(e.target.value)} />
          <Input label="Room Type" placeholder="Enter room type (e.g., 4-Bed Shared)" required value={roomType} onChange={(e) => setRoomType(e.target.value)} />
          <Input label="Bed Capacity" type="number" placeholder="Enter bed capacity (e.g., 4)" required value={capacity} onChange={(e) => setCapacity(e.target.value)} />
          <Input label="Monthly Fee (₹)" type="number" placeholder="Enter monthly fee in INR" required value={fee} onChange={(e) => setFee(e.target.value)} />
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? "Saving..." : "Save Hostel Room"}
          </Button>
        </form>
      </Modal>
    </AppShell>
  );
}
