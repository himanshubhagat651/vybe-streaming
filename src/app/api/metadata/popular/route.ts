import { NextRequest, NextResponse } from "next/server";
import { getMetadataProvider } from "@/lib/metadata";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const type = (searchParams.get("type") as "movie" | "tv" | "all") || "movie";
    const page = parseInt(searchParams.get("page") || "1", 10);
    const source = searchParams.get("source");
    const tag = searchParams.get("tag") || undefined;

    const provider = getMetadataProvider();
    if (source === "hdplay4u" && provider.getHdPlay4uCatalog) {
      const result = provider.getHdPlay4uCatalog(type, page, 24, tag);
      return NextResponse.json(result, {
        headers: {
          "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=86400",
        },
      });
    }

    if (source === "animesalt" && provider.getAnimeSaltCatalog) {
      const kind = (tag === "anime" || tag === "cartoon" ? tag : "all") as "all" | "anime" | "cartoon";
      const result = provider.getAnimeSaltCatalog(type, page, 24, kind);
      return NextResponse.json(result, {
        headers: {
          "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=86400",
        },
      });
    }

    const result = await provider.getPopular(type === "all" ? "movie" : type, page);
    return NextResponse.json(result, {
      headers: {
        "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=86400",
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to fetch popular metadata" },
      { status: 500 }
    );
  }
}
