"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import { checkOrgan, denoise, toBlob, type OrganResult } from "@/lib/api";

type State = { noisy: string; clean: string; before: OrganResult; after: OrganResult } | null;

/** Figure 3: add the denoiser's training noise to a slice, denoise it, and compare the calls. */
export default function DenoiseFigure({ source, title = "Figure 3. Denoising" }: { source: Blob | null; title?: string }) {
  const [state, setState] = useState<State>(null);
  const [error, setError] = useState<string | null>(null);
  const [split, setSplit] = useState(55);

  useEffect(() => {
    if (!source) return;
    let live = true;
    setState(null);
    (async () => {
      const d = await denoise(source, true);
      const [noisyBlob, cleanBlob] = await Promise.all([toBlob(d.noisy!), toBlob(d.denoised)]);
      const [before, after] = await Promise.all([checkOrgan(noisyBlob), checkOrgan(cleanBlob)]);
      if (live) setState({ noisy: d.noisy!, clean: d.denoised, before, after });
    })().catch((e: Error) => live && setError(e.message));
    return () => { live = false; };
  }, [source]);

  return (
    <figure className="m-0">
      <figcaption className="font-serif text-[28px] leading-tight">{title}</figcaption>
      <p className="mb-3 mt-1 text-[13px] text-muted">Training noise (uniform, 0 to 100) is added, then removed. Drag the rule to compare.</p>
      {error && <p className="text-pen">{error}</p>}
      {!state && !error && <p className="font-serif italic text-muted">{source ? "Developing the plates…" : "Choose a slice first."}</p>}
      {state && (
        <>
          <div className="relative mx-auto aspect-square w-60 max-w-full">
            <img src={state.noisy} alt="Slice with noise added" className="px absolute inset-0 h-full w-full" />
            <img src={state.clean} alt="The same slice after denoising" className="px absolute inset-0 h-full w-full" style={{ clipPath: `inset(0 0 0 ${split}%)` }} />
            <div aria-hidden="true" className="absolute -bottom-1.5 -top-1.5 w-0.5 bg-pen" style={{ left: `${split}%` }} />
          </div>
          <label className="mt-3 block text-[13px]">Noisy ← → denoised
            <input type="range" min={0} max={100} value={split} onChange={(e) => setSplit(Number(e.target.value))} className="mt-1.5 block w-full accent-teal" />
          </label>
          <p className="mt-2 font-serif text-base leading-snug">
            Noisy, it reads as <strong>{state.before.predicted.name}</strong> ({state.before.predicted.probability.toFixed(2)}).
            Denoised, it reads as <strong>{state.after.predicted.name}</strong> ({state.after.predicted.probability.toFixed(2)}).
            {state.before.predicted.name === state.after.predicted.name ? " The call did not change." : " The call changed."}
          </p>
        </>
      )}
    </figure>
  );
}
