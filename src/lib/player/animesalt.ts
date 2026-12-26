import { MediaType } from "@/lib/types";

// Note: imported dynamically / cached cleanly in route handler; keep helper pure here
export interface AnimeSaltStreamEntry {
  language: string;
  link: string;
}

export function expandAnimeSaltLink(compact: string = ""): string {
  if (!compact) return "";
  if (compact.startsWith("a:")) {
    return `https://player.abyssplayer.com/${compact.slice(2)}`;
  }
  if (compact.startsWith("r:")) {
    return `https://ravok.buzz/video/${compact.slice(2)}`;
  }
  return compact;
}

export function extractAnimeSaltStreams(html: string): {
  streams: AnimeSaltStreamEntry[];
  mirrors: string[];
} {
  const streams: AnimeSaltStreamEntry[] = [];
  const seenLinks = new Set<string>();

  const dataRegex = /plyr\/player\.php\?data=([A-Za-z0-9+/=_%-]+)/g;
  let m: RegExpExecArray | null;
  while ((m = dataRegex.exec(html)) !== null) {
    try {
      const b64 = decodeURIComponent(m[1]);
      const decoded = Buffer.from(b64, "base64").toString("utf8");
      const parsed = JSON.parse(decoded);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          const lang = String(item?.language || "").trim();
          const link = String(item?.link || "").trim();
          if (lang && link && /^https?:\/\//i.test(link) && !seenLinks.has(link)) {
            seenLinks.add(link);
            streams.push({ language: lang, link });
          }
        }
      }
    } catch {
      // Skip invalid base64 payload
    }
  }

  const mirrors: string[] = [];
  const iframeRegex = /<iframe[^>]+(?:src|data-src)=["'](https?:\/\/[^"']+)["']/gi;
  let im: RegExpExecArray | null;
  while ((im = iframeRegex.exec(html)) !== null) {
    const src = im[1].trim();
    if (
      !src.includes("plyr/player.php") &&
      !/googletagmanager|doubleclick|googlesyndication/i.test(src) &&
      !mirrors.includes(src)
    ) {
      mirrors.push(src);
    }
  }

  return { streams, mirrors };
}

export function pickAnimeSaltStream(
  streams: AnimeSaltStreamEntry[],
  mirrors: string[],
  preferredLang: string = "hindi"
): { preferredUrl: string; hindiUrl: string; mirrorUrl: string } {
  const normPref = preferredLang.trim().toLowerCase();
  const aliasMap: Record<string, string[]> = {
    hindi: ["hindi", "hin", "urdu"],
    eng: ["english", "eng"],
    english: ["english", "eng"],
    japanese: ["japanese", "jap", "jpn", "sub"],
    tamil: ["tamil", "tam"],
    telugu: ["telugu", "tel"],
    malayalam: ["malayalam", "mal"],
    kannada: ["kannada", "kan"],
    bengali: ["bengali", "ben", "bangla"],
  };
  const targets = aliasMap[normPref] || [normPref];

  const hindiEntry = streams.find((s) => /hindi/i.test(s.language));
  const matchedEntry = streams.find((s) =>
    targets.some((t) => s.language.toLowerCase().includes(t))
  );

  const hindiUrl = hindiEntry?.link || mirrors[0] || "";
  const preferredUrl = matchedEntry?.link || hindiUrl || streams[0]?.link || mirrors[0] || "";
  const mirrorUrl =
    mirrors.find((m) => m !== preferredUrl) ||
    streams.find((s) => s.link !== preferredUrl)?.link ||
    "";

  return { preferredUrl, hindiUrl, mirrorUrl };
}

export function buildAnimeSaltEpisodeTarget(
  slug: string,
  type: MediaType,
  season: number,
  episode: number,
  animesaltSeasons?: Array<{ seasonNumber: number; episodeSlugs?: string[] }>
): string {
  if (type === "movie") {
    return `https://animesalt.cx/movies/${encodeURIComponent(slug)}/`;
  }
  const sMatch = (animesaltSeasons || []).find((s) => s.seasonNumber === season);
  const epSlug =
    sMatch?.episodeSlugs?.[Math.max(0, episode - 1)] ||
    `${slug}-${season}x${episode}`;
  return `https://animesalt.cx/episode/${encodeURIComponent(epSlug)}/`;
}
