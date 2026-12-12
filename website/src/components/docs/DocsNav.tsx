"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { DOCS_NAV_SECTIONS, isDocsNavActive } from "@/lib/docs-nav";

export default function DocsNav() {
  const pathname = usePathname();

  return (
    <nav className="docs-nav" aria-label="Documentation">
      {DOCS_NAV_SECTIONS.map((section) => (
        <div key={section.title} className="docs-nav-group">
          <p className="docs-nav-label">{section.title}</p>
          <ul className="docs-nav-list">
            {section.items.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className={
                    isDocsNavActive(pathname, item.href, item.exact)
                      ? "active"
                      : undefined
                  }
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <p className="docs-nav-back">
        <Link href="/">← Back to site</Link>
      </p>
    </nav>
  );
}
