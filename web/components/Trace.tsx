import type { AuditRow } from "@/lib/api";
import { band, organName, QUERY } from "@/lib/words";

export { QUERY };

/** The whole batch at a glance, in upload order. Bar height is how much Stetho disagrees with
 *  the label; bars above the dashed line are flagged, drawn in red and selectable. */
export default function Trace({ rows, selected = null, beat = null, onPick, height = 120 }: {
  rows: AuditRow[]; selected?: number | null; beat?: number | null;
  onPick?: (index: number) => void; height?: number;
}) {
  const ordered = [...rows].sort((a, b) => a.index - b.index);
  return (
    <div>
      <div className="relative flex items-end gap-1 border-b border-ink" style={{ height }}>
        <div aria-hidden="true" className="absolute inset-x-0 border-t border-dashed border-faint" style={{ bottom: height * QUERY }} />
        <span aria-hidden="true" className="absolute right-0 text-[12px] text-muted" style={{ bottom: height * QUERY + 4 }}>flagged above this line</span>
        {ordered.map((r, i) => {
          const isFlagged = r.suspect_score > QUERY;
          const title = `Image ${i + 1}, labelled ${organName(r.given_label)}: ${band(r.suspect_score).toLowerCase()}`;
          const bar = (
            <span className="block w-full transition-[outline] duration-200"
              style={{
                height: Math.max(2, r.suspect_score * height),
                background: isFlagged ? "var(--color-pen)" : "var(--color-faint)",
                outline: selected === r.index ? "2px solid var(--color-ink)" : beat === i ? "2px solid var(--color-teal)" : "none",
                outlineOffset: 2,
              }} />
          );
          return isFlagged && onPick ? (
            <button key={r.index} type="button" onClick={() => onPick(r.index)} title={title} aria-label={`Open ${title}`}
              className="flex h-full flex-1 cursor-pointer items-end border-0 bg-transparent p-0">{bar}</button>
          ) : (
            <span key={r.index} title={title} className="flex h-full flex-1 items-end">{bar}</span>
          );
        })}
      </div>
      <div className="mt-2 flex justify-between text-[12px] text-muted" aria-hidden="true">
        <span>image 1</span><span>image {ordered.length}</span>
      </div>
    </div>
  );
}
