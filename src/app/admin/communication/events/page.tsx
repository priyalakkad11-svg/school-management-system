"use client";

import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, Input, Select, StatusBadge } from "@/components/ui/primitives";
import { Modal, useToast } from "@/components/ui/overlays";
import { getLiveEventsAction } from "@/app/actions/live-data.actions";
import { createCampusEventAction } from "@/app/actions/academics-finance.actions";

interface CampusEventItem {
  id: string;
  title: string;
  description: string;
  eventDate: string;
  category: string;
  location: string;
}

export default function AdminEventsCalendarPage() {
  const { showToast } = useToast();
  const [items, setItems] = React.useState<CampusEventItem[]>([]);
  const [filterCat, setFilterCat] = React.useState("ALL");
  const [open, setOpen] = React.useState(false);

  const [title, setTitle] = React.useState("");
  const [eventDate, setEventDate] = React.useState("");
  const [category, setCategory] = React.useState("Event");
  const [location, setLocation] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const load = React.useCallback(async () => {
    const data = await getLiveEventsAction(false);
    setItems(data);
  }, []);

  React.useEffect(() => {
    let active = true;
    void getLiveEventsAction(false).then((data) => {
      if (active) setItems(data);
    });
    return () => {
      active = false;
    };
  }, []);

  const filtered = items.filter((i) => filterCat === "ALL" || i.category === filterCat);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    const res = await createCampusEventAction({
      title,
      category,
      eventDate,
      location,
    });
    setSaving(false);
    if (!res.ok) {
      showToast(res.error ?? "Unable to save event.", "warning");
      return;
    }
    showToast(`Added "${title.trim()}" to Campus Events Calendar.`);
    setTitle("");
    setOpen(false);
    await load();
  };

  return (
    <AppShell
      role="admin"
      title="Campus Events & Academic Calendar"
      subtitle="Manage school-wide assemblies, STEM expos, PTMs, and exam milestones"
      actions={
        <Button variant="primary" onClick={() => setOpen(true)}>
          + Add Campus Event
        </Button>
      }
    >
      <div className="flex flex-wrap gap-2">
        {["ALL", "Event", "Exam", "PTM", "Academic"].map((cat) => (
          <Button
            key={cat}
            size="sm"
            variant={filterCat === cat ? "primary" : "outline"}
            onClick={() => setFilterCat(cat)}
          >
            {cat === "ALL" ? "All Events" : cat}
          </Button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((ev) => (
          <Card key={ev.id} className="p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-brand">{ev.eventDate}</span>
              <StatusBadge tone={ev.category === "Exam" ? "info" : "success"}>
                {ev.category}
              </StatusBadge>
            </div>
            <div>
              <h2 className="text-base font-bold text-ink">{ev.title}</h2>
              {ev.description ? (
                <p className="text-xs text-ink-secondary pt-1">{ev.description}</p>
              ) : null}
            </div>
            <div className="text-xs text-ink-muted border-t border-line pt-2">
              Venue: {ev.location}
            </div>
          </Card>
        ))}
        {filtered.length === 0 ? (
          <Card className="p-6 text-sm text-ink-muted md:col-span-3">
            No events scheduled in this category yet.
          </Card>
        ) : null}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Add Campus Event">
        <form onSubmit={handleCreate} className="flex flex-col gap-3">
          <Input
            label="Event Title"
            placeholder="Enter event title"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Input
            label="Date"
            type="date"
            required
            value={eventDate}
            onChange={(e) => setEventDate(e.target.value)}
          />
          <Select
            label="Category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            options={[
              { label: "Event", value: "Event" },
              { label: "Exam", value: "Exam" },
              { label: "PTM", value: "PTM" },
              { label: "Academic", value: "Academic" },
            ]}
          />
          <Input
            label="Venue / Location"
            placeholder="Enter venue or location (e.g., Main Auditorium)"
            required
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          />
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? "Saving..." : "Publish Event"}
          </Button>
        </form>
      </Modal>
    </AppShell>
  );
}
