"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Figure from "@/components/Figure";
import HeatOverlay, { heatSentence } from "@/components/HeatOverlay";
import InkCircle from "@/components/InkCircle";
import Notice from "@/components/Notice";
import Plate from "@/components/Plate";
import Trace, { QUERY } from "@/components/Trace";
import {
  auditFiles, checkOrgan, explain, findMetric, fmt, numberWord, PLANTED, sampleBatch, sampleUrl, toBlob,
  type AuditRow, type ExplainResult, type OrganResult,
} from "@/lib/api";
import { useMeta } from "@/lib/useMeta";

const PLATES = 12;
const LISTEN_SAMPLE = "organ_09_1.png";

/** Every planted row and every query, the calm row closest to the line, then calm rows spread
 *  evenly across the batch so the grid shows a range of organs. Returned in upload order. */
function pickPlates(rows: AuditRow[]) {
  const must = rows.filter((r) => PLANTED[r.file] || r.suspect_score > QUERY);
  const calm = rows.filter((r) => !must.includes(r)).sort((a, b) => b.suspect_score - a.suspect_score);
  const picked = [...must, ...calm.slice(0, 1)];
  const rest = calm.slice(1).sort((a, b) => a.index - b.index);
  const k = Math.min(Math.max(0, PLATES - picked.length), rest.length);
  for (let i = 0; i < k; i++) picked.push(rest[Math.floor((i + 0.5) * rest.length / k)]);
  return picked.slice(0, PLATES).sort((a, b) => a.index - b.index);
}

export default function Home() {
  const { meta, error } = useMeta();
  const [rows, setRows] = useState<AuditRow[] | null>(null);
  const [demoError, setDemoError] = useState<string | null>(null);
  const [marks, setMarks] = useState<Record<string, boolean>>({});
  const [revealed, setRevealed] = useState(false);
  const [listen, setListen] = useState<{ src: string; heat: ExplainResult; call: OrganResult } | null>(null);

  useEffect(() => {
    if (!meta) return;
    sampleBatch(meta, PLANTED)
      .then(({ files, labels }) => auditFiles(files, labels))
      .then((r) => setRows(r.rows))
      .catch((e: Error) => setDemoError(e.message));
    const file = meta.samples.find((s) => s.file === LISTEN_SAMPLE)?.file ?? meta.samples.find((s) => s.dataset === "organ")?.file;
    if (file) {
      toBlob(sampleUrl(file))
        .then((b) => Promise.all([explain(b), checkOrgan(b, { given: PLANTED[file] })]))
        .then(([heat, call]) => setListen({ src: sampleUrl(file), heat, call }))
        .catch(() => {});
    }
  }, [meta]);

  const plates = rows ? pickPlates(rows) : null;
  const planted = plates?.filter((p) => PLANTED[p.file]) ?? [];
  const queried = plates?.filter((p) => p.suspect_score > QUERY) ?? [];
  const ownErrors = queried.filter((p) => !PLANTED[p.file]);
  const marked = plates?.filter((p) => marks[p.file]) ?? [];
  const markedSwapped = marked.filter((p) => PLANTED[p.file]).length;
  const letter = (i: number) => `${String.fromCharCode(97 + i)}.`;

  const cnn = meta && findMetric(meta, "G", "Refined CNN, seed 42 (final)");
  const chest = meta && findMetric(meta, "F1", "CNN (full training split)");
  const flip = meta?.label_flip_experiment;
  const batchQueries = rows?.filter((r) => r.suspect_score > QUERY) ?? [];
  const batchPlanted = batchQueries.filter((r) => PLANTED[r.file]).length;

  let summary = "Select a slice to mark it.";
  if (plates && revealed) {
    const ownLetters = ownErrors.map((p) => letter(plates.indexOf(p)).replace(".", "")).join(", ");
    const caught = queried.length - ownErrors.length;
    const swaps = caught === planted.length ? `all ${numberWord(caught)} swapped labels` : `${numberWord(caught)} of the ${numberWord(planted.length)} swapped labels`;
    summary = `Stetho queried ${numberWord(queried.length)} slices: ${swaps}`
      + (ownErrors.length ? `, plus ${numberWord(ownErrors.length)} labelled correctly that the model misread (${ownLetters}). A reviewer keeps those.` : ".")
      + (marked.length ? ` You marked ${numberWord(marked.length)}, and ${numberWord(markedSwapped)} of them ${markedSwapped === 1 ? "was" : "were"} swapped.` : " You did not mark any.");
  } else if (marked.length) {
    summary = `You have marked ${numberWord(marked.length)}.`;
  }

  return (
    <main className="mx-auto max-w-[1200px] px-4 sm:px-8">
      <section aria-labelledby="hero" className="border-b border-rule pb-14 pt-14 sm:pt-16">
        <div className="flex flex-wrap items-end gap-x-16 gap-y-8">
          <div className="min-w-0 flex-[999_1_560px]">
            <p className="m-0 mb-4 font-mono text-[13px] text-muted">Label review for CT organ datasets</p>
            <h1 id="hero" className="m-0 max-w-[14ch] font-serif text-[clamp(44px,6vw,84px)] font-normal leading-none tracking-[-0.02em]">
              {plates ? `${numberWord(planted.length, true)} of these ${numberWord(plates.length)} labels are wrong.` : "Some of these labels are wrong."}
            </h1>
          </div>
          <p className="m-0 flex-[1_1_300px] font-serif text-[22px] leading-snug text-body">
            We swapped them on purpose. Mark the ones you would question, then compare with the slices Stetho queries.
          </p>
        </div>

        {error && <div className="mt-8"><Notice title="The API is not answering">{error}</Notice></div>}
        {demoError && <div className="mt-8"><Notice title="The demo could not run">{demoError}</Notice></div>}

        <ul className="mt-11 grid list-none grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-5 gap-y-7 p-0">
          {(plates ?? Array.from({ length: PLATES }, () => null)).map((p, i) => (
            <li key={p?.file ?? i}>
              {p ? (
                <>
                  <button type="button" onClick={() => setMarks((m) => ({ ...m, [p.file]: !m[p.file] }))} aria-pressed={!!marks[p.file]}
                    aria-label={`${letter(i)} labelled ${p.given_label}${marks[p.file] ? ", marked by you" : ""}`}
                    className="relative block w-full cursor-pointer border-0 bg-transparent p-0"
                    style={{ outline: marks[p.file] ? "2px solid var(--color-teal)" : undefined, outlineOffset: 3 }}>
                    <Plate src={p.image} alt="">
                      {revealed && p.suspect_score > QUERY && <InkCircle delay={queried.indexOf(p) * 0.12} />}
                      {marks[p.file] && (
                        <span className="absolute left-2 top-2 grid h-[22px] w-[22px] place-items-center rounded-full bg-teal" aria-hidden="true">
                          <svg width="12" height="12" viewBox="0 0 12 12"><path d="M2 6.5l2.6 2.5L10 3" fill="none" stroke="var(--color-paper)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                        </span>
                      )}
                    </Plate>
                  </button>
                  <p className="mb-0 mt-2.5 font-mono text-[13px] leading-normal">
                    <span className="text-muted">{letter(i)}</span> {p.given_label}
                    {revealed && (
                      <span className={`anim-fade block ${p.suspect_score > QUERY ? "text-pen" : "text-muted"}`}>
                        {p.suspect_score.toFixed(3)}{p.suspect_score > QUERY && ` queried, reads ${p.predicted_label}`}{PLANTED[p.file] && ". Swapped."}
                      </span>
                    )}
                  </p>
                </>
              ) : <div className="aspect-square bg-wash" />}
            </li>
          ))}
        </ul>

        <div className="mt-9 flex flex-wrap items-start gap-x-10 gap-y-5">
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => setRevealed((v) => !v)} disabled={!plates}
              className="min-h-12 cursor-pointer rounded-[3px] border-0 bg-ink px-6 text-[16px] font-medium text-paper disabled:opacity-50">
              {revealed ? "Hide the queries" : "Show Stetho's queries"}
            </button>
            <button type="button" onClick={() => setMarks({})} className="min-h-12 cursor-pointer rounded-[3px] border border-ink bg-transparent px-5 text-[16px]">Clear my marks</button>
          </div>
          <p aria-live="polite" className="m-0 flex-[1_1_420px] font-serif text-[19px] leading-normal text-body">{summary}</p>
        </div>
        <p className="mb-0 mt-7 max-w-[760px] text-[13px] text-muted">
          Slices are 28 × 28 pixels from the OrganAMNIST validation split, enlarged without smoothing. Scores are the live model&apos;s output on these files.
        </p>
      </section>

      <section aria-labelledby="how" className="flex flex-wrap gap-x-[72px] gap-y-10 border-b border-rule py-[72px]">
        <div className="flex-[1_1_340px]">
          <h2 id="how" className="mb-4 mt-0 font-serif text-[40px] font-normal leading-tight">How a label gets queried</h2>
          <p className="mb-3.5 mt-0 text-[17px] leading-relaxed text-body">The CNN gives every slice a probability for each of 11 organs. The suspect score is one minus the probability of the label you supplied.</p>
          <p className="m-0 text-[17px] leading-relaxed text-body">Sort by that score and the doubtful labels come first. Anything above 0.5 is queried, and a person decides whether to keep or amend it.</p>
        </div>
        <div className="min-w-0 flex-[999_1_560px]">
          {rows ? (
            <Figure n={2} caption={<>Suspect scores for all {rows.length} sample slices, in upload order. Red bars cross the line and are queried: {numberWord(batchPlanted)} of the swapped labels and {numberWord(batchQueries.length - batchPlanted)} of the model&apos;s own errors.</>}>
              <Trace rows={rows} height={180} />
            </Figure>
          ) : <div className="h-[180px] bg-wash" />}
        </div>
      </section>

      <section aria-labelledby="res" className="flex flex-wrap gap-x-[72px] gap-y-10 border-b border-rule py-[72px]">
        <div className="flex-[1_1_340px]">
          <h2 id="res" className="mb-7 mt-0 font-serif text-[40px] font-normal leading-tight">Results, footnotes included</h2>
          {flip && (
            <>
              <p className="m-0 font-serif text-[112px] leading-[0.9] tracking-[-0.03em] text-teal">{fmt(flip.mean)}</p>
              <p className="mb-0 mt-3.5 max-w-[34ch] text-[16px] leading-relaxed text-body">
                of deliberately flipped labels land in the top {Math.round(flip.top_fraction * 100)}% of the queue. Random order would catch {fmt(flip.random_baseline)}. Validation split, mean of {numberWord(flip.seeds.length)} seeds.<sup className="text-pen">1</sup>
              </p>
            </>
          )}
        </div>
        <div className="min-w-0 flex-[999_1_560px] overflow-x-auto">
          {meta && cnn ? (
            <table className="w-full border-collapse text-[16px]">
              <caption className="pb-2.5 text-left font-mono text-[13px] text-muted">Table 1. Refined CNN, seed 42</caption>
              <thead>
                <tr className="border-b border-t-2 border-b-ink border-t-ink">
                  <th scope="col" className="p-2.5 text-left font-medium">Measure</th>
                  <th scope="col" className="p-2.5 text-right font-medium">Value</th>
                  <th scope="col" className="p-2.5 text-left font-medium">Split</th>
                </tr>
              </thead>
              <tbody>
                {[
                  [`Accuracy, 11 organs (95% CI ${fmt(cnn.test_ci_low)} to ${fmt(cnn.test_ci_high)})`, "2", fmt(cnn.test_accuracy), "Test, used once"],
                  [`${meta.published_baseline.model}, published`, "", fmt(meta.published_baseline.accuracy), meta.published_baseline.source],
                  ["Accuracy, 11 organs", "3", fmt(cnn.score), "Validation"],
                  [`Liver screen recall / precision at p ≥ ${fmt(meta.organ.liver_threshold)}`, "3", `${fmt(meta.organ.liver_validation.recall)} / ${fmt(meta.organ.liver_validation.precision)}`, "Validation"],
                  ["Chest findings, mean ROC AUC", "", fmt(chest?.score ?? null), "Half of validation"],
                ].map(([m, fn, v, s], i, all) => (
                  <tr key={m} className={i === all.length - 1 ? "border-b-2 border-ink" : "border-b border-rule"}>
                    <td className="p-3 pl-2.5">{m}{fn && <sup className="text-pen">{fn}</sup>}</td>
                    <td className="p-3 text-right font-mono">{v}</td>
                    <td className="p-3 text-muted">{s}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <div className="h-[280px] bg-wash" />}
          <ol className="mb-0 mt-4 pl-5 text-[14px] leading-relaxed text-body">
            <li>Random flips are easier to catch than real annotation mistakes.</li>
            <li>Test slices from one scan are correlated, so this interval is too narrow.{cnn && meta && cnn.test_accuracy != null && cnn.test_accuracy < meta.published_baseline.accuracy && " The model falls short of the published baseline."}</li>
            <li>Validation also set early stopping and this threshold, so these numbers are optimistic.</li>
          </ol>
        </div>
      </section>

      <section aria-labelledby="lis" className="flex flex-wrap items-start gap-x-[72px] gap-y-10 border-b border-rule py-[72px]">
        <div className="min-w-0 flex-[999_1_560px]">
          {listen ? (
            <Figure n={3} caption={<>
              A slice labelled {listen.call.given?.name ?? "as supplied"}. The model reads {listen.call.predicted.name} ({listen.call.predicted.probability.toFixed(3)})
              {listen.call.top[1] && <>, with {listen.call.top[1].name} second ({listen.call.top[1].probability.toFixed(3)})</>}.
              {" "}{heatSentence(listen.heat.predicted.name, listen.heat.predicted.probability, listen.heat.max_drop)}
            </>}>
              <div className="flex flex-wrap gap-5">
                <div className="max-w-[320px] flex-[1_1_240px]">
                  <Plate src={listen.src} alt={`CT slice labelled ${listen.call.given?.name ?? ""}`} />
                  <p className="mb-0 mt-2 font-mono text-[13px] text-muted">a. as uploaded</p>
                </div>
                <div className="max-w-[320px] flex-[1_1_240px]">
                  <Plate src={listen.src} alt="The same slice with its occlusion map" imgClassName="grayscale brightness-75">
                    <HeatOverlay drops={listen.heat.drops} />
                  </Plate>
                  <p className="mb-0 mt-2 font-mono text-[13px] text-muted">b. where it listened</p>
                </div>
              </div>
            </Figure>
          ) : <div className="aspect-[2/1] max-w-[660px] bg-wash" />}
        </div>
        <div className="flex-[1_1_340px]">
          <h2 id="lis" className="mb-4 mt-0 font-serif text-[40px] font-normal leading-tight">Where it listened</h2>
          <p className="mb-3.5 mt-0 text-[17px] leading-relaxed text-body">A query is only useful if a reviewer can see why it was raised. Every slice in the workspace can show its occlusion map, so you can tell an organ the model recognised from a pattern it latched onto.</p>
          <Link href="/check/" className="inline-block py-3 text-[16px]">Try it on one slice</Link>
        </div>
      </section>

      <section aria-labelledby="lim" className="border-b border-rule py-[72px]">
        <h2 id="lim" className="mb-6 mt-0 font-serif text-[40px] font-normal">What Stetho cannot do</h2>
        <ol className="m-0 pl-6 font-serif text-[18px] leading-normal [column-gap:64px] [columns:2_380px]">
          <li className="mb-3.5 break-inside-avoid">It reviews dataset labels. It must not inform a diagnosis or any decision about a patient.</li>
          {(meta?.caveats ?? []).map((c, i) => <li key={i} className="mb-3.5 break-inside-avoid">{c}</li>)}
          <li className="mb-3.5 break-inside-avoid">Uploads are read in memory and never stored. Do not upload images of real patients.</li>
        </ol>
      </section>

      <section className="flex flex-wrap items-end justify-between gap-x-12 gap-y-6 pb-24 pt-[72px]">
        <h2 className="m-0 max-w-[18ch] font-serif text-[clamp(36px,4.5vw,60px)] font-normal leading-[1.05]">Bring a ZIP of slices and a labels.csv.</h2>
        <Link href="/audit/" className="inline-flex min-h-[52px] items-center rounded-[3px] bg-teal px-7 text-[17px] font-medium text-paper no-underline hover:bg-teal-deep hover:text-paper">Open the workspace</Link>
      </section>
    </main>
  );
}
