import React from "react";
import { getMetadataProvider } from "@/lib/metadata";
import { MediaType } from "@/lib/types";
import { WatchClient } from "@/components/player/WatchClient";

interface WatchPageProps {
  params: { type: string; id: string };
  searchParams: { s?: string; e?: string; lan?: string };
}

export default async function WatchPage({ params, searchParams }: WatchPageProps) {
  const mediaType: MediaType = params.type === "tv" ? "tv" : "movie";
  const rawId = params.id;
  const initialSeason = Math.max(1, parseInt(searchParams?.s || "1", 10) || 1);
  const initialEpisode = Math.max(1, parseInt(searchParams?.e || "1", 10) || 1);
  const initialLanguage = searchParams?.lan || undefined;

  const provider = getMetadataProvider();
  const initialMedia = await provider.getDetails(rawId, mediaType).catch(() => null);

  return (
    <WatchClient
      rawId={rawId}
      mediaType={mediaType}
      initialSeason={initialSeason}
      initialEpisode={initialEpisode}
      initialLanguage={initialLanguage}
      initialMedia={initialMedia}
    />
  );
}
