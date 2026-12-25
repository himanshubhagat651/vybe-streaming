"use client";

import React, { useState, useEffect, memo } from "react";
import Link from "next/link";
import { Play, Star, Bookmark, Check, Info, Film, Tv, Heart } from "lucide-react";
import { MediaItem } from "@/lib/types";
import { Badge } from "@/components/ui/Badge";
import { SmartImage } from "@/components/ui/SmartImage";
import { cn } from "@/lib/utils";
import { useUserData } from "@/context/UserDataContext";
import { playPop, playHeart } from "@/lib/audio";

interface MediaCardProps {
  media: MediaItem;
  onOpenInfo?: (media: MediaItem) => void;
  priority?: boolean;
}

// Fast module-level lookup cache so cards don't hit localStorage synchronously on every mount
let likedCache: Set<string> | null = null;

function isTitleLiked(key: string): boolean {
  if (typeof window === "undefined") return false;
  if (!likedCache) {
    likedCache = new Set<string>();
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith("vybe_liked_") && localStorage.getItem(k) === "true") {
          likedCache.add(k.replace("vybe_liked_", ""));
        }
      }
    } catch {}
  }
  return likedCache.has(key);
}

function setTitleLiked(key: string, val: boolean) {
  if (!likedCache) likedCache = new Set<string>();
  if (val) likedCache.add(key);
  else likedCache.delete(key);
  try {
    if (val) {
      localStorage.setItem(`vybe_liked_${key}`, "true");
    } else {
      localStorage.removeItem(`vybe_liked_${key}`);
    }
  } catch {}
}

function MediaCardComponent({ media, onOpenInfo, priority = false }: MediaCardProps) {
  const { isInWatchlist, addToWatchlist, removeFromWatchlist } = useUserData();
  const likeKey = `${media.type}_${media.tmdbId}`;
  const [isLiked, setIsLiked] = useState<boolean>(false);

  useEffect(() => {
    setIsLiked(isTitleLiked(likeKey));
  }, [likeKey]);

  const toggleLike = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const next = !isLiked;
    setIsLiked(next);
    setTitleLiked(likeKey, next);
    if (next) playHeart();
    else playPop();
  };

  const isBookmarked = isInWatchlist(media.tmdbId, media.type);

  const toggleBookmark = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isBookmarked) {
      await removeFromWatchlist(media.tmdbId, media.type);
      playPop();
    } else {
      await addToWatchlist({
        tmdbId: media.tmdbId,
        mediaType: media.type,
        title: media.title,
        posterPath: media.posterUrl,
        backdropPath: media.backdropUrl,
        voteAverage: media.rating,
        releaseYear: media.releaseYear,
      });
      playHeart();
    }
  };

  const handleInfo = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    playPop();
    if (onOpenInfo) {
      onOpenInfo(media);
    }
  };

  const watchUrl = `/watch/${media.type}/${media.tmdbId}`;

  const fallbackPosterCard = (
    <div className="w-full h-full flex flex-col items-center justify-between p-4 text-center bg-gradient-to-br from-brand-950/70 via-surface to-background border-b border-surface-border/50 relative overflow-hidden select-none">
      <div className="w-full flex items-center justify-between z-10 pt-1">
        <span className="text-[10px] uppercase font-mono font-bold tracking-wider text-brand-400 px-2 py-0.5 rounded-full bg-brand-500/15 border border-brand-500/25">
          {media.type === "tv" ? "TV Series" : "Cinema"}
        </span>
        {media.releaseYear && (
          <span className="text-[10px] font-mono text-foreground-muted">{media.releaseYear}</span>
        )}
      </div>

      <div className="my-auto flex flex-col items-center gap-2 max-w-[92%] z-10">
        <div className="w-12 h-12 rounded-2xl bg-brand-600/25 text-brand-300 flex items-center justify-center border border-brand-500/25">
          {media.type === "tv" ? <Tv className="w-6 h-6" /> : <Film className="w-6 h-6" />}
        </div>
        <p className="text-sm font-bold text-foreground line-clamp-3 leading-snug tracking-tight">
          {media.title}
        </p>
        {media.genres?.[0] && (
          <span className="text-[10px] text-foreground-muted uppercase tracking-wider">
            {media.genres.slice(0, 2).join(" • ")}
          </span>
        )}
      </div>

      <div className="w-full text-center z-10 pb-1">
        <span className="text-[9px] text-brand-400/70 font-mono tracking-widest uppercase">
          Vybe Stream
        </span>
      </div>
    </div>
  );

  return (
    <div className="group relative flex flex-col rounded-2xl overflow-hidden bg-surface border border-surface-border transition-transform duration-200 ease-out md:hover:-translate-y-1.5 hover:border-brand-500/40 active:scale-[0.98] select-none card-contain shadow-sm">
      {/* Poster Image Container (Instant display, zero opacity-0 hiding, automatic ISP proxy fallback) */}
      <Link href={watchUrl} className="relative aspect-poster w-full overflow-hidden bg-surface-hover block">
        <SmartImage
          posterUrl={media.posterUrl}
          backdropUrl={media.backdropUrl}
          alt={media.title}
          priority={priority}
          className="w-full h-full object-cover md:group-hover:scale-105 md:transition-transform md:duration-300"
          fallback={fallbackPosterCard}
        />

        {/* Gradient Overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/15 to-transparent opacity-60 md:group-hover:opacity-80 transition-opacity duration-200 pointer-events-none" />

        {/* Top Badges */}
        <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between z-10 pointer-events-none">
          {media.rating > 0 ? (
            <Badge variant="rating">
              <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
              {media.rating.toFixed(1)}
            </Badge>
          ) : (
            <Badge variant="outline">NR</Badge>
          )}

          <div className="flex items-center gap-1.5">
            {isLiked && (
              <span className="p-1 rounded-full bg-rose-500/90 text-white shadow-sm">
                <Heart className="w-2.5 h-2.5 fill-current" />
              </span>
            )}
            <Badge variant="quality">{media.quality || "4K"}</Badge>
          </div>
        </div>

        {/* Hover Center Play Button (Desktop hover only) */}
        <div className="hidden md:flex absolute inset-0 items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 z-10 pointer-events-none">
          <div className="w-12 h-12 rounded-full bg-brand-600 text-white flex items-center justify-center shadow-lg">
            <Play className="w-5 h-5 fill-current ml-0.5" />
          </div>
        </div>

        {/* Bottom Hover Actions */}
        <div className="hidden md:flex absolute bottom-2.5 right-2.5 items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity duration-200 z-10">
          <button
            onClick={toggleLike}
            aria-label={isLiked ? "Unlike title" : "Like title"}
            className={cn(
              "w-8 h-8 rounded-full flex items-center justify-center transition-colors shadow-md",
              isLiked
                ? "bg-rose-600 text-white"
                : "bg-black/80 hover:bg-black text-white/90 border border-white/15"
            )}
          >
            <Heart className={cn("w-3.5 h-3.5", isLiked ? "fill-current" : "")} />
          </button>
          <button
            onClick={toggleBookmark}
            aria-label={isBookmarked ? "Remove from watchlist" : "Add to watchlist"}
            className={cn(
              "w-8 h-8 rounded-full flex items-center justify-center transition-colors shadow-md",
              isBookmarked
                ? "bg-brand-600 text-white"
                : "bg-black/80 hover:bg-black text-white/90 border border-white/15"
            )}
          >
            {isBookmarked ? <Check className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
          </button>
          {onOpenInfo && (
            <button
              onClick={handleInfo}
              aria-label="More information"
              className="w-8 h-8 rounded-full bg-black/80 hover:bg-black text-white/90 flex items-center justify-center transition-colors border border-white/15 shadow-md"
            >
              <Info className="w-4 h-4" />
            </button>
          )}
        </div>
      </Link>

      {/* Card Body */}
      <div className="p-2.5 sm:p-3 2xl:p-4 flex flex-col flex-1 justify-between gap-1 sm:gap-1.5">
        <div>
          <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] 2xl:text-xs text-foreground-muted font-medium">
            <span className="uppercase tracking-wider font-mono text-[9px] sm:text-[10px] 2xl:text-[11px] text-brand-400 font-semibold">
              {media.type === "tv" ? "TV Series" : "Movie"}
            </span>
            {media.releaseYear && <span>•</span>}
            {media.releaseYear && <span>{media.releaseYear}</span>}
            {media.runtime && <span>•</span>}
            {media.runtime && <span>{media.runtime}</span>}
          </div>

          <h3 className="font-bold text-xs sm:text-sm 2xl:text-base text-foreground group-hover:text-brand-400 transition-colors line-clamp-1 mt-0.5">
            <Link href={watchUrl}>{media.title}</Link>
          </h3>
        </div>

        {/* Genres Pill Row */}
        {media.genres && media.genres.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-0.5 sm:mt-1">
            {media.genres.slice(0, 2).map((genre) => (
              <span
                key={genre}
                className="text-[9px] sm:text-[10px] 2xl:text-xs px-1.5 py-0.5 rounded-md bg-surface-hover/80 text-foreground-muted border border-surface-border font-medium"
              >
                {genre}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export const MediaCard = memo(MediaCardComponent);
