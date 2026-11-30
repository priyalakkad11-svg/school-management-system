import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

function loadStoredCookies(role: "admin" | "teacher" | "student" | "parent") {
  const filePath = path.join(process.cwd(), "test-results", ".auth", `${role}.json`);
  const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as {
    cookies?: Parameters<import("@playwright/test").BrowserContext["addCookies"]>[0];
  };
  return parsed.cookies ?? [];
}

test.describe("Live Actions & Seeded Demo Modules Verification", () => {
  test("Public /apply submits live enquiry to Supabase", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/apply", { waitUntil: "networkidle" });
    await page.getByLabel("Student Full Name").fill("Meera Kulkarni");
    await page.getByLabel("Parent / Guardian Name").fill("Suresh Kulkarni");
    const phone = `+91 9823${Math.floor(100000 + Math.random() * 899999)}`;
    await page.getByLabel("Mobile Number").fill(phone);
    await page.getByRole("button", { name: /Submit Admission Enquiry/i }).click();
    await expect(page.getByText(/Enquiry Submitted|ENQ-/i).first()).toBeVisible({ timeout: 10000 });
    expect(errors).toEqual([]);
  });

  test("Admin live pages load seeded Demo School records with 0 errors", async ({ page, context }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await context.addCookies(loadStoredCookies("admin"));

    await page.goto("/admin/communication/holidays", { waitUntil: "networkidle" });
    await expect(page.getByText("Christmas Break Begins")).toBeVisible({ timeout: 10000 });

    await page.goto("/admin/library/circulation", { waitUntil: "networkidle" });
    await expect(page.getByRole("cell", { name: "Aarav Sharma" }).first()).toBeVisible({ timeout: 10000 });

    await page.goto("/admin/documents", { waitUntil: "networkidle" });
    await expect(page.getByText("CERT-GIA01-2026-001").first()).toBeVisible({ timeout: 10000 });

    await page.goto("/admin/staff/payroll", { waitUntil: "networkidle" });
    await expect(page.getByText("Mrs. Kavita Nair").first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole("button", { name: /Run Monthly Payroll/i })).toBeVisible({ timeout: 10000 });

    await page.goto("/admin/communication/events", { waitUntil: "networkidle" });
    await expect(page.getByRole("button", { name: /\+ Add Campus Event/i })).toBeVisible({ timeout: 10000 });

    await page.goto("/admin/exams/marks-entry", { waitUntil: "networkidle" });
    await expect(page.getByRole("button", { name: /\+ Add New Subject/i })).toBeVisible({ timeout: 10000 });

    await page.goto("/admin/exams/admit-cards", { waitUntil: "networkidle" });
    await expect(page.getByText(/Admission ID:/i).first()).toBeVisible({ timeout: 10000 });

    await page.goto("/admin/exams/report-card", { waitUntil: "networkidle" });
    await expect(page.getByText(/OFFICIAL ACADEMIC TRANSCRIPT/i).first()).toBeVisible({ timeout: 10000 });

    await page.goto("/admin/timetable/classes", { waitUntil: "networkidle" });
    await expect(page.getByText(/Weekly Timetable/i).first()).toBeVisible({ timeout: 10000 });

    await page.goto("/admin/fees/scholarships", { waitUntil: "networkidle" });
    await expect(page.getByText(/Merit|Sibling|Concession/i).first()).toBeVisible({ timeout: 10000 });

    expect(errors).toEqual([]);
  });

  test("Parent portal circular acknowledgement action persists cleanly", async ({ page, context }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await context.addCookies(loadStoredCookies("parent"));

    await page.goto("/parent/notices", { waitUntil: "networkidle" });
    const ackBtn = page.getByRole("button", { name: /Confirm Read|RSVP Confirmed/i }).first();
    await expect(ackBtn).toBeVisible({ timeout: 10000 });
    await ackBtn.click();
    await expect(page.getByText(/Acknowledged school circular/i).first()).toBeVisible({ timeout: 10000 });

    await page.goto("/parent/leave", { waitUntil: "networkidle" });
    await expect(page.getByText(/ceremony|Olympiad/i).first()).toBeVisible({ timeout: 10000 });

    await page.goto("/parent/messages", { waitUntil: "networkidle" });
    await expect(page.getByText(/Kavita Nair|Mid-Term/i).first()).toBeVisible({ timeout: 10000 });

    expect(errors).toEqual([]);
  });

  test("Student & Teacher portals render seeded academic data cleanly", async ({ page, context }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    await context.addCookies(loadStoredCookies("student"));
    await page.goto("/student/study-material", { waitUntil: "networkidle" });
    await expect(page.getByText(/Arithmetic Progressions/i).first()).toBeVisible({ timeout: 10000 });

    await page.goto("/student/homework", { waitUntil: "networkidle" });
    await expect(page.getByRole("table").first()).toBeVisible({ timeout: 10000 });

    await page.goto("/student/library", { waitUntil: "networkidle" });
    await expect(page.getByText(/Currently Issued Books/i).first()).toBeVisible({ timeout: 10000 });

    await page.goto("/student/messages", { waitUntil: "networkidle" });
    await expect(page.getByText(/Messages with Teachers/i).first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole("button", { name: /New Message/i })).toBeVisible({ timeout: 10000 });

    await page.goto("/student/results", { waitUntil: "networkidle" });
    await expect(page.getByText(/Official Marks Breakdown/i).first()).toBeVisible({ timeout: 10000 });

    await context.clearCookies();
    await context.addCookies(loadStoredCookies("teacher"));
    await page.goto("/teacher/marks-entry", { waitUntil: "networkidle" });
    await expect(page.getByRole("button", { name: /\+ Add New Subject/i })).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole("button", { name: /Save Marks/i })).toBeEnabled({ timeout: 10000 });
    await page.getByRole("button", { name: /Save Marks/i }).click();
    await expect(page.getByText(/Saved .* marksheet entries/i).first()).toBeVisible({ timeout: 10000 });

    await page.goto("/teacher/timetable", { waitUntil: "networkidle" });
    await expect(page.getByText(/Monday/i).first()).toBeVisible({ timeout: 10000 });

    expect(errors).toEqual([]);
  });
});
