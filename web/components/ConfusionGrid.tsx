import { ABBR, ORGANS, type AuditRow } from "@/lib/api";

/** Table 2: label given against label heard, for this batch. Off-diagonal cells filter the queue. */
export default function ConfusionGrid({ rows, onFilter }: { rows: AuditRow[]; onFilter: (given: string, heard: string) => void }) {
  const count = (g: string, p: string) => rows.filter((r) => r.given_label === g && r.predicted_label === p).length;
  return (
    <figure className="m-0">
      <figcaption className="font-serif text-[28px] leading-tight">Table 2. Given against heard</figcaption>
      <p className="mb-3 mt-1 text-[13px] text-muted">Rows: label given. Columns: what Stetho hears. Circled numbers are disagreements; click one to list them.</p>
      <div role="grid" aria-label="Confusion between given and heard labels" className="grid gap-[2px] font-mono text-[11px]" style={{ gridTemplateColumns: "28px repeat(11, minmax(0, 1fr))" }}>
        <span />
        {ABBR.map((a, i) => <span key={a} title={ORGANS[i]} className="text-center text-muted">{a}</span>)}
        {ORGANS.map((g, gi) => (
          <div key={g} role="row" className="contents">
            <span role="rowheader" title={g} className="self-center text-muted">{ABBR[gi]}</span>
            {ORGANS.map((p) => {
              const n = count(g, p);
              if (g !== p && n > 0) {
                return (
                  <button key={p} role="gridcell" type="button" onClick={() => onFilter(g, p)} aria-label={`${g} heard as ${p}: ${n}`}
                    className="aspect-square cursor-pointer rounded-full border-2 border-pen bg-transparent p-0 font-semibold text-pen hover:bg-pen hover:text-sheet">{n}</button>
                );
              }
              return (
                <span key={p} role="gridcell" className="grid aspect-square place-items-center text-sheet"
                  style={{ background: n ? "var(--color-teal)" : "var(--color-wash)" }}>{n || ""}</span>
              );
            })}
          </div>
        ))}
      </div>
    </figure>
  );
}
