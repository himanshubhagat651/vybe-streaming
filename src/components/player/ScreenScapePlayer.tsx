"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Maximize,
  Minimize,
  RotateCw,
  Globe,
  Server,
  AlertTriangle,
  Loader2,
  CheckCircle2,
  Magnet,
} from "lucide-react";
import { TorrentFallbackModal } from "./TorrentFallbackModal";
import { MediaType, SupportedLanguage } from "@/lib/types";
import {
  buildScreenScapeEmbedUrl,
  PLAYER_SERVERS,
  SUPPORTED_LANGUAGES,
  DEFAULT_PLAYER_BASE_URL,
  VIDLINK_PLAYER_BASE_URL,
} from "@/lib/player/url";
import {
  isPermittedOrigin,
  requestProgressFromEmbed,
  sendProgressToEmbed,
} from "@/lib/player/postmessage";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/context/AuthContext";
import { useUserData } from "@/context/UserDataContext";

interface ScreenScapePlayerProps {
  tmdbId: number | string;
  type: MediaType;
  season?: number | string;
  episode?: number | string;
  title: string;
  isTheaterMode?: boolean;
  onToggleTheaterMode?: () => void;
  className?: string;
}

export function ScreenScapePlayer({
  tmdbId,
  type,
  season = 1,
  episode = 1,
  title,
  isTheaterMode = false,
  onToggleTheaterMode,
  className = "",
}: ScreenScapePlayerProps) {
  const { user, updateProfile } = useAuth();
  const { history, updateWatchProgress } = useUserData();

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [selectedLanguage, setSelectedLanguage] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("vybe_preferred_audio");
      if (saved) return saved;
    }
    return user?.preferredLanguage || "hindi";
  });
  const [selectedServer, setSelectedServer] = useState<string>(DEFAULT_PLAYER_BASE_URL);
  const [isLoadingIframe, setIsLoadingIframe] = useState<boolean>(true);
  const [reloadKey, setReloadKey] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // postMessage Bridge State
  const [isEmbedReady, setIsEmbedReady] = useState<boolean>(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [isTorrentModalOpen, setIsTorrentModalOpen] = useState<boolean>(false);

  useEffect(() => {
    if (user?.preferredLanguage) {
      setSelectedLanguage(user.preferredLanguage);
    }
  }, [user?.preferredLanguage]);

  const handleLanguageChange = (newLang: string) => {
    setSelectedLanguage(newLang);
    if (typeof window !== "undefined") {
      localStorage.setItem("vybe_preferred_audio", newLang);
    }
    if (user && (newLang === "eng" || newLang === "hindi" || newLang === "french")) {
      updateProfile({ preferredLanguage: newLang as SupportedLanguage });
    }
  };

  // Validate parameters and generate the documented ScreenScape URL
  const { url: embedUrl, validation } = buildScreenScapeEmbedUrl({
    tmdbId,
    type,
    season,
    episode,
    language: selectedLanguage,
    baseUrl: selectedServer,
  });

  const numericTmdbId = validation.sanitizedTmdbId;
  const numericSeason = type === "tv" ? validation.sanitizedSeason : undefined;
  const numericEpisode = type === "tv" ? validation.sanitizedEpisode : undefined;

  // Keep latest savedItem in a ref so WatchProgress updates never tear down the message listener mid-playback
  const savedItem = history.find((h) => {
    if (h.tmdbId !== numericTmdbId || h.mediaType !== type) return false;
    if (type === "tv") {
      return (
        (h.season ?? 1) === (numericSeason ?? 1) &&
        (h.episode ?? 1) === (numericEpisode ?? 1)
      );
    }
    return true;
  });
  const savedItemRef = useRef(savedItem);
  savedItemRef.current = savedItem;
  const [showSlowStreamHint, setShowSlowStreamHint] = useState(false);

  // Reset loading & ready state when the source URL changes
  useEffect(() => {
    setIsLoadingIframe(true);
    setIsEmbedReady(false);
    setSyncStatus(null);
    setShowSlowStreamHint(false);
    const slowTimer = setTimeout(() => {
      setShowSlowStreamHint(true);
    }, 6000);
    return () => clearTimeout(slowTimer);
  }, [embedUrl, reloadKey]);

  // postMessage Listener for SCREENSCAPE_EMBED_READY handshake
  useEffect(() => {
    const handleEmbedMessage = (event: MessageEvent) => {
      // Validate origin strictly against permitted endpoints
      if (!isPermittedOrigin(event.origin)) return;

      const data = event.data;
      if (
        data?.type === "SCREENSCAPE_EMBED_READY" ||
        data?.type === "VIDPLUS_EMBED_READY"
      ) {
        setIsEmbedReady(true);
        setSyncStatus("Bridge Ready");

        const currentSaved = savedItemRef.current;
        // Automatically dispatch saved progress if available in VYBE
        if (numericTmdbId && currentSaved && currentSaved.progressSeconds > 0) {
          if (iframeRef.current?.contentWindow) {
            sendProgressToEmbed(
              iframeRef.current.contentWindow,
              selectedServer,
              {
                tmdbId: numericTmdbId,
                progressSeconds: currentSaved.progressSeconds,
                season: numericSeason,
                episode: numericEpisode,
              },
              4000
            ).then((res) => {
              if (res.success) {
                setSyncStatus(`Restored position: ${currentSaved.progressSeconds}s`);
              }
            });
          }
        }
      }
    };

    window.addEventListener("message", handleEmbedMessage);
    return () => {
      window.removeEventListener("message", handleEmbedMessage);
    };
  }, [numericTmdbId, numericSeason, numericEpisode, selectedServer]);

  // Request progress from embed iframe manually or periodically
  const handleSyncFromEmbed = useCallback(async () => {
    if (!numericTmdbId || !iframeRef.current?.contentWindow) return;

    setIsSyncing(true);
    setSyncStatus("Requesting embed progress...");

    try {
      const res = await requestProgressFromEmbed(
        iframeRef.current.contentWindow,
        selectedServer,
        {
          tmdbId: numericTmdbId,
          season: numericSeason,
          episode: numericEpisode,
        },
        5000
      );

      if (res.success && res.progressSeconds !== undefined) {
        setSyncStatus(`Synced: ${res.progressSeconds}s`);
        await updateWatchProgress({
          tmdbId: numericTmdbId,
          mediaType: type,
          title,
          season: numericSeason,
          episode: numericEpisode,
          progressSeconds: res.progressSeconds,
          durationSeconds: savedItem?.durationSeconds || 5400,
        });
      } else {
        setSyncStatus(res.error || "Embed progress query timed out");
      }
    } catch (err: unknown) {
      setSyncStatus(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setIsSyncing(false);
      setTimeout(() => {
        setSyncStatus(null);
      }, 6000);
    }
  }, [numericTmdbId, numericSeason, numericEpisode, selectedServer, title, type, savedItem, updateWatchProgress]);

  // Fullscreen change listener
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  const handleToggleFullscreen = () => {
    const container = document.getElementById("screenscape-player-container");
    if (!container) return;

    if (!document.fullscreenElement) {
      container
        .requestFullscreen()
        .then(() => setIsFullscreen(true))
        .catch(() => {});
    } else {
      document
        .exitFullscreen()
        .then(() => setIsFullscreen(false))
        .catch(() => {});
    }
  };

  const handleReload = () => {
    setIsLoadingIframe(true);
    setIsEmbedReady(false);
    setReloadKey((prev) => prev + 1);
  };

  return (
    <div className={`space-y-3.5 select-none ${className}`}>
      {/* Player Viewport Container (Hardware-isolated GPU plane, zero layout transitions) */}
      <div
        id="screenscape-player-container"
        className={`relative w-full rounded-3xl overflow-hidden bg-black border border-surface-border shadow-2xl transform-gpu [contain:layout_paint] ${
          isTheaterMode ? "aspect-[21/9] max-h-[82vh]" : "aspect-video"
        }`}
      >
        {/* Input Validation Error State */}
        {!validation.isValid ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-surface/95 space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-danger/10 text-danger flex items-center justify-center ring-1 ring-danger/20">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="max-w-md space-y-1">
              <h3 className="text-base font-bold text-foreground">
                Invalid Media Identifier
              </h3>
              <p className="text-xs text-foreground-muted">
                {validation.errorMessage || "A valid numeric TMDB ID is required to request ScreenScape streams."}
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Solid Loading Overlay (No backdrop-blur compositing over active video decode) */}
            {isLoadingIframe && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/95 space-y-3 p-4 text-center">
                <Loader2 className="w-8 h-8 text-brand-400 animate-spin" />
                <p className="text-xs text-gray-300 font-mono tracking-wide">
                  Connecting to stream server...
                </p>
                {showSlowStreamHint && (
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedServer(
                        selectedServer === VIDLINK_PLAYER_BASE_URL
                          ? DEFAULT_PLAYER_BASE_URL
                          : VIDLINK_PLAYER_BASE_URL
                      )
                    }
                    className="mt-1 px-3 py-1.5 rounded-full bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold transition-colors"
                  >
                    Taking too long? Switch to {selectedServer === VIDLINK_PLAYER_BASE_URL ? "ScreenScape" : "VidLink Fast CDN"} &rarr;
                  </button>
                )}
              </div>
            )}

            {/* Stream Iframe */}
            <iframe
              ref={iframeRef}
              key={`${embedUrl}-${reloadKey}`}
              src={embedUrl}
              title={`Watch ${title} - Stream Player`}
              width="100%"
              height="100%"
              frameBorder="0"
              allowFullScreen
              referrerPolicy="origin"
              allow="autoplay; fullscreen; picture-in-picture; encrypted-media; accelerometer; gyroscope; clipboard-write"
              onLoad={() => {
                setIsLoadingIframe(false);
                setShowSlowStreamHint(false);
              }}
              className="w-full h-full border-0 rounded-2xl transform-gpu"
            />
          </>
        )}
      </div>

      {/* Hindi Audio Server Tip Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 px-4 rounded-2xl bg-gradient-to-r from-amber-500/15 via-surface to-brand-500/10 border border-amber-600/30 dark:border-amber-500/30 text-xs animate-fadeIn">
        <div className="flex items-start sm:items-center gap-2.5">
          <span className="text-base shrink-0 mt-0.5 sm:mt-0">🇮🇳</span>
          <div className="space-y-0.5 leading-snug">
            <span className="font-bold text-amber-800 dark:text-amber-300">How to listen in Hindi:</span>
            <span className="text-foreground-muted ml-1.5">
              Inside the video player, click the <strong className="text-foreground">Server menu (top-left corner of video)</strong> and select <strong className="text-foreground">HDHub</strong>, <strong className="text-foreground">CineHindi</strong>, or <strong className="text-foreground">HindiBox</strong>, or click the <strong className="text-foreground">Audio / Settings gear icon</strong> on multi-audio streams.
            </span>
          </div>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => setIsTorrentModalOpen(true)}
          className="text-[11px] h-7 text-amber-800 dark:text-amber-300 hover:text-amber-900 dark:hover:text-amber-200 border-amber-600/40 dark:border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 shrink-0 self-start sm:self-auto"
        >
          <Magnet className="w-3 h-3 mr-1" />
          <span>Dual Audio Torrents</span>
        </Button>
      </div>

      {/* Responsive Player Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-surface border border-surface-border">
        {/* Left: One-Click Mirror Server Switcher & Audio Language */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Quick 1-Tap Mirror Server Pills */}
          <div className="flex items-center gap-1.5">
            <Server className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400 shrink-0" />
            <span className="text-xs font-semibold text-foreground mr-0.5">Server:</span>
            {PLAYER_SERVERS.map((server) => {
              const isActive = selectedServer === server.url;
              return (
                <button
                  key={server.id}
                  type="button"
                  onClick={() => setSelectedServer(server.url)}
                  className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                    isActive
                      ? "bg-brand-600 text-white border-brand-500 shadow-sm"
                      : "bg-surface-hover text-foreground-muted border-surface-border hover:text-foreground"
                  }`}
                >
                  {server.name}
                </button>
              );
            })}
          </div>

          {/* Audio Language Option with One-Click Hindi Force */}
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="flex items-center gap-2 min-w-0">
              <Globe className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span className="text-xs font-semibold text-foreground shrink-0">Audio:</span>
              <select
                value={selectedLanguage}
                onChange={(e) => handleLanguageChange(e.target.value)}
                aria-label="Select Preferred Audio Language"
                className="h-8 px-2.5 rounded-lg text-xs bg-surface-hover border border-surface-border text-foreground focus:outline-none focus:ring-1 focus:ring-brand-500 font-medium max-w-[170px] sm:max-w-none truncate"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.label}
                  </option>
                ))}
              </select>
            </div>

            {/* One-Click Hindi Force Toggle Button */}
            <button
              type="button"
              onClick={() => handleLanguageChange(selectedLanguage === "hindi" ? "eng" : "hindi")}
              title="Force Hindi Audio: Automatically picks Hindi audio tracks (HLS/DASH) and Hindi servers"
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border whitespace-nowrap shrink-0 transition-colors ${
                selectedLanguage === "hindi"
                  ? "bg-gradient-to-r from-amber-500/20 via-orange-500/15 to-emerald-500/15 text-amber-800 dark:text-amber-300 border-amber-600/40 dark:border-amber-500/40 shadow-sm"
                  : "bg-surface-hover text-foreground-muted border-surface-border hover:text-foreground"
              }`}
            >
              <span className="text-xs">🇮🇳</span>
              <span>{selectedLanguage === "hindi" ? "Hindi Active" : "Force Hindi"}</span>
            </button>
          </div>
        </div>

        {/* Right: Torrents, Reload, Theater Mode & Fullscreen */}
        <div className="flex items-center gap-2">
          {/* Torrent / Magnet Fallback Stream Sources */}
          <Button
            size="sm"
            variant="outline"
            onClick={() => setIsTorrentModalOpen(true)}
            title="Explore decentralized torrent streams & magnets"
            className="text-xs h-8 text-indigo-700 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 border-indigo-500/35 hover:bg-indigo-500/10"
          >
            <Magnet className="w-3 h-3 mr-1" />
            <span>Torrents / Magnets</span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={handleReload}
            title="Reload Video Player Frame"
            className="text-xs h-8"
          >
            <RotateCw className="w-3 h-3 mr-1" />
            Reload
          </Button>

          {onToggleTheaterMode && (
            <Button
              size="sm"
              variant="outline"
              onClick={onToggleTheaterMode}
              title="Toggle Theater / Cinema Mode"
              className="text-xs h-8 hidden sm:inline-flex"
            >
              {isTheaterMode ? (
                <>
                  <Minimize className="w-3 h-3 mr-1" />
                  Standard
                </>
              ) : (
                <>
                  <Maximize className="w-3 h-3 mr-1" />
                  Theater
                </>
              )}
            </Button>
          )}

          <Button
            size="sm"
            variant="secondary"
            onClick={handleToggleFullscreen}
            title="Toggle Native Fullscreen"
            className="text-xs h-8"
          >
            {isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
          </Button>
        </div>
      </div>

      {/* Dynamic postMessage Sync Feedback Banner */}
      {syncStatus && (
        <div className="flex items-center gap-2 p-2.5 rounded-xl bg-brand-500/10 border border-brand-500/30 text-xs text-brand-700 dark:text-brand-300 animate-fadeIn">
          <CheckCircle2 className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400 shrink-0" />
          <span>{syncStatus}</span>
        </div>
      )}

      {/* Torrent Stream & Magnet Modal */}
      <TorrentFallbackModal
        isOpen={isTorrentModalOpen}
        onClose={() => setIsTorrentModalOpen(false)}
        title={title}
        type={type}
        season={numericSeason}
        episode={numericEpisode}
        onStreamInBrowser={() => setSelectedServer(VIDLINK_PLAYER_BASE_URL)}
      />
    </div>
  );
}
