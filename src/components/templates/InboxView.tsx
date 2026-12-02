"use client";

import React from "react";
import { Check, Pencil, Plus, Send, Trash2, X } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Avatar, Button, Card, Input, StatusBadge, Textarea } from "@/components/ui/primitives";
import { ConfirmDialog, Modal, useToast } from "@/components/ui/overlays";
import {
  deletePortalMessageAction,
  sendPortalMessageAction,
  updatePortalMessageAction,
} from "@/app/actions/academics-finance.actions";
import type { PortalRole } from "@/lib/routes";
import type { MessageThread } from "@/types/domain";
import { cn } from "@/lib/utils";

type ThreadMessage = MessageThread["messages"][number];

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

  const [editingMsgId, setEditingMsgId] = React.useState<string | null>(null);
  const [editDraft, setEditDraft] = React.useState("");
  const [savingEdit, setSavingEdit] = React.useState(false);

  const [deleteTarget, setDeleteTarget] = React.useState<{
    threadId: string;
    msg: ThreadMessage;
  } | null>(null);
  const [deletingMsgId, setDeletingMsgId] = React.useState<string | null>(null);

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
    const { id, senderName, timeLabel } = res.data;
    setThreads((prev) =>
      prev.map((t) =>
        t.id === activeThread.id
          ? {
              ...t,
              preview: clean.slice(0, 64),
              time: timeLabel,
              unread: false,
              messages: [...t.messages, { id, sender: senderName, text: clean, time: timeLabel, self: true }],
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
          id: res.data.id,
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

  const startEdit = (msg: ThreadMessage) => {
    if (!msg.id) return;
    setEditingMsgId(msg.id);
    setEditDraft(msg.text);
  };

  const cancelEdit = () => {
    setEditingMsgId(null);
    setEditDraft("");
  };

  const handleSaveEdit = async (threadId: string, msgId: string) => {
    const clean = editDraft.trim();
    if (!clean) {
      showToast("Message cannot be empty.", "warning");
      return;
    }
    setSavingEdit(true);
    const res = await updatePortalMessageAction({ id: msgId, body: clean });
    setSavingEdit(false);
    if (!res.ok) {
      showToast(res.error ?? "Unable to update message.", "warning");
      return;
    }

    setThreads((prev) =>
      prev.map((t) => {
        if (t.id !== threadId) return t;
        const nextMessages = t.messages.map((m) => (m.id === msgId ? { ...m, text: clean } : m));
        const last = nextMessages[nextMessages.length - 1];
        return {
          ...t,
          preview: (last?.text ?? "").slice(0, 64),
          messages: nextMessages,
        };
      }),
    );
    setEditingMsgId(null);
    setEditDraft("");
    showToast("Message updated.", "success");
  };

  const handleDeleteMessage = async (threadId: string, msg: ThreadMessage) => {
    if (!msg.id) return;
    setDeletingMsgId(msg.id);
    const res = await deletePortalMessageAction(msg.id);
    setDeletingMsgId(null);
    if (!res.ok) {
      showToast(res.error ?? "Unable to delete message.", "warning");
      return;
    }

    setThreads((prev) => {
      const updated = prev
        .map((t) => {
          if (t.id !== threadId) return t;
          const nextMessages = t.messages.filter((m) => m.id !== msg.id);
          const last = nextMessages[nextMessages.length - 1];
          return {
            ...t,
            preview: (last?.text ?? "").slice(0, 64),
            time: last?.time ?? t.time,
            messages: nextMessages,
          };
        })
        .filter((t) => t.messages.length > 0);
      if (selectedId === threadId && !updated.some((t) => t.id === threadId)) {
        setSelectedId(updated[0]?.id ?? "");
      }
      return updated;
    });

    if (editingMsgId === msg.id) {
      cancelEdit();
    }
    showToast("Message deleted.", "success");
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
                  onClick={() => {
                    setSelectedId(t.id);
                    cancelEdit();
                  }}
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
                  const canManage = Boolean(mine && m.id);
                  const isEditing = Boolean(m.id && editingMsgId === m.id);
                  const isDeleting = Boolean(m.id && deletingMsgId === m.id);

                  return (
                    <div
                      key={m.id ?? `${activeThread.id}-${idx}`}
                      className={cn(
                        "max-w-[85%] rounded-lg px-4 py-3 text-sm",
                        mine
                          ? "self-end bg-brand text-ink-on-dark"
                          : "self-start bg-subtle text-ink",
                      )}
                    >
                      <div className="flex items-center justify-between gap-4 pb-1">
                        <span className="text-[11px] opacity-80">
                          {m.sender} • {m.time}
                        </span>
                        {canManage && !isEditing ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => startEdit(m)}
                              aria-label={`Edit message: ${m.text}`}
                              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium opacity-90 hover:opacity-100 hover:bg-surface/15 cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setDeleteTarget({ threadId: activeThread.id, msg: m })}
                              aria-label={`Delete message: ${m.text}`}
                              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium opacity-90 hover:opacity-100 hover:bg-surface/15 cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                              <span>{isDeleting ? "Deleting..." : "Delete"}</span>
                            </button>
                          </div>
                        ) : null}
                      </div>

                      {isEditing && m.id ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void handleSaveEdit(activeThread.id, m.id as string);
                          }}
                          className="flex flex-col gap-2 pt-1 min-w-[220px]"
                        >
                          <label htmlFor={`edit-msg-${m.id}`} className="sr-only">
                            Edit message
                          </label>
                          <input
                            id={`edit-msg-${m.id}`}
                            type="text"
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            autoFocus
                            className="min-h-9 w-full rounded-md bg-surface border border-line px-2.5 py-1.5 text-sm text-ink focus:outline-2 focus:outline-offset-0 focus:outline-line-focus"
                          />
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={savingEdit}
                              onClick={cancelEdit}
                            >
                              <X className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Cancel</span>
                            </Button>
                            <Button type="submit" variant="secondary" size="sm" disabled={savingEdit}>
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{savingEdit ? "Saving..." : "Save"}</span>
                            </Button>
                          </div>
                        </form>
                      ) : (
                        <p className="whitespace-pre-wrap break-words">{m.text}</p>
                      )}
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
            placeholder="Enter your message"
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

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            void handleDeleteMessage(deleteTarget.threadId, deleteTarget.msg);
          }
        }}
        title="Delete Message"
        description={
          deleteTarget
            ? `Are you sure you want to permanently delete "${deleteTarget.msg.text}"?`
            : ""
        }
        confirmLabel="Delete Message"
      />
    </AppShell>
  );
}
