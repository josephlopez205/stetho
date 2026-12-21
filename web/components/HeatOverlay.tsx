/** Red wash over the patches whose covering lowered the prediction most, plus a sweeping lens. */
export default function HeatOverlay({ drops, sweep = true }: { drops: number[][]; sweep?: boolean }) {
  const max = Math.max(1e-9, ...drops.flat());
  const n = drops.length;
  return (
    <>
      <div aria-hidden="true" className="absolute inset-0 grid mix-blend-multiply" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {drops.flat().map((v, i) => (
          <span key={i} style={{ background: `rgba(179,54,31,${((v / max) * 0.72).toFixed(3)})`, transition: "background .6s" }} />
        ))}
      </div>
      {sweep && <div aria-hidden="true" className="anim-lens absolute top-0 bottom-0 w-[3px] bg-pen" />}
    </>
  );
}
