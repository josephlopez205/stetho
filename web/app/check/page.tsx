"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import DenoiseFigure from "@/components/DenoiseFigure";
import HeatOverlay, { heatSentence } from "@/components/HeatOverlay";
import Notice from "@/components/Notice";
import Plate from "@/components/Plate";
import Readings from "@/components/Readings";
import { QUERY } from "@/components/Trace";
import {
  checkChest, checkOrgan, explain, findMetric, fmt, ORGANS, sampleUrl, toBlob,
  type ChestResult, type ExplainResult, type OrganResult, type Sample,
} from "@/lib/api";
import { useMeta } from "@/lib/useMeta";

type Mode = "organ" | "chest";

const hidden = "sr-only";

export default function CheckPage() {
  const { meta, error: metaError } = useMeta();
  const chestAuc = meta ? findMetric(meta, "F1", "CNN (full training split)")?.score : undefined;
  const [mode, setMode] = useState<Mode>("organ");
  const [blob, setBlob] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [picked, setPicked] = useState<Sample | null>(null);
  const [given, setGiven] = useState("");
  const [organ, setOrgan] = useState<OrganResult | null>(null);
  const [heat, setHeat] = useState<ExplainResult | null>(null);
  const [heatOn, setHeatOn] = useState(true);
  const [chest, setChest] = useState<ChestResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function choose(b: Blob, sample: Sample | null = null) {
    setBlob(b); setPicked(sample); setError(null);
    setGiven(sample?.dataset === "organ" ? sample.label ?? "" : "");
    setPreview((old) => { if (old?.startsWith("blob:")) URL.revokeObjectURL(old); return URL.createObjectURL(b); });
  }

  async function pickSample(s: Sample) {
    setMode(s.dataset);
    choose(await toBlob(sampleUrl(s.file)), s);
  }

  function switchMode(m: Mode) {
    if (m === mode) return;
    setMode(m); setBlob(null); setPreview(null); setPicked(null); setOrgan(null); setHeat(null); setChest(null);
  }

  useEffect(() => {
    if (!blob) return;
    let live = true;
    setBusy(true); setError(null);
    const run = mode === "organ"
      ? Promise.all([checkOrgan(blob, { given: given || undefined }), explain(blob)]).then(([o, h]) => { if (live) { setOrgan(o); setHeat(h); setChest(null); } })
      : checkChest(blob, picked?.findings ?? []).then((c) => { if (live) { setChest(c); setOrgan(null); } });
    run.catch((e: Error) => live && setError(e.message)).finally(() => live && setBusy(false));
    return () => { live = false; };
  }, [blob, mode, given, picked]);

  const samples = meta?.samples.filter((s) => s.dataset === mode).slice(0, mode === "organ" ? 12 : 6) ?? [];
  const givenFindings = new Set(picked?.findings ?? []);

  return (
    <main className="mx-auto max-w-[1200px] px-4 pb-20 sm:px-8">
      <div className="flex flex-wrap items-end gap-x-12 gap-y-4 border-b border-rule pb-6 pt-12">
        <h1 className="m-0 flex-[1_1_420px] font-serif text-[clamp(40px,5vw,64px)] font-normal leading-none">Check one slice</h1>
        <div role="group" aria-label="Dataset" className="flex overflow-hidden rounded-[3px] border border-ink">
          {(["organ", "chest"] as Mode[]).map((m, i) => (
            <button key={m} type="button" onClick={() => switchMode(m)} aria-pressed={mode === m}
              className={`min-h-11 cursor-pointer border-0 px-5 text-[15px] ${i ? "border-l border-l-ink" : ""} ${mode === m ? "bg-ink text-paper" : "bg-transparent text-ink"}`}>
              {m === "organ" ? "CT organ" : "Chest X-ray"}
            </button>
          ))}
        </div>
      </div>
      {metaError && <div className="mt-6"><Notice title="The API is not answering">{metaError}</Notice></div>}

      <div className="flex flex-wrap items-start gap-x-16 gap-y-10 pt-9">
        <section aria-labelledby="input" className="min-w-0 flex-[1_1_320px]">
          <h2 id="input" className="mb-3.5 mt-0 font-serif text-[24px] font-normal">Your {mode === "organ" ? "slice" : "X-ray"}</h2>
          <label className="flex min-h-[140px] cursor-pointer flex-col items-center justify-center gap-1.5 border border-dashed border-faint p-5 text-center focus-within:outline-2 focus-within:outline-teal">
            <span className="text-[16px]">Choose a PNG or JPEG <span className="text-teal underline">from your computer</span></span>
            <span className="text-[13px] text-muted">Up to 2 MB. Resized to 28 × 28 grey, so crops centred on one {mode === "organ" ? "organ" : "chest"} work best.</span>
            <input type="file" accept=".png,.jpg,.jpeg" className={hidden} onChange={(e) => e.target.files?.[0] && choose(e.target.files[0])} />
          </label>
          <p className="mb-2.5 mt-6 text-[13px] text-muted">Or use a validation sample</p>
          <div className="grid grid-cols-6 gap-2">
            {samples.map((s) => (
              <button key={s.file} type="button" onClick={() => pickSample(s)} aria-pressed={picked?.file === s.file}
                aria-label={`Validation sample ${s.file}, ${s.label ? `true label ${s.label}` : s.findings?.length ? `findings ${s.findings.join(", ")}` : "no findings"}`}
                className="aspect-square cursor-pointer border-0 bg-viewer p-0"
                style={{ outline: picked?.file === s.file ? "2px solid var(--color-teal)" : undefined, outlineOffset: 2 }}>
                <img src={sampleUrl(s.file)} alt="" className="px block h-full w-full" />
              </button>
            ))}
          </div>
          {mode === "organ" && (
            <>
              <label htmlFor="given" className="mb-2 mt-6 block text-[13px] text-muted">The label it has now (optional)</label>
              <select id="given" value={given} onChange={(e) => setGiven(e.target.value)} className="min-h-12 w-full rounded-[3px] border border-ink bg-sheet px-2.5 text-[16px]">
                <option value="">None</option>
                {ORGANS.map((o) => <option key={o}>{o}</option>)}
              </select>
            </>
          )}
          {mode === "chest" && picked && (
            <p className="mb-0 mt-6 font-mono text-[13px]">{picked.file} · given: {picked.findings?.length ? picked.findings.join(", ") : "no findings"}</p>
          )}
        </section>

        <section aria-label="Reading" className="min-w-0 flex-[999_1_560px]">
          {error && <Notice title="The image was returned">{error}</Notice>}
          {!blob && !error && <p className="m-0 font-serif text-[20px] italic text-muted">Choose {mode === "organ" ? "a slice" : "an X-ray"} to see what the model reads.</p>}
          {blob && busy && !organ && !chest && <p className="m-0 font-serif text-[20px] italic text-muted">Reading…</p>}

          {mode === "organ" && organ && preview && (
            <div className="anim-fade flex flex-wrap items-start gap-x-10 gap-y-7">
              <figure className="m-0 max-w-[380px] flex-[1_1_300px]">
                <div className="bg-viewer p-3.5">
                  <Plate key={preview} src={preview} alt="The chosen slice" imgClassName={heatOn && heat && heat.max_drop > 0 ? "grayscale brightness-75" : ""}>
                    {heatOn && heat && <HeatOverlay drops={heat.drops} />}
                  </Plate>
                </div>
                <label className="mt-1.5 inline-flex min-h-11 cursor-pointer items-center gap-2 text-[14px]">
                  <input type="checkbox" checked={heatOn} onChange={() => setHeatOn((v) => !v)} className="h-[18px] w-[18px] accent-pen" />
                  Show where it listened
                </label>
                {heat && <figcaption className="font-serif text-[16px] leading-normal text-body">{heatSentence(heat.predicted.name, heat.predicted.probability, heat.max_drop)}</figcaption>}
              </figure>
              <div className="min-w-0 flex-[1_1_260px]">
                <p className="m-0 text-[13px] text-muted">The model reads</p>
                <p className="mb-5 mt-1 font-serif text-[48px] leading-none">
                  {organ.predicted.name} <span className="font-mono text-[20px] text-teal">{organ.predicted.probability.toFixed(3)}</span>
                </p>
                <Readings top={organ.top} caption="Top three" />
                <dl className="mb-0 mt-6 border-t border-ink text-[15px]">
                  {organ.given ? (
                    <>
                      <Row term={`Suspect score for ${organ.given.name}`}><span className={`font-mono ${organ.given.suspect_score > QUERY ? "text-pen" : ""}`}>{organ.given.suspect_score.toFixed(3)}</span></Row>
                      <Row term="Verdict"><span className={organ.given.suspect_score > QUERY ? "text-pen" : ""}>{organ.given.suspect_score > QUERY ? "Query this label" : "No query"}</span></Row>
                    </>
                  ) : <Row term="Suspect score"><span className="text-muted">Choose the label it has now</span></Row>}
                  <Row term={`Liver screen, p ≥ ${organ.liver.threshold.toFixed(3)}`}>
                    {organ.liver.flagged ? "Flagged" : "Not flagged"} ({organ.liver.probability.toFixed(3)})
                  </Row>
                </dl>
              </div>
            </div>
          )}

          {mode === "chest" && chest && preview && (
            <div className="anim-fade flex flex-wrap items-start gap-x-10 gap-y-7">
              <figure className="m-0 max-w-[300px] flex-[1_1_240px]">
                <Plate key={preview} src={preview} alt="The chosen chest X-ray" />
              </figure>
              <div className="min-w-0 flex-[999_1_420px]">
                <h2 className="mb-2 mt-0 font-serif text-[30px] font-normal leading-tight">Findings to look at again</h2>
                <p className="mb-5 mt-0 max-w-[62ch] text-[15px] leading-relaxed text-body">
                  Experimental. The chest model is weak{chestAuc != null && ` (mean ROC AUC ${fmt(chestAuc)} on half of validation)`}. A finding is flagged when its probability passes its own threshold. Treat these as prompts to look, not findings.
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-[15px]">
                    <thead><tr className="border-b border-t-2 border-b-ink border-t-ink"><th scope="col" className="p-2 text-left font-medium">Finding</th><th scope="col" className="p-2 text-right font-medium">p</th><th scope="col" className="p-2 text-right font-medium">Threshold</th><th scope="col" className="p-2 text-left font-medium">Status</th></tr></thead>
                    <tbody>
                      {chest.findings.map((f) => {
                        const isGiven = givenFindings.has(f.name);
                        const status = isGiven ? (f.flagged ? "Given, agrees" : "Given, not flagged") : f.flagged ? "Possibly missing" : "";
                        return (
                          <tr key={f.name} className="border-b border-rule">
                            <td className="p-2">{f.name}</td>
                            <td className="p-2 text-right font-mono">{f.probability.toFixed(3)}</td>
                            <td className="p-2 text-right font-mono text-muted">{f.threshold.toFixed(3)}</td>
                            <td className={`p-2 ${isGiven ? "text-teal" : "text-pen"}`}>{status}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {mode === "organ" && blob && (
        <section aria-labelledby="dn" className="mt-[72px] flex flex-wrap items-start gap-x-16 gap-y-8 border-t border-rule pt-9">
          <div className="flex-[1_1_300px]">
            <h2 id="dn" className="mb-3.5 mt-0 font-serif text-[32px] font-normal leading-tight">Does denoising change the reading?</h2>
            <p className="m-0 text-[16px] leading-relaxed text-body">Noise like the denoiser&apos;s training noise is added to this slice, then the autoencoder cleans it up. Drag across the plate to compare.</p>
          </div>
          <div className="min-w-0 flex-[999_1_560px]"><DenoiseFigure source={blob} n={1} /></div>
        </section>
      )}
    </main>
  );
}

function Row({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b border-rule py-3">
      <dt>{term}</dt>
      <dd className="m-0 text-right">{children}</dd>
    </div>
  );
}
