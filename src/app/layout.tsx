import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Bricolage_Grotesque } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/context/ThemeContext";
import { AuthProvider } from "@/context/AuthContext";
import { UserDataProvider } from "@/context/UserDataContext";
import { AppShell } from "@/components/layout/AppShell";
import { AuthModal } from "@/components/auth/AuthModal";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap",
});

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-display",
  display: "swap",
});

export const metadata: Metadata = {
  title: "VYBE — Premium Movies & TV Shows Streaming",
  description:
    "VYBE is a premier movie and TV-series streaming and discovery platform featuring cinematic dark and light themes, responsive playback, and seamless content discovery.",
  keywords: [
    "VYBE",
    "movies",
    "tv series",
    "streaming",
    "watch online",
    "cinema",
    "entertainment",
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`dark ${plusJakarta.variable} ${bricolage.variable}`}
    >
      <head>
        <link rel="preconnect" href="https://image.tmdb.org" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://image.tmdb.org" />
        <link rel="preconnect" href="https://hdplay4u.net" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://hdplay4u.net" />
        <link rel="preconnect" href="https://animesalt.cx" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://animesalt.cx" />
        <link rel="preconnect" href="https://player.abyssplayer.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://player.abyssplayer.com" />
        <link rel="dns-prefetch" href="https://ravok.buzz" />
        <link rel="preconnect" href="https://web.screenscape.fun" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://web.screenscape.fun" />
        <link rel="preconnect" href="https://player.vidzee.wtf" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://player.vidzee.wtf" />
        <link rel="preconnect" href="https://vidlink.pro" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://vidlink.pro" />
        <link rel="dns-prefetch" href="https://www.youtube-nocookie.com" />
      </head>
      <body className="min-h-screen flex flex-col bg-background text-foreground antialiased font-sans selection:bg-brand-600/25 selection:text-foreground">
        <ThemeProvider>
          <AuthProvider>
            <UserDataProvider>
              <AppShell>{children}</AppShell>
              <AuthModal />
            </UserDataProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
