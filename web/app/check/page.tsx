"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import DenoiseFigure from "@/components/DenoiseFigure";
import Details from "@/components/Details";
import HeatOverlay, { heatMethod, heatSentence } from "@/components/HeatOverlay";
import Notice from "@/components/Notice";
import Plate from "@/components/Plate";
import Readings from "@/components/Readings";
import {
  checkChest, checkOrgan, explain, findMetric, fmt, ORGANS, sampleUrl, toBlob,
  type ChestResult, type ExplainResult, type OrganResult, type Sample,
} from "@/lib/api";
import { useFileDrop } from "@/lib/useFileDrop";
import { useMeta } from "@/lib/useMeta";
import { band, findingName, organLower, organName, pct, QUERY, STRONG, sure } from "@/lib/words";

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
  const [showDenoise, setShowDenoise] = useState(false); // runs only when asked for

  function choose(b: Blob, sample: Sample | null = null) {
    setBlob(b); setPicked(sample); setError(null); setShowDenoise(false);
    setGiven(sample?.dataset === "organ" ? sample.label ?? "" : "");
    setPreview((old) => { if (old?.startsWith("blob:")) URL.revokeObjectURL(old); return URL.createObjectURL(b); });
  }

  const drop = useFileDrop((files) => {
    const image = files.find((f) => /\.(png|jpe?g)$/i.test(f.name) || /^image\/(png|jpeg)$/.test(f.type));
    if (image) choose(image);
    else setError("Drop a PNG or JPEG image.");
  });

  async function pickSample(s: Sample) {
    setMode(s.dataset);
    choose(await toBlob(sampleUrl(s.file)), s);
  }

  function switchMode(m: Mode) {
    if (m === mode) return;
    setMode(m); setBlob(null); setPreview(null); setPicked(null); setOrgan(null); setHeat(null); setChest(null); setShowDenoise(false);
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
        <h1 className="m-0 flex-[1_1_420px] font-serif text-[clamp(40px,5vw,64px)] font-normal leading-none">Check one image</h1>
        <div role="group" aria-label="Kind of image" className="flex overflow-hidden rounded-[3px] border border-ink">
          {(["organ", "chest"] as Mode[]).map((m, i) => (
            <button key={m} type="button" onClick={() => switchMode(m)} aria-pressed={mode === m}
              className={`min-h-11 cursor-pointer border-0 px-5 text-[15px] transition-colors ${i ? "border-l border-l-ink" : ""} ${mode === m ? "bg-ink text-paper" : "bg-transparent text-ink hover:bg-select"}`}>
              {m === "organ" ? "Abdominal / chest CT" : "Chest X-ray (experimental)"}
            </button>
          ))}
        </div>
      </div>
      {metaError && <div className="mt-6"><Notice title="The API is not answering">{metaError}</Notice></div>}

      <div className="flex flex-wrap items-start gap-x-16 gap-y-10 pt-9">
        <section aria-labelledby="input" className="min-w-0 flex-[1_1_320px]">
          <h2 id="input" className="mb-3.5 mt-0 font-serif text-[24px] font-normal">Your {mode === "organ" ? "CT image" : "X-ray"}</h2>
          <label {...drop.props} className="drop-target flex min-h-[140px] cursor-pointer flex-col items-center justify-center gap-1.5 border border-dashed border-faint p-5 text-center transition-colors hover:border-ink focus-within:outline-2 focus-within:outline-teal">
            <span className="text-[16px]">{drop.over ? "Drop the image to read it" : <>Drop a PNG or JPEG here, or <span className="text-teal underline underline-offset-[3px]">choose one from your computer</span></>}</span>
            <span className="text-[13px] text-muted">Up to 2 MB. Shrunk to 28 × 28 pixels in greyscale, so {mode === "organ" ? "a small crop centred on one organ" : "a whole frontal chest X-ray"} works best.</span>
            <input type="file" accept=".png,.jpg,.jpeg" className={hidden} onChange={(e) => e.target.files?.[0] && choose(e.target.files[0])} />
          </label>
          <p className="mb-2.5 mt-6 text-[13px] text-muted">Or use an example image (held back from training)</p>
          <div className="grid grid-cols-6 gap-2">
            {samples.map((s) => (
              <button key={s.file} type="button" onClick={() => pickSample(s)} aria-pressed={picked?.file === s.file}
                aria-label={`Example ${s.file}, ${s.label ? `labelled ${organLower(s.label)}` : s.findings?.length ? `labelled with ${s.findings.map(findingName).join(", ").toLowerCase()}` : "no findings"}`}
                className="aspect-square cursor-pointer border-0 bg-viewer p-0 transition-opacity hover:opacity-80"
                style={{ outline: picked?.file === s.file ? "2px solid var(--color-teal)" : undefined, outlineOffset: 2 }}>
                <img src={sampleUrl(s.file)} alt="" className="px block h-full w-full" />
              </button>
            ))}
          </div>
          {mode === "organ" && (
            <>
              <label htmlFor="given" className="mb-2 mt-6 block text-[13px] text-muted">What is it labelled as? (optional)</label>
              <select id="given" value={given} onChange={(e) => setGiven(e.target.value)} className="min-h-12 w-full rounded-[3px] border border-ink bg-sheet px-2.5 text-[16px]">
                <option value="">Not labelled</option>
                {ORGANS.map((o) => <option key={o} value={o}>{organName(o)}</option>)}
              </select>
            </>
          )}
          {mode === "chest" && picked && (
            <p className="mb-0 mt-6 text-[14px]">Labelled with: {picked.findings?.length ? picked.findings.map(findingName).join(", ") : "no findings"}</p>
          )}
        </section>

        <section aria-label="Reading" className="min-w-0 flex-[999_1_560px]">
          {error && <Notice title="The image could not be read">{error}</Notice>}
          {!blob && !error && <p className="m-0 font-serif text-[20px] italic text-muted">Choose {mode === "organ" ? "a CT image" : "an X-ray"} to see what Stetho makes of it.</p>}
          <p aria-live="polite" role="status" className="sr-only">{busy ? "Reading the image…" : organ ? `Stetho sees ${organLower(organ.predicted.name)}, ${sure(organ.predicted.probability)}.` : chest ? "Findings ready." : ""}</p>
          {blob && busy && !organ && !chest && <p className="m-0 font-serif text-[20px] italic text-muted">Reading…</p>}

          {mode === "organ" && organ && preview && (
            <div className="anim-fade flex flex-wrap items-start gap-x-10 gap-y-7">
              <figure className="m-0 max-w-[380px] flex-[1_1_300px]">
                <div className="bg-viewer p-3.5">
                  <Plate key={preview} src={preview} alt="The chosen CT image" imgClassName={heatOn && heat && heat.max_drop > 0 ? "grayscale brightness-75" : ""}>
                    {heatOn && heat && <HeatOverlay drops={heat.drops} />}
                  </Plate>
                </div>
                <label className="mt-1.5 inline-flex min-h-11 cursor-pointer items-center gap-2 text-[14px]">
                  <input type="checkbox" checked={heatOn} onChange={() => setHeatOn((v) => !v)} className="h-[18px] w-[18px] accent-pen" />
                  Shade the regions Stetho relied on
                </label>
                {heat && <figcaption className="font-serif text-[16px] leading-normal text-body">{heatSentence(heat.predicted.name, heat.predicted.probability, heat.max_drop)}</figcaption>}
              </figure>
              <div className="min-w-0 flex-[1_1_260px]">
                {organ.given && organ.given.suspect_score > QUERY ? (
                  <div className="mb-6 border-y border-pen py-3">
                    <p className="m-0 text-[15px] font-medium text-pen">Check this label</p>
                    <p className="mb-0 mt-1 font-serif text-[26px] leading-snug">
                      Labelled {organLower(organ.given.name)}, but Stetho sees {organLower(organ.predicted.name)}, {sure(organ.predicted.probability)}.
                    </p>
                    <p className="mb-0 mt-1.5 text-[15px] text-body">{band(organ.given.suspect_score)}. It is {sure(organ.given.probability)} this is {organLower(organ.given.name)}.</p>
                  </div>
                ) : organ.given ? (
                  <div className="mb-6 border-y border-teal py-3">
                    <p className="m-0 text-[15px] font-medium text-teal-deep">Agrees</p>
                    <p className="mb-0 mt-1 font-serif text-[26px] leading-snug">Labelled {organLower(organ.given.name)}, and Stetho sees {organLower(organ.predicted.name)}, {sure(organ.predicted.probability)}.</p>
                  </div>
                ) : (
                  <div className="mb-6">
                    <p className="m-0 text-[13px] text-muted">Stetho sees</p>
                    <p className="mb-0 mt-1 font-serif text-[44px] leading-none">{organName(organ.predicted.name)}</p>
                    <p className="mb-0 mt-1.5 text-[15px] text-body">{sure(organ.predicted.probability)}. Choose its label to see whether Stetho agrees.</p>
                  </div>
                )}
                <Readings top={organ.top} />
                <p className="mb-0 mt-5 border-t border-ink pt-3 text-[15px]">Liver check: {organ.liver.flagged ? "marked as liver" : "not marked as liver"}.</p>
                <Details className="mt-5">
                  <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                    <dt className="text-muted">p({organ.predicted.name})</dt><dd className="m-0 font-mono">{organ.predicted.probability.toFixed(3)}</dd>
                    {organ.given && <><dt className="text-muted">Disagreement score</dt><dd className="m-0 font-mono">{organ.given.suspect_score.toFixed(3)}</dd></>}
                    <dt className="text-muted">p(liver)</dt><dd className="m-0 font-mono">{organ.liver.probability.toFixed(3)} (marked at ≥ {organ.liver.threshold.toFixed(3)})</dd>
                  </dl>
                  <p className="mb-0 mt-2">The disagreement score is 1 − p(label) from the CNN. Above {QUERY} the label is flagged. Above {STRONG} the disagreement is called strong, which is a display choice and not a tuned threshold.</p>
                  {heat && <p className="mb-0 mt-2">{heatMethod(heat.predicted.name, heat.max_drop)}</p>}
                </Details>
              </div>
            </div>
          )}

          {mode === "chest" && chest && preview && (
            <div className="anim-fade flex flex-wrap items-start gap-x-10 gap-y-7">
              <figure className="m-0 max-w-[300px] flex-[1_1_240px]">
                <Plate key={preview} src={preview} alt="The chosen chest X-ray" />
              </figure>
              <div className="min-w-0 flex-[999_1_420px]">
                <h2 className="mb-2 mt-0 font-serif text-[30px] font-normal leading-tight">Findings worth a second look</h2>
                <p className="mb-5 mt-0 max-w-[62ch] text-[15px] leading-relaxed text-body">
                  The chest X-ray tool is weak and experimental. A finding is suggested when Stetho&apos;s estimate is above that finding&apos;s level. A suggestion is a prompt to look at the X-ray again. It is not a finding.
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-[15px]">
                    <thead><tr className="border-b border-t-2 border-b-ink border-t-ink"><th scope="col" className="p-2 text-left font-medium">Finding</th><th scope="col" className="p-2 text-right font-medium">Stetho&apos;s estimate</th><th scope="col" className="p-2 text-right font-medium">Suggested above</th><th scope="col" className="p-2 text-left font-medium">Compared with your label</th></tr></thead>
                    <tbody>
                      {chest.findings.map((f) => {
                        const isGiven = givenFindings.has(f.name);
                        const status = isGiven ? (f.flagged ? "Your label: agrees" : "Your label: Stetho does not suggest it") : f.flagged ? "Not in your label: worth a look" : "";
                        return (
                          <tr key={f.name} className="border-b border-rule">
                            <td className={`p-2 ${f.flagged ? "font-medium" : ""}`}>{findingName(f.name)}</td>
                            <td className="p-2 text-right">{pct(f.probability)}</td>
                            <td className="p-2 text-right text-muted">{pct(f.threshold)}</td>
                            <td className={`p-2 ${isGiven && f.flagged ? "text-teal-deep" : "text-pen"}`}>{status}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <Details className="mt-5">
                  <p className="m-0">Estimates are sigmoid outputs of a CNN trained on ChestMNIST. {meta?.chest.threshold_note}{chestAuc != null && ` Mean ROC AUC ${fmt(chestAuc)} on half of the validation split.`}</p>
                  <ul className="mb-0 mt-2 pl-5">{chest.findings.map((f) => <li key={f.name} className="font-mono text-[13px]">{f.name}: p {f.probability.toFixed(3)}, threshold {f.threshold.toFixed(3)}</li>)}</ul>
                </Details>
              </div>
            </div>
          )}
        </section>
      </div>

      {mode === "organ" && blob && organ && (
        <section aria-labelledby="dn" className="mt-16 border-t border-rule pt-8">
          {!showDenoise ? (
            <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-4">
              <div className="max-w-[60ch]">
                <h2 id="dn" className="m-0 font-serif text-[24px] font-normal leading-tight">Does noise reduction change the answer?</h2>
                <p className="mb-0 mt-1.5 text-[15px] leading-relaxed text-body">Add grain to this image, reduce it again, and compare what Stetho sees each time.</p>
              </div>
              <button type="button" onClick={() => setShowDenoise(true)} className="btn btn-outline">Run the comparison</button>
            </div>
          ) : (
            <div className="anim-fade flex flex-wrap items-start gap-x-16 gap-y-8">
              <div className="flex-[1_1_300px]">
                <h2 id="dn" className="mb-3.5 mt-0 font-serif text-[28px] font-normal leading-tight">Does noise reduction change the answer?</h2>
                <p className="m-0 text-[16px] leading-relaxed text-body">Grain is added to this image, then the noise reduction tool tries to remove it. Drag across the image to compare.</p>
              </div>
              <div className="min-w-0 flex-[999_1_560px]"><DenoiseFigure source={blob} n={1} /></div>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
