"use client";

import { useRef, useState, type MouseEvent, type PointerEvent } from "react";
import type { AuditRow } from "@/lib/api";
import { band, organName, QUERY } from "@/lib/words";

export { QUERY };

/** How far (px) from a flagged bar's centre a click or tap still selects it. Bars can be a
 *  couple of pixels wide in a large batch, so the pointer snaps to the nearest flagged bar. */
const SNAP = 22;

/** The whole batch at a glance, in upload order. Bar height is how much Stetho disagrees with
 *  the label; bars above the dashed line are flagged, drawn in red and selectable. Each flagged
 *  bar is a button for the keyboard and screen readers; a pointer selects the nearest one. */
export default function Trace({ rows, selected = null, beat = null, onPick, height = 120 }: {
  rows: AuditRow[]; selected?: number | null; beat?: number | null;
  onPick?: (index: number) => void; height?: number;
}) {
  const ordered = [...rows].sort((a, b) => a.index - b.index);
  const box = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);

  /** The flagged bar nearest the pointer, if it is within SNAP pixels. */
  function nearest(clientX: number): number | null {
    let best: number | null = null, dist = SNAP;
    box.current?.querySelectorAll<HTMLElement>("[data-pick]").forEach((el) => {
      const r = el.getBoundingClientRect();
      const d = Math.abs(clientX - (r.left + r.width / 2));
      if (d <= dist) { dist = d; best = Number(el.dataset.pick); }
    });
    return best;
  }

  const pointer = onPick ? {
    onPointerMove: (e: PointerEvent) => { if (e.pointerType === "mouse") setHover(nearest(e.clientX)); },
    onPointerLeave: () => setHover(null),
    onClick: (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest("button")) return; // the bar's own button handles it
      const i = nearest(e.clientX);
      if (i != null) onPick(i);
    },
  } : {};

  return (
    <div>
      <div ref={box} {...pointer} className={`relative flex items-end gap-1 border-b border-ink ${onPick && hover != null ? "cursor-pointer" : ""}`} style={{ height }}>
        <div aria-hidden="true" className="absolute inset-x-0 border-t border-dashed border-faint" style={{ bottom: height * QUERY }} />
        <span aria-hidden="true" className="absolute right-0 text-[12px] text-muted" style={{ bottom: height * QUERY + 4 }}>flagged above this line</span>
        {ordered.map((r, i) => {
          const isFlagged = r.suspect_score > QUERY;
          const title = `Image ${i + 1}, labelled ${organName(r.given_label)}: ${band(r.suspect_score).toLowerCase()}`;
          const outline = selected === r.index ? "2px solid var(--color-ink)"
            : beat === i ? "2px solid var(--color-teal)"
            : hover === r.index ? "2px solid var(--color-faint)" : "none";
          const bar = (
            <span className="block w-full transition-[outline] duration-200"
              style={{
                height: Math.max(2, r.suspect_score * height),
                background: isFlagged ? (hover === r.index ? "var(--color-pen-deep)" : "var(--color-pen)") : "var(--color-faint)",
                outline,
                outlineOffset: 2,
              }} />
          );
          return isFlagged && onPick ? (
            <button key={r.index} type="button" data-pick={r.index} onClick={() => onPick(r.index)} title={title} aria-label={`Open ${title}`}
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
