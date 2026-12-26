"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { fetchDetails, fetchSeasonEpisodes, fetchTrending } from "@/lib/metadata/client";
import { MediaType, MediaItem, Season } from "@/lib/types";
import { ScreenScapePlayer } from "@/components/player/ScreenScapePlayer";
import { TvEpisodeDrawer } from "@/components/player/TvEpisodeDrawer";
import { MediaRow } from "@/components/media/MediaRow";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Star, Bookmark, Share2, Check, ChevronLeft, Film } from "lucide-react";
import { useUserData } from "@/context/UserDataContext";

interface WatchClientProps {
  rawId: string;
  mediaType: MediaType;
  initialSeason: number;
  initialEpisode: number;
  initialLanguage?: string;
  initialMedia: MediaItem | null;
}

export function WatchClient({
  rawId,
  mediaType,
  initialSeason,
  initialEpisode,
  initialLanguage,
  initialMedia,
}: WatchClientProps) {
  const { isInWatchlist, addToWatchlist, removeFromWatchlist, updateWatchProgress } =
    useUserData();

  const tmdbIdNum = parseInt(rawId, 10);

  const [media, setMedia] = useState<MediaItem | null>(initialMedia);
  const [activeSeason, setActiveSeason] = useState(initialSeason);
  const [activeEpisode, setActiveEpisode] = useState(initialEpisode);
  const [seasonCache, setSeasonCache] = useState<Record<number, Season>>(() => {
    const cache: Record<number, Season> = {};
    (initialMedia?.seasons || []).forEach((s) => {
      if (s.episodes && s.episodes.length > 0) {
        cache[s.seasonNumber] = s;
      }
    });
    return cache;
  });
  const [isLoadingSeason, setIsLoadingSeason] = useState(false);
  const [recommendations, setRecommendations] = useState<MediaItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [isTheaterMode, setIsTheaterMode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    setActiveSeason(initialSeason);
    setActiveEpisode(initialEpisode);
  }, [rawId, initialSeason, initialEpisode]);

  useEffect(() => {
    let isMounted = true;
    setError(null);

    // If SSR missed initialMedia, fetch details on client; always load recommendations in background without blocking player
    const detailsPromise = initialMedia
      ? Promise.resolve(initialMedia)
      : fetchDetails(rawId, mediaType);

    detailsPromise
      .then((item) => {
        if (!isMounted) return;
        setMedia(item);
        if (mediaType === "tv" && item) {
          setSeasonCache((prev) => {
            const next = { ...prev };
            (item.seasons || []).forEach((s) => {
              if (s.episodes && s.episodes.length > 0) {
                next[s.seasonNumber] = s;
              }
            });
            return next;
          });

          const hasInitialSeason = item.seasons?.some(
            (s) => s.seasonNumber === initialSeason && s.episodes && s.episodes.length > 0
          );
          if (!hasInitialSeason) {
            setIsLoadingSeason(true);
            fetchSeasonEpisodes(rawId, initialSeason)
              .then((sData) => {
                if (isMounted && sData) {
                  setSeasonCache((prev) => ({ ...prev, [sData.seasonNumber]: sData }));
                }
              })
              .catch(() => {})
              .finally(() => {
                if (isMounted) setIsLoadingSeason(false);
              });
          }
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        if (!initialMedia) setError(err.message || "Failed to load media for playback.");
      });

    fetchTrending(mediaType, "day", 1)
      .then((trendingData) => {
        if (!isMounted) return;
        setRecommendations((trendingData.results || []).filter((m) => String(m.tmdbId) !== rawId));
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, [rawId, mediaType, initialSeason, initialMedia]);

  // Automatically record playback session to user's watch history / Continue Watching
  const hasTrackedProgress = useRef<string | null>(null);

  useEffect(() => {
    if (media && (media.tmdbId || tmdbIdNum)) {
      const targetId = media.tmdbId || tmdbIdNum;
      const sessionKey = `${mediaType}-${targetId}-${mediaType === "tv" ? activeSeason : 0}-${mediaType === "tv" ? activeEpisode : 0}`;
      if (hasTrackedProgress.current === sessionKey) return;
      hasTrackedProgress.current = sessionKey;

      updateWatchProgress({
        tmdbId: targetId,
        mediaType,
        title: media.title,
        posterPath: media.posterUrl,
        backdropPath: media.backdropUrl,
        season: mediaType === "tv" ? activeSeason : null,
        episode: mediaType === "tv" ? activeEpisode : null,
        progressSeconds: 300,
        durationSeconds: mediaType === "tv" ? 3000 : 7200,
      });
    }
  }, [media, activeSeason, activeEpisode, mediaType, tmdbIdNum, updateWatchProgress]);

  const isBookmarked = media ? isInWatchlist(media.tmdbId || tmdbIdNum, mediaType) : false;
  const toggleWatchlist = async () => {
    if (!media) return;
    const targetId = media.tmdbId || tmdbIdNum;
    if (isBookmarked) {
      await removeFromWatchlist(targetId, mediaType);
    } else {
      await addToWatchlist({
        tmdbId: targetId,
        mediaType,
        title: media.title,
        posterPath: media.posterUrl,
        backdropPath: media.backdropUrl,
        voteAverage: media.rating,
        releaseYear: media.releaseYear,
      });
    }
  };

  const ensureSeasonLoaded = (s: number) => {
    if (seasonCache[s]?.episodes?.length) return;
    setIsLoadingSeason(true);
    fetchSeasonEpisodes(rawId, s)
      .then((data) => {
        if (data) {
          setSeasonCache((prev) => ({ ...prev, [data.seasonNumber]: data }));
        }
      })
      .catch(() => {})
      .finally(() => setIsLoadingSeason(false));
  };

  const handleEpisodeChange = (s: number, e: number) => {
    setActiveSeason(s);
    setActiveEpisode(e);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("s", String(s));
      url.searchParams.set("e", String(e));
      if (!url.searchParams.get("lan")) {
        const locked = localStorage.getItem("vybe_preferred_audio") || "hindi";
        url.searchParams.set("lan", locked);
      }
      window.history.replaceState(null, "", url.toString());
    }
    ensureSeasonLoaded(s);
    if (window.innerWidth < 1024) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleShare = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  if (error || !media) {
    return (
      <EmptyState
        icon={<Film className="w-10 h-10" />}
        title="Playback Stream Unavailable"
        description={error || "Could not find title information in the metadata provider."}
        actionText="Back to Catalog"
        actionHref="/"
      />
    );
  }

  const actualTmdbId = media.tmdbId || tmdbIdNum;
  const cachedList = Object.values(seasonCache).sort((a, b) => a.seasonNumber - b.seasonNumber);
  const rawSeasons = media.seasons && media.seasons.length > 0 ? media.seasons : cachedList;
  const seasonsToRender = rawSeasons.map((s) => {
    const cached = seasonCache[s.seasonNumber];
    if (cached && cached.episodes && cached.episodes.length > 0) {
      return cached;
    }
    return s;
  });

  return (
    <div className="space-y-8 pb-12">
      {/* Back navigation */}
      <div className="flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs md:text-sm font-semibold text-foreground-muted hover:text-foreground transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Back to Discovery</span>
        </Link>
      </div>

      {/* Main Watch Layout Grid */}
      <div
        className={`grid gap-8 ${
          media.type === "tv" && seasonsToRender.length > 0 && !isTheaterMode
            ? "grid-cols-1 lg:grid-cols-3"
            : "grid-cols-1"
        }`}
      >
        {/* Left / Center: Video Player Frame */}
        <div
          className={`${
            media.type === "tv" && seasonsToRender.length > 0 && !isTheaterMode ? "lg:col-span-2" : "col-span-1"
          } space-y-6 relative`}
        >
          <ScreenScapePlayer
            tmdbId={actualTmdbId}
            imdbId={media.imdbId}
            preferHdPlay4u={Boolean(media.inHdPlay4u && media.imdbId)}
            preferAnimeSalt={Boolean(media.inAnimeSalt)}
            animesaltSlug={media.animesaltSlug}
            type={mediaType}
            season={activeSeason}
            episode={activeEpisode}
            title={media.title}
            initialLanguage={initialLanguage}
            isTheaterMode={isTheaterMode}
            onToggleTheaterMode={() => setIsTheaterMode(!isTheaterMode)}
          />

          {/* Media Info & Title Header */}
          <div className="p-6 rounded-3xl bg-surface border border-surface-border space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="brand">
                    {media.type === "tv" ? "TV Series" : "Movie"}
                  </Badge>
                  {media.rating > 0 && (
                    <Badge variant="rating">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      {media.rating.toFixed(1)}
                    </Badge>
                  )}
                  <Badge variant="quality">{media.quality || "4K"}</Badge>
                  {media.releaseYear && (
                    <span className="text-xs text-foreground-muted font-medium">
                      {media.releaseYear}
                    </span>
                  )}
                  {media.runtime && (
                    <span className="text-xs text-foreground-muted">• {media.runtime}</span>
                  )}
                </div>

                <h1 className="text-2xl sm:text-3xl font-black text-foreground">
                  {media.title}
                  {media.type === "tv" && (
                    <span className="text-brand-600 dark:text-brand-400 font-semibold text-xl ml-2">
                      (S{activeSeason} E{activeEpisode})
                    </span>
                  )}
                </h1>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  variant={isBookmarked ? "primary" : "outline"}
                  onClick={toggleWatchlist}
                >
                  {isBookmarked ? (
                    <>
                      <Check className="w-4 h-4 mr-1.5" />
                      In Watchlist
                    </>
                  ) : (
                    <>
                      <Bookmark className="w-4 h-4 mr-1.5" />
                      Save to Watchlist
                    </>
                  )}
                </Button>

                <Button size="sm" variant="outline" onClick={handleShare}>
                  <Share2 className="w-4 h-4 mr-1.5" />
                  {copiedLink ? "Link Copied!" : "Share"}
                </Button>
              </div>
            </div>

            {/* Synopsis */}
            {media.overview && (
              <div className="space-y-2 border-t border-surface-border/60 pt-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground-muted">
                  Synopsis
                </h3>
                <p className="text-sm text-foreground/90 leading-relaxed max-w-4xl">
                  {media.overview}
                </p>
              </div>
            )}

            {/* Cast & Crew */}
            {media.cast && media.cast.length > 0 && (
              <div className="space-y-2 border-t border-surface-border/60 pt-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground-muted">
                  Starring
                </h3>
                <div className="flex flex-wrap gap-2">
                  {media.cast.map((actor) => (
                    <div
                      key={actor.id}
                      className="px-3 py-1.5 rounded-xl bg-surface-hover border border-surface-border text-xs"
                    >
                      <span className="font-semibold text-foreground">{actor.name}</span>
                      <span className="text-foreground-muted text-[11px] ml-1.5">
                        as {actor.character}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right / Sidebar: TV Episode Drawer (if TV series) */}
        {media.type === "tv" && seasonsToRender.length > 0 && (
          <div className="space-y-4">
            <TvEpisodeDrawer
              seasons={seasonsToRender}
              activeSeason={activeSeason}
              activeEpisode={activeEpisode}
              isLoadingSeason={isLoadingSeason}
              onSelectSeason={ensureSeasonLoaded}
              onSelectEpisode={handleEpisodeChange}
            />
          </div>
        )}
      </div>

      {/* Recommended Titles Carousel */}
      {recommendations.length > 0 && (
        <div className="pt-6">
          <MediaRow
            title="More Titles Like This"
            subtitle="Trending recommendations based on what you are watching"
            items={recommendations}
          />
        </div>
      )}
    </div>
  );
}
