import type { Metadata } from "next";
import { Fraunces, Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin", "latin-ext"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin", "latin-ext"] });
const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin", "latin-ext"], axes: ["opsz", "SOFT"] });

export const metadata: Metadata = {
  title: "ArchOptima — Kaynaklı mimari ve teslimat önerileri",
  description:
    "Dillerinizi, CI/CD araçlarınızı, ortamlarınızı ve hedef altyapınızı girin; sektör kaynaklarına dayanan 3–5 mimari öneri alın.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" className={`${geistSans.variable} ${geistMono.variable} ${fraunces.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        <header className="sticky top-0 z-30 border-b border-line bg-ink/85 backdrop-blur">
          <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-6 px-5">
            <Link href="/" className="flex items-center gap-2 font-display text-lg font-semibold tracking-tight">
              <span className="grid h-7 w-7 place-items-center rounded-md bg-accent font-mono text-xs font-bold text-ink shadow-paper">
                AO
              </span>
              ArchOptima
            </Link>
            <nav className="flex gap-4 text-sm text-muted">
              <Link href="/" className="hover:text-text">
                Planlayıcı
              </Link>
              <Link href="/resources" className="hover:text-text">
                Kaynak kütüphanesi
              </Link>
            </nav>
            <a
              href="https://github.com/4Noyis/ArchOptima"
              className="ml-auto text-sm text-muted hover:text-text"
              target="_blank"
              rel="noreferrer"
            >
              GitHub ↗
            </a>
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
