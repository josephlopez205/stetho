/* eslint-disable @next/next/no-img-element */
import type { CSSProperties, ReactNode } from "react";

/** A 28x28 slice shown large and pixel-sharp, "developing" like a photographic plate. */
export default function Plate({ src, alt, delay = 0, className = "", children, style }: {
  src: string; alt: string; delay?: number; className?: string; children?: ReactNode; style?: CSSProperties;
}) {
  return (
    <div className={`relative aspect-square ${className}`} style={style}>
      <img src={src} alt={alt} className="px anim-develop absolute inset-0 h-full w-full" style={{ animationDelay: `${delay}s` }} />
      {children}
    </div>
  );
}
