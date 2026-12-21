import type { Reading } from "@/lib/api";
import { organName, pct } from "@/lib/words";

/** Stetho's top readings as bars. The leading reading is teal, the runners-up grey. */
export default function Readings({ top, caption = "Stetho's top three readings" }: { top: Reading[]; caption?: string }) {
  return (
    <div>
      <p className="m-0 mb-2 text-[13px] text-muted">{caption}</p>
      {top.map((t, k) => (
        <div key={t.name} className="mb-1.5 grid grid-cols-[112px_minmax(0,1fr)_44px] items-center gap-2.5 text-[14px]">
          <span>{organName(t.name)}</span>
          <span className="h-2 bg-wash" aria-hidden="true">
            <span className="anim-grow block h-full" style={{ width: `${Math.max(t.probability * 100, 0.5)}%`, background: k === 0 ? "var(--color-teal)" : "var(--color-faint)" }} />
          </span>
          <span className="text-right">{pct(t.probability)}</span>
        </div>
      ))}
    </div>
  );
}
