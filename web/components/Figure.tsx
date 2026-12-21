import type { ReactNode } from "react";

/** A figure with a journal-style caption: "Figure N." in bold, then the text. */
export default function Figure({ n, caption, className = "", children }: {
  n: string | number; caption: ReactNode; className?: string; children: ReactNode;
}) {
  return (
    <figure className={`m-0 ${className}`}>
      {children}
      <figcaption className="mt-4 font-serif text-[17px] leading-normal"><strong>Figure {n}.</strong> {caption}</figcaption>
    </figure>
  );
}
