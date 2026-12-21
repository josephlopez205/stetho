import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Newsreader } from "next/font/google";
import Masthead from "@/components/Masthead";
import "./globals.css";

const newsreader = Newsreader({ subsets: ["latin"], style: ["normal", "italic"], weight: ["400", "500"], variable: "--font-newsreader" });
const plexSans = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-plex-sans" });
const plexMono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-plex-mono" });

export const metadata: Metadata = {
  title: "Stetho: label review for CT organ datasets",
  description: "Finds the labels in a small CT organ dataset that are most likely wrong. A course project. Not for clinical use.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${newsreader.variable} ${plexSans.variable} ${plexMono.variable}`}>
      <body className="min-h-screen bg-paper text-ink">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-10 focus:bg-sheet focus:p-2">Skip to content</a>
        <Masthead />
        <div id="main">{children}</div>
        <footer className="no-print border-t border-ink">
          <div className="mx-auto flex max-w-[1200px] flex-wrap gap-x-8 gap-y-2 px-4 pb-10 pt-6 text-[13px] text-muted sm:px-8">
            <span>Stetho is a graduate course project on MedMNIST v2 (OrganAMNIST and ChestMNIST).</span>
            <span className="text-ink">Not for clinical use.</span>
            <span>Uploads are read in memory and never stored.</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
