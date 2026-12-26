"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { MediaItem, Genre } from "@/lib/types";
import { HeroBanner } from "@/components/media/HeroBanner";
import { MediaRow } from "@/components/media/MediaRow";
import { TopTenShowcase } from "@/components/media/TopTenShowcase";
import { MediaModal } from "@/components/media/MediaModal";
import { SmartImage } from "@/components/ui/SmartImage";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { fetchByGenre, fetchByRegion, fetchTrending, fetchPopular, fetchGenres } from "@/lib/metadata/client";
import { RegionTabBar } from "@/components/media/RegionTabBar";
import { getRegionByCode, getStoredSelectedRegion, setStoredSelectedRegion } from "@/lib/regions";
import { ALL_GENRES, getGenreBySlug } from "@/lib/genres";
import { History, Play, Sparkles, ChevronDown, Search, X } from "lucide-react";
import { useUserData } from "@/context/UserDataContext";

export interface HomeInitialData {
  featuredMedia: MediaItem | null;
  trendingAll: MediaItem[];
  trendingMovies: MediaItem[];
  trendingSeries: MediaItem[];
  popularSeries: MediaItem[];
  animeList: MediaItem[];
  indianCinemaList: MediaItem[];
  indianSeriesList: MediaItem[];
  hdplay4uMovies: MediaItem[];
  hdplay4uSeries: MediaItem[];
  hdplay4uOtt: MediaItem[];
  hdplay4uSpecials: MediaItem[];
  animeSaltHindi: MediaItem[];
  initialRegionalItems: MediaItem[];
  genres: Genre[];
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  return `${m}m`;
}

export function HomeClient({ initialData }: { initialData: HomeInitialData }) {
  const { continueWatching } = useUserData();
  const [selectedMedia, setSelectedMedia] = useState<MediaItem | null>(null);
  const [featuredMedia, setFeaturedMedia] = useState<MediaItem | null>(initialData.featuredMedia);
  const [trendingMovies, setTrendingMovies] = useState<MediaItem[]>(initialData.trendingMovies);
  const [trendingSeries, setTrendingSeries] = useState<MediaItem[]>(initialData.trendingSeries);
  const [popularSeries, setPopularSeries] = useState<MediaItem[]>(initialData.popularSeries);
  const [animeList, setAnimeList] = useState<MediaItem[]>(initialData.animeList);
  const [indianCinemaList, setIndianCinemaList] = useState<MediaItem[]>(initialData.indianCinemaList);
  const [indianSeriesList, setIndianSeriesList] = useState<MediaItem[]>(initialData.indianSeriesList);
  const hdplay4uMovies = initialData.hdplay4uMovies || [];
  const hdplay4uSeries = initialData.hdplay4uSeries || [];
  const hdplay4uOtt = initialData.hdplay4uOtt || [];
  const hdplay4uSpecials = initialData.hdplay4uSpecials || [];
  const animeSaltHindi = initialData.animeSaltHindi || [];
  const [trendingAll, setTrendingAll] = useState<MediaItem[]>(initialData.trendingAll);
  const [activeGenre, setActiveGenre] = useState("all");
  const [activeGenreItems, setActiveGenreItems] = useState<MediaItem[]>([]);
  const [isGenreLoading, setIsGenreLoading] = useState(false);
  const [isGenreModalOpen, setIsGenreModalOpen] = useState(false);
  const [genreModalSearch, setGenreModalSearch] = useState("");

  const [selectedRegion, setSelectedRegion] = useState<string>("IN");
  const [selectedSubLang, setSelectedSubLang] = useState<string>("all");
  const [regionalItems, setRegionalItems] = useState<MediaItem[]>(initialData.initialRegionalItems);
  const [isRegionLoading, setIsRegionLoading] = useState<boolean>(false);
  const isInitialRegionMount = useRef(true);

  useEffect(() => {
    if (typeof window !== "undefined") {
      (window as any).__vybeSuggestContext = { genre: activeGenre };
    }
    if (activeGenre === "all") {
      setActiveGenreItems([]);
      return;
    }
    if (activeGenre === "anime") {
      setActiveGenreItems(animeList);
      return;
    }
    setIsGenreLoading(true);
    fetchByGenre(activeGenre, undefined, 1)
      .then((data) => {
        setActiveGenreItems(data.results || []);
      })
      .catch(() => {
        const fallback = trendingAll.filter((m) =>
          m.genres.some((g) => g.toLowerCase() === activeGenre.toLowerCase())
        );
        setActiveGenreItems(fallback);
      })
      .finally(() => {
        setIsGenreLoading(false);
      });
  }, [activeGenre, animeList, trendingAll]);

  // Restore saved user region preference cleanly on mount
  useEffect(() => {
    const stored = getStoredSelectedRegion();
    if (stored && stored.toUpperCase() !== "IN") {
      setSelectedRegion(stored);
    }
  }, []);

  // Optional background sync only if initial SSR data happened to be incomplete
  useEffect(() => {
    if (initialData.trendingAll.length === 0) {
      Promise.all([
        fetchTrending("all", "day", 1),
        fetchTrending("tv", "day", 1),
        fetchPopular("tv", 1),
        fetchPopular("movie", 1),
        fetchGenres("movie"),
        fetchByGenre("anime").catch(() => ({ results: [] })),
        fetchByRegion("IN", "movie", 1).catch(() => ({ results: [] })),
        fetchByRegion("IN", "tv", 1).catch(() => ({ results: [] })),
      ])
        .then(([td, tsd, psd, tmd, _gl, ad, imd, itd]) => {
          const allItems = td.results || [];
          setTrendingAll(allItems);
          setFeaturedMedia(allItems.find((m) => m.backdropUrl && m.overview) || allItems[0] || null);
          setTrendingSeries(tsd.results || []);
          setPopularSeries(psd.results || []);
          setTrendingMovies(tmd.results || []);
          setAnimeList(ad.results || []);
          if ((imd?.results?.length ?? 0) > 0) setIndianCinemaList(imd.results.slice(0, 24));
          if ((itd?.results?.length ?? 0) > 0) setIndianSeriesList(itd.results.slice(0, 24));
        })
        .catch(() => {});
    }
  }, [initialData.trendingAll.length]);

  const handleSelectRegion = (code: string) => {
    setSelectedRegion(code);
    setStoredSelectedRegion(code);
    if (code !== "IN") {
      setSelectedSubLang("all");
    }
  };

  useEffect(() => {
    // Skip redundant network call on initial load if displaying default IN / all (already SSR'd!)
    if (isInitialRegionMount.current) {
      isInitialRegionMount.current = false;
      if (selectedRegion.toUpperCase() === "IN" && selectedSubLang === "all" && initialData.initialRegionalItems.length > 0) {
        return;
      }
    }

    let isCancelled = false;
    setIsRegionLoading(true);
    fetchByRegion(
      selectedRegion,
      "all",
      1,
      selectedRegion.toUpperCase() === "IN" && selectedSubLang !== "all"
        ? selectedSubLang
        : undefined
    )
      .then((data) => {
        if (!isCancelled) {
          let res = data.results || [];
          if (res.length === 0 && selectedRegion.toUpperCase() === "IN") {
            let fallback = [...initialData.indianCinemaList, ...initialData.indianSeriesList];
            if (selectedSubLang !== "all") {
              fallback = fallback.filter((m) =>
                m.languageAvailable?.includes(selectedSubLang) ||
                (selectedSubLang === "hi" && m.languageAvailable?.includes("hindi"))
              );
            }
            res = fallback.slice(0, 16);
          }
          setRegionalItems(res.slice(0, 16));
        }
      })
      .catch(() => {
        if (!isCancelled) {
          if (selectedRegion.toUpperCase() === "IN") {
            let fallback = [...initialData.indianCinemaList, ...initialData.indianSeriesList];
            if (selectedSubLang !== "all") {
              fallback = fallback.filter((m) =>
                m.languageAvailable?.includes(selectedSubLang) ||
                (selectedSubLang === "hi" && m.languageAvailable?.includes("hindi"))
              );
            }
            setRegionalItems(fallback.slice(0, 16));
          } else {
            setRegionalItems([]);
          }
        }
      })
      .finally(() => {
        if (!isCancelled) setIsRegionLoading(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [selectedRegion, selectedSubLang, initialData.initialRegionalItems.length, initialData.indianCinemaList, initialData.indianSeriesList]);

  return (
    <div className="space-y-10">
      {/* Cinematic Spotlight Hero */}
      {featuredMedia && (
        <HeroBanner
          media={featuredMedia}
          items={trendingAll.filter((m) => m.backdropUrl && m.overview)}
          onOpenInfo={(item) => setSelectedMedia(item)}
          externalPause={Boolean(selectedMedia)}
        />
      )}

      {/* Continue Watching Row (Active user watch progress) */}
      {continueWatching.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-black text-foreground flex items-center gap-2">
                <History className="w-5 h-5 text-indigo-400" />
                Continue Watching
              </h2>
              <p className="text-xs text-foreground-muted">
                Resume where you left off
              </p>
            </div>
            <Link
              href="/history"
              className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:text-brand-700 dark:hover:text-brand-300 transition-colors"
            >
              View All History &rarr;
            </Link>
          </div>

          <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-none">
            {continueWatching.map((item) => {
              const watchUrl = `/watch/${item.mediaType}/${item.tmdbId}${
                item.season ? `?s=${item.season}&e=${item.episode}` : ""
              }`;

              const percent =
                item.durationSeconds && item.durationSeconds > 0
                  ? Math.min(Math.round((item.progressSeconds / item.durationSeconds) * 100), 100)
                  : 50;

              const bSrc = item.backdropPath
                ? item.backdropPath.startsWith("http")
                  ? item.backdropPath
                  : `https://image.tmdb.org/t/p/w780${item.backdropPath}`
                : null;
              const pSrc = item.posterPath
                ? item.posterPath.startsWith("http")
                  ? item.posterPath
                  : `https://image.tmdb.org/t/p/w500${item.posterPath}`
                : null;

              return (
                <div
                  key={item.id}
                  className="group relative flex-none w-56 xs:w-64 sm:w-72 lg:w-80 2xl:w-96 rounded-2xl overflow-hidden bg-surface border border-surface-border hover:border-brand-500/40 transition-colors select-none shadow-md"
                >
                  <Link href={watchUrl} className="relative aspect-video w-full block bg-black">
                    <SmartImage
                      posterUrl={pSrc}
                      backdropUrl={bSrc}
                      preferBackdrop={true}
                      alt={item.title}
                      priority={true}
                      className="w-full h-full object-cover md:group-hover:scale-105 md:transition-transform md:duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />

                    <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <div className="w-10 h-10 rounded-full bg-brand-600 text-white flex items-center justify-center shadow-lg">
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      </div>
                    </div>

                    {item.mediaType === "tv" && (
                      <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-black/70 text-white border border-white/10">
                        S{item.season ?? 1}:E{item.episode ?? 1}
                      </span>
                    )}

                    <div className="absolute bottom-0 inset-x-0 h-1 bg-white/20">
                      <div className="h-full bg-brand-500" style={{ width: `${percent}%` }} />
                    </div>
                  </Link>

                  <div className="p-3">
                    <h3 className="font-bold text-xs text-foreground truncate group-hover:text-brand-600 dark:group-hover:text-brand-400">
                      <Link href={watchUrl}>{item.title}</Link>
                    </h3>
                    <p className="text-[10px] text-foreground-muted mt-0.5">
                      {formatDuration(item.progressSeconds)} watched • {percent}%
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Genre Filter Strip */}
      <div className="space-y-3 pt-1 select-none">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-lg md:text-xl font-bold tracking-tight text-foreground">
            Genres
          </h2>

          <button
            type="button"
            onClick={() => setIsGenreModalOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-surface hover:bg-surface-hover text-foreground-muted hover:text-foreground border border-surface-border vybe-tap"
          >
            <span>All genres</span>
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Horizontal Scrollable Genre Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none no-scrollbar">
          {ALL_GENRES.slice(0, 11).map((genre) => {
            const isActive = activeGenre.toLowerCase() === genre.slug.toLowerCase();
            return (
              <button
                key={genre.id}
                type="button"
                onClick={() => setActiveGenre(genre.slug)}
                className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap vybe-tap select-none border ${
                  isActive
                    ? "bg-foreground text-background border-foreground font-semibold"
                    : "bg-surface hover:bg-surface-hover text-foreground-muted hover:text-foreground border-surface-border"
                }`}
              >
                {genre.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Genre Filter Showcase */}
      {activeGenre !== "all" && (
        <div className="p-4 sm:p-5 rounded-xl bg-surface border border-surface-border space-y-2 animate-scaleUp">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg sm:text-xl font-bold text-foreground">
                {getGenreBySlug(activeGenre)?.name || activeGenre}
              </h3>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setActiveGenre("all")}
                className="text-xs font-medium text-foreground-muted hover:text-foreground transition-colors"
              >
                Clear
              </button>
              <Link
                href={`/browse?genre=${activeGenre}`}
                className="text-xs font-semibold text-foreground hover:underline"
              >
                See all
              </Link>
            </div>
          </div>

          {isGenreLoading ? (
            <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-none pt-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="flex-none w-[145px] xs:w-[160px] sm:w-[185px] md:w-[200px] aspect-poster rounded-2xl bg-surface-hover shimmer"
                />
              ))}
            </div>
          ) : activeGenreItems.length > 0 ? (
            <div className="pt-2">
              <MediaRow
                title=""
                items={activeGenreItems}
                viewAllHref={`/browse?genre=${activeGenre}`}
                onOpenInfo={(item) => setSelectedMedia(item)}
              />
            </div>
          ) : (
            <div className="py-6 text-center text-xs text-foreground-muted">
              No titles found for {activeGenre}.
            </div>
          )}
        </div>
      )}

      {/* TOP 10 Showcase */}
      {trendingAll.length > 0 && (
        <ScrollReveal>
          <TopTenShowcase
            items={trendingAll}
            title="Top 10 Today"
            onOpenInfo={(item) => setSelectedMedia(item)}
          />
        </ScrollReveal>
      )}

      {/* Regional Cinema Section (Clean editorial divider, no heavy outer bubble) */}
      <ScrollReveal>
        <div className="space-y-4 pt-4 border-t border-surface-border/70">
          <RegionTabBar
            selectedRegion={selectedRegion}
            onSelectRegion={handleSelectRegion}
            selectedSubLang={selectedSubLang}
            onSelectSubLang={setSelectedSubLang}
            title="Browse by Region"
          />

          <div className="pt-1">
            {isRegionLoading ? (
              <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-none">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="flex-none w-[145px] xs:w-[160px] sm:w-[185px] md:w-[200px] aspect-poster rounded-lg bg-surface-hover shimmer"
                  />
                ))}
              </div>
            ) : regionalItems.length > 0 ? (
              <MediaRow
                title={
                  selectedRegion.toLowerCase() === "all"
                    ? "Global Releases"
                    : `${getRegionByCode(selectedRegion)?.name || "Regional"} Picks`
                }
                items={regionalItems}
                viewAllHref={`/browse?region=${selectedRegion}`}
                onOpenInfo={(item) => setSelectedMedia(item)}
              />
            ) : (
              <div className="py-8 text-center text-xs text-foreground-muted">
                No titles found for {getRegionByCode(selectedRegion)?.name}.
              </div>
            )}
          </div>
        </div>
      </ScrollReveal>

      {/* Trending Today Row */}
      <ScrollReveal>
        <MediaRow
          title="Trending Now"
          items={trendingAll}
          viewAllHref="/browse?sort=trending"
          onOpenInfo={(item) => setSelectedMedia(item)}
        />
      </ScrollReveal>

      {/* Trending TV Series Row */}
      <ScrollReveal>
        <MediaRow
          title="Trending Series"
          items={trendingSeries}
          viewAllHref="/browse?type=tv&sort=trending"
          onOpenInfo={(item) => setSelectedMedia(item)}
        />
      </ScrollReveal>

      {/* Top Anime & Animation Section */}
      {animeList.length > 0 && (
        <ScrollReveal>
          <MediaRow
            title="Anime"
            items={animeList}
            viewAllHref="/anime"
            onOpenInfo={(item) => setSelectedMedia(item)}
          />
        </ScrollReveal>
      )}

      {/* Dedicated Indian Cinema Row */}
      <ScrollReveal>
        <MediaRow
          title="Indian Cinema"
          items={indianCinemaList}
          viewAllHref="/browse?region=IN&type=movie"
          onOpenInfo={(item) => setSelectedMedia(item)}
        />
      </ScrollReveal>

      {/* Dedicated South Indian Cinema Row */}
      {(() => {
        const southMovies = indianCinemaList
          .filter(
            (m) =>
              m.languageAvailable?.some((l) =>
                ["te", "ta", "ml", "kn", "telugu", "tamil", "malayalam", "kannada"].includes(l)
              ) ||
              ["579974", "587412", "937020", "949229", "1075794", "770906", "350312", "256040"].some((id) =>
                m.id.includes(id)
              )
          )
          .slice(0, 14);
        if (southMovies.length === 0) return null;
        return (
          <ScrollReveal>
            <MediaRow
              title="South Indian Hits"
              items={southMovies}
              viewAllHref="/browse?region=IN&subLang=te"
              onOpenInfo={(item) => setSelectedMedia(item)}
            />
          </ScrollReveal>
        );
      })()}

      {/* Dedicated Indian Web Series & OTT Hits */}
      <ScrollReveal>
        <MediaRow
          title="Indian Series"
          items={indianSeriesList}
          viewAllHref="/browse?region=IN&type=tv"
          onOpenInfo={(item) => setSelectedMedia(item)}
        />
      </ScrollReveal>

      {/* HDPlay4u Scraped Movies Row */}
      {hdplay4uMovies.length > 0 && (
        <ScrollReveal>
          <MediaRow
            title="HDPlay4u Latest & Hindi Dubbed Movies"
            subtitle="Bollywood, South Indian & Hollywood Hindi-dubbed releases"
            items={hdplay4uMovies}
            viewAllHref="/browse?type=movie&sort=hdplay4u"
            onOpenInfo={(item) => setSelectedMedia(item)}
          />
        </ScrollReveal>
      )}

      {/* HDPlay4u Scraped Web Series Row */}
      {hdplay4uSeries.length > 0 && (
        <ScrollReveal>
          <MediaRow
            title="HDPlay4u Web Series"
            subtitle="Binge-worthy OTT & Hindi series collection"
            items={hdplay4uSeries}
            viewAllHref="/browse?type=tv&sort=hdplay4u"
            onOpenInfo={(item) => setSelectedMedia(item)}
          />
        </ScrollReveal>
      )}

      {/* HDPlay4u OTT Originals (Netflix, Prime, JioHotstar, ZEE5, SonyLIV) */}
      {hdplay4uOtt.length > 0 && (
        <ScrollReveal>
          <MediaRow
            title="OTT Originals (Netflix • Prime • JioHotstar • ZEE5)"
            items={hdplay4uOtt}
            viewAllHref="/browse?sort=hdplay4u&tag=ott"
            onOpenInfo={(item) => setSelectedMedia(item)}
          />
        </ScrollReveal>
      )}

      {/* Animation, Documentaries, Reality, Kids & Family Specials */}
      {hdplay4uSpecials.length > 0 && (
        <ScrollReveal>
          <MediaRow
            title="Documentaries, Animation, Kids & Specials"
            items={hdplay4uSpecials}
            viewAllHref="/browse?sort=hdplay4u&tag=specials"
            onOpenInfo={(item) => setSelectedMedia(item)}
          />
        </ScrollReveal>
      )}

      {/* AnimeSalt Verified Hindi-Dubbed Anime Row */}
      {animeSaltHindi.length > 0 && (
        <ScrollReveal>
          <MediaRow
            title="🇮🇳 Hindi Dubbed Anime (AnimeSalt)"
            subtitle="Verified Hindi-dubbed anime series & films ready for instant playback"
            items={animeSaltHindi}
            viewAllHref="/anime"
            onOpenInfo={(item) => setSelectedMedia(item)}
          />
        </ScrollReveal>
      )}

      {/* Popular Movies Row */}
      <ScrollReveal>
        <MediaRow
          title="Popular Movies"
          items={trendingMovies}
          viewAllHref="/browse?type=movie"
          onOpenInfo={(item) => setSelectedMedia(item)}
        />
      </ScrollReveal>

      {/* Popular TV Series Row */}
      <ScrollReveal>
        <MediaRow
          title="Acclaimed Series"
          items={popularSeries}
          viewAllHref="/browse?type=tv&sort=popular"
          onOpenInfo={(item) => setSelectedMedia(item)}
        />
      </ScrollReveal>

      {/* Quick Preview Modal */}
      <MediaModal
        media={selectedMedia}
        onClose={() => setSelectedMedia(null)}
      />

      {/* Full Genres Modal Dialog */}
      {isGenreModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/85 backdrop-blur-md animate-backdropFade"
          onClick={() => setIsGenreModalOpen(false)}
        >
          <div
            className="relative w-full max-w-xl bg-surface border border-surface-border rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] animate-panelReveal"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-5 border-b border-surface-border flex items-center justify-between bg-surface-hover/30">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-5 h-5 text-brand-400" />
                <div>
                  <h3 className="font-bold text-base text-foreground">Select Genre</h3>
                  <p className="text-xs text-foreground-muted">
                    Filter by movie & TV show categories
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsGenreModalOpen(false)}
                className="w-8 h-8 rounded-full bg-surface-hover hover:bg-surface-border text-foreground-muted hover:text-foreground flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Search */}
            <div className="p-4 border-b border-surface-border/60">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-foreground-muted" />
                <input
                  type="text"
                  placeholder="Search genres (e.g. Action, Horror, Anime, Comedy)..."
                  value={genreModalSearch}
                  onChange={(e) => setGenreModalSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 rounded-xl bg-background border border-surface-border text-xs text-foreground placeholder:text-foreground-muted/60 focus:outline-none focus:border-brand-500"
                  autoFocus
                />
              </div>
            </div>

            {/* Genres List */}
            <div className="p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2">
              {ALL_GENRES.filter(
                (g) =>
                  genreModalSearch.trim() === "" ||
                  g.name.toLowerCase().includes(genreModalSearch.toLowerCase()) ||
                  g.slug.toLowerCase().includes(genreModalSearch.toLowerCase()) ||
                  g.description.toLowerCase().includes(genreModalSearch.toLowerCase())
              ).map((genre) => {
                const isSelected = activeGenre.toLowerCase() === genre.slug.toLowerCase();
                return (
                  <button
                    key={genre.id}
                    type="button"
                    onClick={() => {
                      setActiveGenre(genre.slug);
                      setIsGenreModalOpen(false);
                      setGenreModalSearch("");
                    }}
                    className={`flex items-start gap-3 p-3 rounded-2xl text-left border transition-colors ${
                      isSelected
                        ? "bg-brand-600/15 border-brand-500/50 shadow-sm"
                        : "bg-surface-hover/50 hover:bg-surface-hover border-surface-border/60 hover:border-surface-border"
                    }`}
                  >
                    <span className="text-2xl shrink-0">{genre.icon}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <span className={`text-xs font-bold ${isSelected ? "text-brand-400" : "text-foreground"}`}>
                          {genre.name}
                        </span>
                        {isSelected && (
                          <span className="text-[10px] font-bold text-brand-400 bg-brand-500/20 px-1.5 py-0.5 rounded-full">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-foreground-muted line-clamp-1 mt-0.5">
                        {genre.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
