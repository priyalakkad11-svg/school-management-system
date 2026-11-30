# EduCore Multi-School SaaS — Deployment Guide

## 1. Prerequisites
- Node.js `>= 24.0.0` and `pnpm >= 12.0.0`
- Single Supabase project (PostgreSQL + Auth + Storage)
- HTTPS hosting target (Vercel, Fly.io, or container host supporting Next.js 16)

## 2. Environment Variables (`.env.local` or Host Secrets)
Required:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server-only — NEVER prefix with `NEXT_PUBLIC_`)
- `NEXT_PUBLIC_SITE_URL` (canonical production HTTPS domain, e.g. `https://app.educore.in`)
- `SUPER_ADMIN_EMAIL` (owner email for initial Super Admin bootstrap)

Optional (Live Adapters):
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` (live email delivery for notices, fee receipts & password setup links; without these, outbound messages record cleanly in `communication_logs`)

## 3. Database Migrations & Seed Order
1. Apply all migrations in `supabase/migrations/` sequentially (`20261128*` through `20261128162000_ops_cleanup_and_purge.sql`).
2. Verify Row-Level Security & tenant isolation:
   ```bash
   pnpm test:rls
   pnpm test:tenant
   ```
3. Bootstrap the platform Super Admin account (prompts for password interactively in terminal):
   ```bash
   pnpm seed:superadmin
   ```
4. Sign in at `/login` and enroll a TOTP Authenticator app immediately at `/platform/mfa` (`AAL2` required for all `/platform/*` routes).

## 4. Build & Production Gates
Before promoting any release:
```bash
pnpm check:mocks
pnpm check:toasts
pnpm check:tokens
pnpm typecheck
pnpm lint --max-warnings 0
pnpm build
pnpm test:e2e
```
Verify health probe post-deploy: `GET /api/health` must return HTTP `200` with `{"ok":true,"database":"connected"}`.
