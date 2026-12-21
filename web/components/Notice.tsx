/** A ruled block for errors and warnings. */
export default function Notice({ title, children, tone = "pen" }: {
  title?: string; children: React.ReactNode; tone?: "pen" | "ink";
}) {
  const color = tone === "pen" ? "var(--color-pen)" : "var(--color-ink)";
  return (
    <aside role={tone === "pen" ? "alert" : "note"} className="border-y py-3" style={{ borderColor: color }}>
      {title && <p className="m-0 text-[14px] font-medium" style={{ color }}>{title}</p>}
      <div className="mt-1 text-[15px] leading-relaxed text-body">{children}</div>
    </aside>
  );
}
