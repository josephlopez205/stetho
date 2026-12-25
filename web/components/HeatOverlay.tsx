import { organName } from "@/lib/words";

/** Occlusion map: a red wash over each patch, stronger where covering it lowered the
 *  prediction more. Scaled to the largest drop in the grid. Sweeps in once. */
export default function HeatOverlay({ drops }: { drops: number[][] }) {
  const max = Math.max(0, ...drops.flat());
  if (max <= 0) return null;
  const n = drops.length;
  return (
    <div aria-hidden="true" className="anim-sweep absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
      {drops.flat().map((v, i) => (
        <span key={i} style={{ background: `rgba(179,54,31,${((v / max) * 0.85).toFixed(3)})` }} />
      ))}
    </div>
  );
}

/** One plain sentence describing the shading, including the case where no region matters. */
export function heatSentence(name: string, _probability: number, maxDrop: number) {
  const organ = organName(name).toLowerCase();
  if (maxDrop <= 0.0005) {
    return `No shading: hiding any one small square leaves Stetho just as sure it sees ${organ}, so no single region decides this reading.`;
  }
  return `Red squares show where hiding part of the image made Stetho less sure it sees ${organ}. Red on the organ means the answer rests on the organ itself, so a disagreement deserves a look. Red on the background or an edge suggests Stetho is wrong.`;
}

/** The exact method, for a "How this was worked out" panel. */
export function heatMethod(name: string, maxDrop: number) {
  return `Occlusion map: each 4 × 4 pixel square was covered with the image's mean grey in turn, and the fall in p(${name}) recorded. The largest fall here is ${maxDrop.toFixed(2)}.`;
}
