"use client";

import Details from "@/components/Details";
import Figure from "@/components/Figure";
import Notice from "@/components/Notice";
import { findMetric, fmt, numberWord, type Meta } from "@/lib/api";
import { useMeta } from "@/lib/useMeta";
import { inHundred } from "@/lib/words";

const AXIS = [0.8, 1.0];
const pos = (v: number, [lo, hi] = AXIS) => `${(((v - lo) / (hi - lo)) * 100).toFixed(2)}%`;

type Dot = { name: string; split: string; v: number; lo?: number | null; hi?: number | null; tone: "teal" | "grey" | "open" };

function accuracyDots(meta: Meta): Dot[] {
  const cnn = findMetric(meta, "G", "Refined CNN, seed 42 (final)");
  const svc = findMetric(meta, "G", "SVC (tuned) (final)");
  const dots: Dot[] = [];
  if (cnn?.score != null) dots.push({ name: "Stetho", split: "held-back images (flattering)", v: cnn.score, tone: "teal" });
  if (cnn?.test_accuracy != null) dots.push({ name: "Stetho", split: "images it never saw", v: cnn.test_accuracy, lo: cnn.test_ci_low, hi: cnn.test_ci_high, tone: "teal" });
  if (svc?.test_accuracy != null) dots.push({ name: "A simpler model we tried", split: "images it never saw", v: svc.test_accuracy, lo: svc.test_ci_low, hi: svc.test_ci_high, tone: "grey" });
  dots.push({ name: "Published reference", split: `${meta.published_baseline.model}, ${meta.published_baseline.source}`, v: meta.published_baseline.accuracy, tone: "open" });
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
      <span className="text-right">{inHundred(d.v)}</span>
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

const plot = "grid grid-cols-[minmax(120px,210px)_minmax(0,1fr)_76px] items-center gap-x-4 gap-y-[18px] text-[15px]";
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
        <h1 className="m-0 flex-[1_1_420px] font-serif text-[clamp(40px,5vw,64px)] font-normal leading-none">About the models</h1>
        <p className="m-0 flex-[1_1_420px] font-serif text-[20px] leading-normal text-body">What Stetho is made of, how often it is right, and when not to trust it. Every figure comes from the project&apos;s results file.</p>
      </div>
      {error && <div className="mt-6"><Notice title="The API is not answering">{error}</Notice></div>}
      {!meta && !error && <p className="py-10 font-serif text-[20px] italic text-muted">Loading the results…</p>}

      {meta && (
        <>
          <section aria-labelledby="ms" className={section}>
            <h2 id="ms" className={`${h2} flex-[1_1_300px]`}>The four tools</h2>
            <dl className="m-0 grid min-w-0 flex-[999_1_560px] grid-cols-[minmax(120px,200px)_minmax(0,1fr)] text-[16px] leading-relaxed">
              {[
                ["Organ reader", `Looks at a small CT crop and says which of ${numberWord(meta.organ.classes.length)} organs it shows, and how sure it is. Every flag on this site comes from it.`],
                ["Liver check", `The same reader, set to mark an image as liver only when it is very sure. It finds about ${Math.round(meta.organ.liver_validation.recall * 100)} in 100 liver images${meta.organ.liver_validation.precision >= 1 ? ", and every image it marked was liver" : ""}.`],
                ["Chest X-ray tool", `Suggests which of ${meta.chest.findings.length} findings a chest X-ray may show. It is weak; treat it as experimental.`],
                ["Noise reduction", "Removes artificial grain from an image. It learned only that kind of grain, so on a clean image it can make things worse."],
              ].map(([t, d], i) => (
                <div key={t} className="contents">
                  <dt className={`py-3 font-medium ${i ? "border-t border-rule" : "border-t border-ink"}`}>{t}</dt>
                  <dd className={`m-0 py-3 ${i ? "border-t border-rule" : "border-t border-ink"}`}>{d}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="acc" className={section}>
            <div className="flex-[1_1_300px]">
              <h2 id="acc" className={h2}>How often the organ reader is right</h2>
              {cnn?.test_accuracy != null && (
                <p className="m-0 text-[16px] leading-relaxed text-body">
                  On images it never saw, Stetho names the organ correctly {inHundred(cnn.test_accuracy)} times.
                  {cnn.test_accuracy < meta.published_baseline.accuracy && ` That is less often than a published reference model (${inHundred(meta.published_baseline.accuracy)}).`}
                  {" "}On the held-back images used to tune it, it looks better than it is.
                </p>
              )}
            </div>
            <div className="min-w-0 flex-[999_1_560px]">
              <Figure n={1} caption={<>Correct organ out of every 100 images, {numberWord(meta.organ.classes.length)} organs. Brackets show the uncertainty; images from one scan look alike, so the real uncertainty is wider.</>}>
                <div className={plot}>
                  {accuracyDots(meta).map((d) => <DotRow key={d.name + d.split} d={d} />)}
                  <Axis ticks={["80", "85", "90", "95", "100"]} />
                </div>
              </Figure>
            </div>
          </section>

          {flip && (
            <section aria-labelledby="flip" className={section}>
              <div className="flex-[1_1_300px]">
                <h2 id="flip" className={h2}>Does it find wrong labels?</h2>
                <p className="m-0 text-[16px] leading-relaxed text-body">
                  We took held-back images, swapped 1 in {Math.round(1 / flip.flip_rate)} labels to a random wrong organ, and checked where those labels landed in Stetho&apos;s list.
                  {" "}About {inHundred(flip.mean)} were in the top {Math.round(flip.top_fraction * 100)}%. Checking in random order would find {inHundred(flip.random_baseline)}.
                  {" "}Real labelling mistakes are subtler, so expect fewer on your data.
                </p>
              </div>
              <div className="min-w-0 flex-[999_1_560px]">
                <Figure n={2} caption={<>Wrong labels found in the top {Math.round(flip.top_fraction * 100)}% of the list, out of every 100. Each teal dot is one repeat of the test with a different random swap.</>}>
                  <div className={plot}>
                    <span>Stetho&apos;s list<span className="block text-[13px] text-muted">{numberWord(flip.seeds.length)} repeats</span></span>
                    <span className="relative h-6 border-l border-faint">
                      <span className="anim-grow absolute left-0 top-[11px] h-0.5 bg-rule" style={{ width: pos(flip.mean, [0, 1]) }} />
                      {flip.recall_in_top.map((x, i) => (
                        <span key={i} className="absolute top-[5px] -ml-[7px] h-3.5 w-3.5 rounded-full bg-teal opacity-70" style={{ left: pos(x, [0, 1]) }} />
                      ))}
                    </span>
                    <span className="text-right">{inHundred(flip.mean)}</span>
                    <DotRow d={{ name: "Random order", split: "for comparison", v: flip.random_baseline, tone: "open" }} axis={[0, 1]} />
                    <Axis ticks={["0", "50", "100"]} />
                  </div>
                </Figure>
              </div>
            </section>
          )}

          <section aria-labelledby="lim" className="border-b border-rule py-12">
            <h2 id="lim" className={`${h2} mb-5`}>When not to trust it</h2>
            <ol className="m-0 pl-6 font-serif text-[18px] leading-normal [column-gap:64px] [columns:2_380px]">
              <li className="mb-3.5 break-inside-avoid"><strong>Not for diagnosis or patient care.</strong> Stetho checks dataset labels and must not inform any decision about a patient.</li>
              {cnn?.test_accuracy != null && <li className="mb-3.5 break-inside-avoid">It is wrong on about {Math.round(100 - cnn.test_accuracy * 100)} in 100 new images. A flag means look again, not that the label is wrong.</li>}
              <li className="mb-3.5 break-inside-avoid">It only knows small 28 × 28 pixel crops centred on one organ, from a public research set. Full slices, other scanners or other crops are outside what it has seen.</li>
              <li className="mb-3.5 break-inside-avoid">Left and right follow the research dataset&apos;s labels. Check them against your own convention before trusting a left/right flag.</li>
              <li className="mb-3.5 break-inside-avoid">The chest X-ray tool is weak. Its suggestions are prompts to look, never findings.</li>
              <li className="mb-3.5 break-inside-avoid">Noise reduction learned only artificial grain and can make a clean image read worse.</li>
              <li className="mb-3.5 break-inside-avoid">Images are read in memory and never stored. Do not upload images of real patients.</li>
            </ol>
          </section>

          <section aria-labelledby="tech" className="pt-12">
            <h2 id="tech" className={`${h2} mb-5`}>Technical details</h2>
            <Details title="Models, data and splits, in machine-learning terms">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] border-collapse text-[14px]">
                  <thead><tr className="border-b border-t-2 border-b-ink border-t-ink"><th scope="col" className="w-[18%] p-2 text-left font-medium">Model</th><th scope="col" className="p-2 text-left font-medium">What it is</th><th scope="col" className="w-[30%] p-2 text-left font-medium">Used for</th></tr></thead>
                  <tbody className="leading-normal">
                    <tr className="border-b border-rule"><th scope="row" className="p-2 text-left font-medium">Organ classifier</th><td className="p-2">Refined CNN, seed 42{cnn?.hyperparameters && ` (${cnn.hyperparameters})`}. 28 × 28 grey in, {meta.organ.classes.length} organ probabilities out.</td><td className="p-2">Suspect score (1 − p(given label)), flags above 0.5, the occlusion map</td></tr>
                    <tr className="border-b border-rule"><th scope="row" className="p-2 text-left font-medium">Liver screen</th><td className="p-2">The same model, flagging p(liver) ≥ {fmt(meta.organ.liver_threshold)}, the highest threshold that kept recall at {fmt(meta.organ.liver_validation.target_recall, 2)} on validation. Recall {fmt(meta.organ.liver_validation.recall)}, precision {fmt(meta.organ.liver_validation.precision)}.</td><td className="p-2">A high-recall flag on every slice</td></tr>
                    <tr className="border-b border-rule"><th scope="row" className="p-2 text-left font-medium">Chest findings</th><td className="p-2">Small CNN with {meta.chest.findings.length} independent sigmoid outputs. {meta.chest.threshold_note}</td><td className="p-2">Experimental hints on chest X-rays</td></tr>
                    <tr className="border-b-2 border-ink"><th scope="row" className="p-2 text-left font-medium">Denoiser</th><td className="p-2">Convolutional autoencoder trained on {meta.denoiser.training_noise}.{ae?.score != null && ` PSNR ${ae.score.toFixed(2)} dB on ${ae.data}`}{knn?.score != null && `, against ${knn.score.toFixed(2)} dB for a KNN denoiser`}.</td><td className="p-2">The optional clean-up before reading</td></tr>
                  </tbody>
                </table>
              </div>
              <p className="mb-0 mt-3">All models run as ONNX files on the CPU.</p>
              <dl className="mb-0 mt-4 grid grid-cols-[minmax(100px,160px)_minmax(0,1fr)] gap-y-2">
                <dt className="font-medium">Training</dt><dd className="m-0">OrganAMNIST training split, from 115 CT scans. Slices carry no scan ID, so cross-validation folds share patients and its scores are optimistic.</dd>
                <dt className="font-medium">Validation</dt><dd className="m-0">Early stopping, the liver and chest thresholds, the label-flip test and every sample on this site.</dd>
                <dt className="font-medium">Test</dt><dd className="m-0">Scored once, for the final report. Never used by the site.{cnn && ` Refined CNN ${fmt(cnn.test_accuracy)} (95% bootstrap CI ${fmt(cnn.test_ci_low)} to ${fmt(cnn.test_ci_high)}); validation ${fmt(cnn.score)}.`}</dd>
                {flip && <><dt className="font-medium">Label-flip test</dt><dd className="m-0">{flip.description} Recall in top {Math.round(flip.top_fraction * 100)}%: {flip.recall_in_top.map((x) => fmt(x)).join(", ")} (seeds {flip.seeds.join(", ")}; mean {fmt(flip.mean)}, sd {fmt(flip.std)}).</dd></>}
              </dl>
              <p className="mb-1 mt-4 font-medium">Caveats as the project states them</p>
              <ul className="m-0 pl-5">{meta.caveats.map((c, i) => <li key={i} className="mb-1">{c}</li>)}</ul>
            </Details>
          </section>
        </>
      )}
    </main>
  );
}
