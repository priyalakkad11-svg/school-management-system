# EduCore Platform Owner Operations Runbook

## 1. Provisioning a New School (`/platform/schools/new`)
1. Complete the 4-step wizard (School Details, Academic Classes, INR Student-Slab Plan + Billing Cycle, Admin Account).
2. `createSchoolAtomicAction` runs as a single server transaction creating school settings, RBAC roles, academic year, classes/sections, subscription, invoice, and the first `school_admin` account.
3. Print or copy credentials ONCE from the **Credential Handover Sheet** (`Screen 118`). Temporary passwords are never stored in plaintext or audit logs; the School Admin is forced through `/setup-password` on first login.

## 2. Subscription Lifecycle & Billing
- **States:** `trial` -> `active` -> `past_due` -> `read_only` -> `suspended` -> `cancelled`.
- When a subscription enters `read_only` or `suspended`, both route guards and the database helper `school_allows_write()` block tenant writes while displaying a clear billing notice banner.
- Reconcile UPI / NEFT / Cash / Cheque receipts on `/platform/invoices`; gapless financial-year GST invoices (`EC/FYXX-XX/NNNN`) and mid-cycle proration/credit notes are generated automatically.

## 3. Support Access ("View as School")
- Open `/platform/schools/[id]` -> **Support Access** tab.
- Provide an explicit support reason and expiry window (`15m–4h`). Support sessions are read-only by default, logged in `audit_logs`, and show a persistent top banner until ended.

## 4. Retention, Health & Compliance
- **Health Check:** Monitor `GET /api/health` (HTTP `200` healthy / `503` degraded).
- **Rate-Limit Cleanup:** Run SQL `SELECT public.reset_expired_auth_rate_limits();` periodically to clear unlocked rate-limit buckets.
- **Soft-Delete Retention Preview:** Run `SELECT public.get_retention_candidates(90);` to inspect soft-deleted records past the 90-day retention window.
- **School Offboarding Export:** Export a complete tenant archive JSON via `/admin/system-settings` or `exportSchoolComplianceArchiveAction()` prior to marking a tenant `cancelled`.
