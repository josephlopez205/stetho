import { ABBR, ORGANS, type AuditRow } from "@/lib/api";

/** Given label against the model's reading for this batch. The diagonal agrees; off-diagonal
 *  cells are buttons that filter the queue to those slices. */
export default function ConfusionGrid({ rows, active, onFilter }: {
  rows: AuditRow[]; active: [string, string] | null; onFilter: (given: string, read: string) => void;
}) {
  const count = (g: string, p: string) => rows.filter((r) => r.given_label === g && r.predicted_label === p).length;
  return (
    <div className="overflow-x-auto">
      <div role="grid" aria-label="Given label against the model's reading"
        className="grid w-max gap-[2px] font-mono text-[12px]" style={{ gridTemplateColumns: "40px repeat(11, 36px)" }}>
        <span />
        {ABBR.map((a, i) => <span key={a} title={ORGANS[i]} className="pb-1 text-center text-muted">{a}</span>)}
        {ORGANS.map((g, gi) => (
          <div key={g} role="row" className="contents">
            <span role="rowheader" title={g} className="self-center text-muted">{ABBR[gi]}</span>
            {ORGANS.map((p) => {
              const n = count(g, p);
              if (g !== p && n > 0) {
                const on = active?.[0] === g && active?.[1] === p;
                return (
                  <button key={p} role="gridcell" type="button" onClick={() => onFilter(g, p)} aria-pressed={on}
                    aria-label={`${n} labelled ${g} that the model reads as ${p}`}
                    className={`h-9 w-9 cursor-pointer border-0 p-0 font-medium ${on ? "bg-ink text-paper" : "bg-pen-tint text-pen-deep hover:bg-pen hover:text-sheet"}`}>{n}</button>
                );
              }
              return (
                <span key={p} role="gridcell" aria-label={n ? `${n} labelled ${g}, read as ${p}` : undefined}
                  className={`grid h-9 w-9 place-items-center ${g === p && n ? "bg-teal-tint text-teal-deep" : "bg-wash/60"}`}>{n || ""}</span>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
