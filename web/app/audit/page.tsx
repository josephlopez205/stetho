"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ConfusionGrid from "@/components/ConfusionGrid";
import DenoiseFigure from "@/components/DenoiseFigure";
import Details from "@/components/Details";
import HeatOverlay, { heatMethod, heatSentence } from "@/components/HeatOverlay";
import Kbd from "@/components/Kbd";
import Notice from "@/components/Notice";
import Plate from "@/components/Plate";
import Readings from "@/components/Readings";
import Trace from "@/components/Trace";
import {
  auditFiles, auditZip, explain, numberWord, ORGANS, PLANTED, sampleBatch, toBlob,
  type AuditResult, type AuditRow, type ExplainResult,
} from "@/lib/api";
import { Heartbeat } from "@/lib/heartbeat";
import { useMeta } from "@/lib/useMeta";
import { band, organLower, organName, QUERY, STRONG, sure } from "@/lib/words";

type Decision = { kind: "kept" | "amended"; label: string };

const button = "min-h-11 cursor-pointer rounded-[3px] px-4 text-[15px] disabled:cursor-default disabled:opacity-50";
const outline = `${button} border border-ink bg-transparent text-ink`;
const solid = `${button} border-0 bg-teal font-medium text-paper`;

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
  const queue = rows.filter((r) => (showAll || filter || r.suspect_score > QUERY) && (!filter || (r.given_label === filter[0] && r.predicted_label === filter[1])));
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
    if (!labels || labels.size === 0) return setError("Add a spreadsheet (CSV) with the columns file and label.");
    const zip = picked.find((f) => f.name.toLowerCase().endsWith(".zip"));
    if (zip) load(auditZip(zip, labels), zip.name, false);
    else if (picked.length) load(auditFiles(picked, labels), "your upload", false);
    else setError("Choose a ZIP of images, or the images themselves.");
  }

  function tryDemo() {
    if (!meta) return;
    load(sampleBatch(meta, PLANTED).then(({ files, labels }) => auditFiles(files, labels)), "the sample set", true);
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
  const curHeat = cur ? heat[cur.file] : undefined;

  return (
    <main className="mx-auto max-w-[1360px] px-4 pb-16 sm:px-8">
      <div className="no-print">
        {!result && (
          <section aria-labelledby="start" className="flex flex-wrap items-end gap-x-16 gap-y-8 border-b border-rule pb-12 pt-12">
            <div className="min-w-0 flex-[1_1_380px]">
              <h1 id="start" className="m-0 font-serif text-[clamp(40px,5vw,64px)] font-normal leading-none">Review labels</h1>
              <p className="mb-0 mt-4 max-w-[46ch] text-[17px] leading-relaxed text-body">
                Upload images with the labels your team gave them. Stetho lists the labels it disagrees with, strongest disagreement first, and you decide whether each one is right. Nothing is stored.
              </p>
            </div>
            <form onSubmit={onSubmit} className="flex flex-[1_1_560px] flex-wrap items-end gap-4 border border-dashed border-faint p-5">
              <label className="flex min-w-[220px] flex-1 flex-col gap-1.5 text-[13px] text-muted">A ZIP of images, or the images themselves
                <input name="images" type="file" multiple accept=".zip,.png,.jpg,.jpeg" className="text-[14px] text-ink file:mr-3 file:cursor-pointer file:rounded-[3px] file:border file:border-ink file:bg-transparent file:px-3 file:py-1.5" />
              </label>
              <label className="flex min-w-[200px] flex-1 flex-col gap-1.5 text-[13px] text-muted">A spreadsheet (CSV) with columns file, label
                <input name="labels" type="file" accept=".csv,text/csv" className="text-[14px] text-ink file:mr-3 file:cursor-pointer file:rounded-[3px] file:border file:border-ink file:bg-transparent file:px-3 file:py-1.5" />
              </label>
              <div className="flex flex-wrap gap-2.5">
                <button type="submit" disabled={busy} className={solid}>Start the review</button>
                <button type="button" onClick={tryDemo} disabled={busy || !meta} className={outline}>Try the sample set</button>
              </div>
            </form>
          </section>
        )}

        {error && <div className="mt-6"><Notice title="The images could not be read">{error}</Notice></div>}
        {busy && <p className="py-12 font-serif text-[20px] italic text-muted">Reading every image…</p>}

        {result && !busy && (
          <>
            <section aria-label="Image set" className="flex flex-wrap items-end gap-x-10 gap-y-4 border-b border-rule pb-5 pt-7">
              <div className="min-w-0 flex-[1_1_360px]">
                <h1 className="m-0 font-serif text-[36px] font-normal leading-tight">
                  Stetho disagrees with {queries.length} {queries.length === 1 ? "label" : "labels"}; the other {rows.length - queries.length} agree.
                </h1>
                <p className="mb-0 mt-1.5 text-[15px] text-muted">
                  {result.n_images} images from {source}{demo && `, held back from training, with ${numberWord(Object.keys(PLANTED).length)} labels swapped on purpose`}.
                  {" "}<button type="button" onClick={() => setResult(null)} className="cursor-pointer border-0 bg-transparent p-0 text-[15px] text-teal underline">Review another set</button>
                </p>
              </div>
              <div className="max-w-[360px] flex-[1_1_240px]">
                <p className="mb-2 mt-0 text-[14px]">{done} of {queries.length} answered</p>
                <div className="h-1 bg-rule" aria-hidden="true"><div className="h-1 bg-teal transition-[width] duration-300" style={{ width: `${queries.length ? (done / queries.length) * 100 : 100}%` }} /></div>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button type="button" onClick={toggleSound} aria-pressed={sound} className={`${button} inline-flex items-center gap-2.5 border border-ink ${sound ? "bg-ink text-paper" : "bg-transparent text-ink"}`}>
                  <span aria-hidden="true" className="inline-flex h-3.5 items-end gap-[2px]">
                    {[8, 14, 10].map((h, i) => <span key={i} className={`w-[2px] bg-current ${sound ? "anim-beat" : ""}`} style={{ height: h, animationDelay: `${i * 0.2}s` }} />)}
                  </span>
                  {sound ? "Stop the sound" : "Play the batch"}
                </button>
                <button type="button" onClick={() => window.print()} className={outline}>Print a summary</button>
                <button type="button" onClick={exportCsv} className={solid}>Download corrected labels</button>
              </div>
            </section>

            <section aria-labelledby="trace" className="pt-5">
              <h2 id="trace" className="mb-2.5 mt-0 text-[14px] font-normal text-muted">The whole batch at a glance, in upload order. Taller bars mean stronger disagreement; select a red bar to open that image.{sound && " The teal ring follows the sound."}</h2>
              <Trace rows={rows} selected={cur?.index ?? null} beat={beat} onPick={pickByIndex} height={96} />
            </section>

            <div className="flex flex-wrap items-start gap-8 pt-6">
              <section aria-labelledby="queue" className="min-w-0 flex-[1_1_300px]">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-ink pb-2">
                  <h2 id="queue" className="m-0 font-serif text-[22px] font-normal">{showAll || filter ? "All images, strongest disagreement first" : "To check, strongest disagreement first"}</h2>
                  <span className="flex gap-4 text-[14px]">
                    {filter && <button type="button" onClick={() => setFilter(null)} className="min-h-11 cursor-pointer border-0 bg-transparent p-0 text-teal underline">Clear filter</button>}
                    {!filter && <button type="button" onClick={() => setShowAll((v) => !v)} className="min-h-11 cursor-pointer border-0 bg-transparent p-0 text-teal underline">{showAll ? "Flagged only" : `Show all ${rows.length}`}</button>}
                  </span>
                </div>
                {filter && <p className="mb-0 mt-2 text-[14px] text-muted">Only images labelled {organLower(filter[0])} that Stetho reads as {organLower(filter[1])}</p>}
                <ol className="m-0 list-none p-0">
                  {queue.map((r) => <QueueRow key={r.file} r={r} on={r.file === sel} d={decisions[r.file]} planted={demo && !!PLANTED[r.file]} onPick={() => setSel(r.file)} />)}
                </ol>
                {!queue.length && <p className="font-serif italic text-muted">{filter ? "No images match this filter." : "Stetho agrees with every label, so nothing is flagged."}</p>}
                {!showAll && !filter && rows.length > queries.length && <p className="mb-0 mt-3 text-[13px] text-muted">Stetho agrees with the other {rows.length - queries.length} labels.</p>}
              </section>

              {cur && (
                <section aria-label={`Image ${cur.file}`} className="min-w-0 flex-[999_1_420px]">
                  <div className="flex flex-col items-center gap-3.5 bg-viewer p-5">
                    <Plate key={cur.file} src={cur.image} alt={`CT image ${cur.file}, labelled ${organLower(cur.given_label)}`}
                      className="w-full max-w-[448px]" imgClassName={heatOn && curHeat && curHeat.max_drop > 0 ? "grayscale brightness-75" : ""}>
                      {heatOn && curHeat && <HeatOverlay drops={curHeat.drops} />}
                    </Plate>
                    <div className="flex w-full max-w-[448px] flex-wrap items-center justify-between gap-2 text-[13px] text-[#C9CDCF]">
                      <span className="font-mono">{cur.file}</span>
                      <label className="inline-flex min-h-11 cursor-pointer items-center gap-2">
                        <input type="checkbox" checked={heatOn} onChange={() => setHeatOn((v) => !v)} className="h-[18px] w-[18px] accent-pen" />
                        Shade the regions Stetho relied on
                      </label>
                    </div>
                  </div>
                  <p className="mb-0 mt-3 font-serif text-[17px] leading-normal">
                    {!heatOn ? `Stetho reads ${organLower(cur.predicted_label)}, ${sure(cur.predicted_probability)}.`
                      : curHeat ? heatSentence(curHeat.predicted.name, curHeat.predicted.probability, curHeat.max_drop)
                      : "Hiding each small square in turn…"}
                  </p>
                  <button type="button" onClick={() => toBlob(cur.image).then(setDenoiseSource)} className="mt-2 min-h-11 cursor-pointer border-0 bg-transparent p-0 text-[14px] text-teal underline">Try noise reduction on this image</button>
                </section>
              )}

              {cur && (
                <section aria-labelledby="decision" className="min-w-0 flex-[1_1_300px]">
                  <h2 id="decision" className="m-0 border-b-2 border-ink pb-2 font-serif text-[22px] font-normal">Is the label right?</h2>
                  <p className="mb-0 mt-3.5 text-[16px] leading-normal">
                    Labelled <strong className="font-medium">{organLower(cur.given_label)}</strong>.{" "}
                    {cur.suspect_score > QUERY
                      ? <span className="text-pen">{band(cur.suspect_score)}: Stetho reads {organLower(cur.predicted_label)}, {sure(cur.predicted_probability)}.</span>
                      : <span className="text-teal-deep">Stetho agrees.</span>}
                  </p>
                  <p className="mb-0 mt-2 text-[15px] text-body">Liver check: {cur.liver_flag ? "marked as liver" : "not marked as liver"}.</p>
<div className="mt-5"><Readings top={cur.top} /></div>
                  <div className="mt-5 flex flex-col gap-2.5">
                    <button type="button" onClick={() => decide("kept")} className={`${outline} flex min-h-12 items-center justify-between text-[16px]`}>Yes, keep {organLower(cur.given_label)}<Kbd>K</Kbd></button>
                    <div className="flex gap-2">
                      <label htmlFor="amend-to" className="sr-only">Change the label to</label>
                      <select id="amend-to" value={amendTo} onChange={(e) => setAmendTo(e.target.value)} className="min-h-12 min-w-0 flex-auto rounded-[3px] border border-ink bg-sheet px-2.5 text-[15px]">
                        {ORGANS.map((o) => <option key={o} value={o}>{organName(o)}</option>)}
                      </select>
                      <button type="button" onClick={() => decide("amended")} className={`${button} inline-flex min-h-12 items-center gap-2.5 border-0 bg-pen text-[16px] font-medium text-sheet`}>No, change <Kbd light>R</Kbd></button>
                    </div>
                    <button type="button" onClick={undo} disabled={!history.length} className={`${button} flex items-center justify-between border-0 bg-transparent text-ink`}>Undo my last answer<Kbd>U</Kbd></button>
                  </div>
                  <p className="mb-0 mt-4 text-[13px] leading-normal text-muted"><Kbd>↑</Kbd> <Kbd>↓</Kbd> move through the list. Your answers stay in this tab until you download them.</p>
                  <Details className="mt-5">
                    <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                      <dt className="text-muted">Disagreement score</dt><dd className="m-0 font-mono">{cur.suspect_score.toFixed(3)}</dd>
                      <dt className="text-muted">p(given label)</dt><dd className="m-0 font-mono">{cur.given_probability.toFixed(3)}</dd>
                      <dt className="text-muted">p(liver)</dt><dd className="m-0 font-mono">{cur.liver_probability.toFixed(3)}{meta && ` (marked at ≥ ${meta.organ.liver_threshold.toFixed(3)})`}</dd>
                    </dl>
                    <p className="mb-0 mt-2">The disagreement score is 1 − p(given label) from the CNN. Above {QUERY} the label is flagged; above {STRONG} the disagreement is called strong (a display choice, not a tuned threshold).</p>
                    {curHeat && <p className="mb-0 mt-2">{heatMethod(curHeat.predicted.name, curHeat.max_drop)}</p>}
                  </Details>
                </section>
              )}
            </div>

            <section aria-labelledby="cm" className="mt-12 flex flex-wrap items-start gap-x-14 gap-y-6 border-t border-rule pt-6">
              <div className="flex-[1_1_280px]">
                <h2 id="cm" className="mb-2.5 mt-0 font-serif text-[26px] font-normal">Where your labels and Stetho differ</h2>
                <p className="m-0 text-[15px] leading-relaxed text-body">Each row is a label your team gave; each column is what Stetho reads. Teal squares agree. Select a red square to list only those images.</p>
              </div>
              <div className="min-w-0 flex-[999_1_480px]">
                <ConfusionGrid rows={rows} active={filter} onFilter={(g, p) => {
                  const on = filter?.[0] === g && filter?.[1] === p;
                  setFilter(on ? null : [g, p]);
                  const f = rows.find((r) => r.given_label === g && r.predicted_label === p);
                  if (!on && f) setSel(f.file);
                }} />
              </div>
            </section>

            <section aria-labelledby="dn" className="mt-12 flex flex-wrap items-start gap-x-14 gap-y-6 border-t border-rule pt-6">
              <div className="flex-[1_1_280px]">
                <h2 id="dn" className="mb-2.5 mt-0 font-serif text-[26px] font-normal">Does noise reduction change the reading?</h2>
                <p className="m-0 text-[15px] leading-relaxed text-body">Grain is added to the selected image, then reduced again. Drag across the image to compare.</p>
              </div>
              <div className="min-w-0 flex-[999_1_480px]"><DenoiseFigure source={denoiseSource} n={1} /></div>
            </section>
          </>
        )}
      </div>

      {result && <PrintedReport rows={rows} queries={queries} decisions={decisions} source={source} caveats={meta?.caveats ?? []} />}
    </main>
  );
}

function QueueRow({ r, on, d, planted, onPick }: { r: AuditRow; on: boolean; d?: Decision; planted: boolean; onPick: () => void }) {
  const isFlagged = r.suspect_score > QUERY;
  const status = d ? (d.kind === "kept" ? "kept" : `changed to ${organLower(d.label)}`) : isFlagged ? "not answered" : "";
  return (
    <li className="border-b border-rule">
      <button type="button" onClick={onPick} aria-current={on ? "true" : undefined}
        className={`grid w-full cursor-pointer grid-cols-[24px_48px_minmax(0,1fr)] items-center gap-3 border-0 px-2 py-2.5 text-left text-ink ${on ? "bg-select" : "bg-transparent hover:bg-select/50"}`}>
        <span className="font-mono text-[13px] text-muted">{r.rank}</span>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={r.image} alt="" className="px block h-12 w-12 bg-viewer" />
        <span className="min-w-0">
          <span className="block text-[15px]">Labelled {organLower(r.given_label)}</span>
          <span className="block text-[14px] text-body">Stetho reads {organLower(r.predicted_label)}, {sure(r.predicted_probability)}</span>
          <span className={`block text-[13px] ${d?.kind === "amended" ? "text-pen" : d ? "text-ink" : isFlagged ? "text-pen" : "text-muted"}`}>
            {band(r.suspect_score)}{status && ` · ${status}`}{planted && <span className="text-muted"> · swapped on purpose</span>}
          </span>
        </span>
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
      <p className="font-mono text-[9pt]">STETHO · LABEL REVIEW SUMMARY · {new Date().toLocaleDateString()}</p>
      <h1 className="text-[22pt] font-normal">Label review: {source}</h1>
      <p><strong>Not for diagnosis or patient care.</strong> This summary concerns dataset labels only.</p>
      <p>{rows.length} images read. Stetho disagreed with {queries.length} labels (disagreement score above {QUERY}). {kept} kept, {amended} changed, {queries.length - kept - amended} not yet answered.</p>
      <table className="mt-3 w-full border-collapse text-[10pt]">
        <thead><tr className="border-y border-ink"><th className="p-1 text-left">Rank</th><th className="p-1 text-left">File</th><th className="p-1 text-left">Given</th><th className="p-1 text-left">Read</th><th className="p-1 text-right">Score</th><th className="p-1 text-left">Disagreement</th><th className="p-1 text-left">Decision</th></tr></thead>
        <tbody>
          {queries.map((r) => (
            <tr key={r.file} className="border-b border-rule">
              <td className="p-1">{r.rank}</td><td className="p-1">{r.file}</td><td className="p-1">{r.given_label}</td><td className="p-1">{r.predicted_label}</td>
              <td className="p-1 text-right">{r.suspect_score.toFixed(3)}</td><td className="p-1">{band(r.suspect_score)}</td><td className="p-1">{decisions[r.file] ? `${decisions[r.file].kind} (${decisions[r.file].label})` : "not decided"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2 className="mt-5 text-[14pt] font-normal">Limitations</h2>
      <ul>{caveats.map((c, i) => <li key={i}>{c}</li>)}</ul>
    </section>
  );
}
