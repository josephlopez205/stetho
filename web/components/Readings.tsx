import type { Reading } from "@/lib/api";

/** The top predicted classes as bars. The model's reading is teal, the runners-up grey. */
export default function Readings({ top, caption = "The model reads" }: { top: Reading[]; caption?: string }) {
  return (
    <div>
      <p className="m-0 mb-2 text-[13px] text-muted">{caption}</p>
      {top.map((t, k) => (
        <div key={t.name} className="mb-1.5 grid grid-cols-[112px_minmax(0,1fr)_52px] items-center gap-2.5 text-[14px]">
          <span>{t.name}</span>
          <span className="h-2 bg-wash" aria-hidden="true">
            <span className="anim-grow block h-full" style={{ width: `${Math.max(t.probability * 100, 0.5)}%`, background: k === 0 ? "var(--color-teal)" : "var(--color-faint)" }} />
          </span>
          <span className="text-right font-mono text-[13px]">{t.probability.toFixed(3)}</span>
        </div>
      ))}
    </div>
  );
}
