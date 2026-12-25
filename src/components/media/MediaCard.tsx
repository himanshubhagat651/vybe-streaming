"use client";

import React, { useState, useEffect, memo } from "react";
import Link from "next/link";
import { Play, Star, Bookmark, Check, Info, Film, Tv } from "lucide-react";
import { MediaItem } from "@/lib/types";
import { Badge } from "@/components/ui/Badge";
import { SmartImage } from "@/components/ui/SmartImage";
import { cn } from "@/lib/utils";
import { useUserData } from "@/context/UserDataContext";

interface MediaCardProps {
  media: MediaItem;
  onOpenInfo?: (media: MediaItem) => void;
  priority?: boolean;
}

function MediaCardComponent({ media, onOpenInfo, priority = false }: MediaCardProps) {
  const { isInWatchlist, addToWatchlist, removeFromWatchlist } = useUserData();

  const isBookmarked = isInWatchlist(media.tmdbId, media.type);

  const toggleBookmark = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isBookmarked) {
      await removeFromWatchlist(media.tmdbId, media.type);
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
    }
  };

  const handleInfo = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (onOpenInfo) {
      onOpenInfo(media);
    }
  };

  const watchUrl = `/watch/${media.type}/${media.tmdbId}`;

  const fallbackPosterCard = (
    <div className="w-full h-full flex flex-col items-center justify-between p-4 text-center bg-gradient-to-br from-brand-50 via-surface to-surface-hover dark:from-brand-950/70 dark:via-surface dark:to-background border-b border-surface-border/50 relative overflow-hidden select-none">
      <div className="w-full flex items-center justify-between z-10 pt-1">
        <span className="text-[10px] uppercase font-mono font-bold tracking-wider text-brand-700 dark:text-brand-400 px-2 py-0.5 rounded-full bg-brand-500/15 border border-brand-500/25">
          {media.type === "tv" ? "TV Series" : "Cinema"}
        </span>
        {media.releaseYear && (
          <span className="text-[10px] font-mono text-foreground-muted">{media.releaseYear}</span>
        )}
      </div>

      <div className="my-auto flex flex-col items-center gap-2 max-w-[92%] z-10">
        <div className="w-12 h-12 rounded-2xl bg-brand-600/15 dark:bg-brand-600/25 text-brand-700 dark:text-brand-300 flex items-center justify-center border border-brand-500/25">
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
        <span className="text-[9px] text-brand-700/80 dark:text-brand-400/70 font-mono tracking-widest uppercase">
          Vybe Stream
        </span>
      </div>
    </div>
  );

  return (
    <div className="group relative flex flex-col select-none card-contain md:hover:-translate-y-1 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]">
      {/* Poster Artwork */}
      <Link
        href={watchUrl}
        className="relative aspect-poster w-full rounded-lg overflow-hidden bg-surface border border-surface-border group-hover:border-white/25 transition-all duration-200 active:scale-[0.97] block shadow-sm group-hover:shadow-xl"
      >
        <SmartImage
          posterUrl={media.posterUrl}
          backdropUrl={media.backdropUrl}
          alt={media.title}
          priority={priority}
          className="w-full h-full object-cover md:group-hover:scale-[1.03] md:transition-transform md:duration-300"
          fallback={fallbackPosterCard}
        />

        {/* Subtle Hover Dim */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-0 md:group-hover:opacity-100 transition-opacity duration-200 pointer-events-none" />

        {/* Quiet IMDb Rating Only When Rated */}
        {media.rating > 0 && (
          <div className="absolute top-2 left-2 z-10 pointer-events-none flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/75 border border-white/10 text-[11px] font-semibold text-amber-400">
            <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
            <span>{media.rating.toFixed(1)}</span>
          </div>
        )}

        {/* Hover Center Play */}
        <div className="hidden md:flex absolute inset-0 items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 z-10 pointer-events-none">
          <div className="w-11 h-11 rounded-full bg-white text-zinc-950 flex items-center justify-center shadow-lg scale-75 group-hover:scale-100 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]">
            <Play className="w-4 h-4 fill-current ml-0.5" />
          </div>
        </div>

        {/* Bottom Hover Actions */}
        <div className="hidden md:flex absolute bottom-2 right-2 items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity duration-200 z-10">
          <button
            onClick={toggleBookmark}
            aria-label={isBookmarked ? "Remove from watchlist" : "Add to watchlist"}
            className={cn(
              "w-8 h-8 rounded-full flex items-center justify-center vybe-tap active:scale-90 shadow-md",
              isBookmarked
                ? "bg-white text-zinc-950"
                : "bg-black/80 hover:bg-black text-white border border-white/15"
            )}
          >
            {isBookmarked ? <Check className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
          </button>
          {onOpenInfo && (
            <button
              onClick={handleInfo}
              aria-label="More information"
              className="w-8 h-8 rounded-full bg-black/80 hover:bg-black text-white flex items-center justify-center vybe-tap active:scale-90 border border-white/15 shadow-md"
            >
              <Info className="w-4 h-4" />
            </button>
          )}
        </div>
      </Link>

      {/* Clean Minimal Caption Below Poster */}
      <div className="pt-2 px-0.5">
        <h3 className="font-semibold text-xs sm:text-sm text-foreground group-hover:text-brand-600 dark:group-hover:text-white transition-colors line-clamp-1">
          <Link href={watchUrl}>{media.title}</Link>
        </h3>
        <p className="text-[11px] text-foreground-muted mt-0.5 line-clamp-1">
          {media.releaseYear ? media.releaseYear : media.type === "tv" ? "Series" : "Film"}
          {media.genres?.[0] ? ` · ${media.genres[0]}` : ""}
        </p>
      </div>
    </div>
  );
}

export const MediaCard = memo(MediaCardComponent);
