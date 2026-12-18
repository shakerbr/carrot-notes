import type { Metadata } from "next";
import Link from "next/link";
import ThemeScreenshot from "@/components/ThemeScreenshot";

export const metadata: Metadata = {
  title: "Command Palette & Shortcuts",
  description:
    "Use Carrot Notes' Global Command Palette (Ctrl+K) with scope prefixes and browse the complete keyboard shortcuts reference for Linux, Windows, and macOS.",
};

const PALETTE_SCOPES = [
  [">", "Actions", "Run quick, window, sync, and app actions only (Create Note, Sync All, Toggle Theme, Open/Close All Notes, Restart, Quit)"],
  ["@", "Note Titles", "Search exclusively by note title"],
  ["/", "Note Content", "Search inside note bodies with highlighted context snippets"],
  ["#", "Tags", "Filter and jump to notes by tag"],
  ["*", "Pinned", "Browse and search pinned notes only"],
  ["~", "Archived", "Browse and search archived notes only"],
] as const;

const SHORTCUT_GROUPS = [
  {
    title: "Dashboard & Global",
    rows: [
      ["Open Command Palette (Dashboard or Note window)", "Ctrl+K", "⌘K"],
      ["Focus Dashboard search", "Ctrl+F", "⌘F"],
      ["Open Keyboard Shortcuts modal", "?", "?"],
      ["Global Hotkey (Create Note / Toggle Dashboard / Command Palette)", "Configurable in Preferences", "Configurable in Preferences"],
    ],
  },
  {
    title: "Floating Note & Window",
    rows: [
      ["Save note manually", "Ctrl+S", "⌘S"],
      ["Find in note", "Ctrl+F", "⌘F"],
      ["Close note window", "Ctrl+W", "⌘W"],
      ["Roll up / Expand note (Shade mode)", "Double-click header", "Double-click header"],
      ["Open link in default browser", "Ctrl+Click", "⌘+Click"],
      ["Unpin toolbar icon to Carrot Menu", "Right-click icon", "Right-click icon"],
    ],
  },
  {
    title: "Style Menus & Selection Toolbar",
    rows: [
      ["Change Color menu", "Ctrl+Shift+P", "⌘⇧P"],
      ["Font Styles menu", "Ctrl+Shift+F", "⌘⇧F"],
      ["Format Text menu", "Ctrl+Shift+M", "⌘⇧M"],
      ["Toggle Floating Selection Toolbar", "Ctrl+Shift+T", "⌘⇧T"],
    ],
  },
  {
    title: "Editor & Formatting",
    rows: [
      ["Bold / Italic / Underline", "Ctrl+B / I / U", "⌘B / I / U"],
      ["Strikethrough / Highlight", "Ctrl+Shift+X / H", "⌘⇧X / H"],
      ["Inline code / Code block", "Ctrl+E / Ctrl+Alt+C", "⌘E / ⌘⌥C"],
      ["Checklist / Bullet / Numbered list", "Ctrl+Shift+C / L / O", "⌘⇧C / L / O"],
      ["Insert image", "Ctrl+Shift+I", "⌘⇧I"],
      ["Hard line break", "Shift+Enter or Ctrl+Enter", "⇧Enter or ⌘Enter"],
    ],
  },
] as const;

export default function CommandPalettePage() {
  return (
    <div className="page-content docs-prose">
      <header className="page-header">
        <h1>Command Palette &amp; Shortcuts</h1>
        <p>
          Jump to any note, tag, or action in milliseconds — and master every keyboard shortcut
          across Linux, Windows, and macOS.
        </p>
      </header>

      <section className="section">
        <h2>Global Command Palette</h2>
        <p>
          Press <kbd className="docs-kbd">Ctrl+K</kbd> (<kbd className="docs-kbd">⌘K</kbd> on macOS)
          inside the Dashboard <strong>or any floating sticky note window</strong> — or bind{" "}
          <strong>Open Command Palette (Quick Search)</strong> to your{" "}
          <strong>Global Hotkey</strong> in Preferences to summon it from anywhere on your desktop
          (native Wayland <code>GlobalShortcuts</code> portal supported on GNOME 48+ and KDE Plasma
          6).
        </p>
        <p>
          When the Dashboard is closed or unfocused, the Command Palette opens as a{" "}
          <strong>standalone centered floating card</strong> without flashing the Dashboard behind
          it. With an empty query, your <strong>last 3 used actions</strong> (<code>Recent</code>)
          appear first, followed by your <strong>most frequently used actions</strong> (
          <code>Frequent</code>), alongside <strong>Open / Toggle Dashboard</strong>, create a note,
          bring open notes to the front, open/close all notes, trigger Sync All, toggle Dark Mode
          or Read-Only mode, restart, or quit.
        </p>

        <figure className="docs-figure">
          <ThemeScreenshot
            lightSrc="/assets/screenshots/command-palette-light.png"
            darkSrc="/assets/screenshots/command-palette-dark.png"
            alt="Global Command Palette open over the Dashboard with scope prefix chips and Quick Actions"
          />
          <figcaption>
            Global Command Palette (<code>Ctrl+K</code> / <code>⌘K</code>) with scope filter chips
            and instant Quick Actions.
          </figcaption>
        </figure>

        <h3>Scope Prefixes &amp; Filter Chips</h3>
        <p>
          Type a prefix character (or click a scope chip below the search bar) to narrow results:
        </p>
        <div className="table-scroll">
          <table className="config-table docs-table">
            <thead>
              <tr>
                <th>Prefix</th>
                <th>Scope</th>
                <th>Behavior</th>
              </tr>
            </thead>
            <tbody>
              {PALETTE_SCOPES.map(([prefix, scope, desc]) => (
                <tr key={prefix}>
                  <td>
                    <kbd className="docs-kbd">{prefix}</kbd>
                  </td>
                  <td>
                    <strong>{scope}</strong>
                  </td>
                  <td>{desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="section">
        <h2>Complete Keyboard Shortcuts</h2>
        <p>
          You can also press <kbd className="docs-kbd">?</kbd> anytime in the Dashboard to view a
          platform-aware cheat sheet inside the app.
        </p>

        {SHORTCUT_GROUPS.map((group) => (
          <div key={group.title} style={{ marginTop: "1.5rem" }}>
            <h3>{group.title}</h3>
            <div className="table-scroll">
              <table className="config-table docs-table">
                <thead>
                  <tr>
                    <th>Action</th>
                    <th>Linux / Windows</th>
                    <th>macOS</th>
                  </tr>
                </thead>
                <tbody>
                  {group.rows.map(([action, linWin, mac]) => (
                    <tr key={action}>
                      <td>{action}</td>
                      <td>
                        <kbd className="docs-kbd">{linWin}</kbd>
                      </td>
                      <td>
                        <kbd className="docs-kbd">{mac}</kbd>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </section>

      <nav className="docs-pager" aria-label="Pagination">
        <Link href="/docs/editor">← Editor, Formatting &amp; Images</Link>
        <Link href="/docs/backups-and-snapshots">Snapshots, Backups &amp; Data →</Link>
      </nav>
    </div>
  );
}
