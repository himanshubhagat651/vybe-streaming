import { NextRequest, NextResponse } from "next/server";
import { getMetadataProvider } from "@/lib/metadata";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get("q") || searchParams.get("query") || "";
    const type = (searchParams.get("type") as "all" | "movie" | "tv") || "all";
    const page = parseInt(searchParams.get("page") || "1", 10);

    const provider = getMetadataProvider();
    const result = await provider.search(query, type, page);
    return NextResponse.json(result, {
      headers: {
        "Cache-Control": "public, s-maxage=600, stale-while-revalidate=3600",
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to execute search query" },
      { status: 500 }
    );
  }
}
