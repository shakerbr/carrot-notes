import type { Metadata } from "next";
import Link from "next/link";
import { SITE } from "@/lib/config";
import CodeBlock from "@/components/CodeBlock";
import ThemeScreenshot from "@/components/ThemeScreenshot";

export const metadata: Metadata = {
  title: "Sync & Cloud",
  description:
    "Nextcloud/WebDAV sync, ready-to-run Docker Compose sync server, HTTP/REST API contract, conflict resolution, and note schema for Carrot Notes.",
};

const NOTE_SCHEMA = [
  ["id", "string", "Unique ID (e.g. note_1718891234_abc123)"],
  ["title", "string", "Display title"],
  ["content", "string", "Note body as Markdown"],
  ["tags", "string[]", "Optional list of tags"],
  ["reminders", "object[]", "Optional list of scheduled reminders ({ id, at, fired })"],
  ["theme", "string", "Color theme ID (e.g. theme-orange)"],
  ["isTemporary", "boolean", "If true, excluded from sync"],
  ["isOpen", "boolean", "Whether the note window is open"],
  ["pinned", "boolean", "Pinned in tray / dashboard"],
  ["alwaysOnTop", "boolean", "Window always-on-top"],
  ["readOnly", "boolean", "Per-note lock"],
  ["fontFamily", "string", "e.g. Caveat, Inter"],
  ["fontSize", "string", "e.g. 20px"],
  ["width", "number", "Window width (px)"],
  ["height", "number", "Window height (px)"],
  ["x", "number", "Window X position"],
  ["y", "number", "Window Y position"],
  ["rotation", "number / string", "Card rotation for preview"],
] as const;

const EXAMPLE_NOTE = `{
  "id": "note_1718891234567_x9k2m",
  "title": "Shopping list",
  "content": "- [ ] Milk\\n- [x] Bread",
  "theme": "theme-yellow",
  "isTemporary": false,
  "isOpen": false,
  "pinned": true,
  "alwaysOnTop": false,
  "readOnly": false,
  "fontFamily": "Caveat",
  "fontSize": "20px",
  "width": 280,
  "height": 300,
  "x": 120,
  "y": 80,
  "rotation": "0.5"
}`;

const EXAMPLE_SERVER = `const express = require('express');
const fs = require('fs');
const app = express();

const TOKEN = process.env.CARROT_TOKEN || 'change-me';
const DATA_FILE = './carrotnotes_backup.json';

app.use(express.json({ limit: '10mb' }));

function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (token !== TOKEN) return res.status(401).json({ error: 'Unauthorized' });
  next();
}

app.get('/carrotnotes', auth, (req, res) => {
  if (!fs.existsSync(DATA_FILE)) return res.json([]);
  res.type('json').send(fs.readFileSync(DATA_FILE, 'utf8'));
});

app.post('/carrotnotes', auth, (req, res) => {
  fs.writeFileSync(DATA_FILE, JSON.stringify(req.body, null, 2));
  res.json({ ok: true });
});

app.delete('/carrotnotes/deleted', auth, (req, res) => {
  res.json({ ok: true });
});

app.listen(3000, () => console.log('Carrot sync on :3000'));`;

export default function CloudSyncDocsPage() {
  return (
    <div className="page-content docs-prose">
      <header className="page-header">
        <h1>Sync &amp; Cloud</h1>
        <p>
          Carrot Notes supports three sync destinations — <strong>Local Folder</strong>,{" "}
          <strong>Nextcloud / WebDAV</strong>, and <strong>Self-Hosted Cloud Server</strong>.
          There is no official Carrot cloud: your notes stay on your machine or your own server.
        </p>
        <p className="page-section-lead" style={{ marginTop: "1rem" }}>
          All three destinations support <strong>auto-tested health indicators</strong>,{" "}
          <strong>two-way sync with side-by-side conflict resolution</strong>, and{" "}
          <strong>note restore</strong>.
        </p>
      </header>

      <section className="page-section">
        <figure className="docs-figure">
          <ThemeScreenshot
            lightSrc="/assets/screenshots/dashboard-sync-cloud-light.png"
            darkSrc="/assets/screenshots/dashboard-sync-cloud-dark.png"
            alt="Dashboard Sync & Cloud tab showing Local Folder, WebDAV / Nextcloud, and Cloud Sync settings"
          />
          <figcaption>
            Unified Sync &amp; Cloud panel for Local Folder, Nextcloud / WebDAV, and Self-Hosted
            Cloud targets with live connection status.
          </figcaption>
        </figure>
      </section>

      <section className="page-section">
        <h2 className="page-section-title">Nextcloud / WebDAV Sync</h2>
        <p className="page-section-lead">
          Open <strong>Sync &amp; Cloud → WebDAV</strong> in the Dashboard, enter your WebDAV
          folder URL (e.g.{" "}
          <code>https://cloud.example.com/remote.php/dav/files/USER/CarrotNotes</code>), username,
          and App Password, then click <strong>Test Connection</strong>. Carrot Notes stores{" "}
          <code>carrotnotes_backup.json</code> directly in that WebDAV folder over HTTP Basic Auth.
        </p>
      </section>

      <section className="page-section">
        <h2 className="page-section-title">Ready-to-Run Docker Sync Server</h2>
        <p className="page-section-lead">
          Want a zero-dependency self-hosted HTTP backend? Use the included{" "}
          <a
            href={`${SITE.github}/tree/main/sync-server`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-link"
          >
            sync-server/
          </a>{" "}
          container:
        </p>
        <CodeBlock>{`cd sync-server
CARROT_TOKEN=your-strong-secret docker compose up -d`}</CodeBlock>
        <p className="page-section-note">
          Then set <strong>Cloud Server Endpoint</strong> to{" "}
          <code>http://your-host:8787/carrotnotes</code> and enter the same Bearer token.
        </p>
      </section>

      <section className="page-section">
        <h2 className="page-section-title">Overview</h2>
        <div className="table-scroll">
          <table className="platform-table docs-table">
            <thead>
              <tr>
                <th>Operation</th>
                <th>Method</th>
                <th>URL</th>
                <th>Body</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Sync (push)</td>
                <td><code>POST</code></td>
                <td><code>{`{endpoint}`}</code></td>
                <td>Notes JSON array</td>
              </tr>
              <tr>
                <td>Fetch backup</td>
                <td><code>GET</code></td>
                <td><code>{`{endpoint}`}</code></td>
                <td>—</td>
              </tr>
              <tr>
                <td>Clean trash</td>
                <td><code>DELETE</code></td>
                <td><code>{`{endpoint}/deleted`}</code></td>
                <td>—</td>
              </tr>
              <tr>
                <td>Remove all</td>
                <td><code>POST</code></td>
                <td><code>{`{endpoint}`}</code></td>
                <td><code>[]</code></td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="page-section-note">
          All requests use <code>Content-Type: application/json</code> where a body is sent.
        </p>
      </section>

      <section className="page-section">
        <h2 className="page-section-title">Authentication</h2>
        <p className="page-section-lead">
          If the app has a token configured, every request includes:
        </p>
        <CodeBlock>{`Authorization: Bearer <token>`}</CodeBlock>
        <p className="page-section-note">
          Use a strong token in production. The app stores it in local settings.
        </p>
      </section>

      <section className="page-section">
        <h2 className="page-section-title">Sync — POST {`{endpoint}`}</h2>
        <p className="page-section-lead">Pushes the current note list to your server.</p>
        <ul className="docs-list">
          <li>
            <strong>Permanent notes only</strong> — entries with <code>isTemporary: true</code> are
            stripped before upload.
          </li>
          <li>The body is a JSON <strong>array</strong> of note objects (not wrapped).</li>
          <li>
            <strong>2xx</strong> — success. <strong>Non-2xx</strong> — sync fails; body text is shown
            in the app.
          </li>
        </ul>
        <CodeBlock>{`POST https://your-server.example.com/carrotnotes HTTP/1.1
Authorization: Bearer your-secret-token
Content-Type: application/json

[{ ...note objects... }]`}</CodeBlock>
      </section>

      <section className="page-section">
        <h2 className="page-section-title">Example server (Node.js / Express)</h2>
        <CodeBlock>{EXAMPLE_SERVER}</CodeBlock>
        <p className="page-section-note">
          Configure in Carrot Notes: <strong>Sync &amp; Cloud → Cloud Server Sync</strong>. Set
          endpoint to <code>https://your-server.example.com/carrotnotes</code> and token to match{" "}
          <code>CARROT_TOKEN</code>.
        </p>
      </section>

      <section className="page-section">
        <h2 className="page-section-title">Fetch backup — GET {`{endpoint}`}</h2>
        <p className="page-section-lead">
          Used when <strong>Find Restorable Notes</strong> runs with sync source{" "}
          <strong>Cloud Server</strong>. Returns a JSON array of note objects; empty backup is{" "}
          <code>[]</code>.
        </p>
      </section>

      <section className="page-section">
        <h2 className="page-section-title">Clean trash — DELETE {`{endpoint}/deleted`}</h2>
        <p className="page-section-lead">
          Triggered from <strong>Danger Zone → Cloud Server → Clean Trash</strong>. Unlike local
          sync, cloud sync does not automatically maintain a <code>deleted/</code> archive on the
          server — implement this route only if you store deleted note archives server-side.
        </p>
      </section>

      <section className="page-section">
        <h2 className="page-section-title">Remove everything — POST with []</h2>
        <p className="page-section-lead">
          Triggered from <strong>Danger Zone → Cloud Server → Remove Everything</strong>. Your server
          should replace the stored backup with an empty array.
        </p>
      </section>

      <section className="page-section">
        <h2 className="page-section-title">Note object schema</h2>
        <div className="table-scroll">
          <table className="platform-table docs-table">
            <thead>
              <tr>
                <th>Field</th>
                <th>Type</th>
                <th>Description</th>
              </tr>
            </thead>
            <tbody>
              {NOTE_SCHEMA.map(([field, type, desc]) => (
                <tr key={field}>
                  <td><code>{field}</code></td>
                  <td>{type}</td>
                  <td>{desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="page-section-note" style={{ marginTop: "1rem" }}>
          Additional fields are preserved if present but are not required for sync.
        </p>
        <CodeBlock>{EXAMPLE_NOTE}</CodeBlock>
      </section>

      <section className="page-section">
        <h2 className="page-section-title">Sync modes (in the app)</h2>
        <div className="table-scroll">
          <table className="platform-table docs-table">
            <thead>
              <tr>
                <th>Mode</th>
                <th>Behavior</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Manual</strong></td>
                <td>Sync only when you click Sync Cloud Now</td>
              </tr>
              <tr>
                <td><strong>On save</strong></td>
                <td>Sync after each note save</td>
              </tr>
              <tr>
                <td><strong>Scheduled</strong></td>
                <td>Sync every N seconds (minimum 5)</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="page-section-note">
          These modes control <em>when</em> the app calls POST. Your server always receives the full
          current list (last-write-wins).
        </p>
      </section>

      <section className="page-section">
        <h2 className="page-section-title">Two-way sync &amp; conflict handling</h2>
        <p className="page-section-lead">
          Manual sync pulls remote changes first and compares them against your local notes.
          Non-conflicting remote notes merge automatically; if the same note was modified
          differently on two devices, Carrot Notes opens a{" "}
          <strong>side-by-side Conflict Resolution modal</strong> where you can choose{" "}
          <strong>Keep Local</strong>, <strong>Keep Remote</strong>, or <strong>Keep Both</strong>{" "}
          per note before pushing the resolved state.
        </p>
      </section>

      <section className="page-section">
        <h2 className="page-section-title">Security recommendations</h2>
        <ul className="docs-list">
          <li>Always use HTTPS in production.</li>
          <li>Use a strong Bearer token.</li>
          <li>Validate that the POST body is a JSON array before writing.</li>
          <li>Rate-limit your endpoint if exposed to the internet.</li>
          <li>Do not expose the endpoint without authentication.</li>
        </ul>
      </section>

      <section className="page-section">
        <h2 className="page-section-title">Local folder sync (reference)</h2>
        <CodeBlock>{`sync-folder/
├── carrotnotes_backup.json    # Same JSON array as cloud POST body
├── My Note {id}.md            # One markdown file per note
└── deleted/                   # Archived notes after delete + sync
    ├── {id}.json
    └── ...`}</CodeBlock>
      </section>

      <section className="page-section">
        <h2 className="page-section-title">Source</h2>
        <p className="page-section-lead">
          Full upstream documentation:{" "}
          <a
            href={`${SITE.github}/blob/main/docs/CLOUD-SYNC.md`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-link"
          >
            docs/CLOUD-SYNC.md on GitHub
          </a>
        </p>
      </section>

      <p className="page-back">
        <Link href="/docs/install">Install guide</Link>
      </p>
    </div>
  );
}
