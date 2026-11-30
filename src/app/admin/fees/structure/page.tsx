"use client";

import React from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, Input, StatusBadge } from "@/components/ui/primitives";
import { Modal, useToast } from "@/components/ui/overlays";
import {
  createFeeHeadAndStructureAction,
  listFeesDataAction,
} from "@/app/actions/academics-finance.actions";
import { formatInr } from "@/lib/utils";

interface FeeHeadRow {
  id: string;
  name: string;
  freq: string;
  amount: number;
  optional: boolean;
}

export default function FeeStructureSetupPage() {
  const { showToast } = useToast();
  const [heads, setHeads] = React.useState<FeeHeadRow[]>([]);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [amount, setAmount] = React.useState("4500");

  const reload = React.useCallback(async () => {
    const res = await listFeesDataAction();
    if (!res.ok || !res.data) return;
    setHeads(
      res.data.structures.map((st) => {
        const headObj = Array.isArray(st.fee_heads) ? st.fee_heads[0] : st.fee_heads;
        const clsObj = Array.isArray(st.school_classes) ? st.school_classes[0] : st.school_classes;
        return {
          id: st.id,
          name: `${headObj?.name ?? "Fee Head"} (${clsObj?.name ?? "All"})`,
          freq: st.due_date,
          amount: Number(st.amount_inr),
          optional: false,
        };
      }),
    );
  }, []);

  React.useEffect(() => {
    let active = true;
    void listFeesDataAction().then((res) => {
      if (!active || !res.ok || !res.data) return;
      setHeads(
        res.data.structures.map((st) => {
          const headObj = Array.isArray(st.fee_heads) ? st.fee_heads[0] : st.fee_heads;
          const clsObj = Array.isArray(st.school_classes) ? st.school_classes[0] : st.school_classes;
          return {
            id: st.id,
            name: `${headObj?.name ?? "Fee Head"} (${clsObj?.name ?? "All"})`,
            freq: st.due_date,
            amount: Number(st.amount_inr),
            optional: false,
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
    const res = await createFeeHeadAndStructureAction({
      headName: name.trim(),
      headCode: `FH${Math.floor(10 + Math.random() * 89)}`,
      amountInr: Number(amount) || 0,
      dueDate: "2026-12-31",
    });
    if (!res.ok) {
      showToast(res.error ?? "Unable to add fee head.", "warning");
      return;
    }
    setModalOpen(false);
    setName("");
    showToast("Fee head saved to AY 2026–27 catalog.");
    await reload();
  };

  return (
    <AppShell
      role="admin"
      title="Fee Structure & Installment Setup"
      subtitle="Configure tuition slabs, laboratory charges, transport fees, and due schedules"
      actions={
        <div className="flex flex-wrap gap-2.5">
          <Link href="/admin/fees/collect">
            <Button variant="outline">Collect Fee</Button>
          </Link>
          <Button variant="primary" onClick={() => setModalOpen(true)}>
            + Add Fee Head
          </Button>
        </div>
      }
    >
      <Card className="p-5 flex flex-col gap-4">
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Fee heads catalog">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Fee Head</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Frequency</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Amount</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Type</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {heads.map((h) => (
                <tr key={h.id} className="hover:bg-subtle/60">
                  <td className="py-3.5 px-4 text-sm font-semibold text-ink">{h.name}</td>
                  <td className="py-3.5 px-4 text-sm text-ink-secondary">{h.freq}</td>
                  <td className="py-3.5 px-4 text-sm font-bold text-ink">{formatInr(h.amount)}</td>
                  <td className="py-3.5 px-4">
                    <StatusBadge tone={h.optional ? "info" : "success"}>
                      {h.optional ? "Optional" : "Mandatory"}
                    </StatusBadge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Fee Head">
        <form onSubmit={handleAdd} className="flex flex-col gap-4">
          <Input label="Fee Head Title" value={name} onChange={(e) => setName(e.target.value)} />
          <Input label="Amount (INR)" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <Button type="submit" variant="primary" className="w-full">
            Save Fee Head
          </Button>
        </form>
      </Modal>
    </AppShell>
  );
}

