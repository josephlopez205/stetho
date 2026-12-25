"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Figure from "@/components/Figure";
import HeatOverlay, { heatSentence } from "@/components/HeatOverlay";
import InkCircle from "@/components/InkCircle";
import Notice from "@/components/Notice";
import Plate from "@/components/Plate";
import Details from "@/components/Details";
import Trace from "@/components/Trace";
import {
  auditFiles, checkOrgan, explain, findMetric, fmt, numberWord, PLANTED, sampleBatch, sampleUrl, toBlob,
  type AuditRow, type ExplainResult, type OrganResult,
} from "@/lib/api";
import { useMeta } from "@/lib/useMeta";
import { band, inHundred, organLower, organName, pct, QUERY, sure } from "@/lib/words";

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

/** The caption line shown under a plate once Stetho's flags are revealed. */
function PlateVerdict({ row }: { row: AuditRow }) {
  const isFlagged = row.suspect_score > QUERY;
  const swapped = !!PLANTED[row.file];
  const reads = `Reads ${organLower(row.predicted_label)}, ${sure(row.predicted_probability)}.`;
  let text: string, tone: string;
  if (swapped && isFlagged) { text = `Wrong label, flagged: ${band(row.suspect_score).toLowerCase()}. ${reads}`; tone = "text-pen font-medium"; }
  else if (swapped) { text = `Wrong label, missed: Stetho agreed with it. ${reads}`; tone = "text-pen font-medium"; }
  else if (isFlagged) { text = `Label is right, flagged anyway. ${reads}`; tone = "text-muted"; }
  else { text = "Agrees with the label."; tone = "text-muted"; }
  return <span className={`anim-fade mt-1 block font-sans ${tone}`}>{text}</span>;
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
  const truth = Object.fromEntries((meta?.samples ?? []).map((s) => [s.file, s.label ?? ""]));

  const cnn = meta && findMetric(meta, "G", "Refined CNN, seed 42 (final)");
  const chest = meta && findMetric(meta, "F1", "CNN (full training split)");
  const flip = meta?.label_flip_experiment;
  const batchQueries = rows?.filter((r) => r.suspect_score > QUERY) ?? [];
  const batchPlanted = batchQueries.filter((r) => PLANTED[r.file]).length;

  const testAcc = cnn?.test_accuracy ?? null;
  const missRate = testAcc != null ? Math.round(100 - testAcc * 100) : null;

  let summary = "Tap an image to mark it. Tap it again to unmark it.";
  if (!plates) {
    summary = error || demoError ? "The sample images could not be loaded." : "Reading the sample images…";
  } else if (revealed) {
    const ownLetters = ownErrors.map((p) => letter(plates.indexOf(p)).replace(".", "")).join(", ");
    const caught = queried.length - ownErrors.length;
    const swaps = caught === planted.length ? `all ${numberWord(caught)} swapped labels` : `${numberWord(caught)} of the ${numberWord(planted.length)} swapped labels`;
    summary = `Stetho flagged ${numberWord(queried.length)} images: ${swaps}`
      + (ownErrors.length ? `, plus ${numberWord(ownErrors.length)} labelled correctly that it misread (${ownLetters}). The reviewer keeps those labels.` : ".")
      + (marked.length ? ` You marked ${numberWord(marked.length)}, and ${numberWord(markedSwapped)} of them ${markedSwapped === 1 ? "was" : "were"} swapped.` : " You did not mark any.");
  } else if (marked.length) {
    summary = `You have marked ${numberWord(marked.length)}. When you are ready, show Stetho's flags.`;
  }

  // The three steps of the demo. The page reveals each one as the visitor reaches it.
  const step = revealed ? 3 : marked.length ? 2 : 1;
  const STEPS = ["Mark the labels you doubt", "Show Stetho's flags", "Try it on your labels"];

  return (
    <main className="mx-auto max-w-[1200px] px-4 sm:px-8">
      <section aria-labelledby="hero" className="pb-16 pt-12 sm:pt-14">
        <ol aria-label="Steps" className="m-0 flex list-none flex-wrap gap-x-8 gap-y-2 p-0 text-[14px]">
          {STEPS.map((t, i) => {
            const n = i + 1, now = n === step, past = n < step;
            return (
              <li key={t} aria-current={now ? "step" : undefined} className={`flex items-center gap-2.5 ${now ? "text-ink" : past ? "text-body" : "text-faint"}`}>
                <span aria-hidden="true" className={`grid h-6 w-6 place-items-center rounded-full border text-[12px] ${now ? "border-ink bg-ink text-paper" : past ? "border-teal bg-teal text-paper" : "border-faint"}`}>
                  {past ? <svg width="11" height="11" viewBox="0 0 12 12"><path d="M2 6.5l2.6 2.5L10 3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg> : n}
                </span>
                <span className={now ? "font-medium" : ""}>{t}</span>
                {past && <span className="sr-only">(done)</span>}
              </li>
            );
          })}
        </ol>

        <div className="mt-8 flex flex-wrap items-end gap-x-16 gap-y-6">
          <h1 id="hero" className="m-0 min-w-0 max-w-[16ch] flex-[999_1_560px] font-serif text-[clamp(40px,5.4vw,76px)] font-normal leading-[1.02] tracking-[-0.02em]">
            {plates ? `${numberWord(planted.length, true)} of these ${numberWord(plates.length)} labels are wrong.` : "Some of these labels are wrong."}
          </h1>
          <p className="m-0 flex-[1_1_300px] text-[17px] leading-relaxed text-body">
            Each image is a small CT crop of one organ, with the label a person gave it. We swapped some labels on purpose. Tap the images whose label you doubt, then compare with Stetho.
          </p>
        </div>

        {error && <div className="mt-8"><Notice title="The API is not answering">{error}</Notice></div>}
        {demoError && <div className="mt-8"><Notice title="The demo could not run">{demoError}</Notice></div>}

        {revealed && plates && (
          <ul aria-label="Key" className="anim-fade mb-0 mt-9 flex list-none flex-wrap gap-x-9 gap-y-3 p-0 text-[15px]">
            <li className="flex items-center gap-3">
              <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><circle cx="13" cy="13" r="11" fill="none" stroke="var(--color-pen)" strokeWidth="2" /></svg>
              <span><strong className="font-medium text-pen">Wrong label, flagged.</strong> The correct label is shown after it.</span>
            </li>
            <li className="flex items-center gap-3">
              <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><circle cx="13" cy="13" r="11" fill="none" stroke="var(--color-muted)" strokeWidth="1.6" strokeDasharray="3 3" /></svg>
              <span><strong className="font-medium">Right label, flagged anyway.</strong> Stetho misread the image, so the reviewer keeps the label.</span>
            </li>
          </ul>
        )}

        <ul aria-busy={!plates} aria-label={plates ? "Sample images" : "Loading the sample images"} className="mt-10 grid list-none grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-5 gap-y-7 p-0">
          {(plates ?? Array.from({ length: PLATES }, () => null)).map((p, i) => (
            <li key={p?.file ?? i}>
              {p ? (
                <>
                  <button type="button" onClick={() => setMarks((m) => ({ ...m, [p.file]: !m[p.file] }))} aria-pressed={!!marks[p.file]}
                    aria-label={`${letter(i)} labelled ${organName(p.given_label)}${marks[p.file] ? ", marked by you" : ""}`}
                    className="relative block w-full cursor-pointer border-0 bg-transparent p-0"
                    style={{ outline: marks[p.file] ? "2px solid var(--color-teal)" : undefined, outlineOffset: 3 }}>
                    <Plate src={p.image} alt="">
                      {revealed && p.suspect_score > QUERY && <InkCircle delay={queried.indexOf(p) * 0.12} dashed={!PLANTED[p.file]} />}
                      {marks[p.file] && (
                        <span className="absolute left-2 top-2 grid h-[22px] w-[22px] place-items-center rounded-full bg-teal" aria-hidden="true">
                          <svg width="12" height="12" viewBox="0 0 12 12"><path d="M2 6.5l2.6 2.5L10 3" fill="none" stroke="var(--color-paper)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                        </span>
                      )}
                    </Plate>
                  </button>
                  <p className="mb-0 mt-3 text-[14px] leading-normal">
                    <span className="text-muted">{letter(i)}</span>{" "}
                    {revealed && PLANTED[p.file]
                      ? <><s className="text-pen decoration-pen">{organName(p.given_label)}</s> <span className="text-ink">{organName(truth[p.file])}</span></>
                      : organName(p.given_label)}
                    {revealed && <PlateVerdict row={p} />}
                  </p>
                </>
              ) : <div className="aspect-square bg-wash" />}
            </li>
          ))}
        </ul>

        <div className="mt-9 flex flex-wrap items-start gap-x-10 gap-y-5">
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => setRevealed((v) => !v)} disabled={!plates}
              className={`btn min-h-12 px-6 text-[16px] ${revealed ? "btn-outline" : "btn-ink"}`}>
              {revealed ? "Hide Stetho's flags" : "Show Stetho's flags"}
            </button>
            {!revealed && <button type="button" onClick={() => setMarks({})} disabled={!marked.length} className="btn btn-quiet min-h-12 px-4 text-[16px]">Clear my marks</button>}
          </div>
          <p aria-live="polite" className="m-0 flex-[1_1_420px] font-serif text-[19px] leading-normal text-body">{summary}</p>
        </div>

        {revealed && plates && (
          <div className="anim-fade mt-12 flex flex-wrap items-center justify-between gap-x-12 gap-y-5 border-y border-ink py-7">
            <div className="max-w-[56ch]">
              <h2 className="m-0 font-serif text-[30px] font-normal leading-tight">Now try it on your own labels</h2>
              <p className="mb-0 mt-2 text-[16px] leading-relaxed text-body">Upload a set of images with their labels and Stetho lists the ones to check first. You decide on each one.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/audit/" className="btn btn-solid min-h-12 px-6 text-[16px]">Review a set of labels</Link>
              <Link href="/check/" className="btn btn-outline min-h-12 px-5 text-[16px]">Check one image</Link>
            </div>
          </div>
        )}

        <p className="mb-0 mt-7 max-w-[760px] text-[13px] text-muted">
          Each image is 28 × 28 pixels, enlarged without smoothing, from a public research set (OrganAMNIST) that Stetho was not trained on. The flags are live output on these files.
        </p>
      </section>

      <section aria-labelledby="how" className="flex flex-wrap gap-x-16 gap-y-10 border-t border-ink py-16">
        <div className="flex-[1_1_320px]">
          <h2 id="how" className="mb-5 mt-0 font-serif text-[34px] font-normal leading-tight">How a review works</h2>
          <ol className="m-0 pl-6 text-[17px] leading-relaxed text-body">
            <li className="mb-3">Upload your images with the labels your team gave them.</li>
            <li className="mb-3">Stetho lists the labels it disagrees with, strongest disagreement first.</li>
            <li>A person keeps or changes each flagged label. Stetho never changes one itself.</li>
          </ol>
          {flip && (
            <p className="mb-0 mt-8 border-t border-rule pt-5 text-[16px] leading-relaxed text-body">
              <strong className="font-medium text-ink">How well it finds them:</strong> when 1 in {Math.round(1 / flip.flip_rate)} labels were swapped at random,
              {" "}{inHundred(flip.mean)} of the wrong ones landed in the top {Math.round(flip.top_fraction * 100)}% of the list. Checking in random order finds {inHundred(flip.random_baseline)}.
              {" "}Real labelling mistakes are harder to catch than random swaps.
            </p>
          )}
        </div>
        <div className="min-w-0 flex-[999_1_560px]">
          {rows ? (
            <Figure n={1} caption={<>All {rows.length} sample images, one bar per image in upload order. Taller bars mean stronger disagreement. The red bars cross the line and are flagged: {numberWord(batchPlanted)} of the swapped labels and {numberWord(batchQueries.length - batchPlanted)} {batchQueries.length - batchPlanted === 1 ? "image" : "images"} Stetho misread.</>}>
              <Trace rows={rows} height={180} />
            </Figure>
          ) : <div className="h-[180px] bg-wash" />}

          {meta && cnn && (
            <Details title="Accuracy and the exact figures" className="mt-8">
              <ul className="m-0 list-none p-0 text-[15px] leading-relaxed">
                {testAcc != null && (
                  <li className="border-b border-rule pb-3">
                    <strong className="font-medium text-ink">Naming the organ.</strong> On images it never saw, Stetho names the organ correctly {inHundred(testAcc)} times.
                    {" "}A published reference model manages {inHundred(meta.published_baseline.accuracy)}{testAcc < meta.published_baseline.accuracy ? ", so Stetho is less accurate than that reference." : "."}
                    {" "}Images from one scan look alike, so this figure is less certain than it seems.
                  </li>
                )}
                <li className="border-b border-rule py-3">
                  <strong className="font-medium text-ink">Liver check.</strong> Of every 100 liver images, it marks {Math.round(meta.organ.liver_validation.recall * 100)} as liver;
                  {" "}{meta.organ.liver_validation.precision >= 1 ? "every image it marked was liver" : `${inHundred(meta.organ.liver_validation.precision)} of the images it marked were liver`}.
                  {" "}Measured on held-back images that also helped tune it, so it flatters Stetho.
                </li>
                {chest?.score != null && (
                  <li className="border-b border-rule py-3">
                    <strong className="font-medium text-ink">Chest X-ray findings: {chest.score < 0.8 ? "weak" : "moderate"}.</strong> Shown one X-ray with a finding and one without, it ranks the right one higher {inHundred(chest.score)} times. Treat its output as experimental.
                  </li>
                )}
              </ul>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-[14px]">
                  <caption className="pb-2 text-left font-mono text-[12px] text-muted">Table 1. Refined CNN, seed 42</caption>
                  <thead>
                    <tr className="border-b border-t-2 border-b-ink border-t-ink">
                      <th scope="col" className="p-2 text-left font-medium">Measure</th>
                      <th scope="col" className="p-2 text-right font-medium">Value</th>
                      <th scope="col" className="p-2 text-left font-medium">Split</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      [`Accuracy, 11 organs (95% CI ${fmt(cnn.test_ci_low)} to ${fmt(cnn.test_ci_high)})`, fmt(cnn.test_accuracy), "Test, used once"],
                      [`${meta.published_baseline.model}, published`, fmt(meta.published_baseline.accuracy), meta.published_baseline.source],
                      ["Accuracy, 11 organs", fmt(cnn.score), "Validation"],
                      [`Liver: sensitivity / positive predictive value at p ≥ ${fmt(meta.organ.liver_threshold)}`, `${fmt(meta.organ.liver_validation.recall)} / ${fmt(meta.organ.liver_validation.precision)}`, "Validation"],
                      ["Chest findings, mean ROC AUC", fmt(chest?.score ?? null), "Half of validation"],
                      ...(flip ? [[`Flipped labels in top ${Math.round(flip.top_fraction * 100)}% (${Math.round(flip.flip_rate * 100)}% flipped, ${flip.seeds.length} seeds)`, `${fmt(flip.mean)} ± ${fmt(flip.std)}`, "Validation"]] : []),
                    ].map(([m, v, sp], i, all) => (
                      <tr key={m} className={i === all.length - 1 ? "border-b-2 border-ink" : "border-b border-rule"}>
                        <td className="p-2">{m}</td>
                        <td className="p-2 text-right font-mono">{v}</td>
                        <td className="p-2 text-muted">{sp}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mb-0 mt-3">The test interval is a bootstrap over slices. Slices from one scan are correlated, so it is too narrow. Validation also set early stopping and the thresholds, so validation numbers are optimistic.</p>
            </Details>
          )}
        </div>
      </section>

      <section aria-labelledby="lis" className="flex flex-wrap items-center gap-x-16 gap-y-8 border-t border-rule py-14">
        <div className="min-w-0 flex-[999_1_520px]">
          {listen ? (
            <Figure n={2} caption={<>
              An image labelled {listen.call.given ? organLower(listen.call.given.name) : "as supplied"}. Stetho sees {organLower(listen.call.predicted.name)}, {sure(listen.call.predicted.probability)}
              {listen.call.top[1] && <>, with {organLower(listen.call.top[1].name)} next ({pct(listen.call.top[1].probability)})</>}.
              {" "}{heatSentence(listen.heat.predicted.name, listen.heat.predicted.probability, listen.heat.max_drop)}
            </>}>
              <div className="flex flex-wrap gap-5">
                <div className="max-w-[280px] flex-[1_1_220px]">
                  <Plate src={listen.src} alt={`CT image labelled ${listen.call.given ? organLower(listen.call.given.name) : ""}`} />
                  <p className="mb-0 mt-2 text-[13px] text-muted">a. as uploaded</p>
                </div>
                <div className="max-w-[280px] flex-[1_1_220px]">
                  <Plate src={listen.src} alt="The same image with the regions Stetho relied on shaded red" imgClassName="grayscale brightness-75">
                    <HeatOverlay drops={listen.heat.drops} />
                  </Plate>
                  <p className="mb-0 mt-2 text-[13px] text-muted">b. regions Stetho relied on</p>
                </div>
              </div>
            </Figure>
          ) : <div className="aspect-[2/1] max-w-[580px] bg-wash" />}
        </div>
        <div className="flex-[1_1_300px]">
          <h2 id="lis" className="mb-3 mt-0 font-serif text-[28px] font-normal leading-tight">See what it relied on</h2>
          <p className="mb-3 mt-0 text-[16px] leading-relaxed text-body">For any image, Stetho can shade the squares that most changed its answer. Shading on the organ supports the flag. Shading on the background or an edge suggests Stetho is wrong.</p>
          <Link href="/check/" className="inline-block py-3 text-[16px]">Try it on one image</Link>
        </div>
      </section>

      <section aria-labelledby="lim" className="border-t border-rule pb-24 pt-12">
        <div className="max-w-[720px]">
          <h2 id="lim" className="mb-4 mt-0 font-serif text-[24px] font-normal">Before you use it</h2>
          <ul className="m-0 pl-5 text-[16px] leading-relaxed text-body">
            <li className="mb-2">It checks dataset labels only. It must not inform a diagnosis or any decision about a patient.</li>
            {missRate != null && <li className="mb-2">It is wrong on about {missRate} in 100 new images, so every flag needs a person to look at it.</li>}
            <li>It was built for 28 × 28 pixel crops centred on one organ. Full CT slices and other images are outside what it has seen.</li>
          </ul>
          <p className="mb-0 mt-4 text-[15px]"><Link href="/model-card/#lim">All limits, and how the models were tested</Link></p>
        </div>
      </section>
    </main>
  );
}
