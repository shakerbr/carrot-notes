import type { Metadata } from "next";
import Link from "next/link";
import { SITE } from "@/lib/config";

export const metadata: Metadata = {
  title: "FAQ & Troubleshooting",
  description:
    "Frequently asked questions and troubleshooting for Carrot Notes on Linux, Windows, and macOS.",
};

interface FaqEntry {
  q: string;
  a: React.ReactNode;
}

const FAQ_GROUPS: { title: string; items: FaqEntry[] }[] = [
  {
    title: "Installation & Security Prompts",
    items: [
      {
        q: 'macOS says "Apple could not verify carrotnotes is free of malware" — is it safe?',
        a: (
          <>
            <p>
              Yes. Carrot Notes is open-source and built directly from source by GitHub Actions,
              but it is not notarized with a paid Apple Developer certificate ($99/year).
            </p>
            <p>
              To open it the first time: go to{" "}
              <strong>System Settings → Privacy &amp; Security</strong>, scroll down, and click{" "}
              <strong>Open Anyway</strong> — or run{" "}
              <code>xattr -cr /Applications/carrotnotes.app</code> in Terminal. See the{" "}
              <Link href="/docs/install">Install Guide</Link> for details.
            </p>
          </>
        ),
      },
      {
        q: "Windows SmartScreen warns \"Windows protected your PC\" — how do I proceed?",
        a: (
          <p>
            Click <strong>More info → Run anyway</strong> on the first launch. When reinstalling
            over an existing version, the Windows NSIS installer gives you clean{" "}
            <strong>Update</strong>, <strong>Repair</strong>, and <strong>Uninstall</strong>{" "}
            options without losing your notes.
          </p>
        ),
      },
      {
        q: "How does Windows Portable mode (.zip) work?",
        a: (
          <p>
            Download <code>carrotnotes_{SITE.version}_x64_portable.zip</code>, extract it anywhere
            (such as a USB drive or synced folder), and run <code>carrotnotes.exe</code>. Keeping
            the included <code>portable.txt</code> marker file (or an empty <code>.portable</code>{" "}
            file) beside the executable stores all notes, settings, snapshots, attachments,
            Dashboard geometry, and WebView2 data inside <code>.\data\</code> instead of{" "}
            <code>%APPDATA%</code>.
          </p>
        ),
      },
    ],
  },
  {
    title: "Privacy, Storage & Portability",
    items: [
      {
        q: "Does Carrot Notes require an account or send telemetry?",
        a: (
          <p>
            Never. There is no account, no analytics, and no bundled cloud service. The only
            network requests Carrot Notes makes are explicit update checks against GitHub Releases
            and whatever sync target (WebDAV or self-hosted Cloud Server) you personally configure.
          </p>
        ),
      },
      {
        q: "What are Temporary notes and why aren't they synced?",
        a: (
          <p>
            When you create a quick sticky note without naming it, it starts as a{" "}
            <strong>Temporary</strong> scratchpad. Temporary notes stay local and are excluded from
            Local, WebDAV, and Cloud sync so throwaway scribbles don&apos;t clutter your backups.
            Give the note a title (or save it) to turn it into a permanent synced note.
          </p>
        ),
      },
      {
        q: "How do I move my notes to a new computer?",
        a: (
          <p>
            Open <strong>Sync &amp; Cloud → Import &amp; Export</strong> and click{" "}
            <strong>Export .zip</strong> on your old machine, then click{" "}
            <strong>Import .zip</strong> on your new machine. Everything — Markdown text, tags,
            reminders, colors, geometry, and inline images — transfers cleanly.
          </p>
        ),
      },
    ],
  },
  {
    title: "Sync, Images & Recovery",
    items: [
      {
        q: "What is the difference between Local Snapshots, Local Folder Sync, WebDAV, and Cloud Server?",
        a: (
          <p>
            <strong>Local Snapshots</strong> are automatic point-in-time rollbacks stored in your
            app config directory. <strong>Local Folder Sync</strong> mirrors your notes as
            JSON + per-note Markdown folders into any folder (great for Syncthing, Dropbox,
            OneDrive, or Google Drive desktop). <strong>Nextcloud / WebDAV</strong> and{" "}
            <strong>Cloud Server</strong> sync directly over HTTP(S) with two-way conflict
            resolution.
          </p>
        ),
      },
      {
        q: "I deleted a note or image by mistake — how do I recover it?",
        a: (
          <>
            <p>
              First check <strong>Sync &amp; Cloud → Local Snapshots</strong> — if{" "}
              <em>Snapshot before deleting a note</em> is enabled, a safety snapshot was saved right
              before the deletion and can be restored in one click (with its inline images intact).
            </p>
            <p>
              If you use Local, WebDAV, or Cloud sync, you can also open{" "}
              <strong>Restore from Sync</strong> to recover deleted or older note versions from
              your sync target.
            </p>
          </>
        ),
      },
      {
        q: "When I remove an image from a note, is it cleaned up everywhere?",
        a: (
          <p>
            Yes — removing an image deletes it from your active note and cleans it from Local Sync,
            WebDAV, and Cloud Server on the next sync. Locally, the file is kept only if an older
            saved Local Snapshot still references it, and is pruned automatically once those
            snapshots expire.
          </p>
        ),
      },
    ],
  },
  {
    title: "Windows, Linux & macOS Behavior",
    items: [
      {
        q: "How do I hide Carrot Notes from the Taskbar or macOS Dock?",
        a: (
          <p>
            Open <strong>Preferences → General</strong> and turn off{" "}
            <strong>Show Windows in Taskbar</strong>. It applies live without restarting — hiding
            windows from the Windows taskbar, Linux panel/pager, and macOS Dock while keeping
            Carrot Notes accessible from your system tray / menu bar.
          </p>
        ),
      },
      {
        q: "How do I unpin Change Color, Font Styles, or Format Text from a note's header?",
        a: (
          <p>
            <strong>Right-click</strong> any pinned icon on the floating note&apos;s titlebar and
            click <strong>Unpin from toolbar</strong>. Unpinned style controls automatically appear
            inside the Carrot Logo Menu (and still work anytime via{" "}
            <kbd className="docs-kbd">Ctrl+Shift+P</kbd>,{" "}
            <kbd className="docs-kbd">Ctrl+Shift+F</kbd>, and{" "}
            <kbd className="docs-kbd">Ctrl+Shift+M</kbd>).
          </p>
        ),
      },
      {
        q: "Why doesn't my Global Hotkey work on Linux Wayland?",
        a: (
          <p>
            Carrot Notes supports the native XDG{" "}
            <code>org.freedesktop.portal.GlobalShortcuts</code> portal on{" "}
            <strong>GNOME 48+ / Ubuntu</strong> and <strong>KDE Plasma 6</strong> — accept the
            one-time desktop permission prompt when enabling your hotkey in Preferences. On older
            or strict compositors without portal support, bind a custom desktop shortcut to{" "}
            <code>carrotnotes --toggle-dashboard</code>, <code>--new-note</code>, or{" "}
            <code>--command-palette</code>. See{" "}
            <a
              href={`${SITE.github}/blob/main/docs/WAYLAND.md`}
              target="_blank"
              rel="noopener noreferrer"
            >
              docs/WAYLAND.md
            </a>{" "}
            for details.
          </p>
        ),
      },
    ],
  },
];

export default function FaqPage() {
  return (
    <div className="page-content docs-prose">
      <header className="page-header">
        <h1>FAQ &amp; Troubleshooting</h1>
        <p>
          Quick answers to the most common questions about installing, syncing, customizing, and
          troubleshooting Carrot Notes.
        </p>
      </header>

      {FAQ_GROUPS.map((group) => (
        <section key={group.title} className="section">
          <h2>{group.title}</h2>
          <div className="faq-list">
            {group.items.map((item) => (
              <details key={item.q} className="faq-item">
                <summary>{item.q}</summary>
                <div className="faq-answer">{item.a}</div>
              </details>
            ))}
          </div>
        </section>
      ))}

      <div className="docs-callout">
        <h3>Still stuck or found a bug?</h3>
        <p>
          Open an issue on{" "}
          <a href={SITE.issues} target="_blank" rel="noopener noreferrer">
            GitHub Issues
          </a>{" "}
          with your OS/desktop environment and steps to reproduce — we&apos;ll help you sort it out.
        </p>
      </div>

      <nav className="docs-pager" aria-label="Pagination">
        <Link href="/docs/cloud-sync">← Sync &amp; Cloud API</Link>
        <Link href="/docs">Back to Docs Overview →</Link>
      </nav>
    </div>
  );
}
