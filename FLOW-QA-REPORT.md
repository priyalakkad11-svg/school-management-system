# EduCore Live Flow QA Report (Report-Only Run)

- **Date:** 2026-12-01 (IST)
- **Target Deployment:** `https://school-management-system-kohl-five.vercel.app`
- **Supabase Project:** `gvmwlleuzzfljmejmtnd`
- **Scope Rule:** Strict report-only run — zero application source edits performed during QA.

---

## 1. Executive Summary Counts

| Metric | Count | Details |
| :--- | ---: | :--- |
| **Live Screen-Role Checks Executed** | **141** | Public/Auth (23), Security (2), Admin (69), Teacher (12), Student (13), Parent (10), Staff/Librarian (7), Common (5) |
| **Passed (HTTP < 400, 0 page errors, 0 overflow)** | **140** | All 69 Admin, 12 Teacher, 13 Student, 10 Parent, 7 Staff, 5 Common, 23 Public/Auth/Verify, and /403 passed |
| **Failed** | **1** | `/500` intentional error route returned HTTP `500` with 1 browser console error |
| **Blocked Roles / Screens (Not Seeded in DB)** | **13 + 5 roles** | `super_admin` (MFA), `principal`, and `staff` login accounts for `accountant`, `transport`, `hostel`, `receptionist` have `0` rows in `auth.users` / `public.profiles` |
| **Data Source: REAL DB** | **119** | Live Supabase Postgres + Storage queries & server actions |
| **Data Source: MOCK** | **0** | Verified via `pnpm check:mocks` (0 runtime imports from `src/mocks`) |
| **Data Source: STATIC ARRAY** | **22** | Public marketing/legal pages, auth screens, error/status templates, plus 4 hardcoded Admin analytics/dashboard pages |
| **RLS Matrix (`pnpm test:rls`)** | **38 / 38 PASS** | Live execution against `gvmwlleuzzfljmejmtnd` |
| **Multi-Tenant Isolation (`pnpm test:tenant`)** | **117 / 117 PASS** | 65 tenant tables, cross-tenant CRUD blocks, 4 private storage buckets, `read_only` DB lock |

---

## 2. Key Flows End-to-End Results (Flows 1–10)

| Flow | Description | Result | Observed Details |
| :--- | :--- | :--- | :--- |
| **Flow 1: Super Admin** | Login + MFA, Create School wizard, Handover sheet, Plan calculator, Suspend/Reactivate, Support Access, Dashboard DB counts | **BLOCKED (Accounts Not Seeded)** | `0` `super_admin` accounts exist in `auth.users`/`public.profiles`. Security verified: unauthenticated `/platform` redirects to `/login?next=%2Fplatform`, and Admin/Teacher/Student/Parent/Staff get `/403`. |
| **Flow 2: School Admin** | Onboarding checklist, classes/sections, CSV dry-run (valid+invalid), add student+guardian, teacher assignment, timetable clash, holidays calendar, bulk credentials, promotion preview | **PASS (with findings)** | Bulk import dry-run validated valid + invalid rows; new student `ADM-QA-9422` persisted across reload; timetable builder, onboarding, credentials, promotion preview, and holidays CalendarView toggle all worked. `ADM-001` has `must_change_password=false` (forced first-login change tested on `/setup-password` route UI only). |
| **Flow 3: Fees** | Fee structure -> partial collect -> gapless receipt -> defaulters -> refund | **PARTIAL FAIL** | Partial collection `₹500` issued gapless `RCP-GIA01-2627-0003` in `fee_receipts` (`PAID` confirmed in DB), and defaulters loaded. **Gaps:** `/admin/fees/receipt` ignores `?id=` (always shows latest) & hardcodes waiver label; **zero Refund UI exists** in `/admin/fees/*` even though `issueFeeRefundAction` exists in backend. |
| **Flow 4: Exams & QR** | Create exam -> marks entry -> publish -> report card -> QR verify page | **PARTIAL FAIL** | Marks workbench, exam publish, and `/verify/e2996427-35e7-43a9-813a-c1eb6b3c9d15` (`HTTP 200`, `CERT-GIA01-2026-001`, `Aarav Sharma`) worked. **Gap:** `/admin/exams/report-card` renders no `/verify/[token]` link/QR block. |
| **Flow 5: Attendance** | Teacher marks -> absent guardian alert queued -> holiday blocks marking -> student/parent visibility | **PASS (with static report bug)** | Marking on `2026-12-25` (Christmas Holiday) was **blocked** (`blocked=true`). Absent mark queued alert in `communication_logs` / `/admin/communication/notifications-log`, and `/student/attendance` reflected data. **Gap:** `/admin/attendance/reports` is static array, so holiday rules do not reflect dynamically in Admin Attendance Reports. |
| **Flow 6: Teacher** | Homework create, Study Material upload, Leave apply -> Admin approve -> persist after relogin | **PASS** | Homework, Study Material PDF upload (`study-material` bucket), and Leave (`2026-12-19`) all created; Admin approval persisted **`Approved` across reload and fresh logout/login**. |
| **Flow 7: Student** | Class-10 homework submit, results, fees, holidays, notices | **PARTIAL FAIL** | Class-10 homework `[QA-TEST] C10 HW 7806` submitted and persisted `Submitted` after reload; Results, Fees, Holidays, Notices all loaded cleanly. **Gap:** `/student/homework` passes filename text only without uploading the actual `File` binary to Storage. |
| **Flow 8: Parent** | Child switcher (2 children: Aarav & Diya), attendance, results, fees, leave for child | **PASS** | `/parent/children` displayed both **Aarav Sharma** & **Diya Sharma**, switching child worked, and child leave application persisted after reload. |
| **Flow 9: Public -> Admin** | `/apply` submit -> Ref ID -> Admin Admission Enquiries | **PASS** | `/apply` generated **`ENQ-2026-2860`** (`QA Applicant 88067`) and appeared live in `/admin/students/enquiries`. |
| **Flow 10: Print Views** | Receipt, report card, ID card, admit card, salary slip, handover sheet | **PARTIAL** | All 5 tenant print views rendered cleanly (`0` overflow). Salary slip math matched (`₹42,000 - ₹4,200 = ₹37,800`). ID card hardcodes `GREENWOOD ACADEMY` & dummy barcode; Receipt ignores query param; Handover Sheet (`/platform/schools/new`) **BLOCKED** without `super_admin`. |

---

## 3. Security Verification Results

- **Direct DB & Storage Multi-Tenant Isolation (`pnpm test:tenant`):** **117 / 117 PASS** across 65 tenant tables + 4 private Storage buckets (`avatars`, `documents`, `study-material`, `receipts`) + `read_only` write block.
- **RLS Role Matrix (`pnpm test:rls`):** **38 / 38 PASS**.
- **Cross-Tenant UI URL Tampering (`TENANTA-ADM-01` -> School B):** **PASS** (`schoolBStudentFoundInSchoolAList: false`, `schoolBStudentProfileLeakedByUrlId: false`).
- **Unauthenticated Access Redirects (7/7 routes):** `/admin`, `/teacher`, `/student`, `/parent`, `/platform`, `/notifications`, `/account` all redirected cleanly to `/login?next=...`.
- **Cross-Role RBAC Route Blocking (19/19 checks):** `student`, `teacher`, `parent`, `staff` (`librarian`), and `admin` attempting unauthorized portals/modules (including Staff attempting `/admin`, `/admin/setup/school-profile`, `/admin/fees/collect`, `/admin/audit-logs`, `/admin/system-settings`) all landed cleanly on `/403` (never blank).
- **Suspended School Lifecycle Check (`TENANTB` temporarily set to `suspended`, then restored to `active`):** Redirected `/admin` to `/status-errors?reason=suspended` (**PASS**), but **UX Bug Found (`P0-2`)** — `/status-errors` ignored `?reason=suspended` and showed generic 404/403/500 preview cards.

---

## 4. Screen-by-Screen Audit Tables (Per Role)

### 4.1 Public & Auth Screens (23 screens — Contact sheets: `qa-screenshots/public/_sheet-1.png` .. `_sheet-3.png`)

| # | Screen | Route | Data Source | HTTP | Viewports (1440 / 768 / 390) | Result | Issue / Note |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 01 | Landing / Home | `/` | STATIC ARRAY | 200 | OK (0 overflow) | **PASS** | None |
| P02 | Public /about | `/about` | STATIC ARRAY | 200 | OK (0 overflow) | **PASS** | None |
| P03 | Public /academics | `/academics` | STATIC ARRAY | 200 | OK (0 overflow) | **PASS** | None |
| P04 | Public /admissions | `/admissions` | STATIC ARRAY | 200 | OK (0 overflow) | **PASS** | None |
| P05 | Public /apply | `/apply` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| P06 | Public /campus-life | `/campus-life` | STATIC ARRAY | 200 | OK (0 overflow) | **PASS** | None |
| P07 | Public /notices | `/notices` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| P08 | Public /events | `/events` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| P09 | Public /contact | `/contact` | STATIC ARRAY | 200 | OK (0 overflow) | **PASS** | None |
| P10 | Public /faq | `/faq` | STATIC ARRAY | 200 | OK (0 overflow) | **PASS** | None |
| P11 | Public /privacy | `/privacy` | STATIC ARRAY | 200 | OK (0 overflow) | **PASS** | None |
| P12 | Public /terms | `/terms` | STATIC ARRAY | 200 | OK (0 overflow) | **PASS** | None |
| M01 | Microsite /s/GIA01 | `/s/GIA01` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| M02 | Microsite Admissions | `/s/GIA01/admissions` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| M03 | Microsite Notices | `/s/GIA01/notices` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| M04 | Microsite Events | `/s/GIA01/events` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| M05 | Microsite Contact | `/s/GIA01/contact` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 02 | 02. Login (Role Select) | `/login` | STATIC ARRAY | 200 | OK (0 overflow) | **PASS** | None |
| 03 | 03. Forgot Password | `/forgot-password` | STATIC ARRAY | 200 | OK (0 overflow) | **PASS** | None |
| 04 | 04. OTP Verification | `/otp-verification` | STATIC ARRAY | 200 | OK (0 overflow) | **PASS** | None |
| 05 | 05. Reset Password | `/reset-password` | STATIC ARRAY | 200 | OK (0 overflow) | **PASS** | None |
| 06 | 06. First-time Setup / Change Password | `/setup-password` | STATIC ARRAY | 200 | OK (0 overflow) | **PASS** | None |
| V01 | QR Document Verification (/verify/[token]) | `/verify/[token]` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |

### 4.2 School Admin Screens (69 screens — Contact sheets: `qa-screenshots/admin/_sheet-1.png` .. `_sheet-8.png`)

| # | Screen | Route | Data Source | HTTP | Viewports (1440 / 768 / 390) | Result | Issue / Note |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 07 | 07. Admin Dashboard | `/admin` | STATIC ARRAY | 200 | OK (0 overflow) | **PASS** | Uses hardcoded STATIC ARRAY KPIs/tables instead of live Supabase aggregates (see Bug List) |
| 08 | 08. School Profile & Settings | `/admin/setup/school-profile` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 09 | 09. Academic Year Management | `/admin/setup/academic-years` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 10 | 10. Classes & Sections List | `/admin/setup/classes` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 11 | 11. Add / Edit Class & Section | `/admin/setup/classes/manage` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 12 | 12. Subjects List & Editor | `/admin/setup/subjects` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 13 | 13. Subject-Class Mapping | `/admin/setup/subject-mapping` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 14 | 14. Roles & Permissions | `/admin/setup/roles` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 15 | 15. User Management | `/admin/setup/users` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 16 | 16. Students List | `/admin/students` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 17 | 17. Add Student / Admission Form | `/admin/students/new` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 18 | 18. Student Profile | `/admin/students/profile` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 19 | 19. Bulk Import Students | `/admin/students/bulk-import` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 20 | 20. Student Promotion / Transfer | `/admin/students/promotion` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 21 | 21. Student ID Card Generator | `/admin/students/id-cards` | REAL DB | 200 | OK (0 overflow) | **PASS** | No /verify/[token] QR verification link rendered on print card |
| 22 | 22. Admission Enquiries List | `/admin/students/enquiries` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 23 | 23. Admission Application Review | `/admin/students/applications` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 24 | 24. Teachers List | `/admin/teachers` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 25 | 25. Add / Edit Teacher | `/admin/teachers/manage` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 26 | 26. Teacher Profile | `/admin/teachers/profile` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 27 | 27. Non-Teaching Staff & Editor | `/admin/staff` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 28 | 28. Teacher-Subject-Class Assignment | `/admin/teachers/assignments` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 29 | 29. Staff Attendance | `/admin/staff/attendance` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 30 | 30. Leave Requests Approval | `/admin/staff/leave-requests` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 31 | 31. Payroll / Salary List | `/admin/staff/payroll` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 32 | 32. Salary Slip | `/admin/staff/salary-slip` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 33 | 33. Student Attendance (Class-wise) | `/admin/attendance/students` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 34 | 34. Attendance Reports | `/admin/attendance/reports` | STATIC ARRAY | 200 | OK (0 overflow) | **PASS** | Uses hardcoded STATIC ARRAY KPIs/tables instead of live Supabase aggregates (see Bug List) |
| 35 | 35. Class Timetable (View) | `/admin/timetable/classes` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 36 | 36. Create / Edit Timetable | `/admin/timetable/builder` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 37 | 37. Teacher Timetable | `/admin/timetable/teachers` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 38 | 38. Substitution Management | `/admin/timetable/substitutions` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 39 | 39. Exam Schedule List | `/admin/exams` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 40 | 40. Create Exam | `/admin/exams/create` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 41 | 41. Exam Time Table | `/admin/exams/timetable` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 42 | 42. Admin Marks Entry | `/admin/exams/marks-entry` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 43 | 43. Grade System Settings | `/admin/exams/grades` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 44 | 44. Result Generation | `/admin/exams/results` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 45 | 45. Report Card (View / Print) | `/admin/exams/report-card` | REAL DB | 200 | OK (0 overflow) | **PASS** | No /verify/[token] QR verification link rendered on print card |
| 46 | 46. Admit Card Generator | `/admin/exams/admit-cards` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 47 | 47. Result Analytics | `/admin/exams/analytics` | STATIC ARRAY | 200 | OK (0 overflow) | **PASS** | Uses hardcoded STATIC ARRAY KPIs/tables instead of live Supabase aggregates (see Bug List) |
| 48 | 48. Fee Structure Setup | `/admin/fees/structure` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 49 | 49. Fee Collection | `/admin/fees/collect` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 50 | 50. Fee Receipt | `/admin/fees/receipt` | REAL DB | 200 | OK (0 overflow) | **PASS** | Always renders latest receipt; ignores ?id= param and hardcodes 10% waiver label |
| 51 | 51. Pending / Defaulters List | `/admin/fees/defaulters` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 52 | 52. Fee Reports | `/admin/fees/reports` | STATIC ARRAY | 200 | OK (0 overflow) | **PASS** | Uses hardcoded STATIC ARRAY KPIs/tables instead of live Supabase aggregates (see Bug List) |
| 53 | 53. Discounts & Scholarships | `/admin/fees/scholarships` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 54 | 54. Books List | `/admin/library/books` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 55 | 55. Add / Edit Book | `/admin/library/books/manage` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 56 | 56. Issue / Return Book | `/admin/library/circulation` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 57 | 57. Library Members & Fines | `/admin/library/members` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 58 | 58. Transport Routes & Editor | `/admin/transport/routes` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 59 | 59. Vehicles & Drivers | `/admin/transport/vehicles` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 60 | 60. Student Transport Assignment | `/admin/transport/assignments` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 61 | 61. Hostel Rooms | `/admin/hostel/rooms` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 62 | 62. Hostel Room Allocation | `/admin/hostel/allocations` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 63 | 63. Notice Board & Announcements | `/admin/communication/notices` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 64 | 64. Events & Calendar | `/admin/communication/events` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 65 | 65. Holiday List | `/admin/communication/holidays` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 66 | 66. Admin Messages / Inbox | `/admin/communication/messages` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 67 | 67. SMS / Email / WhatsApp Log | `/admin/communication/notifications-log` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 68 | 68. Complaints & Feedback | `/admin/communication/complaints` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 69 | 69. Reports Center | `/admin/reports` | STATIC ARRAY + REAL DB (export) | 200 | OK (0 overflow) | **PASS** | None |
| 70 | 70. Inventory / Assets | `/admin/inventory` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 71 | 71. Documents & Certificate Generator | `/admin/documents` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 72 | 72. Audit Logs | `/admin/audit-logs` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 73 | 73. Backup & System Settings | `/admin/system-settings` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| A01 | Onboarding Checklist (New) | `/admin/setup/onboarding` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| A02 | Bulk Credentials (New) | `/admin/setup/credentials` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |

### 4.3 Teacher Portal Screens (12 screens — Contact sheets: `qa-screenshots/teacher/_sheet-1.png`, `_sheet-2.png`)

| # | Screen | Route | Data Source | HTTP | Viewports (1440 / 768 / 390) | Result | Issue / Note |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 74 | 74. Teacher Dashboard | `/teacher` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 75 | 75. My Classes | `/teacher/classes` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 76 | 76. Mark Attendance | `/teacher/attendance` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 77 | 77. My Timetable | `/teacher/timetable` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 78 | 78. Assignments & Homework | `/teacher/assignments` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 79 | 79. Study Material Upload | `/teacher/study-material` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 80 | 80. Marks Entry | `/teacher/marks-entry` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 81 | 81. Student List & Profile | `/teacher/students` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 82 | 82. Apply Leave & Leave History | `/teacher/leave` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 83 | 83. Messages & Notices | `/teacher/messages` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 84 | 84. Teacher My Profile | `/teacher/profile` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| T01 | Teacher Holidays (New) | `/teacher/holidays` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |

### 4.4 Student Portal Screens (13 screens — Contact sheets: `qa-screenshots/student/_sheet-1.png`, `_sheet-2.png`)

| # | Screen | Route | Data Source | HTTP | Viewports (1440 / 768 / 390) | Result | Issue / Note |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 85 | 85. Student Dashboard | `/student` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 86 | 86. Student My Profile | `/student/profile` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 87 | 87. My Attendance | `/student/attendance` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 88 | 88. Student Timetable | `/student/timetable` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 89 | 89. Homework & Assignments | `/student/homework` | REAL DB | 200 | OK (0 overflow) | **PASS** | Submits filename string only; does not upload File binary to Storage bucket |
| 90 | 90. Student Study Material | `/student/study-material` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 91 | 91. Exam Schedule | `/student/exams` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 92 | 92. Results & Report Card | `/student/results` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 93 | 93. Student Fees & Payments | `/student/fees` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 94 | 94. Student Library | `/student/library` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 95 | 95. Student Notices & Events | `/student/notices` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 96 | 96. Student Messages | `/student/messages` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| ST01 | Student Holidays (New) | `/student/holidays` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |

### 4.5 Parent Portal Screens (10 screens — Contact sheets: `qa-screenshots/parent/_sheet-1.png`, `_sheet-2.png`)

| # | Screen | Route | Data Source | HTTP | Viewports (1440 / 768 / 390) | Result | Issue / Note |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 97 | 97. Parent Dashboard | `/parent` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 98 | 98. Child Switcher | `/parent/children` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 99 | 99. Child Attendance | `/parent/attendance` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 100 | 100. Child Results | `/parent/results` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 101 | 101. Fees & Online Payment | `/parent/fees` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 102 | 102. Homework Status | `/parent/homework` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 103 | 103. Teacher Communication | `/parent/messages` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 104 | 104. Parent Notices & Events | `/parent/notices` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 105 | 105. Apply Leave for Child | `/parent/leave` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| PA01 | Parent Holidays (New) | `/parent/holidays` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |

### 4.6 Staff & Ops Screens (Librarian STF-011) (7 screens — Contact sheet: `qa-screenshots/staff/_sheet-1.png`)

| # | Screen | Route | Data Source | HTTP | Viewports (1440 / 768 / 390) | Result | Issue / Note |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| SF01 | Staff: Library Catalog | `/admin/library/books` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| SF02 | Staff: Issue & Return | `/admin/library/circulation` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| SF03 | Staff: Members & Fines | `/admin/library/members` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| SF04 | Staff: Staff Directory | `/admin/staff` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| SF05 | Staff: Staff Attendance | `/admin/staff/attendance` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| SF06 | Staff: Payroll & Slips | `/admin/staff/payroll` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| SF07 | Staff: Salary Slip Print | `/admin/staff/salary-slip` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |

### 4.7 Common Utility Screens (5 screens — Contact sheet: `qa-screenshots/common/_sheet-1.png`)

| # | Screen | Route | Data Source | HTTP | Viewports (1440 / 768 / 390) | Result | Issue / Note |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 106 | 106. Notifications Center | `/notifications` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 107 | 107. My Profile & Account Settings | `/account` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 108 | 108. Search Results | `/search` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |
| 109 | 109. 404 / Error / Access Denied | `/status-errors` | STATIC ARRAY | 200 | OK (0 overflow) | **PASS** | Ignores ?reason=suspended query param (renders generic 404/403/500 showcase) |
| 110 | 110. Help / Support | `/help` | REAL DB | 200 | OK (0 overflow) | **PASS** | None |

### 4.8 Security & Error State Screens (2 screens — Contact sheet: `qa-screenshots/security/_sheet-1.png`)

| # | Screen | Route | Data Source | HTTP | Viewports (1440 / 768 / 390) | Result | Issue / Note |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| S01 | 403 Access Denied Page | `/403` | STATIC ARRAY | 200 | OK (0 overflow) | **PASS** | None |
| S02 | 500 Error Page | `/500` | STATIC ARRAY | 500 | OK (0 overflow) | **FAIL** | HTTP=500, console=1, pageErr=0 |

### 4.9 Blocked Roles & Screens (Unseeded Accounts in Supabase Auth)

| Role / Scope | Screens / Route | Status | Reason |
| :--- | :--- | :--- | :--- |
| Super Admin (MFA) | `111. Platform Dashboard` (`/platform`) | **BLOCKED** | No `super_admin` user or TOTP MFA credentials seeded in `auth.users` / `public.profiles` |
| Super Admin (MFA) | `112. Schools Directory` (`/platform/schools`) | **BLOCKED** | No `super_admin` user or TOTP MFA credentials seeded in `auth.users` / `public.profiles` |
| Super Admin (MFA) | `113. Create School Wizard + Handover (118)` (`/platform/schools/new`) | **BLOCKED** | No `super_admin` user or TOTP MFA credentials seeded in `auth.users` / `public.profiles` |
| Super Admin (MFA) | `114. School Detail (Overview/Usage/Billing/Modules/Users/Audit/Support)` (`/platform/schools/[id]`) | **BLOCKED** | No `super_admin` user or TOTP MFA credentials seeded in `auth.users` / `public.profiles` |
| Super Admin (MFA) | `115. Plans & Pricing Editor` (`/platform/plans`) | **BLOCKED** | No `super_admin` user or TOTP MFA credentials seeded in `auth.users` / `public.profiles` |
| Super Admin (MFA) | `116. Subscriptions Manager` (`/platform/subscriptions`) | **BLOCKED** | No `super_admin` user or TOTP MFA credentials seeded in `auth.users` / `public.profiles` |
| Super Admin (MFA) | `117. Invoices & Payments` (`/platform/invoices`) | **BLOCKED** | No `super_admin` user or TOTP MFA credentials seeded in `auth.users` / `public.profiles` |
| Super Admin (MFA) | `117p. Invoice Print View` (`/platform/invoices/[id]/print`) | **BLOCKED** | No `super_admin` user or TOTP MFA credentials seeded in `auth.users` / `public.profiles` |
| Super Admin (MFA) | `119. Platform Announcements` (`/platform/announcements`) | **BLOCKED** | No `super_admin` user or TOTP MFA credentials seeded in `auth.users` / `public.profiles` |
| Super Admin (MFA) | `120. Support Tickets` (`/platform/tickets`) | **BLOCKED** | No `super_admin` user or TOTP MFA credentials seeded in `auth.users` / `public.profiles` |
| Super Admin (MFA) | `121. Platform Audit Logs` (`/platform/audit-logs`) | **BLOCKED** | No `super_admin` user or TOTP MFA credentials seeded in `auth.users` / `public.profiles` |
| Super Admin (MFA) | `122. Platform Settings & Demo Reset` (`/platform/settings`) | **BLOCKED** | No `super_admin` user or TOTP MFA credentials seeded in `auth.users` / `public.profiles` |
| Super Admin (MFA) | `123. Super Admin TOTP MFA Gate` (`/platform/mfa`) | **BLOCKED** | No `super_admin` user or TOTP MFA credentials seeded in `auth.users` / `public.profiles` |
| Principal | Admin/Academic portal | **BLOCKED** | No `principal` role account seeded in `public.profiles` (`isSchoolAdminRole` code supports it) |
| Staff (`accountant`, `transport`, `hostel`, `receptionist`) | Sub-role scoped `/admin/fees/*`, `/admin/transport/*`, `/admin/hostel/*`, `/admin/students/*` | **BLOCKED** | Only `librarian` (`STF-011`) has a seeded login in `auth.users`/`profiles`; `STF-012`–`STF-015` exist only in `staff_members` |

---

## 5. Consolidated Bug List (By Severity)

### P0 — Blocks Selling / Pilot Launch

1. **`[P0-1]` Admin Dashboard Shows Hardcoded Static Numbers Across All Schools (`src/app/admin/page.tsx`, `src/services/school.service.ts`)**
   - **Steps to Reproduce:** Log in as any school admin (even a newly onboarded school or `TENANTA-ADM-01`) and open `/admin`.
   - **Expected:** Live counts for that tenant school's enrolled students, teachers/staff, today's attendance %, YTD fee collections, notices, and recent transactions.
   - **Actual:** Hardcodes `2,480` Students, `184` Teachers & Staff, `95.4%`, `₹1.84 Cr`, `AcademicService.getDashboardTrend()` static monthly series, and dummy table rows (`Aarav Sharma (RCP-4410)`, `Naina Kulkarni (ENQ-902)`).

2. **`[P0-2]` Suspended School Redirect Renders Generic Error Showcase Instead of Suspension Notice (`src/app/status-errors/page.tsx`)**
   - **Steps to Reproduce:** Set a school's `schools.status` to `'suspended'` and sign in / navigate to `/admin`.
   - **Expected:** Clean tenant-friendly notice explaining that the school workspace is suspended/paused for billing and blocking portal chrome.
   - **Actual:** `src/lib/supabase/proxy.ts` redirects to `/status-errors?reason=suspended`, which ignores `reason` and renders the Admin sidebar shell + generic `404`, `403`, `500` showcase cards.

3. **`[P0-3]` Missing Seeded QA/Pilot Test Accounts for Super Admin (MFA), Principal, and 4 Staff Sub-Roles**
   - **Steps to Reproduce:** Inspect `auth.users` / `public.profiles` in Supabase `gvmwlleuzzfljmejmtnd`.
   - **Expected:** Valid test login accounts for `super_admin` (with TOTP MFA), `principal`, and `staff` sub-roles (`accountant`, `transport`, `hostel`, `receptionist`).
   - **Actual:** Only 7 accounts exist (`admin`, `teacher`, `student`, `parent`, `staff/librarian`, `TENANTA`, `TENANTB`).

### P1 — Major Functional & Spec Gaps

4. **`[P1-1]` Hardcoded Static Analytics on 3 Admin Report Pages (`src/app/admin/attendance/reports/page.tsx`, `src/app/admin/fees/reports/page.tsx`, `src/app/admin/exams/analytics/page.tsx`)**
   - **Steps to Reproduce:** Visit `/admin/attendance/reports`, `/admin/fees/reports`, or `/admin/exams/analytics` after recording real attendance, fee receipts, or exam marks.
   - **Expected:** Live Supabase-aggregated reports (and Attendance Reports honoring the rule that scheduled holidays are never counted as absent).
   - **Actual:** All three screens display hardcoded static KPI cards and static table rows (e.g., `2,366 / 2,480`, `₹1.84 Cr`, `97.8%` / `Ananya Verma`).

5. **`[P1-2]` No UI Trigger for Fee Refunds (`src/app/admin/fees/*` vs `issueFeeRefundAction`)**
   - **Steps to Reproduce:** Collect a fee in `/admin/fees/collect` and search `/admin/fees/collect`, `/admin/fees/receipt`, `/admin/fees/defaulters`, `/admin/fees/reports` for a refund action.
   - **Expected:** Ability for Admin/Accountant to initiate an audited fee refund from the UI.
   - **Actual:** `issueFeeRefundAction` exists in `src/app/actions/academics-finance.actions.ts`, but no UI page calls or exposes it.

6. **`[P1-3]` Printable Fee Receipt Ignores Receipt Selection & Hardcodes Waiver Label (`src/app/admin/fees/receipt/page.tsx`)**
   - **Steps to Reproduce:** Click an older receipt on `/admin/fees/collect` or open `/admin/fees/receipt` after collecting a payment with `₹0` discount.
   - **Expected:** Renders the chosen receipt by `?id=`/`?receipt=` and reflects actual concession description/amount.
   - **Actual:** Always displays `all[0]` (`FinanceService.listTransactions()[0]`) and hardcodes label `"Merit / Sibling Scholarship Waiver (10%)"` even when `tx.discount` is `0`.

7. **`[P1-4]` Report Cards & Student ID Cards Missing QR Verification `/verify/[token]` Links (`src/app/admin/exams/report-card/page.tsx`, `src/app/admin/students/id-cards/page.tsx`)**
   - **Steps to Reproduce:** Open `/admin/exams/report-card` or `/admin/students/id-cards`.
   - **Expected:** Printable Report Cards and ID Cards include a revocable QR `/verify/[token]` verification URL (plus tenant school name & dynamic class options on ID cards).
   - **Actual:** Only `/admin/documents` creates/displays `/verify/[token]`. Report Card print view has no verification link; ID Card hardcodes `GREENWOOD ACADEMY`, dummy barcode `"|||| || |||| |||"`, and static `Class 10–A (40 Students)` options.

8. **`[P1-5]` Student Homework FileUpload Only Saves Filename String, Not Actual File (`src/app/student/homework/page.tsx`)**
   - **Steps to Reproduce:** Open `/student/homework`, attach a PDF via `<FileUpload>`, and click `Submit Assignment`.
   - **Expected:** Binary file uploaded to private `study-material` Supabase Storage bucket and linked to `homework_submissions`.
   - **Actual:** `onFileSelected={(name) => setFileName(name)}` discards the `File` object and submits `submissionText: "<filename> — <note>"` only.

### P2 — Minor Polish & UX Gaps

9. **`[P2-1]` `/500` Route Returns HTTP 500 During Synthetic Route Crawl (`src/app/500/page.tsx`)**
   - Direct navigation to `/500` emits HTTP `500` and 1 console resource error.

10. **`[P2-2]` Teacher Leave History Table Omits `Reason` Column (`src/app/teacher/leave/page.tsx`)**
    - Teachers submitting multiple requests can see `Dates | Type | Days | Substitute | Status`, but not the submitted `Reason` text.

11. **`[P2-3]` Teacher Assignments Form Defaults Target Class to `clsOpts[0]` Regardless of Student/Subject Mapping (`src/app/teacher/assignments/page.tsx`)**
    - Teachers clicking `Publish Homework` without manually changing `Target Class` assign homework to `clsOpts[0]` instead of their primary mapped class (`Class 10`).

---

## 6. Screenshot & Contact Sheet Index

- `qa-screenshots/public/` (`01–06`, `P02–P12`, `M01–M05`, `V01-qr-verify.png`, plus `_sheet-1.png`..`_sheet-3.png`)
- `qa-screenshots/security/` (`S01-page-403.png`, `S02-page-500.png`, `S03-suspended-school.png`, `_sheet-1.png`)
- `qa-screenshots/admin/` (69 `1440px` + 10 `-390.png` key mobile screenshots + `_sheet-1.png`..`_sheet-8.png`)
- `qa-screenshots/teacher/` (12 `1440px` + 4 `-390.png` + `_sheet-1.png`, `_sheet-2.png`)
- `qa-screenshots/student/` (13 `1440px` + 4 `-390.png` + `_sheet-1.png`, `_sheet-2.png`)
- `qa-screenshots/parent/` (10 `1440px` + 4 `-390.png` + `_sheet-1.png`, `_sheet-2.png`)
- `qa-screenshots/staff/` (7 `1440px` + 4 `-390.png` + `_sheet-1.png`)
- `qa-screenshots/common/` (5 `1440px` + 2 `-390.png` + `_sheet-1.png`)
