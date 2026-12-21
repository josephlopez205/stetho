"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import DenoiseFigure from "@/components/DenoiseFigure";
import HeatOverlay from "@/components/HeatOverlay";
import Kicker from "@/components/Kicker";
import Notice from "@/components/Notice";
import Plate from "@/components/Plate";
import Readings from "@/components/Readings";
import {
  checkChest, checkOrgan, explain, findMetric, fmt, ORGANS, sampleUrl, toBlob,
  type ChestResult, type ExplainResult, type OrganResult, type Sample,
} from "@/lib/api";
import { useMeta } from "@/lib/useMeta";

type Mode = "organ" | "chest";

export default function CheckPage() {
  const { meta, error: metaError } = useMeta();
  const chestAuc = meta ? findMetric(meta, "F1", "CNN (full training split)")?.score : undefined;
  const [mode, setMode] = useState<Mode>("organ");
  const [blob, setBlob] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [given, setGiven] = useState("");
  const [organ, setOrgan] = useState<OrganResult | null>(null);
  const [heat, setHeat] = useState<ExplainResult | null>(null);
  const [chest, setChest] = useState<ChestResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function choose(b: Blob, label = "") {
    setBlob(b); setGiven(label); setError(null);
    setPreview((old) => { if (old?.startsWith("blob:")) URL.revokeObjectURL(old); return URL.createObjectURL(b); });
  }

  async function pickSample(s: Sample) {
    setMode(s.dataset);
    await choose(await toBlob(sampleUrl(s.file)), s.dataset === "organ" ? s.label ?? "" : "");
  }

  useEffect(() => {
    if (!blob) return;
    let live = true;
    setBusy(true); setOrgan(null); setHeat(null); setChest(null); setError(null);
    const run = mode === "organ"
      ? Promise.all([checkOrgan(blob, { given: given || undefined }), explain(blob)]).then(([o, h]) => { if (live) { setOrgan(o); setHeat(h); } })
      : checkChest(blob).then((c) => { if (live) setChest(c); });
    run.catch((e: Error) => live && setError(e.message)).finally(() => live && setBusy(false));
    return () => { live = false; };
  }, [blob, mode, given]);

  const samples = meta?.samples.filter((s) => s.dataset === mode) ?? [];

  return (
    <main className="mx-auto max-w-[1200px] px-4 pb-16 sm:px-10">
      <section className="border-b border-rule-strong py-10">
        <Kicker>Single-slice consultation</Kicker>
        <h1 className="mt-2 font-serif text-[clamp(40px,5vw,64px)] font-normal leading-none">Check one slice</h1>
        <p className="mt-3 max-w-[720px] font-serif text-xl leading-snug text-[#3A3F42]">
          Upload a 28 by 28 crop like MedMNIST, or pick a validation sample. Larger images are shrunk to 28 by 28, so crops centred on one organ work best.
        </p>
        {metaError && <div className="mt-4"><Notice title="The API is not answering">{metaError}</Notice></div>}

        <div className="mt-6 flex flex-wrap items-end gap-5">
          <fieldset className="m-0 flex gap-0 border-0 p-0">
            <legend className="mb-1 text-[13px]">Dataset</legend>
            {(["organ", "chest"] as Mode[]).map((m) => (
              <label key={m} className={`min-h-11 cursor-pointer border border-ink px-4 py-2.5 ${mode === m ? "bg-ink text-paper" : ""}`}>
                <input type="radio" name="mode" value={m} checked={mode === m} onChange={() => setMode(m)} className="sr-only" />
                {m === "organ" ? "CT organ" : "Chest X-ray (experimental)"}
              </label>
            ))}
          </fieldset>
          <label className="flex flex-col gap-1 text-[13px]">Your image (PNG or JPEG)
            <input type="file" accept=".png,.jpg,.jpeg" onChange={(e) => e.target.files?.[0] && choose(e.target.files[0])}
              className="text-sm file:mr-2 file:rounded file:border file:border-ink file:bg-sheet file:px-2 file:py-1" />
          </label>
          {mode === "organ" && (
            <label className="flex flex-col gap-1 text-[13px]">Label you were given (optional)
              <select value={given} onChange={(e) => setGiven(e.target.value)} className="min-h-10 border border-ink bg-sheet px-2">
                <option value="">none</option>
                {ORGANS.map((o) => <option key={o}>{o}</option>)}
              </select>
            </label>
          )}
        </div>

        <div className="mt-5">
          <p className="m-0 mb-2 text-[13px] text-muted">Or pick a validation sample:</p>
          <div className="flex flex-wrap gap-2">
            {samples.map((s) => (
              <button key={s.file} type="button" onClick={() => pickSample(s)} title={s.label ?? s.findings?.join(", ") ?? ""}
                aria-label={`Sample ${s.file}, ${s.label ?? (s.findings?.length ? s.findings.join(", ") : "no findings")}`}
                className="border border-rule-strong bg-sheet p-1 hover:border-ink">
                <img src={sampleUrl(s.file)} alt="" className="px h-12 w-12" />
              </button>
            ))}
          </div>
        </div>
      </section>

      {error && <div className="mt-6"><Notice title="The slice was returned">{error}</Notice></div>}
      {!blob && <p className="py-12 text-center font-serif text-xl italic text-muted">Choose a slice to begin.</p>}

      {blob && preview && (
        <section className="flex flex-wrap gap-10 py-10">
          <div className="flex-[1_1_340px]">
            <Plate key={preview} src={preview} alt="The chosen slice" className="mx-auto w-[340px] max-w-full">
              {mode === "organ" && heat && <HeatOverlay drops={heat.drops} />}
            </Plate>
            {mode === "organ" && <p className="mt-3 font-serif text-base leading-snug"><strong>Plate 1.</strong> Red wash: covering that 4 by 4 patch lowered p({heat?.predicted.name ?? "…"}) the most. An occlusion map, not a diagnosis.</p>}
          </div>

          <div className="min-w-0 flex-[999_1_480px]">
            {busy && <p className="font-serif text-xl italic text-muted">Stetho is listening…</p>}
            {organ && (
              <div className="anim-rise">
                <p className="m-0 font-mono text-[13px] uppercase text-muted">Stetho hears</p>
                <p className="m-0 font-serif text-[56px] leading-none">{organ.predicted.name}</p>
                <p className="mt-1 font-mono">p = {organ.predicted.probability.toFixed(3)}</p>
                {organ.given && (
                  <p className={`mt-3 font-serif text-xl ${organ.given.suspect_score > 0.5 ? "text-pen" : "text-teal"}`}>
                    Your label, <em>{organ.given.name}</em>, has suspect score {organ.given.suspect_score.toFixed(2)}
                    {organ.given.suspect_score > 0.5 ? ": worth a second look." : ": it sounds right."}
                  </p>
                )}
                <div className="mt-5"><Readings top={organ.top} /></div>
                <p className={`mt-3 font-mono text-[13px] ${organ.liver.flagged ? "text-pen" : "text-muted"}`}>
                  Liver screen {organ.liver.flagged ? "flags this slice" : "does not flag this slice"}: p(liver) {organ.liver.probability.toFixed(3)}, threshold {organ.liver.threshold.toFixed(3)}
                  {meta && ` (recall ${meta.organ.liver_validation.recall.toFixed(3)} on validation)`}.
                </p>
              </div>
            )}
            {chest && (
              <div className="anim-rise">
                <Notice title="Experimental">The chest model is weak{chestAuc != null && ` (mean ROC AUC ${fmt(chestAuc)} on half of validation)`}. Treat these as prompts to look, not findings.</Notice>
                <p className="mb-1 mt-5 font-serif text-xl">Possibly missing tags: {chest.possibly_missing.length ? <strong>{chest.possibly_missing.join(", ")}</strong> : <em>none</em>}</p>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full border-collapse text-[15px]">
                    <caption className="pb-2 text-left font-mono text-xs">FINDINGS, MOST LIKELY FIRST · threshold tuned per finding on validation</caption>
                    <thead><tr className="border-y-2 border-ink"><th scope="col" className="p-2 text-left">Finding</th><th scope="col" className="p-2 text-right">p</th><th scope="col" className="p-2 text-right">Threshold</th><th scope="col" className="p-2 text-left">Flag</th></tr></thead>
                    <tbody>
                      {chest.findings.map((f) => (
                        <tr key={f.name} className="border-b border-rule">
                          <td className="p-2">{f.name}</td><td className="p-2 text-right font-mono">{f.probability.toFixed(3)}</td>
                          <td className="p-2 text-right font-mono text-muted">{f.threshold.toFixed(3)}</td>
                          <td className={`p-2 ${f.flagged ? "font-semibold text-pen" : "text-muted"}`}>{f.flagged ? "above" : "below"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {blob && mode === "organ" && (
        <section className="max-w-[520px] border-t-2 border-ink pt-4">
          <DenoiseFigure source={blob} />
        </section>
      )}
    </main>
  );
}
