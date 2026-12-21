"use client";

import { useEffect, useState } from "react";
import { getMeta, type Meta } from "./api";

let cache: Promise<Meta> | null = null;

/** The API's metadata (classes, thresholds, quoted metrics, samples), fetched once per page load. */
export function useMeta() {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    cache ??= getMeta();
    cache.then(setMeta, (e: Error) => { cache = null; setError(e.message); });
  }, []);
  return { meta, error };
}
