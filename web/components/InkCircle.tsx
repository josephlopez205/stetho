/** A hand-drawn red-pen circle with an optional handwritten margin note. */
export default function InkCircle({ note, delay = 0, width = 3 }: { note?: string; delay?: number; width?: number }) {
  return (
    <>
      <svg viewBox="0 0 100 100" aria-hidden="true" className="pointer-events-none absolute -left-[10%] -top-[10%] h-[120%] w-[120%] overflow-visible">
        <path d="M50 6 C78 4 96 24 94 50 C92 78 70 96 46 94 C20 92 4 72 6 46 C8 24 26 8 56 10"
          fill="none" stroke="var(--color-pen)" strokeWidth={width} strokeLinecap="round"
          className="anim-ink" style={{ ["--len" as string]: 320, animationDelay: `${delay}s` }} />
      </svg>
      {note && (
        <span className="anim-write pointer-events-none absolute -right-2 -top-5 rotate-[-6deg] font-hand text-2xl font-bold text-pen"
          style={{ animationDelay: `${delay}s` }}>{note}</span>
      )}
    </>
  );
}
