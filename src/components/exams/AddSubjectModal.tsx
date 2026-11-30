"use client";

import React from "react";
import { Check, Plus, Search } from "lucide-react";
import { Button, Input, Select, StatusBadge } from "@/components/ui/primitives";
import { Modal, useToast } from "@/components/ui/overlays";
import { quickCreateSubjectAction } from "@/app/actions/academics-finance.actions";
import { cn } from "@/lib/utils";
import type { StatusTone } from "@/types/domain";

export interface SubjectPreset {
  name: string;
  code: string;
  category: string;
  maxTheory: number;
  maxPractical: number;
}

const STANDARD_SUBJECT_CATALOG: { id: string; label: string; shortLabel: string; subjects: SubjectPreset[] }[] = [
  {
    id: "pre_primary",
    label: "Pre-Primary (Nursery – KG)",
    shortLabel: "Nursery–KG",
    subjects: [
      { name: "English Phonics & Rhymes", code: "PP-ENG", category: "Language", maxTheory: 50, maxPractical: 50 },
      { name: "Number Work & Counting", code: "PP-MATH", category: "Core", maxTheory: 50, maxPractical: 50 },
      { name: "Hindi Swar & Vyanjan", code: "PP-HIN", category: "Language", maxTheory: 50, maxPractical: 50 },
      { name: "General Awareness & Nature", code: "PP-GA", category: "Core", maxTheory: 50, maxPractical: 50 },
      { name: "Drawing, Colouring & Craft", code: "PP-ART", category: "Co-Scholastic", maxTheory: 30, maxPractical: 70 },
    ],
  },
  {
    id: "primary",
    label: "Primary (Std 1 – 5)",
    shortLabel: "Std 1–5",
    subjects: [
      { name: "English Reader & Grammar", code: "PRI-ENG", category: "Language", maxTheory: 80, maxPractical: 20 },
      { name: "Hindi", code: "PRI-HIN", category: "Language", maxTheory: 80, maxPractical: 20 },
      { name: "Mathematics", code: "PRI-MATH", category: "Core", maxTheory: 80, maxPractical: 20 },
      { name: "Environmental Studies (EVS)", code: "PRI-EVS", category: "Core", maxTheory: 80, maxPractical: 20 },
      { name: "Computer Basics", code: "PRI-COMP", category: "Skill", maxTheory: 50, maxPractical: 50 },
      { name: "General Knowledge", code: "PRI-GK", category: "Co-Scholastic", maxTheory: 50, maxPractical: 50 },
      { name: "Art & Craft", code: "PRI-ART", category: "Co-Scholastic", maxTheory: 40, maxPractical: 60 },
      { name: "Physical Education", code: "PRI-PE", category: "Co-Scholastic", maxTheory: 30, maxPractical: 70 },
    ],
  },
  {
    id: "middle",
    label: "Middle School (Std 6 – 8)",
    shortLabel: "Std 6–8",
    subjects: [
      { name: "English", code: "MID-ENG", category: "Language", maxTheory: 80, maxPractical: 20 },
      { name: "Hindi", code: "MID-HIN", category: "Language", maxTheory: 80, maxPractical: 20 },
      { name: "Sanskrit", code: "MID-SAN", category: "Language", maxTheory: 80, maxPractical: 20 },
      { name: "Mathematics", code: "MID-MATH", category: "Core", maxTheory: 80, maxPractical: 20 },
      { name: "Science", code: "MID-SCI", category: "Core", maxTheory: 80, maxPractical: 20 },
      { name: "Social Science", code: "MID-SST", category: "Core", maxTheory: 80, maxPractical: 20 },
      { name: "Computer Science & Coding", code: "MID-CS", category: "Elective", maxTheory: 50, maxPractical: 50 },
      { name: "General Knowledge & Value Ed.", code: "MID-GK", category: "Co-Scholastic", maxTheory: 50, maxPractical: 50 },
      { name: "Visual Arts / Music", code: "MID-ART", category: "Co-Scholastic", maxTheory: 40, maxPractical: 60 },
    ],
  },
  {
    id: "secondary",
    label: "Secondary (Std 9 – 10)",
    shortLabel: "Std 9–10",
    subjects: [
      { name: "English Lang & Literature", code: "ENG-184", category: "Language", maxTheory: 80, maxPractical: 20 },
      { name: "Hindi Course A", code: "HIN-002", category: "Language", maxTheory: 80, maxPractical: 20 },
      { name: "Sanskrit", code: "SAN-122", category: "Language", maxTheory: 80, maxPractical: 20 },
      { name: "Mathematics Standard", code: "MATH-041", category: "Core", maxTheory: 80, maxPractical: 20 },
      { name: "Mathematics Basic", code: "MATH-241", category: "Core", maxTheory: 80, maxPractical: 20 },
      { name: "Science", code: "SCI-086", category: "Core", maxTheory: 80, maxPractical: 20 },
      { name: "Social Science", code: "SST-087", category: "Core", maxTheory: 80, maxPractical: 20 },
      { name: "Computer Applications", code: "CA-165", category: "Elective", maxTheory: 50, maxPractical: 50 },
      { name: "Information Technology", code: "IT-402", category: "Skill", maxTheory: 50, maxPractical: 50 },
      { name: "Artificial Intelligence", code: "AI-417", category: "Skill", maxTheory: 50, maxPractical: 50 },
    ],
  },
  {
    id: "sr_science",
    label: "Senior Secondary — Science (Std 11 – 12)",
    shortLabel: "11–12 Science",
    subjects: [
      { name: "English Core", code: "ENG-301", category: "Language", maxTheory: 80, maxPractical: 20 },
      { name: "Physics", code: "PHY-042", category: "Core", maxTheory: 70, maxPractical: 30 },
      { name: "Chemistry", code: "CHEM-043", category: "Core", maxTheory: 70, maxPractical: 30 },
      { name: "Mathematics", code: "MATH-041", category: "Core", maxTheory: 80, maxPractical: 20 },
      { name: "Biology", code: "BIO-044", category: "Core", maxTheory: 70, maxPractical: 30 },
      { name: "Computer Science", code: "CS-083", category: "Elective", maxTheory: 70, maxPractical: 30 },
      { name: "Physical Education", code: "PE-048", category: "Elective", maxTheory: 70, maxPractical: 30 },
      { name: "Biotechnology", code: "BT-045", category: "Elective", maxTheory: 70, maxPractical: 30 },
    ],
  },
  {
    id: "sr_commerce",
    label: "Senior Secondary — Commerce (Std 11 – 12)",
    shortLabel: "11–12 Commerce",
    subjects: [
      { name: "English Core", code: "ENG-301", category: "Language", maxTheory: 80, maxPractical: 20 },
      { name: "Accountancy", code: "ACC-055", category: "Core", maxTheory: 80, maxPractical: 20 },
      { name: "Business Studies", code: "BST-054", category: "Core", maxTheory: 80, maxPractical: 20 },
      { name: "Economics", code: "ECO-030", category: "Core", maxTheory: 80, maxPractical: 20 },
      { name: "Applied Mathematics", code: "AMATH-241", category: "Elective", maxTheory: 80, maxPractical: 20 },
      { name: "Informatics Practices", code: "IP-065", category: "Elective", maxTheory: 70, maxPractical: 30 },
      { name: "Entrepreneurship", code: "ENT-066", category: "Elective", maxTheory: 70, maxPractical: 30 },
    ],
  },
  {
    id: "sr_humanities",
    label: "Senior Secondary — Humanities / Arts (Std 11 – 12)",
    shortLabel: "11–12 Arts",
    subjects: [
      { name: "English Core", code: "ENG-301", category: "Language", maxTheory: 80, maxPractical: 20 },
      { name: "History", code: "HIS-027", category: "Core", maxTheory: 80, maxPractical: 20 },
      { name: "Political Science", code: "POL-028", category: "Core", maxTheory: 80, maxPractical: 20 },
      { name: "Geography", code: "GEO-029", category: "Core", maxTheory: 70, maxPractical: 30 },
      { name: "Psychology", code: "PSY-037", category: "Elective", maxTheory: 70, maxPractical: 30 },
      { name: "Sociology", code: "SOC-039", category: "Elective", maxTheory: 80, maxPractical: 20 },
      { name: "Home Science", code: "HSC-064", category: "Elective", maxTheory: 70, maxPractical: 30 },
      { name: "Fine Arts & Painting", code: "ART-049", category: "Elective", maxTheory: 30, maxPractical: 70 },
    ],
  },
];

const ALL_PRESETS_DEDUPED: SubjectPreset[] = Array.from(
  new Map(
    STANDARD_SUBJECT_CATALOG.flatMap((g) => g.subjects).map((s) => [`${s.code}:${s.name}`, s]),
  ).values(),
);

function categoryTone(category: string): StatusTone {
  if (category === "Core") return "primary";
  if (category === "Language") return "info";
  if (category === "Skill" || category === "Co-Scholastic") return "success";
  return "neutral";
}

export function AddSubjectModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (subjectId: string) => Promise<void> | void;
}) {
  const { showToast } = useToast();

  const [standardKey, setStandardKey] = React.useState("secondary");
  const [searchTerm, setSearchTerm] = React.useState("");
  const [customMode, setCustomMode] = React.useState(false);

  const initialPreset = STANDARD_SUBJECT_CATALOG.find((g) => g.id === "secondary")?.subjects[0] ?? ALL_PRESETS_DEDUPED[0];
  const [selectedKey, setSelectedKey] = React.useState(`${initialPreset.code}:${initialPreset.name}`);
  const [name, setName] = React.useState(initialPreset.name);
  const [code, setCode] = React.useState(initialPreset.code);
  const [category, setCategory] = React.useState(initialPreset.category);
  const [maxTheory, setMaxTheory] = React.useState(String(initialPreset.maxTheory));
  const [maxPractical, setMaxPractical] = React.useState(String(initialPreset.maxPractical));
  const [saving, setSaving] = React.useState(false);

  const availablePresets = React.useMemo(() => {
    const base =
      standardKey === "all"
        ? ALL_PRESETS_DEDUPED
        : STANDARD_SUBJECT_CATALOG.find((g) => g.id === standardKey)?.subjects ?? ALL_PRESETS_DEDUPED;
    const q = searchTerm.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q),
    );
  }, [standardKey, searchTerm]);

  const applyPreset = (preset: SubjectPreset) => {
    setCustomMode(false);
    setSelectedKey(`${preset.code}:${preset.name}`);
    setName(preset.name);
    setCode(preset.code);
    setCategory(preset.category);
    setMaxTheory(String(preset.maxTheory));
    setMaxPractical(String(preset.maxPractical));
  };

  const handleStandardChange = (nextStd: string) => {
    setStandardKey(nextStd);
    setSearchTerm("");
    const list =
      nextStd === "all"
        ? ALL_PRESETS_DEDUPED
        : STANDARD_SUBJECT_CATALOG.find((g) => g.id === nextStd)?.subjects ?? ALL_PRESETS_DEDUPED;
    if (list[0]) applyPreset(list[0]);
  };

  const handleCustomMode = () => {
    setCustomMode(true);
    setSelectedKey("");
    setName("");
    setCode("");
    setCategory("Elective");
    setMaxTheory("80");
    setMaxPractical("20");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) {
      showToast("Provide both subject name and subject code.", "warning");
      return;
    }
    setSaving(true);
    const res = await quickCreateSubjectAction({
      name: name.trim(),
      code: code.trim(),
      category,
      maxTheory: Number(maxTheory) || 80,
      maxPractical: Number(maxPractical) || 20,
    });
    setSaving(false);
    if (!res.ok || !res.data) {
      showToast(res.error ?? "Unable to create subject.", "warning");
      return;
    }
    showToast(`Added ${res.data.name} (${res.data.code}) — enter marks below.`);
    onClose();
    await onCreated(res.data.id);
  };

  return (
    <Modal open={open} onClose={onClose} size="lg" title="Add New Subject for Marks Entry">
      <form onSubmit={handleSubmit} autoComplete="off" className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-ink">1. Select Standard / Stream</span>
            <button
              type="button"
              onClick={handleCustomMode}
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer border",
                customMode
                  ? "bg-brand text-ink-on-dark border-brand"
                  : "bg-surface text-brand border-line hover:bg-brand-soft",
              )}
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Custom Subject</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Standard catalog filter">
            {[
              { id: "all", label: "All Standards" },
              ...STANDARD_SUBJECT_CATALOG.map((g) => ({ id: g.id, label: g.shortLabel })),
            ].map((tab) => {
              const active = standardKey === tab.id && !customMode;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleStandardChange(tab.id)}
                  className={cn(
                    "px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer border",
                    active
                      ? "bg-brand text-ink-on-dark border-brand"
                      : "bg-subtle text-ink-secondary border-line hover:text-ink hover:bg-surface",
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {!customMode ? (
          <div className="flex flex-col gap-2">
            <div className="relative">
              <Search
                className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                name="subject_catalog_search"
                autoComplete="off"
                placeholder="Search subjects by name, code, or type..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="min-h-10 w-full rounded-md bg-subtle border border-line pl-9 pr-3 py-1.5 text-sm text-ink placeholder:text-ink-muted focus:outline-2 focus:outline-offset-0 focus:outline-line-focus"
              />
            </div>

            <div
              className="max-h-48 overflow-y-auto rounded-lg border border-line bg-canvas p-2 grid grid-cols-1 sm:grid-cols-2 gap-2"
              role="listbox"
              aria-label="Standard subjects list"
            >
              {availablePresets.map((preset) => {
                const key = `${preset.code}:${preset.name}`;
                const selected = selectedKey === key;
                return (
                  <button
                    key={key}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => applyPreset(preset)}
                    className={cn(
                      "text-left rounded-md border p-2.5 flex flex-col gap-1 transition-colors cursor-pointer",
                      selected
                        ? "border-brand bg-brand-soft"
                        : "border-line bg-surface hover:bg-subtle",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-ink leading-snug">{preset.name}</span>
                      {selected ? (
                        <Check className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
                      ) : (
                        <StatusBadge tone={categoryTone(preset.category)} className="text-[10px] px-2 py-0.5">
                          {preset.category}
                        </StatusBadge>
                      )}
                    </div>
                    <div className="text-[11px] text-ink-secondary">
                      {preset.code} • {preset.maxTheory} Theory + {preset.maxPractical} Internal
                    </div>
                  </button>
                );
              })}
              {availablePresets.length === 0 ? (
                <div className="sm:col-span-2 py-6 text-center text-xs text-ink-muted">
                  No preset matched &quot;{searchTerm}&quot;. Click <strong>+ Custom Subject</strong> above to enter manually.
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        <div className="rounded-lg border border-line bg-subtle/50 p-3.5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-ink">
              2. {customMode ? "Custom Subject Configuration" : "Subject Details & Marks Split"}
            </span>
            <StatusBadge tone={categoryTone(category)}>{category}</StatusBadge>
          </div>

          <Input
            label="Subject Name"
            name="subject_title_field"
            autoComplete="off"
            placeholder="e.g., Robotics & Coding"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Subject Code"
              name="subject_code_field"
              autoComplete="off"
              placeholder="e.g., PHY-042"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <Select
              label="Subject Category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              options={[
                { label: "Core", value: "Core" },
                { label: "Language", value: "Language" },
                { label: "Elective", value: "Elective" },
                { label: "Skill", value: "Skill" },
                { label: "Co-Scholastic", value: "Co-Scholastic" },
              ]}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Max Theory Marks"
              name="subject_max_theory"
              type="number"
              autoComplete="off"
              value={maxTheory}
              onChange={(e) => setMaxTheory(e.target.value)}
            />
            <Input
              label="Max Internal Marks"
              name="subject_max_practical"
              type="number"
              autoComplete="off"
              value={maxPractical}
              onChange={(e) => setMaxPractical(e.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? "Saving..." : "Create & Select Subject"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
