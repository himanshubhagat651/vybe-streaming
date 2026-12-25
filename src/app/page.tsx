import React from "react";
import { getMetadataProvider } from "@/lib/metadata";
import { getAllIndianCinema, getAllIndianSeries } from "@/lib/demoData";
import { HomeClient, HomeInitialData } from "@/components/home/HomeClient";

// Revalidate SSR catalog every 30 minutes for instant initial HTML + fresh ScreenScape posters
export const revalidate = 1800;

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

  const indianCinemaList =
    (indianMoviesData.results?.length ?? 0) > 0
      ? indianMoviesData.results.slice(0, 24)
      : getAllIndianCinema().slice(0, 24);

  const indianSeriesList =
    (indianTvData.results?.length ?? 0) > 0
      ? indianTvData.results.slice(0, 24)
      : getAllIndianSeries().slice(0, 24);

  const initialRegionalItems =
    (indianAllData.results?.length ?? 0) > 0
      ? indianAllData.results.slice(0, 24)
      : [...indianCinemaList.slice(0, 16), ...indianSeriesList.slice(0, 8)];

  const listWithAnime = [...(genreList || [])];
  if (!listWithAnime.some((g) => g.slug === "anime")) {
    listWithAnime.splice(1, 0, { id: "anime", name: "Anime", slug: "anime" });
  }

  const initialData: HomeInitialData = {
    featuredMedia,
    trendingAll: allItems.slice(0, 24),
    trendingMovies: (trendingMoviesData.results || []).slice(0, 24),
    trendingSeries: (trendingSeriesData.results || []).slice(0, 24),
    popularSeries: (popSeriesData.results || []).slice(0, 24),
    animeList: (animeData.results || []).slice(0, 24),
    indianCinemaList,
    indianSeriesList,
    initialRegionalItems,
    genres: listWithAnime,
  };

  return <HomeClient initialData={initialData} />;
}
