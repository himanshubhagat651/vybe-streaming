"use client";

import React, { useState, useEffect, useMemo } from "react";

// Session-wide flag: if a user's ISP/DNS blocks direct access to image.tmdb.org,
// automatically route subsequent TMDB images through our same-origin /api/img proxy.
let directTmdbBlocked = false;

export function toOptimizedTmdbUrl(url?: string | null, cardWidth: "w342" | "w500" | "w1280" = "w342"): string {
  if (!url) return "";
  if (cardWidth === "w342" && url.includes("image.tmdb.org/t/p/w500/")) {
    return url.replace("image.tmdb.org/t/p/w500/", "image.tmdb.org/t/p/w342/");
  }
  return url;
}

export function buildImageCandidates(
  posterUrl?: string | null,
  backdropUrl?: string | null,
  preferBackdrop: boolean = false
): string[] {
  const candidates: string[] = [];
  const pushUnique = (u?: string | null) => {
    if (u && !candidates.includes(u)) candidates.push(u);
  };

  if (preferBackdrop) {
    pushUnique(backdropUrl);
    pushUnique(posterUrl);
  } else {
    pushUnique(toOptimizedTmdbUrl(posterUrl, "w342"));
    pushUnique(posterUrl);
    pushUnique(backdropUrl);
  }

  // Append same-origin /api/img proxy mirrors after direct CDN candidates
  const baseCount = candidates.length;
  for (let i = 0; i < baseCount; i++) {
    const src = candidates[i];
    if (src.startsWith("https://image.tmdb.org/t/p/")) {
      pushUnique(`/api/img?url=${encodeURIComponent(src)}`);
    }
  }

  // If direct TMDB is already known to be blocked on this network, prioritize proxy URLs first
  if (directTmdbBlocked) {
    const proxied = candidates.filter((c) => c.startsWith("/api/img?"));
    const direct = candidates.filter((c) => !c.startsWith("/api/img?"));
    return [...proxied, ...direct];
  }

  return candidates;
}

interface SmartImageProps {
  posterUrl?: string | null;
  backdropUrl?: string | null;
  preferBackdrop?: boolean;
  alt: string;
  className?: string;
  priority?: boolean;
  fallback?: React.ReactNode;
}

export function SmartImage({
  posterUrl,
  backdropUrl,
  preferBackdrop = false,
  alt,
  className = "w-full h-full object-cover",
  priority = false,
  fallback = null,
}: SmartImageProps) {
  const candidates = useMemo(
    () => buildImageCandidates(posterUrl, backdropUrl, preferBackdrop),
    [posterUrl, backdropUrl, preferBackdrop]
  );

  const [attemptIndex, setAttemptIndex] = useState(0);

  useEffect(() => {
    setAttemptIndex(0);
  }, [posterUrl, backdropUrl, preferBackdrop]);

  const activeSrc = candidates[attemptIndex];

  if (!activeSrc) {
    return <>{fallback}</>;
  }

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={activeSrc}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      decoding="async"
      onError={() => {
        if (activeSrc.startsWith("https://image.tmdb.org/")) {
          directTmdbBlocked = true;
        }
        setAttemptIndex((prev) => prev + 1);
      }}
      className={className}
    />
  );
}
