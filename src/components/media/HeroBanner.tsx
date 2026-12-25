"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { Play, Info, Star, Sparkles, Film, Tv, ChevronLeft, ChevronRight, Dices, Clapperboard } from "lucide-react";
import { MediaItem } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { SurpriseMeModal } from "./SurpriseMeModal";
import { TrailerBackgroundPlayer } from "./TrailerBackgroundPlayer";
import { SmartImage } from "@/components/ui/SmartImage";
import { playDice, playPop } from "@/lib/audio";
import { cn } from "@/lib/utils";

interface HeroBannerProps {
  media?: MediaItem;
  items?: MediaItem[];
  onOpenInfo?: (media: MediaItem) => void;
}

export function HeroBanner({ media, items, onOpenInfo }: HeroBannerProps) {
  const spotlightItems = (items && items.length > 0)
    ? items.filter((m) => m && m.backdropUrl && m.overview).slice(0, 5)
    : media
    ? [media]
    : [];

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isSurpriseOpen, setIsSurpriseOpen] = useState(false);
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
      className="relative w-full flex flex-col sm:block sm:h-[500px] md:h-[560px] lg:h-[620px] 2xl:h-[700px] 3xl:h-[800px] rounded-2xl sm:rounded-3xl overflow-hidden mb-6 sm:mb-8 md:mb-12 border border-surface-border shadow-xl select-none bg-surface-card group"
    >
      {/* Live Trailer Video Stream - PINNED TO TOP on mobile (Full 16:9), Absolute cover on Desktop */}
      <div className="relative w-full aspect-video sm:aspect-auto sm:absolute sm:inset-0 sm:w-full sm:h-full overflow-hidden bg-black shrink-0">
        <TrailerBackgroundPlayer
          key={activeMedia.tmdbId}
          title={activeMedia.title}
          year={activeMedia.releaseYear}
          backdropUrl={activeMedia.backdropUrl}
          isPaused={!isHeroInView || isSurpriseOpen}
          aspectRatio="banner"
        />
        {/* Subtle mobile bottom fade into card body */}
        <div className="sm:hidden absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-surface-card to-transparent pointer-events-none" />
      </div>

      {/* Hero Content Overlay (Fluid padding & typography for mobile to TV) */}
      <div className="relative sm:absolute sm:inset-0 flex flex-col justify-end p-4 xs:p-5 sm:p-8 md:p-12 2xl:p-16 max-w-full sm:max-w-2xl md:max-w-3xl 2xl:max-w-5xl space-y-2.5 sm:space-y-3.5 z-10 pointer-events-auto sm:pointer-events-none bg-surface-card sm:bg-transparent">
        {/* Spotlight Pill & Badges */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pointer-events-auto">
          <span className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-xs font-bold uppercase tracking-wider bg-brand-500 text-white shadow-md shadow-brand-500/30">
            <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            Spotlight Premiere
          </span>
          <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-xs font-semibold bg-red-600/40 border border-red-500/40 text-red-200">
            <Clapperboard className="w-3 h-3 text-red-400" />
            Official Trailer
          </span>
          {activeMedia.rating > 0 && (
            <Badge variant="rating" className="text-[10px] sm:text-xs py-0.5">
              <Star className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-amber-400 text-amber-400" />
              {activeMedia.rating.toFixed(1)} Rating
            </Badge>
          )}
          <Badge variant="quality" className="text-[9px] sm:text-[10px] py-0.5 hidden xs:inline-flex">
            {activeMedia.quality || "4K Ultra HD"}
          </Badge>
          {activeMedia.releaseYear && (
            <Badge variant="outline" className="text-[10px] sm:text-xs hidden sm:inline-flex">
              {activeMedia.releaseYear}
            </Badge>
          )}
        </div>

        {/* Title */}
        <h1 className="text-2xl xs:text-3xl sm:text-4xl md:text-5xl lg:text-6xl 2xl:text-7xl font-black tracking-tight text-white drop-shadow-md leading-tight line-clamp-2">
          {activeMedia.title}
        </h1>

        {/* Tagline */}
        {activeMedia.tagline && (
          <p className="text-xs sm:text-sm md:text-base font-medium text-brand-300 italic line-clamp-1 hidden xs:block">
            &ldquo;{activeMedia.tagline}&rdquo;
          </p>
        )}

        {/* Overview Description */}
        {activeMedia.overview && (
          <p className="text-xs sm:text-sm md:text-base 2xl:text-lg text-gray-200 line-clamp-2 sm:line-clamp-3 2xl:line-clamp-4 leading-relaxed max-w-2xl 2xl:max-w-4xl drop-shadow">
            {activeMedia.overview}
          </p>
        )}

        {/* Genres Pill List */}
        {activeMedia.genres && activeMedia.genres.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pt-0.5 text-xs text-gray-300">
            <span className="font-semibold text-white text-[10px] sm:text-xs hidden sm:inline">Genres:</span>
            {activeMedia.genres.slice(0, 3).map((g) => (
              <span
                key={g}
                className="px-2 sm:px-2.5 py-0.5 rounded-full bg-white/10 backdrop-blur-md border border-white/10 font-medium text-[10px] sm:text-xs"
              >
                {g}
              </span>
            ))}
          </div>
        )}

        {/* CTA Action Row & Mobile Slide Indicators */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 pt-2 sm:pt-3 pointer-events-auto w-full">
          <Link href={watchUrl} className="flex-1 min-w-[115px] sm:flex-none">
            <Button
              size="md"
              variant="primary"
              className="w-full sm:w-auto h-10 sm:h-12 px-3 sm:px-6 2xl:h-14 2xl:px-8 shadow-xl shadow-brand-600/35 transition-transform text-xs sm:text-sm 2xl:text-base font-bold justify-center whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 sm:w-5 sm:h-5 fill-current mr-1.5 shrink-0" />
              <span>Watch Now</span>
            </Button>
          </Link>

          {onOpenInfo && (
            <Button
              size="md"
              variant="glass"
              onClick={() => onOpenInfo(activeMedia)}
              className="flex-1 min-w-[95px] sm:flex-none h-10 sm:h-12 px-3 sm:px-6 2xl:h-14 2xl:px-8 bg-white/15 hover:bg-white/25 text-white border border-white/20 transition-colors text-xs sm:text-sm 2xl:text-base font-semibold justify-center whitespace-nowrap"
            >
              <Info className="w-3.5 h-3.5 sm:w-5 sm:h-5 mr-1.5 shrink-0" />
              <span>Details</span>
            </Button>
          )}

          {/* Desktop-only Surprise Me inside hero banner */}
          <Button
            size="md"
            variant="glass"
            onClick={() => {
              playDice();
              setIsSurpriseOpen(true);
            }}
            className="hidden sm:inline-flex h-11 sm:h-12 px-4 2xl:h-14 2xl:px-7 bg-white/10 hover:bg-white/20 text-white backdrop-blur-xl border border-white/20 hover:scale-105 transition-all text-xs sm:text-sm font-semibold"
          >
            <Dices className="w-4 h-4 mr-1.5 text-amber-400" />
            <span>Surprise Me</span>
          </Button>

          {/* Mobile slide indicator pills neatly aligned on the right */}
          {spotlightItems.length > 1 && (
            <div className="flex sm:hidden items-center gap-1 bg-black/60 backdrop-blur-md px-2.5 py-2 rounded-full border border-white/10 ml-auto shrink-0">
              {spotlightItems.map((_, idx) => (
                <button
                  key={idx}
                  onClick={() => {
                    playPop();
                    setCurrentIndex(idx);
                  }}
                  aria-label={`Go to slide ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    idx === currentIndex
                      ? "w-4 bg-brand-400 shadow-md shadow-brand-400/50"
                      : "w-1.5 bg-white/30"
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
                  onClick={() => {
                    playPop();
                    setCurrentIndex(idx);
                  }}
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
                  onClick={() => {
                    playPop();
                    setCurrentIndex(idx);
                  }}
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
                onClick={() => {
                  playPop();
                  prevSlide();
                }}
                aria-label="Previous slide"
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/20 transition-all min-h-[28px] min-w-[28px]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => {
                  playPop();
                  nextSlide();
                }}
                aria-label="Next slide"
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/20 transition-all min-h-[28px] min-w-[28px]"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Surprise Me Modal */}
      <SurpriseMeModal
        isOpen={isSurpriseOpen}
        onClose={() => setIsSurpriseOpen(false)}
        candidateItems={spotlightItems}
        onOpenDetails={onOpenInfo}
      />
    </div>
  );
}
