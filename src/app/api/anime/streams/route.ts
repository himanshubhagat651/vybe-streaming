import { NextRequest, NextResponse } from "next/server";
import animesaltCatalog from "@/lib/data/animesaltHindiCatalog.json";
import {
  buildAnimeSaltEpisodeTarget,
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
      streams: Array<{ language: string; link: string }>;
    };
  }
>();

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
