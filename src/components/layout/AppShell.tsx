"use client";

import React, { useState } from "react";
import { Navbar } from "./Navbar";
import { Sidebar } from "./Sidebar";
import { MobileNav } from "./MobileNav";
import { Footer } from "./Footer";
import { FloatingSurpriseButton } from "@/components/media/FloatingSurpriseButton";
import { cn } from "@/lib/utils";

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  React.useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("vybe_sidebar_open");
      if (saved !== null) {
        setIsSidebarOpen(saved === "true");
      } else {
        // Expanded by default on large desktops, compact rail on laptop/tablet
        setIsSidebarOpen(window.innerWidth >= 1280);
      }
    }
  }, []);

  const toggleSidebar = () => {
    setIsSidebarOpen((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        localStorage.setItem("vybe_sidebar_open", String(next));
      }
      return next;
    });
  };

  const closeSidebarMobile = () => {
    setIsSidebarOpen(false);
  };

  return (
    <div className="flex flex-col min-h-screen w-full max-w-full overflow-x-clip">
      {/* Top Navbar */}
      <Navbar onToggleSidebar={toggleSidebar} isSidebarOpen={isSidebarOpen} />

      {/* Main Layout Area */}
      <div className="flex flex-1 relative min-w-0 w-full">
        {/* Sidebar (Desktop Rail / Drawer + Mobile Overlay) */}
        <Sidebar isOpen={isSidebarOpen} onClose={closeSidebarMobile} />

        {/* Content Pane offset smoothly by sidebar width */}
        <div
          className={cn(
            "flex-1 flex flex-col min-w-0 transition-all duration-300 ease-in-out w-full",
            isSidebarOpen ? "md:ml-60" : "md:ml-20"
          )}
        >
          <main className="flex-1 max-w-[1920px] 2xl:max-w-[2100px] 3xl:max-w-[2400px] mx-auto px-3.5 sm:px-6 md:px-8 2xl:px-12 pb-16 pt-3 md:pt-5 w-full min-w-0">
            {children}
            <Footer />
          </main>
        </div>
      </div>

      {/* Mobile Navigation Dock */}
      <MobileNav />

      {/* Interactive Floating Surprise Me Action Button */}
      <FloatingSurpriseButton />
    </div>
  );
}
