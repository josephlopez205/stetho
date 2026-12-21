import type { Metadata } from "next";
import { Caveat, IBM_Plex_Mono, IBM_Plex_Sans, Newsreader } from "next/font/google";
import Masthead from "@/components/Masthead";
import "./globals.css";

const newsreader = Newsreader({ subsets: ["latin"], style: ["normal", "italic"], weight: ["400", "600"], variable: "--font-newsreader" });
const plexSans = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-plex-sans" });
const plexMono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-plex-mono" });
const caveat = Caveat({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-caveat" });

export const metadata: Metadata = {
  title: "Stetho: listen closely to your labels",
  description: "Label QA for small medical-image datasets. A course project. Not for clinical use.",
};

const TICKER = [
  "Not for clinical use",
  "Stetho reviews dataset labels, never patients",
  "Uploads are read in memory and never stored",
  "Every number on this site comes from the project's results",
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const items = [...TICKER, ...TICKER];
  return (
    <html lang="en" className={`${newsreader.variable} ${plexSans.variable} ${plexMono.variable} ${caveat.variable}`}>
      <body className="min-h-screen bg-paper text-ink">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:bg-sheet focus:p-2">Skip to content</a>
        <div role="note" aria-label="Not for clinical use" className="no-print overflow-hidden whitespace-nowrap bg-ink py-2 font-mono text-[13px] text-paper">
          <div className="anim-ticker inline-block" aria-hidden="true">
            {items.map((t, i) => <span key={i} className="px-7">{t}</span>)}
          </div>
          <span className="sr-only">Not for clinical use. Stetho reviews dataset labels only.</span>
        </div>
        <Masthead />
        <div id="main">{children}</div>
        <footer className="no-print mx-auto max-w-[1200px] border-t border-rule-strong px-4 py-10 text-sm text-muted sm:px-10">
          <p className="m-0">Stetho is a graduate course project on MedMNIST v2 (OrganAMNIST and ChestMNIST). <strong className="text-ink">Not for clinical use.</strong> Uploads are processed in memory and never stored.</p>
        </footer>
      </body>
    </html>
  );
}
