import type { Metadata } from "next";
import Link from "next/link";
import CodeBlock from "@/components/CodeBlock";
import ThemeScreenshot from "@/components/ThemeScreenshot";

export const metadata: Metadata = {
  title: "Editor, Formatting & Images",
  description:
    "How to format text, use the Floating Selection Toolbar, write checklists and code blocks, open clickable links, and attach inline images in Carrot Notes.",
};

const MARKDOWN_SAMPLE = `# Sprint Checklist
- [x] Ship inline images
- [ ] Review release notes

Use ==highlight== for key callouts, \`inline code\`, or fenced blocks:

\`\`\`bash
npm run dev
\`\`\``;

export default function EditorGuidePage() {
  return (
    <div className="page-content docs-prose">
      <header className="page-header">
        <h1>Editor, Formatting &amp; Images</h1>
        <p>
          Write visually in a clean, rich visual (WYSIWYG) editor powered by Tiptap while Carrot
          Notes stores everything underneath as standard, portable <strong>Markdown</strong>.
        </p>
      </header>

      <section className="section">
        <h2>Text Formatting &amp; Markdown</h2>
        <p>
          Format text using keyboard shortcuts, the <strong>Format Text</strong> menu (
          <kbd className="docs-kbd">Ctrl+Shift+M</kbd>), the right-click context menu, or by typing
          Markdown syntax directly:
        </p>
        <ul className="docs-list">
          <li>
            <strong>Inline styles</strong> — Bold (<kbd className="docs-kbd">Ctrl+B</kbd>), Italic (
            <kbd className="docs-kbd">Ctrl+I</kbd>), Underline (<kbd className="docs-kbd">Ctrl+U</kbd>),
            Strikethrough (<kbd className="docs-kbd">Ctrl+Shift+X</kbd>), Highlight (
            <kbd className="docs-kbd">Ctrl+Shift+H</kbd> or <code>==text==</code>), and Inline Code (
            <kbd className="docs-kbd">Ctrl+E</kbd>).
          </li>
          <li>
            <strong>Code blocks</strong> — press <kbd className="docs-kbd">Ctrl+Alt+C</kbd>, type{" "}
            <code>```</code> and press Enter, or paste a fenced Markdown block (
            <code>```lang ... ```</code>) to auto-convert it into a styled code block.
          </li>
          <li>
            <strong>Lists &amp; Checklists</strong> — Bullet list (
            <kbd className="docs-kbd">Ctrl+Shift+L</kbd>), Numbered list (
            <kbd className="docs-kbd">Ctrl+Shift+O</kbd>), and Interactive Checklist (
            <kbd className="docs-kbd">Ctrl+Shift+C</kbd>).
          </li>
          <li>
            <strong>Hard line breaks</strong> — press <kbd className="docs-kbd">Shift+Enter</kbd> or{" "}
            <kbd className="docs-kbd">Ctrl+Enter</kbd> to insert a tight line break inside a
            paragraph or list item (preserved in both the editor and Dashboard preview cards).
          </li>
          <li>
            <strong>Clickable URLs</strong> — hold <kbd className="docs-kbd">Ctrl</kbd> (or{" "}
            <kbd className="docs-kbd">⌘</kbd> on macOS) and click any link or plain URL to open it in
            your default browser. In Read-Only mode, a single click opens links directly.
          </li>
        </ul>

        <CodeBlock>{MARKDOWN_SAMPLE}</CodeBlock>
      </section>

      <section className="section">
        <h2>Floating Selection Formatting Toolbar</h2>
        <p>
          Highlight any text inside a floating note to reveal a compact glass pill toolbar directly
          above your selection with one-click <strong>Bold</strong>, <strong>Italic</strong>,{" "}
          <strong>Underline</strong>, <strong>Strikethrough</strong>, <strong>Highlight</strong>,{" "}
          <strong>Inline Code</strong>, and <strong>Clear Formatting</strong>.
        </p>
        <ul className="docs-list">
          <li>
            Toggle it anytime with <kbd className="docs-kbd">Ctrl+Shift+T</kbd> (
            <kbd className="docs-kbd">⌘⇧T</kbd> on macOS) or from the Carrot Logo Menu.
          </li>
          <li>
            Enable or disable it globally in{" "}
            <strong>Preferences → Note Behavior &amp; Features → Editor → Floating Selection Toolbar</strong>.
          </li>
        </ul>

        <div className="docs-figure-grid">
          <figure className="docs-figure">
            <ThemeScreenshot
              lightSrc="/assets/screenshots/note-selection-toolbar-light.png"
              darkSrc="/assets/screenshots/note-selection-toolbar-dark.png"
              alt="Floating Selection Formatting Toolbar hovering over selected text in a floating sticky note"
            />
            <figcaption>
              Floating Selection Toolbar with Bold, Italic, Underline, Strikethrough, Highlight,
              Inline Code, and Clear Formatting.
            </figcaption>
          </figure>
          <figure className="docs-figure">
            <ThemeScreenshot
              lightSrc="/assets/screenshots/note-theme-carrot-orange.png"
              darkSrc="/assets/screenshots/note-theme-clean-dark-gray.png"
              alt="Floating sticky note with checklists, Caveat font, highlights, and pinned style controls"
            />
            <figcaption>
              Interactive checklists, <code>==highlights==</code>, Caveat handwriting font, and
              pinnable style controls.
            </figcaption>
          </figure>
        </div>
      </section>

      <section className="section">
        <h2>Inline Images &amp; Attachments</h2>
        <p>Add screenshots, diagrams, or photos to any sticky note in three ways:</p>
        <ul className="docs-list">
          <li>
            <strong>Paste</strong> (<kbd className="docs-kbd">Ctrl+V</kbd> /{" "}
            <kbd className="docs-kbd">⌘V</kbd>) — works with both clipboard screenshots and copied
            image files from your OS file manager.
          </li>
          <li>
            <strong>Drag &amp; drop</strong> — drop any image file directly onto the note body.
          </li>
          <li>
            <strong>File picker</strong> — press <kbd className="docs-kbd">Ctrl+Shift+I</kbd> (
            <kbd className="docs-kbd">⌘⇧I</kbd>) or choose <strong>Insert Image</strong> from the
            Format menu.
          </li>
        </ul>

        <h3>Viewing, Bundle Storage &amp; Automatic Cleanup</h3>
        <ul className="docs-list">
          <li>
            <strong>In-Note Lightbox</strong> — click any inline image to preview it larger inside
            the note, or click <strong>Open Full Size</strong> to open it in your OS image viewer.
          </li>
          <li>
            <strong>Per-Note Bundle Folders</strong> — in Local Sync and Markdown exports, notes
            with images are stored as self-contained folders (<code>&lt;Title&gt;__&lt;id&gt;/</code>
            with the <code>.md</code> file and relative image files right alongside it), and images
            also sync automatically across WebDAV and Cloud Server.
          </li>
          <li>
            <strong>Safe Cleanup &amp; Snapshot Retention</strong> — hovering an image shows a
            remove button. Deleting an image cleans it from your active note and remote syncs, while
            keeping the local file intact if any saved <Link href="/docs/backups-and-snapshots">Local Snapshot</Link>{" "}
            still references it so rollbacks never show broken images.
          </li>
        </ul>
      </section>

      <section className="section">
        <h2>In-Note Find &amp; Right-Click Context Menu</h2>
        <ul className="docs-list">
          <li>
            <strong>In-Note Find</strong> — press <kbd className="docs-kbd">Ctrl+F</kbd> (
            <kbd className="docs-kbd">⌘F</kbd> on macOS) to open the Find bar inside any note with
            live match highlighting, match counter, <kbd className="docs-kbd">Enter</kbd> /{" "}
            <kbd className="docs-kbd">Shift+Enter</kbd> navigation, and{" "}
            <kbd className="docs-kbd">Esc</kbd> to close.
          </li>
          <li>
            <strong>Custom Right-Click Menu</strong> — right-click anywhere in the note body for
            Cut, Copy, Paste, Paste as Plain Text, Select All, a compact inline formatting bar
            (Bold, Italic, Underline, Strikethrough, Highlight, Inline Code), and Clear Formatting.
          </li>
        </ul>
      </section>

      <section className="section">
        <h2>Rich Dashboard Preview Cards</h2>
        <p>
          Dashboard note cards render live Markdown formatting, inline image thumbnails, custom
          checklists, theme-matched highlights, hard line breaks, and each note&apos;s actual font
          family (including custom system fonts).
        </p>
      </section>

      <nav className="docs-pager" aria-label="Pagination">
        <Link href="/docs/getting-started">← Quick Start &amp; UI Tour</Link>
        <Link href="/docs/command-palette">Command Palette &amp; Shortcuts →</Link>
      </nav>
    </div>
  );
}
