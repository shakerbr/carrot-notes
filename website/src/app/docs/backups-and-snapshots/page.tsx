import type { Metadata } from "next";
import Link from "next/link";
import ThemeScreenshot from "@/components/ThemeScreenshot";

export const metadata: Metadata = {
  title: "Snapshots, Backups & Data",
  description:
    "How Local Auto-Save Snapshots, snapshot-aware image retention, .zip and .md import/export, and on-disk data storage work in Carrot Notes.",
};

const DATA_PATHS = [
  ["Linux", "~/.config/com.shakerbr.carrotnotes/"],
  ["Windows (Installed)", "%APPDATA%\\com.shakerbr.carrotnotes\\"],
  ["Windows (Portable .zip)", ".\\data\\ (next to carrotnotes.exe when portable.txt is present)"],
  ["macOS", "~/Library/Application Support/com.shakerbr.carrotnotes/"],
] as const;

const FILES_TABLE = [
  ["notes.json", "Your active and archived notes (titles, Markdown bodies, tags, reminders, themes, window geometry)"],
  ["settings.json", "Preferences, custom colors, custom fonts, sync endpoints, and snapshot configuration"],
  ["dashboard_geometry.json", "Saved Dashboard window position and size across restarts"],
  ["snapshots/", "Timestamped local backup snapshots (snap-*.json) for 1-click rollback"],
  ["attachments/<note_id>/", "Per-note inline image files referenced by Markdown ![](filename.png) links"],
] as const;

export default function BackupsAndSnapshotsPage() {
  return (
    <div className="page-content docs-prose">
      <header className="page-header">
        <h1>Snapshots, Backups &amp; Data</h1>
        <p>
          Carrot Notes gives you multiple safety nets — automatic local snapshots, full-fidelity{" "}
          <code>.zip</code> archives, plain Markdown folder exports, and optional multi-device sync.
        </p>
      </header>

      <section className="section">
        <h2>Local Auto-Save Snapshots</h2>
        <p>
          Open <strong>Sync &amp; Cloud → Local Snapshots</strong> to manage automatic rolling
          history of your notes right on disk:
        </p>
        <ul className="docs-list">
          <li>
            <strong>Auto-save snapshots</strong> — automatically saves a timestamped copy of{" "}
            <code>notes.json</code> at your chosen interval (from <code>5 minutes</code> up to{" "}
            <code>1 week</code>), keeping up to <strong>Keep Max</strong> snapshots and pruning the
            oldest automatically.
          </li>
          <li>
            <strong>Snapshot before deleting a note</strong> — captures a pre-delete safety
            snapshot immediately whenever your note count drops, even if the regular interval
            hasn&apos;t elapsed yet.
          </li>
          <li>
            <strong>1-Click Rollback</strong> — restoring any snapshot automatically creates a
            pre-restore safety snapshot first, so you can always undo a restore.
          </li>
          <li>
            <strong>Snapshot-Aware Image Retention</strong> — if you delete an image from an active
            note, Carrot Notes removes it from active sync targets immediately, but keeps the local
            image file on disk as long as any saved snapshot still references it. Once those older
            snapshots are deleted or rotated out, the unused image is garbage-collected
            automatically.
          </li>
        </ul>

        <figure className="docs-figure">
          <ThemeScreenshot
            lightSrc="/assets/screenshots/dashboard-backups-light.png"
            darkSrc="/assets/screenshots/dashboard-backups-dark.png"
            alt="Local Auto-Save Snapshots panel showing interval, retention cap, pre-delete toggle, and 1-click Restore history"
          />
          <figcaption>
            Local Auto-Save Snapshots with interval controls, retention limits, pre-delete safety
            snapshots, and 1-click rollback.
          </figcaption>
        </figure>
      </section>

      <section className="section">
        <h2>Import &amp; Export (.zip and .md)</h2>
        <p>
          Under <strong>Sync &amp; Cloud → Import &amp; Export</strong>, choose the format that
          matches your workflow:
        </p>
        <div className="table-scroll">
          <table className="config-table docs-table">
            <thead>
              <tr>
                <th>Format</th>
                <th>Best for</th>
                <th>What&apos;s included</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Backup Archive (.zip)</strong></td>
                <td>Full backup or migrating to a new computer</td>
                <td>
                  Full-fidelity <code>notes.json</code> (all metadata, themes, geometry, reminders,
                  tags), human-readable Markdown notes, and all inline images.
                </td>
              </tr>
              <tr>
                <td><strong>Markdown Folder (.md)</strong></td>
                <td>Opening notes in Obsidian, VS Code, or any Markdown editor</td>
                <td>
                  YAML frontmatter (title, tags) + Markdown body. Notes with images are exported as
                  self-contained per-note folders (<code>&lt;Title&gt;__&lt;id&gt;/</code>) with
                  images next to the <code>.md</code> file. Importing also supports legacy flat{" "}
                  <code>.md</code> files.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="section">
        <h2>Restore from Sync, Trigger Modes &amp; Danger Zone</h2>
        <ul className="docs-list">
          <li>
            <strong>Sync Trigger Modes</strong> — each sync provider (Local Folder, WebDAV, Cloud
            Server) supports <strong>Manual Only</strong>, <strong>On Note Save</strong>, or{" "}
            <strong>Scheduled / Interval</strong> (configurable in seconds), with live health
            status indicators and a <strong>Test Connection</strong> button.
          </li>
          <li>
            <strong>Restore from Sync</strong> — scan your Local Folder, WebDAV, or Cloud Server
            backup to list notes that were deleted locally or modified since your last backup, and
            restore individual notes on demand.
          </li>
          <li>
            <strong>Danger Zone (Collapsible)</strong> — includes{" "}
            <strong>Clean Sync Trash</strong> (permanently empties the remote/local{" "}
            <code>deleted/</code> folder) and <strong>Remove All Synced Data</strong> (wipes the
            selected sync destination without touching your local notes).
          </li>
        </ul>
      </section>

      <section className="section">
        <h2>Where Your Data Lives on Disk</h2>
        <p>All app data is stored inside your OS user configuration directory:</p>

        <div className="table-scroll">
          <table className="config-table docs-table">
            <thead>
              <tr>
                <th>Platform</th>
                <th>Data Directory</th>
              </tr>
            </thead>
            <tbody>
              {DATA_PATHS.map(([os, path]) => (
                <tr key={os}>
                  <td><strong>{os}</strong></td>
                  <td><code>{path}</code></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h3>Directory Layout</h3>
        <div className="table-scroll">
          <table className="config-table docs-table">
            <thead>
              <tr>
                <th>Path</th>
                <th>Purpose</th>
              </tr>
            </thead>
            <tbody>
              {FILES_TABLE.map(([file, desc]) => (
                <tr key={file}>
                  <td><code>{file}</code></td>
                  <td>{desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <nav className="docs-pager" aria-label="Pagination">
        <Link href="/docs/command-palette">← Command Palette &amp; Shortcuts</Link>
        <Link href="/docs/cloud-sync">Sync &amp; Cloud API →</Link>
      </nav>
    </div>
  );
}
