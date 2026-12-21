/** A ring drawn once around a slice. Solid red pen marks a wrong label; the dashed grey
 *  variant marks a query that turned out to be the model's own mistake. */
export default function InkCircle({ delay = 0, width = 1.6, dashed = false }: { delay?: number; width?: number; dashed?: boolean }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className="pointer-events-none absolute -inset-[7%] h-[114%] w-[114%] overflow-visible">
      <ellipse cx="50" cy="51" rx="47" ry="44" transform="rotate(-8 50 50)" pathLength={100}
        fill="none" stroke={dashed ? "var(--color-muted)" : "var(--color-pen)"} strokeWidth={dashed ? width * 0.8 : width}
        strokeLinecap="round" strokeDasharray={dashed ? "2.2 2.2" : undefined}
        className={dashed ? "anim-fade" : "anim-draw"} style={{ animationDelay: `${delay}s` }} />
    </svg>
  );
}
