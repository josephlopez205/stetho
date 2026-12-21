import type { AuditRow } from "@/lib/api";

/** Figure 2: the batch as one ink trace in upload order. Spike height = suspect score.
 *  Suspect beats (score above 0.5) carry a red query number and can be clicked. */
export default function Trace({ rows, selected, beat, onPick }: {
  rows: AuditRow[]; selected: number | null; beat: number | null; onPick: (index: number) => void;
}) {
  const ordered = [...rows].sort((a, b) => a.index - b.index);
  const n = Math.max(ordered.length, 1);
  const w = 1100 / n;
  let d = "M0 96";
  ordered.forEach((r, i) => {
    const o = i * w;
    d += ` L${o + w * 0.3} 96 L${o + w * 0.4} 101 L${o + w * 0.5} ${92 - 62 * Math.max(r.suspect_score, 0.1)} L${o + w * 0.6} 106 L${o + w * 0.7} 96 L${o + w} 96`;
  });
  return (
    <figure className="m-0">
      <div className="relative h-[110px] border-b border-ink">
        <svg viewBox="0 0 1100 110" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full">
          <path d={d} fill="none" stroke="var(--color-ink)" strokeWidth={1.6} className="anim-ink"
            style={{ ["--len" as string]: 2600, animationDuration: "3s" }} />
        </svg>
        <div className="absolute inset-0 flex">
          {ordered.map((r, i) => {
            const flag = r.suspect_score > 0.5;
            const bg = beat === i ? "rgba(15,110,106,.16)" : selected === r.index ? "rgba(179,54,31,.08)" : "transparent";
            return flag ? (
              <button key={r.index} type="button" onClick={() => onPick(r.index)} aria-label={`Query ${r.rank}: ${r.file}`}
                className="relative flex-1 cursor-pointer border-0" style={{ background: bg }}>
                <span className="absolute left-1/2 top-0.5 -translate-x-1/2 font-hand text-[22px] font-bold text-pen">{r.rank}</span>
              </button>
            ) : <div key={r.index} className="flex-1" style={{ background: bg }} />;
          })}
        </div>
      </div>
      <figcaption className="mt-2 font-serif text-base"><strong>Figure 2.</strong> The batch as one trace, in upload order. Spike height is the suspect score; red numbers are queries (score above 0.5). Click one.</figcaption>
    </figure>
  );
}
