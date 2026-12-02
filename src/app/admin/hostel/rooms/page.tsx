"use client";

import React from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, Input, StatusBadge } from "@/components/ui/primitives";
import { Modal, useToast } from "@/components/ui/overlays";
import { getLiveHostelRoomsAction } from "@/app/actions/live-data.actions";
import {
  createHostelRoomAction,
  listP1OperationsDataAction,
  vacateHostelAllocationAction,
} from "@/app/actions/academics-finance.actions";
import { formatInr } from "@/lib/utils";
import type { HostelRoom } from "@/types/domain";

interface AdminHostelAllocation {
  id: string;
  bed_label: string;
  allocated_on: string;
  status: string;
  hostel_rooms:
    | { hostel_block: string; room_no: string; room_type?: string }
    | { hostel_block: string; room_no: string; room_type?: string }[]
    | null;
  students:
    | { full_name: string; admission_no: string }
    | { full_name: string; admission_no: string }[]
    | null;
}

export default function HostelRoomsPage() {
  const { showToast } = useToast();
  const [rows, setRows] = React.useState<HostelRoom[]>([]);
  const [allocations, setAllocations] = React.useState<AdminHostelAllocation[]>([]);
  const [open, setOpen] = React.useState(false);
  const [hostelBlock, setHostelBlock] = React.useState("");
  const [roomNo, setRoomNo] = React.useState("");
  const [roomType, setRoomType] = React.useState("");
  const [capacity, setCapacity] = React.useState("");
  const [fee, setFee] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [vacatingId, setVacatingId] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    const [data, ops] = await Promise.all([
      getLiveHostelRoomsAction(),
      listP1OperationsDataAction(),
    ]);
    setRows(data);
    if (ops.ok && ops.data) {
      setAllocations((ops.data.allocations ?? []) as AdminHostelAllocation[]);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    void Promise.all([getLiveHostelRoomsAction(), listP1OperationsDataAction()]).then(
      ([data, ops]) => {
        if (!active) return;
        setRows(data);
        if (ops.ok && ops.data) {
          setAllocations((ops.data.allocations ?? []) as AdminHostelAllocation[]);
        }
      },
    );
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

  const handleVacate = async (allocationId: string, studentName: string) => {
    setVacatingId(allocationId);
    const res = await vacateHostelAllocationAction(allocationId);
    setVacatingId(null);
    if (!res.ok) {
      showToast(res.error ?? "Unable to vacate bed allocation.", "warning");
      return;
    }
    showToast(`Vacated hostel bed for ${studentName}.`);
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
      <div className="flex flex-col gap-6">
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

        <Card className="p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-ink">Student Bed &amp; Room Allocations</h2>
              <p className="text-xs text-ink-secondary">
                Active residents automatically reflect in the Parent Portal under Hostel Info
              </p>
            </div>
            <span className="text-xs text-ink-muted">{allocations.length} records</span>
          </div>

          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Hostel bed allocations">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-subtle border-b border-line">
                  <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Student</th>
                  <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Wing / Block</th>
                  <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Room No</th>
                  <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Bed Label</th>
                  <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Check-in</th>
                  <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Status</th>
                  <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {allocations.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 px-4 text-sm text-ink-muted">
                      No hostel bed allocations yet. Use &quot;Allocate Bed / Room&quot; to assign a student.
                    </td>
                  </tr>
                ) : (
                  allocations.map((alloc) => {
                    const stu = Array.isArray(alloc.students) ? alloc.students[0] : alloc.students;
                    const rm = Array.isArray(alloc.hostel_rooms)
                      ? alloc.hostel_rooms[0]
                      : alloc.hostel_rooms;
                    const stuName = stu?.full_name ?? "Student";
                    return (
                      <tr key={alloc.id}>
                        <td className="py-3 px-4">
                          <div className="text-sm font-semibold text-ink">{stuName}</div>
                          <div className="text-xs text-ink-muted">{stu?.admission_no ?? "—"}</div>
                        </td>
                        <td className="py-3 px-4 text-sm text-ink-secondary">
                          {rm?.hostel_block ?? "Hostel"}
                        </td>
                        <td className="py-3 px-4 text-sm font-bold text-ink">{rm?.room_no ?? "—"}</td>
                        <td className="py-3 px-4 text-sm font-medium text-ink">{alloc.bed_label}</td>
                        <td className="py-3 px-4 text-sm text-ink-secondary">{alloc.allocated_on}</td>
                        <td className="py-3 px-4">
                          <StatusBadge tone={alloc.status === "Allocated" ? "success" : "neutral"}>
                            {alloc.status}
                          </StatusBadge>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {alloc.status === "Allocated" ? (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={vacatingId === alloc.id}
                              onClick={() => void handleVacate(alloc.id, stuName)}
                            >
                              {vacatingId === alloc.id ? "Vacating..." : "Vacate"}
                            </Button>
                          ) : (
                            <span className="text-xs text-ink-muted">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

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
