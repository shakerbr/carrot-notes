import type { Metadata } from "next";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import ThemeScript from "@/components/ThemeScript";
import CommandPalette from "@/components/CommandPalette";
import ScrollCarrot from "@/components/ScrollCarrot";
import { SITE } from "@/lib/config";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: `${SITE.name} — ${SITE.tagline}`,
    template: `%s — ${SITE.name}`,
  },
  description:
    "Local-first desktop sticky notes for Linux, Windows, and macOS. Rich visual Markdown editor, inline images, tags, reminders, rollback snapshots, floating windows, and optional Nextcloud/WebDAV or self-hosted sync. Built with Tauri & Rust.",
  metadataBase: new URL(SITE.url),
  openGraph: {
    title: `${SITE.name} — ${SITE.tagline}`,
    description: SITE.subtitle,
    url: SITE.url,
    siteName: SITE.name,
    type: "website",
    images: [
      {
        url: "/assets/screenshots/dashboard-my-notes-light.png",
        width: 1280,
        height: 820,
        alt: "Carrot Notes desktop dashboard and floating sticky notes",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE.name} — ${SITE.tagline}`,
    description: SITE.subtitle,
    images: ["/assets/screenshots/dashboard-my-notes-light.png"],
  },
  icons: {
    icon: "/assets/svg/carrots/carrot-color.svg",
  },
  verification: {
    google: "6-cSstzqnluoIJ18Zhghnsajb0qQLyFYZrTkMZO2hmQ",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <ThemeScript />
        <link rel="stylesheet" href={`/assets/css/main.css?v=${SITE.version}-ui8`} />
      </head>
      <body>
        <Header />
        <main>{children}</main>
        <Footer />
        <CommandPalette />
        <ScrollCarrot />
      </body>
    </html>
  );
}
