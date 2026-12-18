import type { Metadata } from "next";
import Link from "next/link";
import { SITE } from "@/lib/config";
import CodeBlock from "@/components/CodeBlock";

export const metadata: Metadata = {
  title: "Install",
  description: `Download and install Carrot Notes ${SITE.versionTag} on Linux (.deb, AppImage, .rpm, AUR, Flatpak), Windows (.exe, .msi, Portable .zip), and macOS (Homebrew, Universal .dmg), or build from source.`,
};

export default function DocsInstallPage() {
  return (
    <div className="page-content docs-prose">
      <header className="page-header">
        <h1>Install Carrot Notes</h1>
        <p>
          Download <strong>{SITE.versionTag}</strong> from{" "}
          <a href={SITE.releases} target="_blank" rel="noopener noreferrer" className="text-link">
            GitHub Releases
          </a>{" "}
          or use the direct links below.
        </p>
      </header>

      <section className="page-section">
        <h2 className="page-section-title">Download</h2>
        <div className="docs-download-actions">
          <a
            href={SITE.releasesLatest}
            className="btn btn-primary"
            target="_blank"
            rel="noopener noreferrer"
          >
            Download {SITE.versionTag}
          </a>
          <a
            href={SITE.downloads.deb}
            className="btn btn-secondary"
            target="_blank"
            rel="noopener noreferrer"
          >
            .deb (amd64)
          </a>
          <a
            href={SITE.downloads.appImage}
            className="btn btn-secondary"
            target="_blank"
            rel="noopener noreferrer"
          >
            AppImage (amd64)
          </a>
          <a
            href={SITE.downloads.windowsExe}
            className="btn btn-secondary"
            target="_blank"
            rel="noopener noreferrer"
          >
            Windows (.exe)
          </a>
          <a
            href={SITE.downloads.windowsPortable}
            className="btn btn-secondary"
            target="_blank"
            rel="noopener noreferrer"
          >
            Windows Portable (.zip)
          </a>
          <a
            href={SITE.downloads.macosDmg}
            className="btn btn-secondary"
            target="_blank"
            rel="noopener noreferrer"
          >
            macOS Universal (.dmg)
          </a>
        </div>
      </section>

      <section className="page-section">
        <h2 className="page-section-title">Windows (.exe / .msi / Portable .zip)</h2>
        <p className="page-section-lead">
          Download <code>carrotnotes_{SITE.version}_x64-setup.exe</code> (or the{" "}
          <code>.msi</code> installer from GitHub Releases) and run it. Uses the built-in Windows
          WebView2 runtime.
        </p>
        <p className="page-section-lead">
          Prefer zero install? Grab{" "}
          <a
            href={SITE.downloads.windowsPortable}
            target="_blank"
            rel="noopener noreferrer"
            className="text-link"
          >
            <code>carrotnotes_{SITE.version}_x64_portable.zip</code>
          </a>
          , unzip anywhere, and run <code>carrotnotes.exe</code>. Keeping the included{" "}
          <code>portable.txt</code> marker file next to the executable stores all notes, settings,
          snapshots, attachments, and WebView2 data inside a local <code>.\data\</code> folder.
        </p>
        <div className="docs-callout">
          <h3>First launch on Windows (SmartScreen)</h3>
          <p>
            Carrot Notes is an independent, unsigned open-source app, so Windows SmartScreen may
            show <em>&ldquo;Windows protected your PC&rdquo;</em> on first run. Click{" "}
            <strong>More info &rarr; Run anyway</strong> to continue.
          </p>
        </div>
      </section>

      <section className="page-section">
        <h2 className="page-section-title">macOS (Homebrew or Universal .dmg)</h2>
        <p className="page-section-lead">
          Install via the official Homebrew tap (recommended — avoids the Gatekeeper prompt):
        </p>
        <CodeBlock>{`brew install --cask --no-quarantine shakerbr/tap/carrot-notes`}</CodeBlock>
        <p className="page-section-lead">
          Or download <code>carrotnotes_{SITE.version}_universal.dmg</code> (Apple Silicon &amp;
          Intel), open it, and drag <strong>carrotnotes</strong> into{" "}
          <code>Applications</code>.
        </p>
        <div className="docs-callout">
          <h3>First launch on macOS (Gatekeeper)</h3>
          <p>
            Because Carrot Notes is not Apple-notarized, macOS may show{" "}
            <em>&ldquo;Apple could not verify carrotnotes&rdquo;</em>. Click <strong>Done</strong>,
            then open <strong>System Settings &rarr; Privacy &amp; Security &rarr; Security</strong>{" "}
            and click <strong>Open Anyway</strong> (one-time per version), or clear the quarantine
            flag in Terminal:
          </p>
          <CodeBlock>{`xattr -cr /Applications/carrotnotes.app`}</CodeBlock>
        </div>
      </section>

      <section className="page-section">
        <h2 className="page-section-title">Debian / Ubuntu (.deb)</h2>
        <p className="page-section-lead">
          Recommended for Ubuntu and Debian-based distributions. Run{" "}
          <code>apt update</code> before installing so dependencies resolve correctly.
        </p>
        <CodeBlock>{`sudo apt update
sudo apt install ./carrotnotes_${SITE.version}_amd64.deb`}</CodeBlock>
      </section>

      <section className="page-section">
        <div className="docs-callout">
          <h3>Troubleshooting</h3>
          <p>
            On fresh installs or live sessions (Kubuntu, Ubuntu, Debian, etc.),{" "}
            <code>apt install</code> may fail with unmet dependencies:{" "}
            <code>libayatana-appindicator3-1</code> or <code>libwebkit2gtk-4.1-0</code>.
            Run <strong>sudo apt update</strong> first (and on Ubuntu/Kubuntu live sessions,{" "}
            <code>sudo add-apt-repository universe -y</code>). If it still fails, use the AppImage.
          </p>
        </div>
      </section>

      <section className="page-section">
        <h2 className="page-section-title">AppImage (portable)</h2>
        <p className="page-section-lead">
          No installation required — make it executable and run:
        </p>
        <CodeBlock>{`chmod +x carrotnotes_${SITE.version}_amd64.AppImage
./carrotnotes_${SITE.version}_amd64.AppImage`}</CodeBlock>
      </section>

      <section className="page-section">
        <h2 className="page-section-title">Fedora / RPM-based (.rpm)</h2>
        <p className="page-section-lead">
          An <code>.rpm</code> package is also available on the releases page.
        </p>
        <CodeBlock>{`sudo dnf install ./carrotnotes-${SITE.version}-1.x86_64.rpm`}</CodeBlock>
      </section>

      <section className="page-section">
        <h2 className="page-section-title">Flatpak (Linux)</h2>
        <p className="page-section-lead">
          A Flathub-ready manifest is included in <code>packaging/flatpak/</code> if you prefer
          building a sandboxed Flatpak locally.
        </p>
      </section>

      <section className="page-section">
        <h2 className="page-section-title">Build from source</h2>
        <p className="page-section-lead">
          Requirements: Node.js 18+, Rust 1.77+, and{" "}
          <a href="https://tauri.app/start/prerequisites/" target="_blank" rel="noopener noreferrer" className="text-link">
            Tauri prerequisites
          </a>{" "}
          for Linux.
        </p>
        <CodeBlock>{`git clone ${SITE.github}.git
cd carrot-notes
npm install
npm run build`}</CodeBlock>
        <p className="page-section-note">
          Built packages are output to <code>src-tauri/target/release/bundle/</code>.
        </p>
      </section>

      <section className="page-section">
        <h2 className="page-section-title">Development</h2>
        <CodeBlock>npm run dev</CodeBlock>
      </section>

      <section className="page-section">
        <h2 className="page-section-title">Configuration</h2>
        <div className="table-scroll">
          <table className="config-table">
            <tbody>
              <tr>
                <th>Linux data dir</th>
                <td><code>~/.config/com.shakerbr.carrotnotes/</code> (<code>notes.json</code>, <code>settings.json</code>)</td>
              </tr>
              <tr>
                <th>Windows data dir</th>
                <td><code>%APPDATA%\com.shakerbr.carrotnotes\</code></td>
              </tr>
              <tr>
                <th>macOS data dir</th>
                <td><code>~/Library/Application Support/com.shakerbr.carrotnotes/</code></td>
              </tr>
              <tr>
                <th>Sync folder</th>
                <td>User-defined via Browse picker (contains <code>.md</code> files + <code>carrotnotes_backup.json</code>)</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="page-section">
        <h2 className="page-section-title">Related</h2>
        <ul className="docs-related-list">
          <li>
            <Link href="/docs/cloud-sync">Self-hosted cloud sync API →</Link>
          </li>
          <li>
            <Link href="/">Back to homepage</Link>
          </li>
          <li>
            <a href={SITE.releases} target="_blank" rel="noopener noreferrer">
              GitHub Releases
            </a>
          </li>
        </ul>
      </section>

      <p className="page-back">
        <Link href="/docs/cloud-sync">Cloud sync API</Link>
      </p>
    </div>
  );
}
