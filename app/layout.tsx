import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "./globals.css";
import "./glass-theme.css";
import SkyBackground from "@/components/SkyBackground";
import AuthGate from "@/components/AuthGate";
import { ServiceWorkerRegistrar } from "@/components/ServiceWorkerRegistrar";


export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export const metadata: Metadata = {
  manifest: "/manifest.json",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "Code Blue Atlas" },
  metadataBase: new URL("https://atlas.codebluebank.com"),
  title: "Code Blue — 3D Atlas",
  description: "Interactive 3D Human Anatomy Atlas & Organs Dissection Atelier.",
  openGraph: {
    title: "Code Blue — 3D Atlas",
    description: "Interactive 3D Human Anatomy Atlas & Organs Dissection Atelier.",
    url: "https://atlas.codebluebank.com",
    siteName: "Code Blue — 3D Atlas",
    type: "website",
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "Code Blue — Interactive 3D Human Anatomy & Organs Atelier",
        type: "image/jpeg",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Code Blue — 3D Atlas",
    description: "Interactive 3D Human Anatomy Atlas & Organs Dissection Atelier.",
    images: ["/og-image.jpg"],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const Sky = SkyBackground as any;
  return (
    <html
      lang="en"
      data-theme="dark"
      className="dark"
      suppressHydrationWarning
      style={{
        "--font-inter": "'Inter', system-ui, -apple-system, sans-serif",
        "--font-cairo": "'Cairo', system-ui, -apple-system, sans-serif",
        "--font-orbitron": "'Orbitron', sans-serif",
      } as React.CSSProperties}
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Cairo:wght@400..900&family=DM+Sans:wght@400..700&family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Inter:wght@400..900&family=Plus+Jakarta+Sans:wght@400..700&display=swap"
        />
              <link rel="preload" href="/anatomy/manifest.json" as="fetch" crossOrigin="anonymous" />
        <link rel="preload" href="/draco/draco_decoder.wasm" as="fetch" crossOrigin="anonymous" />
      </head>
      <body className="min-h-screen bg-transparent text-slate-100 antialiased overflow-hidden" suppressHydrationWarning>
        <Script id="theme-sync" strategy="beforeInteractive">{`
          (function () {
            try {
              localStorage.removeItem('sky:manual-mode');
              var saved = localStorage.getItem('codeblue_theme');
              var theme = (saved === 'light' || saved === 'dark') ? saved : 'dark';
              var root = document.documentElement;
              root.dataset.theme = theme;
              if (theme === 'dark') {
                root.classList.add('dark');
                root.classList.remove('light');
              } else {
                root.classList.remove('dark');
                root.classList.add('light');
              }
            } catch (e) {}
          })();
        `}</Script>
        <Sky governorate="القاهرة" showSwitcher={false} />
        <div className="cb-glass" style={{ position: "relative", zIndex: 1 }}>
          <AuthGate>{children}</AuthGate>
        </div>
        <ServiceWorkerRegistrar />
      </body>
    </html>
  );
}
