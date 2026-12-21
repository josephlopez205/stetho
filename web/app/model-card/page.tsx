"use client";

import Kicker from "@/components/Kicker";
import Notice from "@/components/Notice";
import { fmt } from "@/lib/api";
import { useMeta } from "@/lib/useMeta";

export default function ModelCard() {
  const { meta, error } = useMeta();
  const flip = meta?.label_flip_experiment;
  return (
    <main className="mx-auto max-w-[1000px] px-4 pb-16 sm:px-10">
      <section className="border-b border-rule-strong py-10">
        <Kicker>Supplementary material</Kicker>
        <h1 className="mt-2 font-serif text-[clamp(40px,5vw,64px)] font-normal leading-none">Model card</h1>
        <p className="mt-3 font-serif text-xl leading-snug text-[#3A3F42]">What Stetho runs, how well it did, and where it falls short. Every value is read from the project&apos;s results table.</p>
        <div className="mt-6"><Notice><strong>Not for clinical use.</strong> These models were trained on MedMNIST v2 for a course project. They check dataset labels; they do not diagnose.</Notice></div>
      </section>
      {error && <div className="mt-6"><Notice title="The API is not answering">{error}</Notice></div>}
      {!meta && !error && <p className="py-10 font-serif italic text-muted">Fetching the supplementary tables…</p>}

      {meta && (
        <>
          <section className="border-b border-rule-strong py-10">
            <h2 className="mt-0 font-serif text-[36px] font-normal">Models served</h2>
            <dl className="grid grid-cols-[minmax(0,220px)_minmax(0,1fr)] gap-x-6 gap-y-3 text-[16px]">
              <dt className="font-semibold">Organ classifier</dt><dd className="m-0">Refined CNN (three double-convolution blocks with batch normalisation), seed 42, 11 classes: {meta.organ.classes.join(", ")}.</dd>
              <dt className="font-semibold">Liver screen</dt><dd className="m-0">p(liver) from the same CNN, flagged at ≥ {fmt(meta.organ.liver_threshold)}: the highest threshold with {fmt(meta.organ.liver_validation.target_recall, 2)} recall on validation.</dd>
              <dt className="font-semibold">Chest findings</dt><dd className="m-0">Small CNN, 14 findings, experimental. {meta.chest.threshold_note}</dd>
              <dt className="font-semibold">Denoiser</dt><dd className="m-0">Convolutional autoencoder trained on {meta.denoiser.training_noise}.</dd>
              <dt className="font-semibold">Serving</dt><dd className="m-0">ONNX models on onnxruntime, CPU only. Uploads are processed in memory and never stored.</dd>
            </dl>
          </section>

          <section className="border-b border-rule-strong py-10">
            <h2 className="mt-0 font-serif text-[36px] font-normal">Results quoted from the project</h2>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[15px]">
                <caption className="pb-2 text-left font-mono text-xs">FROM results/summary_table.csv</caption>
                <thead><tr className="border-y-2 border-ink"><th scope="col" className="p-2 text-left">Model</th><th scope="col" className="p-2 text-left">Metric</th><th scope="col" className="p-2 text-left">Data</th><th scope="col" className="p-2 text-right">Score</th><th scope="col" className="p-2 text-right">Test accuracy (95% CI)</th></tr></thead>
                <tbody>
                  {meta.metrics.map((m) => (
                    <tr key={m.part + m.model} className="border-b border-rule">
                      <td className="p-2">{m.model}</td><td className="p-2">{m.metric}</td><td className="p-2 text-muted">{m.data}</td>
                      <td className="p-2 text-right font-mono">{fmt(m.score)}</td>
                      <td className="p-2 text-right font-mono">{m.test_accuracy == null ? "" : `${fmt(m.test_accuracy)} (${fmt(m.test_ci_low)} to ${fmt(m.test_ci_high)})`}</td>
                    </tr>
                  ))}
                  <tr className="border-b border-rule">
                    <td className="p-2">{meta.published_baseline.model} (published)</td><td className="p-2">accuracy / AUC</td><td className="p-2 text-muted">{meta.published_baseline.source}</td>
                    <td className="p-2 text-right font-mono">{fmt(meta.published_baseline.accuracy)} / {fmt(meta.published_baseline.auc)}</td><td />
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {flip && (
            <section className="border-b border-rule-strong py-10">
              <h2 className="mt-0 font-serif text-[36px] font-normal">Does the ranking find wrong labels?</h2>
              <p className="font-serif text-lg leading-relaxed">{flip.description}</p>
              <p className="font-serif text-lg leading-relaxed">
                Result: <strong>{fmt(flip.mean)}</strong> (± {fmt(flip.std)}) over seeds {flip.seeds.join(", ")} ({flip.recall_in_top.map((x) => fmt(x)).join(", ")}), against <strong>{fmt(flip.random_baseline, 2)}</strong> for a random order.
                Random flips are easier to catch than real mistakes, and the model used the validation split for early stopping, so expect less on real data.
              </p>
            </section>
          )}

          <section className="py-10">
            <h2 className="mt-0 font-serif text-[36px] font-normal text-pen">Limitations</h2>
            <ol className="pl-6 font-serif text-lg leading-relaxed">{meta.caveats.map((c, i) => <li key={i} className="mb-2">{c}</li>)}</ol>
          </section>
        </>
      )}
    </main>
  );
}
