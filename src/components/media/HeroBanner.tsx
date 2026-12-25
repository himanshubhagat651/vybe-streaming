"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { Play, Info, Star, ChevronLeft, ChevronRight } from "lucide-react";
import { MediaItem } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { TrailerBackgroundPlayer } from "./TrailerBackgroundPlayer";
import { SmartImage } from "@/components/ui/SmartImage";
import { cn } from "@/lib/utils";

interface HeroBannerProps {
  media?: MediaItem;
  items?: MediaItem[];
  onOpenInfo?: (media: MediaItem) => void;
  externalPause?: boolean;
}

export function HeroBanner({ media, items, onOpenInfo, externalPause = false }: HeroBannerProps) {
  const spotlightItems = (items && items.length > 0)
    ? items.filter((m) => m && m.backdropUrl && m.overview).slice(0, 5)
    : media
    ? [media]
    : [];

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isHeroInView, setIsHeroInView] = useState(true);
  const bannerRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const activeMedia = spotlightItems[currentIndex] || media;

  useEffect(() => {
    const el = bannerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        setIsHeroInView(entry.isIntersecting);
      },
      { threshold: 0.05 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (spotlightItems.length <= 1) return;

    timerRef.current = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % spotlightItems.length);
    }, 60000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [spotlightItems.length]);

  if (!activeMedia) return null;

  const nextSlide = () => {
    setCurrentIndex((prev) => (prev + 1) % spotlightItems.length);
  };

  const prevSlide = () => {
    setCurrentIndex((prev) => (prev - 1 + spotlightItems.length) % spotlightItems.length);
  };

  const watchUrl = `/watch/${activeMedia.type}/${activeMedia.tmdbId}`;

  return (
    <div
      ref={bannerRef}
      className="relative w-full flex flex-col sm:block sm:h-[480px] md:h-[540px] lg:h-[600px] 2xl:h-[680px] rounded-xl sm:rounded-2xl overflow-hidden mb-6 sm:mb-8 md:mb-10 border border-surface-border shadow-xl select-none bg-surface group"
    >
      {/* Live Trailer Video Stream - PINNED TO TOP on mobile (Full 16:9), Absolute cover on Desktop */}
      <div className="relative w-full aspect-video sm:aspect-auto sm:absolute sm:inset-0 sm:w-full sm:h-full overflow-hidden bg-black shrink-0">
        <TrailerBackgroundPlayer
          key={activeMedia.tmdbId}
          title={activeMedia.title}
          year={activeMedia.releaseYear}
          backdropUrl={activeMedia.backdropUrl}
          isPaused={!isHeroInView || externalPause}
          aspectRatio="banner"
        />
        {/* Subtle mobile bottom fade into card body */}
        <div className="sm:hidden absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-surface to-transparent pointer-events-none" />
      </div>

      {/* Hero Content Overlay */}
      <div
        key={`hero-copy-${activeMedia.tmdbId}`}
        className="relative sm:absolute sm:inset-0 flex flex-col justify-end p-4 xs:p-5 sm:p-8 md:p-12 2xl:p-16 max-w-full sm:max-w-2xl md:max-w-3xl 2xl:max-w-4xl space-y-2.5 sm:space-y-3 z-10 pointer-events-auto sm:pointer-events-none bg-surface sm:bg-transparent animate-heroSlide"
      >
        {/* Quiet Film Metadata Line */}
        <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm font-medium text-foreground-muted sm:text-zinc-300 pointer-events-auto">
          {activeMedia.releaseYear && <span>{activeMedia.releaseYear}</span>}
          {activeMedia.rating > 0 && (
            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 sm:text-amber-400 font-semibold">
              <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500 sm:fill-amber-400 sm:text-amber-400" />
              {activeMedia.rating.toFixed(1)}
            </span>
          )}
          {activeMedia.genres && activeMedia.genres.length > 0 && (
            <span className="text-foreground-muted sm:text-zinc-300">
              {activeMedia.genres.slice(0, 3).join(", ")}
            </span>
          )}
        </div>

        {/* Display Title */}
        <h1 className="font-display text-2xl xs:text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-extrabold tracking-tight text-foreground sm:text-white leading-[1.04] line-clamp-2">
          {activeMedia.title}
        </h1>

        {/* Overview Description */}
        {activeMedia.overview && (
          <p className="text-xs sm:text-sm md:text-base text-foreground-muted sm:text-zinc-200 line-clamp-2 sm:line-clamp-3 leading-relaxed max-w-xl">
            {activeMedia.overview}
          </p>
        )}

        {/* CTA Action Row & Mobile Slide Indicators */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2 pointer-events-auto w-full">
          <Link href={watchUrl} className="flex-1 min-w-[115px] sm:flex-none">
            <Button
              size="md"
              className="w-full sm:w-auto h-10 sm:h-11 px-4 sm:px-6 bg-zinc-900 hover:bg-zinc-800 text-white sm:bg-zinc-100 sm:hover:bg-white sm:text-zinc-950 dark:bg-zinc-100 dark:hover:bg-white dark:text-zinc-950 font-bold justify-center whitespace-nowrap rounded-lg shadow-md"
            >
              <Play className="w-4 h-4 fill-current mr-1.5 shrink-0" />
              <span>Watch Now</span>
            </Button>
          </Link>

          {onOpenInfo && (
            <Button
              size="md"
              variant="glass"
              onClick={() => onOpenInfo(activeMedia)}
              className="flex-1 min-w-[95px] sm:flex-none h-10 sm:h-11 px-4 sm:px-5 bg-surface-hover hover:bg-black/10 text-foreground border border-surface-border sm:bg-white/20 sm:hover:bg-white/30 sm:text-white sm:border-white/25 dark:bg-white/15 dark:hover:bg-white/25 dark:text-white dark:border-white/20 text-xs sm:text-sm font-semibold justify-center whitespace-nowrap rounded-lg"
            >
              <Info className="w-4 h-4 mr-1.5 shrink-0" />
              <span>Details</span>
            </Button>
          )}

          {/* Mobile slide indicator pills neatly aligned on the right */}
          {spotlightItems.length > 1 && (
            <div className="flex sm:hidden items-center gap-1 bg-surface-hover dark:bg-black/60 backdrop-blur-md px-2.5 py-2 rounded-full border border-surface-border dark:border-white/10 ml-auto shrink-0">
              {spotlightItems.map((_, idx) => (
                <button
                  key={idx}
                  onClick={() => setCurrentIndex(idx)}
                  aria-label={`Go to slide ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    idx === currentIndex
                      ? "w-4 bg-brand-600 dark:bg-brand-400 shadow-md"
                      : "w-1.5 bg-zinc-400 dark:bg-white/30"
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Slide Navigation Controls & Interactive Mini-Thumbnails (Tablet & Desktop) */}
      {spotlightItems.length > 1 && (
        <div className="hidden sm:flex absolute bottom-4 right-4 sm:bottom-6 sm:right-6 md:bottom-10 md:right-10 z-20 flex-col items-end gap-2.5">
          {/* Interactive Mini-Poster Thumbnails Carousel */}
          <div className="hidden lg:flex items-center gap-2 bg-black/60 backdrop-blur-xl p-1.5 rounded-2xl border border-white/10 shadow-2xl">
            {spotlightItems.map((item, idx) => {
              const isSelected = idx === currentIndex;
              return (
                <button
                  key={item.tmdbId}
                  onClick={() => setCurrentIndex(idx)}
                  title={item.title}
                  className={cn(
                    "relative w-10 h-14 rounded-xl overflow-hidden transition-all duration-300 border-2 select-none",
                    isSelected
                      ? "border-brand-400 scale-110 shadow-lg shadow-brand-500/50 ring-2 ring-brand-400/30"
                      : "border-transparent opacity-50 hover:opacity-100 hover:scale-105"
                  )}
                >
                  <SmartImage
                    posterUrl={item.posterUrl}
                    backdropUrl={item.backdropUrl}
                    alt={item.title}
                    priority={true}
                    className="w-full h-full object-cover"
                  />
                  {isSelected && (
                    <div className="absolute inset-0 bg-brand-500/15 pointer-events-none" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Slide Indicator Pills */}
            <div className="flex items-center gap-1 sm:gap-1.5 bg-black/50 backdrop-blur-md px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full border border-white/10">
              {spotlightItems.map((_, idx) => (
                <button
                  key={idx}
                  onClick={() => setCurrentIndex(idx)}
                  aria-label={`Go to slide ${idx + 1}`}
                  className={`h-1.5 sm:h-2 rounded-full transition-all duration-300 ${
                    idx === currentIndex
                      ? "w-5 sm:w-7 bg-brand-400 shadow-md shadow-brand-400/50"
                      : "w-1.5 sm:w-2 bg-white/30 hover:bg-white/60"
                  }`}
                />
              ))}
            </div>

            {/* Left / Right Arrow Buttons */}
            <div className="flex items-center gap-1 bg-black/50 backdrop-blur-md p-0.5 sm:p-1 rounded-full border border-white/10">
              <button
                onClick={prevSlide}
                aria-label="Previous slide"
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/20 vybe-tap active:scale-90 min-h-[28px] min-w-[28px]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={nextSlide}
                aria-label="Next slide"
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/20 vybe-tap active:scale-90 min-h-[28px] min-w-[28px]"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
