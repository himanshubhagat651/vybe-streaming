import { MediaType, SupportedLanguage } from "../types";

export interface PlayerUrlOptions {
  tmdbId: number | string;
  imdbId?: string;
  type: MediaType;
  season?: number | string;
  episode?: number | string;
  language?: string;
  baseUrl?: string;
}

export interface ValidationResult {
  isValid: boolean;
  errorMessage?: string;
  sanitizedTmdbId?: number;
  sanitizedSeason?: number;
  sanitizedEpisode?: number;
}

export interface LanguageOption {
  code: SupportedLanguage;
  iso: string;
  label: string;
  shortLabel: string;
}

export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = [
  { code: "hindi", iso: "hi", label: "🇮🇳 Hindi (Locked Default)", shortLabel: "Hindi" },
  { code: "eng", iso: "en", label: "🇺🇸 English (Original)", shortLabel: "English" },
  { code: "tamil", iso: "ta", label: "🇮🇳 Tamil", shortLabel: "Tamil" },
  { code: "telugu", iso: "te", label: "🇮🇳 Telugu", shortLabel: "Telugu" },
  { code: "malayalam", iso: "ml", label: "🇮🇳 Malayalam", shortLabel: "Malayalam" },
  { code: "kannada", iso: "kn", label: "🇮🇳 Kannada", shortLabel: "Kannada" },
  { code: "bengali", iso: "bn", label: "🇮🇳 Bengali", shortLabel: "Bengali" },
  { code: "punjabi", iso: "pa", label: "🇮🇳 Punjabi", shortLabel: "Punjabi" },
  { code: "marathi", iso: "mr", label: "🇮🇳 Marathi", shortLabel: "Marathi" },
  { code: "japanese", iso: "ja", label: "🇯🇵 Japanese", shortLabel: "Japanese" },
  { code: "korean", iso: "ko", label: "🇰🇷 Korean", shortLabel: "Korean" },
  { code: "spanish", iso: "es", label: "🇪🇸 Spanish", shortLabel: "Spanish" },
  { code: "french", iso: "fr", label: "🇫🇷 French", shortLabel: "French" },
] as const;

export function normalizeAudioLanguage(raw?: string | null): LanguageOption {
  const val = (raw || "").trim().toLowerCase();
  const matched = SUPPORTED_LANGUAGES.find(
    (l) => l.code === val || l.iso === val || l.shortLabel.toLowerCase() === val
  );
  return matched || SUPPORTED_LANGUAGES[0];
}

export const DEFAULT_PLAYER_BASE_URL =
  process.env.NEXT_PUBLIC_SCREENSCAPE_EMBED_BASE_URL ||
  "https://web.screenscape.fun/embed";

export const FALLBACK_PLAYER_BASE_URL =
  process.env.NEXT_PUBLIC_SCREENSCAPE_FALLBACK_URL ||
  "https://nxsha.screenscape.me/embed";

export const VIDLINK_PLAYER_BASE_URL = "https://vidlink.pro";
export const VIDZEE_PLAYER_BASE_URL = "https://player.vidzee.wtf/embed";
export const HDPLAY4U_PLAYER_BASE_URL = "https://hdplay4u.net";
export const ANIMESALT_PLAYER_BASE_URL = "https://animesalt.cx";

export const PLAYER_SERVERS = [
  { id: "animesalt", name: "AnimeSalt Hindi", url: ANIMESALT_PLAYER_BASE_URL },
  { id: "hdplay4u", name: "HDHub / HDPlay4u", url: HDPLAY4U_PLAYER_BASE_URL },
  { id: "core", name: "ScreenScape Core", url: DEFAULT_PLAYER_BASE_URL },
  { id: "vidzee", name: "Vidzee Multi-Server", url: VIDZEE_PLAYER_BASE_URL },
  { id: "vidlink", name: "VidLink Fast CDN", url: VIDLINK_PLAYER_BASE_URL },
];

/**
 * Validates player input parameters according to ScreenScape documentation.
 */
export function validatePlayerParams(options: PlayerUrlOptions): ValidationResult {
  const numericId = typeof options.tmdbId === "string" ? parseInt(options.tmdbId, 10) : options.tmdbId;

  if (!numericId || isNaN(numericId) || numericId <= 0) {
    return {
      isValid: false,
      errorMessage: `Invalid TMDB ID: "${options.tmdbId}". Must be a valid positive number.`,
    };
  }

  if (options.type !== "movie" && options.type !== "tv") {
    return {
      isValid: false,
      errorMessage: `Invalid media type: "${options.type}". Must be "movie" or "tv".`,
    };
  }

  let sanitizedSeason: number | undefined;
  let sanitizedEpisode: number | undefined;

  if (options.type === "tv") {
    const s = typeof options.season === "string" ? parseInt(options.season, 10) : options.season;
    const e = typeof options.episode === "string" ? parseInt(options.episode, 10) : options.episode;

    sanitizedSeason = !s || isNaN(s) || s < 1 ? 1 : Math.floor(s);
    sanitizedEpisode = !e || isNaN(e) || e < 1 ? 1 : Math.floor(e);
  }

  return {
    isValid: true,
    sanitizedTmdbId: numericId,
    sanitizedSeason,
    sanitizedEpisode,
  };
}

/**
 * Builds the verified ScreenScape embed URL with validated parameters.
 * Specification:
 * - Movie: {baseUrl}?tmdb={id}&type=movie[&lan={code}]
 * - TV:    {baseUrl}?tmdb={id}&type=tv&s={season}&e={episode}[&lan={code}]
 */
export function buildScreenScapeEmbedUrl(options: PlayerUrlOptions): {
  url: string;
  validation: ValidationResult;
} {
  const validation = validatePlayerParams(options);

  if (!validation.isValid || !validation.sanitizedTmdbId) {
    return {
      url: "",
      validation,
    };
  }

  const base = options.baseUrl || DEFAULT_PLAYER_BASE_URL;
  const langOpt = normalizeAudioLanguage(options.language);

  // HDPlay4u / HDHub HLS Multi-Audio Embed (supports programmatic setAudio lock via PLAYER_COMMAND)
  if (base.includes("hdplay4u.net")) {
    const cleanImdb = (options.imdbId || "").trim();
    const normalizedImdb =
      cleanImdb && /^tt\d+$/i.test(cleanImdb)
        ? cleanImdb.toLowerCase()
        : cleanImdb && /^\d+$/.test(cleanImdb)
        ? `tt${cleanImdb}`
        : "";

    if (normalizedImdb) {
      if (options.type === "tv") {
        const sPad = String(validation.sanitizedSeason || 1).padStart(2, "0");
        const ePad = String(validation.sanitizedEpisode || 1).padStart(2, "0");
        return {
          url: `https://hdplay4u.net/series/${normalizedImdb}/s-${sPad}/ep-${ePad}`,
          validation,
        };
      }
      return {
        url: `https://hdplay4u.net/${normalizedImdb}`,
        validation,
      };
    }
    // Fall back cleanly to ScreenScape when IMDb ID is unavailable
  }

  // VidLink multi-server fallback format with language preference & Crimson accent
  if (base.includes("vidlink.pro")) {
    const isTv = options.type === "tv";
    const path = isTv
      ? `https://vidlink.pro/tv/${validation.sanitizedTmdbId}/${validation.sanitizedSeason || 1}/${validation.sanitizedEpisode || 1}`
      : `https://vidlink.pro/movie/${validation.sanitizedTmdbId}`;
    const vlParams = new URLSearchParams({
      multiLang: "true",
      autoplay: "true",
      primaryColor: "dc2626",
      lan: langOpt.iso,
      lang: langOpt.iso,
      audio: langOpt.code,
    });
    return {
      url: `${path}?${vlParams.toString()}`,
      validation,
    };
  }

  // Vidzee multi-server fallback format (supports dedicated Hindi server in Settings -> Server)
  if (base.includes("vidzee.wtf")) {
    const isTv = options.type === "tv";
    const path = isTv
      ? `https://player.vidzee.wtf/embed/tv/${validation.sanitizedTmdbId}/${validation.sanitizedSeason || 1}/${validation.sanitizedEpisode || 1}`
      : `https://player.vidzee.wtf/embed/movie/${validation.sanitizedTmdbId}`;
    const vzParams = new URLSearchParams({
      lan: langOpt.iso,
      lang: langOpt.iso,
      autoplay: "true",
    });
    return {
      url: `${path}?${vzParams.toString()}`,
      validation,
    };
  }

  const params = new URLSearchParams();

  params.set("tmdb", String(validation.sanitizedTmdbId));
  params.set("type", options.type);

  if (options.type === "tv") {
    params.set("s", String(validation.sanitizedSeason || 1));
    params.set("e", String(validation.sanitizedEpisode || 1));
  }

  // Strictly pass both ScreenScape lan token and ISO audio/lang hints
  params.set("lan", langOpt.code);
  params.set("lang", langOpt.iso);
  params.set("audio", langOpt.iso);

  return {
    url: `${base}?${params.toString()}`,
    validation,
  };
}

/**
 * Dedicated download route URL according to ScreenScape documentation.
 */
export function buildScreenScapeDownloadUrl(
  tmdbId: number | string,
  type: MediaType
): string {
  const id = typeof tmdbId === "string" ? parseInt(tmdbId, 10) : tmdbId;
  const safeId = !id || isNaN(id) ? "" : String(id);
  return `https://web.screenscape.fun/download/${type}/${safeId}`;
}
