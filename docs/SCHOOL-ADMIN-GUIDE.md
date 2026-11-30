# EduCore School Admin Quick-Start Guide

## 1. First-Time Login & Security
1. Open `/login` and enter your **School Code**, **User ID** (`ADM-...`), and temporary password from your Credential Handover sheet.
2. Complete `/setup-password` to set a strong permanent password (at least 8 characters with uppercase, number, and symbol).
3. Follow the persisted setup checklist at `/admin/setup/onboarding`.

## 2. Academic & Campus Configuration
1. **School Profile (`/admin/setup/school-profile`):** Verify school name, board affiliation, contact details, timezone (`Asia/Kolkata`), and upload your school crest/logo.
2. **Academic Year & Classes (`/admin/setup/academic-years`, `/admin/setup/classes`):** Confirm the active session, classes (Nursery–Class 12), section capacities, class teachers, and subject mappings.
3. **Bulk Import (`/admin/students/bulk-import`):** Download the CSV/XLSX template, upload `5,000+` students, guardians, teachers, or staff with dry-run validation preview and row-level error reporting.
4. **Credentials (`/admin/setup/credentials`):** Generate student/teacher/parent login slips per class and hand out one-time activation credentials.

## 3. Daily School Operations
- **Attendance (`/admin/attendance/students`):** Mark daily attendance within the configured edit lock window; absent alerts queue automatically to guardians.
- **Fees & Receipts (`/admin/fees/structure`, `/admin/fees/collect`):** Configure per-class fee heads, scholarships/concessions, collect Cash/UPI/Bank payments with gapless FY receipt numbers, and track defaulters.
- **Exams & Report Cards (`/admin/exams/marks-entry`, `/admin/exams/results`):** Enter marks, publish results (automatically locking marksheets), and generate QR-verifiable report cards and Transfer Certificates (`/verify/[token]`).
- **Public Microsite (`/s/<YOUR_SCHOOL_CODE>`):** Notices marked Public and campus calendar holidays automatically publish to your school's SEO microsite.
