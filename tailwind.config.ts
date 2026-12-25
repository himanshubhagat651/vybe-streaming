import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class", '[data-theme="dark"]'],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    screens: {
      xs: "480px",
      sm: "640px",
      md: "768px",
      lg: "1024px",
      xl: "1280px",
      "2xl": "1536px",
      "3xl": "1920px",
      "4k": "2560px",
    },
    extend: {
      colors: {
        background: "var(--background)",
        surface: "var(--surface)",
        "surface-hover": "var(--surface-hover)",
        "surface-border": "var(--surface-border)",
        foreground: "var(--foreground)",
        "foreground-muted": "var(--foreground-muted)",
        brand: {
          50: "#fef2f2",
          100: "#fee2e2",
          200: "#fecaca",
          300: "#fca5a5",
          400: "#f87171",
          500: "#ef4444",
          600: "#dc2626",
          700: "#b91c1c",
          800: "#991b1b",
          900: "#7f1d1d",
          accent: "var(--accent)",
          "accent-hover": "var(--accent-hover)",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        heading: ["var(--font-display)", "var(--font-sans)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "var(--font-sans)", "system-ui", "sans-serif"],
      },
      aspectRatio: {
        poster: "2 / 3",
        backdrop: "16 / 9",
        cinema: "21 / 9",
      },
      maxWidth: {
        "8xl": "90rem",
        "9xl": "105rem",
        "10xl": "120rem",
      },
      keyframes: {
        shimmer: {
          "100%": {
            transform: "translateX(100%)",
          },
        },
        fadeIn: {
          from: { opacity: "0", transform: "translate3d(0, 8px, 0)" },
          to: { opacity: "1", transform: "translate3d(0, 0, 0)" },
        },
        backdropFade: {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        panelReveal: {
          from: { opacity: "0", transform: "scale(0.96) translate3d(0, 12px, 0)" },
          to: { opacity: "1", transform: "scale(1) translate3d(0, 0, 0)" },
        },
        heroSlide: {
          from: { opacity: "0", transform: "translate3d(0, 12px, 0)" },
          to: { opacity: "1", transform: "translate3d(0, 0, 0)" },
        },
        cardSwap: {
          from: { opacity: "0", transform: "scale(0.985) translate3d(0, 6px, 0)" },
          to: { opacity: "1", transform: "scale(1) translate3d(0, 0, 0)" },
        },
        rippleOut: {
          from: { opacity: "0.35", transform: "scale(0)" },
          to: { opacity: "0", transform: "scale(2.4)" },
        },
        scaleUp: {
          from: { opacity: "0", transform: "scale(0.96) translateY(6px)" },
          to: { opacity: "1", transform: "scale(1) translateY(0)" },
        },
        pulseGlow: {
          "0%, 100%": { opacity: "0.35", transform: "scale(1)" },
          "50%": { opacity: "0.6", transform: "scale(1.05)" },
        },
      },
      animation: {
        shimmer: "shimmer 2s infinite linear",
        fadeIn: "fadeIn 0.35s cubic-bezier(0.22, 1, 0.36, 1) forwards",
        backdropFade: "backdropFade 0.22s ease-out forwards",
        panelReveal: "panelReveal 0.28s cubic-bezier(0.22, 1, 0.36, 1) forwards",
        heroSlide: "heroSlide 0.42s cubic-bezier(0.22, 1, 0.36, 1) forwards",
        cardSwap: "cardSwap 0.32s cubic-bezier(0.22, 1, 0.36, 1) forwards",
        rippleOut: "rippleOut 0.48s cubic-bezier(0.22, 1, 0.36, 1) forwards",
        scaleUp: "scaleUp 0.3s cubic-bezier(0.22, 1, 0.36, 1) forwards",
        pulseGlow: "pulseGlow 4s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
