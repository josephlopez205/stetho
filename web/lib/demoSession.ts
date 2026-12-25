"use client";

import { useSyncExternalStore } from "react";

/* A look-only sign-in. Nothing is checked and nothing is sent to a server: the name typed on
   /login is kept in this tab's sessionStorage so the menu can greet the visitor, and the tool
   pages redirect to /login until it is set. It protects nothing; the API stays open. */

const KEY = "stetho-demo-user";
const EVENT = "stetho-demo-session";

function read(): string | null {
  try { return sessionStorage.getItem(KEY); } catch { return null; }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => { window.removeEventListener(EVENT, onChange); window.removeEventListener("storage", onChange); };
}

export function signIn(name: string) {
  try { sessionStorage.setItem(KEY, name); } catch { /* private mode: stays signed out */ }
  window.dispatchEvent(new Event(EVENT));
}

export function signOut() {
  try { sessionStorage.removeItem(KEY); } catch { /* nothing to clear */ }
  window.dispatchEvent(new Event(EVENT));
}

/** The demo user's name, null when signed out, or undefined before the browser has been read
 *  (during the static render), so callers can wait instead of flashing the wrong state. */
export function useDemoUser(): string | null | undefined {
  return useSyncExternalStore(subscribe, read, () => undefined);
}

/** Only same-site paths are accepted as a place to return to after signing in. */
export function safeNext(raw: string | null, fallback = "/audit/"): string {
  return raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : fallback;
}
