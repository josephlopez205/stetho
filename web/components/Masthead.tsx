"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut, useDemoUser } from "@/lib/demoSession";

const LINKS = [
  { href: "/audit/", label: "Review labels" },
  { href: "/check/", label: "Check one image" },
  { href: "/model-card/", label: "About the models" },
];

const navLink = "py-2.5 text-ink";

export default function Masthead() {
  const path = usePathname();
  const router = useRouter();
  const user = useDemoUser();
  const onTool = path?.startsWith("/audit") || path?.startsWith("/check");

  function leave() {
    if (path?.startsWith("/audit") && !window.confirm("Sign out? Any review answers you have not downloaded will be lost.")) return;
    signOut();
    if (onTool) router.push("/");
  }

  return (
    <header className="no-print border-b border-ink">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-baseline gap-x-10 gap-y-1 px-4 py-4 sm:px-8">
        <Link href="/" className="font-serif text-[30px] tracking-[-0.01em] text-ink no-underline hover:text-ink">Stetho</Link>
        <nav aria-label="Main" className="flex flex-auto flex-wrap items-baseline gap-x-7 text-[15px]">
          {LINKS.map((l) => {
            const active = path?.startsWith(l.href.replace(/\/$/, ""));
            return (
              <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined}
                className={`${navLink} ${active ? "underline decoration-1 underline-offset-[6px]" : "no-underline hover:underline hover:underline-offset-[6px]"}`}>
                {l.label}
              </Link>
            );
          })}
          {/* Signed-in state; empty until the browser has been read, so it does not flash. */}
          <span className="flex items-baseline gap-x-3 sm:ml-auto">
            {user === null && (
              <Link href="/login/" aria-current={path?.startsWith("/login") ? "page" : undefined}
                className={`${navLink} ${path?.startsWith("/login") ? "underline decoration-1 underline-offset-[6px]" : "no-underline hover:underline hover:underline-offset-[6px]"}`}>
                Sign in
              </Link>
            )}
            {user && (
              <>
                <span className="max-w-[24ch] truncate text-muted" title={user}>{user}</span>
                <button type="button" onClick={leave} className="link-btn min-h-0 py-2.5 text-[15px] text-ink">Sign out</button>
              </>
            )}
          </span>
        </nav>
        <p className="m-0 text-[13px] text-muted">For checking dataset labels. Not for diagnosis or patient care.</p>
      </div>
    </header>
  );
}
