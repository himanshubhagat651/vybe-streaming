import { NextRequest, NextResponse } from "next/server";
import animesaltCatalog from "@/lib/data/animesaltHindiCatalog.json";
import animesaltStreams from "@/lib/data/animesaltStreams.json";
import {
  AnimeSaltStreamEntry,
  buildAnimeSaltEpisodeTarget,
  expandAnimeSaltLink,
  extractAnimeSaltStreams,
  pickAnimeSaltStream,
} from "@/lib/player/animesalt";
import { MediaType } from "@/lib/types";

export const runtime = "nodejs";

const STREAM_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  Referer: "https://animesalt.cx/",
};

type CatalogEntry = {
  tmdbId: number;
  type: MediaType;
  title: string;
  animesaltSlug: string;
  animesaltSeasons?: Array<{
    seasonNumber: number;
    episodeCount: number;
    episodeSlugs?: string[];
  }>;
};

type CompactStreamRecord = {
  h?: string;
  m?: string;
  e?: string;
  j?: string;
  ta?: string;
  te?: string;
};

const streamIndex = animesaltStreams as Record<string, CompactStreamRecord>;
const catalogByKey = new Map<string, CatalogEntry>();
const catalogBySlug = new Map<string, CatalogEntry>();

for (const item of [
  ...((animesaltCatalog.movies as CatalogEntry[]) || []),
  ...((animesaltCatalog.tv as CatalogEntry[]) || []),
]) {
  if (item?.tmdbId) catalogByKey.set(`${item.type}-${item.tmdbId}`, item);
  if (item?.animesaltSlug) catalogBySlug.set(`${item.type}:${item.animesaltSlug}`, item);
}

const resolvedCache = new Map<
  string,
  {
    expiresAt: number;
    payload: {
      ok: boolean;
      title: string;
      animesaltUrl: string;
      preferredUrl: string;
      hindiUrl: string;
      mirrorUrl: string;
      streams: AnimeSaltStreamEntry[];
    };
  }
>();

function buildPayloadFromIndex(
  rec: CompactStreamRecord,
  title: string,
  animesaltUrl: string,
  lang: string
) {
  const streams: AnimeSaltStreamEntry[] = [];
  if (rec.h) streams.push({ language: "Hindi", link: expandAnimeSaltLink(rec.h) });
  if (rec.e) streams.push({ language: "English", link: expandAnimeSaltLink(rec.e) });
  if (rec.j) streams.push({ language: "Japanese", link: expandAnimeSaltLink(rec.j) });
  if (rec.ta) streams.push({ language: "Tamil", link: expandAnimeSaltLink(rec.ta) });
  if (rec.te) streams.push({ language: "Telugu", link: expandAnimeSaltLink(rec.te) });

  const mirrorExpanded = expandAnimeSaltLink(rec.m);
  const mirrors = mirrorExpanded ? [mirrorExpanded] : [];
  const { preferredUrl, hindiUrl, mirrorUrl } = pickAnimeSaltStream(streams, mirrors, lang);

  if (!preferredUrl) return null;
  return {
    ok: true,
    title,
    animesaltUrl,
    preferredUrl,
    hindiUrl,
    mirrorUrl,
    streams,
  };
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const tmdbId = searchParams.get("tmdbId") || "";
    const typeParam = searchParams.get("type") === "tv" ? "tv" : "movie";
    const slugParam = (searchParams.get("slug") || "").trim();
    const season = Math.max(1, parseInt(searchParams.get("s") || "1", 10) || 1);
    const episode = Math.max(1, parseInt(searchParams.get("e") || "1", 10) || 1);
    const lang = (searchParams.get("lang") || "hindi").trim().toLowerCase();

    const entry =
      (slugParam ? catalogBySlug.get(`${typeParam}:${slugParam}`) : undefined) ||
      (tmdbId ? catalogByKey.get(`${typeParam}-${tmdbId}`) : undefined);

    const slug = slugParam || entry?.animesaltSlug;
    if (!slug) {
      return NextResponse.json(
        { ok: false, error: "Title not indexed in AnimeSalt Hindi catalog." },
        { status: 404 }
      );
    }

    const targetUrl = buildAnimeSaltEpisodeTarget(
      slug,
      typeParam,
      season,
      episode,
      entry?.animesaltSeasons
    );

    // 1. Instant local index lookup (eliminates Cloudflare 403 blocks & upstream latency)
    const indexKey =
      typeParam === "movie"
        ? `m:${slug}`
        : `e:${
            entry?.animesaltSeasons?.find((s) => s.seasonNumber === season)?.episodeSlugs?.[
              Math.max(0, episode - 1)
            ] || `${slug}-${season}x${episode}`
          }`;

    const indexedRec = streamIndex[indexKey];
    if (indexedRec) {
      const payload = buildPayloadFromIndex(indexedRec, entry?.title || slug, targetUrl, lang);
      if (payload) {
        return NextResponse.json(payload, {
          headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" },
        });
      }
    }

    // 2. Fallback live fetch if episode wasn't in static index
    const cacheKey = `${targetUrl}::${lang}`;
    const cached = resolvedCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return NextResponse.json(cached.payload, {
        headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=3600" },
      });
    }

    const res = await fetch(targetUrl, {
      headers: STREAM_HEADERS,
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, animesaltUrl: targetUrl, error: `AnimeSalt upstream returned HTTP ${res.status}` },
        { status: 502 }
      );
    }

    const html = await res.text();
    const { streams, mirrors } = extractAnimeSaltStreams(html);
    const { preferredUrl, hindiUrl, mirrorUrl } = pickAnimeSaltStream(streams, mirrors, lang);

    if (!preferredUrl) {
      return NextResponse.json(
        { ok: false, animesaltUrl: targetUrl, error: "No Hindi stream found for this episode." },
        { status: 404 }
      );
    }

    const payload = {
      ok: true,
      title: entry?.title || slug,
      animesaltUrl: targetUrl,
      preferredUrl,
      hindiUrl,
      mirrorUrl,
      streams,
    };

    resolvedCache.set(cacheKey, {
      expiresAt: Date.now() + 20 * 60 * 1000,
      payload,
    });

    return NextResponse.json(payload, {
      headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=3600" },
    });
  } catch (error: any) {
    return NextResponse.json(
      { ok: false, error: error?.message || "Failed to resolve AnimeSalt Hindi stream." },
      { status: 500 }
    );
  }
}
