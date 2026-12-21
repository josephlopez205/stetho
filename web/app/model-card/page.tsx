"use client";

import Figure from "@/components/Figure";
import Notice from "@/components/Notice";
import { findMetric, fmt, numberWord, type Meta } from "@/lib/api";
import { useMeta } from "@/lib/useMeta";

const AXIS = [0.8, 1.0];
const pos = (v: number, [lo, hi] = AXIS) => `${(((v - lo) / (hi - lo)) * 100).toFixed(2)}%`;

type Dot = { name: string; split: string; v: number; lo?: number | null; hi?: number | null; tone: "teal" | "grey" | "open" };

function accuracyDots(meta: Meta): Dot[] {
  const cnn = findMetric(meta, "G", "Refined CNN, seed 42 (final)");
  const svc = findMetric(meta, "G", "SVC (tuned) (final)");
  const dots: Dot[] = [];
  if (cnn?.score != null) dots.push({ name: "Refined CNN", split: "validation", v: cnn.score, tone: "teal" });
  if (cnn?.test_accuracy != null) dots.push({ name: "Refined CNN", split: "test, used once", v: cnn.test_accuracy, lo: cnn.test_ci_low, hi: cnn.test_ci_high, tone: "teal" });
  if (svc?.test_accuracy != null) dots.push({ name: "Tuned SVC", split: "test, used once", v: svc.test_accuracy, lo: svc.test_ci_low, hi: svc.test_ci_high, tone: "grey" });
  dots.push({ name: meta.published_baseline.model, split: `published, ${meta.published_baseline.source}`, v: meta.published_baseline.accuracy, tone: "open" });
  return dots;
}

const DOT = {
  teal: "bg-teal border-teal",
  grey: "bg-muted border-muted",
  open: "bg-sheet border-ink",
};

function DotRow({ d, axis = AXIS }: { d: Dot; axis?: number[] }) {
  const color = d.tone === "teal" ? "var(--color-teal)" : d.tone === "grey" ? "var(--color-muted)" : "var(--color-ink)";
  return (
    <>
      <span>{d.name}<span className="block text-[13px] text-muted">{d.split}</span></span>
      <span className="relative h-6 border-l border-faint">
        <span className="anim-grow absolute left-0 top-[11px] h-0.5 bg-rule" style={{ width: pos(d.v, axis) }} />
        {d.lo != null && d.hi != null && (
          <span className="absolute top-1 h-4 border-x-2" style={{ left: pos(d.lo, axis), width: `calc(${pos(d.hi, axis)} - ${pos(d.lo, axis)})`, borderColor: color }} />
        )}
        <span className={`absolute top-[5px] -ml-[7px] h-3.5 w-3.5 rounded-full border-2 ${DOT[d.tone]}`} style={{ left: pos(d.v, axis) }} />
      </span>
      <span className="text-right font-mono">{fmt(d.v)}</span>
    </>
  );
}

function Axis({ ticks }: { ticks: string[] }) {
  return (
    <>
      <span />
      <span className="flex justify-between font-mono text-[12px] text-muted" aria-hidden="true">{ticks.map((t) => <span key={t}>{t}</span>)}</span>
      <span />
    </>
  );
}

const plot = "grid grid-cols-[minmax(120px,200px)_minmax(0,1fr)_56px] items-center gap-x-4 gap-y-[18px] text-[15px]";
const h2 = "mb-3.5 mt-0 font-serif text-[32px] font-normal leading-tight";
const section = "flex flex-wrap gap-x-16 gap-y-8 border-b border-rule py-12";

export default function ModelCard() {
  const { meta, error } = useMeta();
  const flip = meta?.label_flip_experiment;
  const ae = meta && findMetric(meta, "F2", "Autoencoder denoiser");
  const knn = meta && findMetric(meta, "F2", "KNN denoiser");
  const cnn = meta && findMetric(meta, "G", "Refined CNN, seed 42 (final)");

  return (
    <main className="mx-auto max-w-[1200px] px-4 pb-24 sm:px-8">
      <div className="flex flex-wrap items-end gap-x-16 gap-y-5 border-b border-ink pb-8 pt-12">
        <h1 className="m-0 flex-[1_1_420px] font-serif text-[clamp(40px,5vw,64px)] font-normal leading-none">Model card</h1>
        <p className="m-0 flex-[1_1_420px] font-serif text-[20px] leading-normal text-body">What runs behind Stetho, how well it does, and where the numbers flatter it. Every figure comes from the project&apos;s results file.</p>
      </div>
      {error && <div className="mt-6"><Notice title="The API is not answering">{error}</Notice></div>}
      {!meta && !error && <p className="py-10 font-serif text-[20px] italic text-muted">Loading the results…</p>}

      {meta && (
        <>
          <section aria-labelledby="ms" className="border-b border-rule py-12">
            <h2 id="ms" className={`${h2} mb-5`}>Models served</h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-[15px]">
                <thead><tr className="border-b border-t-2 border-b-ink border-t-ink"><th scope="col" className="w-[18%] p-2.5 text-left font-medium">Model</th><th scope="col" className="p-2.5 text-left font-medium">What it is</th><th scope="col" className="w-[30%] p-2.5 text-left font-medium">Used for</th></tr></thead>
                <tbody className="leading-normal">
                  <tr className="border-b border-rule"><th scope="row" className="p-2.5 py-3.5 text-left font-medium">Organ classifier</th><td className="p-2.5 py-3.5">Refined CNN, seed 42{cnn?.hyperparameters && ` (${cnn.hyperparameters})`}. 28 × 28 grey in, {meta.organ.classes.length} organ probabilities out.</td><td className="p-2.5 py-3.5">Suspect scores, queries, the occlusion map</td></tr>
                  <tr className="border-b border-rule"><th scope="row" className="p-2.5 py-3.5 text-left font-medium">Liver screen</th><td className="p-2.5 py-3.5">The same model, flagging p(liver) ≥ {fmt(meta.organ.liver_threshold)}, the highest threshold that kept recall at {fmt(meta.organ.liver_validation.target_recall, 2)} on validation.</td><td className="p-2.5 py-3.5">A high-recall flag on every slice</td></tr>
                  <tr className="border-b border-rule"><th scope="row" className="p-2.5 py-3.5 text-left font-medium">Chest findings</th><td className="p-2.5 py-3.5">Small CNN with {meta.chest.findings.length} independent outputs. {meta.chest.threshold_note}</td><td className="p-2.5 py-3.5">Experimental hints on chest X-rays</td></tr>
                  <tr className="border-b-2 border-ink"><th scope="row" className="p-2.5 py-3.5 text-left font-medium">Denoiser</th><td className="p-2.5 py-3.5">Convolutional autoencoder trained on {meta.denoiser.training_noise}.{ae?.score != null && ` PSNR ${ae.score.toFixed(2)} dB on ${ae.data}`}{knn?.score != null && `, against ${knn.score.toFixed(2)} dB for a KNN denoiser`}.</td><td className="p-2.5 py-3.5">The optional clean-up before reading</td></tr>
                </tbody>
              </table>
            </div>
            <p className="mb-0 mt-3.5 text-[14px] text-muted">All of them run as ONNX files on the CPU. Uploads are read in memory and never stored.</p>
          </section>

          <section aria-labelledby="acc" className={section}>
            <div className="flex-[1_1_300px]">
              <h2 id="acc" className={h2}>Accuracy, against the published baseline</h2>
              {cnn && <p className="m-0 text-[16px] leading-relaxed text-body">The refined CNN scores {fmt(cnn.score)} on validation but {fmt(cnn.test_accuracy)} on the test split, which was used once.{cnn.test_accuracy != null && cnn.test_accuracy < meta.published_baseline.accuracy && ` That is below the published ${meta.published_baseline.model} at the same resolution.`}</p>}
            </div>
            <div className="min-w-0 flex-[999_1_560px]">
              <Figure n={1} caption={<>Accuracy on {meta.organ.classes.length} organs. Brackets are 95% bootstrap intervals. Test slices from one scan are correlated, so the intervals are too narrow.</>}>
                <div className={plot}>
                  {accuracyDots(meta).map((d) => <DotRow key={d.name + d.split} d={d} />)}
                  <Axis ticks={["0.80", "0.85", "0.90", "0.95", "1.00"]} />
                </div>
              </Figure>
            </div>
          </section>

          {flip && (
            <section aria-labelledby="flip" className={section}>
              <div className="flex-[1_1_300px]">
                <h2 id="flip" className={h2}>Does the queue find wrong labels?</h2>
                <p className="m-0 text-[16px] leading-relaxed text-body">{flip.description} {numberWord(flip.seeds.length, true)} seeds.</p>
              </div>
              <div className="min-w-0 flex-[999_1_560px]">
                <Figure n={2} caption={<>Share of flipped labels in the top {Math.round(flip.top_fraction * 100)}%: {flip.recall_in_top.map((x) => fmt(x)).join(", ")} (mean {fmt(flip.mean)}, sd {fmt(flip.std)}). Random flips are easier to catch than real annotation mistakes, and validation also tuned the model, so expect less on your data.</>}>
                  <div className={plot}>
                    <span>Stetho&apos;s ranking<span className="block text-[13px] text-muted">seeds {flip.seeds.join(", ")}</span></span>
                    <span className="relative h-6 border-l border-faint">
                      <span className="anim-grow absolute left-0 top-[11px] h-0.5 bg-rule" style={{ width: pos(flip.mean, [0, 1]) }} />
                      {flip.recall_in_top.map((x, i) => (
                        <span key={i} className="absolute top-[5px] -ml-[7px] h-3.5 w-3.5 rounded-full bg-teal opacity-70" style={{ left: pos(x, [0, 1]) }} />
                      ))}
                    </span>
                    <span className="text-right font-mono">{fmt(flip.mean)}</span>
                    <DotRow d={{ name: "Random order", split: "by construction", v: flip.random_baseline, tone: "open" }} axis={[0, 1]} />
                    <Axis ticks={["0", "0.5", "1"]} />
                  </div>
                </Figure>
              </div>
            </section>
          )}

          <section aria-labelledby="ds" className={section}>
            <h2 id="ds" className={`${h2} flex-[1_1_300px]`}>Data and splits</h2>
            <dl className="m-0 grid min-w-0 flex-[999_1_560px] grid-cols-[minmax(120px,200px)_minmax(0,1fr)] text-[16px] leading-relaxed">
              {[
                ["Training", "OrganAMNIST training split, from 115 CT scans. Slices carry no scan ID, so cross-validation folds share patients and its scores are optimistic."],
                ["Validation", "Early stopping, the liver and chest thresholds, the label-flip test and every sample on this site."],
                ["Test", "Scored once, for the final report. Never used by the site."],
                ["Liver screen", `Recall ${fmt(meta.organ.liver_validation.recall)} and precision ${fmt(meta.organ.liver_validation.precision)} at p ≥ ${fmt(meta.organ.liver_threshold)}, on validation.`],
              ].map(([t, d], i) => (
                <div key={t} className="contents">
                  <dt className={`py-3 font-medium ${i ? "border-t border-rule" : "border-t border-ink"}`}>{t}</dt>
                  <dd className={`m-0 py-3 ${i ? "border-t border-rule" : "border-t border-ink"}`}>{d}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="lim" className="pt-12">
            <h2 id="lim" className={`${h2} mb-5`}>Limitations</h2>
            <ol className="m-0 pl-6 font-serif text-[18px] leading-normal [column-gap:64px] [columns:2_380px]">
              <li className="mb-3.5 break-inside-avoid"><strong>Not for clinical use.</strong> Stetho reviews dataset labels and must not inform any decision about a patient.</li>
              {meta.caveats.map((c, i) => <li key={i} className="mb-3.5 break-inside-avoid">{c}</li>)}
            </ol>
          </section>
        </>
      )}
    </main>
  );
}
