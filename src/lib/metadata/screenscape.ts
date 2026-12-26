import { MetadataProvider } from "./provider";
import { MediaItem, Genre, PaginatedResult, ProviderStatus, Season } from "../types";
import { DEMO_MEDIA, DEMO_GENRES } from "../demoData";
import { getRegionByCode } from "../regions";
import screenscapeIndianCatalog from "../data/screenscapeIndian.json";
import screenscapeSnapshot from "../data/screenscapeSnapshot.json";
import hdplay4uCatalog from "../data/hdplay4uCatalog.json";
import animesaltHindiCatalog from "../data/animesaltHindiCatalog.json";

const SCREENSCAPE_BASE_API = "https://web.screenscape.fun/api";
const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p";
const CINEMETA_BASE = "https://v3-cinemeta.strem.io";

// Module-level warm caches shared across serverless requests
const imdbIdCache = new Map<string, string>();
const cinemetaMetaCache = new Map<string, { item: Partial<MediaItem>; seasons: Season[] }>();
const hd4uAvailabilityCache = new Map<string, boolean>();

const hd4uLookup = new Map<string, any>();
for (const m of (hdplay4uCatalog.movies as any[]) || []) {
  if (m?.tmdbId) hd4uLookup.set(`movie-${m.tmdbId}`, m);
}
for (const t of (hdplay4uCatalog.tv as any[]) || []) {
  if (t?.tmdbId) hd4uLookup.set(`tv-${t.tmdbId}`, t);
}

const animeSaltLookup = new Map<string, any>();
for (const m of (animesaltHindiCatalog.movies as any[]) || []) {
  if (m?.tmdbId) animeSaltLookup.set(`movie-${m.tmdbId}`, m);
}
for (const t of (animesaltHindiCatalog.tv as any[]) || []) {
  if (t?.tmdbId) animeSaltLookup.set(`tv-${t.tmdbId}`, t);
}

function buildAnimeSaltSeasons(entry: any): Season[] {
  if (!Array.isArray(entry?.animesaltSeasons)) return [];
  return entry.animesaltSeasons
    .filter((s: any) => Number(s?.episodeCount) > 0)
    .map((s: any) => {
      const sNum = Number(s.seasonNumber) || 1;
      const count = Number(s.episodeCount) || 1;
      return {
        seasonNumber: sNum,
        name: `Season ${sNum}`,
        overview: "",
        episodeCount: count,
        episodes: Array.from({ length: count }, (_, idx) => ({
          episodeNumber: idx + 1,
          title: `Episode ${idx + 1}`,
          overview: `${entry.title || "Anime"} — Hindi Dubbed (S${sNum} E${idx + 1})`,
          duration: entry.runtime || "24m",
          thumbnailUrl: entry.backdropUrl || entry.posterUrl || null,
        })),
      };
    });
}

const PRIMARY_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "en-US,en;q=0.9",
};

const MINIMAL_HEADERS: Record<string, string> = {
  Accept: "application/json",
};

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
  10770: "TV Movie",
  53: "Thriller",
  10752: "War",
  37: "Western",
  10759: "Action & Adventure",
  10765: "Sci-Fi & Fantasy",
  10768: "War & Politics",
};

const INDIAN_LANG_ALIASES: Record<string, string[]> = {
  hi: ["hi", "hindi"],
  ta: ["ta", "tamil"],
  te: ["te", "telugu"],
  ml: ["ml", "malayalam"],
  bn: ["bn", "bengali"],
  kn: ["kn", "kannada"],
  mr: ["mr", "marathi"],
  pa: ["pa", "punjabi"],
};

export class ScreenScapeProvider implements MetadataProvider {
  public readonly name = "ScreenScape";
  private cache = new Map<string, MediaItem>();

  public isConfigured(): boolean {
    return true;
  }

  public getStatus(): ProviderStatus {
    return {
      providerName: "ScreenScape",
      isConfigured: true,
      message: "Connected to live ScreenScape catalog & search API.",
    };
  }

  private async fetchScreenScapeJson(url: string, revalidateSeconds: number = 3600): Promise<any | null> {
    try {
      const res = await fetch(url, {
        headers: PRIMARY_HEADERS,
        next: { revalidate: revalidateSeconds },
        signal: AbortSignal.timeout(2800),
      });
      if (res.ok) {
        return await res.json();
      }
      // Retry once with minimal headers only if blocked/rejected (not on timeout)
      if (res.status === 403 || res.status === 429) {
        const retry = await fetch(url, {
          headers: MINIMAL_HEADERS,
          next: { revalidate: revalidateSeconds },
          signal: AbortSignal.timeout(2200),
        });
        if (retry.ok) {
          return await retry.json();
        }
      }
    } catch {
      // Timeout or network error: return null promptly so local snapshots serve immediately
    }
    return null;
  }

  private mapScreenScapeItem(raw: any, overrideType?: "movie" | "tv"): MediaItem {
    const isTv =
      overrideType === "tv" ||
      raw.type === "tv" ||
      raw.media_type === "tv" ||
      (!raw.title && Boolean(raw.name));
    const title = raw.title || raw.name || "Untitled";

    const parsedNumericId =
      Number(raw.tmdbId) ||
      (typeof raw.id === "number"
        ? raw.id
        : Number(String(raw.id || "").replace(/^(movie|tv|m)-/i, "")));
    const tmdbId = Number.isFinite(parsedNumericId) && parsedNumericId > 0 ? parsedNumericId : 0;

    const genres: string[] = [];
    if (Array.isArray(raw.genre_ids)) {
      raw.genre_ids.forEach((id: number) => {
        if (GENRE_MAP[id]) genres.push(GENRE_MAP[id]);
      });
    } else if (Array.isArray(raw.genres)) {
      raw.genres.forEach((g: any) => {
        if (typeof g === "string" && g.trim()) genres.push(g);
        else if (g?.name) genres.push(g.name);
      });
    }
    if (genres.length === 0) {
      genres.push(isTv ? "TV Series" : "Cinema");
    }

    const isAnime =
      raw.original_language === "ja" ||
      (Array.isArray(raw.origin_country) && raw.origin_country.includes("JP")) ||
      (genres.some((g) => g.toLowerCase() === "animation") &&
        (raw.original_language === "ja" ||
          (Array.isArray(raw.origin_country) && raw.origin_country.includes("JP")))) ||
      [
        "edgerunners",
        "apothecary",
        "titan",
        "slayer",
        "kaisen",
        "death note",
        "piece",
        "chainsaw",
        "solo leveling",
        "spirited away",
        "your name",
        "doraemon",
        "naruto",
      ].some((kw) => title.toLowerCase().includes(kw));

    if (isAnime && !genres.some((g) => g.toLowerCase() === "anime")) {
      genres.unshift("Anime");
    }

    const releaseDate = raw.release_date || raw.first_air_date || raw.releaseDate || "";
    const releaseYear = raw.releaseYear || (releaseDate ? releaseDate.split("-")[0] : undefined);

    const posterUrl =
      raw.posterUrl || (raw.poster_path ? `${TMDB_IMAGE_BASE}/w500${raw.poster_path}` : null);
    const backdropUrl =
      raw.backdropUrl ||
      (raw.backdrop_path ? `${TMDB_IMAGE_BASE}/w1280${raw.backdrop_path}` : null);

    const seasons: Season[] = [];
    if (Array.isArray(raw.seasons)) {
      raw.seasons.forEach((s: any) => {
        if (s.season_number > 0 || s.seasonNumber > 0) {
          seasons.push({
            seasonNumber: s.season_number ?? s.seasonNumber,
            name: s.name || `Season ${s.season_number ?? s.seasonNumber}`,
            overview: s.overview || "",
            episodeCount: s.episode_count ?? s.episodeCount ?? 10,
            episodes: Array.isArray(s.episodes) ? s.episodes : [],
          });
        }
      });
    }

    const cast = Array.isArray(raw.credits?.cast)
      ? raw.credits.cast.slice(0, 8).map((c: any) => ({
          id: c.id,
          name: c.name || "Unknown",
          character: c.character || "Actor",
          profileUrl: c.profile_path ? `${TMDB_IMAGE_BASE}/w185${c.profile_path}` : undefined,
        }))
      : Array.isArray(raw.cast)
      ? raw.cast
      : [];

    const itemType: "movie" | "tv" = isTv ? "tv" : "movie";
    const hdMatch = tmdbId > 0 ? hd4uLookup.get(`${itemType}-${tmdbId}`) : undefined;
    const animeMatch = tmdbId > 0 ? animeSaltLookup.get(`${itemType}-${tmdbId}`) : undefined;

    const mergedCast = cast.length > 0 ? cast : Array.isArray(hdMatch?.cast) ? hdMatch.cast : [];
    const baseLangs =
      Array.isArray(raw.languageAvailable) && raw.languageAvailable.length > 0
        ? raw.languageAvailable
        : Array.isArray(hdMatch?.languageAvailable)
        ? hdMatch.languageAvailable
        : undefined;
    const mergedLangs = animeMatch
      ? Array.from(new Set(["hi", ...(baseLangs || [])]))
      : baseLangs;

    const animeSeasons =
      seasons.length > 0
        ? seasons
        : animeMatch
        ? buildAnimeSaltSeasons(animeMatch)
        : undefined;

    const item: MediaItem = {
      id: `${itemType}-${tmdbId || title.toLowerCase().replace(/\W+/g, "-")}`,
      tmdbId,
      imdbId: raw.imdbId || hdMatch?.imdbId || animeMatch?.imdbId,
      type: itemType,
      title,
      tagline: raw.tagline || hdMatch?.tagline || undefined,
      overview: raw.overview || hdMatch?.overview || animeMatch?.overview || "No overview available.",
      posterUrl: posterUrl || hdMatch?.posterUrl || animeMatch?.posterUrl || null,
      backdropUrl: backdropUrl || hdMatch?.backdropUrl || animeMatch?.backdropUrl || null,
      rating: Number(raw.rating ?? raw.vote_average ?? hdMatch?.rating ?? animeMatch?.rating) || 0,
      voteCount: Number(raw.voteCount ?? raw.vote_count ?? hdMatch?.voteCount ?? animeMatch?.voteCount) || 0,
      releaseYear: releaseYear || hdMatch?.releaseYear || animeMatch?.releaseYear,
      releaseDate: releaseDate || hdMatch?.releaseDate || animeMatch?.releaseDate,
      runtime:
        raw.runtime && typeof raw.runtime === "string"
          ? raw.runtime
          : raw.runtime
          ? `${raw.runtime}m`
          : raw.episode_run_time?.[0]
          ? `${raw.episode_run_time[0]}m`
          : hdMatch?.runtime || animeMatch?.runtime,
      quality: raw.quality || hdMatch?.quality || animeMatch?.quality || "4K",
      genres: genres.length > 0 ? genres : hdMatch?.genres || animeMatch?.genres || [],
      cast: mergedCast,
      director: raw.director || hdMatch?.director || undefined,
      origin: raw.origin || hdMatch?.origin || undefined,
      platforms: Array.isArray(raw.platforms)
        ? raw.platforms
        : Array.isArray(hdMatch?.platforms)
        ? hdMatch.platforms
        : Array.isArray(animeMatch?.platforms)
        ? animeMatch.platforms
        : undefined,
      trailerKey: raw.trailerKey || hdMatch?.trailerKey || undefined,
      inHdPlay4u: Boolean(raw.inHdPlay4u || hdMatch?.inHdPlay4u),
      inAnimeSalt: Boolean(raw.inAnimeSalt || animeMatch?.inAnimeSalt),
      animesaltSlug: raw.animesaltSlug || animeMatch?.animesaltSlug,
      animesaltKind: raw.animesaltKind || animeMatch?.animesaltKind,
      animesaltLanguages: Array.isArray(raw.animesaltLanguages)
        ? raw.animesaltLanguages
        : Array.isArray(animeMatch?.animesaltLanguages)
        ? animeMatch.animesaltLanguages
        : undefined,
      seasons: animeSeasons && animeSeasons.length > 0 ? animeSeasons : undefined,
      languageAvailable: mergedLangs,
      featured: raw.featured ?? true,
    };

    if (tmdbId > 0) {
      this.cache.set(`${item.type}-${item.tmdbId}`, item);
    }
    return item;
  }

  private interleaveUnique(lists: MediaItem[][]): MediaItem[] {
    const combined: MediaItem[] = [];
    const seen = new Set<string>();
    const maxLen = Math.max(0, ...lists.map((l) => l.length));
    for (let i = 0; i < maxLen; i++) {
      for (const list of lists) {
        if (i < list.length && !seen.has(list[i].id)) {
          seen.add(list[i].id);
          combined.push(list[i]);
        }
      }
    }
    return combined;
  }

  private async checkHdPlay4uAvailable(
    imdbId: string | undefined,
    mediaType: "movie" | "tv"
  ): Promise<boolean> {
    const clean = (imdbId || "").trim().toLowerCase();
    if (!clean || !/^tt\d+$/.test(clean)) return false;
    const key = `${mediaType}-${clean}`;
    const cached = hd4uAvailabilityCache.get(key);
    if (cached !== undefined) return cached;

    try {
      const targetUrl =
        mediaType === "tv"
          ? `https://hdplay4u.net/series/${clean}/s-01/ep-01`
          : `https://hdplay4u.net/${clean}`;
      const res = await fetch(targetUrl, {
        method: "HEAD",
        signal: AbortSignal.timeout(1500),
      });
      const ok = res.ok;
      hd4uAvailabilityCache.set(key, ok);
      return ok;
    } catch {
      return false;
    }
  }

  private getLocalCatalogPool(): MediaItem[] {
    const snap = screenscapeSnapshot as any;
    const rawLists: Array<[any[], "movie" | "tv" | undefined]> = [
      [(animesaltHindiCatalog.movies as any[]) || [], "movie"],
      [(animesaltHindiCatalog.tv as any[]) || [], "tv"],
      [(hdplay4uCatalog.movies as any[]) || [], "movie"],
      [(hdplay4uCatalog.tv as any[]) || [], "tv"],
      [snap.trendingMovies || [], "movie"],
      [snap.trendingTv || [], "tv"],
      [snap.popularMovies || [], "movie"],
      [snap.popularTv || [], "tv"],
      [snap.animeTv || [], "tv"],
      [snap.animeMovies || [], "movie"],
      [snap.marvel || [], "movie"],
      [snap.korean || [], undefined],
      [snap.dc || [], undefined],
      [snap.hiMovies || [], "movie"],
      [snap.teMovies || [], "movie"],
      [snap.taMovies || [], "movie"],
      [snap.hiTv || [], "tv"],
      [snap.enMovies || [], "movie"],
      [(screenscapeIndianCatalog.movies as any[]) || [], "movie"],
      [(screenscapeIndianCatalog.tv as any[]) || [], "tv"],
    ];

    const seen = new Set<string>();
    const pool: MediaItem[] = [];
    for (const [arr, mType] of rawLists) {
      for (const r of arr) {
        const mapped = this.mapScreenScapeItem(r, mType || r.type);
        if (!seen.has(mapped.id)) {
          seen.add(mapped.id);
          pool.push(mapped);
        }
      }
    }
    for (const dm of DEMO_MEDIA) {
      const normalizedId = `${dm.type}-${dm.tmdbId}`;
      if (!seen.has(normalizedId) && !seen.has(dm.id)) {
        seen.add(normalizedId);
        pool.push(dm);
      }
    }
    return pool;
  }

  public async getTrending(
    mediaType: "all" | "movie" | "tv" = "all",
    _timeWindow: "day" | "week" = "day",
    page: number = 1
  ): Promise<PaginatedResult<MediaItem>> {
    const snap = screenscapeSnapshot as any;

    if (mediaType === "movie") {
      const data = await this.fetchScreenScapeJson(
        `${SCREENSCAPE_BASE_API}/movies/trending?page=${page}`
      );
      if (data?.results?.length > 0) {
        return {
          page: data.page || page,
          totalPages: data.total_pages || 500,
          totalResults: data.total_results || 10000,
          results: data.results.map((r: any) => this.mapScreenScapeItem(r, "movie")),
        };
      }
      const fallback = (snap.trendingMovies || []).map((r: any) =>
        this.mapScreenScapeItem(r, "movie")
      );
      return { page: 1, totalPages: 1, totalResults: fallback.length, results: fallback };
    }

    if (mediaType === "tv") {
      const data = await this.fetchScreenScapeJson(
        `${SCREENSCAPE_BASE_API}/tv/trending?page=${page}`
      );
      if (data?.results?.length > 0) {
        return {
          page: data.page || page,
          totalPages: data.total_pages || 500,
          totalResults: data.total_results || 10000,
          results: data.results.map((r: any) => this.mapScreenScapeItem(r, "tv")),
        };
      }
      const fallback = (snap.trendingTv || []).map((r: any) =>
        this.mapScreenScapeItem(r, "tv")
      );
      return { page: 1, totalPages: 1, totalResults: fallback.length, results: fallback };
    }

    const [moviesData, tvData] = await Promise.all([
      this.fetchScreenScapeJson(`${SCREENSCAPE_BASE_API}/movies/trending?page=${page}`),
      this.fetchScreenScapeJson(`${SCREENSCAPE_BASE_API}/tv/trending?page=${page}`),
    ]);

    const movies: MediaItem[] = (moviesData?.results?.length
      ? moviesData.results
      : snap.trendingMovies || []
    ).map((r: any) => this.mapScreenScapeItem(r, "movie"));

    const tvShows: MediaItem[] = (tvData?.results?.length
      ? tvData.results
      : snap.trendingTv || []
    ).map((r: any) => this.mapScreenScapeItem(r, "tv"));

    const combined = this.interleaveUnique([movies, tvShows]);

    if (combined.length === 0) {
      return { page: 1, totalPages: 1, totalResults: DEMO_MEDIA.length, results: DEMO_MEDIA };
    }

    return {
      page,
      totalPages: Math.max(moviesData?.total_pages || 1, tvData?.total_pages || 1),
      totalResults:
        (moviesData?.total_results || movies.length) + (tvData?.total_results || tvShows.length),
      results: combined,
    };
  }

  public async getPopular(
    mediaType: "movie" | "tv",
    page: number = 1
  ): Promise<PaginatedResult<MediaItem>> {
    const snap = screenscapeSnapshot as any;

    if (mediaType === "movie") {
      let data = await this.fetchScreenScapeJson(
        `${SCREENSCAPE_BASE_API}/movies/popular?page=${page}`
      );
      if (!data?.results?.length) {
        data = await this.fetchScreenScapeJson(
          `${SCREENSCAPE_BASE_API}/movies/now-playing?page=${page}`
        );
      }
      if (data?.results?.length > 0) {
        return {
          page: data.page || page,
          totalPages: data.total_pages || 1001,
          totalResults: data.total_results || 20000,
          results: data.results.map((r: any) => this.mapScreenScapeItem(r, "movie")),
        };
      }
      const fallback = (snap.popularMovies || []).map((r: any) =>
        this.mapScreenScapeItem(r, "movie")
      );
      return { page: 1, totalPages: 1, totalResults: fallback.length, results: fallback };
    }

    let data = await this.fetchScreenScapeJson(`${SCREENSCAPE_BASE_API}/tv/popular?page=${page}`);
    if (!data?.results?.length) {
      data = await this.fetchScreenScapeJson(`${SCREENSCAPE_BASE_API}/tv/trending?page=${page}`);
    }
    if (data?.results?.length > 0) {
      return {
        page: data.page || page,
        totalPages: data.total_pages || 1001,
        totalResults: data.total_results || 20000,
        results: data.results.map((r: any) => this.mapScreenScapeItem(r, "tv")),
      };
    }
    const fallback = (snap.popularTv || []).map((r: any) => this.mapScreenScapeItem(r, "tv"));
    return { page: 1, totalPages: 1, totalResults: fallback.length, results: fallback };
  }

  private async searchCinemetaFallback(
    query: string,
    mediaType: "all" | "movie" | "tv"
  ): Promise<MediaItem[]> {
    try {
      const cleanQ = query.replace(/[:\-]/g, " ").trim();
      const targets: Array<{ cType: "movie" | "series"; mType: "movie" | "tv" }> =
        mediaType === "movie"
          ? [{ cType: "movie", mType: "movie" }]
          : mediaType === "tv"
          ? [{ cType: "series", mType: "tv" }]
          : [
              { cType: "movie", mType: "movie" },
              { cType: "series", mType: "tv" },
            ];

      const rawBatches = await Promise.all(
        targets.map(async ({ cType, mType }) => {
          try {
            const res = await fetch(
              `https://v3-cinemeta.strem.io/catalog/${cType}/top/search=${encodeURIComponent(
                cleanQ
              )}.json`,
              { signal: AbortSignal.timeout(4500) }
            );
            if (!res.ok) return [];
            const d = await res.json();
            return (d?.metas || []).slice(0, 6).map((m: any) => ({ ...m, _mType: mType, _cType: cType }));
          } catch {
            return [];
          }
        })
      );

      const metas = rawBatches.flat().slice(0, 10);
      if (metas.length === 0) return [];

      // Resolve moviedb_id (TMDB ID) for each match in parallel
      const resolved = await Promise.all(
        metas.map(async (m: any): Promise<MediaItem | null> => {
          const imdbId = m.imdb_id || m.id;
          if (!imdbId || !String(imdbId).startsWith("tt")) return null;
          let tmdbId = 0;
          let overview = m.description || "Streaming available via VYBE.";
          let genres: string[] = Array.isArray(m.genre) && m.genre.length > 0 ? m.genre : [m._mType === "tv" ? "TV Series" : "Cinema"];
          let poster = m.poster || null;
          let backdrop = m.background || m.poster || null;
          let rating = parseFloat(m.imdbRating) || 0;

          try {
            const metaRes = await fetch(
              `https://v3-cinemeta.strem.io/meta/${m._cType}/${imdbId}.json`,
              { signal: AbortSignal.timeout(3500) }
            );
            if (metaRes.ok) {
              const md = await metaRes.json();
              const info = md?.meta;
              if (info?.moviedb_id) tmdbId = Number(info.moviedb_id);
              if (info?.description) overview = info.description;
              if (Array.isArray(info?.genre) && info.genre.length > 0) genres = info.genre;
              if (info?.poster) poster = info.poster;
              if (info?.background) backdrop = info.background;
              if (info?.imdbRating) rating = parseFloat(info.imdbRating) || rating;
            }
          } catch {}

          if (!tmdbId) return null;

          return {
            id: `${m._mType}-${tmdbId}`,
            tmdbId,
            imdbId,
            type: m._mType,
            title: m.name || "Untitled",
            overview,
            posterUrl: poster,
            backdropUrl: backdrop,
            rating,
            voteCount: 100,
            releaseYear: m.releaseInfo ? String(m.releaseInfo).slice(0, 4) : undefined,
            quality: "4K",
            genres,
            cast: [],
            featured: false,
          };
        })
      );

      return resolved.filter((x): x is MediaItem => x !== null);
    } catch {
      return [];
    }
  }

  public async search(
    query: string,
    mediaType: "all" | "movie" | "tv" = "all",
    page: number = 1
  ): Promise<PaginatedResult<MediaItem>> {
    if (!query.trim()) {
      return { page: 1, totalPages: 0, totalResults: 0, results: [] };
    }

    const data = await this.fetchScreenScapeJson(
      `${SCREENSCAPE_BASE_API}/search?q=${encodeURIComponent(query.trim())}&page=${page}`,
      600
    );

    if (data?.results?.length > 0) {
      let results: MediaItem[] = data.results.map((r: any) => this.mapScreenScapeItem(r));
      if (mediaType !== "all") {
        results = results.filter((r) => r.type === mediaType);
      }
      return {
        page: data.page || page,
        totalPages: data.total_pages || 1,
        totalResults: data.total_results || results.length,
        results,
      };
    }

    // Score-ranked local search across ScreenScape snapshot + Indian catalog + DEMO_MEDIA
    const norm = (s: string) =>
      s
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
    const normTitleAlt = (s: string) => norm(s).replace(/aa+/g, "a");

    const q = norm(query.trim());
    const qAlt = normTitleAlt(query.trim());
    const pool = this.getLocalCatalogPool();

    const scored = pool
      .map((m) => {
        if (mediaType !== "all" && m.type !== mediaType) return null;
        const t = norm(m.title);
        const tAlt = normTitleAlt(m.title);
        let score = 0;

        if (t === q || tAlt === qAlt) score = 100;
        else if (t.startsWith(q) || tAlt.startsWith(qAlt)) score = 80;
        else if (t.includes(q) || tAlt.includes(qAlt)) score = 60;
        else if (m.genres.some((g) => norm(g) === q)) score = 40;
        else if (m.overview && norm(m.overview).includes(q)) score = 15;

        return score > 0 ? { item: m, score } : null;
      })
      .filter((x): x is { item: MediaItem; score: number } => x !== null)
      .sort((a, b) => b.score - a.score || (b.item.rating || 0) - (a.item.rating || 0));

    let matched = scored.map((s) => s.item);

    // If local snapshot had few/no title matches and live ScreenScape failed, query live Cinemeta
    if (page === 1 && scored.filter((s) => s.score >= 60).length < 3) {
      const cinemetaResults = await this.searchCinemetaFallback(query.trim(), mediaType);
      if (cinemetaResults.length > 0) {
        matched = this.interleaveUnique([matched, cinemetaResults]);
      }
    }

    const pageSize = 20;
    const start = (page - 1) * pageSize;
    return {
      page,
      totalPages: Math.max(1, Math.ceil(matched.length / pageSize)),
      totalResults: matched.length,
      results: matched.slice(start, start + pageSize),
    };
  }

  public async getByGenre(
    genreId: string | number,
    mediaType?: "movie" | "tv",
    page: number = 1
  ): Promise<PaginatedResult<MediaItem>> {
    const snap = screenscapeSnapshot as any;
    const targetGenre =
      typeof genreId === "string" ? genreId.toLowerCase() : GENRE_MAP[Number(genreId)]?.toLowerCase();

    const ensureAnimeTag = (item: MediaItem) => {
      if (!item.genres.some((g) => g.toLowerCase() === "anime")) {
        item.genres.unshift("Anime");
      }
      return item;
    };

    if (targetGenre === "anime") {
      if (mediaType === "tv") {
        const data = await this.fetchScreenScapeJson(`${SCREENSCAPE_BASE_API}/lists/1?page=${page}`);
        const raw = data?.results?.length ? data.results : snap.animeTv || [];
        return {
          page: data?.page || page,
          totalPages: data?.total_pages || 275,
          totalResults: data?.total_results || raw.length,
          results: raw.map((r: any) => ensureAnimeTag(this.mapScreenScapeItem(r, "tv"))),
        };
      }
      if (mediaType === "movie") {
        const data = await this.fetchScreenScapeJson(
          `${SCREENSCAPE_BASE_API}/languages/discover?lang=ja&type=movie&page=${page}`
        );
        const raw = data?.results?.length ? data.results : snap.animeMovies || [];
        return {
          page: data?.page || page,
          totalPages: data?.total_pages || 73,
          totalResults: data?.total_results || raw.length,
          results: raw.map((r: any) => ensureAnimeTag(this.mapScreenScapeItem(r, "movie"))),
        };
      }

      const [tvData, movieData] = await Promise.all([
        this.fetchScreenScapeJson(`${SCREENSCAPE_BASE_API}/lists/1?page=${page}`),
        this.fetchScreenScapeJson(
          `${SCREENSCAPE_BASE_API}/languages/discover?lang=ja&type=movie&page=${page}`
        ),
      ]);

      const tvResults = (tvData?.results?.length ? tvData.results : snap.animeTv || []).map((r: any) =>
        ensureAnimeTag(this.mapScreenScapeItem(r, "tv"))
      );
      const movieResults = (
        movieData?.results?.length ? movieData.results : snap.animeMovies || []
      ).map((r: any) => ensureAnimeTag(this.mapScreenScapeItem(r, "movie")));

      const combined = this.interleaveUnique([tvResults, movieResults]);
      return {
        page,
        totalPages: Math.max(tvData?.total_pages || 1, movieData?.total_pages || 1),
        totalResults: (tvData?.total_results || tvResults.length) + (movieData?.total_results || movieResults.length),
        results: combined,
      };
    }

    if (targetGenre === "korean" || targetGenre === "k-drama") {
      const data = await this.fetchScreenScapeJson(`${SCREENSCAPE_BASE_API}/lists/3?page=${page}`);
      const raw = data?.results?.length ? data.results : snap.korean || [];
      return {
        page: data?.page || page,
        totalPages: data?.total_pages || 558,
        totalResults: data?.total_results || raw.length,
        results: raw.map((r: any) => this.mapScreenScapeItem(r, mediaType || (r.name ? "tv" : "movie"))),
      };
    }

    if (targetGenre === "marvel") {
      const data = await this.fetchScreenScapeJson(`${SCREENSCAPE_BASE_API}/lists/2?page=${page}`);
      const raw = data?.results?.length ? data.results : snap.marvel || [];
      return {
        page: data?.page || page,
        totalPages: data?.total_pages || 4,
        totalResults: data?.total_results || raw.length,
        results: raw.map((r: any) => this.mapScreenScapeItem(r, "movie")),
      };
    }

    if (targetGenre === "dc") {
      const data = await this.fetchScreenScapeJson(`${SCREENSCAPE_BASE_API}/lists/4?page=${page}`);
      const raw = data?.results?.length ? data.results : snap.dc || [];
      return {
        page: data?.page || page,
        totalPages: data?.total_pages || 62,
        totalResults: data?.total_results || raw.length,
        results: raw.map((r: any) => this.mapScreenScapeItem(r, mediaType || (r.name ? "tv" : "movie"))),
      };
    }

    const popularData = await this.getPopular(mediaType || "movie", page);
    if (!targetGenre || targetGenre === "all") return popularData;

    const filterFn = (m: MediaItem) =>
      m.genres.some((g) => g.toLowerCase().includes(targetGenre) || targetGenre.includes(g.toLowerCase()));

    let filtered = popularData.results.filter(filterFn);
    if (filtered.length < 8) {
      const localMatches = this.getLocalCatalogPool().filter(
        (m) => (!mediaType || m.type === mediaType) && filterFn(m)
      );
      filtered = this.interleaveUnique([filtered, localMatches]);
    }

    return {
      page,
      totalPages: popularData.totalPages || 50,
      totalResults: filtered.length > 0 ? filtered.length : popularData.totalResults,
      results: filtered.length > 0 ? filtered : popularData.results,
    };
  }

  private inferAnimeTag(title: string, genres: string[], raw?: any): string[] {
    const out = [...genres];
    const isAnime =
      raw?.original_language === "ja" ||
      (Array.isArray(raw?.origin_country) && raw.origin_country.includes("JP")) ||
      [
        "edgerunners",
        "apothecary",
        "titan",
        "slayer",
        "kaisen",
        "death note",
        "piece",
        "naruto",
        "solo leveling",
        "chainsaw",
        "spirited away",
        "your name",
        "doraemon",
        "bleach",
        "dragon ball",
        "hunter x hunter",
      ].some((kw) => title.toLowerCase().includes(kw));

    if (isAnime && !out.some((g) => g.toLowerCase() === "anime")) {
      out.unshift("Anime");
    }
    return out;
  }

  private async resolveImdbId(
    tmdbId: number,
    mediaType: "movie" | "tv",
    titleHint?: string
  ): Promise<string | null> {
    if (!Number.isFinite(tmdbId) || tmdbId <= 0) return null;
    const cacheKey = `${mediaType}-${tmdbId}`;
    const cached = imdbIdCache.get(cacheKey);
    if (cached) return cached;

    // 1. Check local catalog + DEMO_MEDIA synchronously (0ms)
    const local = [...this.getLocalCatalogPool(), ...DEMO_MEDIA].find(
      (m) => m.tmdbId === tmdbId && m.type === mediaType && m.imdbId
    );
    if (local?.imdbId) {
      imdbIdCache.set(cacheKey, local.imdbId);
      return local.imdbId;
    }

    // 2. Query Wikidata SPARQL (P4983 for TV / P4947 for Movie -> P345 IMDb ID) and ARM (for anime/TV)
    const wdProp = mediaType === "tv" ? "P4983" : "P4947";
    const wdUrl = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(
      `SELECT ?imdb WHERE { ?item wdt:${wdProp} "${tmdbId}" . ?item wdt:P345 ?imdb . } LIMIT 1`
    )}`;

    const lookups: Array<Promise<string | null>> = [
      fetch(wdUrl, {
        headers: { "User-Agent": "VybeStream/1.0", Accept: "application/sparql-results+json" },
        signal: AbortSignal.timeout(3500),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          const val = d?.results?.bindings?.[0]?.imdb?.value;
          return typeof val === "string" && val.startsWith("tt") ? val : null;
        })
        .catch(() => null),
    ];

    if (mediaType === "tv") {
      lookups.push(
        fetch(`https://arm.haglund.dev/api/v2/themoviedb?id=${tmdbId}`, {
          signal: AbortSignal.timeout(3500),
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((arr) => {
            const first = Array.isArray(arr) ? arr[0] : arr;
            return typeof first?.imdb === "string" && first.imdb.startsWith("tt") ? first.imdb : null;
          })
          .catch(() => null)
      );
    }

    const settled = await Promise.all(lookups);
    const resolved = settled.find((id): id is string => Boolean(id));
    if (resolved) {
      imdbIdCache.set(cacheKey, resolved);
      return resolved;
    }

    // 3. Last resort when we know title: match moviedb_id through Cinemeta search
    if (titleHint) {
      const matches = await this.searchCinemetaFallback(titleHint, mediaType);
      const exact = matches.find((m) => m.tmdbId === tmdbId && m.imdbId);
      if (exact?.imdbId) {
        imdbIdCache.set(cacheKey, exact.imdbId);
        return exact.imdbId;
      }
    }

    return null;
  }

  private async fetchCinemetaMeta(
    imdbId: string,
    mediaType: "movie" | "tv"
  ): Promise<{ item: Partial<MediaItem>; seasons: Season[] } | null> {
    const cacheKey = `${mediaType}-${imdbId}`;
    const cached = cinemetaMetaCache.get(cacheKey);
    if (cached) return cached;

    try {
      const cType = mediaType === "tv" ? "series" : "movie";
      const res = await fetch(`${CINEMETA_BASE}/meta/${cType}/${encodeURIComponent(imdbId)}.json`, {
        next: { revalidate: 3600 },
        signal: AbortSignal.timeout(4500),
      });
      if (!res.ok) return null;
      const data = await res.json();
      const info = data?.meta;
      if (!info) return null;

      const defaultDuration = info.runtime
        ? String(info.runtime).replace(/\s*min.*/i, "m")
        : mediaType === "tv"
        ? "45m"
        : undefined;
      const seriesTitle = info.name || "Untitled";
      const fallbackThumb = info.background || info.poster || null;

      const seasonBuckets = new Map<number, Map<number, any>>();
      if (mediaType === "tv" && Array.isArray(info.videos)) {
        for (const v of info.videos) {
          const sNum = Number(v.season);
          const epNum = Number(v.episode ?? v.number);
          if (!Number.isFinite(sNum) || sNum <= 0 || !Number.isFinite(epNum) || epNum <= 0) {
            continue;
          }
          let epMap = seasonBuckets.get(sNum);
          if (!epMap) {
            epMap = new Map();
            seasonBuckets.set(sNum, epMap);
          }
          if (!epMap.has(epNum)) {
            epMap.set(epNum, {
              episodeNumber: epNum,
              title: v.name || `Episode ${epNum}`,
              overview:
                v.overview ||
                v.description ||
                `${seriesTitle} — Season ${sNum}, Episode ${epNum}`,
              duration: defaultDuration || "45m",
              thumbnailUrl: v.thumbnail || fallbackThumb,
              airDate: v.firstAired || v.released || undefined,
            });
          }
        }
      }

      const seasons: Season[] = Array.from(seasonBuckets.entries())
        .sort(([a], [b]) => a - b)
        .map(([seasonNumber, epMap]) => {
          const episodes = Array.from(epMap.values()).sort(
            (a, b) => a.episodeNumber - b.episodeNumber
          );
          return {
            seasonNumber,
            name: `Season ${seasonNumber}`,
            overview: "",
            episodeCount: episodes.length,
            episodes,
          };
        });

      const rawGenres: string[] =
        Array.isArray(info.genres) && info.genres.length > 0
          ? info.genres
          : Array.isArray(info.genre) && info.genre.length > 0
          ? info.genre
          : [mediaType === "tv" ? "TV Series" : "Cinema"];

      const cast = Array.isArray(info.cast)
        ? info.cast.slice(0, 8).map((name: string, idx: number) => ({
            id: `cm-cast-${idx}`,
            name,
            character: "Cast",
          }))
        : [];

      const result = {
        item: {
          tmdbId: Number(info.moviedb_id) || undefined,
          imdbId,
          type: mediaType,
          title: seriesTitle,
          overview: info.description || undefined,
          posterUrl: info.poster || null,
          backdropUrl: info.background || info.poster || null,
          rating: parseFloat(info.imdbRating) || 0,
          releaseYear: info.releaseInfo ? String(info.releaseInfo).slice(0, 4) : undefined,
          runtime:
            mediaType === "tv" && seasons.length > 0
              ? `${seasons.length} Season${seasons.length > 1 ? "s" : ""}`
              : defaultDuration,
          genres: this.inferAnimeTag(seriesTitle, rawGenres),
          cast,
        },
        seasons,
      };

      cinemetaMetaCache.set(cacheKey, result);
      return result;
    } catch {
      return null;
    }
  }

  public async getDetails(
    id: string | number,
    mediaType: "movie" | "tv"
  ): Promise<MediaItem | null> {
    const cacheKey = `${mediaType}-${id}`;
    const cached = this.cache.get(cacheKey);
    if (
      cached &&
      (mediaType !== "tv" ||
        (cached.seasons &&
          cached.seasons.length > 0 &&
          cached.seasons.some((s) => s.episodes.length > 0)))
    ) {
      return cached;
    }

    const numericId = Number(id);
    const localMatch = this.getLocalCatalogPool().find(
      (m) => (m.tmdbId === numericId || m.id === `${mediaType}-${id}`) && m.type === mediaType
    );
    const demo = DEMO_MEDIA.find(
      (m) => String(m.tmdbId) === String(id) && m.type === mediaType
    );

    if (mediaType === "tv") {
      if (Number.isFinite(numericId) && numericId >= 99000000 && localMatch) {
        this.cache.set(cacheKey, localMatch);
        return localMatch;
      }

      const raw = await this.fetchScreenScapeJson(`${SCREENSCAPE_BASE_API}/tv/${id}`);
      let baseItem: MediaItem | null =
        raw && (raw.name || raw.title)
          ? this.mapScreenScapeItem(raw, "tv")
          : localMatch || demo || null;

      // Always resolve live multi-season & episode metadata when ScreenScape details are unavailable
      // or when baseItem came from a local snapshot / single-season stub without episode listings.
      const needsSeasonEnrichment =
        !raw ||
        !baseItem?.seasons?.length ||
        (baseItem.seasons.length === 1 && baseItem.seasons[0].episodes.length <= 5);

      if (needsSeasonEnrichment && Number.isFinite(numericId) && numericId > 0) {
        const imdbId =
          baseItem?.imdbId ||
          (await this.resolveImdbId(numericId, "tv", baseItem?.title));

        if (imdbId) {
          const cm = await this.fetchCinemetaMeta(imdbId, "tv");
          if (cm) {
            if (baseItem) {
              const mergedSeasons =
                raw &&
                baseItem.seasons &&
                cm.seasons.length > 0 &&
                baseItem.seasons.length === cm.seasons.length
                  ? baseItem.seasons.map((s) => {
                      const cmSeason = cm.seasons.find(
                        (cs) => cs.seasonNumber === s.seasonNumber
                      );
                      return cmSeason
                        ? {
                            ...s,
                            episodes:
                              cmSeason.episodes.length > 0 ? cmSeason.episodes : s.episodes,
                            episodeCount:
                              cmSeason.episodes.length || s.episodeCount,
                          }
                        : s;
                    })
                  : cm.seasons.length > 0
                  ? cm.seasons
                  : baseItem.seasons;

              baseItem = {
                ...baseItem,
                imdbId,
                overview: baseItem.overview || cm.item.overview,
                posterUrl: baseItem.posterUrl || cm.item.posterUrl || null,
                backdropUrl: baseItem.backdropUrl || cm.item.backdropUrl || null,
                cast: baseItem.cast?.length ? baseItem.cast : cm.item.cast || [],
                genres:
                  baseItem.genres?.length &&
                  baseItem.genres[0] !== "TV Series"
                    ? baseItem.genres
                    : cm.item.genres || baseItem.genres,
                seasons: mergedSeasons,
                runtime:
                  mergedSeasons && mergedSeasons.length > 1
                    ? `${mergedSeasons.length} Seasons`
                    : baseItem.runtime || cm.item.runtime,
              };
            } else {
              baseItem = {
                id: `tv-${numericId}`,
                tmdbId: numericId,
                imdbId,
                type: "tv",
                title: cm.item.title || `TV Series #${id}`,
                overview: cm.item.overview || "Streaming playback provided via ScreenScape player.",
                posterUrl: cm.item.posterUrl || null,
                backdropUrl: cm.item.backdropUrl || null,
                rating: cm.item.rating || 8.0,
                voteCount: 1000,
                releaseYear: cm.item.releaseYear,
                runtime: cm.item.runtime,
                quality: "4K",
                genres: cm.item.genres || ["TV Series"],
                cast: cm.item.cast || [],
                seasons: cm.seasons.length > 0 ? cm.seasons : undefined,
                featured: false,
              };
            }
          }
        }
      }

      if (baseItem) {
        if (localMatch) {
          baseItem = {
            ...baseItem,
            imdbId: baseItem.imdbId || localMatch.imdbId,
            cast: baseItem.cast?.length ? baseItem.cast : localMatch.cast || [],
            director: baseItem.director || localMatch.director,
            origin: baseItem.origin || localMatch.origin,
            platforms: baseItem.platforms?.length ? baseItem.platforms : localMatch.platforms,
            trailerKey: baseItem.trailerKey || localMatch.trailerKey,
            inHdPlay4u: Boolean(baseItem.inHdPlay4u || localMatch.inHdPlay4u),
            inAnimeSalt: Boolean(baseItem.inAnimeSalt || localMatch.inAnimeSalt),
            animesaltSlug: baseItem.animesaltSlug || localMatch.animesaltSlug,
            animesaltKind: baseItem.animesaltKind || localMatch.animesaltKind,
            animesaltLanguages:
              baseItem.animesaltLanguages?.length
                ? baseItem.animesaltLanguages
                : localMatch.animesaltLanguages,
            seasons:
              baseItem.seasons?.length
                ? baseItem.seasons
                : localMatch.seasons,
            languageAvailable:
              baseItem.languageAvailable?.length
                ? baseItem.languageAvailable
                : localMatch.languageAvailable,
          };
        }
        if (!baseItem.inHdPlay4u) {
          const checkImdb =
            baseItem.imdbId ||
            (Number.isFinite(numericId) && numericId > 0
              ? await this.resolveImdbId(numericId, "tv", baseItem.title)
              : null);
          if (checkImdb) {
            baseItem.imdbId = checkImdb;
            baseItem.inHdPlay4u = await this.checkHdPlay4uAvailable(checkImdb, "tv");
          }
        }
        if (numericId > 0) this.cache.set(cacheKey, baseItem);
        return baseItem;
      }

      return {
        id: `tv-${id}`,
        tmdbId: numericId,
        type: "tv",
        title: `TV Series #${id}`,
        overview: "Streaming playback provided via ScreenScape player.",
        rating: 8.0,
        voteCount: 100,
        quality: "4K",
        genres: ["TV Series"],
        cast: [],
        featured: false,
      };
    }

    // Movie details lookup (enrich any live or snapshot hit with HDPlay4u availability)
    const enrichMovieHd4u = async (movieItem: MediaItem): Promise<MediaItem> => {
      if (Number.isFinite(numericId) && numericId >= 99000000) {
        this.cache.set(cacheKey, movieItem);
        return movieItem;
      }
      if (movieItem.inHdPlay4u && movieItem.imdbId) {
        if (numericId > 0) this.cache.set(cacheKey, movieItem);
        return movieItem;
      }
      const imdbId =
        movieItem.imdbId ||
        (Number.isFinite(numericId) && numericId > 0
          ? await this.resolveImdbId(numericId, "movie", movieItem.title)
          : null);
      if (imdbId) {
        movieItem = {
          ...movieItem,
          imdbId,
          inHdPlay4u:
            movieItem.inHdPlay4u || (await this.checkHdPlay4uAvailable(imdbId, "movie")),
        };
      }
      if (numericId > 0) this.cache.set(cacheKey, movieItem);
      return movieItem;
    };

    if (localMatch) return enrichMovieHd4u(localMatch);
    if (demo) return enrichMovieHd4u(demo);

    const [trendData, popData, nowData] = await Promise.all([
      this.fetchScreenScapeJson(`${SCREENSCAPE_BASE_API}/movies/trending`),
      this.fetchScreenScapeJson(`${SCREENSCAPE_BASE_API}/movies/popular`),
      this.fetchScreenScapeJson(`${SCREENSCAPE_BASE_API}/movies/now-playing`),
    ]);
    for (const ds of [trendData, popData, nowData]) {
      const found = (ds?.results || []).find((r: any) => String(r.id) === String(id));
      if (found) return enrichMovieHd4u(this.mapScreenScapeItem(found, "movie"));
    }

    if (Number.isFinite(numericId) && numericId > 0) {
      const imdbId = await this.resolveImdbId(numericId, "movie");
      if (imdbId) {
        const cm = await this.fetchCinemetaMeta(imdbId, "movie");
        if (cm) {
          const item: MediaItem = {
            id: `movie-${numericId}`,
            tmdbId: numericId,
            imdbId,
            type: "movie",
            title: cm.item.title || `Movie #${id}`,
            overview: cm.item.overview || "Streaming playback provided via ScreenScape player.",
            posterUrl: cm.item.posterUrl || null,
            backdropUrl: cm.item.backdropUrl || null,
            rating: cm.item.rating || 8.0,
            voteCount: 1000,
            releaseYear: cm.item.releaseYear,
            runtime: cm.item.runtime,
            quality: "4K",
            genres: cm.item.genres || ["Cinema"],
            cast: cm.item.cast || [],
            inHdPlay4u: await this.checkHdPlay4uAvailable(imdbId, "movie"),
            featured: false,
          };
          this.cache.set(cacheKey, item);
          return item;
        }
      }
    }

    return {
      id: `movie-${id}`,
      tmdbId: numericId,
      type: "movie",
      title: `Movie #${id}`,
      overview: "Streaming playback provided via ScreenScape player.",
      rating: 8.0,
      voteCount: 100,
      quality: "4K",
      genres: ["Cinema"],
      cast: [],
      featured: false,
    };
  }

  public async getSeasonEpisodes(
    tvId: string | number,
    seasonNumber: number
  ): Promise<Season> {
    const numericIdEarly = Number(tvId);
    const animeEntryEarly = Number.isFinite(numericIdEarly)
      ? animeSaltLookup.get(`tv-${numericIdEarly}`)
      : undefined;
    if (numericIdEarly >= 99000000 && animeEntryEarly) {
      const matched = buildAnimeSaltSeasons(animeEntryEarly).find(
        (s) => s.seasonNumber === seasonNumber
      );
      if (matched) return matched;
    }

    const sData = await this.fetchScreenScapeJson(
      `${SCREENSCAPE_BASE_API}/tv/${tvId}/season/${seasonNumber}`
    );

    if (Array.isArray(sData?.episodes) && sData.episodes.length > 0) {
      const episodes = sData.episodes.map((ep: any) => ({
        episodeNumber: ep.episode_number,
        title: ep.name || `Episode ${ep.episode_number}`,
        overview: ep.overview || `Season ${seasonNumber}, Episode ${ep.episode_number}`,
        duration: ep.runtime ? `${ep.runtime}m` : "45m",
        thumbnailUrl: ep.still_path ? `${TMDB_IMAGE_BASE}/w780${ep.still_path}` : null,
        airDate: ep.air_date,
      }));

      return {
        seasonNumber,
        name: sData.name || `Season ${seasonNumber}`,
        overview: sData.overview || "",
        episodeCount: episodes.length,
        episodes,
      };
    }

    // Fallback 1: Live Cinemeta series episodes via IMDb ID resolution
    const numericId = Number(tvId);
    const local = [...this.getLocalCatalogPool(), ...DEMO_MEDIA].find(
      (m) => (m.tmdbId === numericId || m.id === `tv-${tvId}`) && m.type === "tv"
    );
    const imdbId =
      local?.imdbId ||
      (Number.isFinite(numericId) && numericId > 0
        ? await this.resolveImdbId(numericId, "tv", local?.title)
        : null);

    if (imdbId) {
      const cm = await this.fetchCinemetaMeta(imdbId, "tv");
      const matchedSeason = cm?.seasons.find((s) => s.seasonNumber === seasonNumber);
      if (matchedSeason && matchedSeason.episodes.length > 0) {
        return matchedSeason;
      }
    }

    // Fallback 2: ScreenScape TV summary season episode counts (if available)
    const raw = await this.fetchScreenScapeJson(`${SCREENSCAPE_BASE_API}/tv/${tvId}`);
    if (raw) {
      const seasonInfo = (raw.seasons || []).find((s: any) => s.season_number === seasonNumber);
      const epCount = seasonInfo?.episode_count || 10;

      const episodes = Array.from({ length: epCount }, (_, i) => ({
        episodeNumber: i + 1,
        title: `Episode ${i + 1}`,
        overview: `${raw.name || "Series"} - Season ${seasonNumber}, Episode ${i + 1}`,
        duration: raw.episode_run_time?.[0] ? `${raw.episode_run_time[0]}m` : "45m",
        thumbnailUrl: raw.backdrop_path ? `${TMDB_IMAGE_BASE}/w780${raw.backdrop_path}` : null,
        airDate: raw.first_air_date,
      }));

      return {
        seasonNumber,
        name: seasonInfo?.name || `Season ${seasonNumber}`,
        overview: seasonInfo?.overview || "",
        episodeCount: epCount,
        episodes,
      };
    }

    // Fallback 3: AnimeSalt / DEMO_MEDIA local season stub
    if (animeEntryEarly) {
      const asSeason = buildAnimeSaltSeasons(animeEntryEarly).find(
        (s) => s.seasonNumber === seasonNumber
      );
      if (asSeason && asSeason.episodes.length > 0) {
        return asSeason;
      }
    }

    const demoSeason = local?.seasons?.find((s) => s.seasonNumber === seasonNumber);
    if (demoSeason && demoSeason.episodes.length > 0) {
      return demoSeason;
    }

    return {
      seasonNumber,
      name: `Season ${seasonNumber}`,
      episodeCount: 10,
      episodes: Array.from({ length: 10 }, (_, i) => ({
        episodeNumber: i + 1,
        title: `Episode ${i + 1}`,
        overview: `Episode ${i + 1} of Season ${seasonNumber}`,
        duration: "45m",
      })),
    };
  }

  public async getByRegion(
    regionCode: string,
    mediaType: "all" | "movie" | "tv" = "all",
    page: number = 1,
    subLang?: string
  ): Promise<PaginatedResult<MediaItem>> {
    const snap = screenscapeSnapshot as any;
    const code = (regionCode || "all").toUpperCase();
    if (code === "ALL") {
      return this.getTrending(mediaType, "week", page);
    }

    if (code === "IN") {
      const activeLang = subLang && subLang !== "all" ? subLang.toLowerCase() : null;

      if (activeLang) {
        const targetType = mediaType === "all" ? "movie" : mediaType;
        const data = await this.fetchScreenScapeJson(
          `${SCREENSCAPE_BASE_API}/languages/discover?lang=${activeLang}&type=${targetType}&page=${page}`
        );
        if (data?.results?.length > 0) {
          return {
            page: data.page || page,
            totalPages: data.total_pages || 1,
            totalResults: data.total_results || data.results.length,
            results: data.results.map((r: any) => this.mapScreenScapeItem(r, targetType)),
          };
        }

        const sourceList =
          targetType === "tv"
            ? (screenscapeIndianCatalog.tv as any[])
            : (screenscapeIndianCatalog.movies as any[]);
        const aliases = INDIAN_LANG_ALIASES[activeLang] || [activeLang];
        const filtered = sourceList.filter((m: any) =>
          aliases.some((a) => m.languageAvailable?.includes(a))
        );
        const pageSize = 20;
        const start = (page - 1) * pageSize;
        return {
          page,
          totalPages: Math.ceil(filtered.length / pageSize) || 1,
          totalResults: filtered.length,
          results: filtered
            .slice(start, start + pageSize)
            .map((r: any) => this.mapScreenScapeItem(r, targetType)),
        };
      }

      // Pan-India: top Indian languages + Indian TV series + scraped Indian HDPlay4u catalog
      const indianOrigins = new Set([
        "bollywood",
        "tollywood",
        "kollywood",
        "mollywood",
        "sandalwood",
        "bengali",
        "marathi",
        "punjabi",
      ]);
      const isHd4uIndian = (m: any) =>
        indianOrigins.has(String(m?.origin || "").toLowerCase());

      const hd4uIndianMovies =
        mediaType === "all" || mediaType === "movie"
          ? ((hdplay4uCatalog.movies as any[]) || [])
              .filter(isHd4uIndian)
              .map((r: any) => this.mapScreenScapeItem(r, "movie"))
          : [];
      const hd4uIndianTv =
        mediaType === "all" || mediaType === "tv"
          ? ((hdplay4uCatalog.tv as any[]) || [])
              .filter(
                (m: any) =>
                  isHd4uIndian(m) ||
                  (Array.isArray(m?.languageAvailable) &&
                    m.languageAvailable.some((l: string) => ["hi", "ta", "te", "ml"].includes(l)) &&
                    !["hollywood", "korean", "japanese", "british", "chinese"].includes(
                      String(m?.origin || "").toLowerCase()
                    ))
              )
              .map((r: any) => this.mapScreenScapeItem(r, "tv"))
          : [];

      const indianLangs = ["hi", "ta", "te", "ml", "kn", "bn", "mr", "pa"];
      const movieResponses =
        mediaType === "all" || mediaType === "movie"
          ? await Promise.all(
              indianLangs.map((l) =>
                this.fetchScreenScapeJson(
                  `${SCREENSCAPE_BASE_API}/languages/discover?lang=${l}&type=movie&page=${page}`
                )
              )
            )
          : [];

      const tvData =
        mediaType === "all" || mediaType === "tv"
          ? await this.fetchScreenScapeJson(
              `${SCREENSCAPE_BASE_API}/languages/discover?lang=hi&type=tv&page=${page}`
            )
          : null;

      const movieLists = movieResponses.map((res: any) =>
        (res?.results || []).map((r: any) => this.mapScreenScapeItem(r, "movie"))
      );
      const tvList = (tvData?.results || []).map((r: any) => this.mapScreenScapeItem(r, "tv"));

      const hd4uPageSlice = (list: MediaItem[]) => list.slice((page - 1) * 8, page * 8);
      const liveCombined = this.interleaveUnique([
        hd4uPageSlice(hd4uIndianMovies),
        hd4uPageSlice(hd4uIndianTv),
        ...movieLists,
        tvList,
      ]);
      const totalCount =
        screenscapeIndianCatalog.totalMovies +
        hd4uIndianMovies.length +
        (mediaType === "movie" ? 0 : screenscapeIndianCatalog.totalTv + hd4uIndianTv.length);

      if (liveCombined.length > 0) {
        return {
          page,
          totalPages: Math.max(38, Math.ceil(totalCount / 24)),
          totalResults: totalCount,
          results: liveCombined.slice(0, 32),
        };
      }

      // Guaranteed local fallback preserving full Indian catalog with verified posters & IDs
      const snapFallback =
        mediaType === "tv"
          ? (snap.hiTv || []).map((r: any) => this.mapScreenScapeItem(r, "tv"))
          : mediaType === "movie"
          ? this.interleaveUnique([
              (snap.hiMovies || []).map((r: any) => this.mapScreenScapeItem(r, "movie")),
              (snap.teMovies || []).map((r: any) => this.mapScreenScapeItem(r, "movie")),
              (snap.taMovies || []).map((r: any) => this.mapScreenScapeItem(r, "movie")),
            ])
          : this.interleaveUnique([
              (snap.hiMovies || []).map((r: any) => this.mapScreenScapeItem(r, "movie")),
              (snap.hiTv || []).map((r: any) => this.mapScreenScapeItem(r, "tv")),
              (snap.teMovies || []).map((r: any) => this.mapScreenScapeItem(r, "movie")),
              (snap.taMovies || []).map((r: any) => this.mapScreenScapeItem(r, "movie")),
            ]);

      const catalogList =
        mediaType === "movie"
          ? (screenscapeIndianCatalog.movies as any[])
          : mediaType === "tv"
          ? (screenscapeIndianCatalog.tv as any[])
          : [
              ...(screenscapeIndianCatalog.movies as any[]),
              ...(screenscapeIndianCatalog.tv as any[]),
            ];
      const mappedCatalog = catalogList.map((r: any) =>
        this.mapScreenScapeItem(r, r.type)
      );

      const pageSize = 24;
      if (page === 1 && snapFallback.length > 0) {
        const merged = this.interleaveUnique([snapFallback, mappedCatalog]);
        return {
          page: 1,
          totalPages: Math.ceil(mappedCatalog.length / pageSize) || 1,
          totalResults: mappedCatalog.length,
          results: merged.slice(0, pageSize),
        };
      }

      const start = (page - 1) * pageSize;
      return {
        page,
        totalPages: Math.ceil(mappedCatalog.length / pageSize) || 1,
        totalResults: mappedCatalog.length,
        results: mappedCatalog.slice(start, start + pageSize),
      };
    }

    const region = getRegionByCode(code);
    const lang = region?.lang || "en";

    if (mediaType === "movie" || mediaType === "tv") {
      const data = await this.fetchScreenScapeJson(
        `${SCREENSCAPE_BASE_API}/languages/discover?lang=${lang}&type=${mediaType}&page=${page}`
      );
      if (data?.results?.length > 0) {
        return {
          page: data.page || page,
          totalPages: data.total_pages || 1,
          totalResults: data.total_results || data.results.length,
          results: data.results.map((r: any) => this.mapScreenScapeItem(r, mediaType)),
        };
      }
    } else {
      const [movieData, tvData] = await Promise.all([
        this.fetchScreenScapeJson(
          `${SCREENSCAPE_BASE_API}/languages/discover?lang=${lang}&type=movie&page=${page}`
        ),
        this.fetchScreenScapeJson(
          `${SCREENSCAPE_BASE_API}/languages/discover?lang=${lang}&type=tv&page=${page}`
        ),
      ]);

      const movieResults = (movieData?.results || []).map((r: any) =>
        this.mapScreenScapeItem(r, "movie")
      );
      const tvResults = (tvData?.results || []).map((r: any) =>
        this.mapScreenScapeItem(r, "tv")
      );
      const combined = this.interleaveUnique([movieResults, tvResults]);

      if (combined.length > 0) {
        return {
          page,
          totalPages: Math.max(movieData?.total_pages || 1, tvData?.total_pages || 1),
          totalResults:
            (movieData?.total_results || 0) + (tvData?.total_results || 0) || combined.length,
          results: combined,
        };
      }
    }

    // Region-aware snapshot fallbacks before falling back to global trending
    if (code === "KR") return this.getByGenre("korean", mediaType === "all" ? undefined : mediaType, page);
    if (code === "JP") return this.getByGenre("anime", mediaType === "all" ? undefined : mediaType, page);
    if (code === "US" || code === "GB") {
      const enRaw = (snap.enMovies || snap.trendingMovies || []).map((r: any) =>
        this.mapScreenScapeItem(r, "movie")
      );
      if (enRaw.length > 0 && mediaType !== "tv") {
        return { page: 1, totalPages: 1, totalResults: enRaw.length, results: enRaw };
      }
    }

    return this.getTrending(mediaType, "week", page);
  }

  public getHdPlay4uCatalog(
    mediaType: "all" | "movie" | "tv" = "all",
    page: number = 1,
    pageSize: number = 24,
    tag?: string
  ): PaginatedResult<MediaItem> {
    const movies = ((hdplay4uCatalog.movies as any[]) || []).map((r: any) =>
      this.mapScreenScapeItem(r, "movie")
    );
    const tv = ((hdplay4uCatalog.tv as any[]) || []).map((r: any) =>
      this.mapScreenScapeItem(r, "tv")
    );

    let pool =
      mediaType === "movie"
        ? movies
        : mediaType === "tv"
        ? tv
        : this.interleaveUnique([movies, tv]);

    const t = (tag || "").trim().toLowerCase();
    if (t && t !== "all") {
      const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      if (t === "ott") {
        pool = pool.filter((m) => (m.platforms?.length ?? 0) > 0);
      } else if (t === "specials") {
        const specialGenres = new Set(["animation", "documentary", "reality", "talk", "kids", "music", "family"]);
        pool = pool.filter((m) =>
          m.genres.some((g) => specialGenres.has(g.toLowerCase()))
        );
      } else {
        pool = pool.filter(
          (m) =>
            (m.platforms || []).some((p) => norm(p) === t) ||
            m.genres.some((g) => norm(g) === t) ||
            norm(m.origin || "") === t
        );
      }
    }

    const safePage = Math.max(1, page);
    const start = (safePage - 1) * pageSize;
    return {
      page: safePage,
      totalPages: Math.max(1, Math.ceil(pool.length / pageSize)),
      totalResults: pool.length,
      results: pool.slice(start, start + pageSize),
    };
  }

  public getAnimeSaltCatalog(
    mediaType: "all" | "movie" | "tv" = "all",
    page: number = 1,
    pageSize: number = 24,
    kind: "all" | "anime" | "cartoon" = "all"
  ): PaginatedResult<MediaItem> {
    const movies = ((animesaltHindiCatalog.movies as any[]) || []).map((r: any) =>
      this.mapScreenScapeItem(r, "movie")
    );
    const tv = ((animesaltHindiCatalog.tv as any[]) || []).map((r: any) =>
      this.mapScreenScapeItem(r, "tv")
    );

    let pool =
      mediaType === "movie"
        ? movies
        : mediaType === "tv"
        ? tv
        : this.interleaveUnique([tv, movies]);

    if (kind === "anime" || kind === "cartoon") {
      pool = pool.filter((m) => (m.animesaltKind || "anime") === kind);
    }

    const safePage = Math.max(1, page);
    const start = (safePage - 1) * pageSize;
    return {
      page: safePage,
      totalPages: Math.max(1, Math.ceil(pool.length / pageSize)),
      totalResults: pool.length,
      results: pool.slice(start, start + pageSize),
    };
  }

  public async getGenres(_mediaType?: "movie" | "tv"): Promise<Genre[]> {
    return DEMO_GENRES;
  }
}
