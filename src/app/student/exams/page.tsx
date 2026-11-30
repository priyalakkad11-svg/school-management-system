"use client";

import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/overlays";
import { listPortalExtraDataAction } from "@/app/actions/academics-finance.actions";

interface StudentExamRow {
  id: string;
  date: string;
  day: string;
  subject: string;
  time: string;
  room: string;
  max: string;
}

export default function StudentExamsPage() {
  const [guidelinesOpen, setGuidelinesOpen] = React.useState(false);
  const [exams, setExams] = React.useState<StudentExamRow[]>([]);

  React.useEffect(() => {
    let active = true;
    void listPortalExtraDataAction().then((res) => {
      if (!active || !res.ok || !res.data) return;
      setExams(
        res.data.schedules.map((s) => {
          const sub = Array.isArray(s.subjects) ? s.subjects[0] : s.subjects;
          return {
            id: s.id,
            date: s.exam_date,
            day: new Date(s.exam_date).toLocaleDateString("en-IN", { weekday: "long" }),
            subject: sub ? `${sub.name} (${sub.code})` : "Subject",
            time: s.start_time,
            room: s.room_no,
            max: `${s.max_marks}`,
          };
        }),
      );
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <AppShell
      role="student"
      title="Upcoming Exam Schedule"
      subtitle="Published examination timetable synced with Exam Cell"
    >
      <Card className="p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-ink">
            Examination Timetable
          </h2>
          <span className="text-xs text-ink-muted">{exams.length} entries</span>
        </div>

        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Mid-term exam schedule">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Date</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Day</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Subject</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Timing</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Room</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Max Marks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {exams.map((ex) => (
                <tr key={ex.id} className="hover:bg-subtle/60">
                  <td className="py-3.5 px-4 text-sm font-bold text-ink">{ex.date}</td>
                  <td className="py-3.5 px-4 text-sm text-ink-secondary">{ex.day}</td>
                  <td className="py-3.5 px-4 text-sm text-ink">{ex.subject}</td>
                  <td className="py-3.5 px-4 text-sm text-ink-secondary">{ex.time}</td>
                  <td className="py-3.5 px-4 text-sm text-ink-secondary">{ex.room}</td>
                  <td className="py-3.5 px-4 text-sm text-ink">{ex.max}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="flex flex-wrap gap-3">
        <Button variant="primary" onClick={() => window.print()}>
          Download Admit Card PDF
        </Button>
        <Button variant="outline" onClick={() => setGuidelinesOpen(true)}>
          View Exam Guidelines
        </Button>
      </div>

      <Modal
        open={guidelinesOpen}
        onClose={() => setGuidelinesOpen(false)}
        title="Examination Hall Guidelines"
      >
        <ul className="flex flex-col gap-2 text-sm text-ink-secondary list-disc pl-5">
          <li>Carry your printed Admit Card and Student RFID ID Card.</li>
          <li>Report to Hall A at least 20 minutes prior to 09:00 AM.</li>
          <li>Programmable calculators and smartwatches are prohibited.</li>
        </ul>
      </Modal>
    </AppShell>
  );
}

