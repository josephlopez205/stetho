"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import Notice from "@/components/Notice";
import { safeNext, signIn, signOut, useDemoUser } from "@/lib/demoSession";

type Errors = { name?: string; password?: string };

const field = "min-h-12 w-full rounded-[3px] border bg-sheet px-3 text-[16px] text-ink";

/** A look-only sign-in page. It checks only that both fields are filled in; nothing is sent to a
 *  server, and the tool pages it unlocks are not protected (see lib/demoSession.ts). */
export default function LoginPage() {
  const user = useDemoUser();
  const router = useRouter();
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const nameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  function next() {
    return safeNext(new URLSearchParams(window.location.search).get("next"));
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const found: Errors = {};
    if (!name.trim()) found.name = "Enter your name or email.";
    if (!password) found.password = "Enter a password. Any password works in this demo.";
    setErrors(found);
    if (found.name) return nameRef.current?.focus();
    if (found.password) return passwordRef.current?.focus();
    signIn(name.trim());
    setPassword("");
    router.replace(next());
  }

  return (
    <main className="mx-auto max-w-[1200px] px-4 pb-24 sm:px-8">
      <div className="flex flex-wrap items-start gap-x-16 gap-y-10 pt-12">
        <section aria-labelledby="signin" className="min-w-0 flex-[1_1_380px]">
          <h1 id="signin" className="m-0 font-serif text-[clamp(40px,5vw,64px)] font-normal leading-none">Sign in</h1>
          <p className="mb-0 mt-4 max-w-[46ch] text-[17px] leading-relaxed text-body">
            Sign in to review labels and check single images. The home page and{" "}
            <Link href="/model-card/">About the models</Link> are open to everyone.
          </p>
          <div className="mt-8 max-w-[46ch]">
            <Notice tone="ink" title="This is a demo sign-in">
              Nothing you type is checked or sent anywhere, and signing in does not protect the tools or your uploads.
              Do not use a real password. Images are still read in memory and never stored.
            </Notice>
          </div>
        </section>

        <section aria-label="Sign-in form" className="min-w-0 flex-[1_1_420px]">
          {user ? (
            <div className="border-y border-ink py-6">
              <p className="m-0 font-serif text-[24px] leading-snug">You are signed in as {user}.</p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link href="/audit/" className="btn btn-solid">Review labels</Link>
                <Link href="/check/" className="btn btn-outline">Check one image</Link>
                <button type="button" onClick={signOut} className="btn btn-quiet underline underline-offset-[3px]">Sign out</button>
              </div>
            </div>
          ) : (
            <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5 border-y border-ink py-6">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="name" className="text-[14px] font-medium">Name or email</label>
                <input ref={nameRef} id="name" type="text" autoComplete="username" value={name}
                  onChange={(e) => { setName(e.target.value); if (errors.name) setErrors((x) => ({ ...x, name: undefined })); }}
                  aria-invalid={!!errors.name} aria-describedby={errors.name ? "name-error" : undefined}
                  className={`${field} ${errors.name ? "border-pen" : "border-ink"}`} />
                {errors.name && <p id="name-error" className="m-0 text-[14px] text-pen">{errors.name}</p>}
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="password" className="text-[14px] font-medium">Password</label>
                <div className="flex gap-2">
                  <input ref={passwordRef} id="password" type={show ? "text" : "password"} autoComplete="off" value={password}
                    onChange={(e) => { setPassword(e.target.value); if (errors.password) setErrors((x) => ({ ...x, password: undefined })); }}
                    aria-invalid={!!errors.password} aria-describedby={errors.password ? "password-error password-hint" : "password-hint"}
                    className={`${field} min-w-0 flex-auto ${errors.password ? "border-pen" : "border-ink"}`} />
                  <button type="button" onClick={() => setShow((v) => !v)} aria-pressed={show} aria-controls="password"
                    className="btn btn-outline min-h-12 w-[76px] shrink-0">{show ? "Hide" : "Show"}</button>
                </div>
                {errors.password && <p id="password-error" className="m-0 text-[14px] text-pen">{errors.password}</p>}
                <p id="password-hint" className="m-0 text-[13px] text-muted">Any password works. It is never stored or sent.</p>
              </div>

              <button type="submit" className="btn btn-solid min-h-12 self-start px-6 text-[16px]">Sign in</button>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
