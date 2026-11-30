"use client";

import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, Input, StatusBadge } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/overlays";
import { getLiveBooksAction } from "@/app/actions/live-data.actions";
import { listP1OperationsDataAction } from "@/app/actions/academics-finance.actions";
import type { LibraryBook } from "@/types/domain";

interface IssueRow {
  id: string;
  member_name: string;
  issued_on: string;
  due_on: string;
  fine_inr: number;
  status: string;
  library_books?: {
    title: string;
    accession_no: string;
    author?: string;
  } | null;
}

export default function StudentLibraryPage() {
  const [catalogOpen, setCatalogOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [books, setBooks] = React.useState<LibraryBook[]>([]);
  const [issues, setIssues] = React.useState<IssueRow[]>([]);

  React.useEffect(() => {
    let active = true;
    void Promise.all([getLiveBooksAction(), listP1OperationsDataAction()]).then(([bookList, ops]) => {
      if (!active) return;
      setBooks(bookList);
      if (ops.ok && ops.data) {
        setIssues(ops.data.issues as IssueRow[]);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const filteredCatalog = books.filter(
    (b) =>
      !search.trim() ||
      b.title.toLowerCase().includes(search.trim().toLowerCase()) ||
      b.author.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <AppShell
      role="student"
      title="Library — My Issued Books"
      subtitle="Track active book loans, due dates, and search the campus digital catalog"
    >
      <Card className="p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-ink">Currently Issued Books &amp; Return History</h2>
          <span className="text-xs text-ink-muted">{issues.length} entries</span>
        </div>

        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Issued books list">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Book Title</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Author</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Accession No</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Issue Date</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Due Date</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {issues.map((issue) => {
                const fine = Number(issue.fine_inr ?? 0);
                const tone =
                  issue.status === "Returned"
                    ? ("success" as const)
                    : fine > 0 || issue.status === "Overdue"
                      ? ("danger" as const)
                      : ("info" as const);
                return (
                  <tr key={issue.id} className="hover:bg-subtle/60">
                    <td className="py-3.5 px-4 text-sm font-semibold text-ink">
                      {issue.library_books?.title ?? "Library Book"}
                    </td>
                    <td className="py-3.5 px-4 text-sm text-ink-secondary">
                      {issue.library_books?.author ?? "Reference"}
                    </td>
                    <td className="py-3.5 px-4 text-sm text-ink-secondary">
                      {issue.library_books?.accession_no ?? "—"}
                    </td>
                    <td className="py-3.5 px-4 text-sm text-ink-secondary">{issue.issued_on}</td>
                    <td className="py-3.5 px-4 text-sm text-ink-secondary">{issue.due_on}</td>
                    <td className="py-3.5 px-4">
                      <StatusBadge tone={tone}>
                        {fine > 0 ? `${issue.status} (₹${fine} fine)` : issue.status}
                      </StatusBadge>
                    </td>
                  </tr>
                );
              })}
              {issues.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 px-4 text-sm text-ink-muted">
                    No issued library books found.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>

      <div>
        <Button variant="outline" onClick={() => setCatalogOpen(true)}>
          Search School Library Catalog ({books.length} Titles)
        </Button>
      </div>

      <Modal open={catalogOpen} onClose={() => setCatalogOpen(false)} title="School Library Catalog">
        <div className="flex flex-col gap-3">
          <Input
            label="Search Title or Author"
            placeholder="Search books..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="divide-y divide-line">
            {filteredCatalog.map((b) => (
              <div key={b.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-ink">{b.title}</div>
                  <div className="text-xs text-ink-secondary">
                    {b.author} • Shelf {b.shelf}
                  </div>
                </div>
                <StatusBadge tone={b.available > 0 ? "success" : "warning"}>
                  {b.available}/{b.total} avail
                </StatusBadge>
              </div>
            ))}
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
