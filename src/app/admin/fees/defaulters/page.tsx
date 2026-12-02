"use client";

import React from "react";
import { DataTablePage } from "@/components/templates/DataTablePage";
import { useToast } from "@/components/ui/overlays";
import { getLiveFeeTransactionsAction } from "@/app/actions/live-data.actions";
import { sendFeeDefaulterRemindersAction } from "@/app/actions/partb-billing-payroll.actions";
import { formatInr } from "@/lib/utils";
import type { FeeTransaction } from "@/types/domain";

export default function FeeDefaultersPage() {
  const { showToast } = useToast();
  const [rows, setRows] = React.useState<FeeTransaction[]>([]);

  const reload = React.useCallback(async () => {
    const data = await getLiveFeeTransactionsAction();
    setRows(data.filter((f) => f.status !== "Paid"));
  }, []);

  React.useEffect(() => {
    let active = true;
    void getLiveFeeTransactionsAction().then((data) => {
      if (active) setRows(data.filter((f) => f.status !== "Paid"));
    });
    return () => {
      active = false;
    };
  }, []);

  const handleBulkReminder = async (studentIds: string[]) => {
    const res = await sendFeeDefaulterRemindersAction({ studentIds });
    if (!res.ok || !res.data) {
      showToast(res.error ?? "Unable to send fee reminders.", "warning");
      return;
    }
    showToast(
      `Queued ${res.data.sentCount} guardian SMS/Email & portal reminder(s).`,
      "success",
    );
    await reload();
  };

  return (
    <DataTablePage<FeeTransaction>
      role="admin"
      title="Pending Dues & Defaulters List"
      subtitle="Send real SMS/Email & portal payment reminders to families with pending fee balances"
      rows={rows}
      searchPlaceholder="Search student, invoice ID..."
      enableBulkSelect
      bulkActionLabel="Send Payment Reminder SMS"
      onBulkAction={(ids) => {
        void handleBulkReminder(ids);
      }}
      secondaryActions={[
        { label: "Fee Structure & Demands", href: "/admin/fees/structure", variant: "outline" },
      ]}
      primaryAction={{ label: "Collect Counter Payment", href: "/admin/fees/collect" }}
      columns={[
        { id: "receipt", header: "Invoice Ref", accessor: (r) => r.receiptNo },
        { id: "student", header: "Student Name", accessor: (r) => r.studentName },
        { id: "cls", header: "Class", accessor: (r) => r.className },
        { id: "head", header: "Fee Head", accessor: (r) => r.feeHead },
        { id: "amt", header: "Amount Due", accessor: (r) => formatInr(r.amount) },
        {
          id: "status",
          header: "Status",
          accessor: (r) => r.status,
          badgeTone: (r) => (r.status === "Overdue" ? "danger" : "warning"),
        },
      ]}
    />
  );
}
