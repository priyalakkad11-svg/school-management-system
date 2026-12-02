import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/db";
import { DEMO_SCHOOL_ID } from "@/lib/auth";

const DEMO_LIBRARY_BOOKS = [
  {
    accession_no: "LIB-1003",
    isbn: "978-8174506344",
    title: "NCERT Mathematics Class 10",
    author: "NCERT Editorial Board",
    category: "Mathematics",
    shelf_code: "Rack B-01",
    total_copies: 15,
    available_copies: 13,
  },
  {
    accession_no: "LIB-1004",
    isbn: "978-8177587692",
    title: "Organic Chemistry",
    author: "R.T. Morrison & R.N. Boyd",
    category: "Science",
    shelf_code: "Rack A-04",
    total_copies: 8,
    available_copies: 7,
  },
  {
    accession_no: "LIB-1005",
    isbn: "978-8174507099",
    title: "First Flight — English Literature Reader",
    author: "NCERT",
    category: "Literature",
    shelf_code: "Rack C-02",
    total_copies: 18,
    available_copies: 16,
  },
  {
    accession_no: "LIB-1006",
    isbn: "978-0143031031",
    title: "The Discovery of India",
    author: "Jawaharlal Nehru",
    category: "History",
    shelf_code: "Rack D-01",
    total_copies: 6,
    available_copies: 5,
  },
  {
    accession_no: "LIB-1007",
    isbn: "978-1718502703",
    title: "Python Crash Course",
    author: "Eric Matthes",
    category: "Computer Science",
    shelf_code: "Rack E-03",
    total_copies: 9,
    available_copies: 8,
  },
  {
    accession_no: "LIB-1008",
    isbn: "978-9352530144",
    title: "High School English Grammar & Composition",
    author: "P.C. Wren & H. Martin",
    category: "Literature",
    shelf_code: "Rack C-05",
    total_copies: 14,
    available_copies: 12,
  },
  {
    accession_no: "LIB-1009",
    isbn: "978-8174507075",
    title: "India and the Contemporary World II",
    author: "NCERT",
    category: "History",
    shelf_code: "Rack D-03",
    total_copies: 12,
    available_copies: 10,
  },
  {
    accession_no: "LIB-1010",
    isbn: "978-9351762560",
    title: "Problems in General Physics",
    author: "I.E. Irodov",
    category: "Science",
    shelf_code: "Rack A-02",
    total_copies: 6,
    available_copies: 4,
  },
  {
    accession_no: "LIB-1011",
    isbn: "978-8194192602",
    title: "Mathematics for Class 10",
    author: "R.D. Sharma",
    category: "Mathematics",
    shelf_code: "Rack B-03",
    total_copies: 10,
    available_copies: 8,
  },
  {
    accession_no: "LIB-1012",
    isbn: "978-0190123345",
    title: "Oxford Student Atlas for India",
    author: "Oxford University Press",
    category: "Reference",
    shelf_code: "Rack F-01",
    total_copies: 7,
    available_copies: 6,
  },
  {
    accession_no: "LIB-1013",
    isbn: "978-0099590088",
    title: "Sapiens: A Brief History of Humankind",
    author: "Yuval Noah Harari",
    category: "History",
    shelf_code: "Rack D-04",
    total_copies: 4,
    available_copies: 0,
  },
  {
    accession_no: "LIB-1014",
    isbn: "978-0132350884",
    title: "Clean Code",
    author: "Robert C. Martin",
    category: "Computer Science",
    shelf_code: "Rack E-01",
    total_copies: 3,
    available_copies: 0,
  },
  {
    accession_no: "LIB-1015",
    isbn: "978-8174506399",
    title: "NCERT Biology Class 12",
    author: "NCERT Editorial Board",
    category: "Science",
    shelf_code: "Rack A-06",
    total_copies: 10,
    available_copies: 0,
  },
];

let demoCatalogEnsured = false;

/**
 * Ensures the demo school's library catalog has a full multi-category book set
 * without altering existing books or live availability counts.
 */
export async function ensureRealisticDemoLibraryCatalog(
  admin: SupabaseClient<Database>,
  schoolId: string,
): Promise<void> {
  if (schoolId !== DEMO_SCHOOL_ID || demoCatalogEnsured) return;

  const { data: existing } = await admin
    .from("library_books")
    .select("accession_no")
    .eq("school_id", schoolId);

  const existingCodes = new Set(
    (existing ?? []).map((b) => b.accession_no.trim().toUpperCase()),
  );
  const missing = DEMO_LIBRARY_BOOKS.filter(
    (b) => !existingCodes.has(b.accession_no.toUpperCase()),
  ).map((b) => ({ ...b, school_id: schoolId }));

  if (missing.length > 0) {
    await admin.from("library_books").insert(missing);
  }
  demoCatalogEnsured = true;
}
