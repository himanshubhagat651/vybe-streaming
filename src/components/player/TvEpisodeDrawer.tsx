"use client";

import React, { useState, useMemo } from "react";
import { Season } from "@/lib/types";
import { Play, Tv, Search, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface TvEpisodeDrawerProps {
  seasons: Season[];
  activeSeason: number;
  activeEpisode: number;
  isLoadingSeason?: boolean;
  onSelectSeason?: (season: number) => void;
  onSelectEpisode: (season: number, episode: number) => void;
}

export function TvEpisodeDrawer({
  seasons,
  activeSeason,
  activeEpisode,
  isLoadingSeason = false,
  onSelectSeason,
  onSelectEpisode,
}: TvEpisodeDrawerProps) {
  const [selectedSeasonNumber, setSelectedSeasonNumber] = useState(activeSeason);
  const [episodeFilter, setEpisodeFilter] = useState("");
  const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({});

  React.useEffect(() => {
    setSelectedSeasonNumber(activeSeason);
  }, [activeSeason]);

  const currentSeason =
    seasons.find((s) => s.seasonNumber === selectedSeasonNumber) || seasons[0];

  const allEpisodes = useMemo(
    () => currentSeason?.episodes || [],
    [currentSeason]
  );
  const filteredEpisodes = useMemo(() => {
    const q = episodeFilter.trim().toLowerCase();
    if (!q) return allEpisodes;
    return allEpisodes.filter(
      (ep) =>
        String(ep.episodeNumber).includes(q) ||
        ep.title.toLowerCase().includes(q) ||
        (ep.overview && ep.overview.toLowerCase().includes(q))
    );
  }, [allEpisodes, episodeFilter]);

  const displayCount = currentSeason?.episodeCount || allEpisodes.length || 0;

  return (
    <div className="rounded-3xl bg-surface border border-surface-border p-4 md:p-6 space-y-4">
      {/* Header & Season Dropdown */}
      <div className="flex items-center justify-between gap-3 border-b border-surface-border pb-4">
        <div className="min-w-0">
          <h3 className="text-lg font-bold text-foreground">Episodes</h3>
          <p className="text-xs text-foreground-muted">
            {displayCount} {displayCount === 1 ? "episode" : "episodes"} in{" "}
            {currentSeason?.name || `Season ${selectedSeasonNumber}`}
          </p>
        </div>

        {/* Season Selector Select */}
        <select
          aria-label="Select Season"
          value={currentSeason?.seasonNumber ?? selectedSeasonNumber}
          onChange={(e) => {
            const nextSeason = Number(e.target.value);
            setSelectedSeasonNumber(nextSeason);
            setEpisodeFilter("");
            if (onSelectSeason) {
              onSelectSeason(nextSeason);
            } else {
              onSelectEpisode(nextSeason, 1);
            }
          }}
          className="h-9 px-3 rounded-xl bg-surface-hover border border-surface-border text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-brand-500 max-w-[185px]"
        >
          {seasons.map((season) => (
            <option key={season.seasonNumber} value={season.seasonNumber}>
              {season.name} ({season.episodeCount || season.episodes?.length || 0} Ep)
            </option>
          ))}
        </select>
      </div>

      {/* Quick Episode Search/Filter when season has many episodes */}
      {allEpisodes.length > 16 && (
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-foreground-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={episodeFilter}
            onChange={(e) => setEpisodeFilter(e.target.value)}
            placeholder={`Filter ${allEpisodes.length} episodes (e.g. 12 or title)...`}
            className="w-full h-9 pl-8 pr-3 rounded-xl bg-surface-hover border border-surface-border text-xs text-foreground placeholder:text-foreground-muted focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </div>
      )}

      {/* Episode Grid / List */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3 max-h-[540px] overflow-y-auto pr-1 no-scrollbar">
        {isLoadingSeason && allEpisodes.length === 0 ? (
          <div className="col-span-full py-10 flex flex-col items-center justify-center gap-2 text-xs text-foreground-muted">
            <Loader2 className="w-5 h-5 animate-spin text-brand-400" />
            <span>Loading Season {selectedSeasonNumber} episodes...</span>
          </div>
        ) : filteredEpisodes.length === 0 ? (
          <div className="col-span-full py-8 text-center text-xs text-foreground-muted">
            No matching episodes found in {currentSeason?.name || `Season ${selectedSeasonNumber}`}.
          </div>
        ) : (
          filteredEpisodes.map((ep) => {
            const seasonNum = currentSeason?.seasonNumber ?? selectedSeasonNumber;
            const isPlaying =
              activeSeason === seasonNum && activeEpisode === ep.episodeNumber;
            const thumbKey = `${seasonNum}-${ep.episodeNumber}`;
            const showThumb = Boolean(ep.thumbnailUrl) && !brokenThumbs[thumbKey];

            return (
              <button
                type="button"
                key={ep.episodeNumber}
                onClick={() => onSelectEpisode(seasonNum, ep.episodeNumber)}
                className={cn(
                  "w-full text-left flex items-start gap-3.5 p-3 rounded-2xl cursor-pointer vybe-tap active:scale-[0.985] border group",
                  isPlaying
                    ? "bg-brand-600/15 border-brand-500/40 shadow-md ring-1 ring-brand-500/30"
                    : "bg-surface-hover/50 hover:bg-surface-hover border-surface-border/60 hover:border-surface-border"
                )}
              >
                {/* Thumbnail */}
                <div className="relative w-28 sm:w-32 aspect-video rounded-xl overflow-hidden shrink-0 bg-black">
                  {showThumb ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={ep.thumbnailUrl!}
                      alt={ep.title}
                      loading="lazy"
                      decoding="async"
                      onError={() =>
                        setBrokenThumbs((prev) => ({ ...prev, [thumbKey]: true }))
                      }
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-surface-hover flex items-center justify-center">
                      <Tv className="w-5 h-5 text-foreground-muted/50" />
                    </div>
                  )}
                  <div
                    className={cn(
                      "absolute inset-0 flex items-center justify-center transition-opacity",
                      isPlaying
                        ? "bg-brand-900/60 opacity-100"
                        : "bg-black/40 opacity-0 group-hover:opacity-100"
                    )}
                  >
                    <div className="w-8 h-8 rounded-full bg-brand-600 text-white flex items-center justify-center shadow-lg">
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    </div>
                  </div>

                  {/* Duration Badge */}
                  {ep.duration && (
                    <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded text-[10px] font-mono bg-black/70 text-white">
                      {ep.duration}
                    </span>
                  )}
                </div>

                {/* Episode Info */}
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-brand-600 dark:text-brand-400">
                      EP {ep.episodeNumber}
                    </span>
                    {isPlaying && (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-brand-500 text-white">
                        Now Playing
                      </span>
                    )}
                  </div>

                  <h4 className="text-sm font-semibold text-foreground truncate group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors">
                    {ep.title}
                  </h4>

                  <p className="text-xs text-foreground-muted line-clamp-2 leading-relaxed">
                    {ep.overview}
                  </p>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
