// Typed calls to the Stetho API. Same origin in production; NEXT_PUBLIC_API_BASE in development.

const BASE = process.env.NEXT_PUBLIC_API_BASE ?? "";

export const ORGANS = [
  "bladder", "femur-left", "femur-right", "heart", "kidney-left", "kidney-right",
  "liver", "lung-left", "lung-right", "pancreas", "spleen",
] as const;
export const ABBR = ["BL", "FL", "FR", "HE", "KL", "KR", "LI", "LL", "LR", "PA", "SP"];

export type Reading = { name: string; probability: number };

export type MetricRow = {
  part: string; model: string; hyperparameters: string | null; data: string | null;
  metric: string | null; score: number | null; std: number | null;
  test_accuracy: number | null; test_ci_low: number | null; test_ci_high: number | null;
};

export type Sample = { file: string; dataset: "organ" | "chest"; label?: string; findings?: string[] };

export type Meta = {
  organ: {
    classes: string[]; liver_index: number; liver_threshold: number;
    liver_validation: { recall: number; precision: number; target_recall: number };
  };
  chest: { findings: string[]; thresholds: number[]; threshold_note: string };
  denoiser: { training_noise: string };
  metrics: MetricRow[];
  published_baseline: { model: string; accuracy: number; auc: number; source: string };
  caveats: string[];
  samples: Sample[];
  label_flip_experiment: {
    flip_rate: number; top_fraction: number; seeds: number[]; recall_in_top: number[];
    mean: number; std: number; random_baseline: number; description: string;
  };
  notice: string;
};

export type OrganResult = {
  predicted: Reading & { index: number };
  top: (Reading & { index: number })[];
  liver: { probability: number; threshold: number; flagged: boolean };
  given?: { index: number; name: string; probability: number; suspect_score: number };
  denoised: boolean;
};

export type ChestResult = {
  findings: { name: string; probability: number; threshold: number; flagged: boolean }[];
  possibly_missing: string[];
};

export type ExplainResult = {
  predicted: Reading & { index: number }; grid: number; drops: number[][]; max_drop: number;
};

export type DenoiseResult = { input: string; noisy?: string; denoised: string };

export type AuditRow = {
  rank: number; index: number; file: string;
  given_label: string; given_probability: number;
  predicted_label: string; predicted_probability: number;
  suspect_score: number; disagrees: boolean;
  liver_probability: number; liver_flag: boolean;
  top: Reading[]; image: string;
};

export type AuditResult = { n_images: number; n_disagree: number; rows: AuditRow[] };

export const apiUrl = (path: string) => `${BASE}${path}`;

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(apiUrl(path), init);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error ?? `Request failed (${response.status})`);
  return body as T;
}

function form(fields: Record<string, Blob | string | [Blob, string] | undefined>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) data.append(key, value[0], value[1]);
    else data.append(key, value);
  }
  return data;
}

export const getMeta = () => call<Meta>("/api/meta");

export const checkOrgan = (file: Blob, opts: { given?: string; denoise?: boolean } = {}) =>
  call<OrganResult>("/api/organ", {
    method: "POST",
    body: form({ file: [file, "slice.png"], given_label: opts.given, denoise: opts.denoise ? "true" : undefined }),
  });

export const checkChest = (file: Blob, given: string[] = []) =>
  call<ChestResult>("/api/chest", { method: "POST", body: form({ file: [file, "xray.png"], given: given.join(",") }) });

export const explain = (file: Blob) =>
  call<ExplainResult>("/api/explain", { method: "POST", body: form({ file: [file, "slice.png"] }) });

export const denoise = (file: Blob, addNoise: boolean) =>
  call<DenoiseResult>("/api/denoise", {
    method: "POST", body: form({ file: [file, "slice.png"], add_noise: addNoise ? "true" : undefined }),
  });

export function auditFiles(files: File[], labels: Record<string, string> | File) {
  const data = new FormData();
  files.forEach((f) => data.append("files", f, f.name));
  if (labels instanceof File) data.append("labels_csv", labels, labels.name);
  else data.append("labels", JSON.stringify(labels));
  return call<AuditResult>("/api/audit", { method: "POST", body: data });
}

export function auditZip(archive: File, labels: File) {
  const data = new FormData();
  data.append("archive", archive, archive.name);
  data.append("labels_csv", labels, labels.name);
  return call<AuditResult>("/api/audit", { method: "POST", body: data });
}

export const sampleUrl = (file: string) => apiUrl(`/api/samples/${file}`);

export async function toBlob(src: string): Promise<Blob> {
  return (await fetch(src)).blob();
}

/** The sample batch used by the demos: every organ sample, with some labels swapped on purpose. */
export async function sampleBatch(meta: Meta, plant: Record<string, string>) {
  const organ = meta.samples.filter((s) => s.dataset === "organ");
  const files = await Promise.all(organ.map(async (s) => new File([await toBlob(sampleUrl(s.file))], s.file, { type: "image/png" })));
  const labels = Object.fromEntries(organ.map((s) => [s.file, plant[s.file] ?? s.label ?? ""]));
  return { files, labels, truth: Object.fromEntries(organ.map((s) => [s.file, s.label ?? ""])) };
}

export const fmt = (x: number | null | undefined, digits = 3) => (x == null ? "n/a" : x.toFixed(digits));

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

/** "four" for 4, digits above twelve. Capitalise with `cap` for the start of a sentence. */
export function numberWord(n: number, cap = false) {
  const w = WORDS[n] ?? String(n);
  return cap ? w[0].toUpperCase() + w.slice(1) : w;
}

export function findMetric(meta: Meta, part: string, model: string) {
  return meta.metrics.find((m) => m.part === part && m.model === model);
}

/** Labels deliberately swapped in the sample batch, so the demo has known errors to find. */
export const PLANTED: Record<string, string> = {
  "organ_07_0.png": "lung-right",
  "organ_06_1.png": "spleen",
  "organ_01_0.png": "femur-right",
  "organ_09_1.png": "kidney-left",
};
