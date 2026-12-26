import React from "react";
import { getMetadataProvider } from "@/lib/metadata";
import { getAllIndianCinema, getAllIndianSeries } from "@/lib/demoData";
import { MediaItem } from "@/lib/types";
import { HomeClient, HomeInitialData } from "@/components/home/HomeClient";

// Revalidate SSR catalog every hour for fast Edge HIT responses
export const revalidate = 3600;

function slimCardItem(item: MediaItem, keepFullOverview: boolean = false): MediaItem {
  const shortOverview =
    !keepFullOverview && item.overview && item.overview.length > 200
      ? `${item.overview.slice(0, 197)}...`
      : item.overview || "";
  return {
    id: item.id,
    tmdbId: item.tmdbId,
    type: item.type,
    title: item.title,
    posterUrl: item.posterUrl,
    backdropUrl: item.backdropUrl,
    rating: item.rating,
    voteCount: item.voteCount,
    releaseYear: item.releaseYear,
    runtime: item.runtime,
    quality: item.quality,
    genres: (item.genres || []).slice(0, 2),
    cast: [],
    overview: shortOverview,
    languageAvailable: item.languageAvailable,
  };
}

export default async function HomePage() {
  const provider = getMetadataProvider();

  const [
    trendingData,
    trendingSeriesData,
    popSeriesData,
    trendingMoviesData,
    genreList,
    animeData,
    indianMoviesData,
    indianTvData,
    indianAllData,
  ] = await Promise.all([
    provider.getTrending("all", "day", 1).catch(() => ({ results: [] })),
    provider.getTrending("tv", "day", 1).catch(() => ({ results: [] })),
    provider.getPopular("tv", 1).catch(() => ({ results: [] })),
    provider.getPopular("movie", 1).catch(() => ({ results: [] })),
    provider.getGenres("movie").catch(() => []),
    provider.getByGenre("anime", undefined, 1).catch(() => ({ results: [] })),
    provider.getByRegion ? provider.getByRegion("IN", "movie", 1).catch(() => ({ results: [] })) : Promise.resolve({ results: [] }),
    provider.getByRegion ? provider.getByRegion("IN", "tv", 1).catch(() => ({ results: [] })) : Promise.resolve({ results: [] }),
    provider.getByRegion ? provider.getByRegion("IN", "all", 1).catch(() => ({ results: [] })) : Promise.resolve({ results: [] }),
  ]);

  const allItems = trendingData.results || [];
  const featuredMedia = allItems.find((m) => m.backdropUrl && m.overview) || allItems[0] || null;

  const indianCinemaList = (
    (indianMoviesData.results?.length ?? 0) > 0
      ? indianMoviesData.results
      : getAllIndianCinema()
  )
    .slice(0, 14)
    .map((m) => slimCardItem(m));

  const indianSeriesList = (
    (indianTvData.results?.length ?? 0) > 0
      ? indianTvData.results
      : getAllIndianSeries()
  )
    .slice(0, 14)
    .map((m) => slimCardItem(m));

  const hdplay4uMovies = provider.getHdPlay4uCatalog
    ? provider.getHdPlay4uCatalog("movie", 1, 18).results.map((m) => slimCardItem(m))
    : [];
  const hdplay4uSeries = provider.getHdPlay4uCatalog
    ? provider.getHdPlay4uCatalog("tv", 1, 18).results.map((m) => slimCardItem(m))
    : [];
  const hdplay4uOtt = provider.getHdPlay4uCatalog
    ? provider.getHdPlay4uCatalog("all", 1, 18, "ott").results.map((m) => slimCardItem(m))
    : [];
  const hdplay4uSpecials = provider.getHdPlay4uCatalog
    ? provider.getHdPlay4uCatalog("all", 1, 18, "specials").results.map((m) => slimCardItem(m))
    : [];
  const animeSaltHindi = provider.getAnimeSaltCatalog
    ? provider.getAnimeSaltCatalog("all", 1, 18).results.map((m) => slimCardItem(m))
    : [];

  const initialRegionalItems = (
    (indianAllData.results?.length ?? 0) > 0
      ? indianAllData.results.slice(0, 14).map((m) => slimCardItem(m))
      : [...indianCinemaList.slice(0, 10), ...indianSeriesList.slice(0, 4)]
  );

  const listWithAnime = [...(genreList || [])];
  if (!listWithAnime.some((g) => g.slug === "anime")) {
    listWithAnime.splice(1, 0, { id: "anime", name: "Anime", slug: "anime" });
  }

  const initialData: HomeInitialData = {
    featuredMedia,
    trendingAll: allItems.slice(0, 14).map((m, i) => slimCardItem(m, i < 5)),
    trendingMovies: (trendingMoviesData.results || []).slice(0, 14).map((m) => slimCardItem(m)),
    trendingSeries: (trendingSeriesData.results || []).slice(0, 14).map((m) => slimCardItem(m)),
    popularSeries: (popSeriesData.results || []).slice(0, 14).map((m) => slimCardItem(m)),
    animeList: (animeData.results || []).slice(0, 14).map((m) => slimCardItem(m)),
    indianCinemaList,
    indianSeriesList,
    hdplay4uMovies,
    hdplay4uSeries,
    hdplay4uOtt,
    hdplay4uSpecials,
    animeSaltHindi,
    initialRegionalItems,
    genres: listWithAnime,
  };

  return <HomeClient initialData={initialData} />;
}
