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
  Lock,
  Unlock,
} from "lucide-react";
import { TorrentFallbackModal } from "./TorrentFallbackModal";
import { MediaType, SupportedLanguage } from "@/lib/types";
import {
  buildScreenScapeEmbedUrl,
  PLAYER_SERVERS,
  SUPPORTED_LANGUAGES,
  DEFAULT_PLAYER_BASE_URL,
  VIDLINK_PLAYER_BASE_URL,
  VIDZEE_PLAYER_BASE_URL,
  HDPLAY4U_PLAYER_BASE_URL,
  ANIMESALT_PLAYER_BASE_URL,
  normalizeAudioLanguage,
} from "@/lib/player/url";
import {
  isPermittedOrigin,
  sendAudioPreferenceToEmbed,
  sendHdPlay4uAudioCommand,
  sendProgressToEmbed,
} from "@/lib/player/postmessage";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/context/AuthContext";
import { useUserData } from "@/context/UserDataContext";

interface ScreenScapePlayerProps {
  tmdbId: number | string;
  imdbId?: string;
  preferHdPlay4u?: boolean;
  preferAnimeSalt?: boolean;
  animesaltSlug?: string;
  type: MediaType;
  season?: number | string;
  episode?: number | string;
  title: string;
  initialLanguage?: string;
  isTheaterMode?: boolean;
  onToggleTheaterMode?: () => void;
  className?: string;
}

const QUICK_AUDIO_CODES: readonly SupportedLanguage[] = [
  "hindi",
  "eng",
  "tamil",
  "telugu",
  "japanese",
];

export function ScreenScapePlayer({
  tmdbId,
  imdbId,
  preferHdPlay4u = false,
  preferAnimeSalt = false,
  animesaltSlug,
  type,
  season = 1,
  episode = 1,
  title,
  initialLanguage,
  isTheaterMode = false,
  onToggleTheaterMode,
  className = "",
}: ScreenScapePlayerProps) {
  const { user, updateProfile } = useAuth();
  const { history } = useUserData();

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [selectedLanguage, setSelectedLanguage] = useState<SupportedLanguage>(() => {
    if (initialLanguage) {
      return normalizeAudioLanguage(initialLanguage).code;
    }
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("vybe_preferred_audio");
      if (saved) return normalizeAudioLanguage(saved).code;
    }
    // Always default to Hindi across the platform unless user explicitly picks another language
    return "hindi";
  });
  const [isAudioLocked, setIsAudioLocked] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("vybe_audio_locked") !== "0";
    }
    return true;
  });
  const lockedLangRef = useRef<SupportedLanguage>(selectedLanguage);
  lockedLangRef.current = selectedLanguage;

  const [selectedServer, setSelectedServer] = useState<string>(() =>
    preferAnimeSalt
      ? ANIMESALT_PLAYER_BASE_URL
      : preferHdPlay4u && imdbId
      ? HDPLAY4U_PLAYER_BASE_URL
      : DEFAULT_PLAYER_BASE_URL
  );
  const userSwitchedServerRef = useRef(false);
  const [animeSaltEmbedUrl, setAnimeSaltEmbedUrl] = useState<string>("");
  const [animeSaltMirrorUrl, setAnimeSaltMirrorUrl] = useState<string>("");
  const [animeSaltError, setAnimeSaltError] = useState<string | null>(null);
  const [useAnimeSaltMirror, setUseAnimeSaltMirror] = useState<boolean>(false);
  const [isLoadingIframe, setIsLoadingIframe] = useState<boolean>(true);
  const [reloadKey, setReloadKey] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isCssFullscreen, setIsCssFullscreen] = useState<boolean>(false);
  const isCssFullscreenRef = useRef<boolean>(false);
  useEffect(() => {
    isCssFullscreenRef.current = isCssFullscreen;
  }, [isCssFullscreen]);

  // Auto-upgrade to AnimeSalt Hindi or HDHub / HDPlay4u once details resolve
  useEffect(() => {
    if (userSwitchedServerRef.current) return;
    if (preferAnimeSalt) {
      setSelectedServer(ANIMESALT_PLAYER_BASE_URL);
    } else if (preferHdPlay4u && imdbId) {
      setSelectedServer(HDPLAY4U_PLAYER_BASE_URL);
    }
  }, [preferAnimeSalt, preferHdPlay4u, imdbId]);

  // postMessage Bridge State
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [isTorrentModalOpen, setIsTorrentModalOpen] = useState<boolean>(false);
  const hd4uTracksRef = useRef<any[]>([]);

  // Persist initial default Hindi audio preference so clicking episodes/links never drops lock
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!localStorage.getItem("vybe_preferred_audio")) {
      localStorage.setItem("vybe_preferred_audio", lockedLangRef.current);
    }
    if (localStorage.getItem("vybe_audio_locked") === null) {
      localStorage.setItem("vybe_audio_locked", "1");
    }
  }, []);

  // Keep locked language invariant across storage/focus events so external state cannot revert it mid-watch
  useEffect(() => {
    if (!isAudioLocked || typeof window === "undefined") return;
    const enforceLock = () => {
      const stored = localStorage.getItem("vybe_preferred_audio");
      const currentLocked = lockedLangRef.current;
      if (stored !== currentLocked) {
        localStorage.setItem("vybe_preferred_audio", currentLocked);
      }
      const url = new URL(window.location.href);
      if (url.searchParams.get("lan") !== currentLocked) {
        url.searchParams.set("lan", currentLocked);
        window.history.replaceState(null, "", url.toString());
      }
    };
    enforceLock();
    window.addEventListener("storage", enforceLock);
    window.addEventListener("focus", enforceLock);
    return () => {
      window.removeEventListener("storage", enforceLock);
      window.removeEventListener("focus", enforceLock);
    };
  }, [selectedLanguage, isAudioLocked, season, episode]);

  const activeLangOption = normalizeAudioLanguage(selectedLanguage);

  const handleLanguageChange = (newLang: string) => {
    const opt = normalizeAudioLanguage(newLang);
    setSelectedLanguage(opt.code);
    lockedLangRef.current = opt.code;
    setIsAudioLocked(true);
    if (typeof window !== "undefined") {
      localStorage.setItem("vybe_preferred_audio", opt.code);
      localStorage.setItem("vybe_audio_locked", "1");
      const url = new URL(window.location.href);
      url.searchParams.set("lan", opt.code);
      window.history.replaceState(null, "", url.toString());
    }
    if (selectedServer === HDPLAY4U_PLAYER_BASE_URL && iframeRef.current?.contentWindow) {
      const matched = hd4uTracksRef.current.find((t: any) => {
        const l = String(t?.lang || "").toLowerCase();
        const n = String(t?.name || "").toLowerCase();
        return (
          l === opt.iso ||
          l.startsWith(opt.iso) ||
          n.includes(opt.shortLabel.toLowerCase()) ||
          (opt.iso === "hi" && (l === "hin" || n.includes("hindi") || n.includes("हिन्दी")))
        );
      });
      sendHdPlay4uAudioCommand(
        iframeRef.current.contentWindow,
        opt.iso,
        `vybe-switch-${Date.now()}`,
        typeof matched?.index === "number" ? matched.index : undefined
      );
    } else {
      setReloadKey((prev) => prev + 1);
    }
    setSyncStatus(`Audio locked to ${opt.shortLabel} across this stream`);
    if (user) {
      updateProfile({ preferredLanguage: opt.code });
    }
  };

  const toggleAudioLock = () => {
    const nextLocked = !isAudioLocked;
    setIsAudioLocked(nextLocked);
    if (typeof window !== "undefined") {
      localStorage.setItem("vybe_audio_locked", nextLocked ? "1" : "0");
    }
    setSyncStatus(
      nextLocked
        ? `Audio strictly locked to ${activeLangOption.shortLabel}`
        : "Audio lock paused — click any language to re-lock"
    );
  };

  // Validate parameters and generate the active embed URL (AnimeSalt / HDPlay4u / ScreenScape / VidLink / Vidzee)
  const isSyntheticAnimeSaltId = Number(tmdbId) >= 99000000;
  const effectiveServer =
    selectedServer === ANIMESALT_PLAYER_BASE_URL && !preferAnimeSalt && !animesaltSlug
      ? preferHdPlay4u && imdbId
        ? HDPLAY4U_PLAYER_BASE_URL
        : DEFAULT_PLAYER_BASE_URL
      : selectedServer === HDPLAY4U_PLAYER_BASE_URL && !imdbId
      ? DEFAULT_PLAYER_BASE_URL
      : selectedServer;

  // Fetch per-episode Hindi stream from /api/anime/streams whenever AnimeSalt server is active
  useEffect(() => {
    if (effectiveServer !== ANIMESALT_PLAYER_BASE_URL) return;
    let active = true;
    setAnimeSaltError(null);
    setAnimeSaltEmbedUrl("");
    setAnimeSaltMirrorUrl("");
    setUseAnimeSaltMirror(false);
    setIsLoadingIframe(true);

    const qs = new URLSearchParams({
      tmdbId: String(tmdbId),
      type,
      s: String(season || 1),
      e: String(episode || 1),
      lang: selectedLanguage,
    });
    if (animesaltSlug) qs.set("slug", animesaltSlug);

    fetch(`/api/anime/streams?${qs.toString()}`)
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (data?.ok && data?.preferredUrl) {
          setAnimeSaltEmbedUrl(data.preferredUrl);
          setAnimeSaltMirrorUrl(data.mirrorUrl || "");
          setSyncStatus(`AnimeSalt ${activeLangOption.shortLabel} Dub Loaded`);
        } else {
          setAnimeSaltError(data?.error || "Hindi stream unavailable on AnimeSalt.");
          setIsLoadingIframe(false);
        }
      })
      .catch(() => {
        if (!active) return;
        setAnimeSaltError("Failed to connect to AnimeSalt Hindi resolver.");
        setIsLoadingIframe(false);
      });

    return () => {
      active = false;
    };
  }, [effectiveServer, tmdbId, type, season, episode, selectedLanguage, animesaltSlug, reloadKey, activeLangOption.shortLabel]);

  const { url: builtEmbedUrl, validation } = buildScreenScapeEmbedUrl({
    tmdbId,
    imdbId,
    type,
    season,
    episode,
    language: selectedLanguage,
    baseUrl: effectiveServer,
  });

  const embedUrl =
    effectiveServer === ANIMESALT_PLAYER_BASE_URL
      ? useAnimeSaltMirror && animeSaltMirrorUrl
        ? animeSaltMirrorUrl
        : animeSaltEmbedUrl
      : builtEmbedUrl;

  const visibleServers = PLAYER_SERVERS.filter((s) => {
    if (s.id === "animesalt") return Boolean(preferAnimeSalt || animesaltSlug);
    if (isSyntheticAnimeSaltId) return false;
    if (s.id === "hdplay4u") return Boolean(imdbId);
    return true;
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
  const iframeLoadedRef = useRef(false);
  const [showSlowStreamHint, setShowSlowStreamHint] = useState(false);

  // Fast loading overlay: auto-dismiss within 1800ms so player UI is interactive fast,
  // and offer 1-click failover at 2800ms only if the iframe hasn't loaded yet.
  useEffect(() => {
    iframeLoadedRef.current = false;
    setIsLoadingIframe(true);
    setShowSlowStreamHint(false);
    const uncoverTimer = setTimeout(() => {
      setIsLoadingIframe(false);
    }, 1800);
    const slowTimer = setTimeout(() => {
      if (!iframeLoadedRef.current) {
        setShowSlowStreamHint(true);
      }
    }, 2800);
    return () => {
      clearTimeout(uncoverTimer);
      clearTimeout(slowTimer);
    };
  }, [embedUrl, reloadKey]);

  const getFastBackupServer = () => {
    if (effectiveServer === ANIMESALT_PLAYER_BASE_URL && animeSaltMirrorUrl && !useAnimeSaltMirror) {
      return { url: "__animesalt_mirror__", label: "AnimeSalt Mirror" };
    }
    if (effectiveServer !== HDPLAY4U_PLAYER_BASE_URL && imdbId) {
      return { url: HDPLAY4U_PLAYER_BASE_URL, label: "HDHub Fast HLS" };
    }
    if (effectiveServer === DEFAULT_PLAYER_BASE_URL) {
      return { url: VIDZEE_PLAYER_BASE_URL, label: "Vidzee Fast Server" };
    }
    if (effectiveServer === VIDZEE_PLAYER_BASE_URL || effectiveServer === VIDLINK_PLAYER_BASE_URL) {
      return { url: DEFAULT_PLAYER_BASE_URL, label: "ScreenScape Core" };
    }
    return { url: VIDZEE_PLAYER_BASE_URL, label: "Vidzee" };
  };

  const dispatchAudioPreference = useCallback(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    const opt = normalizeAudioLanguage(lockedLangRef.current);
    sendAudioPreferenceToEmbed(win, selectedServer, opt.code, opt.iso);
  }, [selectedServer]);

  // postMessage Listener for SCREENSCAPE_EMBED_READY handshake
  useEffect(() => {
    const handleEmbedMessage = (event: MessageEvent) => {
      // Validate origin strictly against permitted endpoints
      if (!isPermittedOrigin(event.origin)) return;

      const data = event.data;

      // Native HDPlay4u / HDHub Player postMessage bridge (programmatic HLS audio track lock)
      if (data?.type === "PLAYER_EVENT" && data?.source === "play4u" && data?.data) {
        const evName = data.data.event;
        if (evName === "ready" || evName === "loaded" || evName === "play" || evName === "tracks") {
          setIsLoadingIframe(false);
          setShowSlowStreamHint(false);
        }
        const win = iframeRef.current?.contentWindow;
        const lockedOpt = normalizeAudioLanguage(lockedLangRef.current);

        const matchTrackIndex = (tracks: any[]): number | undefined => {
          const found = tracks.find((t: any) => {
            const l = String(t?.lang || "").trim().toLowerCase();
            const n = String(t?.name || "").trim().toLowerCase();
            return (
              l === lockedOpt.iso ||
              l.startsWith(lockedOpt.iso) ||
              n.includes(lockedOpt.shortLabel.toLowerCase()) ||
              (lockedOpt.iso === "hi" &&
                (l === "hin" || l === "urd" || n.includes("hindi") || n.includes("हिन्दी") || n.includes("urdu")))
            );
          });
          return typeof found?.index === "number" ? found.index : undefined;
        };

        if (Array.isArray(data.data.audio)) {
          hd4uTracksRef.current = data.data.audio;
        }

        if (
          win &&
          isAudioLocked &&
          (evName === "ready" ||
            evName === "loaded" ||
            evName === "tracks" ||
            evName === "play" ||
            evName === "qualitychange" ||
            evName === "sourcechange")
        ) {
          const idx = matchTrackIndex(hd4uTracksRef.current);
          sendHdPlay4uAudioCommand(win, lockedOpt.iso, `vybe-${evName}-${Date.now()}`, idx);

          if (evName === "tracks" && Array.isArray(data.data.audio)) {
            if (idx !== undefined) {
              setSyncStatus(`HDPlay4u Audio Locked: ${lockedOpt.shortLabel}`);
            } else if (data.data.audio.length > 0) {
              const avail = data.data.audio.map((t: any) => t.name || t.lang).filter(Boolean).join(", ");
              setSyncStatus(
                `This source only has [${avail || "Original"}]. Switch to Vidzee or ScreenScape (MSBOX) if ${lockedOpt.shortLabel} isn't listed.`
              );
            }
          }
        } else if (evName === "audiochange" && isAudioLocked) {
          const activeIso = String(data.data.audio || "").toLowerCase();
          const activeName = String(data.data.name || "").toLowerCase();
          const matchesTarget =
            activeIso.startsWith(lockedOpt.iso) ||
            activeName.includes(lockedOpt.shortLabel.toLowerCase()) ||
            (lockedOpt.iso === "hi" && (activeIso === "hin" || activeName.includes("hindi")));

          const idx = matchTrackIndex(hd4uTracksRef.current);
          if (!matchesTarget && win && idx !== undefined) {
            sendHdPlay4uAudioCommand(win, lockedOpt.iso, `vybe-reassert-${Date.now()}`, idx);
          } else if (matchesTarget) {
            setSyncStatus(
              `HDPlay4u Audio Locked: ${data.data.name || lockedOpt.shortLabel}`
            );
          }
        }
        return;
      }

      if (
        data?.type === "SCREENSCAPE_EMBED_READY" ||
        data?.type === "VIDPLUS_EMBED_READY"
      ) {
        setIsLoadingIframe(false);
        setShowSlowStreamHint(false);
        dispatchAudioPreference();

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
                setSyncStatus(
                  `Audio locked: ${normalizeAudioLanguage(lockedLangRef.current).shortLabel} • Restored ${currentSaved.progressSeconds}s`
                );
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
  }, [numericTmdbId, numericSeason, numericEpisode, selectedServer, isAudioLocked, dispatchAudioPreference]);

  // Cross-browser fullscreen helpers (Desktop, Safari/WebKit, Mobile & CSS viewport fallback)
  const getFullscreenElement = () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      mozFullScreenElement?: Element | null;
      msFullscreenElement?: Element | null;
    };
    return (
      doc.fullscreenElement ||
      doc.webkitFullscreenElement ||
      doc.mozFullScreenElement ||
      doc.msFullscreenElement ||
      null
    );
  };

  // Fullscreen change listener (standard + WebKit/Mozilla/MS vendor events)
  useEffect(() => {
    const handleFullscreenChange = () => {
      const nativeFs = Boolean(getFullscreenElement());
      if (nativeFs) {
        setIsCssFullscreen(false);
        setIsFullscreen(true);
      } else if (!isCssFullscreenRef.current) {
        setIsFullscreen(false);
      }
    };
    const events = [
      "fullscreenchange",
      "webkitfullscreenchange",
      "mozfullscreenchange",
      "MSFullscreenChange",
    ] as const;
    events.forEach((evt) => document.addEventListener(evt, handleFullscreenChange));
    return () => {
      events.forEach((evt) => document.removeEventListener(evt, handleFullscreenChange));
    };
  }, []);

  // Lock page scroll & handle Escape key while CSS viewport fullscreen fallback is active
  useEffect(() => {
    if (!isCssFullscreen) return;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsCssFullscreen(false);
        setIsFullscreen(false);
      }
    };
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
      window.removeEventListener("keydown", handleEsc);
    };
  }, [isCssFullscreen]);

  // Ensure vendor fullscreen attributes exist on the raw iframe DOM node for WebKit/mobile browsers
  useEffect(() => {
    const el = iframeRef.current;
    if (!el) return;
    el.setAttribute("allowfullscreen", "true");
    el.setAttribute("webkitallowfullscreen", "true");
    el.setAttribute("mozallowfullscreen", "true");
  }, [embedUrl, reloadKey]);

  const handleToggleFullscreen = () => {
    const container = document.getElementById("screenscape-player-container") as
      | (HTMLElement & {
          webkitRequestFullscreen?: () => Promise<void> | void;
          mozRequestFullScreen?: () => Promise<void> | void;
          msRequestFullscreen?: () => Promise<void> | void;
        })
      | null;
    if (!container) return;

    const activateCssFullscreen = () => {
      setIsCssFullscreen(true);
      setIsFullscreen(true);
    };

    if (isCssFullscreenRef.current) {
      setIsCssFullscreen(false);
      setIsFullscreen(false);
      return;
    }

    const doc = document as Document & {
      webkitExitFullscreen?: () => Promise<void> | void;
      mozCancelFullScreen?: () => Promise<void> | void;
      msExitFullscreen?: () => Promise<void> | void;
    };

    if (!getFullscreenElement()) {
      const requestFs =
        container.requestFullscreen ||
        container.webkitRequestFullscreen ||
        container.mozRequestFullScreen ||
        container.msRequestFullscreen;

      if (typeof requestFs !== "function") {
        activateCssFullscreen();
        return;
      }

      try {
        Promise.resolve(requestFs.call(container))
          .then(() => {
            // Safari/WebViews sometimes resolve/return undefined without actually entering native fullscreen
            window.setTimeout(() => {
              if (!getFullscreenElement()) {
                activateCssFullscreen();
              } else {
                setIsCssFullscreen(false);
                setIsFullscreen(true);
              }
            }, 120);
          })
          .catch(() => {
            activateCssFullscreen();
          });
      } catch {
        activateCssFullscreen();
      }
    } else {
      const exitFs =
        doc.exitFullscreen ||
        doc.webkitExitFullscreen ||
        doc.mozCancelFullScreen ||
        doc.msExitFullscreen;
      try {
        Promise.resolve(exitFs?.call(doc))
          .then(() => {
            setIsCssFullscreen(false);
            setIsFullscreen(false);
          })
          .catch(() => {
            setIsCssFullscreen(false);
            setIsFullscreen(false);
          });
      } catch {
        setIsCssFullscreen(false);
        setIsFullscreen(false);
      }
    }
  };

  const handleReload = () => {
    setIsLoadingIframe(true);
    setReloadKey((prev) => prev + 1);
  };

  return (
    <div className={`space-y-3.5 select-none ${className}`}>
      {/* Player Container with Integrated Top Audio Selector (stays inside Fullscreen & Theater!) */}
      <div
        id="screenscape-player-container"
        className={
          isCssFullscreen
            ? "fixed inset-0 z-[9999] w-screen h-[100dvh] rounded-none overflow-hidden bg-black flex flex-col"
            : isFullscreen
            ? "relative w-full h-full rounded-none overflow-hidden bg-black flex flex-col"
            : "relative w-full rounded-3xl overflow-hidden bg-black border border-surface-border shadow-2xl flex flex-col"
        }
      >
        {/* In-Player Audio Language & Server Lock Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-zinc-950 border-b border-white/10 text-xs shrink-0 z-20">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-300 shrink-0">
              <Globe className="w-3.5 h-3.5 text-brand-400" />
              <span className="hidden sm:inline">Audio:</span>
            </span>

            {/* Quick 1-Tap Audio Pills in wide Theater / Fullscreen modes */}
            {(isTheaterMode || isFullscreen) && (
              <div className="hidden md:flex items-center gap-1">
                {QUICK_AUDIO_CODES.map((code) => {
                  const opt = normalizeAudioLanguage(code);
                  const active = selectedLanguage === opt.code;
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => handleLanguageChange(opt.code)}
                      className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-all active:scale-95 border whitespace-nowrap ${
                        active
                          ? "bg-brand-600 text-white border-brand-500 shadow-sm"
                          : "bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border-white/10"
                      }`}
                    >
                      {opt.shortLabel}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Full 13-Language Selector inside the video player */}
            <select
              value={selectedLanguage}
              onChange={(e) => handleLanguageChange(e.target.value)}
              aria-label="In-Player Audio Language"
              className="h-7 px-2 rounded-md text-[11px] font-semibold bg-zinc-900 hover:bg-zinc-800 border border-white/15 text-white focus:outline-none focus:ring-1 focus:ring-brand-500 max-w-[140px] sm:max-w-[165px]"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code} className="bg-zinc-950 text-white">
                  {lang.label}
                </option>
              ))}
            </select>

            {/* Strict Audio Lock Pill */}
            <button
              type="button"
              onClick={toggleAudioLock}
              title={
                isAudioLocked
                  ? `Language locked to ${activeLangOption.shortLabel} across episodes & server switches`
                  : "Click to lock audio language"
              }
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wide border transition-colors whitespace-nowrap shrink-0 ${
                isAudioLocked
                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/40"
                  : "bg-zinc-900 text-zinc-400 border-white/10"
              }`}
            >
              {isAudioLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
              <span>{isAudioLocked ? `Locked: ${activeLangOption.shortLabel}` : "Unlocked"}</span>
            </button>
          </div>

          {/* Compact Player-Side Server & Fullscreen Actions */}
          <div className="flex items-center gap-1.5 ml-auto shrink-0">
            <div className="flex items-center gap-1">
              {visibleServers.map((server) => {
                const isActive = effectiveServer === server.url;
                return (
                  <button
                    key={`hud-${server.id}`}
                    type="button"
                    onClick={() => {
                      userSwitchedServerRef.current = true;
                      setSelectedServer(server.url);
                    }}
                    className={`h-7 px-2 rounded-md text-[10px] font-semibold border transition-colors whitespace-nowrap ${
                      isActive
                        ? "bg-zinc-100 text-zinc-950 border-white"
                        : "bg-zinc-900 text-zinc-300 border-white/10 hover:bg-zinc-800"
                    }`}
                  >
                    {server.id === "animesalt"
                      ? "AnimeSalt"
                      : server.id === "hdplay4u"
                      ? "HDHub"
                      : server.id === "vidlink"
                      ? "VidLink"
                      : server.id === "vidzee"
                      ? "Vidzee"
                      : "ScreenScape"}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleToggleFullscreen}
              aria-label={isFullscreen ? "Exit Fullscreen" : "Fullscreen Player"}
              className="h-7 w-7 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-zinc-200 flex items-center justify-center transition-colors shrink-0"
            >
              {isFullscreen ? <Minimize className="w-3.5 h-3.5" /> : <Maximize className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Pure 16:9 / Theater / Fullscreen Video Viewport (absolute iframe guarantees 100% fill on mobile & desktop) */}
        <div
          className={`relative w-full overflow-hidden bg-black ${
            isFullscreen
              ? "flex-1 min-h-0"
              : isTheaterMode
              ? "aspect-[21/9] max-h-[82vh]"
              : "aspect-video"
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
              {/* Fast Transient Loading Cover (max 1.8s) */}
              {isLoadingIframe && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/90 space-y-2.5 p-4 text-center pointer-events-none">
                  <Loader2 className="w-7 h-7 text-brand-400 animate-spin" />
                  <p className="text-xs text-gray-300 font-mono tracking-wide">
                    Starting {activeLangOption.shortLabel} stream...
                  </p>
                </div>
              )}

              {/* Non-blocking Quick Failover Pill if external server takes > 2.8s */}
              {showSlowStreamHint && (
                <button
                  type="button"
                  onClick={() => {
                    const nextSrv = getFastBackupServer();
                    if (nextSrv.url === "__animesalt_mirror__") {
                      setUseAnimeSaltMirror(true);
                    } else {
                      userSwitchedServerRef.current = true;
                      setSelectedServer(nextSrv.url);
                    }
                    setShowSlowStreamHint(false);
                  }}
                  className="absolute bottom-14 right-3 z-20 px-3 py-1.5 rounded-full bg-brand-600/95 hover:bg-brand-500 text-white text-[11px] font-semibold shadow-lg border border-white/15 transition-colors"
                >
                  Slow server? Switch to {getFastBackupServer().label} &rarr;
                </button>
              )}

              {/* AnimeSalt Upstream Error / Loading Guard */}
              {effectiveServer === ANIMESALT_PLAYER_BASE_URL && animeSaltError ? (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-6 text-center bg-black/95 space-y-3">
                  <AlertTriangle className="w-7 h-7 text-amber-400" />
                  <p className="text-xs text-zinc-200 max-w-md">{animeSaltError}</p>
                  {!isSyntheticAnimeSaltId && (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => {
                        userSwitchedServerRef.current = true;
                        setSelectedServer(VIDZEE_PLAYER_BASE_URL);
                      }}
                    >
                      Try Vidzee / ScreenScape Backup
                    </Button>
                  )}
                </div>
              ) : embedUrl ? (
                /* Stream Iframe */
                <iframe
                  ref={iframeRef}
                  key={`${embedUrl}-${reloadKey}`}
                  src={embedUrl}
                  title={`Watch ${title} - ${activeLangOption.shortLabel} Stream`}
                  width="100%"
                  height="100%"
                  frameBorder="0"
                  allowFullScreen
                  referrerPolicy="origin"
                  allow="autoplay *; fullscreen *; picture-in-picture *; encrypted-media *; accelerometer *; gyroscope *; clipboard-write *"
                  onLoad={() => {
                    iframeLoadedRef.current = true;
                    setIsLoadingIframe(false);
                    setShowSlowStreamHint(false);
                    dispatchAudioPreference();
                  }}
                  className="absolute inset-0 w-full h-full border-0 block"
                />
              ) : null}
            </>
          )}
        </div>
      </div>

      {/* Audio Lock & Multi-Audio Stream Tip Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 px-4 rounded-2xl bg-gradient-to-r from-amber-500/15 via-surface to-brand-500/10 border border-amber-600/30 dark:border-amber-500/30 text-xs animate-fadeIn">
        <div className="flex items-start sm:items-center gap-2.5">
          <span className="text-base shrink-0 mt-0.5 sm:mt-0">🎧</span>
          <div className="space-y-0.5 leading-snug">
            <span className="font-bold text-amber-800 dark:text-amber-300">
              Audio Lock Active ({activeLangOption.shortLabel}):
            </span>
            <span className="text-foreground-muted ml-1.5">
              {effectiveServer === ANIMESALT_PLAYER_BASE_URL ? (
                <>
                  Streaming via <strong className="text-foreground">AnimeSalt Hindi Dub</strong> — playing the dedicated <strong className="text-foreground">{activeLangOption.shortLabel}</strong> dubbed source directly.{animeSaltMirrorUrl ? <> Having trouble? <button type="button" onClick={() => setUseAnimeSaltMirror((v) => !v)} className="underline text-brand-400 hover:text-brand-300 font-semibold ml-1">{useAnimeSaltMirror ? "Switch back to AbyssPlayer" : "Try Mirror Server"}</button></> : null}
                </>
              ) : effectiveServer === HDPLAY4U_PLAYER_BASE_URL ? (
                <>
                  Streaming via <strong className="text-foreground">HDHub / HDPlay4u HLS</strong> — automatically forcing <strong className="text-foreground">{activeLangOption.shortLabel}</strong> track when available on stream. Switch to <strong className="text-foreground">ScreenScape</strong> or <strong className="text-foreground">Vidzee</strong> anytime from the player bar.
                </>
              ) : (
                <>
                  URL &amp; session stay locked to {activeLangOption.shortLabel} across episodes. {imdbId ? <>Try <strong className="text-foreground">HDHub</strong> for multi-audio HLS with automatic {activeLangOption.shortLabel} track selection, or on ScreenScape&apos;s <strong className="text-foreground">Sealx</strong> click inside the video &rarr; <strong className="text-foreground">MSBOX &rarr; Hindi 720p</strong>.</> : <>On ScreenScape&apos;s default <strong className="text-foreground">Sealx</strong> server, click <strong className="text-foreground">Sealx</strong> inside the video &rarr; pick <strong className="text-foreground">MSBOX &rarr; Hindi 720p</strong> (or <strong className="text-foreground">FOGS / Elite</strong>), or try <strong className="text-foreground">Vidzee</strong>.</>}
                </>
              )}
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
            {visibleServers.map((server) => {
              const isActive = effectiveServer === server.url;
              return (
                <button
                  key={server.id}
                  type="button"
                  onClick={() => {
                    userSwitchedServerRef.current = true;
                    setSelectedServer(server.url);
                  }}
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
