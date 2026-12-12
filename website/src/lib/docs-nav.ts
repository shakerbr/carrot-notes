export interface DocsNavItem {
  href: string;
  label: string;
  exact?: boolean;
}

export interface DocsNavSection {
  title: string;
  items: readonly DocsNavItem[];
}

export const DOCS_NAV_SECTIONS: readonly DocsNavSection[] = [
  {
    title: "Getting Started",
    items: [
      { href: "/docs", label: "Overview", exact: true },
      { href: "/docs/install", label: "Install & First Launch" },
      { href: "/docs/getting-started", label: "Quick Start & UI Tour" },
    ],
  },
  {
    title: "Features & Guides",
    items: [
      { href: "/docs/editor", label: "Editor, Formatting & Images" },
      { href: "/docs/command-palette", label: "Command Palette & Shortcuts" },
      { href: "/docs/backups-and-snapshots", label: "Snapshots, Backups & Data" },
      { href: "/docs/cloud-sync", label: "Sync & Cloud API" },
    ],
  },
  {
    title: "Help",
    items: [{ href: "/docs/faq", label: "FAQ & Troubleshooting" }],
  },
] as const;

export const DOCS_NAV: readonly DocsNavItem[] = DOCS_NAV_SECTIONS.flatMap(
  (section) => section.items
);

export function isDocsNavActive(pathname: string, href: string, exact?: boolean) {
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}
