"use client";

import { useRef, useState, type DragEvent } from "react";

/** Drag-and-drop handlers for an upload area. Spread `props` on the element and style it with
 *  `data-over` (see `.drop-target` in globals.css). `onFiles` receives the dropped files. */
export function useFileDrop(onFiles: (files: File[]) => void) {
  const [over, setOver] = useState(false);
  const depth = useRef(0); // dragenter/leave fire for every child; count them so the state holds.
  const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer.types).includes("Files");

  const props = {
    "data-over": over ? "true" : undefined,
    onDragEnter: (e: DragEvent) => { if (!hasFiles(e)) return; e.preventDefault(); depth.current += 1; setOver(true); },
    onDragOver: (e: DragEvent) => { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = "copy"; },
    onDragLeave: (e: DragEvent) => { if (!hasFiles(e)) return; depth.current = Math.max(0, depth.current - 1); if (!depth.current) setOver(false); },
    onDrop: (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault(); depth.current = 0; setOver(false);
      const files = Array.from(e.dataTransfer.files);
      if (files.length) onFiles(files);
    },
  };
  return { over, props };
}

/** Put files into a file input as if the user had picked them, so a form reads them normally. */
export function setInputFiles(input: HTMLInputElement | null, files: File[]) {
  if (!input || !files.length) return;
  const dt = new DataTransfer();
  files.forEach((f) => dt.items.add(f));
  input.files = dt.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}
