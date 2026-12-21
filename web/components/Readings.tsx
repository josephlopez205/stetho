import type { Reading } from "@/lib/api";

/** Top predicted classes as inked bars. The first bar is in pen red. */
export default function Readings({ top, caption = "Top three readings" }: { top: Reading[]; caption?: string }) {
  return (
    <div className="text-[15px]">
      <p className="m-0 mb-1.5 font-mono text-xs uppercase">{caption}</p>
      {top.map((t, k) => (
        <div key={t.name} className="grid grid-cols-[120px_minmax(0,1fr)_64px] items-center gap-2.5 border-t border-rule py-2">
          <span>{t.name}</span>
          <span className="h-2.5 bg-wash" aria-hidden="true">
            <span className="anim-grow block h-full" style={{ width: `${Math.max(t.probability * 100, 1)}%`, background: k === 0 ? "var(--color-pen)" : "var(--color-teal)" }} />
          </span>
          <span className="text-right font-mono">{t.probability.toFixed(3)}</span>
        </div>
      ))}
    </div>
  );
}
