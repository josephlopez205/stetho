"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import Figure from "@/components/Figure";
import { checkOrgan, denoise, toBlob, type OrganResult } from "@/lib/api";
import { organLower, pct } from "@/lib/words";

type State = { clean: string; noisy: string; denoised: string; calls: [OrganResult, OrganResult, OrganResult] } | null;

const reading = (r: OrganResult) => `${organLower(r.predicted.name)}, ${pct(r.predicted.probability)}`;

/** Add grain to an image, reduce it again, and compare Stetho's reading on the original, grainy
 *  and cleaned-up versions. The grainy/cleaned pair is a drag-to-compare wipe. */
export default function DenoiseFigure({ source, n = 4 }: { source: Blob | null; n?: string | number }) {
  const [state, setState] = useState<State>(null);
  const [error, setError] = useState<string | null>(null);
  const [wipe, setWipe] = useState(50);

  useEffect(() => {
    if (!source) return;
    let live = true;
    setState(null); setError(null);
    (async () => {
      const d = await denoise(source, true);
      const [noisyBlob, cleanBlob] = await Promise.all([toBlob(d.noisy!), toBlob(d.denoised)]);
      const [a, b, c] = await Promise.all([checkOrgan(source), checkOrgan(noisyBlob), checkOrgan(cleanBlob)]);
      if (live) setState({ clean: d.input, noisy: d.noisy!, denoised: d.denoised, calls: [a, b, c] });
    })().catch((e: Error) => live && setError(e.message));
    return () => { live = false; };
  }, [source]);

  if (error) return <p className="text-pen">The noise reduction tool did not answer: {error}</p>;
  if (!source) return <p className="font-serif text-[17px] italic text-muted">Choose an image first.</p>;
  if (!state) return <p className="font-serif text-[17px] italic text-muted">Adding grain and reducing it again…</p>;

  const [clean, noisy, den] = state.calls;
  const same = noisy.predicted.name === den.predicted.name;
  const backToClean = den.predicted.name === clean.predicted.name;
  return (
    <Figure n={n} caption={<>
      Stetho reads the original as {organLower(clean.predicted.name)}, the grainy version as {organLower(noisy.predicted.name)} and the cleaned-up version as {organLower(den.predicted.name)}.
      {" "}{same ? "Noise reduction did not change the reading." : backToClean ? "Noise reduction brought back the original reading." : "Noise reduction changed the reading, but not back to the original."}
      {" "}Chance it is liver: original {pct(clean.liver.probability)}, grainy {pct(noisy.liver.probability)}, cleaned up {pct(den.liver.probability)}.
      {" "}The tool learned only this kind of artificial grain; on an image that is already clean it can make the reading worse.
    </>}>
      <div className="flex flex-wrap gap-5">
        <div className="max-w-[240px] flex-[1_1_180px]">
          <img src={state.clean} alt="The image as uploaded" className="px block aspect-square w-full bg-viewer" />
          <p className="mt-2 text-[13px]"><span className="text-muted">a. original</span> · {reading(clean)}</p>
        </div>
        <div className="max-w-[340px] flex-[1_1_240px]">
          <div className="relative aspect-square bg-viewer">
            <img src={state.noisy} alt="With grain added" className="px absolute inset-0 h-full w-full" />
            <img src={state.denoised} alt="After noise reduction" className="px absolute inset-0 h-full w-full" style={{ clipPath: `inset(0 ${100 - wipe}% 0 0)` }} />
            <div aria-hidden="true" className="absolute inset-y-0 w-0.5 bg-paper" style={{ left: `${wipe}%` }} />
          </div>
          <label className="mt-3 block">
            <span className="sr-only">Compare cleaned up (left) and grainy (right)</span>
            <input type="range" min={0} max={100} value={wipe} onChange={(e) => setWipe(Number(e.target.value))} className="block w-full accent-teal" />
          </label>
          <p className="mt-1 flex flex-wrap justify-between gap-x-3 text-[13px]">
            <span><span className="text-muted">b. cleaned up</span> · {reading(den)}</span><span><span className="text-muted">grainy</span> · {reading(noisy)}</span>
          </p>
        </div>
      </div>
    </Figure>
  );
}
