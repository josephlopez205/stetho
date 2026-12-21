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

/** One sentence describing the map, including the case where no patch matters. */
export function heatSentence(name: string, probability: number, maxDrop: number) {
  if (maxDrop <= 0.0005) {
    return `No single 4 × 4 patch changes this reading: p(${name}) stays at ${probability.toFixed(3)} whichever patch is covered, so the map is blank.`;
  }
  return `Each 4 × 4 patch was covered with the slice's mean grey in turn. The redder the patch, the more covering it lowered p(${name}), by up to ${maxDrop.toFixed(2)}.`;
}
