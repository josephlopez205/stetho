/** An editor's-note box for errors and caveats. */
export default function Notice({ title = "Editor's note", children, tone = "pen" }: {
  title?: string; children: React.ReactNode; tone?: "pen" | "teal";
}) {
  const color = tone === "pen" ? "var(--color-pen)" : "var(--color-teal)";
  return (
    <aside role={tone === "pen" ? "alert" : "note"} className="border-2 p-5" style={{ borderColor: color }}>
      <p className="m-0 font-mono text-[13px] font-medium uppercase" style={{ color }}>{title}</p>
      <div className="mt-2 font-serif text-lg leading-snug">{children}</div>
    </aside>
  );
}
