"use client";

import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, Input, StatusBadge } from "@/components/ui/primitives";
import { Modal, useToast } from "@/components/ui/overlays";
import {
  createConcessionAction,
  listPortalExtraDataAction,
} from "@/app/actions/academics-finance.actions";
import { getLiveStudentsAction } from "@/app/actions/live-data.actions";

interface ScholarshipRow {
  id: string;
  name: string;
  discount: string;
  beneficiaries: string;
  status: string;
}

export default function ScholarshipsPage() {
  const { showToast } = useToast();
  const [list, setList] = React.useState<ScholarshipRow[]>([]);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [discount, setDiscount] = React.useState("");

  const reload = React.useCallback(async () => {
    const res = await listPortalExtraDataAction();
    if (!res.ok || !res.data) return;
    setList(
      res.data.concessions.map((c) => {
        const stu = Array.isArray(c.students) ? c.students[0] : c.students;
        return {
          id: c.id,
          name: c.title,
          discount:
            c.concession_type === "percent"
              ? `${c.concession_value}% Tuition Waiver`
              : `₹${Number(c.concession_value).toLocaleString("en-IN")} Concession`,
          beneficiaries: stu ? `${stu.full_name} (${stu.admission_no})` : "Student",
          status: c.status,
        };
      }),
    );
  }, []);

  React.useEffect(() => {
    let active = true;
    void listPortalExtraDataAction().then((res) => {
      if (!active || !res.ok || !res.data) return;
      setList(
        res.data.concessions.map((c) => {
          const stu = Array.isArray(c.students) ? c.students[0] : c.students;
          return {
            id: c.id,
            name: c.title,
            discount:
              c.concession_type === "percent"
                ? `${c.concession_value}% Tuition Waiver`
                : `₹${Number(c.concession_value).toLocaleString("en-IN")} Concession`,
            beneficiaries: stu ? `${stu.full_name} (${stu.admission_no})` : "Student",
            status: c.status,
          };
        }),
      );
    });
    return () => {
      active = false;
    };
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const stu = await getLiveStudentsAction();
    if (!stu[0]) {
      showToast("No student available to assign concession.", "warning");
      return;
    }
    const r = await createConcessionAction({
      studentId: stu[0].id,
      title: name.trim(),
      concessionType: discount.includes("%") ? "percent" : "amount",
      concessionValue: parseInt(discount.replace(/\D/g, ""), 10) || 10,
    });
    if (!r.ok) {
      showToast(r.error ?? "Failed saving concession.", "warning");
      return;
    }
    setModalOpen(false);
    setName("");
    showToast("Scholarship scheme saved to Supabase.");
    await reload();
  };

  return (
    <AppShell
      role="admin"
      title="Discounts & Scholarships"
      subtitle="Manage merit scholarships, sibling waivers, and RTE concessions"
      actions={
        <Button variant="primary" onClick={() => setModalOpen(true)}>
          + New Scholarship Scheme
        </Button>
      }
    >
      <Card className="p-5 flex flex-col gap-4">
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scholarships table">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Scheme Name</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Waiver Value</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Students Enrolled</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {list.map((s) => (
                <tr key={s.id} className="hover:bg-subtle/60">
                  <td className="py-3.5 px-4 text-sm font-semibold text-ink">{s.name}</td>
                  <td className="py-3.5 px-4 text-sm text-brand font-medium">{s.discount}</td>
                  <td className="py-3.5 px-4 text-sm text-ink">{s.beneficiaries}</td>
                  <td className="py-3.5 px-4">
                    <StatusBadge tone="success">{s.status}</StatusBadge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Scholarship Scheme">
        <form onSubmit={handleAdd} className="flex flex-col gap-4">
          <Input label="Scheme Title" placeholder="Enter scholarship or concession name" value={name} onChange={(e) => setName(e.target.value)} required />
          <Input label="Waiver Rule" placeholder="Enter waiver (e.g., 15% Tuition Waiver or ₹5000)" value={discount} onChange={(e) => setDiscount(e.target.value)} required />
          <Button type="submit" variant="primary" className="w-full">
            Save Scholarship
          </Button>
        </form>
      </Modal>
    </AppShell>
  );
}

