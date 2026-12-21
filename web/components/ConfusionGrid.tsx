import { ORGANS, type AuditRow } from "@/lib/api";
import { organName } from "@/lib/words";

/** Your labels (rows) against what Stetho reads (columns). The diagonal agrees; off-diagonal
 *  cells are buttons that list only those images. */
export default function ConfusionGrid({ rows, active, onFilter }: {
  rows: AuditRow[]; active: [string, string] | null; onFilter: (given: string, read: string) => void;
}) {
  const count = (g: string, p: string) => rows.filter((r) => r.given_label === g && r.predicted_label === p).length;
  return (
    <div className="overflow-x-auto">
      <div role="grid" aria-label="Your labels against Stetho's reading"
        className="grid w-max gap-[2px] text-[12px]" style={{ gridTemplateColumns: "112px repeat(11, 40px)" }}>
        <span className="self-end pb-1 text-muted">Your label ↓</span>
        {ORGANS.map((o) => (
          <span key={o} className="flex h-[88px] items-end justify-center pb-1 text-muted [writing-mode:vertical-rl] rotate-180">{organName(o)}</span>
        ))}
        {ORGANS.map((g) => (
          <div key={g} role="row" className="contents">
            <span role="rowheader" className="self-center text-muted">{organName(g)}</span>
            {ORGANS.map((p) => {
              const n = count(g, p);
              if (g !== p && n > 0) {
                const on = active?.[0] === g && active?.[1] === p;
                return (
                  <button key={p} role="gridcell" type="button" onClick={() => onFilter(g, p)} aria-pressed={on}
                    aria-label={`${n} labelled ${organName(g)} that Stetho reads as ${organName(p)}`}
                    className={`h-10 w-10 cursor-pointer border-0 p-0 text-[13px] font-medium ${on ? "bg-ink text-paper" : "bg-pen-tint text-pen-deep hover:bg-pen hover:text-sheet"}`}>{n}</button>
                );
              }
              return (
                <span key={p} role="gridcell" aria-label={n ? `${n} labelled ${organName(g)}, agrees` : undefined}
                  className={`grid h-10 w-10 place-items-center ${g === p && n ? "bg-teal-tint text-teal-deep" : "bg-wash/60"}`}>{n || ""}</span>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
