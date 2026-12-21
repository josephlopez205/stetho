"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import InkCircle from "@/components/InkCircle";
import Kicker from "@/components/Kicker";
import Notice from "@/components/Notice";
import Plate from "@/components/Plate";
import { auditFiles, findMetric, fmt, PLANTED, sampleBatch, type AuditRow } from "@/lib/api";
import { useMeta } from "@/lib/useMeta";

const METHODS = [
  { n: "i.", t: "Submission", d: "Upload one ZIP of PNG or JPEG slices with a labels.csv, or pick files. Nothing is stored." },
  { n: "ii.", t: "Review", d: "A refined CNN scores 11 organs. Suspect score is 1 minus its probability of the label you gave." },
  { n: "iii.", t: "Decision", d: "You keep or amend each queried label, then export the corrected CSV and a printed report." },
];

const CONTENTS = [
  { t: "Where it listened", d: "Occlusion heatmap over each slice", href: "/check/" },
  { t: "Hear the heartbeat", d: "The batch as sound; suspects skip a beat", href: "/audit/" },
  { t: "Dataset trace", d: "One trace for the batch; click a spike", href: "/audit/" },
  { t: "Confusion explorer", d: "Given against heard; click to filter", href: "/audit/" },
  { t: "Keyboard review", d: "K keep, R amend, U undo, arrows to move", href: "/audit/" },
  { t: "ZIP + labels.csv", d: "One drop for the whole batch", href: "/audit/" },
  { t: "Denoise slider", d: "Noisy against denoised, side by side", href: "/check/" },
  { t: "Printable report", d: "Counts, decisions and caveats", href: "/audit/" },
];

export default function Home() {
  const { meta, error } = useMeta();
  const [plates, setPlates] = useState<AuditRow[] | null>(null);
  const [demoError, setDemoError] = useState<string | null>(null);

  useEffect(() => {
    if (!meta) return;
    sampleBatch(meta, PLANTED)
      .then(({ files, labels }) => auditFiles(files, labels))
      .then((r) => {
        const suspects = r.rows.filter((x) => x.suspect_score > 0.5);
        const calm = r.rows.filter((x) => x.suspect_score <= 0.5).sort((a, b) => a.index - b.index);
        setPlates([...suspects, ...calm].slice(0, 12).sort((a, b) => a.index - b.index));
      })
      .catch((e: Error) => setDemoError(e.message));
  }, [meta]);

  const cnn = meta && findMetric(meta, "G", "Refined CNN, seed 42 (final)");
  const chest = meta && findMetric(meta, "F1", "CNN (full training split)");
  const circled = plates?.filter((p) => p.suspect_score > 0.5) ?? [];
  const plantedCircled = circled.filter((p) => PLANTED[p.file]).length;
  const plantedShown = plates?.filter((p) => PLANTED[p.file]).length ?? 0;

  return (
    <main className="mx-auto max-w-[1200px] px-4 sm:px-10">
      <div className="pt-4 text-center">
        <p className="m-0 font-mono text-[13px] text-muted">Vol. 1 · No. 1 · The Journal of Label Quality</p>
      </div>

      <section className="flex flex-wrap gap-12 border-b border-rule-strong py-12">
        <div className="anim-rise min-w-0 flex-[999_1_560px]" style={{ animationDelay: ".1s" }}>
          <Kicker>Original article · Label QA</Kicker>
          <h1 className="mt-3 font-serif text-[clamp(48px,6vw,88px)] font-normal leading-none tracking-tight">
            Listen closely to your <em className="text-teal">labels.</em>
          </h1>
          <p className="mt-5 font-serif text-2xl leading-snug text-[#3A3F42]">
            A CNN reads every CT slice in your dataset and returns a review queue, loudest doubts first. A person signs off every correction.
          </p>
          <div className="mt-8 flex flex-wrap gap-3.5">
            <Link href="/audit/" className="rounded bg-teal px-6 py-4 font-semibold text-sheet no-underline hover:bg-teal-deep hover:text-sheet">Submit a dataset for review</Link>
            <Link href="/check/" className="rounded border border-ink px-6 py-4 text-ink no-underline hover:bg-ink hover:text-paper">Check one slice</Link>
          </div>
        </div>
        <div className="anim-rise flex-[1_1_300px] self-start" style={{ animationDelay: ".4s" }}>
          <Notice>
            <strong>Not for clinical use.</strong> Stetho reviews dataset labels. It must never inform a diagnosis or any decision about a patient. Uploads are read in memory and never stored.
          </Notice>
        </div>
      </section>

      <section aria-labelledby="fig1" className="border-b border-rule-strong py-12">
        {error && <Notice title="The API is not answering">{error}</Notice>}
        {demoError && <Notice title="The demo could not run">{demoError}</Notice>}
        <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-[18px]">
          {(plates ?? Array.from({ length: 12 }, () => null)).map((p, i) => (
            <figure key={p?.file ?? i} className="m-0">
              {p ? (
                <Plate src={p.image} alt={`CT slice labelled ${p.given_label}`} delay={i * 0.18}>
                  {p.suspect_score > 0.5 && <InkCircle note={`${p.predicted_label}?`} delay={2.4 + i * 0.18} />}
                </Plate>
              ) : <div className="aspect-square bg-wash" />}
              <figcaption className="mt-2 font-mono text-xs text-muted">
                {p ? `${String.fromCharCode(97 + i)}. ${p.given_label} · suspect ${p.suspect_score.toFixed(2)}` : "developing…"}
              </figcaption>
            </figure>
          ))}
        </div>
        <p id="fig1" className="mt-6 max-w-[820px] font-serif text-lg leading-normal">
          <strong>Figure 1.</strong> Twelve validation slices, run live through the model. Red marks are Stetho&apos;s queries: the given label scores below 0.5.
          {plates && ` We swapped ${plantedShown} of these labels on purpose; ${plantedCircled} of them are circled. ${circled.length - plantedCircled > 0 ? `The other ${circled.length - plantedCircled} circled slice${circled.length - plantedCircled > 1 ? "s are" : " is"} the model's own mistake${circled.length - plantedCircled > 1 ? "s" : ""}, which a reviewer would dismiss.` : ""}`}
        </p>
      </section>

      <section id="table1" className="flex flex-wrap gap-12 border-b border-rule-strong py-12">
        <div className="flex-[1_1_340px]">
          <h2 className="m-0 font-serif text-[44px] font-normal leading-tight">Results, with the footnotes kept.</h2>
          <p className="mt-4 text-[17px] leading-relaxed text-[#3A3F42]">Every number here is read from the project&apos;s results through the API. Where a number flatters the model, the footnote says why.</p>
        </div>
        <div className="min-w-0 flex-[999_1_560px] overflow-x-auto">
          {meta && cnn ? (
            <table className="w-full border-collapse text-base">
              <caption className="pb-2.5 text-left font-mono text-[13px]">TABLE 1 · Refined CNN, seed 42</caption>
              <thead>
                <tr className="border-y-2 border-ink"><th scope="col" className="p-2 text-left">Measure</th><th scope="col" className="p-2 text-right">Value</th><th scope="col" className="p-2 text-left">Split</th></tr>
              </thead>
              <tbody>
                {[
                  ["Planted label errors ranked in the top 10%", "1", fmt(meta.label_flip_experiment.mean), "Validation"],
                  ["Random-order baseline", "", fmt(meta.label_flip_experiment.random_baseline), "By construction"],
                  [`Accuracy, 11 organs (95% CI ${fmt(cnn.test_ci_low)} to ${fmt(cnn.test_ci_high)})`, "2", fmt(cnn.test_accuracy), "Test, used once"],
                  ["Accuracy on validation", "3", fmt(cnn.score), "Validation"],
                  [meta.published_baseline.model + ", published", "", fmt(meta.published_baseline.accuracy), meta.published_baseline.source],
                  [`Liver screen recall / precision at p ≥ ${fmt(meta.organ.liver_threshold)}`, "3", `${fmt(meta.organ.liver_validation.recall)} / ${fmt(meta.organ.liver_validation.precision)}`, "Validation"],
                  ["Chest findings, mean ROC AUC", "", fmt(chest?.score ?? null), "Validation half"],
                ].map(([m, fn, v, s], i) => (
                  <tr key={m} className="anim-rise border-b border-rule" style={{ animationDelay: `${i * 0.08}s` }}>
                    <td className="p-3 pl-2">{m}{fn && <sup className="text-pen">{fn}</sup>}</td>
                    <td className="p-3 text-right font-mono font-medium">{v}</td>
                    <td className="p-3 text-muted">{s}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="font-serif italic text-muted">Setting the table…</p>}
          <ol className="mt-4 pl-5 text-sm leading-relaxed text-[#3A3F42]">
            <li>Random flips are easier to catch than real label errors. Mean of three seeds.</li>
            <li>Test slices from one scan are correlated, so this interval is too narrow.</li>
            <li>Validation also tuned early stopping and this threshold, so it is optimistic.</li>
          </ol>
        </div>
      </section>

      <section className="border-b border-rule-strong py-12">
        <h2 className="mb-7 mt-0 font-serif text-[44px] font-normal">Methods</h2>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-9">
          {METHODS.map((m) => (
            <div key={m.n} className="border-t border-ink pt-3.5">
              <p className="m-0 font-serif text-[56px] leading-none text-teal">{m.n}</p>
              <h3 className="mb-1.5 mt-2.5 text-xl">{m.t}</h3>
              <p className="m-0 leading-relaxed text-[#3A3F42]">{m.d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-wrap gap-12 border-b border-rule-strong py-12">
        <h2 className="m-0 flex-[1_1_340px] font-serif text-[44px] font-normal">Contents of the workspace</h2>
        <ol className="m-0 flex-[999_1_560px] list-none p-0">
          {CONTENTS.map((c) => (
            <li key={c.t} className="flex items-baseline gap-2.5 border-b border-dotted border-[#A8A294] py-2.5">
              <Link href={c.href} className="font-serif text-[21px] text-ink no-underline hover:text-teal">{c.t}</Link>
              <span aria-hidden="true" className="min-w-5 flex-1 -translate-y-1 border-b border-dotted border-[#A8A294]" />
              <span className="max-w-[380px] text-right text-[15px] text-muted">{c.d}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-b border-rule-strong py-12">
        <h2 className="mb-5 mt-0 font-serif text-[44px] font-normal">Limitations</h2>
        <div className="font-serif text-[19px] leading-relaxed [column-gap:48px] [columns:2_320px]">
          {(meta?.caveats ?? []).map((c, i) => <p key={i} className="m-0 mb-3.5 break-inside-avoid">{c}</p>)}
        </div>
      </section>

      <section className="py-20 text-center">
        <p className="anim-nudge m-0 font-hand text-[34px] text-pen">Reviewer 2 is ready when you are.</p>
        <h2 className="mt-2 font-serif text-[clamp(44px,6vw,84px)] font-normal leading-none">Send your labels for review.</h2>
        <Link href="/audit/" className="mt-8 inline-block rounded bg-teal px-8 py-4 text-lg font-semibold text-sheet no-underline hover:bg-teal-deep hover:text-sheet">Open the workspace</Link>
      </section>
    </main>
  );
}
