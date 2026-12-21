"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/audit/", label: "Review labels" },
  { href: "/check/", label: "Check one image" },
  { href: "/model-card/", label: "About the models" },
];

export default function Masthead() {
  const path = usePathname();
  return (
    <header className="no-print border-b border-ink">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-baseline gap-x-10 gap-y-1 px-4 py-4 sm:px-8">
        <Link href="/" className="font-serif text-[30px] tracking-[-0.01em] text-ink no-underline hover:text-ink">Stetho</Link>
        <nav aria-label="Main" className="flex flex-auto flex-wrap gap-x-7 text-[15px]">
          {LINKS.map((l) => {
            const active = path?.startsWith(l.href.replace(/\/$/, ""));
            return (
              <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined}
                className={`py-2.5 text-ink ${active ? "underline decoration-1 underline-offset-[6px]" : "no-underline hover:underline hover:underline-offset-[6px]"}`}>
                {l.label}
              </Link>
            );
          })}
        </nav>
        <p className="m-0 text-[13px] text-muted">For checking dataset labels. Not for diagnosis or patient care.</p>
      </div>
    </header>
  );
}
