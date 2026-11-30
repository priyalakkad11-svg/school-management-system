"use client";

import React from "react";
import { Plus, Send } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Avatar, Button, Card, Input, StatusBadge, Textarea } from "@/components/ui/primitives";
import { Modal, useToast } from "@/components/ui/overlays";
import { sendPortalMessageAction } from "@/app/actions/academics-finance.actions";
import type { PortalRole } from "@/lib/routes";
import type { MessageThread } from "@/types/domain";
import { cn } from "@/lib/utils";

export function InboxView({
  role,
  title,
  subtitle,
  initialThreads,
}: {
  role: PortalRole;
  title: string;
  subtitle?: string;
  initialThreads: MessageThread[];
}) {
  const { showToast } = useToast();
  const [threads, setThreads] = React.useState(initialThreads);
  const [selectedId, setSelectedId] = React.useState(initialThreads[0]?.id ?? "");
  const [replyText, setReplyText] = React.useState("");
  const [sending, setSending] = React.useState(false);

  const [composeOpen, setComposeOpen] = React.useState(false);
  const [recipient, setRecipient] = React.useState("Mrs. Kavita Nair");
  const [subject, setSubject] = React.useState("Academic Follow-up");
  const [composeBody, setComposeBody] = React.useState("");

  const activeThread = threads.find((t) => t.id === selectedId) ?? threads[0];

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = replyText.trim();
    if (!clean || !activeThread) return;
    setSending(true);
    const res = await sendPortalMessageAction({
      recipientName: activeThread.participant,
      subject: activeThread.roleLabel,
      body: clean,
    });
    setSending(false);
    if (!res.ok || !res.data) {
      showToast(res.error ?? "Unable to send message.", "warning");
      return;
    }
    const { senderName, timeLabel } = res.data;
    setThreads((prev) =>
      prev.map((t) =>
        t.id === activeThread.id
          ? {
              ...t,
              preview: clean,
              time: timeLabel,
              unread: false,
              messages: [...t.messages, { sender: senderName, text: clean, time: timeLabel, self: true }],
            }
          : t,
      ),
    );
    setReplyText("");
    showToast(`Reply saved & sent to ${activeThread.participant}.`);
  };

  const handleCompose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipient.trim() || !composeBody.trim()) {
      showToast("Recipient and message body are required.", "warning");
      return;
    }
    setSending(true);
    const res = await sendPortalMessageAction({
      recipientName: recipient,
      subject,
      body: composeBody,
    });
    setSending(false);
    if (!res.ok || !res.data) {
      showToast(res.error ?? "Unable to send message.", "warning");
      return;
    }
    const newThread: MessageThread = {
      id: res.data.id,
      participant: recipient.trim(),
      roleLabel: subject.trim() || "Direct Message",
      preview: composeBody.trim().slice(0, 64),
      time: res.data.timeLabel,
      unread: false,
      messages: [
        {
          sender: res.data.senderName,
          text: composeBody.trim(),
          time: res.data.timeLabel,
          self: true,
        },
      ],
    };
    setThreads((prev) => [newThread, ...prev]);
    setSelectedId(newThread.id);
    setComposeBody("");
    setComposeOpen(false);
    showToast(`Message sent to ${recipient.trim()} and saved in Supabase.`);
  };

  return (
    <AppShell
      role={role}
      title={title}
      subtitle={subtitle}
      actions={
        <Button variant="primary" onClick={() => setComposeOpen(true)}>
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>New Message</span>
        </Button>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="p-4 flex flex-col gap-2">
          <h2 className="text-sm font-bold text-ink px-2 pb-2 border-b border-line">
            Active Threads ({threads.length})
          </h2>
          <div className="flex flex-col gap-1.5">
            {threads.map((t) => {
              const isSelected = t.id === activeThread?.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  className={cn(
                    "w-full text-left p-3 rounded-md flex items-start gap-3 transition-colors cursor-pointer",
                    isSelected ? "bg-brand-soft" : "hover:bg-subtle",
                  )}
                >
                  <Avatar initials={t.participant.slice(0, 2).toUpperCase()} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-ink truncate">
                        {t.participant}
                      </span>
                      <span className="text-[11px] text-ink-muted shrink-0">{t.time}</span>
                    </div>
                    <div className="text-xs text-brand font-medium">{t.roleLabel}</div>
                    <p className="text-xs text-ink-secondary truncate pt-0.5">{t.preview}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </Card>

        <Card className="lg:col-span-2 p-5 flex flex-col justify-between gap-4 min-h-[420px]">
          {activeThread ? (
            <>
              <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
                <div className="flex items-center gap-3">
                  <Avatar initials={activeThread.participant.slice(0, 2).toUpperCase()} />
                  <div>
                    <h2 className="text-base font-bold text-ink">{activeThread.participant}</h2>
                    <p className="text-xs text-ink-secondary">{activeThread.roleLabel}</p>
                  </div>
                </div>
                <StatusBadge tone={activeThread.unread ? "primary" : "success"}>
                  {activeThread.unread ? "Unread" : "Active Thread"}
                </StatusBadge>
              </div>

              <div className="flex-1 flex flex-col gap-3 py-2 overflow-y-auto">
                {activeThread.messages.map((m, idx) => {
                  const mine = m.self;
                  return (
                    <div
                      key={`${activeThread.id}-${idx}`}
                      className={cn(
                        "max-w-[85%] rounded-lg px-4 py-3 text-sm",
                        mine
                          ? "self-end bg-brand text-ink-on-dark"
                          : "self-start bg-subtle text-ink",
                      )}
                    >
                      <div className="text-[11px] opacity-80 pb-1">
                        {m.sender} • {m.time}
                      </div>
                      <p>{m.text}</p>
                    </div>
                  );
                })}
              </div>

              <form onSubmit={handleSend} className="pt-3 border-t border-line flex items-center gap-2">
                <label htmlFor="inbox-reply" className="sr-only">
                  Write a reply
                </label>
                <input
                  id="inbox-reply"
                  type="text"
                  placeholder="Write a message..."
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  className="min-h-11 flex-1 rounded-md bg-subtle border border-line px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:outline-2 focus:outline-offset-0 focus:outline-line-focus"
                />
                <Button type="submit" variant="primary" disabled={sending}>
                  <Send className="w-4 h-4" aria-hidden="true" />
                  <span>{sending ? "Sending..." : "Send"}</span>
                </Button>
              </form>
            </>
          ) : (
            <div className="m-auto text-sm text-ink-muted text-center">
              No messages yet. Click <strong>New Message</strong> to start a conversation.
            </div>
          )}
        </Card>
      </div>

      <Modal open={composeOpen} onClose={() => setComposeOpen(false)} title="Compose New Message">
        <form onSubmit={handleCompose} className="flex flex-col gap-3">
          <Input
            label="Recipient"
            placeholder="e.g., Principal Office or Mrs. Kavita Nair"
            required
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
          />
          <Input
            label="Subject"
            placeholder="e.g., Doubt Session / Fee Clarification"
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
          <Textarea
            label="Message"
            rows={4}
            required
            value={composeBody}
            onChange={(e) => setComposeBody(e.target.value)}
          />
          <Button type="submit" variant="primary" disabled={sending}>
            {sending ? "Sending..." : "Send Message"}
          </Button>
        </form>
      </Modal>
    </AppShell>
  );
}
