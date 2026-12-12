import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Quick Start & UI Tour",
  description:
    "Learn how Carrot Notes works: the Dashboard, Floating Sticky Notes, System Tray, Carrot Logo Menu, Pinnable Toolbar, Temporary Notes, and Preferences.",
};

export default function GettingStartedPage() {
  return (
    <div className="page-content docs-prose">
      <header className="page-header">
        <h1>Quick Start &amp; UI Tour</h1>
        <p>
          A clear guide to <strong>what is what</strong> in Carrot Notes — how windows, menus,
          preferences, and note states fit together.
        </p>
      </header>

      <section className="section">
        <h2>The 3-Part Workspace</h2>
        <p>Carrot Notes separates organizing from writing so your desktop stays uncluttered:</p>
        <ul className="docs-list">
          <li>
            <strong>Dashboard</strong> — your central hub to browse rich note cards, filter by{" "}
            <code>#tag</code>, search, archive, manage backups/sync, and configure Preferences.
            Closing the Dashboard hides it to the system tray rather than quitting the app.
          </li>
          <li>
            <strong>Floating Sticky Notes</strong> — independent, frameless desktop windows. Each
            note remembers its own position, size, color theme, font, Always on Top state, and
            rolled-up state.
          </li>
          <li>
            <strong>System Tray</strong> — quick menu for creating a new note without raising the
            Dashboard, jumping directly to Pinned or Recent notes, or quitting cleanly. Left-click
            the tray icon to toggle the Dashboard.
          </li>
        </ul>
      </section>

      <section className="section">
        <h2>Inside a Floating Note</h2>
        <p>Every floating sticky note has a compact header bar designed to stay out of your way:</p>

        <div className="table-scroll">
          <table className="config-table docs-table">
            <thead>
              <tr>
                <th>Control</th>
                <th>What it does</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Carrot Logo Menu</strong> (top-left)</td>
                <td>
                  Opens the note&apos;s master menu grouped into <em>Actions</em>,{" "}
                  <em>Organize</em>, <em>View &amp; Window</em>, and <em>Lifecycle</em>. Also lets
                  you pin/unpin tools to the header toolbar.
                </td>
              </tr>
              <tr>
                <td><strong>Titlebar</strong></td>
                <td>
                  Drag anywhere on the title to move the note. Click the pencil icon to rename.{" "}
                  <strong>Double-click</strong> the header to toggle <strong>Roll-Up / Shade Mode</strong>{" "}
                  (collapses the note into a compact colored strip while preserving its full height).
                </td>
              </tr>
              <tr>
                <td><strong>Pinnable Style &amp; Action Toolbar</strong></td>
                <td>
                  Buttons like <strong>Change Color</strong> (<kbd className="docs-kbd">Ctrl+Shift+P</kbd>),{" "}
                  <strong>Font Styles</strong> (<kbd className="docs-kbd">Ctrl+Shift+F</kbd>),{" "}
                  <strong>Format Text</strong> (<kbd className="docs-kbd">Ctrl+Shift+M</kbd>),{" "}
                  <strong>Save</strong>, <strong>Lock</strong>, and <strong>Always on Top</strong>{" "}
                  can be pinned or unpinned. <strong>Right-click any pinned icon</strong> on the
                  titlebar to unpin it — unpinned style tools move into the Carrot Logo Menu
                  automatically, and pinned ones hide from it to keep the menu clean.
                </td>
              </tr>
              <tr>
                <td><strong>Tags &amp; Reminders Bars</strong></td>
                <td>
                  Opened on demand from the Carrot Menu. Attach multiple <code>#tags</code> and
                  multiple scheduled reminders with native desktop notifications.
                </td>
              </tr>
              <tr>
                <td><strong>Checklist Progress Bar</strong></td>
                <td>
                  Appears automatically when a note contains checklists, showing live{" "}
                  <code>done/total</code> completion and a one-click <strong>Clear completed</strong>{" "}
                  button.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="section">
        <h2>Note States Explained</h2>
        <ul className="docs-list">
          <li>
            <strong>Floating vs. Saved</strong> — a note with its window open shows a{" "}
            <em>Floating</em> badge in the Dashboard. Closing the window keeps the note safely
            saved in the Dashboard without deleting it.
          </li>
          <li>
            <strong>Pinned</strong> — pinned notes appear at the top of the Dashboard and in the
            System Tray&apos;s Pinned section.
          </li>
          <li>
            <strong>Archived</strong> — hides finished notes from your active Dashboard view
            without deleting them. Switch between Active and Archive views using the stats pill bar
            above your notes.
          </li>
          <li>
            <strong>Temporary Notes</strong> — brand-new untitled scratchpads are marked{" "}
            <em>Temporary</em> until you rename them or save. Temporary notes are automatically
            excluded from Local, WebDAV, and Cloud sync so quick throwaway scribbles never pollute
            your synced backups.
          </li>
          <li>
            <strong>Read-Only &amp; Strict Read-Only</strong> — clicking the Lock icon prevents
            accidental edits and makes links single-clickable. Enabling{" "}
            <strong>Strict Read-Only Mode</strong> in Preferences locks all notes globally until
            turned off.
          </li>
        </ul>
      </section>

      <section className="section">
        <h2>Preferences at a Glance</h2>
        <p>
          Open the <strong>Preferences</strong> tab in the Dashboard and use the top filter pills (
          <code>All | General | Notes | Defaults | Fonts | Colors</code>) to jump straight to what
          you need:
        </p>
        <ul className="docs-list">
          <li>
            <strong>General</strong> — Light/Dark/System theme, Dashboard Always on Top, Start on
            Boot, <strong>Start Minimized to Tray</strong> (choose <em>Dashboard</em>,{" "}
            <em>Notes</em>, or <em>Both</em>), <strong>Show Windows in Taskbar / Dock</strong>{" "}
            (live toggle across Linux, Windows, and macOS), and customizable{" "}
            <strong>Global Hotkey</strong>.
          </li>
          <li>
            <strong>Note Behavior &amp; Features</strong> — organized into <em>Window</em> (Default
            Always on Top, Roll-Up/Shade), <em>Editor</em> (Floating Selection Toolbar),{" "}
            <em>Checklists</em> (Progress Bar + default for new notes), <em>Archiving</em>, and{" "}
            <em>Saving &amp; Protection</em> (Autosave delay, Default/Strict Read-Only).
          </li>
          <li>
            <strong>Defaults, Fonts &amp; Colors</strong> — set default note dimensions, default
            font family &amp; size, add any installed system font, and create custom note color
            palettes.
          </li>
        </ul>
      </section>

      <nav className="docs-pager" aria-label="Pagination">
        <Link href="/docs/install">← Install &amp; First Launch</Link>
        <Link href="/docs/editor">Editor, Formatting &amp; Images →</Link>
      </nav>
    </div>
  );
}
