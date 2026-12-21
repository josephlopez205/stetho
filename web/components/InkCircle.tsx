/** A red-pen ellipse drawn once around a queried slice. */
export default function InkCircle({ delay = 0, width = 1.6 }: { delay?: number; width?: number }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className="pointer-events-none absolute -inset-[14%] h-[128%] w-[128%] overflow-visible">
      <ellipse cx="50" cy="51" rx="45" ry="41" transform="rotate(-8 50 50)" pathLength={100}
        fill="none" stroke="var(--color-pen)" strokeWidth={width} strokeLinecap="round"
        className="anim-draw" style={{ animationDelay: `${delay}s` }} />
    </svg>
  );
}
