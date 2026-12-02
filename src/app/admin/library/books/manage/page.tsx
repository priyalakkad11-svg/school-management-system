"use client";

import React, { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FormPage } from "@/components/templates/FormPage";
import { upsertLibraryBookAction } from "@/app/actions/academics-finance.actions";
import { getLiveBooksAction } from "@/app/actions/live-data.actions";
import type { LibraryBook } from "@/types/domain";

function ManageBookInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const targetAccNo = searchParams.get("accNo")?.trim().toUpperCase() ?? "";
  const [editingBook, setEditingBook] = React.useState<LibraryBook | null>(null);

  React.useEffect(() => {
    if (!targetAccNo) return;
    let active = true;
    void getLiveBooksAction().then((books) => {
      if (!active) return;
      const found = books.find((b) => b.accNo.toUpperCase() === targetAccNo) ?? null;
      setEditingBook(found);
    });
    return () => {
      active = false;
    };
  }, [targetAccNo]);

  return (
    <FormPage
      key={editingBook?.id ?? "new-book"}
      role="admin"
      title={editingBook ? `Edit Book — ${editingBook.accNo}` : "Add / Edit Library Book"}
      subtitle="Register new ISBN acquisitions, rack locations, and barcode accession tags"
      sectionTitle="Catalog Entry"
      cancelHref="/admin/library/books"
      submitLabel="Save Book to Catalog"
      initialValues={{
        accNo: editingBook?.accNo ?? "",
        title: editingBook?.title ?? "",
        author: editingBook?.author ?? "",
        isbn: editingBook?.isbn ?? "",
        category: editingBook?.category ?? "Science",
        shelf: editingBook?.shelf ?? "",
        copies: editingBook?.total ? String(editingBook.total) : "",
      }}
      fields={[
        { name: "accNo", label: "Accession No", type: "text", required: true, placeholder: "Enter accession no (e.g., LIB-1016)" },
        { name: "isbn", label: "ISBN-13", type: "text", required: true, placeholder: "Enter ISBN-13 (e.g., 978-0143442001)" },
        { name: "title", label: "Book Title", type: "text", required: true, placeholder: "Enter book title" },
        { name: "author", label: "Author", type: "text", required: true, placeholder: "Enter author name" },
        {
          name: "category",
          label: "Category",
          type: "select",
          options: [
            { label: "Science", value: "Science" },
            { label: "Mathematics", value: "Mathematics" },
            { label: "Computer Science", value: "Computer Science" },
            { label: "Literature", value: "Literature" },
            { label: "History", value: "History" },
            { label: "Reference", value: "Reference" },
          ],
        },
        { name: "shelf", label: "Shelf / Rack Code", type: "text", placeholder: "Enter shelf / rack code (e.g., Rack A-05)" },
        { name: "copies", label: "Total Copies", type: "number", placeholder: "Enter total copies (e.g., 5)" },
      ]}
      onSubmitted={async (values) => {
        const res = await upsertLibraryBookAction({
          accessionNo: String(values.accNo ?? ""),
          isbn: String(values.isbn ?? ""),
          title: String(values.title ?? ""),
          author: String(values.author ?? ""),
          category: String(values.category ?? "Science"),
          shelfCode: String(values.shelf ?? ""),
          totalCopies: Number(values.copies) || 1,
        });
        if (!res.ok) return { ok: false, error: res.error };
        router.push("/admin/library/books");
        return { ok: true, message: "Library book catalog record saved." };
      }}
    />
  );
}

export default function ManageBookPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-ink-muted">Loading catalog form...</div>}>
      <ManageBookInner />
    </Suspense>
  );
}
