/* eslint-disable @next/next/no-img-element */
import type { CSSProperties, ReactNode } from "react";

/** A 28x28 slice shown large and pixel-sharp on the viewer's near-black ground. */
export default function Plate({ src, alt, className = "", imgClassName = "", children, style }: {
  src: string; alt: string; className?: string; imgClassName?: string; children?: ReactNode; style?: CSSProperties;
}) {
  return (
    <div className={`relative aspect-square bg-viewer ${className}`} style={style}>
      <img src={src} alt={alt} className={`px absolute inset-0 h-full w-full ${imgClassName}`} />
      {children}
    </div>
  );
}
