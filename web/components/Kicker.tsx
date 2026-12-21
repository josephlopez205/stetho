export default function Kicker({ children, color = "teal" }: { children: React.ReactNode; color?: "teal" | "pen" }) {
  return <p className={`m-0 font-mono text-[13px] uppercase tracking-[.12em] ${color === "pen" ? "text-pen" : "text-teal"}`}>{children}</p>;
}
