import type { ReactNode } from "react";

/** A ruled disclosure holding exact numbers and technical terms behind plain-language copy. */
export default function Details({ title = "How this was worked out", className = "", children }: {
  title?: string; className?: string; children: ReactNode;
}) {
  return (
    <details className={`group border-y border-rule py-3 ${className}`}>
      <summary className="flex min-h-7 cursor-pointer list-none items-center gap-2 text-[15px] font-medium [&::-webkit-details-marker]:hidden">
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" className="transition-transform group-open:rotate-90">
          <path d="M3 1.5L7 5L3 8.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {title}
      </summary>
      <div className="pt-3 text-[14px] leading-relaxed text-body">{children}</div>
    </details>
  );
}
