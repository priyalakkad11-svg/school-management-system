"use client";

import Link from "next/link";
import { ExternalLink, QrCode, ShieldCheck } from "lucide-react";

export function VerificationQrBlock({
  token,
  referenceCode,
  compact = false,
}: {
  token: string;
  referenceCode?: string;
  compact?: boolean;
}) {
  const verifyPath = `/verify/${token}`;
  const shortCode = token.slice(0, 8).toUpperCase();

  return (
    <div
      className={
        compact
          ? "w-full rounded-md border border-line bg-subtle/60 px-2.5 py-2 flex items-center justify-between gap-2 text-left"
          : "rounded-lg border border-line bg-subtle/50 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
      }
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="w-8 h-8 rounded-md bg-surface border border-line text-ink inline-flex items-center justify-center shrink-0">
          <QrCode className="w-5 h-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <div className="text-[11px] font-semibold text-ink flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-success shrink-0" aria-hidden="true" />
            <span>QR Verified • {shortCode}</span>
          </div>
          <div className="text-[11px] text-ink-muted font-mono truncate">
            {referenceCode ? `${referenceCode} • ` : ""}/verify/{shortCode}…
          </div>
        </div>
      </div>

      <Link
        href={verifyPath}
        className="text-xs font-semibold text-brand hover:underline inline-flex items-center gap-1 shrink-0"
      >
        <span>Verify</span>
        <ExternalLink className="w-3 h-3" aria-hidden="true" />
      </Link>
    </div>
  );
}
