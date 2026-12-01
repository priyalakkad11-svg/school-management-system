import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

type AuthRole = "admin" | "teacher" | "student" | "parent";

function loadStoredCookies(role: AuthRole) {
  const filePath = path.join(process.cwd(), "test-results", ".auth", `${role}.json`);
  const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as {
    cookies?: Parameters<import("@playwright/test").BrowserContext["addCookies"]>[0];
  };
  return parsed.cookies ?? [];
}

test.describe("School Holidays screens", () => {
  test("Student Holidays supports dates, ranges, Resumes on, types, tabs, CalendarView, and mobile cards", async ({
    page,
    context,
  }, testInfo) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await context.addCookies(loadStoredCookies("student"));
    const res = await page.goto("/student/holidays", { waitUntil: "load" });
    expect(res?.status()).toBeLessThan(400);

    await expect(page.getByRole("heading", { name: /School Holidays Calendar/i })).toBeVisible();
    await expect(page.getByText(/Next holiday in/i)).toBeVisible();
    await expect(page.getByText(/25 Dec 2026/).first()).toBeVisible();
    await expect(page.getByText(/Friday/).first()).toBeVisible();
    await expect(page.getByText(/Resumes on/i).first()).toBeVisible();
    await expect(page.getByText("School Vacation").first()).toBeVisible();

    const isMobile = testInfo.project.name.includes("390");
    if (isMobile) {
      await expect(page.locator("table")).toBeHidden();
      await expect(page.locator("dl").first()).toBeVisible();
    } else {
      await expect(page.locator("table")).toBeVisible();
    }

    // Switch to Past tab and verify Past holiday appears
    await page.getByRole("tab", { name: /Past/i }).click();
    await expect(page.getByText("Independence Day")).toBeVisible();

    // Switch back to Upcoming tab
    await page.getByRole("tab", { name: /Upcoming/i }).click();
    await expect(page.getByText(/Winter & Christmas Vacation/i).first()).toBeVisible();

    // Toggle Calendar View (CalendarView template) and back to List View
    await page.getByRole("button", { name: /Calendar View/i }).click();
    await expect(page.getByRole("tab", { name: "Gazetted" })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Optional" })).toBeVisible();
    await page.getByRole("button", { name: /List View/i }).click();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(overflow, "Horizontal overflow on /student/holidays").toBe(false);

    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations, "Axe violations on /student/holidays").toEqual([]);
    expect(errors, "Console/page errors on /student/holidays").toEqual([]);
  });

  for (const portal of [
    { role: "teacher" as const, route: "/teacher/holidays" },
    { role: "parent" as const, route: "/parent/holidays" },
    { role: "admin" as const, route: "/admin/communication/holidays" },
  ]) {
    test(`${portal.role} holidays screen renders (${portal.route})`, async ({ page, context }) => {
      await context.addCookies(loadStoredCookies(portal.role));
      const res = await page.goto(portal.route, { waitUntil: "load" });
      expect(res?.status()).toBeLessThan(400);
      await expect(page.getByText(/Next holiday in/i)).toBeVisible();
      await expect(page.getByText(/25 Dec 2026/).first()).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(overflow, `Horizontal overflow on ${portal.route}`).toBe(false);
    });
  }
});
