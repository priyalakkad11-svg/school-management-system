"use client";

import React from "react";
import { Button, Input, Select } from "@/components/ui/primitives";
import { Modal, useToast } from "@/components/ui/overlays";
import { quickCreateSubjectAction } from "@/app/actions/academics-finance.actions";

export interface SubjectPreset {
  name: string;
  code: string;
  category: string;
  maxTheory: number;
  maxPractical: number;
}

const STANDARD_SUBJECT_CATALOG: { id: string; label: string; subjects: SubjectPreset[] }[] = [
  {
    id: "pre_primary",
    label: "Pre-Primary (Nursery – KG)",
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

const ALL_PRESETS: SubjectPreset[] = STANDARD_SUBJECT_CATALOG.flatMap((g) => g.subjects);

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
  const datalistId = React.useId();

  const [standardKey, setStandardKey] = React.useState("all");
  const availablePresets = React.useMemo(() => {
    if (standardKey === "all") return ALL_PRESETS;
    return STANDARD_SUBJECT_CATALOG.find((g) => g.id === standardKey)?.subjects ?? ALL_PRESETS;
  }, [standardKey]);

  const [selectedPresetCode, setSelectedPresetCode] = React.useState(ALL_PRESETS[0].code);
  const [name, setName] = React.useState(ALL_PRESETS[0].name);
  const [code, setCode] = React.useState(ALL_PRESETS[0].code);
  const [category, setCategory] = React.useState(ALL_PRESETS[0].category);
  const [maxTheory, setMaxTheory] = React.useState(String(ALL_PRESETS[0].maxTheory));
  const [maxPractical, setMaxPractical] = React.useState(String(ALL_PRESETS[0].maxPractical));
  const [saving, setSaving] = React.useState(false);

  const applyPreset = (preset: SubjectPreset) => {
    setSelectedPresetCode(preset.code);
    setName(preset.name);
    setCode(preset.code);
    setCategory(preset.category);
    setMaxTheory(String(preset.maxTheory));
    setMaxPractical(String(preset.maxPractical));
  };

  const handleStandardChange = (nextStd: string) => {
    setStandardKey(nextStd);
    const list =
      nextStd === "all"
        ? ALL_PRESETS
        : STANDARD_SUBJECT_CATALOG.find((g) => g.id === nextStd)?.subjects ?? ALL_PRESETS;
    if (list[0]) applyPreset(list[0]);
  };

  const handlePresetChange = (val: string) => {
    setSelectedPresetCode(val);
    if (val === "__custom__") {
      setName("");
      setCode("");
      setCategory("Elective");
      setMaxTheory("80");
      setMaxPractical("20");
      return;
    }
    const found = availablePresets.find((p) => p.code === val) ?? ALL_PRESETS.find((p) => p.code === val);
    if (found) applyPreset(found);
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
    <Modal open={open} onClose={onClose} title="Add New Subject for Marks Entry">
      <form onSubmit={handleSubmit} autoComplete="off" className="flex flex-col gap-3">
        <Select
          label="Standard / Class Level"
          value={standardKey}
          onChange={(e) => handleStandardChange(e.target.value)}
          options={[
            { label: "All Standards (K–12 Subjects)", value: "all" },
            ...STANDARD_SUBJECT_CATALOG.map((g) => ({ label: g.label, value: g.id })),
          ]}
        />

        <Select
          label="Select Subject (Standard Catalog)"
          value={selectedPresetCode}
          onChange={(e) => handlePresetChange(e.target.value)}
          options={[
            ...availablePresets.map((p) => ({
              label: `${p.name} (${p.code}) — ${p.maxTheory}T / ${p.maxPractical}P`,
              value: p.code,
            })),
            { label: "Custom Subject (Type Manually)", value: "__custom__" },
          ]}
        />

        <Input
          label="Subject Name"
          name="subject_title_field"
          autoComplete="off"
          list={datalistId}
          placeholder="Select above or type subject name"
          required
          value={name}
          onChange={(e) => {
            const val = e.target.value;
            setName(val);
            const match = availablePresets.find((p) => p.name.toLowerCase() === val.trim().toLowerCase());
            if (match) applyPreset(match);
          }}
        />
        <datalist id={datalistId}>
          {availablePresets.map((p) => (
            <option key={`${p.code}-${p.name}`} value={p.name}>
              {p.code} ({p.category})
            </option>
          ))}
        </datalist>

        <div className="grid grid-cols-2 gap-3">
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
            label="Subject Type"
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

        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? "Saving..." : "Create & Select Subject"}
        </Button>
      </form>
    </Modal>
  );
}
