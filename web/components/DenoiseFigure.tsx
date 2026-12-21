"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import Figure from "@/components/Figure";
import { checkOrgan, denoise, toBlob, type OrganResult } from "@/lib/api";

type State = { clean: string; noisy: string; denoised: string; calls: [OrganResult, OrganResult, OrganResult] } | null;

const reading = (r: OrganResult) => `${r.predicted.name} ${r.predicted.probability.toFixed(3)}`;

/** Add the denoiser's training noise to a slice, denoise it, and compare the model's reading on
 *  the clean, noisy and denoised versions. The noisy/denoised pair is a drag-to-compare wipe. */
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

  if (error) return <p className="text-pen">The denoiser did not answer: {error}</p>;
  if (!source) return <p className="font-serif text-[17px] italic text-muted">Choose a slice first.</p>;
  if (!state) return <p className="font-serif text-[17px] italic text-muted">Adding noise and cleaning it up…</p>;

  const [clean, noisy, den] = state.calls;
  const same = noisy.predicted.name === den.predicted.name;
  const backToClean = den.predicted.name === clean.predicted.name;
  const liver = (r: OrganResult) => r.liver.probability.toFixed(3);
  return (
    <Figure n={n} caption={<>
      The model reads the clean slice as {clean.predicted.name}, the noisy one as {noisy.predicted.name} and the denoised one as {den.predicted.name}.
      {" "}{same ? "Denoising did not change the reading." : backToClean ? "Denoising recovered the clean reading." : "Denoising changed the reading, but not back to the clean one."}
      {" "}p(liver): clean {liver(clean)}, noisy {liver(noisy)}, denoised {liver(den)}. The denoiser was trained only on this kind of added noise; on clean images it can make the reading worse.
    </>}>
      <div className="flex flex-wrap gap-5">
        <div className="max-w-[240px] flex-[1_1_180px]">
          <img src={state.clean} alt="The slice as uploaded" className="px block aspect-square w-full bg-viewer" />
          <p className="mt-2 font-mono text-[13px]">a. clean · {reading(clean)}</p>
        </div>
        <div className="max-w-[340px] flex-[1_1_240px]">
          <div className="relative aspect-square bg-viewer">
            <img src={state.noisy} alt="With noise added" className="px absolute inset-0 h-full w-full" />
            <img src={state.denoised} alt="After the denoiser" className="px absolute inset-0 h-full w-full" style={{ clipPath: `inset(0 ${100 - wipe}% 0 0)` }} />
            <div aria-hidden="true" className="absolute inset-y-0 w-0.5 bg-paper" style={{ left: `${wipe}%` }} />
          </div>
          <label className="mt-3 block">
            <span className="sr-only">Compare denoised (left) and noisy (right)</span>
            <input type="range" min={0} max={100} value={wipe} onChange={(e) => setWipe(Number(e.target.value))} className="block w-full accent-teal" />
          </label>
          <p className="mt-1 flex flex-wrap justify-between gap-x-3 font-mono text-[13px]">
            <span>b. denoised · {reading(den)}</span><span>noisy · {reading(noisy)}</span>
          </p>
        </div>
      </div>
    </Figure>
  );
}
