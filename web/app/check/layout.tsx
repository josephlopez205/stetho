import RequireSignIn from "@/components/RequireSignIn";

/** The tool pages ask for the demo sign-in first. Browser-side only; it protects nothing. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <RequireSignIn>{children}</RequireSignIn>;
}
