"use client";

import React, { useRef, useState, useEffect, useCallback, memo } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { MediaItem } from "@/lib/types";
import { MediaCard } from "./MediaCard";

interface MediaRowProps {
  title: string;
  subtitle?: string;
  items: MediaItem[];
  viewAllHref?: string;
  onOpenInfo?: (media: MediaItem) => void;
  maxItems?: number;
  priorityRow?: boolean;
}

function MediaRowComponent({
  title,
  subtitle,
  items,
  viewAllHref,
  onOpenInfo,
  maxItems = 14,
  priorityRow = false,
}: MediaRowProps) {
  const rowRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const visibleItems = items ? items.slice(0, maxItems) : [];

  const checkScroll = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      if (!rowRef.current) return;
      const { scrollLeft, scrollWidth, clientWidth } = rowRef.current;
      const nextLeft = scrollLeft > 10;
      const nextRight = scrollLeft < scrollWidth - clientWidth - 10;
      setCanScrollLeft((prev) => (prev === nextLeft ? prev : nextLeft));
      setCanScrollRight((prev) => (prev === nextRight ? prev : nextRight));
    });
  }, []);

  useEffect(() => {
    checkScroll();
    const current = rowRef.current;
    if (current) {
      current.addEventListener("scroll", checkScroll, { passive: true });
    }
    window.addEventListener("resize", checkScroll, { passive: true });
    return () => {
      if (current) current.removeEventListener("scroll", checkScroll);
      window.removeEventListener("resize", checkScroll);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [checkScroll, visibleItems.length]);

  const scroll = (direction: "left" | "right") => {
    if (rowRef.current) {
      const { scrollLeft, clientWidth } = rowRef.current;
      const scrollAmount = clientWidth * 0.75;
      rowRef.current.scrollTo({
        left: direction === "left" ? scrollLeft - scrollAmount : scrollLeft + scrollAmount,
        behavior: "smooth",
      });
    }
  };

  if (!items || items.length === 0) return null;

  return (
    <section className="space-y-3.5 relative group select-none perf-row">
      {/* Row Header */}
      <div className="flex items-center justify-between px-0.5">
        {title ? (
          <h2 className="text-lg md:text-xl font-bold tracking-tight text-foreground">
            {title}
          </h2>
        ) : (
          <div />
        )}

        <div className="flex items-center gap-2">
          {viewAllHref && (
            <Link
              href={viewAllHref}
              className="text-xs font-medium text-foreground-muted hover:text-foreground flex items-center gap-0.5 transition-colors mr-1"
            >
              <span>See all</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          )}

          {/* Top header navigation buttons */}
          <div className="hidden sm:flex items-center gap-1.5">
            <button
              onClick={() => scroll("left")}
              disabled={!canScrollLeft}
              aria-label={`Scroll ${title} left`}
              className={`w-8 h-8 rounded-full border border-surface-border bg-surface flex items-center justify-center transition-colors ${
                canScrollLeft
                  ? "text-foreground hover:bg-surface-hover active:scale-95"
                  : "text-foreground-muted/30 cursor-not-allowed opacity-50"
              }`}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => scroll("right")}
              disabled={!canScrollRight}
              aria-label={`Scroll ${title} right`}
              className={`w-8 h-8 rounded-full border border-surface-border bg-surface flex items-center justify-center transition-colors ${
                canScrollRight
                  ? "text-foreground hover:bg-surface-hover active:scale-95"
                  : "text-foreground-muted/30 cursor-not-allowed opacity-50"
              }`}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Floating Left Paddle (Appears on row hover, no backdrop-blur) */}
      {canScrollLeft && (
        <button
          onClick={() => scroll("left")}
          aria-label={`Scroll ${title} left`}
          className="hidden md:flex absolute left-0 top-1/2 -translate-y-1/2 z-20 w-12 h-24 rounded-r-2xl bg-gradient-to-r from-background/95 via-background/75 to-transparent items-center justify-start pl-2 text-white/80 hover:text-white opacity-0 group-hover:opacity-100 transition-opacity duration-200"
        >
          <div className="w-8 h-8 rounded-full bg-surface border border-surface-border flex items-center justify-center shadow-lg">
            <ChevronLeft className="w-5 h-5" />
          </div>
        </button>
      )}

      {/* Floating Right Paddle */}
      {canScrollRight && (
        <button
          onClick={() => scroll("right")}
          aria-label={`Scroll ${title} right`}
          className="hidden md:flex absolute right-0 top-1/2 -translate-y-1/2 z-20 w-12 h-24 rounded-l-2xl bg-gradient-to-l from-background/95 via-background/75 to-transparent items-center justify-end pr-2 text-white/80 hover:text-white opacity-0 group-hover:opacity-100 transition-opacity duration-200"
        >
          <div className="w-8 h-8 rounded-full bg-surface border border-surface-border flex items-center justify-center shadow-lg">
            <ChevronRight className="w-5 h-5" />
          </div>
        </button>
      )}

      {/* Horizontal Carousel (Native inertia scroll without scroll-smooth CSS conflict) */}
      <div
        ref={rowRef}
        className="flex items-stretch gap-3.5 sm:gap-4 overflow-x-auto pb-4 no-scrollbar scrollbar-none -mx-4 px-4 md:-mx-6 md:px-6"
      >
        {visibleItems.map((item, idx) => (
          <div
            key={item.id}
            className="w-[145px] xs:w-[165px] sm:w-[185px] md:w-[205px] lg:w-[220px] 2xl:w-[250px] 3xl:w-[280px] shrink-0"
          >
            <MediaCard media={item} onOpenInfo={onOpenInfo} priority={Boolean(priorityRow && idx < 3)} />
          </div>
        ))}
      </div>
    </section>
  );
}

export const MediaRow = memo(MediaRowComponent);
