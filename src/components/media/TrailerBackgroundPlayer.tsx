"use client";

import React, { useState, useEffect, useRef } from "react";
import { Volume2, VolumeX, Clapperboard, Maximize2 } from "lucide-react";
import { SmartImage } from "@/components/ui/SmartImage";
import { cn } from "@/lib/utils";

interface TrailerBackgroundPlayerProps {
  title: string;
  year?: string;
  className?: string;
  aspectRatio?: "banner" | "modal" | "card";
  isPaused?: boolean;
  backdropUrl?: string | null;
  onTrailerLoaded?: (provider: "youtube" | "dailymotion") => void;
}

export function TrailerBackgroundPlayer({
  title,
  year = "",
  className,
  aspectRatio = "banner",
  isPaused = false,
  backdropUrl,
  onTrailerLoaded,
}: TrailerBackgroundPlayerProps) {
  const [provider, setProvider] = useState<"youtube" | "dailymotion">("youtube");
  const [embedUrl, setEmbedUrl] = useState<string | null>(null);
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [canInitTrailer, setCanInitTrailer] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  // Defer trailer network fetch & heavy YouTube player mount until after initial paint + hydration
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const start = () => {
      timer = setTimeout(() => setCanInitTrailer(true), 220);
    };
    if (document.readyState === "complete") {
      start();
    } else {
      window.addEventListener("load", start, { once: true });
      timer = setTimeout(() => setCanInitTrailer(true), 450);
    }
    return () => {
      clearTimeout(timer);
      window.removeEventListener("load", start);
    };
  }, []);

  useEffect(() => {
    if (!canInitTrailer) return;

    let isCancelled = false;
    setIsLoading(true);
    setIframeLoaded(false);
    setHasError(false);

    const fetchTrailer = async () => {
      try {
        const queryParams = new URLSearchParams({
          title,
          year: year || "",
          provider,
          muted: isMuted ? "true" : "false",
          autoplay: "true",
        });

        const res = await fetch(`/api/trailer?${queryParams.toString()}`);
        if (!res.ok) throw new Error("Failed to resolve trailer");
        const data = await res.json();

        if (!isCancelled) {
          if (data.embedUrl) {
            setEmbedUrl(data.embedUrl);
            setProvider(data.provider || "youtube");
            if (data.fallbackUrl) setFallbackUrl(data.fallbackUrl);
            if (onTrailerLoaded) onTrailerLoaded(data.provider || "youtube");
          } else {
            throw new Error("No trailer embed URL returned");
          }
        }
      } catch {
        if (!isCancelled) {
          if (provider === "youtube") {
            setProvider("dailymotion");
            const dmFallback = `https://www.dailymotion.com/embed/video/?search=${encodeURIComponent(
              `${title} official trailer`
            )}&autoplay=1&mute=1&controls=0&ui-theme=dark&queue-enable=false`;
            setEmbedUrl(dmFallback);
          } else {
            setProvider("youtube");
            setEmbedUrl(
              `https://www.youtube-nocookie.com/embed?listType=search&list=${encodeURIComponent(
                `${title} official trailer`
              )}&autoplay=1&mute=1&controls=0&playsinline=1&disablekb=1&fs=0&enablejsapi=1`
            );
          }
        }
      } finally {
        if (!isCancelled) setIsLoading(false);
      }
    };

    fetchTrailer();

    return () => {
      isCancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canInitTrailer, title, year, provider, onTrailerLoaded]);

  // Pause background video decode smoothly when scrolled out of viewport OR browser tab hidden
  const [isTabHidden, setIsTabHidden] = useState(false);

  useEffect(() => {
    const onVis = () => setIsTabHidden(document.visibilityState === "hidden");
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const effectivePaused = isPaused || isTabHidden;

  useEffect(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    try {
      if (provider === "youtube") {
        win.postMessage(
          JSON.stringify({
            event: "command",
            func: effectivePaused ? "pauseVideo" : "playVideo",
            args: "",
          }),
          "*"
        );
      } else {
        win.postMessage(
          JSON.stringify({ command: effectivePaused ? "pause" : "play" }),
          "*"
        );
      }
    } catch {}
  }, [effectivePaused, provider]);

  const toggleSound = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);

    if (provider === "youtube" && iframeRef.current?.contentWindow) {
      try {
        iframeRef.current.contentWindow.postMessage(
          JSON.stringify({
            event: "command",
            func: nextMuted ? "mute" : "unMute",
            args: "",
          }),
          "*"
        );
        return;
      } catch {}
    }

    if (embedUrl) {
      try {
        const url = new URL(embedUrl);
        url.searchParams.set("mute", nextMuted ? "1" : "0");
        setEmbedUrl(url.toString());
      } catch {
        const updated = nextMuted
          ? embedUrl.replace("mute=0", "mute=1")
          : embedUrl.replace("mute=1", "mute=0");
        setEmbedUrl(updated);
      }
    }
  };

  const toggleFullscreen = () => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    try {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      } else if (iframe.requestFullscreen) {
        iframe.requestFullscreen().catch(() => {});
      } else if ((iframe as any).webkitRequestFullscreen) {
        (iframe as any).webkitRequestFullscreen();
      }
    } catch {}
  };

  return (
    <div className={cn("relative w-full h-full overflow-hidden bg-black select-none", className)}>
      {/* Instant crisp backdrop image behind trailer stream while video initializes */}
      {backdropUrl && (
        <SmartImage
          backdropUrl={backdropUrl}
          preferBackdrop={true}
          alt={title}
          priority={true}
          className="absolute inset-0 w-full h-full object-cover opacity-85 pointer-events-none"
        />
      )}

      {/* Video Stream Iframe */}
      {embedUrl && !hasError ? (
        <div className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none select-none">
          <iframe
            ref={iframeRef}
            key={`${provider}-${title}`}
            src={embedUrl}
            title={`${title} Official Trailer Preview (${provider})`}
            className={cn(
              "w-full h-full border-0 pointer-events-none scale-100 sm:scale-[1.1] origin-center transform-gpu transition-opacity duration-300",
              iframeLoaded ? "opacity-100" : "opacity-0"
            )}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
            allowFullScreen
            onLoad={() => setIframeLoaded(true)}
            onError={() => {
              if (provider === "youtube" && fallbackUrl) {
                setProvider("dailymotion");
                setEmbedUrl(fallbackUrl);
              } else {
                setHasError(true);
              }
            }}
          />
        </div>
      ) : (
        !backdropUrl && (
          <div className="absolute inset-0 flex items-center justify-center bg-zinc-950">
            <div className="flex flex-col items-center gap-2 text-zinc-500">
              <Clapperboard className="w-12 h-12 stroke-1" />
              <span className="text-xs font-mono">Loading Trailer Preview...</span>
            </div>
          </div>
        )
      )}

      {/* Lightweight Loading Badge */}
      {isLoading && (
        <div className="absolute top-3 left-3 sm:top-4 sm:left-4 z-10 pointer-events-none">
          <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-black/75 border border-white/10 text-white/85 text-[11px] font-mono">
            <span>Loading Trailer...</span>
          </div>
        </div>
      )}

      {/* Cinematic Vignette Gradients (always dark cinema scrim for crisp white overlay contrast) */}
      {aspectRatio === "banner" && (
        <>
          <div className="hidden sm:block absolute inset-0 bg-gradient-to-t from-zinc-950/95 via-zinc-950/55 via-45% to-transparent pointer-events-none" />
          <div className="hidden sm:block absolute inset-0 bg-gradient-to-r from-zinc-950/90 via-zinc-950/45 to-transparent max-w-4xl 2xl:max-w-6xl pointer-events-none" />
        </>
      )}

      {aspectRatio === "modal" && (
        <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/90 via-transparent to-black/40 pointer-events-none" />
      )}

      {/* Interactive Floating Video Controls (No heavy backdrop-blur overhead) */}
      <div className="absolute top-3 right-3 sm:top-4 sm:right-4 z-30 flex items-center gap-2 pointer-events-auto">
        <button
          type="button"
          onClick={toggleFullscreen}
          className="w-9 h-9 rounded-full bg-black/80 hover:bg-black border border-white/20 text-white/85 hover:text-white transition-colors shadow-lg flex items-center justify-center"
          title="Fullscreen Trailer"
          aria-label="Fullscreen trailer video"
        >
          <Maximize2 className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={toggleSound}
          className={cn(
            "w-9 h-9 rounded-full border transition-colors shadow-lg flex items-center justify-center",
            isMuted
              ? "bg-black/80 hover:bg-black border-white/20 text-white/85"
              : "bg-brand-600 text-white border-brand-400"
          )}
          title={isMuted ? "Unmute Trailer Audio" : "Mute Trailer Audio"}
          aria-label={isMuted ? "Unmute trailer audio" : "Mute trailer audio"}
        >
          {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
}
