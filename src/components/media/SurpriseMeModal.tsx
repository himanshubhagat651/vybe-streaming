"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import {
  Dices,
  Play,
  Star,
  Bookmark,
  Check,
  RefreshCw,
  X,
  Sparkles,
  Film,
  Tv,
  Globe,
  Award,
  Loader2,
} from "lucide-react";
import { MediaItem } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { SmartImage } from "@/components/ui/SmartImage";
import { useUserData } from "@/context/UserDataContext";

export interface SurpriseRecommendation extends MediaItem {
  countryLabel?: string;
}

export type SurpriseType = "all" | "movie" | "tv";
export type SurpriseScope = "world" | "india" | "asian" | "hollywood";

export interface SurpriseMeModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialType?: SurpriseType;
  initialScope?: SurpriseScope;
  initialGenre?: string;
  contextLabel?: string;
}

const SCOPE_OPTIONS: { id: SurpriseScope; label: string }[] = [
  { id: "world", label: "Worldwide" },
  { id: "india", label: "Indian" },
  { id: "asian", label: "Asian & Anime" },
  { id: "hollywood", label: "Hollywood" },
];

const GENRE_OPTIONS = [
  { id: "all", label: "All Genres" },
  { id: "action", label: "Action" },
  { id: "sci-fi", label: "Sci-Fi" },
  { id: "thriller", label: "Thriller" },
  { id: "crime", label: "Crime" },
  { id: "drama", label: "Drama" },
  { id: "comedy", label: "Comedy" },
  { id: "horror", label: "Horror" },
  { id: "romance", label: "Romance" },
  { id: "anime", label: "Anime" },
  { id: "fantasy", label: "Fantasy" },
  { id: "adventure", label: "Adventure" },
  { id: "mystery", label: "Mystery" },
  { id: "animation", label: "Animation" },
];

export function SurpriseMeModal({
  isOpen,
  onClose,
  initialType = "all",
  initialScope = "world",
  initialGenre = "all",
  contextLabel,
}: SurpriseMeModalProps) {
  const { isInWatchlist, addToWatchlist, removeFromWatchlist } = useUserData();

  const [mediaType, setMediaType] = useState<SurpriseType>(initialType);
  const [scope, setScope] = useState<SurpriseScope>(initialScope);
  const [genre, setGenre] = useState<string>(initialGenre);
  const [eliteOnly, setEliteOnly] = useState<boolean>(false);

  const [queue, setQueue] = useState<SurpriseRecommendation[]>([]);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [poolCount, setPoolCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const requestSeqRef = useRef<number>(0);
  const prevOpenRef = useRef<boolean>(false);

  // Sync active tab / route defaults whenever modal transitions from closed -> open
  useEffect(() => {
    if (isOpen && !prevOpenRef.current) {
      setMediaType(initialType);
      setScope(initialScope);
      setGenre(initialGenre);
    }
    prevOpenRef.current = isOpen;
  }, [isOpen, initialType, initialScope, initialGenre]);

  const fetchBatch = useCallback(
    async (
      targetType: SurpriseType,
      targetScope: SurpriseScope,
      targetGenre: string,
      onlyElite: boolean
    ) => {
      const seq = ++requestSeqRef.current;
      setIsLoading(true);
      setErrorMsg(null);
      setQueue([]);
      setActiveIndex(0);
      try {
        const params = new URLSearchParams({
          type: targetType,
          scope: targetScope,
          genre: targetGenre,
          minRating: onlyElite ? "8.0" : "7.5",
        });
        const res = await fetch(`/api/metadata/surprise?${params.toString()}`);
        if (!res.ok) throw new Error("Could not load IMDb recommendations");
        const data = await res.json();
        if (seq !== requestSeqRef.current) return;

        const freshList: SurpriseRecommendation[] = Array.isArray(data?.results) ? data.results : [];

        // Prioritize titles not shown yet in this session
        const unseen = freshList.filter((item) => !seenIdsRef.current.has(item.id));
        const ordered = unseen.length > 0 ? unseen : freshList;

        if (ordered.length > 0) {
          seenIdsRef.current.add(ordered[0].id);
        }

        setQueue(ordered);
        setActiveIndex(0);
        setPoolCount(Number(data?.poolCount || ordered.length));
      } catch (err: any) {
        if (seq !== requestSeqRef.current) return;
        setErrorMsg(err?.message || "Failed to load recommendations.");
      } finally {
        if (seq === requestSeqRef.current) {
          setIsLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    if (!isOpen) {
      document.body.style.overflow = "auto";
      return;
    }
    document.body.style.overflow = "hidden";
    fetchBatch(mediaType, scope, genre, eliteOnly);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "auto";
      window.removeEventListener("keydown", onKey);
    };
  }, [isOpen, mediaType, scope, genre, eliteOnly, fetchBatch, onClose]);

  if (!isOpen) return null;

  const activeItem = queue[activeIndex] || null;
  const alternatives = queue.filter((_, idx) => idx !== activeIndex);
  const altStart = Math.min(activeIndex, Math.max(0, alternatives.length - 3));
  const nextThree = alternatives.slice(altStart, altStart + 3);

  const handleNextPick = () => {
    if (isLoading) return;
    const nextIdx = activeIndex + 1;
    if (nextIdx < queue.length) {
      seenIdsRef.current.add(queue[nextIdx].id);
      setActiveIndex(nextIdx);
    } else {
      fetchBatch(mediaType, scope, genre, eliteOnly);
    }
  };

  const handleSelectDirect = (item: SurpriseRecommendation) => {
    const idx = queue.findIndex((q) => q.id === item.id);
    if (idx !== -1) {
      seenIdsRef.current.add(item.id);
      setActiveIndex(idx);
    }
  };

  const isBookmarked = activeItem ? isInWatchlist(activeItem.tmdbId, activeItem.type) : false;

  const toggleWatchlist = async () => {
    if (!activeItem) return;
    if (isBookmarked) {
      await removeFromWatchlist(activeItem.tmdbId, activeItem.type);
    } else {
      await addToWatchlist({
        tmdbId: activeItem.tmdbId,
        mediaType: activeItem.type,
        title: activeItem.title,
        posterPath: activeItem.posterUrl,
        backdropPath: activeItem.backdropUrl,
        voteAverage: activeItem.rating,
        releaseYear: activeItem.releaseYear,
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/90 animate-backdropFade"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl bg-surface border border-surface-border rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-panelReveal"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 flex items-center justify-between border-b border-surface-border shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-surface-hover border border-surface-border flex items-center justify-center text-amber-600 dark:text-amber-400">
              <Dices className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
            </div>
            <div>
              <h2 className="font-bold text-foreground text-base sm:text-lg">
                Recommended for Tonight
              </h2>
              <p className="text-[11px] text-foreground-muted">
                {contextLabel && (
                  <span className="text-foreground font-semibold mr-1.5">{contextLabel} ·</span>
                )}
                {poolCount > 0
                  ? `${poolCount} top IMDb picks`
                  : "Matched to active tab"}
              </p>
            </div>
          </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Surprise Me modal"
              className="p-2 rounded-xl text-foreground-muted hover:text-foreground hover:bg-surface-hover vybe-tap active:scale-90"
            >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter Bar */}
        <div className="px-4 sm:px-5 py-3 border-b border-surface-border/70 bg-background/50 space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Media Type */}
            <div className="inline-flex items-center p-0.5 rounded-xl bg-surface border border-surface-border text-[11px]">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "movie", label: "Movies" },
                  { id: "tv", label: "Series" },
                ] as const
              ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setMediaType(t.id)}
                    className={`px-2.5 py-1 rounded-lg font-semibold vybe-tap ${
                      mediaType === t.id
                        ? "bg-brand-600 text-white"
                        : "text-foreground-muted hover:text-foreground"
                    }`}
                  >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Quality Filter Toggle */}
            <button
              type="button"
              onClick={() => setEliteOnly((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold border vybe-tap ${
                eliteOnly
                  ? "bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-600/40 dark:border-amber-500/50"
                  : "bg-surface text-foreground-muted border-surface-border hover:text-foreground"
              }`}
            >
              <Award className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>{eliteOnly ? "IMDb 8.0+ Masterpieces" : "IMDb 7.5+ Acclaimed"}</span>
            </button>
          </div>

          {/* Worldwide Scope & Genre Row */}
          <div className="flex flex-wrap items-center gap-1.5">
            {SCOPE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setScope(opt.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border vybe-tap ${
                  scope === opt.id
                    ? "bg-brand-600/15 text-brand-700 dark:text-brand-300 border-brand-500/45"
                    : "bg-surface text-foreground-muted border-surface-border hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Scrollable Genre Tab Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar scrollbar-none">
            {GENRE_OPTIONS.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setGenre(g.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 border vybe-tap ${
                  genre === g.id
                    ? "bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-600/40 dark:border-amber-500/50"
                    : "bg-surface text-foreground-muted border-surface-border hover:text-foreground"
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Recommendation Showcase */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {isLoading ? (
            <div className="py-14 flex flex-col items-center justify-center space-y-3">
              <Loader2 className="w-8 h-8 text-amber-400 animate-spin" />
              <p className="text-xs font-medium text-foreground-muted">
                Scanning top-rated IMDb catalog worldwide...
              </p>
            </div>
          ) : errorMsg ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-rose-400">{errorMsg}</p>
              <Button size="sm" variant="outline" onClick={() => fetchBatch(mediaType, scope, genre, eliteOnly)}>
                Try Again
              </Button>
            </div>
          ) : activeItem ? (
            <div key={`pick-${activeItem.tmdbId}`} className="space-y-4 animate-cardSwap">
              <div className="flex flex-col sm:flex-row gap-4 sm:gap-5 items-center sm:items-start">
                {/* Crisp Poster */}
                <Link
                  href={`/watch/${activeItem.type}/${activeItem.tmdbId}`}
                  onClick={onClose}
                  className="w-36 sm:w-44 aspect-poster rounded-2xl overflow-hidden shadow-xl border border-surface-border shrink-0 bg-surface-hover block"
                >
                  <SmartImage
                    posterUrl={activeItem.posterUrl}
                    backdropUrl={activeItem.backdropUrl}
                    alt={activeItem.title}
                    priority={true}
                    className="w-full h-full object-cover"
                  />
                </Link>

                {/* Metadata & Controls */}
                <div className="flex-1 min-w-0 space-y-3 text-center sm:text-left">
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5">
                    <Badge variant="rating">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      IMDb {activeItem.rating.toFixed(1)}
                    </Badge>
                    <Badge variant="brand">
                      {activeItem.type === "tv" ? (
                        <span className="flex items-center gap-1">
                          <Tv className="w-3 h-3" /> Series
                        </span>
                      ) : (
                        <span className="flex items-center gap-1">
                          <Film className="w-3 h-3" /> Movie
                        </span>
                      )}
                    </Badge>
                    {activeItem.countryLabel && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-surface-hover border border-surface-border text-foreground-muted">
                        <Globe className="w-3 h-3 text-brand-400" />
                        {activeItem.countryLabel}
                      </span>
                    )}
                    {activeItem.releaseYear && (
                      <span className="text-xs font-medium text-foreground-muted">
                        {activeItem.releaseYear}
                      </span>
                    )}
                  </div>

                  <div>
                    <h3 className="text-xl sm:text-2xl font-black text-foreground leading-tight">
                      {activeItem.title}
                    </h3>
                    {activeItem.director && (
                      <p className="text-xs text-brand-600 dark:text-brand-400 font-medium mt-0.5">
                        Directed by {activeItem.director}
                      </p>
                    )}
                  </div>

                  <p className="text-xs sm:text-sm text-foreground-muted line-clamp-4 leading-relaxed">
                    {activeItem.overview || "Highly rated on IMDb and ready to stream."}
                  </p>

                  {activeItem.genres && activeItem.genres.length > 0 && (
                    <div className="flex flex-wrap justify-center sm:justify-start gap-1.5">
                      {activeItem.genres.slice(0, 3).map((g) => (
                        <span
                          key={g}
                          className="text-[11px] px-2 py-0.5 rounded-lg bg-surface-hover border border-surface-border text-foreground-muted font-medium"
                        >
                          {g}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Primary Action Row */}
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                    <Link href={`/watch/${activeItem.type}/${activeItem.tmdbId}`} onClick={onClose}>
                      <Button size="md" className="bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-white dark:text-zinc-950 font-bold">
                        <Play className="w-4 h-4 fill-current mr-1.5" />
                        <span>Watch Now</span>
                      </Button>
                    </Link>

                    <Button
                      size="md"
                      variant={isBookmarked ? "primary" : "secondary"}
                      onClick={toggleWatchlist}
                    >
                      {isBookmarked ? (
                        <>
                          <Check className="w-4 h-4 mr-1.5" />
                          <span>Saved</span>
                        </>
                      ) : (
                        <>
                          <Bookmark className="w-4 h-4 mr-1.5" />
                          <span>Watchlist</span>
                        </>
                      )}
                    </Button>

                    <Button size="md" variant="outline" onClick={handleNextPick}>
                      <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                      <span>Next Pick</span>
                    </Button>
                  </div>
                </div>
              </div>

              {/* Quick Alternative Picks */}
              {nextThree.length > 0 && (
                <div className="pt-3 border-t border-surface-border/70 space-y-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-foreground-muted block">
                    More Top IMDb Picks Ready For You
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {nextThree.map((alt) => (
                      <button
                        key={alt.id}
                        type="button"
                        onClick={() => handleSelectDirect(alt)}
                        className="flex items-center gap-2.5 p-2 rounded-xl bg-surface-hover/60 hover:bg-surface-hover border border-surface-border/70 text-left vybe-tap"
                      >
                        <div className="w-9 h-13 rounded-lg overflow-hidden shrink-0 bg-black">
                          <SmartImage
                            posterUrl={alt.posterUrl}
                            alt={alt.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-foreground truncate">{alt.title}</p>
                          <p className="text-[10px] text-amber-700 dark:text-amber-400 font-semibold mt-0.5">
                            ★ {alt.rating.toFixed(1)} • {alt.releaseYear || (alt.type === "tv" ? "Series" : "Movie")}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-foreground-muted">
                No titles matched this exact filter combination.
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setGenre("all");
                  setEliteOnly(false);
                }}
              >
                Reset Filters
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
