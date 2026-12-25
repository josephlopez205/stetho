"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useDemoUser } from "@/lib/demoSession";

/** Sends signed-out visitors to the demo sign-in page and back here afterwards. A browser-side
 *  redirect for the demo only: it does not protect the page or the API. */
export default function RequireSignIn({ children }: { children: ReactNode }) {
  const user = useDemoUser();
  const router = useRouter();

  useEffect(() => {
    if (user === null) {
      const here = window.location.pathname + window.location.search;
      router.replace(`/login/?next=${encodeURIComponent(here)}`);
    }
  }, [user, router]);

  if (!user) {
    return (
      <main className="mx-auto max-w-[1200px] px-4 py-16 sm:px-8">
        <p role="status" className="m-0 font-serif text-[20px] italic text-muted">
          {user === null ? "Taking you to sign in…" : "Loading…"}
        </p>
      </main>
    );
  }
  return <>{children}</>;
}
