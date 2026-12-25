"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter, usePathname } from "next/navigation";
import type { SurpriseType, SurpriseScope } from "@/components/media/SurpriseMeModal";
import {
  Search,
  Sun,
  Moon,
  Menu,
  Bookmark,
  History,
  SlidersHorizontal,
  X,
  PlayCircle,
  Star,
  Film,
  Tv,
  LogIn,
  LogOut,
  Globe,
  Check,
  ChevronDown,
  Sparkles,
  Dices,
} from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { useUserData } from "@/context/UserDataContext";
import { fetchSearch } from "@/lib/metadata/client";
import { MediaItem, SupportedLanguage } from "@/lib/types";
import { ALL_GENRES } from "@/lib/genres";
import { SmartImage } from "@/components/ui/SmartImage";
import { cn } from "@/lib/utils";

const SurpriseMeModal = dynamic(
  () => import("@/components/media/SurpriseMeModal").then((m) => m.SurpriseMeModal),
  { ssr: false }
);

interface NavbarProps {
  onToggleSidebar?: () => void;
  isSidebarOpen?: boolean;
}

export function Navbar({ onToggleSidebar }: NavbarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { theme, toggleTheme, setTheme } = useTheme();
  const {
    user,
    isAuthenticated,
    configStatus,
    openAuthModal,
    signOut,
    updateProfile,
  } = useAuth();
  const { watchlist, continueWatching } = useUserData();

  const [searchQuery, setSearchQuery] = useState("");
  const [autocompleteResults, setAutocompleteResults] = useState<MediaItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);

  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isGenreOpen, setIsGenreOpen] = useState(false);
  const [isSearchOpenMobile, setIsSearchOpenMobile] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isSurpriseOpen, setIsSurpriseOpen] = useState(false);
  const [surprisePreset, setSurprisePreset] = useState<{
    type: SurpriseType;
    scope: SurpriseScope;
    genre: string;
    label?: string;
  }>({ type: "all", scope: "world", genre: "all" });

  const openContextualSurprise = () => {
    let type: SurpriseType = "all";
    let scope: SurpriseScope = "world";
    let genre = "all";
    const labels: string[] = [];

    const searchParams =
      typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    const homeCtx =
      typeof window !== "undefined" ? (window as any).__vybeSuggestContext : null;

    if (pathname.startsWith("/anime")) {
      scope = "asian";
      genre = "anime";
      labels.push("Anime");
    } else if (pathname.startsWith("/movie/") || pathname.startsWith("/watch/movie")) {
      type = "movie";
      labels.push("Movies");
    } else if (pathname.startsWith("/tv/") || pathname.startsWith("/watch/tv") || pathname === "/series" || pathname === "/tv") {
      type = "tv";
      labels.push("TV Series");
    } else if (pathname === "/browse" && searchParams) {
      const t = searchParams.get("type");
      const r = (searchParams.get("region") || "").toUpperCase();
      const g = (searchParams.get("genre") || "all").toLowerCase();

      if (t === "movie") {
        type = "movie";
        labels.push("Movies");
      } else if (t === "tv") {
        type = "tv";
        labels.push("TV Series");
      }
      if (r === "IN") {
        scope = "india";
        labels.push("Indian Cinema");
      } else if (r === "KR" || r === "JP") {
        scope = "asian";
        labels.push(r === "KR" ? "Korean" : "Anime / Japan");
      } else if (r === "US" || r === "GB") {
        scope = "hollywood";
        labels.push("Hollywood");
      }
      if (g && g !== "all") {
        genre = g;
        if (g === "anime") scope = "asian";
        labels.push(g.charAt(0).toUpperCase() + g.slice(1));
      }
    } else if (pathname === "/" && homeCtx) {
      if (homeCtx.genre && homeCtx.genre !== "all") {
        genre = homeCtx.genre;
        if (genre === "anime") scope = "asian";
        labels.push(genre.charAt(0).toUpperCase() + genre.slice(1));
      }
    }

    setSurprisePreset({
      type,
      scope,
      genre,
      label: labels.length > 0 ? labels.join(" • ") : undefined,
    });
    setIsSurpriseOpen(true);
  };

  const profileRef = useRef<HTMLDivElement>(null);
  const genreDropdownRef = useRef<HTMLDivElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (e.key === "/" && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (e.key === "Escape") {
        setShowDropdown(false);
        setIsGenreOpen(false);
        searchInputRef.current?.blur();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      const next = window.scrollY > 20;
      setIsScrolled((prev) => (prev === next ? prev : next));
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Debounced search for live autocomplete with race-condition cancellation
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setAutocompleteResults([]);
      setIsSearching(false);
      setShowDropdown(false);
      return;
    }

    let isCancelled = false;
    setIsSearching(true);
    setShowDropdown(true);

    const timer = setTimeout(async () => {
      try {
        const data = await fetchSearch(trimmed, "all", 1);
        if (!isCancelled) {
          setAutocompleteResults((data.results || []).slice(0, 6));
          setShowDropdown(true);
        }
      } catch {
        if (!isCancelled) {
          setAutocompleteResults([]);
        }
      } finally {
        if (!isCancelled) {
          setIsSearching(false);
        }
      }
    }, 260);

    return () => {
      isCancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  // Click outside listener for search & profile
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setIsProfileOpen(false);
      }
      if (genreDropdownRef.current && !genreDropdownRef.current.contains(e.target as Node)) {
        setIsGenreOpen(false);
      }
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      setShowDropdown(false);
      router.push(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
      setIsSearchOpenMobile(false);
    }
  };

  const handleLanguageChange = async (lang: SupportedLanguage) => {
    if (user) {
      await updateProfile({ preferredLanguage: lang });
    }
  };

  return (
    <header
      className={`sticky top-0 z-40 w-full transition-colors duration-200 ${
        isScrolled
          ? "bg-background border-b border-surface-border shadow-md"
          : "bg-gradient-to-b from-background to-transparent"
      }`}
    >
      <div className="flex items-center justify-between h-16 px-3.5 sm:px-6 md:px-8 2xl:px-12 max-w-[1920px] 2xl:max-w-[2100px] 3xl:max-w-[2400px] mx-auto gap-2 md:gap-4">
        {/* Left: Sidebar toggle, Brand Logo & Compact Upper Navigation Tabs */}
        <div className="flex items-center gap-2 xl:gap-4 shrink-0">
          <button
            onClick={onToggleSidebar}
            aria-label="Toggle Navigation Sidebar"
            className="p-2 rounded-xl text-foreground-muted hover:text-foreground hover:bg-surface-hover transition-colors hidden md:flex items-center justify-center"
          >
            <Menu className="w-5 h-5" />
          </button>

          <Link href="/" className="flex items-center gap-2.5 group mr-1">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-500 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-brand-500/25 group-hover:scale-105 transition-transform">
              <PlayCircle className="w-5 h-5" />
            </div>
            <div className="flex flex-col">
              <span className="text-xl font-black tracking-tight bg-gradient-to-r from-foreground via-foreground to-brand-400 bg-clip-text text-transparent leading-none font-sans">
                VYBE
              </span>
              <span className="text-[10px] tracking-widest text-brand-400 font-semibold uppercase leading-none mt-0.5">
                STREAM
              </span>
            </div>
          </Link>

          {/* Upper Tab Navigation (Visible xl+ so Search bar never gets crushed on laptops) */}
          <nav className="hidden xl:flex items-center gap-1 whitespace-nowrap">
            <Link
              href="/browse?type=movie"
              className="px-2.5 py-1.5 rounded-xl text-xs font-semibold text-foreground-muted hover:text-foreground hover:bg-surface-hover transition-colors"
            >
              Movies
            </Link>
            <Link
              href="/browse?type=tv"
              className="px-2.5 py-1.5 rounded-xl text-xs font-semibold text-foreground-muted hover:text-foreground hover:bg-surface-hover transition-colors"
            >
              TV Series
            </Link>
            <Link
              href="/anime"
              className="px-2.5 py-1.5 rounded-xl text-xs font-semibold text-foreground-muted hover:text-foreground hover:bg-surface-hover transition-colors"
            >
              Anime
            </Link>

            {/* 🇮🇳 Indian Cinema Upper Tab */}
            <Link
              href="/browse?region=IN"
              className="px-2.5 py-1.5 rounded-xl text-xs font-semibold text-amber-400/90 hover:text-amber-300 hover:bg-amber-500/10 transition-colors flex items-center gap-1 border border-amber-500/20"
            >
              <span>🇮🇳 Indian</span>
            </Link>

            {/* GENRES Upper Tab with Interactive Popover */}
            <div className="relative" ref={genreDropdownRef}>
              <button
                type="button"
                onClick={() => setIsGenreOpen(!isGenreOpen)}
                className={cn(
                  "flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all",
                  isGenreOpen
                    ? "bg-brand-600/20 text-brand-400 border border-brand-500/40 shadow-sm"
                    : "text-foreground-muted hover:text-foreground hover:bg-surface-hover"
                )}
              >
                <Sparkles className="w-3.5 h-3.5 text-brand-400" />
                <span>Genres</span>
                <ChevronDown
                  className={cn(
                    "w-3.5 h-3.5 transition-transform duration-200",
                    isGenreOpen && "rotate-180 text-brand-400"
                  )}
                />
              </button>

              {/* Genres Popover Menu */}
              {isGenreOpen && (
                <div className="absolute top-11 left-0 w-80 sm:w-96 p-3.5 rounded-3xl glass-panel shadow-2xl border border-surface-border bg-surface z-50 animate-fadeIn space-y-2">
                  <div className="flex items-center justify-between px-2 pb-2 border-b border-surface-border/60">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-brand-400" />
                      <span className="text-xs font-bold text-foreground font-mono uppercase tracking-wider">
                        Browse By Genre
                      </span>
                    </div>
                    <Link
                      href="/browse"
                      onClick={() => setIsGenreOpen(false)}
                      className="text-[11px] font-semibold text-brand-400 hover:text-brand-300"
                    >
                      View All &rarr;
                    </Link>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 max-h-80 overflow-y-auto no-scrollbar pt-1">
                    {ALL_GENRES.map((genre) => (
                      <Link
                        key={genre.id}
                        href={
                          genre.slug === "all"
                            ? "/browse"
                            : `/browse?genre=${genre.slug}`
                        }
                        onClick={() => setIsGenreOpen(false)}
                        className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-surface-hover transition-colors group"
                      >
                        <span className="text-lg shrink-0 group-hover:scale-110 transition-transform">
                          {genre.icon}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-foreground group-hover:text-brand-400 truncate">
                            {genre.name}
                          </p>
                          <p className="text-[10px] text-foreground-muted truncate">
                            {genre.description}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </nav>
        </div>

        {/* Center: Wide, Generous Search Bar with Autocomplete Dropdown (Desktop & Tablet) */}
        <div className="hidden md:flex flex-1 min-w-[240px] max-w-md xl:max-w-lg mx-2 xl:mx-4 relative" ref={searchContainerRef}>
          <form onSubmit={handleSearchSubmit} className="relative w-full">
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => {
                if (searchQuery.trim().length >= 2) setShowDropdown(true);
              }}
              placeholder="Search movies, series..."
              className="w-full h-10 pl-10 pr-24 2xl:pr-32 rounded-full bg-surface border border-surface-border text-sm text-foreground placeholder:text-foreground-muted focus:outline-none focus:ring-2 focus:ring-brand-500/40 focus:border-brand-500 transition-all shadow-inner"
            />
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground-muted pointer-events-none" />
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
              {searchQuery.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setAutocompleteResults([]);
                    setShowDropdown(false);
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="p-1 rounded-full text-foreground-muted hover:text-foreground hover:bg-surface-hover"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <kbd className="hidden 2xl:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono text-foreground-muted/70 bg-surface-hover rounded border border-surface-border">
                ⌘K
              </kbd>
              <button
                type="submit"
                aria-label="Submit search"
                className="h-7 px-3 text-xs font-semibold rounded-full bg-brand-600 text-white hover:bg-brand-700 transition-colors"
              >
                Search
              </button>
            </div>
          </form>

          {/* Autocomplete Dropdown Popover */}
          {showDropdown && searchQuery.trim().length >= 2 && (
            <div className="absolute top-12 inset-x-0 rounded-2xl bg-surface shadow-2xl border border-surface-border p-2 z-50">
              <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-foreground-muted/60 border-b border-surface-border/60 flex items-center justify-between">
                <span>{isSearching ? "Searching..." : "Top Matches"}</span>
                {autocompleteResults.length > 0 && (
                  <span className="text-brand-400">{autocompleteResults.length} shown</span>
                )}
              </div>

              {isSearching && autocompleteResults.length === 0 ? (
                <div className="py-6 text-center text-xs text-foreground-muted">
                  Searching catalog for &ldquo;{searchQuery.trim()}&rdquo;...
                </div>
              ) : autocompleteResults.length > 0 ? (
                <>
                  <div className="py-1 space-y-1 max-h-80 overflow-y-auto">
                    {autocompleteResults.map((item) => (
                      <Link
                        key={item.id}
                        href={`/watch/${item.type}/${item.tmdbId}`}
                        onClick={() => setShowDropdown(false)}
                        className="flex items-center gap-3 p-2 rounded-xl hover:bg-surface-hover transition-colors group"
                      >
                        <div className="w-9 h-12 rounded-lg bg-surface-hover shrink-0 overflow-hidden">
                          <SmartImage
                            posterUrl={item.posterUrl}
                            backdropUrl={item.backdropUrl}
                            alt={item.title}
                            priority={true}
                            className="w-full h-full object-cover"
                            fallback={
                              <div className="w-full h-full flex items-center justify-center">
                                {item.type === "tv" ? <Tv className="w-4 h-4 text-foreground-muted" /> : <Film className="w-4 h-4 text-foreground-muted" />}
                              </div>
                            }
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] uppercase font-mono font-bold text-brand-400">
                              {item.type === "tv" ? "TV" : "Movie"}
                            </span>
                            {item.rating > 0 && (
                              <span className="flex items-center gap-0.5 text-[10px] text-amber-400 font-semibold">
                                <Star className="w-2.5 h-2.5 fill-current" />
                                {item.rating.toFixed(1)}
                              </span>
                            )}
                            {item.releaseYear && (
                              <span className="text-[10px] text-foreground-muted">{item.releaseYear}</span>
                            )}
                          </div>
                          <p className="text-sm font-semibold text-foreground truncate group-hover:text-brand-400">
                            {item.title}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleSearchSubmit}
                    className="w-full py-2 text-center text-xs font-semibold text-brand-400 hover:text-brand-300 border-t border-surface-border/60 mt-1 block"
                  >
                    See all results for &ldquo;{searchQuery}&rdquo; &rarr;
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleSearchSubmit}
                  className="w-full py-4 px-3 text-center text-xs font-semibold text-foreground-muted hover:text-brand-400 transition-colors"
                >
                  No instant preview matches — Press Enter or click to search full catalog &amp; torrents for &ldquo;{searchQuery.trim()}&rdquo; &rarr;
                </button>
              )}
            </div>
          )}
        </div>

        {/* Right: Actions, Theme Switcher & Profile Dropdown */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          {/* Mobile Search Toggle */}
          <button
            onClick={() => setIsSearchOpenMobile(!isSearchOpenMobile)}
            className="md:hidden p-2 rounded-xl text-foreground-muted hover:text-foreground hover:bg-surface-hover transition-colors"
            aria-label="Open search bar"
          >
            {isSearchOpenMobile ? <X className="w-5 h-5" /> : <Search className="w-5 h-5" />}
          </button>

          {/* IMDb Surprise Me Button (Responsive: Icon on mobile, Pill on tablet/desktop) */}
          <button
            type="button"
            onClick={openContextualSurprise}
            title="Surprise Me (IMDb Top Recommendations)"
            aria-label="Surprise Me"
            className="flex items-center gap-1.5 p-2 sm:px-3 sm:py-1.5 rounded-xl sm:rounded-full bg-brand-600/15 hover:bg-brand-600/25 text-brand-300 border border-brand-500/30 text-xs font-semibold transition-colors"
          >
            <Dices className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="hidden lg:inline">Surprise Me</span>
          </button>

          {/* Theme Switcher Toggle */}
          <button
            onClick={() => {
              const next = theme === "dark" ? "light" : "dark";
              toggleTheme();
              if (user) {
                updateProfile({ preferredTheme: next });
              }
            }}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            className="p-2 rounded-xl text-foreground-muted hover:text-foreground hover:bg-surface-hover transition-colors"
          >
            {theme === "dark" ? (
              <Sun className="w-5 h-5 text-amber-400 hover:rotate-45 transition-transform" />
            ) : (
              <Moon className="w-5 h-5 text-indigo-500 hover:-rotate-12 transition-transform" />
            )}
          </button>

          {/* User Profile / Sign In Menu */}
          {isAuthenticated && user ? (
            <div className="relative" ref={profileRef}>
              <button
                onClick={() => setIsProfileOpen(!isProfileOpen)}
                className="flex items-center gap-2 p-1 rounded-full hover:ring-2 hover:ring-brand-500/50 transition-all"
                aria-label="User Profile Menu"
                aria-expanded={isProfileOpen}
              >
                {user.avatarUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={user.avatarUrl}
                    alt={user.username}
                    className="w-8 h-8 rounded-full object-cover ring-2 ring-brand-500/30"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-brand-600 to-purple-500 flex items-center justify-center text-white text-xs font-bold ring-2 ring-surface-border">
                    {user.username.slice(0, 2).toUpperCase()}
                  </div>
                )}
              </button>

              {/* Profile Dropdown */}
              {isProfileOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl glass-panel shadow-2xl p-2 z-50 animate-fadeIn border border-surface-border bg-surface text-foreground">
                  {/* User Header */}
                  <div className="p-3 border-b border-surface-border/60">
                    <div className="flex items-center gap-3">
                      {user.avatarUrl ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={user.avatarUrl}
                          alt={user.username}
                          className="w-10 h-10 rounded-full object-cover border border-brand-500/40"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-brand-600/20 text-brand-400 flex items-center justify-center font-bold text-sm">
                          {user.username.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-foreground truncate">{user.username}</p>
                        <p className="text-xs text-foreground-muted truncate">{user.email || "No email"}</p>
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-brand-500/10 text-brand-400 mt-0.5">
                          VYBE Member
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Primary Navigation Links */}
                  <div className="py-1">
                    <Link
                      href="/watchlist"
                      onClick={() => setIsProfileOpen(false)}
                      className="flex items-center justify-between px-3 py-2 text-xs font-medium text-foreground-muted hover:text-foreground hover:bg-surface-hover rounded-xl transition-colors"
                    >
                      <div className="flex items-center gap-2.5">
                        <Bookmark className="w-4 h-4 text-brand-400" />
                        <span>My Watchlist</span>
                      </div>
                      {watchlist.length > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-brand-500/20 text-brand-400">
                          {watchlist.length}
                        </span>
                      )}
                    </Link>

                    <Link
                      href="/history"
                      onClick={() => setIsProfileOpen(false)}
                      className="flex items-center justify-between px-3 py-2 text-xs font-medium text-foreground-muted hover:text-foreground hover:bg-surface-hover rounded-xl transition-colors"
                    >
                      <div className="flex items-center gap-2.5">
                        <History className="w-4 h-4 text-indigo-400" />
                        <span>Continue Watching</span>
                      </div>
                      {continueWatching.length > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-400">
                          {continueWatching.length}
                        </span>
                      )}
                    </Link>

                    <Link
                      href="/browse"
                      onClick={() => setIsProfileOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-foreground-muted hover:text-foreground hover:bg-surface-hover rounded-xl transition-colors"
                    >
                      <SlidersHorizontal className="w-4 h-4 text-emerald-400" />
                      <span>Browse All Titles</span>
                    </Link>
                  </div>

                  {/* Preferences Section: Audio Language */}
                  <div className="py-2 px-3 border-t border-surface-border/60">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-foreground-muted mb-1.5">
                      <span className="flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-brand-400" />
                        Audio Language
                      </span>
                      <span className="text-[10px] uppercase font-mono text-brand-400">
                        {user.preferredLanguage}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {(["eng", "hindi", "french"] as SupportedLanguage[]).map((lang) => (
                        <button
                          key={lang}
                          type="button"
                          onClick={() => handleLanguageChange(lang)}
                          className={`py-1 text-[11px] rounded-lg border text-center transition-colors ${
                            user.preferredLanguage === lang
                              ? "bg-brand-600 text-white border-brand-500 font-semibold"
                              : "bg-surface-hover border-surface-border text-foreground-muted hover:text-foreground"
                          }`}
                        >
                          {lang === "eng" ? "English" : lang === "hindi" ? "Hindi" : "French"}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Sign Out Button */}
                  <div className="p-2 border-t border-surface-border/60">
                    <button
                      type="button"
                      onClick={() => {
                        signOut();
                        setIsProfileOpen(false);
                      }}
                      className="w-full flex items-center justify-center gap-1.5 text-xs text-red-400 hover:text-red-300 px-3 py-1.5 rounded-xl hover:bg-red-500/10 transition-colors font-medium"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : configStatus.isConfigured ? (
            <button
              onClick={openAuthModal}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-brand-600 to-indigo-600 hover:from-brand-500 hover:to-indigo-500 text-white text-xs font-semibold shadow-md shadow-brand-500/20 transition-all hover:scale-105"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Mobile Search Overlay Bar with Live Autocomplete */}
      {isSearchOpenMobile && (
        <div className="md:hidden px-4 py-3 bg-surface border-b border-surface-border space-y-2.5">
          <form onSubmit={handleSearchSubmit} className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search movies, TV shows..."
              autoFocus
              className="w-full h-11 pl-10 pr-24 rounded-xl bg-background border border-surface-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground-muted pointer-events-none" />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setAutocompleteResults([]);
                }}
                aria-label="Clear mobile search"
                className="absolute right-20 top-1/2 -translate-y-1/2 p-1.5 text-foreground-muted hover:text-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <button
              type="submit"
              className="absolute right-2 top-1/2 -translate-y-1/2 h-8 px-3 text-xs font-semibold rounded-lg bg-brand-600 text-white"
            >
              Search
            </button>
          </form>

          {searchQuery.trim().length >= 2 && (
            <div className="rounded-xl bg-background border border-surface-border divide-y divide-surface-border/60 max-h-72 overflow-y-auto">
              {isSearching && autocompleteResults.length === 0 ? (
                <div className="py-4 text-center text-xs text-foreground-muted">
                  Searching for &ldquo;{searchQuery.trim()}&rdquo;...
                </div>
              ) : autocompleteResults.length > 0 ? (
                <>
                  {autocompleteResults.map((item) => (
                    <Link
                      key={item.id}
                      href={`/watch/${item.type}/${item.tmdbId}`}
                      onClick={() => {
                        setIsSearchOpenMobile(false);
                        setShowDropdown(false);
                      }}
                      className="flex items-center gap-3 p-2.5 hover:bg-surface-hover transition-colors"
                    >
                      <div className="w-8 h-11 rounded-md bg-surface-hover shrink-0 overflow-hidden">
                        <SmartImage
                          posterUrl={item.posterUrl}
                          backdropUrl={item.backdropUrl}
                          alt={item.title}
                          priority={true}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-foreground truncate">{item.title}</p>
                        <p className="text-[10px] text-foreground-muted">
                          {item.type === "tv" ? "TV Series" : "Movie"}
                          {item.releaseYear ? ` • ${item.releaseYear}` : ""}
                          {item.rating > 0 ? ` • ★ ${item.rating.toFixed(1)}` : ""}
                        </p>
                      </div>
                    </Link>
                  ))}
                  <button
                    type="button"
                    onClick={handleSearchSubmit}
                    className="w-full py-2.5 text-center text-xs font-semibold text-brand-400"
                  >
                    View all results for &ldquo;{searchQuery.trim()}&rdquo; &rarr;
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleSearchSubmit}
                  className="w-full py-3 px-3 text-center text-xs text-brand-400 font-semibold"
                >
                  Tap to search full catalog &amp; torrents for &ldquo;{searchQuery.trim()}&rdquo; &rarr;
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {isSurpriseOpen && (
        <SurpriseMeModal
          isOpen={isSurpriseOpen}
          onClose={() => setIsSurpriseOpen(false)}
          initialType={surprisePreset.type}
          initialScope={surprisePreset.scope}
          initialGenre={surprisePreset.genre}
          contextLabel={surprisePreset.label}
        />
      )}
    </header>
  );
}
