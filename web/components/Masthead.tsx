"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/check/", label: "Check a slice" },
  { href: "/audit/", label: "Audit a batch" },
  { href: "/model-card/", label: "Model card" },
];

export default function Masthead() {
  const path = usePathname();
  return (
    <header className="no-print mx-auto max-w-[1200px] px-4 pt-6 sm:px-10">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-3">
        <Link href="/" className="font-serif text-[34px] font-semibold tracking-tight text-ink no-underline hover:text-ink">Stetho</Link>
        <nav aria-label="Main" className="flex flex-wrap gap-x-6 gap-y-2 font-sans text-[15px]">
          {LINKS.map((l) => {
            const active = path?.startsWith(l.href.replace(/\/$/, ""));
            return (
              <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined}
                className={`no-underline ${active ? "text-ink underline decoration-pen decoration-2 underline-offset-[6px]" : "text-muted hover:text-ink"}`}>
                {l.label}
              </Link>
            );
          })}
        </nav>
      </div>
      <div className="anim-rule mt-4 h-[2px] bg-ink" />
    </header>
  );
}
