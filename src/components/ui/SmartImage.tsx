"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";

// Session-wide flag + listener registry: if a user's ISP/DNS blocks or stalls image.tmdb.org,
// fail over immediately and persist in sessionStorage so subsequent navigations have 0ms delay.
let directTmdbBlocked = false;
const tmdbBlockedListeners = new Set<() => void>();

function markTmdbBlocked() {
  if (!directTmdbBlocked) {
    directTmdbBlocked = true;
    try {
      sessionStorage.setItem("vybe_tmdb_blocked", "1");
    } catch {}
    tmdbBlockedListeners.forEach((cb) => cb());
  }
}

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
  const [proxyMode, setProxyMode] = useState(false);
  const loadedRef = useRef(false);
  const imgRef = useRef<HTMLImageElement>(null);

  const candidates = useMemo(
    () => buildImageCandidates(posterUrl, backdropUrl, preferBackdrop),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [posterUrl, backdropUrl, preferBackdrop, proxyMode]
  );

  const [attemptIndex, setAttemptIndex] = useState(0);

  useEffect(() => {
    try {
      if (sessionStorage.getItem("vybe_tmdb_blocked") === "1") {
        directTmdbBlocked = true;
      }
    } catch {}
    if (directTmdbBlocked) {
      setProxyMode(true);
    }
    const onBlocked = () => {
      setProxyMode(true);
      setAttemptIndex(0);
    };
    tmdbBlockedListeners.add(onBlocked);
    return () => {
      tmdbBlockedListeners.delete(onBlocked);
    };
  }, []);

  useEffect(() => {
    loadedRef.current = false;
    setAttemptIndex(0);
  }, [posterUrl, backdropUrl, preferBackdrop]);

  const activeSrc = candidates[attemptIndex];

  // Fail over rapidly if a direct image.tmdb.org request stalls silently (common on Indian ISPs)
  useEffect(() => {
    if (!priority || !activeSrc || !activeSrc.startsWith("https://image.tmdb.org/")) return;
    if (imgRef.current?.complete && imgRef.current?.naturalWidth > 0) {
      loadedRef.current = true;
      return;
    }
    const timer = setTimeout(() => {
      if (!loadedRef.current && !(imgRef.current?.complete && imgRef.current?.naturalWidth > 0)) {
        markTmdbBlocked();
      }
    }, 2400);
    return () => clearTimeout(timer);
  }, [priority, activeSrc]);

  if (!activeSrc) {
    return <>{fallback}</>;
  }

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      ref={imgRef}
      src={activeSrc}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      decoding="async"
      onLoad={() => {
        loadedRef.current = true;
      }}
      onError={() => {
        if (!directTmdbBlocked && activeSrc.startsWith("https://image.tmdb.org/")) {
          markTmdbBlocked();
        } else {
          setAttemptIndex((prev) => prev + 1);
        }
      }}
      className={className}
    />
  );
}
