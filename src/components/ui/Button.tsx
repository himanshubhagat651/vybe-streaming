"use client";

import React, { useState } from "react";
import { cn } from "@/lib/utils";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "glass";
  size?: "sm" | "md" | "lg" | "icon";
  children: React.ReactNode;
}

interface RippleWave {
  id: number;
  x: number;
  y: number;
  size: number;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", onPointerDown, children, ...props }, ref) => {
    const [ripples, setRipples] = useState<RippleWave[]>([]);

    const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
      const btn = e.currentTarget;
      const rect = btn.getBoundingClientRect();
      const waveSize = Math.max(rect.width, rect.height);
      const id = Date.now() + Math.random();
      setRipples((prev) => [
        ...prev.slice(-2),
        {
          id,
          x: e.clientX - rect.left - waveSize / 2,
          y: e.clientY - rect.top - waveSize / 2,
          size: waveSize,
        },
      ]);
      onPointerDown?.(e);
    };

    const baseStyles =
      "relative overflow-hidden inline-flex items-center justify-center font-semibold rounded-lg vybe-tap select-none disabled:opacity-50 disabled:pointer-events-none hover:-translate-y-[0.5px]";

    const variants = {
      primary:
        "bg-brand-600 hover:bg-brand-700 text-white shadow-sm hover:shadow-md",
      secondary:
        "bg-surface-hover hover:bg-black/10 dark:hover:bg-white/10 text-foreground border border-surface-border",
      outline:
        "border border-surface-border hover:bg-surface-hover text-foreground",
      ghost:
        "hover:bg-surface-hover text-foreground-muted hover:text-foreground",
      glass:
        "bg-black/45 hover:bg-black/65 dark:bg-white/15 dark:hover:bg-white/25 text-white border border-white/20",
    };

    const sizes = {
      sm: "h-8 px-3 text-xs gap-1.5",
      md: "h-10 px-4 text-sm gap-2",
      lg: "h-12 px-6 text-base gap-2.5 font-semibold",
      icon: "h-10 w-10 p-0 text-sm",
    };

    return (
      <button
        ref={ref}
        onPointerDown={handlePointerDown}
        className={cn(baseStyles, variants[variant], sizes[size], className)}
        {...props}
      >
        {ripples.map((r) => (
          <span
            key={r.id}
            aria-hidden="true"
            onAnimationEnd={() =>
              setRipples((prev) => prev.filter((item) => item.id !== r.id))
            }
            style={{
              left: r.x,
              top: r.y,
              width: r.size,
              height: r.size,
            }}
            className="pointer-events-none absolute rounded-full bg-current opacity-20 animate-rippleOut"
          />
        ))}
        {children}
      </button>
    );
  }
);

Button.displayName = "Button";
