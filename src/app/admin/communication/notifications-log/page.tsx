"use client";

import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Card, StatusBadge } from "@/components/ui/primitives";
import { listPortalExtraDataAction } from "@/app/actions/academics-finance.actions";

interface DeliveryRow {
  id: string;
  time: string;
  channel: string;
  recipient: string;
  template: string;
  status: string;
}

export default function NotificationsLogPage() {
  const [logs, setLogs] = React.useState<DeliveryRow[]>([]);

  React.useEffect(() => {
    let active = true;
    void listPortalExtraDataAction().then((res) => {
      if (!active || !res.ok || !res.data) return;
      setLogs(
        res.data.communicationLogs.map((l) => ({
          id: l.id,
          time: new Date(l.created_at).toLocaleString("en-IN"),
          channel: l.channel,
          recipient: l.recipient,
          template: l.subject,
          status: l.status,
        })),
      );
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <AppShell
      role="admin"
      title="SMS / Email / WhatsApp Dispatch Log"
      subtitle="Audit outbound transactional notifications across Meta WhatsApp, SMS, and SMTP gateways"
    >
      <Card className="p-5 flex flex-col gap-4">
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Notification gateway log">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Timestamp</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Channel</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Recipient</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Subject / Template</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="py-3.5 px-4 text-sm text-ink-secondary">{log.time}</td>
                  <td className="py-3.5 px-4">
                    <StatusBadge tone="primary">{log.channel}</StatusBadge>
                  </td>
                  <td className="py-3.5 px-4 text-sm font-medium text-ink">{log.recipient}</td>
                  <td className="py-3.5 px-4 text-sm text-ink-secondary">{log.template}</td>
                  <td className="py-3.5 px-4">
                    <StatusBadge tone={log.status === "Sent" ? "success" : "warning"}>
                      {log.status}
                    </StatusBadge>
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

