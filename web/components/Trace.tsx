import type { AuditRow } from "@/lib/api";

export const QUERY = 0.5;

/** The batch as one trace in upload order. Bar height is the suspect score; bars above the
 *  dashed 0.5 line are queries, drawn in red and selectable when onPick is given. */
export default function Trace({ rows, selected = null, beat = null, onPick, height = 120 }: {
  rows: AuditRow[]; selected?: number | null; beat?: number | null;
  onPick?: (index: number) => void; height?: number;
}) {
  const ordered = [...rows].sort((a, b) => a.index - b.index);
  return (
    <div>
      <div className="relative flex items-end gap-1 border-b border-ink" style={{ height }}>
        <div aria-hidden="true" className="absolute inset-x-0 border-t border-dashed border-faint" style={{ bottom: height * QUERY }} />
        <span aria-hidden="true" className="absolute right-0 font-mono text-[12px] text-muted" style={{ bottom: height * QUERY + 4 }}>0.5 query line</span>
        {ordered.map((r, i) => {
          const queried = r.suspect_score > QUERY;
          const bar = (
            <span className="block w-full origin-bottom transition-[outline] duration-200"
              style={{
                height: Math.max(2, r.suspect_score * height),
                background: queried ? "var(--color-pen)" : "var(--color-faint)",
                outline: selected === r.index ? "2px solid var(--color-ink)" : beat === i ? "2px solid var(--color-teal)" : "none",
                outlineOffset: 2,
              }} />
          );
          return queried && onPick ? (
            <button key={r.index} type="button" onClick={() => onPick(r.index)} title={`${r.file}: ${r.suspect_score.toFixed(3)}`}
              aria-label={`Open ${r.file}, labelled ${r.given_label}, suspect score ${r.suspect_score.toFixed(3)}`}
              className="flex h-full flex-1 cursor-pointer items-end border-0 bg-transparent p-0">{bar}</button>
          ) : (
            <span key={r.index} title={`${r.file}: ${r.suspect_score.toFixed(3)}`} className="flex h-full flex-1 items-end">{bar}</span>
          );
        })}
      </div>
      <div className="mt-2 flex justify-between font-mono text-[12px] text-muted" aria-hidden="true">
        <span>slice 1</span><span>slice {ordered.length}</span>
      </div>
    </div>
  );
}
