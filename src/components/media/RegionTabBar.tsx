"use client";

import React, { useState, useEffect } from "react";
import { Plus, X, Globe, Check, Search, Sparkles } from "lucide-react";
import {
  Region,
  ALL_REGIONS,
  DEFAULT_TAB_CODES,
  INDIAN_LANGUAGES,
  getRegionByCode,
  getStoredTabRegionCodes,
  saveStoredTabRegionCodes,
} from "@/lib/regions";
import { cn } from "@/lib/utils";

interface RegionTabBarProps {
  selectedRegion: string;
  onSelectRegion: (code: string) => void;
  selectedSubLang?: string;
  onSelectSubLang?: (lang: string) => void;
  className?: string;
  title?: string;
}

export function RegionTabBar({
  selectedRegion,
  onSelectRegion,
  selectedSubLang = "all",
  onSelectSubLang,
  className,
  title = "Explore By Region",
}: RegionTabBarProps) {
  const [tabCodes, setTabCodes] = useState<string[]>(DEFAULT_TAB_CODES);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [modalSearch, setModalSearch] = useState("");

  useEffect(() => {
    const loaded = getStoredTabRegionCodes();
    setTabCodes(loaded);
  }, []);

  const handleAddRegion = (code: string) => {
    if (!tabCodes.includes(code)) {
      const next = [...tabCodes, code];
      setTabCodes(next);
      saveStoredTabRegionCodes(next);
    }
    onSelectRegion(code);
    setIsAddModalOpen(false);
    setModalSearch("");
  };

  const handleRemoveTab = (e: React.MouseEvent, code: string) => {
    e.stopPropagation();
    if (code === "all" || code === "IN") return; // Keep core defaults
    const next = tabCodes.filter((c) => c !== code);
    setTabCodes(next);
    saveStoredTabRegionCodes(next);
    if (selectedRegion === code) {
      onSelectRegion("IN");
    }
  };

  const activeRegions = tabCodes
    .map((code) => getRegionByCode(code))
    .filter((r): r is Region => !!r);

  const availableToAdd = ALL_REGIONS.filter(
    (r) =>
      !tabCodes.includes(r.code) &&
      (modalSearch.trim() === "" ||
        r.name.toLowerCase().includes(modalSearch.toLowerCase()) ||
        r.alias?.toLowerCase().includes(modalSearch.toLowerCase()) ||
        r.code.toLowerCase().includes(modalSearch.toLowerCase()))
  );

  return (
    <div className={cn("space-y-3 select-none", className)}>
      {/* Header bar */}
      <div className="flex items-center justify-between px-0.5">
        <h2 className="text-lg md:text-xl font-bold tracking-tight text-foreground">
          {title}
        </h2>

        <button
          onClick={() => setIsAddModalOpen(true)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-surface hover:bg-surface-hover text-foreground-muted hover:text-foreground border border-surface-border transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add country</span>
        </button>
      </div>

      {/* Horizontal Scrollable Region Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar scrollbar-none">
        {activeRegions.map((region) => {
          const isSelected = selectedRegion.toUpperCase() === region.code.toUpperCase();
          const isRemovable = region.code !== "all" && region.code !== "IN";

          return (
            <button
              key={region.code}
              onClick={() => onSelectRegion(region.code)}
              className={cn(
                "group relative inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap vybe-tap border shrink-0",
                isSelected
                  ? "bg-foreground text-background border-foreground font-semibold"
                  : "bg-surface hover:bg-surface-hover text-foreground-muted hover:text-foreground border-surface-border"
              )}
            >
              <span>{region.name}</span>

              {/* Remove Tab Option (For custom added tabs) */}
              {isRemovable && (
                <span
                  onClick={(e) => handleRemoveTab(e, region.code)}
                  title="Remove tab"
                  className={cn(
                    "ml-0.5 p-0.5 rounded-full opacity-50 hover:opacity-100 transition-opacity",
                    isSelected ? "text-background" : "text-foreground-muted"
                  )}
                >
                  <X className="w-3 h-3" />
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Indian Language Filter */}
      {selectedRegion.toUpperCase() === "IN" && onSelectSubLang && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {INDIAN_LANGUAGES.map((lang) => {
            const isSubSelected =
              (selectedSubLang || "all").toLowerCase() === lang.code.toLowerCase();
            return (
              <button
                key={lang.code}
                onClick={() => onSelectSubLang(lang.code)}
                className={cn(
                  "px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap vybe-tap border shrink-0",
                  isSubSelected
                    ? "bg-surface-hover text-foreground border-white/25 font-semibold"
                    : "bg-transparent text-foreground-muted hover:text-foreground border-surface-border hover:bg-surface-hover/50"
                )}
              >
                {lang.name}
              </button>
            );
          })}
        </div>
      )}

      {/* Add Region Modal Dialog */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/85 backdrop-blur-md animate-backdropFade">
          <div className="relative w-full max-w-lg bg-surface border border-surface-border rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] animate-panelReveal">
            {/* Modal Header */}
            <div className="p-5 border-b border-surface-border flex items-center justify-between bg-surface-hover/30">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-brand-500/20 text-brand-400 border border-brand-500/30">
                  <Globe className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-foreground text-base leading-tight">
                    Add Region Content Tab
                  </h3>
                  <p className="text-xs text-foreground-muted mt-0.5">
                    Select a country to discover movies and shows from that region
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-2 rounded-xl text-foreground-muted hover:text-foreground hover:bg-surface-hover transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Search Input */}
            <div className="p-4 border-b border-surface-border/60 bg-surface">
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground-muted" />
                <input
                  type="text"
                  value={modalSearch}
                  onChange={(e) => setModalSearch(e.target.value)}
                  placeholder="Search countries, Bollywood, K-Drama, Anime..."
                  className="w-full h-10 pl-10 pr-4 rounded-xl bg-surface-hover border border-surface-border text-xs text-foreground placeholder:text-foreground-muted/60 focus:outline-none focus:ring-2 focus:ring-brand-500/40"
                  autoFocus
                />
              </div>
            </div>

            {/* Region List */}
            <div className="p-4 overflow-y-auto space-y-2 no-scrollbar max-h-96">
              {availableToAdd.length === 0 ? (
                <div className="py-8 text-center text-xs text-foreground-muted">
                  No additional regions matching your search.
                </div>
              ) : (
                availableToAdd.map((region) => (
                  <button
                    key={region.code}
                    onClick={() => handleAddRegion(region.code)}
                    className="w-full flex items-center justify-between p-3 rounded-2xl bg-surface-hover/50 hover:bg-surface-hover border border-surface-border hover:border-brand-500/40 transition-all text-left group"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">{region.flag}</span>
                      <div>
                        <p className="text-xs font-bold text-foreground group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors">
                          {region.name}
                        </p>
                        {region.alias && (
                          <p className="text-[11px] text-foreground-muted mt-0.5">
                            {region.alias}
                          </p>
                        )}
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 dark:text-brand-400 group-hover:text-brand-700 dark:group-hover:text-brand-300">
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Tab</span>
                    </span>
                  </button>
                ))
              )}
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-surface-border bg-surface-hover/30 flex items-center justify-between text-xs text-foreground-muted">
              <span>Added tabs persist automatically across sessions.</span>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold text-foreground hover:bg-surface-hover"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
