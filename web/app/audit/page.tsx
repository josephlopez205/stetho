"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ConfusionGrid from "@/components/ConfusionGrid";
import DenoiseFigure from "@/components/DenoiseFigure";
import HeatOverlay from "@/components/HeatOverlay";
import InkCircle from "@/components/InkCircle";
import Kicker from "@/components/Kicker";
import Notice from "@/components/Notice";
import Plate from "@/components/Plate";
import Readings from "@/components/Readings";
import Trace from "@/components/Trace";
import {
  auditFiles, auditZip, explain, ORGANS, PLANTED, sampleBatch, toBlob,
  type AuditResult, type AuditRow, type ExplainResult,
} from "@/lib/api";
import { Heartbeat } from "@/lib/heartbeat";
import { useMeta } from "@/lib/useMeta";

type Decision = { kind: "kept" | "amended"; label: string };
const QUERY = 0.5;

export default function AuditPage() {
  const { meta } = useMeta();
  const [result, setResult] = useState<AuditResult | null>(null);
  const [source, setSource] = useState("");
  const [demo, setDemo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [history, setHistory] = useState<string[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [filter, setFilter] = useState<[string, string] | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [heatOn, setHeatOn] = useState(true);
  const [heat, setHeat] = useState<Record<string, ExplainResult>>({});
  const [amendTo, setAmendTo] = useState<string>("");
  const [sound, setSound] = useState(false);
  const [beat, setBeat] = useState<number | null>(null);
  const heart = useRef<Heartbeat | null>(null);
  const [denoiseSource, setDenoiseSource] = useState<Blob | null>(null);

  const rows = useMemo(() => result?.rows ?? [], [result]);
  const queries = rows.filter((r) => r.suspect_score > QUERY);
  const queue = rows.filter((r) => (showAll || r.suspect_score > QUERY) && (!filter || (r.given_label === filter[0] && r.predicted_label === filter[1])));
  const cur = rows.find((r) => r.file === sel) ?? null;
  const done = queries.filter((r) => decisions[r.file]).length;

  function load(promise: Promise<AuditResult>, label: string, isDemo: boolean) {
    setBusy(true); setError(null);
    promise.then((r) => {
      setResult(r); setSource(label); setDemo(isDemo); setDecisions({}); setHistory([]); setFilter(null); setHeat({});
      setSel(r.rows[0]?.file ?? null);
    }).catch((e: Error) => setError(e.message)).finally(() => setBusy(false));
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const picked = (data.getAll("images") as File[]).filter((f) => f.size > 0);
    const labels = data.get("labels") as File | null;
    if (!labels || labels.size === 0) return setError("Add a labels.csv with the columns file and label.");
    const zip = picked.find((f) => f.name.toLowerCase().endsWith(".zip"));
    if (zip) load(auditZip(zip, labels), `${zip.name} + ${labels.name}`, false);
    else if (picked.length) load(auditFiles(picked, labels), `${picked.length} images + ${labels.name}`, false);
    else setError("Choose a ZIP of slices, or the slices themselves.");
  }

  function tryDemo() {
    if (!meta) return;
    load(sampleBatch(meta, PLANTED).then(({ files, labels }) => auditFiles(files, labels)), "the sample batch (validation slices, 4 labels swapped on purpose)", true);
  }

  // Keep the amend choice on the model's reading for each newly selected slice.
  useEffect(() => { if (cur) setAmendTo(cur.predicted_label); }, [cur]);

  // Fetch the occlusion map for the selected slice once.
  useEffect(() => {
    if (!cur || !heatOn || heat[cur.file]) return;
    let live = true;
    toBlob(cur.image).then(explain).then((x) => live && setHeat((h) => ({ ...h, [cur.file]: x }))).catch(() => {});
    return () => { live = false; };
  }, [cur, heatOn, heat]);

  const move = useCallback((step: number) => {
    if (!queue.length) return;
    const i = queue.findIndex((r) => r.file === sel);
    setSel(queue[Math.min(queue.length - 1, Math.max(0, (i < 0 ? 0 : i + step)))].file);
  }, [queue, sel]);

  const decide = useCallback((kind: Decision["kind"]) => {
    if (!cur) return;
    const label = kind === "kept" ? cur.given_label : amendTo || cur.predicted_label;
    setDecisions((d) => ({ ...d, [cur.file]: { kind, label } }));
    setHistory((h) => [...h, cur.file]);
    const next = queue.find((r, i) => i > queue.findIndex((q) => q.file === cur.file) && !decisions[r.file]);
    if (next) setSel(next.file);
  }, [cur, amendTo, queue, decisions]);

  const undo = useCallback(() => {
    const last = history[history.length - 1];
    if (!last) return;
    setDecisions((d) => { const copy = { ...d }; delete copy[last]; return copy; });
    setHistory((h) => h.slice(0, -1));
    setSel(last);
  }, [history]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || ["INPUT", "SELECT", "TEXTAREA"].includes(t.tagName) || !result) return;
      const k = e.key.toLowerCase();
      if (k === "k") decide("kept");
      else if (k === "r") decide("amended");
      else if (k === "u") undo();
      else if (k === "arrowdown" || k === "j") move(1);
      else if (k === "arrowup") move(-1);
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [decide, undo, move, result]);

  useEffect(() => () => heart.current?.stop(), []);

  function toggleSound() {
    heart.current ??= new Heartbeat();
    if (sound) { heart.current.stop(); setSound(false); setBeat(null); return; }
    const ordered = [...rows].sort((a, b) => a.index - b.index);
    heart.current.start(ordered.map((r) => r.suspect_score), setBeat);
    setSound(true);
  }

  function exportCsv() {
    const lines = [["file", "given_label", "final_label", "decision", "predicted_label", "suspect_score"].join(",")];
    [...rows].sort((a, b) => a.index - b.index).forEach((r) => {
      const d = decisions[r.file];
      lines.push([r.file, r.given_label, d?.label ?? r.given_label, d?.kind ?? (r.suspect_score > QUERY ? "unreviewed" : "not queried"), r.predicted_label, r.suspect_score].join(","));
    });
    const url = URL.createObjectURL(new Blob([lines.join("\n") + "\n"], { type: "text/csv" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "stetho_corrected_labels.csv" });
    a.click();
    URL.revokeObjectURL(url);
  }

  const pickByIndex = (index: number) => { const r = rows.find((x) => x.index === index); if (r) { setFilter(null); setSel(r.file); } };

  return (
    <main className="mx-auto max-w-[1400px] px-4 pb-16 sm:px-8">
      <div className="no-print">
        <section className="flex flex-wrap items-end justify-between gap-6 border-b border-rule-strong py-8">
          <div className="min-w-0 flex-[1_1_480px]">
            <Kicker>Reviewer&apos;s workspace</Kicker>
            <h1 className="mt-2 font-serif text-[clamp(36px,4.5vw,56px)] font-normal leading-none">Queries to the authors</h1>
            <p className="mt-3 font-serif text-lg italic text-muted">
              {result ? <>Report on <strong className="not-italic text-ink">{source}</strong>: {result.n_images} slices, {queries.length} queried.</> : "Submit a batch to begin, or try the sample batch."}
            </p>
          </div>
          <form onSubmit={onSubmit} className="flex flex-[1_1_520px] flex-wrap items-end gap-3 border border-dashed border-[#A8A294] bg-sheet p-4">
            <label className="flex min-w-[200px] flex-1 flex-col gap-1 text-[13px]">ZIP of slices, or the images
              <input name="images" type="file" multiple accept=".zip,.png,.jpg,.jpeg" className="text-sm file:mr-2 file:rounded file:border file:border-ink file:bg-paper file:px-2 file:py-1" />
            </label>
            <label className="flex min-w-[160px] flex-1 flex-col gap-1 text-[13px]">labels.csv (file, label)
              <input name="labels" type="file" accept=".csv,text/csv" className="text-sm file:mr-2 file:rounded file:border file:border-ink file:bg-paper file:px-2 file:py-1" />
            </label>
            <button type="submit" disabled={busy} className="min-h-11 rounded bg-teal px-4 font-semibold text-sheet disabled:opacity-60">Submit for review</button>
            <button type="button" onClick={tryDemo} disabled={busy || !meta} className="min-h-11 rounded border border-ink px-4 disabled:opacity-60">Try the sample batch</button>
          </form>
        </section>

        {error && <div className="mt-6"><Notice title="The submission was returned">{error}</Notice></div>}
        {busy && <p className="py-10 text-center font-serif text-xl italic text-muted">Stetho is listening…</p>}

        {result && !busy && (
          <>
            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-5">
              <span className="font-mono text-[13px]">{done} of {queries.length} queries answered</span>
              <span className="h-1 w-36 bg-rule" aria-hidden="true"><span className="block h-full bg-teal transition-[width] duration-500" style={{ width: `${queries.length ? (done / queries.length) * 100 : 100}%` }} /></span>
              <button type="button" onClick={toggleSound} aria-pressed={sound} className={`min-h-11 rounded border border-ink px-4 ${sound ? "bg-ink text-paper" : ""}`}>{sound ? "Stop the heartbeat" : "Hear the heartbeat"}</button>
              <button type="button" onClick={() => window.print()} className="min-h-11 rounded border border-ink px-4">Print the review</button>
              <button type="button" onClick={exportCsv} className="min-h-11 rounded bg-teal px-4 font-semibold text-sheet">Export corrected labels.csv</button>
            </div>

            <section className="pt-4"><Trace rows={rows} selected={cur?.index ?? null} beat={beat} onPick={pickByIndex} /></section>

            <div className="flex flex-wrap items-start gap-9 py-7">
              <section aria-label="Queries" className="min-w-0 flex-[999_1_560px]">
                <div className="flex flex-wrap items-baseline justify-between gap-2.5">
                  <h2 className="m-0 font-serif text-[32px] font-normal">{showAll ? "Every slice, loudest first" : "Queries, loudest first"}</h2>
                  <div className="flex flex-wrap gap-2">
                    {filter && <button type="button" onClick={() => setFilter(null)} className="min-h-9 border border-pen px-3 font-mono text-[13px] text-pen">Only {filter[0]} → {filter[1]} · clear</button>}
                    <button type="button" onClick={() => setShowAll((v) => !v)} className="min-h-9 border border-ink px-3 text-[13px]">{showAll ? "Queries only" : `Show all ${rows.length}`}</button>
                  </div>
                </div>
                <ol className="mt-4 list-none border-t border-ink p-0">
                  {queue.map((r, k) => <QueueRow key={r.file} r={r} k={k} on={r.file === sel} d={decisions[r.file]} planted={demo && !!PLANTED[r.file]} onPick={() => setSel(r.file)} />)}
                </ol>
                {!queue.length && <p className="font-serif italic text-muted">No slices match. {filter ? "Clear the filter." : "No label scored below 0.5: nothing to query."}</p>}
                <p className="mt-4 text-[13px] text-muted">Keys: <kbd className="font-mono">K</kbd> keep · <kbd className="font-mono">R</kbd> amend · <kbd className="font-mono">U</kbd> undo · <kbd className="font-mono">↑ ↓</kbd> move.</p>
              </section>

              {cur && (
                <aside aria-label="Plate" className="min-w-0 flex-[1_1_380px]">
                  <div className="flex flex-wrap items-baseline justify-between gap-2.5 border-t-2 border-ink pt-2.5">
                    <p className="m-0 font-mono text-[13px]">PLATE Q{cur.rank} · {cur.file}</p>
                    <button type="button" onClick={() => setHeatOn((v) => !v)} aria-pressed={heatOn} className={`min-h-9 border border-teal px-3 text-[13px] ${heatOn ? "bg-teal text-sheet" : "text-teal"}`}>Where it listened</button>
                  </div>
                  <Plate key={cur.file} src={cur.image} alt={`CT slice labelled ${cur.given_label}`} className="mx-auto mt-5 w-[320px] max-w-full">
                    {heatOn && heat[cur.file] && <HeatOverlay drops={heat[cur.file].drops} />}
                    <InkCircle width={1.4} delay={0.4} />
                  </Plate>
                  <p className="mt-3.5 font-serif text-base leading-snug">
                    <strong>Plate Q{cur.rank}.</strong> Labelled <em>{cur.given_label}</em>, read as <strong>{cur.predicted_label}</strong>. {heatOn && "Red wash: covering that patch lowered the prediction most (an occlusion map)."}
                  </p>
                  <div className="mt-4"><Readings top={cur.top} /></div>
                  <p className={`mt-2.5 font-mono text-[13px] ${cur.liver_flag ? "text-pen" : "text-muted"}`}>
                    Liver flag {cur.liver_flag ? "on" : "off"}: p(liver) {cur.liver_probability.toFixed(3)}{meta && ` (threshold ${meta.organ.liver_threshold.toFixed(3)})`}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button type="button" onClick={() => decide("kept")} className="min-h-12 flex-[1_1_130px] border border-ink"><kbd className="font-mono">K</kbd> Stet: keep {cur.given_label}</button>
                    <button type="button" onClick={() => decide("amended")} className="min-h-12 flex-[1_1_130px] bg-pen font-semibold text-sheet"><kbd className="font-mono">R</kbd> Amend to {amendTo}</button>
                    <button type="button" onClick={undo} disabled={!history.length} className="min-h-12 border border-ink px-3.5 disabled:opacity-50"><kbd className="font-mono">U</kbd> Undo</button>
                  </div>
                  <label className="mt-2 flex items-center gap-2 text-[13px]">Amend to
                    <select value={amendTo} onChange={(e) => setAmendTo(e.target.value)} className="min-h-9 border border-ink bg-sheet px-2">
                      {ORGANS.map((o) => <option key={o}>{o}</option>)}
                    </select>
                  </label>
                  <button type="button" onClick={() => toBlob(cur.image).then(setDenoiseSource)} className="mt-3 text-[13px] text-teal underline">Use this slice in Figure 3 (denoising)</button>
                </aside>
              )}
            </div>

            <section className="grid grid-cols-[repeat(auto-fit,minmax(320px,1fr))] gap-9 border-t-2 border-ink pt-4">
              <ConfusionGrid rows={rows} onFilter={(g, p) => { setFilter([g, p]); setShowAll(true); const f = rows.find((r) => r.given_label === g && r.predicted_label === p); if (f) setSel(f.file); }} />
              <DenoiseFigure source={denoiseSource} />
              <article className="rotate-[.8deg] bg-sheet p-6 shadow-[0_1px_0_var(--color-rule),0_18px_40px_rgba(21,24,26,.12)]">
                <p className="m-0 font-mono text-xs text-muted">PRINTED REVIEW · PREVIEW</p>
                <h2 className="mb-2.5 mt-2 font-serif text-[26px] font-normal">Decision letter</h2>
                <p className="m-0 font-serif text-[17px] leading-normal">{rows.length} slices reviewed, {queries.length} queried, {done} answered. Use “Print the review” for the full letter with every decision and limitation. Not for clinical use.</p>
                <p className="mt-3.5 font-hand text-[26px] text-pen">{done === queries.length ? "Accept with corrections." : "Revisions in progress."}</p>
              </article>
            </section>
          </>
        )}
      </div>

      {result && <PrintedReport rows={rows} queries={queries} decisions={decisions} source={source} caveats={meta?.caveats ?? []} />}
    </main>
  );
}

function QueueRow({ r, k, on, d, planted, onPick }: { r: AuditRow; k: number; on: boolean; d?: Decision; planted: boolean; onPick: () => void }) {
  const status = d ? (d.kind === "kept" ? "stet" : `amended → ${d.label}`) : r.suspect_score > QUERY ? "open" : "no query";
  return (
    <li className="anim-rise border-b border-rule" style={{ animationDelay: `${Math.min(k, 12) * 0.05}s` }}>
      <button type="button" onClick={onPick} aria-current={on ? "true" : undefined}
        className={`grid w-full grid-cols-[52px_56px_minmax(0,1fr)] items-center gap-3.5 px-2.5 py-3 text-left sm:grid-cols-[64px_64px_minmax(0,1fr)_150px] ${on ? "bg-[#EDE7DA]" : "hover:bg-[#F1EDE4]"}`}>
        <span className="font-hand text-[30px] font-bold text-pen">Q{r.rank}.</span>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={r.image} alt="" className="px h-14 w-14 sm:h-16 sm:w-16" />
        <span className="min-w-0 font-serif text-[18px] leading-snug">
          Labelled <em>{r.given_label}</em>, but it reads as <strong>{r.predicted_label}</strong> ({r.predicted_probability.toFixed(2)}).{" "}
          <span className="font-mono text-[13px] text-muted">suspect {r.suspect_score.toFixed(2)}</span>
          {planted && <span className="ml-2 font-hand text-xl text-pen">(planted)</span>}
        </span>
        <span className={`col-span-3 justify-self-start border px-2 py-1 font-mono text-xs sm:col-span-1 sm:justify-self-end ${d?.kind === "amended" ? "border-pen text-pen" : d ? "border-teal text-teal" : "border-[#A8A294] text-muted"}`}>{status}</span>
      </button>
    </li>
  );
}

function PrintedReport({ rows, queries, decisions, source, caveats }: {
  rows: AuditRow[]; queries: AuditRow[]; decisions: Record<string, Decision>; source: string; caveats: string[];
}) {
  const amended = queries.filter((r) => decisions[r.file]?.kind === "amended").length;
  const kept = queries.filter((r) => decisions[r.file]?.kind === "kept").length;
  return (
    <section className="print-only font-serif text-[12pt] text-ink">
      <p className="font-mono text-[9pt]">STETHO · REVIEWER&apos;S REPORT · {new Date().toLocaleDateString()}</p>
      <h1 className="text-[22pt] font-normal">Decision letter: {source}</h1>
      <p><strong>Not for clinical use.</strong> This report concerns dataset labels only.</p>
      <p>{rows.length} slices reviewed. {queries.length} queried (suspect score above {QUERY}). {kept} kept, {amended} amended, {queries.length - kept - amended} unanswered.</p>
      <table className="mt-3 w-full border-collapse text-[10pt]">
        <thead><tr className="border-y border-ink"><th className="p-1 text-left">Q</th><th className="p-1 text-left">File</th><th className="p-1 text-left">Given</th><th className="p-1 text-left">Heard</th><th className="p-1 text-right">Suspect</th><th className="p-1 text-left">Decision</th></tr></thead>
        <tbody>
          {queries.map((r) => (
            <tr key={r.file} className="border-b border-rule">
              <td className="p-1">{r.rank}</td><td className="p-1">{r.file}</td><td className="p-1">{r.given_label}</td><td className="p-1">{r.predicted_label}</td>
              <td className="p-1 text-right">{r.suspect_score.toFixed(2)}</td><td className="p-1">{decisions[r.file] ? `${decisions[r.file].kind} (${decisions[r.file].label})` : "unanswered"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2 className="mt-5 text-[14pt] font-normal">Limitations</h2>
      <ul>{caveats.map((c, i) => <li key={i}>{c}</li>)}</ul>
    </section>
  );
}
