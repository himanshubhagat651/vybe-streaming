import { NextRequest, NextResponse } from "next/server";
import { MediaItem, MediaType } from "@/lib/types";
import screenscapeIndianCatalog from "@/lib/data/screenscapeIndian.json";
import screenscapeSnapshot from "@/lib/data/screenscapeSnapshot.json";
import hdplay4uCatalog from "@/lib/data/hdplay4uCatalog.json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const GENRE_MAP: Record<number, string> = {
  28: "Action",
  12: "Adventure",
  16: "Animation",
  35: "Comedy",
  80: "Crime",
  99: "Documentary",
  18: "Drama",
  10751: "Family",
  14: "Fantasy",
  36: "History",
  27: "Horror",
  10402: "Music",
  9648: "Mystery",
  10749: "Romance",
  878: "Sci-Fi",
  53: "Thriller",
  10752: "War",
  37: "Western",
  10759: "Action & Adventure",
  10765: "Sci-Fi & Fantasy",
};

const CINEMETA_GENRE_LABEL: Record<string, string> = {
  action: "Action",
  adventure: "Adventure",
  animation: "Animation",
  anime: "Animation",
  comedy: "Comedy",
  crime: "Crime",
  documentary: "Documentary",
  drama: "Drama",
  family: "Family",
  fantasy: "Fantasy",
  horror: "Horror",
  music: "Music",
  mystery: "Mystery",
  romance: "Romance",
  "sci-fi": "Sci-Fi",
  thriller: "Thriller",
  war: "War",
};

const MOVIE_SKIPS = [0, 50, 100, 150, 200, 250, 300, 400, 500, 650, 800];
const SERIES_SKIPS = [0, 50, 100, 150, 200, 250, 300];
const ASIAN_COUNTRIES = ["japan", "south korea", "korea", "taiwan", "hong kong", "china", "thailand"];
const HOLLYWOOD_COUNTRIES = ["united states", "united kingdom", "canada", "australia", "new zealand", "ireland"];

function pickRandomSubarray<T>(arr: T[], count: number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}

function shuffleInPlace<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

interface SurpriseCandidate extends MediaItem {
  countryLabel?: string;
}

async function fetchCinemetaCatalog(
  stremType: "movie" | "series",
  skip: number,
  genreSlug: string,
  catalogName: "top" | "imdbRating" = "top"
): Promise<any[]> {
  const parts = [`https://v3-cinemeta.strem.io/catalog/${stremType}/${catalogName}`];
  const mappedGenre = CINEMETA_GENRE_LABEL[genreSlug.toLowerCase()];
  if (mappedGenre) {
    parts.push(`genre=${encodeURIComponent(mappedGenre)}`);
  }
  if (skip > 0 && !mappedGenre) {
    parts.push(`skip=${skip}`);
  }
  const url = `${parts.join("/")}.json`;

  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(2600),
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.metas) ? data.metas : [];
  } catch {
    return [];
  }
}

function mapCinemetaToItem(meta: any, stremType: "movie" | "series"): SurpriseCandidate | null {
  const tmdbId = Number(meta?.moviedb_id);
  if (!Number.isFinite(tmdbId) || tmdbId <= 0) return null;

  const rating = parseFloat(String(meta?.imdbRating || "0"));
  if (!Number.isFinite(rating) || rating <= 0) return null;

  const title = String(meta?.name || "").trim();
  const posterUrl = typeof meta?.poster === "string" && meta.poster.startsWith("http") ? meta.poster : null;
  if (!title || !posterUrl) return null;

  const releaseRaw = String(meta?.releaseInfo || "");
  const yearMatch = releaseRaw.match(/\d{4}/);
  const releaseYear = yearMatch ? yearMatch[0] : undefined;
  const overview = typeof meta?.description === "string" ? meta.description.trim() : "";

  const genres: string[] = Array.isArray(meta?.genres)
    ? meta.genres.filter((g: any) => typeof g === "string" && g.trim()).slice(0, 3)
    : [];

  const mediaType: MediaType = stremType === "series" ? "tv" : "movie";
  const directorList = Array.isArray(meta?.director) ? meta.director.filter(Boolean) : [];
  const rawCountry = typeof meta?.country === "string" ? meta.country.split(",")[0].trim() : undefined;

  return {
    id: `${mediaType}-${tmdbId}`,
    tmdbId,
    imdbId: meta?.imdb_id || meta?.id || undefined,
    type: mediaType,
    title,
    overview: overview || `Top IMDb-rated ${mediaType === "tv" ? "series" : "film"} recommended for you.`,
    posterUrl,
    backdropUrl:
      typeof meta?.background === "string" && meta.background.startsWith("http")
        ? meta.background
        : posterUrl,
    rating,
    voteCount: 5000,
    releaseYear,
    runtime: typeof meta?.runtime === "string" ? meta.runtime : undefined,
    quality: "4K",
    genres: genres.length > 0 ? genres : [mediaType === "tv" ? "TV Series" : "Cinema"],
    director: directorList.length > 0 ? directorList.slice(0, 2).join(", ") : undefined,
    cast: [],
    countryLabel: rawCountry,
  };
}

function mapSnapshotItem(raw: any, forceType?: MediaType, countryLabel?: string): SurpriseCandidate | null {
  const isTv = forceType === "tv" || raw?.type === "tv" || (!raw?.title && Boolean(raw?.name));
  const mediaType: MediaType = isTv ? "tv" : "movie";
  const tmdbId = Number(raw?.tmdbId || raw?.id?.toString().replace(/^(movie|tv|m)-/i, ""));
  if (!Number.isFinite(tmdbId) || tmdbId <= 0) return null;

  const rating = Number(raw?.rating ?? raw?.vote_average ?? 0);
  if (!Number.isFinite(rating) || rating <= 0) return null;

  const title = String(raw?.title || raw?.name || "").trim();
  const posterUrl =
    raw?.posterUrl || (raw?.poster_path ? `https://image.tmdb.org/t/p/w500${raw.poster_path}` : null);
  const backdropUrl =
    raw?.backdropUrl ||
    (raw?.backdrop_path ? `https://image.tmdb.org/t/p/w1280${raw.backdrop_path}` : posterUrl);
  if (!title || !posterUrl) return null;

  const genres: string[] = [];
  if (Array.isArray(raw?.genres)) {
    for (const g of raw.genres) {
      if (typeof g === "string" && g.trim()) genres.push(g);
      else if (g?.name) genres.push(g.name);
    }
  } else if (Array.isArray(raw?.genre_ids)) {
    for (const gid of raw.genre_ids) {
      if (GENRE_MAP[gid]) genres.push(GENRE_MAP[gid]);
    }
  }

  const releaseDate = String(raw?.release_date || raw?.first_air_date || raw?.releaseDate || "");
  const releaseYear = raw?.releaseYear || (releaseDate ? releaseDate.slice(0, 4) : undefined);

  return {
    id: `${mediaType}-${tmdbId}`,
    tmdbId,
    type: mediaType,
    title,
    overview: String(raw?.overview || ""),
    posterUrl,
    backdropUrl,
    rating,
    voteCount: Number(raw?.voteCount || raw?.vote_count || 1000),
    releaseYear,
    runtime: raw?.runtime,
    quality: "4K",
    genres: genres.length > 0 ? genres.slice(0, 3) : [mediaType === "tv" ? "TV Series" : "Cinema"],
    cast: [],
    countryLabel: countryLabel || raw?.countryLabel,
  };
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const type = (searchParams.get("type") || "all") as "all" | "movie" | "tv";
    const scope = (searchParams.get("scope") || "world") as "world" | "india" | "asian" | "hollywood";
    const genre = (searchParams.get("genre") || "all").toLowerCase();
    const minRating = Math.min(Math.max(parseFloat(searchParams.get("minRating") || "7.5") || 7.5, 6.0), 9.0);

    const candidates: SurpriseCandidate[] = [];

    // 1. Fetch Worldwide Live IMDb Catalogs from Cinemeta (if scope != india)
    if (scope !== "india") {
      const requests: Promise<any[]>[] = [];
      const includeMovies = type === "all" || type === "movie";
      const includeTv = type === "all" || type === "tv";

      if (includeMovies) {
        if (genre !== "all") {
          requests.push(fetchCinemetaCatalog("movie", 0, genre, "top"));
          requests.push(fetchCinemetaCatalog("movie", 0, genre, "imdbRating"));
        } else {
          const pickedSkips = pickRandomSubarray(MOVIE_SKIPS, 3);
          for (const skip of pickedSkips) {
            requests.push(fetchCinemetaCatalog("movie", skip, "all", "top"));
          }
          requests.push(fetchCinemetaCatalog("movie", 0, "all", "imdbRating"));
        }
      }

      if (includeTv) {
        if (genre !== "all") {
          requests.push(fetchCinemetaCatalog("series", 0, genre, "top"));
          requests.push(fetchCinemetaCatalog("series", 0, genre, "imdbRating"));
        } else {
          const pickedSkips = pickRandomSubarray(SERIES_SKIPS, 2);
          for (const skip of pickedSkips) {
            requests.push(fetchCinemetaCatalog("series", skip, "all", "top"));
          }
        }
      }

      const batches = await Promise.all(requests);
      let idx = 0;
      if (includeMovies) {
        const numMovieCalls = genre !== "all" ? 2 : 4;
        for (let i = 0; i < numMovieCalls; i++) {
          for (const m of batches[idx++] || []) {
            const item = mapCinemetaToItem(m, "movie");
            if (item) candidates.push(item);
          }
        }
      }
      if (includeTv) {
        for (; idx < batches.length; idx++) {
          for (const m of batches[idx] || []) {
            const item = mapCinemetaToItem(m, "series");
            if (item) candidates.push(item);
          }
        }
      }
    }

    // 2. Merge Local Acclaimed Regional Snapshots + HDPlay4u Catalog (India / Korea / Anime / Global)
    const indianCatalog = screenscapeIndianCatalog as { movies?: any[]; tv?: any[] };
    const hd4uCatalog = hdplay4uCatalog as { movies?: any[]; tv?: any[] };
    const snap = screenscapeSnapshot as unknown as Record<string, any[]>;

    const resolveHd4uCountry = (origin?: string): string | undefined => {
      const o = (origin || "").toLowerCase();
      if (["bollywood", "tollywood", "kollywood", "mollywood", "sandalwood", "bengali", "marathi", "punjabi"].includes(o)) {
        return "India";
      }
      if (o === "korean") return "South Korea";
      if (o === "japanese") return "Japan";
      if (o === "chinese") return "China";
      if (o === "hollywood") return "United States";
      if (o === "british") return "United Kingdom";
      return undefined;
    };

    for (const raw of [
      ...(type !== "tv" ? hd4uCatalog.movies || [] : []),
      ...(type !== "movie" ? hd4uCatalog.tv || [] : []),
    ]) {
      const cLabel = resolveHd4uCountry(raw.origin);
      const item = mapSnapshotItem(raw, raw.type, cLabel);
      if (item) candidates.push(item);
    }

    if (scope === "india" || scope === "world") {
      if (type !== "tv") {
        for (const raw of [...(indianCatalog.movies || []), ...(snap.hiMovies || []), ...(snap.teMovies || []), ...(snap.taMovies || [])]) {
          const item = mapSnapshotItem(raw, "movie", "India");
          if (item) candidates.push(item);
        }
      }
      if (type !== "movie") {
        for (const raw of [...(indianCatalog.tv || []), ...(snap.hiTv || [])]) {
          const item = mapSnapshotItem(raw, "tv", "India");
          if (item) candidates.push(item);
        }
      }
    }

    if (scope === "asian" || scope === "world" || genre === "anime") {
      if (type !== "tv") {
        for (const raw of [...(snap.animeMovies || [])]) {
          const item = mapSnapshotItem(raw, "movie", "Japan");
          if (item) {
            if (!item.genres.some((g) => g.toLowerCase() === "anime")) item.genres.unshift("Anime");
            candidates.push(item);
          }
        }
        for (const raw of [...(snap.korean || [])]) {
          const item = mapSnapshotItem(raw, undefined, "South Korea");
          if (item && item.type === "movie") candidates.push(item);
        }
      }
      if (type !== "movie") {
        for (const raw of [...(snap.animeTv || [])]) {
          const item = mapSnapshotItem(raw, "tv", "Japan");
          if (item) {
            if (!item.genres.some((g) => g.toLowerCase() === "anime")) item.genres.unshift("Anime");
            candidates.push(item);
          }
        }
        for (const raw of [...(snap.korean || [])]) {
          const item = mapSnapshotItem(raw, undefined, "South Korea");
          if (item && item.type === "tv") candidates.push(item);
        }
      }
    }

    if (scope === "world" || genre !== "all") {
      for (const raw of [
        ...(snap.trendingMovies || []),
        ...(snap.popularMovies || []),
        ...(snap.enMovies || []),
        ...(snap.marvel || []),
        ...(snap.dc || []),
        ...(snap.trendingTv || []),
        ...(snap.popularTv || []),
      ]) {
        const item = mapSnapshotItem(raw);
        if (item) candidates.push(item);
      }
    }

    // 3. Deduplicate & apply user scope + genre + IMDb rating bar filters
    const dedup = new Map<string, SurpriseCandidate>();
    for (const item of candidates) {
      const key = `${item.type}-${item.tmdbId}`;
      const existing = dedup.get(key);
      if (!existing || (item.rating > existing.rating && item.overview)) {
        dedup.set(key, item);
      }
    }

    const filterList = (ratingFloor: number) =>
      Array.from(dedup.values()).filter((item) => {
        if (type !== "all" && item.type !== type) return false;
        if (item.rating < ratingFloor) return false;

        if (genre !== "all") {
          if (genre === "anime") {
            const cCountry = (item.countryLabel || "").toLowerCase();
            const isAnimeItem =
              item.genres.some((g) => g.toLowerCase().includes("anime")) ||
              (item.genres.some((g) => g.toLowerCase().includes("animation")) &&
                (cCountry.includes("japan") || cCountry.includes("korea")));
            if (!isAnimeItem) return false;
          } else {
            const target = genre === "sci-fi" ? "sci" : genre;
            const hasGenre = item.genres.some((g) => g.toLowerCase().includes(target));
            if (!hasGenre) return false;
          }
        }

        const c = (item.countryLabel || "").toLowerCase();
        if (scope === "hollywood" && (!c || !HOLLYWOOD_COUNTRIES.some((hc) => c.includes(hc)))) {
          return false;
        }
        if (scope === "asian" && !ASIAN_COUNTRIES.some((ac) => c.includes(ac))) {
          return false;
        }
        if (scope === "india" && (!c || !c.includes("india"))) {
          return false;
        }
        return true;
      });

    let matched = filterList(minRating);
    // Softly widen to 7.0+ if a narrow filter like India + Sci-Fi + 8.0+ has < 4 titles
    if (matched.length < 4 && minRating > 7.0) {
      matched = filterList(7.0);
    }

    // 4. Tiered shuffle so elite IMDb 8.0+ picks appear frequently yet stay surprising every roll
    const elite = shuffleInPlace(matched.filter((m) => m.rating >= 8.0));
    const great = shuffleInPlace(matched.filter((m) => m.rating < 8.0));

    const blended: SurpriseCandidate[] = [];
    let e = 0;
    let g = 0;
    while (blended.length < 24 && (e < elite.length || g < great.length)) {
      if (e < elite.length) blended.push(elite[e++]);
      if (e < elite.length && Math.random() < 0.7) blended.push(elite[e++]);
      if (g < great.length) blended.push(great[g++]);
    }

    return NextResponse.json(
      {
        results: blended,
        poolCount: matched.length,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: any) {
    return NextResponse.json(
      { results: [], error: err?.message || "Failed to generate recommendations" },
      { status: 500 }
    );
  }
}
