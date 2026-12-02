"use client";

import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, Input, StatusBadge } from "@/components/ui/primitives";
import { Modal, useToast } from "@/components/ui/overlays";
import {
  createTransportVehicleAction,
  listP1OperationsDataAction,
} from "@/app/actions/academics-finance.actions";

interface VehicleRow {
  id: string;
  vehicle_no: string;
  driver_name: string;
  driver_phone: string;
  capacity: number;
  status: string;
}

export default function VehiclesDriversPage() {
  const { showToast } = useToast();
  const [vehicles, setVehicles] = React.useState<VehicleRow[]>([]);
  const [open, setOpen] = React.useState(false);
  const [vehicleNo, setVehicleNo] = React.useState("");
  const [driverName, setDriverName] = React.useState("");
  const [driverPhone, setDriverPhone] = React.useState("");
  const [capacity, setCapacity] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const load = React.useCallback(async () => {
    const res = await listP1OperationsDataAction();
    if (res.ok && res.data) {
      setVehicles(res.data.vehicles as VehicleRow[]);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    void listP1OperationsDataAction().then((res) => {
      if (active && res.ok && res.data) {
        setVehicles(res.data.vehicles as VehicleRow[]);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehicleNo.trim() || !driverName.trim()) return;
    setSaving(true);
    const res = await createTransportVehicleAction({
      vehicleNo,
      driverName,
      driverPhone,
      capacity: Number(capacity) || 40,
    });
    setSaving(false);
    if (!res.ok) {
      showToast(res.error ?? "Unable to register vehicle.", "warning");
      return;
    }
    showToast(`Registered fleet vehicle ${vehicleNo.toUpperCase()} (${driverName}).`);
    setOpen(false);
    await load();
  };

  return (
    <AppShell
      role="admin"
      title="Fleet Vehicles & Licensed Drivers"
      subtitle="RTO fitness certificates, GPS tracker IDs, and driver contact logs"
      actions={
        <Button variant="primary" onClick={() => setOpen(true)}>
          + Add Fleet Vehicle
        </Button>
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {vehicles.map((v) => (
          <Card key={v.id} className="p-6 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-brand">School Bus Fleet</span>
              <StatusBadge tone={v.status === "Active" ? "success" : "warning"}>{v.status}</StatusBadge>
            </div>
            <h2 className="text-base font-bold text-ink">{v.vehicle_no}</h2>
            <div className="pt-2 border-t border-line text-xs text-ink-secondary flex flex-col gap-1">
              <div>Driver: {v.driver_name}</div>
              <div>Contact: {v.driver_phone}</div>
              <div>Seating Capacity: {v.capacity} seats</div>
            </div>
          </Card>
        ))}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Add Fleet Vehicle & Driver">
        <form onSubmit={handleAdd} className="flex flex-col gap-3">
          <Input label="Registration / Bus No" placeholder="Enter vehicle registration no (e.g., MH-12-TR-8840)" required value={vehicleNo} onChange={(e) => setVehicleNo(e.target.value)} />
          <Input label="Driver Full Name" placeholder="Enter driver full name" required value={driverName} onChange={(e) => setDriverName(e.target.value)} />
          <Input label="Driver Phone" placeholder="Enter driver contact number" required value={driverPhone} onChange={(e) => setDriverPhone(e.target.value)} />
          <Input label="Seat Capacity" type="number" placeholder="Enter seating capacity (e.g., 40)" required value={capacity} onChange={(e) => setCapacity(e.target.value)} />
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? "Saving..." : "Register Vehicle"}
          </Button>
        </form>
      </Modal>
    </AppShell>
  );
}
