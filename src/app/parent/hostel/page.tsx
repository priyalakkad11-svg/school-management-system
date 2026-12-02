"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BedDouble,
  Building2,
  CalendarDays,
  CreditCard,
  DoorOpen,
  Mail,
  MessageSquare,
  Phone,
  ShieldCheck,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, Select, Skeleton, StatCard, StatusBadge } from "@/components/ui/primitives";
import { cn, formatInr } from "@/lib/utils";
import {
  ACTIVE_CHILD_CHANGE_EVENT,
  formatWardOptionLabel,
  pickActiveChildId,
  setStoredActiveChildId,
} from "@/lib/active-child";
import { getParentHostelDetailsAction } from "@/app/actions/academics-finance.actions";

interface RoomInfo {
  id: string;
  hostel_block: string;
  room_no: string;
  room_type: string;
  capacity: number;
  occupied: number;
  monthly_fee_inr: number;
}

interface AllocationRow {
  id: string;
  room_id: string;
  student_id: string;
  bed_label: string;
  allocated_on: string;
  status: string;
  hostel_rooms: RoomInfo | RoomInfo[] | null;
}

interface RoommateRow {
  id: string;
  room_id: string;
  student_id: string;
  bed_label: string;
  allocated_on: string;
  students:
    | {
        full_name: string;
        section_name: string | null;
        school_classes: { name: string } | { name: string }[] | null;
      }
    | {
        full_name: string;
        section_name: string | null;
        school_classes: { name: string } | { name: string }[] | null;
      }[]
    | null;
}

interface WardRow {
  id: string;
  full_name: string;
  admission_no: string;
  roll_no: string | null;
  section_name: string | null;
  fee_balance_inr: number;
  emergency_contact: string | null;
  school_classes: { name: string } | { name: string }[] | null;
}

interface WardenRow {
  id: string;
  full_name: string;
  department: string;
  designation: string;
  phone: string;
  email: string;
}

function unwrapRoom(raw: AllocationRow["hostel_rooms"]): RoomInfo | null {
  if (!raw) return null;
  return Array.isArray(raw) ? raw[0] ?? null : raw;
}

function formatDateLabel(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export default function ParentHostelPage() {
  const router = useRouter();
  const [loading, setLoading] = React.useState(true);
  const [wards, setWards] = React.useState<WardRow[]>([]);
  const [allocations, setAllocations] = React.useState<AllocationRow[]>([]);
  const [roommates, setRoommates] = React.useState<RoommateRow[]>([]);
  const [wardens, setWardens] = React.useState<WardenRow[]>([]);
  const [schoolContact, setSchoolContact] = React.useState({
    name: "School Campus",
    phone: "",
    email: "",
    address: "",
  });
  const [childId, setChildId] = React.useState("");

  React.useEffect(() => {
    let active = true;
    void getParentHostelDetailsAction().then((res) => {
      if (!active) return;
      if (res.ok && res.data) {
        const w = (res.data.wards ?? []) as WardRow[];
        setWards(w);
        setAllocations((res.data.allocations ?? []) as AllocationRow[]);
        setRoommates((res.data.roommates ?? []) as RoommateRow[]);
        setWardens((res.data.wardens ?? []) as WardenRow[]);
        setSchoolContact(res.data.schoolContact);
        const picked = pickActiveChildId(w.map((item) => item.id));
        if (picked) setChildId(picked);
      }
      setLoading(false);
    });

    const onChildChanged = (ev: Event) => {
      const nextId = (ev as CustomEvent<string>).detail;
      if (nextId) setChildId(nextId);
    };
    window.addEventListener(ACTIVE_CHILD_CHANGE_EVENT, onChildChanged);
    return () => {
      active = false;
      window.removeEventListener(ACTIVE_CHILD_CHANGE_EVENT, onChildChanged);
    };
  }, []);

  const handleChildChange = (nextId: string) => {
    setChildId(nextId);
    setStoredActiveChildId(nextId);
    router.refresh();
  };

  const childOptions = wards.map((w) => ({
    label: formatWardOptionLabel(w),
    value: w.id,
  }));

  const activeWard = wards.find((w) => w.id === childId) ?? wards[0] ?? null;
  const wardAllocations = activeWard
    ? allocations.filter((a) => a.student_id === activeWard.id)
    : [];
  const activeAlloc = wardAllocations.find((a) => a.status === "Allocated") ?? null;
  const activeRoom = activeAlloc ? unwrapRoom(activeAlloc.hostel_rooms) : null;
  const pastAllocations = wardAllocations.filter((a) => a.id !== activeAlloc?.id);

  const coResidents = activeAlloc
    ? roommates.filter((r) => r.room_id === activeAlloc.room_id)
    : [];

  const openBeds = activeRoom ? Math.max(0, activeRoom.capacity - activeRoom.occupied) : 0;
  const wardClassObj = activeWard
    ? Array.isArray(activeWard.school_classes)
      ? activeWard.school_classes[0]
      : activeWard.school_classes
    : null;
  const wardClassLabel = activeWard
    ? `${wardClassObj?.name ?? "Class"}–${activeWard.section_name || "A"}`
    : "—";

  return (
    <AppShell
      role="parent"
      title="Hostel Room & Bed Details"
      subtitle="View your ward's hostel wing, room number, bed label, monthly hostel fee, roommates, and warden contact"
    >
      {loading ? (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <Card key={i} className="p-5 flex flex-col gap-3">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-7 w-28" />
                <Skeleton className="h-3 w-32" />
              </Card>
            ))}
          </div>
          <Card className="p-6 flex flex-col gap-4">
            <Skeleton className="h-6 w-56" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-20 rounded-lg" />
              ))}
            </div>
          </Card>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="w-full sm:w-80">
              <Select
                label="Child"
                value={childId}
                onChange={(e) => handleChildChange(e.target.value)}
                options={childOptions.length ? childOptions : [{ label: "No linked wards", value: "" }]}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/parent/children">
                <Button variant="outline" size="sm">
                  Switch Child
                </Button>
              </Link>
              <Link href="/parent/fees">
                <Button variant="primary" size="sm">
                  View Fee Ledger
                </Button>
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              title="Room & Wing"
              value={activeRoom ? activeRoom.room_no : "Day Scholar"}
              delta={activeRoom ? activeRoom.hostel_block : "No active hostel room"}
              deltaTone={activeRoom ? "primary" : "neutral"}
              icon={<Building2 className="w-4 h-4" aria-hidden="true" />}
            />
            <StatCard
              title="Allocated Bed"
              value={activeAlloc ? activeAlloc.bed_label : "Not Assigned"}
              delta={
                activeAlloc
                  ? `Check-in: ${formatDateLabel(activeAlloc.allocated_on)}`
                  : "Campus transport / day scholar"
              }
              deltaTone={activeAlloc ? "success" : "neutral"}
              icon={<BedDouble className="w-4 h-4" aria-hidden="true" />}
            />
            <StatCard
              title="Room Type & Occupancy"
              value={activeRoom ? activeRoom.room_type : "—"}
              delta={
                activeRoom
                  ? `${activeRoom.occupied} / ${activeRoom.capacity} beds occupied (${openBeds} open)`
                  : "Applies to hostel residents"
              }
              deltaTone="info"
              icon={<Users className="w-4 h-4" aria-hidden="true" />}
            />
            <StatCard
              title="Monthly Hostel Fee"
              value={activeRoom ? formatInr(Number(activeRoom.monthly_fee_inr)) : "₹0"}
              delta={
                activeWard && Number(activeWard.fee_balance_inr ?? 0) > 0
                  ? `Total due: ${formatInr(Number(activeWard.fee_balance_inr))}`
                  : "Ward account up to date"
              }
              deltaTone={
                activeWard && Number(activeWard.fee_balance_inr ?? 0) > 0 ? "warning" : "success"
              }
              icon={<CreditCard className="w-4 h-4" aria-hidden="true" />}
            />
          </div>

          {!activeAlloc || !activeRoom ? (
            <Card className="p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-4">
                <span className="w-12 h-12 rounded-xl bg-subtle text-ink-secondary inline-flex items-center justify-center shrink-0">
                  <DoorOpen className="w-6 h-6" aria-hidden="true" />
                </span>
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-ink">
                      {activeWard?.full_name ?? "Selected Ward"} — Day Scholar Status
                    </h2>
                    <StatusBadge tone="neutral">No Active Hostel Bed</StatusBadge>
                  </div>
                  <p className="text-sm text-ink-secondary max-w-2xl">
                    Currently there is no active hostel room or bed assigned to{" "}
                    <span className="font-semibold text-ink">{activeWard?.full_name ?? "this student"}</span>{" "}
                    ({wardClassLabel}). Once the Hostel Warden or School Admin allocates a room and bed,
                    complete residential details will appear here automatically.
                  </p>
                </div>
              </div>
              <Link href="/parent/messages" className="shrink-0">
                <Button variant="outline" size="sm">
                  Message School Office
                </Button>
              </Link>
            </Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <Card className="p-6 lg:col-span-2 flex flex-col justify-between gap-5 border-2 border-brand/30">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-semibold text-brand uppercase tracking-wide">
                      Active Residential Allocation
                    </span>
                    <h2 className="text-lg font-bold text-ink">
                      {activeWard?.full_name} — {activeRoom.hostel_block}
                    </h2>
                    <p className="text-xs text-ink-secondary">
                      {wardClassLabel} • Roll #{activeWard?.roll_no || "—"} • {activeWard?.admission_no}
                    </p>
                  </div>
                  <StatusBadge tone="success">Allocated</StatusBadge>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {[
                    { label: "Hostel Wing / Block", value: activeRoom.hostel_block },
                    { label: "Room Number", value: activeRoom.room_no },
                    { label: "Bed Number / Label", value: activeAlloc.bed_label },
                    { label: "Room Category", value: activeRoom.room_type },
                    { label: "Check-in Date", value: formatDateLabel(activeAlloc.allocated_on) },
                    {
                      label: "Monthly Hostel Fee",
                      value: `${formatInr(Number(activeRoom.monthly_fee_inr))} / mo`,
                    },
                  ].map((field) => (
                    <div
                      key={field.label}
                      className="rounded-lg border border-line bg-subtle/50 p-3 flex flex-col gap-1"
                    >
                      <span className="text-[11px] font-medium text-ink-muted">{field.label}</span>
                      <span className="text-sm font-bold text-ink">{field.value}</span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-line">
                  <div className="flex items-center gap-2 text-xs text-ink-secondary">
                    <CalendarDays className="w-4 h-4 text-ink-muted" aria-hidden="true" />
                    <span>
                      Occupancy: {activeRoom.occupied} of {activeRoom.capacity} beds filled ({openBeds}{" "}
                      open)
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href="/parent/leave">
                      <Button variant="outline" size="sm">
                        Apply Hostel Leave
                      </Button>
                    </Link>
                    <Link href="/parent/fees">
                      <Button variant="primary" size="sm">
                        Pay / View Fees
                      </Button>
                    </Link>
                  </div>
                </div>
              </Card>

              <Card className="p-6 flex flex-col justify-between gap-4">
                <div className="flex flex-col gap-3">
                  <div className="flex items-center gap-2">
                    <span className="w-9 h-9 rounded-lg bg-brand-soft text-brand inline-flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <div>
                      <h2 className="text-base font-bold text-ink">Warden &amp; Hostel Desk</h2>
                      <p className="text-xs text-ink-secondary">Direct support for residential wards</p>
                    </div>
                  </div>

                  {wardens.length > 0 ? (
                    <div className="flex flex-col gap-3 pt-1">
                      {wardens.map((w) => (
                        <div
                          key={w.id}
                          className="rounded-lg border border-line bg-subtle/40 p-3 flex flex-col gap-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-ink">{w.full_name}</span>
                            <StatusBadge tone="info">{w.designation || "Warden"}</StatusBadge>
                          </div>
                          <span className="text-xs text-ink-muted">{w.department}</span>
                          {w.phone ? (
                            <span className="text-xs text-ink-secondary inline-flex items-center gap-1.5">
                              <Phone className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
                              {w.phone}
                            </span>
                          ) : null}
                          {w.email ? (
                            <span className="text-xs text-ink-secondary inline-flex items-center gap-1.5 truncate">
                              <Mail className="w-3.5 h-3.5 text-ink-muted shrink-0" aria-hidden="true" />
                              {w.email}
                            </span>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-lg border border-line bg-subtle/40 p-3.5 flex flex-col gap-1.5">
                      <span className="text-sm font-semibold text-ink">
                        {schoolContact.name} Hostel Office
                      </span>
                      {schoolContact.phone ? (
                        <span className="text-xs text-ink-secondary inline-flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
                          {schoolContact.phone}
                        </span>
                      ) : null}
                      {schoolContact.email ? (
                        <span className="text-xs text-ink-secondary inline-flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
                          {schoolContact.email}
                        </span>
                      ) : null}
                      {activeWard?.emergency_contact ? (
                        <span className="text-xs text-ink-muted pt-1">
                          Guardian Emergency Contact: {activeWard.emergency_contact}
                        </span>
                      ) : null}
                    </div>
                  )}
                </div>

                <Link href="/parent/messages">
                  <Button variant="secondary" size="sm" className="w-full">
                    <MessageSquare className="w-4 h-4" aria-hidden="true" />
                    Message Hostel / School Staff
                  </Button>
                </Link>
              </Card>
            </div>
          )}

          {activeAlloc && activeRoom ? (
            <Card className="p-5 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-ink">
                    Room {activeRoom.room_no} Occupants &amp; Bed Layout
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    Students currently sharing Room {activeRoom.room_no} ({activeRoom.hostel_block})
                  </p>
                </div>
                <StatusBadge tone="info">
                  {coResidents.length} / {activeRoom.capacity} Beds Allocated
                </StatusBadge>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {coResidents.map((res) => {
                  const isCurrentWard = res.student_id === activeWard?.id;
                  const stu = Array.isArray(res.students) ? res.students[0] : res.students;
                  const stuCls = stu
                    ? Array.isArray(stu.school_classes)
                      ? stu.school_classes[0]
                      : stu.school_classes
                    : null;
                  return (
                    <div
                      key={res.id}
                      className={cn(
                        "rounded-lg border p-3.5 flex flex-col gap-1.5",
                        isCurrentWard
                          ? "border-brand bg-brand-soft/40"
                          : "border-line bg-subtle/40",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-ink">{res.bed_label}</span>
                        {isCurrentWard ? (
                          <StatusBadge tone="primary">Your Ward</StatusBadge>
                        ) : (
                          <StatusBadge tone="neutral">Occupied</StatusBadge>
                        )}
                      </div>
                      <span className="text-sm font-semibold text-ink truncate">
                        {stu?.full_name ?? "Resident Student"}
                      </span>
                      <span className="text-xs text-ink-secondary">
                        {stuCls?.name ? `${stuCls.name}–${stu?.section_name || "A"}` : "Hostel Resident"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </Card>
          ) : null}

          {pastAllocations.length > 0 ? (
            <Card className="p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-ink">
                  Previous Hostel History — {activeWard?.full_name}
                </h2>
                <span className="text-xs text-ink-muted">{pastAllocations.length} entries</span>
              </div>
              <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Previous hostel allocations">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-subtle border-b border-line">
                      <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Hostel Wing</th>
                      <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Room No</th>
                      <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Bed Label</th>
                      <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Room Type</th>
                      <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Check-in</th>
                      <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {pastAllocations.map((row) => {
                      const rm = unwrapRoom(row.hostel_rooms);
                      return (
                        <tr key={row.id}>
                          <td className="py-3 px-4 text-sm text-ink">{rm?.hostel_block ?? "Hostel"}</td>
                          <td className="py-3 px-4 text-sm font-semibold text-ink">{rm?.room_no ?? "—"}</td>
                          <td className="py-3 px-4 text-sm text-ink-secondary">{row.bed_label}</td>
                          <td className="py-3 px-4 text-sm text-ink-secondary">{rm?.room_type ?? "—"}</td>
                          <td className="py-3 px-4 text-sm text-ink-secondary">
                            {formatDateLabel(row.allocated_on)}
                          </td>
                          <td className="py-3 px-4">
                            <StatusBadge tone="neutral">{row.status}</StatusBadge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : null}
        </div>
      )}
    </AppShell>
  );
}
