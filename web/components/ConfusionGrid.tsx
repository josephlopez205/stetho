import { ORGANS, type AuditRow } from "@/lib/api";
import { organName } from "@/lib/words";

/** Your labels (rows) against what Stetho reads (columns). The diagonal agrees; off-diagonal
 *  cells are buttons that list only those images. A plain table: screen readers announce the
 *  row and column headers, and the buttons are reached with Tab. */
export default function ConfusionGrid({ rows, active, onFilter }: {
  rows: AuditRow[]; active: [string, string] | null; onFilter: (given: string, read: string) => void;
}) {
  const count = (g: string, p: string) => rows.filter((r) => r.given_label === g && r.predicted_label === p).length;
  return (
    <div className="overflow-x-auto">
      <table className="border-separate border-spacing-[2px] text-[12px]">
        <caption className="sr-only">Your labels (rows) against Stetho&apos;s reading (columns). Off-diagonal cells are buttons that list only those images.</caption>
        <thead>
          <tr>
            <th scope="col" className="w-[112px] p-0 pb-1 text-left align-bottom font-normal text-muted">Your label ↓</th>
            {ORGANS.map((o) => (
              <th key={o} scope="col" className="h-[88px] w-11 p-0 pb-1 align-bottom font-normal text-muted">
                <span className="inline-block rotate-180 [writing-mode:vertical-rl]">{organName(o)}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ORGANS.map((g) => (
            <tr key={g}>
              <th scope="row" className="p-0 pr-2 text-left font-normal text-muted">{organName(g)}</th>
              {ORGANS.map((p) => {
                const n = count(g, p);
                if (g !== p && n > 0) {
                  const on = active?.[0] === g && active?.[1] === p;
                  return (
                    <td key={p} className="p-0">
                      <button type="button" onClick={() => onFilter(g, p)} aria-pressed={on}
                        aria-label={`${n} labelled ${organName(g)} that Stetho reads as ${organName(p)}`}
                        className={`block h-11 w-11 cursor-pointer border-0 p-0 text-[13px] font-medium transition-colors ${on ? "bg-ink text-paper" : "bg-pen-tint text-pen-deep hover:bg-pen hover:text-sheet"}`}>{n}</button>
                    </td>
                  );
                }
                return (
                  <td key={p} className={`h-11 w-11 p-0 text-center ${g === p && n ? "bg-teal-tint text-teal-deep" : "bg-wash/60"}`}>
                    {n ? <>{n}<span className="sr-only"> labelled {organName(g)}, agrees</span></> : ""}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
