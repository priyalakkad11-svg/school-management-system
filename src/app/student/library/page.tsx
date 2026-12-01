"use client";

import React from "react";
import { BookOpen, Search } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, Card, Checkbox, Input, Select, StatusBadge } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/overlays";
import { getLiveBooksAction } from "@/app/actions/live-data.actions";
import {
  listP1OperationsDataAction,
  studentBorrowLibraryBookAction,
} from "@/app/actions/academics-finance.actions";
import type { LibraryBook } from "@/types/domain";

interface IssueRow {
  id: string;
  book_id: string;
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
  const { showToast } = useToast();
  const [search, setSearch] = React.useState("");
  const [categoryFilter, setCategoryFilter] = React.useState("all");
  const [availableOnly, setAvailableOnly] = React.useState(false);
  const [books, setBooks] = React.useState<LibraryBook[]>([]);
  const [issues, setIssues] = React.useState<IssueRow[]>([]);
  const [borrowingId, setBorrowingId] = React.useState<string | null>(null);

  const loadLibrary = React.useCallback(async () => {
    const [bookList, ops] = await Promise.all([getLiveBooksAction(), listP1OperationsDataAction()]);
    setBooks(bookList);
    if (ops.ok && ops.data) {
      setIssues(ops.data.issues as IssueRow[]);
    }
  }, []);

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

  const activeIssueBookIds = React.useMemo(() => {
    const set = new Set<string>();
    for (const issue of issues) {
      if (issue.status !== "Returned" && issue.book_id) {
        set.add(issue.book_id);
      }
    }
    return set;
  }, [issues]);

  const categories = React.useMemo(
    () => [
      { label: "All Categories", value: "all" },
      ...Array.from(new Set(books.map((b) => b.category).filter(Boolean)))
        .sort()
        .map((c) => ({ label: c, value: c })),
    ],
    [books],
  );

  const filteredCatalog = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return books.filter((b) => {
      if (categoryFilter !== "all" && b.category !== categoryFilter) return false;
      if (availableOnly && b.available <= 0) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.isbn.toLowerCase().includes(q) ||
        b.accNo.toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q)
      );
    });
  }, [books, categoryFilter, availableOnly, search]);

  const handleBorrow = async (book: LibraryBook) => {
    setBorrowingId(book.id);
    const res = await studentBorrowLibraryBookAction(book.id);
    setBorrowingId(null);
    if (!res.ok || !res.data) {
      showToast(res.error ?? "Unable to issue book.", "warning");
      return;
    }
    showToast(`Borrowed "${book.title}". Due back by ${res.data.dueOn}.`, "success");
    await loadLibrary();
  };

  const focusSearch = () => {
    const el = document.getElementById("library-catalog-search");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.focus();
    }
  };

  return (
    <AppShell
      role="student"
      title="Library — My Issued Books & Catalog"
      subtitle="Track your active book loans, due dates, and search or borrow from the school library catalog"
      actions={
        <Button variant="outline" onClick={focusSearch}>
          <Search className="w-4 h-4" aria-hidden="true" />
          <span>Browse Catalog ({books.length} Titles)</span>
        </Button>
      }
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
                  <td colSpan={6} className="py-6 px-4 text-center text-sm text-ink-muted">
                    No books currently issued in your library account. Borrow a title from the catalog below.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-brand" aria-hidden="true" />
            <h2 className="text-base font-bold text-ink">Search School Library Catalog</h2>
          </div>
          <span className="text-xs text-ink-muted">
            {filteredCatalog.length} of {books.length} titles shown
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-6">
            <Input
              id="library-catalog-search"
              label="Search by Title, Author, ISBN, or Accession No"
              placeholder="e.g., Physics, NCERT, 978-..., LIB-1003"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="md:col-span-3">
            <Select
              label="Category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              options={categories}
            />
          </div>
          <div className="md:col-span-3 flex items-center justify-between gap-2">
            <Checkbox
              label="Available only"
              checked={availableOnly}
              onChange={setAvailableOnly}
            />
            {(search || categoryFilter !== "all" || availableOnly) ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch("");
                  setCategoryFilter("all");
                  setAvailableOnly(false);
                }}
              >
                Reset
              </Button>
            ) : null}
          </div>
        </div>

        <div
          className="max-h-[420px] overflow-x-auto overflow-y-auto rounded-md border border-line"
          tabIndex={0}
          role="region"
          aria-label="School library catalog"
        >
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-subtle">
              <tr className="bg-subtle border-b border-line">
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Book &amp; ISBN</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Author</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Category</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Shelf</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary">Availability</th>
                <th className="py-2.5 px-4 text-xs font-semibold text-ink-secondary text-right">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filteredCatalog.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 px-4 text-center text-sm text-ink-muted">
                    No books match your search or category filter.
                  </td>
                </tr>
              ) : (
                filteredCatalog.map((book) => {
                  const alreadyIssued = activeIssueBookIds.has(book.id);
                  const isBorrowing = borrowingId === book.id;
                  return (
                    <tr key={book.id} className="hover:bg-subtle/60">
                      <td className="py-3 px-4">
                        <div className="text-sm font-semibold text-ink">{book.title}</div>
                        <div className="text-xs text-ink-muted">
                          {book.accNo} • ISBN {book.isbn || "N/A"}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-sm text-ink-secondary">{book.author}</td>
                      <td className="py-3 px-4">
                        <StatusBadge tone="neutral">{book.category}</StatusBadge>
                      </td>
                      <td className="py-3 px-4 text-sm text-ink-secondary whitespace-nowrap">
                        {book.shelf}
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge tone={book.available > 0 ? "success" : "danger"}>
                          {book.available > 0 ? `${book.available}/${book.total} avail` : `0/${book.total} unavailable`}
                        </StatusBadge>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {alreadyIssued ? (
                          <StatusBadge tone="info">Already Issued</StatusBadge>
                        ) : book.available > 0 ? (
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            disabled={isBorrowing}
                            onClick={() => void handleBorrow(book)}
                          >
                            {isBorrowing ? "Issuing..." : "Borrow Book"}
                          </Button>
                        ) : (
                          <Button type="button" variant="outline" size="sm" disabled>
                            Out of Stock
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </AppShell>
  );
}
