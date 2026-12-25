import React from "react";
import Link from "next/link";
import { ScrollReveal } from "@/components/ui/ScrollReveal";

export function Footer() {
  return (
    <ScrollReveal>
      <footer className="w-full border-t border-surface-border mt-20 pt-8 pb-24 md:pb-10 px-4 md:px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-md bg-brand-600 flex items-center justify-center text-white font-display font-extrabold text-xs">
              V
            </div>
            <span className="text-base font-display font-extrabold tracking-tight text-foreground">
              VYBE
            </span>
            <span className="text-xs text-foreground-muted">
              Films, series &amp; anime.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-foreground-muted">
            <Link href="/" className="hover:text-foreground transition-colors vybe-tap">
              Home
            </Link>
            <Link href="/browse?type=movie" className="hover:text-foreground transition-colors vybe-tap">
              Movies
            </Link>
            <Link href="/browse?type=tv" className="hover:text-foreground transition-colors vybe-tap">
              Series
            </Link>
            <Link href="/browse?region=IN" className="hover:text-foreground transition-colors vybe-tap">
              Indian
            </Link>
            <Link href="/anime" className="hover:text-foreground transition-colors vybe-tap">
              Anime
            </Link>
            <Link href="/watchlist" className="hover:text-foreground transition-colors vybe-tap">
              Watchlist
            </Link>
          </div>
        </div>
      </footer>
    </ScrollReveal>
  );
}
